"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScenarioIntent } from "@/lib/agents/schemas";
import { parseModelJson } from "@/lib/nemotron/model-json";
import { StoredProfile } from "@/lib/agents/chat-schemas";
import { explicitSoftFacts, onboardingComplete, onboardingReadiness, openingMessages, preferenceReply, reconcileTurn, RelayPatch, ONBOARDING_INVITE, ONBOARDING_LATER, ONBOARDING_QUESTION } from "@/lib/chat/relay";
import { DirectorTopic } from "@/lib/director";
import { routeMove, type Move } from "@/lib/galaxy";
import { explicitUpdate } from "@/lib/chat/explicit";
import { emptyProfile, mergeProfile } from "@/lib/chat/profile";
import type { Scenario } from "@/lib/finance/scenario";
import { redact, redactionNotice } from "@/lib/privacy";
import type { CategoryKey, PersonaId } from "@/lib/finance/synth";
import type {
  ChatBrief,
  ChatMessage,
  ForecastAdjustment,
  Observation,
  Profile,
} from "@/lib/chat/types";

const STORAGE_KEY = "finance-companion-v1";

type Stored = {
  profile: Profile; messages: ChatMessage[]; brief: ChatBrief | null;
  onboardingTurns: number; hasCompletedOnboarding: boolean;
  onboardingStage: "ask" | "active" | "later";
};

const blank = (): Stored => ({ profile: emptyProfile(), messages: [], brief: null, onboardingTurns:0, hasCompletedOnboarding:false, onboardingStage:"ask" });

/** What Pluto knows lives in this browser only (the server keeps nothing). */
function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return blank();
    const s = JSON.parse(raw) as Partial<Stored>;
    if (!s.profile || !Array.isArray(s.profile.facts) || !Array.isArray(s.profile.adjustments)) return blank();
    const acceptedTurns = Array.isArray(s.messages) ? s.messages.filter(m=>m.role==="user").length : 0;
    const turns = Number.isInteger(s.onboardingTurns) ? Math.max(0, Math.min(4,s.onboardingTurns!)) : Math.min(4,acceptedTurns);
    return {
      onboardingTurns: turns,
      onboardingStage: s.onboardingStage === "active" || s.onboardingStage === "later" ? s.onboardingStage : turns>0 ? "active" : "ask",
      hasCompletedOnboarding: onboardingComplete(s.hasCompletedOnboarding === true,turns,s.profile),
      profile: { ...emptyProfile(), ...s.profile },
      messages: Array.isArray(s.messages) ? s.messages : [],
      brief: s.brief ?? null,
    };
  } catch {
    return blank();
  }
}

function save(s: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, messages: s.messages.slice(-40) }));
  } catch {
    // private mode or full storage: Pluto still works, it just won't remember
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = parseModelJson(await res.text());
  if (!res.ok || typeof json !== "object" || json === null || Array.isArray(json)) {
    const detail = typeof json === "object" && json && "error" in json ? json.error : undefined;
    throw new Error(typeof detail === "string" ? detail : "Pluto couldn’t read the reply. Try again.");
  }
  return json as T;
}

/** What Pluto can do to the scene besides talk: conjure a what-if, or reorder the orbits. */
export type SceneActions = {
  direct: (topic: DirectorTopic) => boolean;
  preview: (move: Move) => string;
  months: () => string[];
  persona: PersonaId;
  onScenario: (s: Scenario) => void;
  onPriority: (order: CategoryKey[]) => void;
};

/** A what-if is a fast, cheap call; if it is slow, just talk instead of making the user wait. */
const INTENT_TIMEOUT_MS = 12_000;

async function readIntent(message: string): Promise<ScenarioIntent | null> {
  try {
    return await Promise.race([
      post<ScenarioIntent>("/api/scenario", { message }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), INTENT_TIMEOUT_MS)),
    ]);
  } catch {
    return null; // the router failing must never stop the conversation
  }
}

export type Companion = {
  profile: Profile;
  messages: ChatMessage[];
  brief: ChatBrief | null;
  /** thinking: Pluto is replying. learning: the overseer is updating the profile and forecast. */
  busy: "idle" | "thinking" | "learning";
  error: string | null;
  /** A short line about what the overseer just did with the forecast. */
  notice: string | null;
  /** Call when the chat window opens: the overseer briefs Pluto, and Pluto says hello. */
  open: () => Promise<void>;
  send: (text: string) => Promise<void>;
  /** Empty the conversation (what Pluto has learned stays), and Pluto says hello again. */
  clearChat: () => Promise<void>;
  forgetFact: (id: string) => void;
  keepPlan: (plan: ForecastAdjustment) => void;
  forgetPlan: (id: string) => void;
  forgetAll: () => void;
};

/**
 * The conversation with Pluto, and everything the overseer has learned from it.
 *
 * Two agents are involved and this hook is what keeps them apart: /api/chat is Pluto
 * (talks to the user, reports what it heard) and /api/overseer keeps the profile,
 * checks any forecast plans against the user's own words, and briefs Pluto for next
 * time. The overseer runs in the background so a reply never waits for it.
 */
export function useCompanion(actions: SceneActions): Companion {
  // the scene is client-only (no server render), so reading storage here is safe
  const [state, setState] = useState<Stored>(() => load());
  const [busy, setBusy] = useState<Companion["busy"]>("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // the latest state for async work, which would otherwise see a stale copy
  const latest = useRef(state);
  const opening = useRef(false);
  const greeted = useRef(false);
  const sending = useRef(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  // the scene's current persona and handlers, for async work that outlives a render
  const scene = useRef(actions);
  useEffect(() => {
    scene.current = actions;
  }, [actions]);

  const commit = useCallback((next: Stored) => {
    latest.current = next;
    setState(next);
    save(next);
  }, []);

  /** Hand what Pluto learned to the overseer, one at a time, without blocking the chat. */
  const learn = useCallback(
    (observations: Observation[], askedAbout: string) => {
      chain.current = chain.current.then(async () => {
        setBusy("learning");
        try {
          const s = latest.current;
          const r = await post<{
            profile: Profile;
            brief: ChatBrief;
            relay: unknown;
            added: ForecastAdjustment[];
            rejected: { note: string; reason: string }[];
          }>("/api/overseer", {
            action: "integrate",
            profile: s.profile,
            messages: s.messages.slice(-20),
            observations,
            askedAbout,
            persona: scene.current.persona,
          });
          if (latest.current.profile !== s.profile) return;
          const next = latest.current;
          const received = RelayPatch.safeParse(r.relay);
          const profile = StoredProfile.safeParse(r.profile);
          if (!profile.success) { setError("I couldn't verify the account change."); return; }
          const verified = reconcileTurn(s.profile,profile.data,s.messages.filter(m=>m.role==="user").at(-1)?.content ?? "");
          if (!received.success || JSON.stringify(received.data.stateMutations)!==JSON.stringify(verified.stateMutations)) {
            setError("I couldn't verify the account change.");
            return;
          }
          commit({ ...next, profile: profile.data, brief: r.brief,
            hasCompletedOnboarding:onboardingComplete(next.hasCompletedOnboarding,next.onboardingTurns,profile.data) });
          if (r.added.length) setNotice(`Added to your forecast: ${r.added.map((a) => a.note).join("; ")}`);
          else if (r.rejected.length)
            setNotice(`I didn’t apply “${r.rejected[0].note}” (${r.rejected[0].reason}).`);
        } catch {
          setError("I couldn't save that. Try again.");
        } finally {
          setBusy(sending.current ? "thinking" : "idle");
        }
      });
    },
    [commit],
  );

  const open = useCallback(async () => {
    if (opening.current || sending.current || (greeted.current && latest.current.messages.length)) return;
    opening.current = true;
    greeted.current = true;
    setBusy("thinking");
    setError(null);
    const current = latest.current;
    const first = !current.hasCompletedOnboarding && current.onboardingStage === "ask";
    const lines = first && current.messages.at(-1)?.content === ONBOARDING_INVITE ? [] : openingMessages(first);
    try {
      for (const line of lines) {
        const current = latest.current;
        commit({...current,messages:[...current.messages,line]});
        if (lines.length > 1 && line === lines[0]) await new Promise(resolve=>setTimeout(resolve,1300));
      }
    } finally {
      opening.current = false;
      setBusy("idle");
    }
  }, [commit]);

  const send = useCallback(
    async (text: string) => {
      // before anything else: private details never reach storage, our server or NVIDIA
      const { text: t, removed } = redact(text.trim());
      if (!t || sending.current || opening.current) return;
      sending.current = true;
      setError(null);
      setNotice(redactionNotice(removed));
      try {
        const previous = latest.current;
        const awaiting = !previous.hasCompletedOnboarding && previous.onboardingStage === "ask";
        const deferred = !previous.hasCompletedOnboarding && previous.onboardingStage === "later";
        const readiness = awaiting || deferred ? onboardingReadiness(t,deferred) : null;
        if (readiness) {
          commit({...previous,onboardingStage:readiness === "ready" ? "active" : "later",
            messages:[...previous.messages,{role:"user",content:t},
              {role:"assistant",content:readiness === "ready" ? ONBOARDING_QUESTION : ONBOARDING_LATER}]});
          return;
        }
        const firstTime = !previous.hasCompletedOnboarding && previous.onboardingStage === "active";
        const facts = explicitSoftFacts(t);
        const profile = facts.length ? mergeProfile(previous.profile,{newFacts:facts}) : previous.profile;
        const turns = firstTime ? Math.min(4,previous.onboardingTurns+1) : previous.onboardingTurns;
        const turn = reconcileTurn(previous.profile,profile,t);
        commit({...previous, profile, onboardingTurns:turns, onboardingStage:awaiting ? "later" : previous.onboardingStage,
          hasCompletedOnboarding:onboardingComplete(previous.hasCompletedOnboarding,turns,profile),
          messages:[...previous.messages,{role:"user",content:t}]});
        setBusy("thinking");

        let topic = turn.agentRelay.director;
        if (!topic && turn.agentRelay.forecaster.incomeStressWeight===2 && /\bshow me\b.*\b(?:risk|stress|cash buffer)\b/i.test(t)) topic = "income-loss";
        if (!topic && /^show me\b/i.test(t)) {
          try {
            const r = await post<{ topic: unknown }>("/api/director", {question:t.slice(0,500)});
            const parsed = DirectorTopic.safeParse(r.topic);
            if (parsed.success) topic = parsed.data;
          } catch { /* normal chat still works */ }
        }
        if (topic && scene.current.direct(topic)) {
          const cur = latest.current;
          commit({...cur, messages:[...cur.messages,{role:"assistant",content:"I’ll show you in the galaxy."}]});
          setBusy("idle");
          return;
        }
        if (facts.length && !/\d/.test(t)) {
          const current = latest.current;
          commit({...current,messages:[...current.messages,{
            role:"assistant",content:preferenceReply(current.profile,firstTime && !current.hasCompletedOnboarding),
          }]});
          setBusy("idle");
          return;
        }
        const move = routeMove(t);
        if (move) {
          const reply = typeof move === "string" ? move : scene.current.preview(move);
          const cur = latest.current;
          commit({ ...cur, messages: [...cur.messages, { role: "assistant", content: reply }] });
          setBusy("idle");
          return;
        }
        const local = explicitUpdate(t, latest.current.profile, scene.current.months());
        if (local) {
          const current = latest.current;
          commit({ ...current, profile: local.profile,
            messages: [...current.messages, { role: "assistant", content: local.reply }] });
          setBusy("idle");
          return;
        }

        // A what-if or a "protect this first" is an action on the scene, not a chat turn:
        // do it and answer in Pluto's voice. Everything else (including real plans, which
        // the overseer must verify) goes through the chat and the overseer as usual.
        const intent = await readIntent(t);
        if (intent && intent.kind !== "none") {
          const cur = latest.current;
          commit({ ...cur, messages: [...cur.messages, { role: "assistant", content: intent.reply }] });
          if (intent.kind === "scenario") scene.current.onScenario(intent.scenario);
          else scene.current.onPriority(intent.order);
          setBusy("idle");
          return;
        }

        const s = latest.current;
        const r = await post<{ reply: string; observations: Observation[]; askedAbout: string }>("/api/chat", {
          mode: "reply",
          isFirstTimeUser: firstTime,
          messages: s.messages.slice(-20),
          profile: s.profile,
          brief: s.brief,
          persona: scene.current.persona,
        });
        const cur = latest.current;
        commit({
          ...cur,
          messages: [...cur.messages, { role: "assistant", content: r.reply }],
          profile: mergeProfile(cur.profile, { asked: r.askedAbout || undefined }),
        });
        setBusy("idle");
        if (r.observations.length) learn(r.observations, r.askedAbout);
        else if (/\bmy rent\b/i.test(t) && /\d/.test(t))
          setNotice("I didn't save a rent change. Please confirm the new amount and month.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn’t reach Pluto.");
        setBusy("idle");
      } finally {
        sending.current = false;
      }
    },
    [commit, learn],
  );

  const clearChat = useCallback(async () => {
    if (sending.current || opening.current) return; // not mid-turn
    setError(null);
    setNotice(null);
    commit({ ...latest.current, messages: [] });
    await open(); // an empty chat gets a fresh hello
  }, [commit, open]);

  // Agency: everything learned can be seen and removed. Removing a plan changes the forecast.
  const forgetFact = useCallback(
    (id: string) => {
      const s = latest.current;
      commit({ ...s, brief: null, profile: { ...s.profile, summary: "", priorities: [], facts: s.profile.facts.filter((f) => f.id !== id) } });
    },
    [commit],
  );
  const forgetPlan = useCallback(
    (id: string) => {
      const s = latest.current;
      commit({ ...s, brief: null, profile: { ...s.profile, summary: "", priorities: [], adjustments: s.profile.adjustments.filter((a) => a.id !== id) } });
    },
    [commit],
  );
  const forgetAll = useCallback(() => {
    setNotice(null);
    setError(null);
    commit(blank());
  }, [commit]);

  return {
    profile: state.profile,
    messages: state.messages,
    brief: state.brief,
    busy,
    error,
    notice,
    open,
    send,
    clearChat,
    forgetFact,
    keepPlan: (plan) => {
      const s = latest.current;
      commit({ ...s, profile: mergeProfile(s.profile, { adjustments: [plan] }) });
    },
    forgetPlan,
    forgetAll,
  };
}
