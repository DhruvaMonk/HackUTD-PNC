"use client";

import { useMemo } from "react";
import { runCrash, type Crash } from "@/lib/finance/crash";
import type { Projection } from "@/lib/finance/projection";
import { applyScenario, runLength, type Scenario } from "@/lib/finance/scenario";
import { formatUSD } from "@/lib/finance/scene-bridge";

/** What is laid over the real forecast right now, worked out fresh from the latest numbers. */
export function useOverlay(real: Projection | null, scenario: Scenario | null, crash: Crash | null) {
  const crashed = useMemo(() => (real && crash ? runCrash(real, crash) : null), [real, crash]);
  const overlay = useMemo(() => {
    if (!real) return null;
    const over = (projection: Projection, label: string, run: number) => ({
      projection,
      label,
      run,
      delta: projection.summary.netWorth[run] - real.summary.netWorth[run],
    });
    if (crash && crashed) {
      const when = real.futureMonths[crash.at];
      const label = crash.kind === "paycheck" ? `Your paycheck stops in ${when}` : `A ${formatUSD(crash.amount)} bill lands in ${when}`;
      return over(crashed.projection, label, crashed.end);
    }
    return scenario ? over(applyScenario(real, scenario), scenario.label, runLength(real, scenario)) : null;
  }, [real, scenario, crash, crashed]);
  return { overlay, crashed };
}
