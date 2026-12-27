/**
 * The track record: before anyone trusts a forecast, show how the last one did.
 *
 * Hide the most recent months, forecast them from only the months before, and lay the
 * guess next to what happened. Everything here is plain arithmetic on numbers the user
 * already has. The one thing that comes from the model is WHICH method it picked, and
 * that pick was made without seeing the hidden months (see pipeline.ts).
 *
 * A pick that loses is flagged, not thrown out. Switching to the simple guess after one
 * bad stretch sounds right, but it made forecasts worse: see scripts/calibration.ts.
 */

import { fit, project, type FitSpec } from "./forecast";
import type { CategoryKey, CategorySpec } from "./synth";

/** Months hidden from the forecaster. */
export const HIDDEN_MONTHS = 6;

/** Closer than this (as a share of the simple guess's miss) counts as a tie. */
const TIE = 0.01;

export type TrackVerdict = "beat" | "tied" | "lost";

export type TrackRow = {
  key: CategoryKey;
  label: string;
  kind: CategorySpec["kind"];
  /** The method the SI chose while the hidden months were hidden. */
  model: FitSpec["kind"];
  /** The last amount the forecaster was allowed to see. */
  start: number;
  /** One entry per hidden month: what Orbit guessed, its likely range, and what happened. */
  points: { guess: number; lo: number; hi: number; actual: number }[];
  /** Average distance from the truth, in dollars, for Orbit and for "nothing changes". */
  miss: number;
  simpleMiss: number;
  verdict: TrackVerdict;
  /** How many hidden months landed inside the likely range. */
  inRange: number;
};

export type TrackRecord = {
  /** The month the forecast was made from, then the hidden months. */
  months: string[];
  /** Who picked the methods: the SI, or the built-in rules. */
  source: "nemotron" | "heuristic" | "mixed";
  rows: TrackRow[];
  beat: number;
  tied: number;
  lost: number;
  inRange: number;
  checks: number;
  /** How much closer than "nothing changes" the guesses were, summed over categories. */
  gainPct: number;
};

export type BlindPick = { spec: FitSpec; source: "nemotron" | "heuristic" };

const mean = (xs: number[]) => xs.reduce((a, v) => a + v, 0) / (xs.length || 1);

export function trackRow(spec: CategorySpec, y: number[], pick: FitSpec, hidden = HIDDEN_MONTHS): TrackRow {
  const seen = y.slice(0, y.length - hidden);
  const actual = y.slice(y.length - hidden);
  const path = project(fit(seen, pick), hidden);
  const start = seen[seen.length - 1];
  const points = path.map((p, i) => ({ guess: Math.max(0, p.value), lo: p.lo, hi: p.hi, actual: actual[i] }));
  const miss = mean(points.map((p) => Math.abs(p.guess - p.actual)));
  const simpleMiss = mean(actual.map((v) => Math.abs(v - start)));
  const edge = simpleMiss === 0 ? 0 : (simpleMiss - miss) / simpleMiss;
  return {
    key: spec.key,
    label: spec.label,
    kind: spec.kind,
    model: pick.kind,
    start,
    points,
    miss,
    simpleMiss,
    verdict: Math.abs(edge) < TIE ? "tied" : edge > 0 ? "beat" : "lost",
    inRange: points.filter((p) => p.actual >= p.lo && p.actual <= p.hi).length,
  };
}

export function buildTrackRecord(
  categories: readonly CategorySpec[],
  series: Record<CategoryKey, number[]>,
  months: string[],
  picks: Partial<Record<CategoryKey, BlindPick>>,
): TrackRecord | null {
  const rows: TrackRow[] = [];
  const sources = new Set<BlindPick["source"]>();
  for (const c of categories) {
    const pick = picks[c.key];
    if (!pick || series[c.key].length <= HIDDEN_MONTHS * 2) return null;
    sources.add(pick.source);
    rows.push(trackRow(c, series[c.key], pick.spec));
  }
  const total = (f: (r: TrackRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const count = (v: TrackVerdict) => rows.filter((r) => r.verdict === v).length;
  const simple = total((r) => r.simpleMiss);
  return {
    months: months.slice(-HIDDEN_MONTHS - 1),
    source: sources.size > 1 ? "mixed" : [...sources][0] ?? "heuristic",
    rows,
    beat: count("beat"),
    tied: count("tied"),
    lost: count("lost"),
    inRange: total((r) => r.inRange),
    checks: rows.length * HIDDEN_MONTHS,
    gainPct: simple === 0 ? 0 : ((simple - total((r) => r.miss)) / simple) * 100,
  };
}

/** What really happened / what was guessed, `m` months into the hidden stretch (0 = the start). */
export function amountsAt(row: TrackRow, m: number): { guess: number; actual: number } {
  const at = (f: (p: TrackRow["points"][number]) => number) => {
    const xs = [row.start, ...row.points.map(f)];
    const c = Math.min(Math.max(m, 0), xs.length - 1);
    const i = Math.floor(c);
    const j = Math.min(i + 1, xs.length - 1);
    return xs[i] + (xs[j] - xs[i]) * (c - i);
  };
  return { guess: at((p) => p.guess), actual: at((p) => p.actual) };
}
