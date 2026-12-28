import * as z from "zod";
import { DirectorTopic } from "@/lib/director";
import { callTier } from "@/lib/nemotron/client";
import { redact } from "@/lib/privacy";

const RequestBody = z.object({ question:z.string().min(1).max(500) });
const Selection = z.object({ topic:DirectorTopic.nullable() });
export async function POST(request: Request) {
  const body = RequestBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ topic:null }, { status:400 });
  if (!process.env.NVIDIA_API_KEY) return Response.json({topic:null});
  try {
    const result = await callTier({
      label:"director", tier:"fast", schema:Selection, temperature:0,
      system:"Pick one educational scene matching the question: income-loss, inflation (on savings), or watch (largest changes). If there is no match, return null. Return JSON with only the topic. Never write advice, amounts, or scene actions.",
      user:redact(body.data.question).text,
    });
    return Response.json(result.data);
  } catch {
    return Response.json({topic:null});
  }
}
