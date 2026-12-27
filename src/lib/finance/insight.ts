/**
 * The one thing worth noticing right now, in one sentence. Picks the category with the
 * biggest unwelcome move in the year after the scrubbed month. Computed, never generated.
 */

import type { CategoryProjection, Projection } from "./projection";
import type { CategoryKey } from "./synth";

export type KeyInsight = {
  key: CategoryKey;
  text: string;
  /** Months from today when it starts and when it is at its worst. */
  from: number;
  to: number;
};

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** A monthly amount that moves matters more than a one-time change of the same size. */
const FLOW_WEIGHT = 3;
/** Smaller moves than this share of the amount are not news. */
const WORTH_SAYING = 0.05;

export function keyInsight(p: Projection, k: number, window = 12): KeyInsight | null {
  const from0 = Math.max(0, Math.min(Math.round(k), p.horizon));
  const to0 = Math.min(from0 + window, p.horizon);
  const month = (i: number) => (i <= 0 ? "now" : p.futureMonths[i - 1]);
  let best: { c: CategoryProjection; i: number; j: number; score: number } | null = null;

  for (const c of p.categories) {
    if (c.key === "income") continue; // not a planet, so there is nothing to point at
    const at = (i: number) => (i <= 0 ? c.history[c.history.length - 1] : c.forecast[i - 1].value);
    const upIsBad = c.kind === "debt" || c.kind === "outflow";
    const flow = c.kind === "outflow" || c.kind === "inflow";
    let lowest = from0; // where the best possible "before" sits so far
    for (let j = from0; j <= to0; j++) {
      if (upIsBad ? at(j) < at(lowest) : at(j) > at(lowest)) lowest = j;
      const move = Math.abs(at(j) - at(lowest));
      if (move < WORTH_SAYING * Math.max(at(lowest), 1)) continue;
      const score = move * (flow ? FLOW_WEIGHT : 1);
      if (!best || score > best.score) best = { c, i: lowest, j, score };
    }
  }
  if (!best) return null;
  const { c, i, j } = best;
  const at = (x: number) => (x <= 0 ? c.history[c.history.length - 1] : c.forecast[x - 1].value);
  const up = at(j) > at(i);
  const name = c.key === "discretionary" ? "discretionary spending" : c.label.toLowerCase();
  const when = i <= 0 ? `by ${month(j)}` : `between ${month(i)} and ${month(j)}`;
  return {
    key: c.key,
    text: `Watch your ${name}: it ${up ? "climbs" : "falls"} from ${usd(at(i))} to ${usd(at(j))} ${when}.`,
    from: i,
    to: j,
  };
}
