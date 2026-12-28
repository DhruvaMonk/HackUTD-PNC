"use client";

import { useSyncExternalStore } from "react";
import { formatUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";
import { HIDDEN_MONTHS, type TrackRecord, type TrackRow } from "@/lib/finance/track-record";
import type { PersonaId } from "@/lib/finance/synth";
import { Divider } from "./Ornaments";
import { SidePanel } from "./SidePanel";

/** Shared with the rings around the planets, so the colours mean the same thing in both places. */
export const VERDICT_COLOR = { beat: "#6ee7b7", tied: "#cbd5e1", lost: "#fcd34d" } as const;
const VERDICT_TEXT = {
  beat: "Beat the simple guess",
  tied: "Tied the simple guess",
  lost: "Lost to the simple guess",
} as const;

const METHOD: Record<TrackRow["model"], string> = {
  naive: "no change",
  drift: "steady growth",
  linear: "a steady trend",
  seasonal: "a yearly cycle",
};

/**
 * How the built-in rules did on 1,000 made-up people per profile, from scripts/calibration.ts
 * (Dec 27, 2026). A single track record is one draw; this is what to expect on average.
 */
const POPULATION_GAIN: Record<PersonaId, number> = { tristan: 41, yuva: 34 };

/** Guess (line), likely range (band) and what happened (dots) for the hidden months. */
function MiniChart({ row, at }: { row: TrackRow; at: number }) {
  const W = 132;
  const H = 40;
  const all = [row.start, ...row.points.flatMap((p) => [p.lo, p.hi, p.actual])];
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 1;
  const x = (i: number) => 4 + (i / HIDDEN_MONTHS) * (W - 8);
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  const color = VERDICT_COLOR[row.verdict];
  const line = [row.start, ...row.points.map((p) => p.guess)].map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const band =
    `${x(0)},${y(row.start)} ` +
    row.points.map((p, i) => `${x(i + 1)},${y(p.hi)}`).join(" ") +
    " " +
    [...row.points].reverse().map((p, i) => `${x(HIDDEN_MONTHS - i)},${y(p.lo)}`).join(" ");
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden className="shrink-0">
      <polygon points={band} fill={color} opacity={0.16} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={1.6} />
      {row.points.map((p, i) => (
        <circle key={i} cx={x(i + 1)} cy={y(p.actual)} r={2.4} fill="#fff" opacity={i + 1 <= at + 0.01 ? 1 : 0.22} />
      ))}
    </svg>
  );
}

/**
 * Orbit's own report card: what it would have guessed six months ago, next to what
 * happened. Shown before the future, because that is the order trust should come in.
 */
export default function TrackRecordPanel({
  open,
  track,
  person,
  rewind,
  onClose,
}: {
  open: boolean;
  track: TrackRecord;
  person: PersonaId;
  rewind: Scrub;
  onClose: () => void;
}) {
  const m = useSyncExternalStore(rewind.subscribe, rewind.get, rewind.get);
  const step = Math.round(m);
  const who = track.source === "nemotron" ? "The SI" : track.source === "heuristic" ? "Built-in rules" : "The SI and built-in rules";
  const better = Math.round(Math.abs(track.gainPct));
  return (
    <SidePanel
      open={open}
      title="Track record"
      subtitle={`We hid ${track.months[1]} to ${track.months[HIDDEN_MONTHS]}, then made Orbit guess`}
      onClose={onClose}
    >
      <p className="text-[1.15rem] leading-snug">
        Orbit’s guesses were{" "}
        <strong className={track.gainPct >= 0 ? "text-emerald-300" : "text-amber-200"}>
          {better}% {track.gainPct >= 0 ? "closer" : "further off"}
        </strong>{" "}
        than assuming nothing changes.
      </p>
      <ul className="mt-2 space-y-0.5 text-[0.95rem] text-white/75">
        <li>
          {track.beat} of {track.rows.length} beat the simple guess, {track.lost} lost{track.tied ? `, ${track.tied} tied` : ""}.
        </li>
        <li>
          One person can be lucky or unlucky. On 1,000 synthetic profiles like this one, our rules were{" "}
          {POPULATION_GAIN[person]}% closer.
        </li>
        <li>
          The truth landed in the likely range {track.inRange} of {track.checks} times. The goal is 8 in 10.
        </li>
      </ul>

      <label className="mt-3 block">
        <span className="flex items-baseline justify-between text-[0.95rem] text-white/75">
          <span>{step === 0 ? `${track.months[0]}: last month Orbit could see` : `Reveal through ${track.months[step]}`}</span>
        </span>
        <input
          type="range"
          min={0}
          max={HIDDEN_MONTHS}
          step={0.05}
          value={m}
          onChange={(e) => rewind.set(parseFloat(e.target.value))}
          aria-label="Reveal the hidden months"
          aria-valuetext={track.months[step]}
          className="slider mt-1 w-full"
          style={{ "--fill": `${(m / HIDDEN_MONTHS) * 100}%` } as React.CSSProperties}
        />
      </label>
      <p className="text-[0.85rem] leading-snug text-white/60">
        In space, the planet is what happened and the ring is what Orbit guessed. In the charts, dots are what happened and
        the line is the guess.
      </p>

      <Divider className="my-3" />

      <ul className="space-y-3">
        {track.rows.map((r) => {
          const p = r.points[Math.max(step, 1) - 1];
          return (
            <li key={r.key} className="flex items-center gap-3">
              <div className="min-w-0 flex-1 leading-snug">
                <p className="text-[1.02rem] font-semibold">{r.label}</p>
                <p className="text-[0.85rem]" style={{ color: VERDICT_COLOR[r.verdict] }}>
                  {VERDICT_TEXT[r.verdict]}
                </p>
                <p className="text-[0.85rem] text-white/65" title={`${who} picked ${METHOD[r.model]}`}>
                  Guessed {formatUSD(p.guess)}, was {formatUSD(p.actual)}
                </p>
              </div>
              <MiniChart row={r} at={m} />
            </li>
          );
        })}
      </ul>

      <Divider className="my-3" />
      <p className="text-[0.88rem] leading-snug text-white/65">
        {who} chose each method without seeing the hidden months. A pick that loses gets flagged, not dropped: when we tested
        dropping them on 2,000 synthetic profiles, the forecasts got worse.
      </p>
    </SidePanel>
  );
}
