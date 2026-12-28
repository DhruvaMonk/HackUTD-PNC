import type { CategoryKey } from "./finance/synth";
import { summaryOf, type Projection } from "./finance/projection";

// Rotate the triangular layout into the camera's starting orientation.
function center(right: number, down: number): [number, number, number] {
  const c = Math.cos(0.7), s = Math.sin(0.7);
  return [right * c + down * s, 0, down * c - right * s];
}

export const SYSTEMS = [
  { name: "Cash", center: center(-7.4, 0), color: "#ffce93", keys: ["checking", "housing", "essentials", "discretionary", "subscriptions"] },
  { name: "Wealth", center: center(9.1, -4.8), color: "#9ce6ff", keys: ["savings", "retirement", "crypto"] },
  { name: "Debt", center: center(8.2, 5.25), color: "#ff9c97", keys: ["card"] },
];
export const orbitScale = [1.03, 1.36, 1.64];
export function systemOf(key?: CategoryKey) {
  return SYSTEMS.findIndex(s => s.keys.includes(key ?? ""));
}



export type Destination = "card" | "retirement" | "savings" | "bill";
export type Move = { destination: Destination; amount: number };
export const accounts = { card:"Credit card", retirement:"Retirement", savings:"Savings", bill:"Bill" };
export function balance(p: Projection, key: CategoryKey) {
  return p.categories.find(c => c.key === key)?.history.at(-1) ?? 0;
}

// The demo router can only request a preview. Confirmation is a separate UI action.
export function routeMove(text: string): Move | string | null {
  const t = text.trim().toLowerCase();
  if (!/\b(pay|paid|paying|invest|invested|investing|move|moved|transfer|transferred|put|send|save|saved|deposit|surprise bill|unexpected bill)\b/.test(t)) return null;
  if (/\b(rent|salary|paycheck|raise)\b/.test(t) && !/\b(card|invest|transfer|savings)\b/.test(t)) return null;
  if (/\b(cancel|stop|never|not|don['’]t|roommate|friend|someone|their|his|her)\b/.test(t))
    return "No demo balances changed. I can only preview a move from your own checking account.";
  if (/\b(monthly|every|weekly|daily|annually|per|each)\b/.test(t)) return null;
  const choices: Destination[] = [];
  if (/\b(card|credit card)\b/.test(t)) choices.push("card");
  if (/\b(savings|save|saved)\b/.test(t)) choices.push("savings");
  if (/\b(retirement|invest|invested|investing)\b/.test(t)) choices.push("retirement");
  if (/\bbill\b/.test(t) && !choices.includes("card")) choices.push("bill");
  if (!choices.length && !/\b(transfer|send|move|deposit)\b/.test(t)) return null;
  const values = t.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  if (choices.length !== 1 || values.length !== 1 || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(values[0])
      || /[-%]|\d\s*(?:k\b|thousand|million|percent)|\b(?:from (?:my )?(?!checking\b|my checking\b)|to (?:my )?checking|tomorrow|next|later|instead|bitcoin|crypto|stocks?|etfs?|brokerage|ira|roth)\b/.test(t))
    return "Which one-time move from checking? Try “Pay $200 toward my card” or “Move $100 to savings.” I can also preview a retirement contribution or a bill.";
  const amount = Number(values[0].replaceAll(",",""));
  if (!Number.isFinite(amount) || amount <= 0) return "Use a positive amount in dollars.";
  return { destination:choices[0], amount };
}

export function problem(p: Projection, move: Move) {
  if (!Number.isFinite(move.amount) || move.amount <= 0) return "Choose a positive dollar amount.";
  if (balance(p, "checking") < move.amount) return "That exceeds the demo checking balance. Try a smaller amount.";
  if (move.destination === "card" && balance(p, "card") < move.amount) return "That exceeds the card balance. Try a smaller payment.";
  return null;
}

export function experiment(p: Projection, move: Move): Projection {
  if (problem(p, move)) return p;
  const { destination:to, amount } = move;
  const categories = p.categories.map(c => {
    const delta = c.key === "checking" ? -amount : c.key === to ? (to === "card" ? -amount : amount) : 0;
    if (!delta) return c;
    const history = c.history.slice();
    history[history.length - 1] += delta;
    const shift = (rows: typeof c.forecast) => rows.map((f,i) => {
      // Only transferred dollars get an illustrative return or avoided interest.
      const factor = c.key === "retirement" ? 1.06 ** ((i+1)/12) : c.key === "card" ? 1.02 ** (i+1) : 1;
      const adjust = (v: number) => Math.max(0, v + delta*factor);
      return { value: adjust(f.value), lo: adjust(f.lo), hi: adjust(f.hi) };
    });
    const forecast = shift(c.forecast);
    return { ...c, history, forecast, baseline: shift(c.baseline),
      insight: "This demo includes a one-time move from checking. Future balances are estimates." };
  });
  return { ...p, categories, version: p.version + ":demo:" + to + amount,
    summary: summaryOf(categories,p.horizon), baselineSummary: summaryOf(categories,p.horizon,"baseline") };
}
