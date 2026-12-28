import * as z from "zod";
import { CATEGORY_KEYS } from "./agents/chat-schemas";

export const DirectorTopic = z.enum(["income-loss", "inflation", "watch"]);
export type DirectorTopic = z.infer<typeof DirectorTopic>;
const month = z.number().int().min(0).max(120);
export const DirectorMove = z.discriminatedUnion("kind", [
  z.object({kind:z.literal("focus"),category:z.enum([...CATEGORY_KEYS,"crypto"])}),
  z.object({kind:z.literal("month"),month}),
  z.object({kind:z.literal("income-loss")}),
  z.object({kind:z.literal("purchasing-power"),month}),
]);
export const DirectorSequence = z.array(DirectorMove).min(2).max(5);
export type DirectorMove = z.infer<typeof DirectorMove>;

export function sceneQuestion(question: string): DirectorTopic | null {
  if (/what (?:happens|would happen) if (?:i lose my (?:job|income)|my (?:paycheck|income) stops)/i.test(question)) return "income-loss";
  if (/\binflation\b.*\bsavings\b|\bsavings\b.*\binflation\b/i.test(question)) return "inflation";
  if (/\bwhat should i (?:be )?watch(?:ing)?\b/i.test(question)) return "watch";
  return null;
}
