/**
 * Checks for the track record, the crash test, the long run, the privacy filter and the one-line insight.
 *
 *   npx tsx scripts/check-features.ts     (run it without NVIDIA_API_KEY set)
 */

import assert from "node:assert/strict";
import { BENCHMARK_MONTHS, cashAt, monthsCovered, planToBenchmark, runCrash, spendingAt } from "../src/lib/finance/crash";
import { buildFinanceScene } from "../src/lib/finance/graph-data";
import { keyInsight } from "../src/lib/finance/insight";
import { LONG_RUN_YEARS, bestAverage, grow, longRun } from "../src/lib/finance/long-run";
import { BILLS, FIRST_YEAR, LAST_YEAR, PRICES, STOCKS } from "../src/lib/finance/market-history";
import { getProjection, versionOf } from "../src/lib/finance/pipeline";
import { applyScenario } from "../src/lib/finance/scenario";
import { PERSONAS, makePersona } from "../src/lib/finance/synth";
import { HIDDEN_MONTHS, amountsAt } from "../src/lib/finance/track-record";
import { createFluid } from "../src/lib/fluid-config";
import { screen } from "../src/lib/nemotron/guard";
import { redact, redactionNotice } from "../src/lib/privacy";
import { guessEmail, keyedHash, lockedText, makeKeys, plainHash, store, unlock } from "../src/lib/vault";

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

  // market history: right length, and multiplied out it matches the published value of $100
  assert.equal(STOCKS.length, LAST_YEAR - FIRST_YEAR + 1);
  assert.equal(BILLS.length, STOCKS.length);
  assert.equal(PRICES.length, STOCKS.length + 1);
  const worth = (r: readonly number[], through: number) =>
    r.slice(0, through - FIRST_YEAR + 1).reduce((a, x) => a * (1 + x / 100), 100);
  for (const [year, value] of [[1931, 55.46], [1954, 783.18], [1974, 3023.54], [2002, 98027.82], [2008, 113030.22], [2025, 1157009.09]])
    assert.ok(Math.abs(worth(STOCKS, year) / value - 1) < 0.0005, `stocks through ${year}`);
  for (const [year, value] of [[1940, 117.28], [1960, 154.15], [1981, 516.63], [2000, 1663.82], [2025, 2578.3]])
    assert.ok(Math.abs(worth(BILLS, year) / value - 1) < 0.0005, `bills through ${year}`);

  // the long run
  near(grow(PRICES.slice(1).map((p, i) => (p / PRICES[i] - 1) * 100), 1950, 10, 50)[10], 6000, 1e-6); // earning exactly inflation = what you put in
  for (const y of LONG_RUN_YEARS) {
    const r = longRun(y, 50);
    assert.equal(r.stretches, STOCKS.length - y + 1);
    assert.equal(r.putIn, 600 * y);
    assert.ok(r.worst.final <= r.middle.final && r.middle.final <= r.best.final);
    assert.equal(r.middle.path.length, y + 1);
    near(longRun(y, 100).worst.final, r.worst.final * 2, 1e-6);
  }
  assert.ok(longRun(20, 50).worst.final < 12000, "the default view must show a stretch that lost money");
  near(bestAverage(10), 20.11, 0.01);

  // private details come out of a message, ordinary money talk stays
  const clean = (t: string) => redact(t).text;
  assert.equal(clean("card 4242 4242 4242 4242"), "card [card number removed]");
  assert.equal(clean("my account is 000123456789"), "my account is [account number removed]");
  assert.equal(clean("ssn 123-45-6789, a@b.co"), "ssn [Social Security number removed], [email removed]");
  assert.equal(clean("call (940) 555-0123"), "call [phone number removed]");
  for (const t of ["save $1,500 more a month for 24 months", "rent went 1300 1350 1400 1450", "by 2026-12-27 I want $12000000", "from 2027 to 2030", "1,234,567,890"])
    assert.equal(clean(t), t, `left alone: ${t}`);
  const both = redact("a@b.co and 000123456789");
  assert.equal(redactionNotice(both.removed), "Took out 1 email and 1 account number before sending.");
  assert.ok(!redactionNotice(both.removed)!.includes("a@b.co"));

  // the data vault: real locks, and neither system gives a person away on its own
  const keys = await makeKeys();
  const mail = "jordan@school.edu";
  assert.equal(await plainHash(" Jordan@School.edu "), "17f051db3d77ab392a996c7c43b907312a6afa0501cb72394d89921f227bb28f");
  assert.equal((await guessEmail(await plainHash(mail), mail)).found, mail);
  assert.equal((await guessEmail(await keyedHash(keys.code, mail), mail)).found, null);
  const v1 = await store(keys, mail, { Rent: 1273 });
  assert.equal(v1.who.code, v1.money.code);
  assert.deepEqual(await unlock(keys.who, v1.who.locked), { email: mail });
  assert.deepEqual(await unlock(keys.money, v1.money.locked), { Rent: 1273 });
  assert.equal(await unlock(keys.money, v1.who.locked), null, "key 2 must not open system 1");
  assert.equal(await unlock(keys.who, v1.money.locked), null, "key 1 must not open system 2");
  assert.notEqual(lockedText(v1.who.locked), lockedText((await store(keys, mail, { Rent: 1273 })).who.locked), "the same record never looks the same twice");
  assert.notEqual((await store(await makeKeys(), mail, {})).who.code, v1.who.code, "new keys, new codes");

  // a planet emptied by a crash comes back when the crash is undone
  const { sim } = createFluid(1, 0, "#ffffff");
  sim.orbitBlend = 1;
  const settle = (k: number, frames: number) => {
    for (let i = 0; i < frames; i++) {
      sim.setPacking(k);
      sim.step(1 / 60);
    }
    const c = sim.centroid([0, 0, 0]);
    let r = 0;
    for (let i = 0; i < sim.count; i++) r = Math.max(r, Math.hypot(sim.pos[i * 3] - c[0], sim.pos[i * 3 + 1] - c[1], sim.pos[i * 3 + 2] - c[2]));
    return r;
  };
  const full = settle(0.9, 240);
  assert.ok(settle(0.2, 240) < full * 0.4);
  assert.ok(settle(0.9, 300) > full * 0.8, "the planet must grow back");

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
