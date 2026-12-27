/**
 * In December we went back to the numbers behind the November version and found two mistakes in
 * our own math. This measures what fixing them was worth, on made-up people the app never uses.
 *
 *   npx tsx scripts/method-check.ts        (no API key needed)
 *
 *   1. Compounding growth averaged month-over-month ratios. On noisy balances that runs high.
 *   2. The yearly-pattern score was divided by too many months, so real cycles scored too low
 *      to be used, and the SI was told they weren't there.
 *
 * Both are kept here in their November form, so anyone can check the comparison.
 */

import { evidence, fit, project, type FitSpec } from "../src/lib/finance/forecast";
import { heuristicChoice } from "../src/lib/finance/projection";
import { PERSONAS, makePersona, type CategorySpec, type PersonaId } from "../src/lib/finance/synth";
import { HIDDEN_MONTHS as H } from "../src/lib/finance/track-record";

const PEOPLE = 1000;
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;

/** November's growth forecast: the average ratio, carried on from the last value. */
function novemberGrowth(y: number[]): number[] {
  const g = mean(y.slice(1).map((v, i) => v / y[i]));
  return Array.from({ length: H }, (_, k) => y[y.length - 1] * Math.pow(g, k + 1));
}

function novemberPick(y: number[], kind: CategorySpec["kind"]): FitSpec {
  const e = evidence(y);
  const score = (e.seasonalStrength * (y.length - 12)) / y.length; // undo the fix
  if (score >= 0.25) return { kind: "seasonal", period: 12 };
  if (Math.abs(e.trendPerMonth) < 0.002) return { kind: "naive" };
  return { kind: kind === "balance" || kind === "debt" ? "drift" : "linear" };
}

const missOf = (guess: number[], truth: number[]) => mean(guess.map((g, i) => Math.abs(Math.max(0, g) - truth[i])));
const now = (y: number[], s: FitSpec) => project(fit(y, s), H).map((p) => p.value);

for (const id of Object.keys(PERSONAS) as PersonaId[]) {
  const { categories, label } = PERSONAS[id];
  const total = { nothing: 0, november: 0, growthFixed: 0, bothFixed: 0 };
  for (let i = 1; i <= PEOPLE; i++) {
    const p = makePersona({ id, label, categories, nMonths: 36, seed: 900_001 + i * 7919 });
    for (const c of categories) {
      const seen = p.series[c.key].slice(0, -H);
      const truth = p.series[c.key].slice(-H);
      const pick = novemberPick(seen, c.kind);
      total.nothing += missOf(Array(H).fill(seen[seen.length - 1]), truth);
      total.november += missOf(pick.kind === "drift" ? novemberGrowth(seen) : now(seen, pick), truth);
      total.growthFixed += missOf(now(seen, pick), truth);
      total.bothFixed += missOf(now(seen, heuristicChoice(seen, c.kind).spec), truth);
    }
  }
  const pct = (x: number) => `${((1 - x / total.nothing) * 100).toFixed(1)}%`;
  console.log(`${label}: ${PEOPLE} people, ${PEOPLE * categories.length * H} hidden months`);
  console.log(`  closer than "nothing changes", November math : ${pct(total.november)}`);
  console.log(`  after fixing compounding growth              : ${pct(total.growthFixed)}`);
  console.log(`  after fixing the yearly-pattern score too    : ${pct(total.bothFixed)}\n`);
}
console.log("The methods here are picked by our built-in rules, not the SI. scripts/si-study.ts tests the SI.");
