import { askPluto } from "@/lib/agents/scenario-intent";
import type { ScenarioIntent } from "@/lib/agents/schemas";
import { screen } from "@/lib/nemotron/guard";
import { redact } from "@/lib/privacy";

const noStore = { headers: { "Cache-Control": "no-store" } };

/** What Pluto says when the safety check rejects a reply, or can't be reached. */
const SAFE_REPLY: Record<ScenarioIntent["kind"], string> = {
  none: "I’d rather not guess on that one. Want to try a what-if instead, like \"save $50 a month\"?",
  scenario: "Here’s that what-if on your planets. It’s an estimate from past patterns, not a promise.",
  priority: "Your orbits are reordered.",
};

/**
 * The what-if endpoint (Pluto's intent router). Its whole job is intent: turn one message into a scenario
 * to overlay, or a plain reply. It never returns a projection — the client runs
 * applyScenario locally so the real projection is never mutated server-side.
 *
 *   POST /api/scenario  { message: string }  ->  ScenarioIntent
 */
export async function POST(request: Request): Promise<Response> {
  let message = "";
  try {
    const body = await request.json();
    message = redact(String(body?.message ?? "").trim()).text.slice(0, 500);
  } catch {
    // fall through to the empty-message reply
  }

  if (!message) {
    return Response.json(
      { kind: "none", reply: "I'm here — ask me anything, or try a what-if like \"save $200 a month\"." } satisfies ScenarioIntent,
      noStore,
    );
  }
  if (!process.env.NVIDIA_API_KEY) {
    return Response.json(
      { kind: "none", reply: "I'm offline right now — the model isn't configured here." } satisfies ScenarioIntent,
      noStore,
    );
  }

  try {
    const { intent } = await askPluto(message);
    // same rule as the main chat: no model-written sentence is shown unchecked. The what-if
    // itself still runs, because our own code does its math.
    const verdict = await screen("The user is asking about their own personal finances.", intent.reply);
    return Response.json(verdict.safe ? intent : { ...intent, reply: SAFE_REPLY[intent.kind] }, noStore);
  } catch {
    return Response.json(
      { kind: "none", reply: "Sorry — my mind went blank there. Try asking again?" } satisfies ScenarioIntent,
      noStore,
    );
  }
}
