import * as z from "zod";
import { StoredAdjustment } from "../agents/chat-schemas";
import { DirectorTopic, sceneQuestion } from "../director";
import type { ChatMessage, Observation, Profile } from "./types";

const quote = z.string().min(3).max(500);
export const UserProfilePatch = z.strictObject({
  moneyPersonality: quote.optional(),
  spendingTriggers: quote.optional(),
  lifeContext: quote.optional(),
  primaryGoal: quote.optional(),
});
export const StateMutations = z.strictObject({
  applied: z.array(StoredAdjustment).max(24),
  removedIds: z.array(z.string().max(40)).max(24),
});
export const AgentRelay = z.strictObject({
  overseer: z.literal("verified"),
  forecaster: z.strictObject({ reproject: z.boolean(), incomeStressWeight: z.union([z.literal(1),z.literal(2)]) }),
  director: DirectorTopic.nullable(),
});
export const RelayPatch = z.strictObject({
  userProfilePatch: UserProfilePatch,
  stateMutations: StateMutations,
  agentRelay: AgentRelay,
});
export type UserProfilePatch = z.infer<typeof UserProfilePatch>;
export type StateMutations = z.infer<typeof StateMutations>;
export type AgentRelay = z.infer<typeof AgentRelay>;
export type RelayPatch = z.infer<typeof RelayPatch>;

/** Recognize only explicit, affirmative statements. Leave ambiguous traits to follow-up. */
export function statedPreferences(text: string): UserProfilePatch {
  const clean = text.trim();
  if (!quote.safeParse(clean).success || /[?]|\b(?:not|never|maybe|suppose|hypothetically|roommate)\b/i.test(clean)) return {};
  return UserProfilePatch.parse({
    ...(/^(?:i(?: usually| mostly| tend to)? (?:save|spend|pay)|i am (?:a saver|a spender)|i['’]m (?:a saver|a spender))/i.test(clean) &&
      !/\b(?:when|whenever|because)\b/i.test(clean) ? {moneyPersonality:clean} : {}),
    ...(/\bi (?:usually |tend to )?(?:shop|buy|spend|order food)\b.*\b(?:when|whenever|after|because)\b/i.test(clean) ? {spendingTriggers:clean} : {}),
    ...(/\b(?:i work|i live|i moved|i am starting|i['’]m starting|my hours vary|my income is irregular)\b/i.test(clean) ? {lifeContext:clean} : {}),
    ...(/\b(?:my (?:main )?goal is|i['’]m saving (?:for|to)|i am saving (?:for|to)|i want to (?:save|pay off|build))\b/i.test(clean) ? {primaryGoal:clean} : {}),
  });
}

export function explicitSoftFacts(text: string): Observation[] {
  const fields = statedPreferences(text);
  const kinds = {moneyPersonality:"preference",spendingTriggers:"habit",lifeContext:"event",primaryGoal:"goal"} as const;
  return (Object.keys(kinds) as (keyof typeof kinds)[]).flatMap(key => {
    const evidence=fields[key];
    return evidence ? [{kind:kinds[key],statement:evidence,evidence,confidence:1}] : [];
  });
}

/** The relay compares accepted records. It does not grant authority for new changes. */
export function reconcileTurn(before:Profile, after:Profile, latestUserText:string): RelayPatch {
  const priorFacts=new Set(before.facts.map(f=>f.id));
  const patch=Object.assign({}, ...after.facts.filter(f=>!priorFacts.has(f.id)).map(f=>statedPreferences(f.evidence)));
  const previous=new Set(before.adjustments.map(a=>a.id));
  const current=new Set(after.adjustments.map(a=>a.id));
  const applied=after.adjustments.filter(a=>!previous.has(a.id));
  const removedIds=before.adjustments.filter(a=>!current.has(a.id)).map(a=>a.id);
  return RelayPatch.parse({userProfilePatch:patch,stateMutations:{applied,removedIds},
    agentRelay:{overseer:"verified",forecaster:{reproject:!!(applied.length || removedIds.length),
      incomeStressWeight:after.facts.some(f=>/\b(?:my hours vary|my income is irregular)\b/i.test(f.evidence)) ? 2 : 1},
      director:sceneQuestion(latestUserText)}});
}

function learnedPreferences(profile: Profile): UserProfilePatch {
  return Object.assign({}, ...profile.facts.map(f=>statedPreferences(f.evidence)));
}

export function preferenceReply(profile:Profile, onboarding:boolean) {
  if (!onboarding) return "I’ve saved that in Learned. You can review or remove it there.";
  const patch = learnedPreferences(profile);
  if (!patch.moneyPersonality) return "Thanks for sharing that. When you have extra cash, what do you tend to do with it?";
  if (!patch.spendingTriggers) return "Thanks for telling me. Is there a time or situation when you tend to spend more than usual?";
  if (!patch.lifeContext && !patch.primaryGoal) return "That helps me understand your routine. Is there something you’re saving for or a change you’re preparing for?";
  return "Thanks. I’ll keep that context in mind when we look at your galaxy.";
}

export function onboardingComplete(previous:boolean, turns:number, profile:Profile) {
  if (previous || turns>=4) return true;
  const patch=learnedPreferences(profile);
  return !!(patch.moneyPersonality && patch.spendingTriggers && (patch.lifeContext || patch.primaryGoal));
}

export const ONBOARDING_HELLO = "Hi, I'm Pluto! I'd love to get to know you a bit so I can personalize your universe.";
export const ONBOARDING_INVITE = "No stress and no spreadsheets. Just a few questions about what matters to you. Is that okay? Let me know when you're ready.";
export const ONBOARDING_QUESTION = "When extra money hits your account, do you usually save it, pay something off, or enjoy a little of it?";
export const ONBOARDING_LATER = "Of course. I'll save the questions for whenever you're ready. What would you like to work on today?";

export function onboardingReadiness(text: string, deferred: boolean) {
  const answer = text.trim().toLowerCase().replaceAll("’", "'").replace(/[.!?]+$/, "");
  if (/^(?:i(?:'?m| am) ready(?: now)?|(?:start|resume|continue) (?:the )?(?:onboarding|questions))$/.test(answer)) return "ready";
  if (deferred) return null;
  if (/^(?:ok(?:ay)?(?:[, ]+i(?:'m| am) ready)?|yes(?: please)?|yeah|yep|sure|ready|go ahead|sounds good|let's (?:go|do it)|i'm okay with that)$/.test(answer)) return "ready";
  if (/^(?:no(?: thanks)?|nope|not (?:right )?now|not ready(?: yet)?|i'm not ready(?: yet)?|later|maybe later|skip(?: for now)?)$/.test(answer)) return "later";
  return null;
}

export function openingMessages(first:boolean): ChatMessage[] {
  const lines = first ? [
    ONBOARDING_HELLO,
    ONBOARDING_INVITE,
  ] : ["Hi, it's Pluto. How can I help today? You can tell me about what's going on in your life or finances, or just ask a general question."];
  return lines.map(content=>({role:"assistant",content}));
}
