/**
 * Two questions the track record depends on, answered on made-up people:
 *
 *   1. When Orbit draws an "8 in 10" likely range, does the truth land in it 8 times in 10?
 *   2. If a method loses to the simple guess once, should we stop using it?
 *
 *   npx tsx scripts/calibration.ts        (no API key needed)
 *
 * 1,000 people for each demo profile, 36 months each. The methods are picked by the built-in
 * rules, not by Nemotron, so this tests the ranges and the policy, NOT the SI's picks.
 */

import { fit, project, type FitSpec } from "../src/lib/finance/forecast";
import { heuristicChoice } from "../src/lib/finance/projection";
import { PERSONAS, makePersona, type PersonaId } from "../src/lib/finance/synth";
import { HIDDEN_MONTHS as H } from "../src/lib/finance/track-record";

const PEOPLE = 1000;
const MONTHS = 36;
const SIMPLE: FitSpec = { kind: "naive" };

const guess = (y: number[], upTo: number, spec: FitSpec) => project(fit(y.slice(0, upTo), spec), H);
const miss = (y: number[], upTo: number, spec: FitSpec) =>
  guess(y, upTo, spec).reduce((a, p, i) => a + Math.abs(Math.max(0, p.value) - y[upTo + i]), 0) / H;

let hits = 0;
let checks = 0;
for (const id of Object.keys(PERSONAS) as PersonaId[]) {
  const { categories, label } = PERSONAS[id];
  let h = 0;
  let n = 0;
  let dropped = 0;
  let dropWasRight = 0;
  const total = { simple: 0, keep: 0, drop: 0 };
  for (let i = 1; i <= PEOPLE; i++) {
    const p = makePersona({ id, label, categories, nMonths: MONTHS, seed: i * 7919 });
    for (const c of categories) {
      const y = p.series[c.key];
      const T = MONTHS - H; // forecast the last six months from here
      const pick = heuristicChoice(y.slice(0, T), c.kind).spec;
      guess(y, T, pick).forEach((g, k) => {
        n++;
        if (y[T + k] >= g.lo && y[T + k] <= g.hi) h++;
      });
      // how the same rules did one stretch earlier, which is all a drop rule could know
      const before = heuristicChoice(y.slice(0, T - H), c.kind).spec;
      const lost = miss(y, T - H, before) > miss(y, T - H, SIMPLE);
      const keep = miss(y, T, pick);
      const simple = miss(y, T, SIMPLE);
      if (lost) {
        dropped++;
        if (simple < keep) dropWasRight++;
      }
      total.simple += simple;
      total.keep += keep;
      total.drop += lost ? simple : keep;
    }
  }
  hits += h;
  checks += n;
  const better = (x: number) => `${((1 - x / total.simple) * 100).toFixed(1)}% better than the simple guess`;
  console.log(`${label}: ${PEOPLE} people`);
  console.log(`  truth inside the likely range : ${((h / n) * 100).toFixed(1)}% of ${n} forecasts (goal 80%)`);
  console.log(`  always keep the pick          : ${better(total.keep)}`);
  console.log(`  drop it after one loss        : ${better(total.drop)}`);
  console.log(`  dropping was the right call   : ${((dropWasRight / dropped) * 100).toFixed(1)}% of ${dropped} times\n`);
}
console.log(`both profiles: ${((hits / checks) * 100).toFixed(1)}% of ${checks} forecasts landed in range`);
