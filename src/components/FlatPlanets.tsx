"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { FluidEntry } from "@/lib/fluid-config";
import { PLANET_MAX } from "@/lib/finance/graph-data";
import { formatUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";
import { amountsAt, type TrackRecord } from "@/lib/finance/track-record";
import { VERDICT_COLOR } from "./TrackRecordPanel";

/** Whether this browser can draw the 3D scene at all. */
export function hasWebGL(): boolean {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/**
 * The same planets, flat. Many school and library computers have 3D turned off, and the
 * numbers matter more than the view, so the app still works there.
 */
export default function FlatPlanets({
  fluids,
  scrub,
  rewind,
  track,
  onReady,
}: {
  fluids: FluidEntry[];
  scrub: Scrub;
  rewind: Scrub;
  /** Set while the track record is open: planets show what happened, rings what was guessed. */
  track: TrackRecord | null;
  onReady?: () => void;
}) {
  const k = useSyncExternalStore(scrub.subscribe, scrub.get, scrub.get);
  const m = useSyncExternalStore(rewind.subscribe, rewind.get, rewind.get);
  useEffect(() => onReady?.(), [onReady]);
  const SIZE = typeof window !== "undefined" && window.innerWidth < 640 ? 54 : 150;
  const largest = Math.max(PLANET_MAX, ...fluids.map(f => f.data?.radiusAt(k) ?? 0)); // px across for the biggest planet
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 overflow-auto px-6 pb-40 pt-24 text-white max-sm:top-48 max-sm:bottom-44 max-sm:justify-start max-sm:gap-2 max-sm:p-2">
      <ul className="flex max-w-3xl flex-wrap items-center justify-center gap-x-8 gap-y-5 max-sm:grid max-sm:grid-cols-3 max-sm:gap-2">
        {fluids.map((f) => {
          if (!f.data) return null;
          const row = track?.rows.find((r) => r.key === f.data!.key);
          const past = row && amountsAt(row, m);
          const amount = past ? past.actual : f.data.shownAt(k);
          const px = (r: number) => (r / largest) * SIZE;
          const diff = Math.round(amount) - Math.round(f.data.amountAt(0));
          const d = px(f.data.radiusFor(amount));
          const g = past && row ? px(f.data.radiusFor(past.guess)) : 0;
          return (
            <li key={f.id} className="flex w-36 flex-col items-center gap-1.5 text-center max-sm:w-24">
              <span className="relative flex items-center justify-center" style={{ height: SIZE * 0.92, width: SIZE }}>
                <span className="rounded-full" style={{ width: d, height: d, background: `radial-gradient(circle at 35% 30%, #fff8, ${f.color} 45%)` }} />
                {!past && k > 0 && <span className="absolute rounded-full border border-dotted border-white/65" style={{width: px(f.data.radiusAt(0)), height: px(f.data.radiusAt(0))}} />}
                {past && row && (
                  <span className="absolute rounded-full border-2" style={{ width: g, height: g, borderColor: VERDICT_COLOR[row.verdict] }} />
                )}
              </span>
              <span className="text-[1.05rem] leading-tight">
                {f.data.label}
                <span className="block tabular-nums text-white/65">{formatUSD(amount)}{!past && k > 0 && " " + (diff > 0 ? "+" : "") + formatUSD(diff)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="max-w-md text-center text-[0.9rem] text-white/60 max-sm:hidden">
        This browser can’t show 3D, so here are the planets flat. Every number works the same.
      </p>
    </div>
  );
}
