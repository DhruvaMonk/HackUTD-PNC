/**
 * Does the SI earn its job? The track record in the app is one made-up student. This runs the
 * same hidden-months test on many made-up people with the real SI, and compares it with our
 * simple built-in rules and with assuming nothing changes.
 *
 *   npx tsx scripts/si-study.ts            20 people (10 of each profile), about 10 minutes
 *   npx tsx scripts/si-study.ts 40         more people
 *
 * Needs NVIDIA_API_KEY in .env.local. Every person has 9 categories and each category is one
 * call, kept under 30 calls a minute. Finished calls are saved in si-study-progress.jsonl, so if
 * it stops you can run the same command and it carries on. The summary goes to
 * si-study-results.json.
 *
 * Whatever comes out gets reported, including if the rules win.
 */

import "./env"; // must come before anything reading process.env

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { chooseModel } from "../src/lib/agents/estimator";
import type { FitSpec } from "../src/lib/finance/forecast";
import { heuristicChoice } from "../src/lib/finance/projection";
import { PERSONAS, makePersona, type PersonaId } from "../src/lib/finance/synth";
import { HIDDEN_MONTHS as H, trackRow } from "../src/lib/finance/track-record";

const PEOPLE = Math.max(2, Math.round(Number(process.argv[2] ?? 20)));
const PROGRESS = "si-study-progress.jsonl";
const RESULTS = "si-study-results.json";
const GAP_MS = 2_100; // between calls: the free NVIDIA tier allows about 40 a minute

type Pick = { id: string; spec: FitSpec; asked: string; confidence: number; tier: string; overruled: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const people = Array.from({ length: PEOPLE }, (_, i) => {
  const profile: PersonaId = i % 2 ? "yuva" : "tristan";
  // seeds the app never uses, so nobody can say the test was tuned on these people
  return makePersona({ ...PERSONAS[profile], categories: PERSONAS[profile].categories, nMonths: 36, seed: 500_009 + i * 104_729 });
});

async function ask(id: string, input: Parameters<typeof chooseModel>[0]): Promise<Pick> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { spec, choice, record } = await chooseModel(input);
      return { id, spec, asked: choice.kind, confidence: choice.confidence, tier: record.tier, overruled: choice.kind !== spec.kind };
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(attempt * 15_000);
    }
  }
}

async function main() {
  if (!process.env.NVIDIA_API_KEY) {
    console.error("NVIDIA_API_KEY is not set. Put it in .env.local, then run this again.");
    process.exit(1);
  }
  const done = new Map<string, Pick>();
  if (existsSync(PROGRESS))
    for (const line of readFileSync(PROGRESS, "utf8").split("\n")) {
      if (!line) continue;
      const p = JSON.parse(line) as Pick;
      done.set(p.id, p);
    }

  const jobs = people.flatMap((person, i) => person.categories.map((c) => ({ i, c, id: `${i}:${person.id}:${c.key}` })));
  let next = Date.now();
  let finished = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const person = people[job.i];
        if (!done.has(job.id)) {
          const wait = Math.max(0, next - Date.now());
          next = Math.max(next, Date.now()) + GAP_MS;
          await sleep(wait);
          const pick = await ask(job.id, {
            label: job.c.label,
            kind: job.c.kind,
            months: person.months.slice(0, -H),
            values: person.series[job.c.key].slice(0, -H), // the last six months stay hidden
          });
          done.set(job.id, pick);
          appendFileSync(PROGRESS, JSON.stringify(pick) + "\n");
        }
        finished++;
        if (finished % 9 === 0) console.log(`${finished} of ${PEOPLE * 9} categories done`);
      }
    }),
  );

  const each = people.map((person, i) => {
    const sum = { simple: 0, rules: 0, si: 0 };
    const seen = { inRange: 0, checks: 0, same: 0, overruled: 0, beat: 0 };
    for (const c of person.categories) {
      const y = person.series[c.key];
      const pick = done.get(`${i}:${person.id}:${c.key}`)!;
      const rule = heuristicChoice(y.slice(0, -H), c.kind).spec;
      const si = trackRow(c, y, pick.spec);
      sum.simple += si.simpleMiss;
      sum.si += si.miss;
      sum.rules += trackRow(c, y, rule).miss;
      seen.inRange += si.inRange;
      seen.checks += H;
      if (pick.spec.kind === rule.kind) seen.same++;
      if (pick.overruled) seen.overruled++;
      if (si.verdict === "beat") seen.beat++;
    }
    const gain = (miss: number) => (1 - miss / sum.simple) * 100;
    return { profile: person.label, si: gain(sum.si), rules: gain(sum.rules), ...seen };
  });

  const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
  const total = (f: (e: (typeof each)[number]) => number) => each.reduce((a, e) => a + f(e), 0);
  const edge = each.map((e) => e.si - e.rules);
  // how much that edge could move with a different group of people: resample them 4,000 times
  let seed = 1;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const means = Array.from({ length: 4000 }, () => mean(edge.map(() => edge[Math.floor(rand() * edge.length)]))).sort((a, b) => a - b);
  const round = (x: number) => Math.round(x * 10) / 10;
  const n = PEOPLE * 9;
  const results = {
    ranAt: new Date().toISOString(),
    people: PEOPLE,
    forecasts: n * H,
    siBetterThanNoChange: round(mean(each.map((e) => e.si))),
    rulesBetterThanNoChange: round(mean(each.map((e) => e.rules))),
    edge: round(mean(edge)),
    edgeRange95: [round(means[100]), round(means[3899])],
    peopleSiBeatRules: edge.filter((x) => x > 0.05).length,
    peopleTied: edge.filter((x) => Math.abs(x) <= 0.05).length,
    peopleRulesWon: edge.filter((x) => x < -0.05).length,
    truthInRangePct: round((total((e) => e.inRange) / total((e) => e.checks)) * 100),
    categoriesBeatNoChangePct: round((total((e) => e.beat) / n) * 100),
    sameMethodAsRulesPct: round((total((e) => e.same) / n) * 100),
    codeOverruledSi: total((e) => e.overruled),
  };
  writeFileSync(RESULTS, JSON.stringify(results, null, 2) + "\n");

  console.log(`\n${PEOPLE} made-up people, ${results.forecasts} forecasts of hidden months`);
  console.log(`  the SI picks       : ${results.siBetterThanNoChange}% closer than assuming nothing changes`);
  console.log(`  our simple rules   : ${results.rulesBetterThanNoChange}% closer`);
  console.log(`  SI minus rules     : ${results.edge} points (95% range ${results.edgeRange95[0]} to ${results.edgeRange95[1]})`);
  console.log(`  people             : SI closer for ${results.peopleSiBeatRules}, tied ${results.peopleTied}, rules closer for ${results.peopleRulesWon}`);
  console.log(`  truth in the range : ${results.truthInRangePct}% (goal 80%)`);
  console.log(`  code overruled SI  : ${results.codeOverruledSi} of ${n} times`);
  const [lo, hi] = results.edgeRange95;
  console.log(
    lo > 0 ? "\nThe SI's picks beat our rules here." : hi < 0 ? "\nOur rules beat the SI's picks here." : "\nToo close to call: the SI and the rules did about the same.",
  );
  console.log(`Saved in ${RESULTS}. Send that file to Claude to put the numbers in the proposal.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.replace(/nvapi-[\w-]+/g, "nvapi-***") : e);
  console.error("Run the same command again to carry on from here.");
  process.exit(1);
});
