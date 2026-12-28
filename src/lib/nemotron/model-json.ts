/** Keep internal reasoning out of both parser recovery and visible reply text. */
export function modelText(raw: string) {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/<think>[\s\S]*$/i, "").trim();
}

export function parseModelJson(raw: string): unknown {
  const text = modelText(raw);
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  const object = start >= 0 && end > start ? text.slice(start, end + 1) : undefined;
  for (const candidate of [text, fence, object]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // Try the next representation. Callers still have to validate the schema.
    }
  }
  return undefined;
}
