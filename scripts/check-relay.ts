import assert from "node:assert/strict";
import { emptyProfile, mergeProfile } from "../src/lib/chat/profile";
import { explicitSoftFacts, onboardingComplete, onboardingReadiness, openingMessages, preferenceReply, reconcileTurn, RelayPatch } from "../src/lib/chat/relay";
import { parseResponseVerdict } from "../src/lib/nemotron/guard";

const first = emptyProfile();
assert.equal(openingMessages(true).length,2);
assert.match(openingMessages(true)[1].content,/let me know when you're ready/i);
assert.equal(onboardingReadiness("Okay!", false),"ready");
assert.equal(onboardingReadiness("No thanks.", false),"later");
assert.equal(onboardingReadiness("ok", true),null);
assert.equal(onboardingReadiness("I'm ready now", true),"ready");
assert.match(openingMessages(false)[0].content,/help today/);
assert.equal(onboardingComplete(false,3,first),false);
assert.equal(onboardingComplete(false,4,first),true);
assert.deepEqual(explicitSoftFacts("What if I spend when I travel?"),[]);
assert.deepEqual(explicitSoftFacts("My roommate shops when stressed"),[]);
const learned = mergeProfile(first,{newFacts:[
  ...explicitSoftFacts("I usually save extra money"),
  ...explicitSoftFacts("I buy coffee when I work late"),
  ...explicitSoftFacts("My goal is to build an emergency fund"),
]});
assert(onboardingComplete(false,1,learned));
assert.match(preferenceReply(learned,false),/saved that in Learned/);
const soft = reconcileTurn(first,learned,"My goal is to build an emergency fund");
assert.equal(soft.userProfilePatch.spendingTriggers,"I buy coffee when I work late");
assert.equal(soft.stateMutations.applied.length,0);
assert.equal(soft.agentRelay.forecaster.reproject,false);

const change = { id:"rent", category:"housing", kind:"level_shift", startOffset:2, everyMonths:1, amount:1500,
  direction:"increase", mode:"set", note:"Rent", evidence:"My rent goes up to $1,500 in March" } as const;
const updated = mergeProfile(learned,{adjustments:[change]});
const relay = reconcileTurn(learned,updated,change.evidence);
assert.deepEqual(relay.stateMutations.applied,[change]);
assert.equal(relay.agentRelay.forecaster.reproject,true);
assert.deepEqual(reconcileTurn(updated,learned,"Cancel my rent plan").stateMutations.removedIds,["rent"]);
assert(!RelayPatch.safeParse({...relay,stateMutations:{applied:[{...change,amount:-20}],removedIds:[]}}).success);
assert.equal(parseResponseVerdict({"User Safety":"safe"}),undefined);
assert.equal(parseResponseVerdict({"Response Safety":true}),undefined);
assert.equal(parseResponseVerdict({"Response Safety":"unsafe","User Safety":"safe"}),"unsafe");
assert.equal(parseResponseVerdict({"Response Safety":" SAFE "}),"safe");
console.log("Onboarding, overseer reconciliation and fail-closed guard checks passed.");
