/**
 * The crash test: hit the forecast with a bad month and see how long the money lasts.
 *
 * Deterministic, no model call. The rules are simple on purpose, and the panel says them:
 *   - when the paycheck stops, spending carries on as forecast;
 *   - checking pays first, then savings; retirement is not touched;
 *   - once both are empty, the shortfall goes on the credit card (no interest is added).
 */

import { summaryOf, type CategoryProjection, type Projection } from "./projection";
import type { Scenario } from "./scenario";
import type { CategoryKey } from "./synth";

/**
 * Three months of expenses is the yardstick the Federal Reserve asks U.S. adults about
 * every year. In its 2025 survey 55% had it, and 37% of adults aged 18 to 29 did.
 */
export const BENCHMARK_MONTHS = 3;
export const BENCHMARK = { all: 55, young: 37 } as const;

export type Crash = {
  kind: "paycheck" | "bill";
  /** The size of the surprise bill. Ignored for a lost paycheck. */
  amount: number;
  /** Months from today when it hits (0 = now). */
  at: number;
};

const SPENDING: CategoryKey[] = ["housing", "essentials", "discretionary", "subscriptions"];

const amountAt = (c: CategoryProjection | undefined, k: number) => {
  if (!c) return 0;
  return k <= 0 ? c.history[c.history.length - 1] : c.forecast[Math.min(k, c.forecast.length) - 1].value;
};
const find = (p: Projection, key: CategoryKey) => p.categories.find((c) => c.key === key);

/** Forecast monthly spending `k` months from today. */
export const spendingAt = (p: Projection, k: number) =>
  SPENDING.reduce((a, key) => a + amountAt(find(p, key), k), 0);

/** Money that can be spent tomorrow: checking plus savings. */
export const cashAt = (p: Projection, k: number) =>
  amountAt(find(p, "checking"), k) + amountAt(find(p, "savings"), k);

/** How many months `cash` covers forecast spending, starting the month after `at`. */
export function monthsCovered(p: Projection, at: number, cash = cashAt(p, at)): number {
  let left = cash;
  for (let i = 1; at + i <= p.horizon; i++) {
    const cost = spendingAt(p, at + i);
    if (left < cost) return i - 1 + (cost > 0 ? Math.max(left, 0) / cost : 0);
    left -= cost;
  }
  return p.horizon - at;
}

export type CrashResult = {
  projection: Projection;
  /** Months of spending the cash covers, right after the hit. */
  covered: number;
  /** The last month to look at: where the damage shows. */
  end: number;
  /** First month the cash can't pay for, as a label; null when it lasts past the forecast. */
  runsOut: string | null;
  /** What ends up on the card by `end`, on top of the normal forecast. */
  toCard: number;
};

export function runCrash(base: Projection, crash: Crash): CrashResult {
  const at = Math.max(0, Math.min(Math.round(crash.at), base.horizon - 1));
  const bill = crash.kind === "bill" ? Math.max(0, crash.amount) : 0;
  const cash = Math.max(0, cashAt(base, at) - bill);
  const covered = monthsCovered(base, at, cash);
  const outMonth = at + Math.floor(covered) + 1;
  const end = Math.min(crash.kind === "paycheck" ? outMonth + 2 : at + 1, base.horizon);

  // walk forward from the hit, month by month, paying from checking, then savings, then the card
  const change: Partial<Record<CategoryKey, number[]>> = {
    income: [], checking: [], savings: [], card: [],
  };
  let checking = amountAt(find(base, "checking"), at);
  let savings = amountAt(find(base, "savings"), at);
  let owed = 0;
  const pay = (cost: number) => {
    const a = Math.min(checking, cost);
    checking -= a;
    const b = Math.min(savings, cost - a);
    savings -= b;
    owed += cost - a - b;
  };
  let paidFromChecking = 0;
  let paidFromSavings = 0;
  if (crash.kind === "bill") {
    const c0 = checking;
    const s0 = savings;
    pay(bill);
    paidFromChecking = c0 - checking;
    paidFromSavings = s0 - savings;
  }
  for (let k = at + 1; k <= base.horizon; k++) {
    if (crash.kind === "paycheck") {
      pay(spendingAt(base, k));
      change.income!.push(0);
      change.checking!.push(checking);
      change.savings!.push(savings);
    } else {
      // a one-time bill: income and habits carry on, from a lower starting point
      change.income!.push(amountAt(find(base, "income"), k));
      change.checking!.push(Math.max(0, amountAt(find(base, "checking"), k) - paidFromChecking));
      change.savings!.push(Math.max(0, amountAt(find(base, "savings"), k) - paidFromSavings));
    }
    change.card!.push(amountAt(find(base, "card"), k) + owed);
  }

  const categories = base.categories.map((c) => {
    const next = change[c.key];
    if (!next) return c;
    const edit = (rows: CategoryProjection["forecast"]) =>
      rows.map((r, i) => (i < at ? r : { value: next[i - at], lo: next[i - at], hi: next[i - at] }));
    return { ...c, forecast: edit(c.forecast), baseline: edit(c.baseline) };
  });

  const card = find(base, "card");
  return {
    projection: {
      ...base,
      version: `${base.version}!${crash.kind}-${bill}-${at}`,
      categories,
      summary: summaryOf(categories, base.horizon, "forecast"),
      baselineSummary: summaryOf(categories, base.horizon, "baseline"),
    },
    covered,
    end,
    runsOut: outMonth <= base.horizon ? base.futureMonths[outMonth - 1] : null,
    toCard: Math.max(0, (change.card![end - at - 1] ?? 0) - amountAt(card, end)),
  };
}

/** A way to the three-month mark: the smallest extra saving, in $5 steps, that gets there in `within` months. */
export function planToBenchmark(p: Projection, within = 12): { monthly: number; by: string; scenario: Scenario } | null {
  if (monthsCovered(p, within) >= BENCHMARK_MONTHS && monthsCovered(p, 0) >= BENCHMARK_MONTHS) return null;
  for (let m = 5; m <= 2000; m += 5) {
    if (monthsCovered(p, within, cashAt(p, within) + m * within) >= BENCHMARK_MONTHS)
      return {
        monthly: m,
        by: p.futureMonths[within - 1],
        scenario: {
          label: `Save $${m} more a month`,
          deltas: [{ category: "savings", amount: m, cadence: "monthly", months: within }],
        },
      };
  }
  return null;
}
