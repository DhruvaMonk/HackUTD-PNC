"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { BENCHMARK, BENCHMARK_MONTHS, planToBenchmark, type Crash, type CrashResult } from "@/lib/finance/crash";
import type { Projection } from "@/lib/finance/projection";
import type { Scenario } from "@/lib/finance/scenario";
import { formatUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";
import { Divider } from "./Ornaments";
import { SidePanel } from "./SidePanel";
import { CHIP, CHIP_ON, FOCUS, PRESS } from "./ui";

const BILLS = [400, 1500, 5000];

/** Months of cash as a bar, with the Fed's three-month mark on it. */
function CoverBar({ covered }: { covered: number }) {
  const max = Math.max(6, Math.ceil(covered));
  const ok = covered >= BENCHMARK_MONTHS;
  return (
    <div className="relative mt-3 pb-5" role="img" aria-label={`${covered.toFixed(1)} months covered. The mark is ${BENCHMARK_MONTHS} months.`}>
      <div className="h-3 overflow-hidden rounded-full bg-white/12">
        <div
          className={"h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none " + (ok ? "bg-emerald-300" : "bg-rose-300")}
          style={{ width: `${Math.min(covered / max, 1) * 100}%` }}
        />
      </div>
      <div className="absolute top-[-3px] h-[18px] w-0.5 bg-white" style={{ left: `${(BENCHMARK_MONTHS / max) * 100}%` }} />
      <p className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-[0.8rem] text-white/75" style={{ left: `${(BENCHMARK_MONTHS / max) * 100}%` }}>
        {BENCHMARK_MONTHS} months
      </p>
    </div>
  );
}

/**
 * Pick a bad month, watch it hit, and see how long the money lasts. The result is
 * compared with the three-month mark the Federal Reserve asks U.S. adults about.
 */
export default function CrashPanel({
  open,
  base,
  result,
  crash,
  scrub,
  incoming,
  onLaunch,
  onReset,
  onScenario,
  onClose,
}: {
  open: boolean;
  base: Projection;
  /** The crash on screen, if one has hit. */
  result: CrashResult | null;
  crash: Crash | null;
  /** A launch hits wherever the time slider is. */
  scrub: Scrub;
  /** A meteor is on its way. */
  incoming: boolean;
  onLaunch: (c: Crash) => void;
  onReset: () => void;
  onScenario: (s: Scenario) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Crash["kind"]>("paycheck");
  const [amount, setAmount] = useState(1500);
  const month = () => Math.min(Math.round(scrub.k), 60);
  const k = useSyncExternalStore(scrub.subscribe, month, month);
  // a crash already on screen moved the slider; hitting again repeats the same month
  const at = crash ? crash.at : k;
  const plan = useMemo(() => planToBenchmark(base), [base]);
  const chip = (on: boolean) => `px-3.5 py-1.5 text-[0.98rem] ${CHIP} ${on ? CHIP_ON : ""} ${PRESS} ${FOCUS}`;

  return (
    <SidePanel open={open} title="Crash test" subtitle="Hit your forecast with a bad month and see how long you last" onClose={onClose}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="What goes wrong">
        <button aria-pressed={kind === "paycheck"} onClick={() => setKind("paycheck")} className={chip(kind === "paycheck")}>
          My paycheck stops
        </button>
        <button aria-pressed={kind === "bill"} onClick={() => setKind("bill")} className={chip(kind === "bill")}>
          A surprise bill
        </button>
      </div>
      {kind === "bill" && (
        <div className="mt-2 flex gap-2" role="group" aria-label="How big">
          {BILLS.map((b) => (
            <button key={b} aria-pressed={amount === b} onClick={() => setAmount(b)} className={chip(amount === b)}>
              {formatUSD(b)}
            </button>
          ))}
        </div>
      )}
      <button
        onClick={() => onLaunch({ kind, amount, at })}
        disabled={incoming}
        className={"mt-3 w-full rounded-full bg-white/90 px-4 py-2 text-[1.05rem] font-semibold text-[#0b1226] enabled:hover:bg-white disabled:opacity-50 " + PRESS + " " + FOCUS}
      >
        {incoming ? "Incoming…" : result ? "Hit it again" : `Launch it in ${base.futureMonths[at]}`}
      </button>

      {result && crash && (
        <div aria-live="polite">
          <Divider className="my-3.5" />
          <p className="text-[1.2rem] leading-snug">
            {crash.kind === "paycheck" ? "With no paycheck, your cash lasts" : `After a ${formatUSD(crash.amount)} bill, your cash covers`}{" "}
            <strong className={result.covered >= BENCHMARK_MONTHS ? "text-emerald-300" : "text-rose-300"}>
              {result.covered.toFixed(1)} months
            </strong>
            {crash.kind === "paycheck" ? "." : " of spending."}
          </p>
          <CoverBar covered={result.covered} />
          <p className="mt-1 text-[0.95rem] leading-snug text-white/75">
            {crash.kind === "paycheck" && result.runsOut ? `${result.runsOut} is the first month you couldn’t fully pay for. ` : ""}
            {result.toCard > 0.5
              ? crash.kind === "paycheck"
                ? `By ${base.futureMonths[result.end - 1]}, ${formatUSD(result.toCard)} of spending has gone on your credit card.`
                : `${formatUSD(result.toCard)} of the bill ends up on your credit card.`
              : ""}
          </p>
          <p className="mt-2 text-[0.9rem] leading-snug text-white/65">
            In the Federal Reserve’s 2025 survey, {BENCHMARK.all}% of U.S. adults said they had {BENCHMARK_MONTHS} months of
            expenses saved. For ages 18 to 29 it was {BENCHMARK.young}%.
          </p>
          <button
            onClick={onReset}
            className={"mt-3 rounded-full border border-white/25 px-3.5 py-1 text-[0.95rem] hover:bg-white/10 " + PRESS + " " + FOCUS}
          >
            Undo the crash
          </button>
        </div>
      )}

      {plan && (
        <>
          <Divider className="my-3.5" />
          <p className="text-[1.02rem] leading-snug text-white/85">
            One option: {formatUSD(plan.monthly)} more a month into savings would reach {BENCHMARK_MONTHS} months by {plan.by}.
          </p>
          <button
            onClick={() => onScenario(plan.scenario)}
            className={"mt-2 rounded-full px-3.5 py-1.5 text-[0.98rem] " + CHIP + " " + PRESS + " " + FOCUS}
          >
            Show me that
          </button>
        </>
      )}
      <p className="mt-3 text-[0.82rem] leading-snug text-white/55">
        Assumes spending stays on forecast. Checking pays first, then savings, then the card with no interest added.
        Retirement isn’t touched.
      </p>
    </SidePanel>
  );
}
