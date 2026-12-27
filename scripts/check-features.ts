/**
 * Checks for the track record, the crash test and the one-line insight.
 *
 *   npx tsx scripts/check-features.ts     (run it without NVIDIA_API_KEY set)
 */

import assert from "node:assert/strict";
import { BENCHMARK_MONTHS, cashAt, monthsCovered, planToBenchmark, runCrash, spendingAt } from "../src/lib/finance/crash";
import { buildFinanceScene } from "../src/lib/finance/graph-data";
import { keyInsight } from "../src/lib/finance/insight";
import { getProjection, versionOf } from "../src/lib/finance/pipeline";
import { applyScenario } from "../src/lib/finance/scenario";
import { PERSONAS, makePersona } from "../src/lib/finance/synth";
import { HIDDEN_MONTHS, amountsAt } from "../src/lib/finance/track-record";
import { screen } from "../src/lib/nemotron/guard";

const near = (a: number, b: number, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const cat = (p: Awaited<ReturnType<typeof getProjection>>, k: string) => p.categories.find((c) => c.key === k)!;

async function main() {
  assert.ok(!process.env.NVIDIA_API_KEY, "run this without a key: it checks what happens when the SI is unreachable");
  const student = await getProjection({ persona: "tristan" });
  const pro = await getProjection({ persona: "yuva" });

  // the saved picks load, whatever month it is
  assert.equal(student.stale, true, "the shipped snapshot should match today's history");
  assert.equal(student.agent.live, true);
  for (const endMonth of [0, 5, 10]) {
    const later = makePersona({ ...PERSONAS.tristan, categories: PERSONAS.tristan.categories, nMonths: 36, endYear: 2027, endMonth });
    assert.equal(versionOf(later), student.version, "the version must not depend on the month");
  }

  // track record: matches the Nov 8 test
  const t = student.track!;
  assert.equal(t.source, "nemotron");
  assert.equal(t.months.length, HIDDEN_MONTHS + 1);
  near(t.gainPct, 24.66, 0.05);
  assert.deepEqual([t.beat, t.tied, t.lost], [6, 1, 2]);
  assert.equal(t.checks, 54);
  for (const r of t.rows) {
    const y = cat(student, r.key).history;
    assert.deepEqual(r.points.map((p) => p.actual), y.slice(-HIDDEN_MONTHS));
    assert.equal(r.start, y[y.length - HIDDEN_MONTHS - 1]);
    near(amountsAt(r, 0).guess, r.start);
    near(amountsAt(r, HIDDEN_MONTHS).actual, y[y.length - 1]);
  }
  assert.equal(pro.track!.source, "heuristic", "without a key the built-in rules are named as the source");

  // crash test
  for (const p of [student, pro]) {
    const frozen = JSON.stringify(p);
    for (const at of [0, 7, 24]) {
      const r = runCrash(p, { kind: "paycheck", amount: 0, at });
      // paying month by month really does empty the cash when it says so
      let cash = cashAt(p, at);
      for (let i = 1; i <= Math.floor(r.covered); i++) cash -= spendingAt(p, at + i);
      assert.ok(cash >= 0 && cash < spendingAt(p, at + Math.floor(r.covered) + 1));
      assert.equal(r.runsOut, p.futureMonths[at + Math.floor(r.covered)]);
      near(cat(r.projection, "savings").forecast[r.end - 1].value, 0);
      // money is conserved: what the cash couldn't cover is on the card
      let spent = 0;
      for (let k = at + 1; k <= r.end; k++) spent += spendingAt(p, k);
      near(r.toCard, spent - cashAt(p, at), 0.05);
      // nothing before the hit changes
      for (const c of p.categories)
        for (let k = 0; k < at; k++) assert.equal(cat(r.projection, c.key).forecast[k].value, c.forecast[k].value);
    }
    const small = runCrash(p, { kind: "bill", amount: 400, at: 0 });
    near(small.toCard, 0);
    near(small.covered, monthsCovered(p, 0, cashAt(p, 0) - 400));
    const huge = runCrash(p, { kind: "bill", amount: cashAt(p, 0) + 1000, at: 0 });
    near(huge.toCard, 1000);
    near(huge.covered, 0);
    assert.equal(JSON.stringify(p), frozen, "a crash must never change the real forecast");
  }
  const plan = planToBenchmark(student)!;
  assert.ok(monthsCovered(applyScenario(student, plan.scenario), 12) >= BENCHMARK_MONTHS, "the option must do what it says");
  assert.ok(monthsCovered(student, 12, cashAt(student, 12) + (plan.monthly - 5) * 12) < BENCHMARK_MONTHS, "and be the smallest");
  assert.equal(planToBenchmark(pro), null);

  // insight, and planet sizes
  assert.equal(keyInsight(student, 0)!.key, "card");
  for (const g of buildFinanceScene(student).graphs) near(g.radiusFor(g.amountAt(3)), g.radiusAt(3), 1e-9);

  // the safety check fails closed: no key means no verdict, and no verdict means not safe
  const v = await screen("hi", "hello");
  assert.equal(v.safe, false);
  assert.equal(v.unavailable, true);

  const c = runCrash(student, { kind: "paycheck", amount: 0, at: 0 });
  console.log("all checks passed");
  console.log(`student: ${c.covered.toFixed(1)} months of cash, short from ${c.runsOut}; $${plan.monthly}/month reaches ${BENCHMARK_MONTHS} by ${plan.by}`);
  console.log(`early career: ${runCrash(pro, { kind: "paycheck", amount: 0, at: 0 }).covered.toFixed(1)} months`);
  console.log(`track record: ${t.gainPct.toFixed(1)}% closer, in range ${t.inRange}/${t.checks}`);
  console.log(keyInsight(student, 0)!.text);
  console.log(keyInsight(pro, 0)!.text);
}

main();
