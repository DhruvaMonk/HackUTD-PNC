"use client";

import { useEffect, useState } from "react";
import { formatUSD } from "@/lib/finance/scene-bridge";
import { guessEmail, lockedText, makeKeys, plainHash, keyedHash, store, unlock, type Keys, type Vault } from "@/lib/vault";
import { Divider } from "./Ornaments";
import { SidePanel } from "./SidePanel";
import { CHIP, CHIP_ON, FOCUS, PRESS } from "./ui";

type Built = { email: string; keys: Keys; vault: Vault; plain: string; keyed: string };
type Guess = { plain: { tries: number; found: string | null }; keyed: { tries: number; found: string | null } };

const code = "block break-all font-mono text-[0.78rem] leading-snug text-white/70";

/** One of the two systems: its code, and either locked text or what the key opens. */
function System({ name, id, open, children, locked }: { name: string; id: string; open: boolean; children: React.ReactNode; locked: string }) {
  return (
    <li className={"rounded-2xl border px-3.5 py-2.5 " + (open ? "border-sky-300/50 bg-sky-300/10" : "border-white/15 bg-white/[0.04]")}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-[1.02rem] font-semibold">{name}</span>
        <span className="font-mono text-[0.75rem] text-white/60">{id}</span>
      </p>
      {open ? <div className="mt-0.5 text-[0.98rem] leading-snug">{children}</div> : <span className={code}>{locked}…</span>}
    </li>
  );
}

/**
 * How Orbit would keep real people safe, as something you can try instead of a promise: guess a
 * plain hash, fail to guess a keyed one, and see that neither system says much without the other.
 */
export default function VaultPanel({ open, totals, onClose }: { open: boolean; totals: Record<string, number>; onClose: () => void }) {
  const [email, setEmail] = useState("jordan@school.edu");
  const [built, setBuilt] = useState<Built | null>(null);
  const [guess, setGuess] = useState<Guess | null>(null);
  const [has, setHas] = useState({ who: false, money: false });
  const [seen, setSeen] = useState<{ who: string | null; money: Record<string, number> | null }>({ who: null, money: null });
  const [failed, setFailed] = useState(false);
  const usable = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  // lock the made-up person away whenever the panel opens or the email changes; forget it all on close
  useEffect(() => {
    if (!open || !usable) return;
    let alive = true;
    (async () => {
      try {
        const keys = await makeKeys();
        const [vault, plain, keyed] = await Promise.all([store(keys, email, totals), plainHash(email), keyedHash(keys.code, email)]);
        if (alive) setBuilt({ email, keys, vault, plain, keyed });
      } catch {
        if (alive) setFailed(true); // no Web Crypto here (it needs https or localhost)
      }
    })();
    return () => {
      alive = false;
      setBuilt(null);
      setGuess(null);
      setHas({ who: false, money: false });
      setSeen({ who: null, money: null });
    };
  }, [open, usable, email, totals]);

  const tryGuess = async () => {
    if (!built) return;
    setGuess({ plain: await guessEmail(built.plain, built.email), keyed: await guessEmail(built.keyed, built.email) });
  };
  const toggle = async (which: "who" | "money") => {
    if (!built) return;
    const on = !has[which];
    setHas((h) => ({ ...h, [which]: on }));
    if (which === "who") {
      const r = on ? await unlock<{ email: string }>(built.keys.who, built.vault.who.locked) : null;
      setSeen((s) => ({ ...s, who: r?.email ?? null }));
    } else {
      const r = on ? await unlock<Record<string, number>>(built.keys.money, built.vault.money.locked) : null;
      setSeen((s) => ({ ...s, money: r }));
    }
  };
  const chip = (on: boolean) => `px-3.5 py-1.5 text-[0.98rem] ${CHIP} ${on ? CHIP_ON : ""} ${PRESS} ${FOCUS}`;

  return (
    <SidePanel open={open} title="Data vault" subtitle="A working model of how Orbit would store real people. It has none today." onClose={onClose}>
      <label className="block text-[0.95rem] text-white/75">
        Make up an email
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={60}
          spellCheck={false}
          autoComplete="off"
          className={"mt-1 w-full select-text rounded-xl border border-white/[0.16] bg-black/30 px-3 py-1.5 text-[1.02rem] text-white " + FOCUS}
        />
      </label>

      {failed ? (
        <p className="mt-3 text-[0.98rem] text-amber-200">This browser won’t run the encryption here. It needs https or localhost.</p>
      ) : !built ? (
        <p className="mt-3 text-[0.98rem] text-white/65">{usable ? "Locking it up…" : "Type something shaped like an email."}</p>
      ) : (
        <>
          <Divider className="my-3.5" />
          <h3 className="text-[1.1rem] font-semibold">Is scrambling it enough?</h3>
          <p className="mt-1.5 text-[0.9rem] text-white/70">Plain hash</p>
          <span className={code}>{built.plain.slice(0, 48)}…</span>
          <p className="mt-1.5 text-[0.9rem] text-white/70">Hash made with a secret key</p>
          <span className={code}>{built.keyed.slice(0, 48)}…</span>
          <button onClick={tryGuess} className={"mt-2.5 " + chip(false)}>
            Try to guess whose it is
          </button>
          {guess && (
            <p role="status" className="mt-2 text-[1rem] leading-snug">
              {guess.plain.found ? (
                <>
                  The plain hash gave away <strong className="text-rose-300">{guess.plain.found}</strong> on guess {guess.plain.tries}.{" "}
                </>
              ) : (
                <>The plain hash survived this short list of {guess.plain.tries} names. A real thief would try millions. </>
              )}
              {guess.keyed.found === null && (
                <>
                  The keyed one gave <strong className="text-emerald-300">nothing</strong> in {guess.keyed.tries} tries.
                </>
              )}
            </p>
          )}

          <Divider className="my-3.5" />
          <h3 className="text-[1.1rem] font-semibold">Two systems, two keys</h3>
          <p className="mt-1 text-[0.95rem] leading-snug text-white/75">
            Your name and your money are kept apart. Only a code links them. Try the keys.
          </p>
          <div className="mt-2 flex gap-2">
            <button aria-pressed={has.who} onClick={() => toggle("who")} className={chip(has.who)}>
              Key 1
            </button>
            <button aria-pressed={has.money} onClick={() => toggle("money")} className={chip(has.money)}>
              Key 2
            </button>
          </div>
          <ul className="mt-2.5 space-y-2">
            <System name="Who you are" id={built.vault.who.code} open={!!seen.who} locked={lockedText(built.vault.who.locked)}>
              {seen.who}
            </System>
            <System name="Your money" id={built.vault.money.code} open={!!seen.money} locked={lockedText(built.vault.money.locked)}>
              {seen.money &&
                Object.entries(seen.money)
                  .slice(0, 4)
                  .map(([k, v]) => `${k} ${formatUSD(v)}`)
                  .join(", ")}
            </System>
          </ul>
          <p role="status" className="mt-2 text-[0.98rem] leading-snug text-white/85">
            {has.who && has.money
              ? "It takes both keys to know whose money this is, so no one person or server would hold both."
              : has.who
                ? "Key 1 shows a person, and nothing about their money."
                : has.money
                  ? "Key 2 shows amounts, and not whose they are."
                  : "With no key, a stolen copy of either system is just this."}
          </p>
        </>
      )}
      <p className="mt-3.5 text-[0.82rem] leading-snug text-white/60">
        Real encryption, running only in this page: HMAC-SHA-256 for the codes and AES-256-GCM for the locks. Nothing here is saved
        or sent, and the keys are gone when you close it.
      </p>
    </SidePanel>
  );
}
