import assert from "node:assert/strict";
import { chat } from "../src/lib/agents/chatbot";
import { emptyProfile } from "../src/lib/chat/profile";
import { ONBOARDING_QUESTION, onboardingReadiness } from "../src/lib/chat/relay";
import { parseModelJson } from "../src/lib/nemotron/model-json";

const reply = "Great, I'm glad you're ready. What would you like to focus on?";
const input = {
  mode:"reply" as const, isFirstTimeUser:true, brief:null, facts:[], profile:emptyProfile(),
  messages:[{role:"user" as const,content:"im ready"}],
};

async function main() {
  assert.equal(parseModelJson(reply),undefined);
  assert.deepEqual(parseModelJson("Before ```json\n{\"reply\":\"hi\"}\n``` after"),{reply:"hi"});
  assert.deepEqual(parseModelJson('Response: {"reply":"hi"}'),{reply:"hi"});
  assert.equal(parseModelJson('<think>private</think>'),undefined);
  assert.equal(onboardingReadiness("im ready",false),"ready");
  process.env.NVIDIA_API_KEY = "offline-test-fixture";
  let primaryStatus=200, rejected=false, structured=false, backupVerdict="safe", backupCalls=0;
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async (_url,options) => {
    const body=JSON.parse(String(options?.body));
    const guard=String(body.model).includes("safety-guard");
    if (guard && primaryStatus !== 200) return Response.json({error:"checker unavailable"},{status:primaryStatus});
    if (String(body.model).includes("nano-omni")) {
      backupCalls++;
      return Response.json({choices:[{message:{content:JSON.stringify({"Response Safety":backupVerdict})}}]});
    }
    if (!guard) structured ||= body.response_format?.type === "json_object";
    return Response.json({choices:[{message:{content:guard
      ? JSON.stringify({"Response Safety":rejected?"unsafe":"safe"}) : reply}}]});
  };
  try {
    const good=await chat(input);
    assert.equal(good.reply,reply);
    assert.equal(good.safety,"ok");
    assert.deepEqual(good.observations,[]);
    assert.equal(good.askedAbout,"");
    assert(structured);
    primaryStatus=404;
    const recovered=await chat(input);
    assert.equal(recovered.reply,reply);
    assert.equal(recovered.safety,"ok");
    assert.equal(backupCalls,1);
    backupVerdict="unsafe";
    const blocked=await chat(input);
    assert.equal(blocked.reply,ONBOARDING_QUESTION);
    assert.equal(blocked.safety,"fallback");
    assert.deepEqual(blocked.observations,[]);
    backupVerdict="unclear";
    assert.equal((await chat(input)).safety,"fallback");
    const previousBackupCalls=backupCalls;
    primaryStatus=429;
    assert.equal((await chat(input)).safety,"fallback");
    assert.equal(backupCalls,previousBackupCalls);
    primaryStatus=200;
    rejected=true;
    const rejectedReply=await chat(input);
    assert.equal(rejectedReply.reply,ONBOARDING_QUESTION);
    assert.equal(rejectedReply.safety,"fallback");
    assert.equal(backupCalls,previousBackupCalls);
  } finally {
    globalThis.fetch=previousFetch;
  }
  console.log("Plain-text recovery, backup reply review and fail-closed checks passed.");
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
