import assert from "node:assert/strict";
import { explicitUpdate } from "../src/lib/chat/explicit";
import { emptyProfile, profileForPrompt } from "../src/lib/chat/profile";
import { applyScenario } from "../src/lib/finance/scenario";
import { getProjection } from "../src/lib/finance/pipeline";
import { buildFinanceScene } from "../src/lib/finance/graph-data";

async function check() {
  assert(!process.env.NVIDIA_API_KEY);
  const base = await getProjection();
  const preview = applyScenario(base, {label:"Cut", deltas:[{category:"discretionary", amount:-100, cadence:"monthly", months:12}]});
  const checking = (p: typeof base) => p.categories.find(c => c.key === "checking")!.forecast[11].value;
  assert.equal(Math.round(checking(preview) - checking(base)), 1200);
  assert.equal(Math.round(preview.summary.netWorth[12] - base.summary.netWorth[12]), 1200);
  const run = (text: string, profile = emptyProfile()) => explicitUpdate(text, profile, base.futureMonths)!;
  const rent = "my rent goes up to $1,500 in March";
  const first = run(rent).profile;
  const repeated = run(rent, first).profile;
  assert.equal(repeated.adjustments.length, 1);
  const plan = repeated.adjustments[0];
  const index = plan.startOffset - 1;
  assert.match(base.futureMonths[index], /^Mar /);
  const updated = await getProjection({ adjustments: repeated.adjustments });
  const housing = updated.categories.find(c => c.key === "housing")!;
  const original = base.categories.find(c => c.key === "housing")!;
  assert.deepEqual(housing.forecast.slice(0, index), original.forecast.slice(0, index));
  assert.equal(housing.forecast[index].value, 1500);
  assert.equal(housing.plans[0].change?.before, original.forecast[index].value);
  assert.equal(housing.plans[0].change?.after, 1500);
  assert.deepEqual(run("My roommate’s rent is $1,500").profile, emptyProfile());
  const scene = buildFinanceScene(updated);
  const card = scene.graphs.find(g => g.cat.key === "card")!;
  const ratio = card.radiusFor(371336) / card.radiusFor(3264);
  assert(Math.abs(ratio - 4.84) < 0.05);
  console.log("Debt diameter ratio", ratio);
  scene.setMode("raw");
  for (const g of scene.graphs) assert.equal(g.shownAt(24), g.amountAt(0));
  for (const [message, kind] of [
    ["I order food whenever I'm stressed", "habit"],
    ["I check my balance every day because money makes me nervous", "habit"],
    ["I'm saving for a car", "goal"],
  ]) {
    const p = run(message).profile;
    assert.equal(p.facts[0].kind, kind);
    assert.equal(p.facts[0].evidence, message);
    assert(profileForPrompt(p).includes(message));
    assert.equal(p.adjustments.length, 0);
  }
  console.log("Pluto local checks passed", base.futureMonths[index], housing.plans[0].change?.before, housing.forecast[index].value);
}
check();
