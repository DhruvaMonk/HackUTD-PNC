/**
 * The long run: what the same monthly amount would have grown to in every stretch of real U.S.
 * market history that fits. No prediction and no model call. It shows how compounding behaves,
 * worst case included, and never names anything to buy.
 *
 * Everything is in today's dollars: each year's return has that year's price rise taken out, and
 * the monthly amount is assumed to keep up with prices.
 */

import { BILLS, FIRST_YEAR, LAST_YEAR, PRICES, STOCKS } from "./market-history";

export const LONG_RUN_YEARS = [5, 10, 20, 30, 40] as const;
export const LONG_RUN_AMOUNTS = [25, 50, 100] as const;

/**
 * Average rate on credit cards that charge interest, August 2026, percent.
 * Federal Reserve, Consumer Credit (G.19), released December 7, 2026.
 */
export const CARD_RATE = 22.36;

/** How much `year` multiplied money by, after prices rose. */
function realGrowth(returns: readonly number[], year: number): number {
  const i = year - FIRST_YEAR;
  return (1 + returns[i] / 100) / (PRICES[i + 1] / PRICES[i]);
}

/** Yearly balances (index 0 = 0) from adding `monthly` every month, starting in `start`. */
export function grow(returns: readonly number[], start: number, years: number, monthly: number): number[] {
  const path = [0];
  let balance = 0;
  for (let y = 0; y < years; y++) {
    const g = Math.pow(realGrowth(returns, start + y), 1 / 12);
    for (let m = 0; m < 12; m++) balance = (balance + monthly) * g;
    path.push(balance);
  }
  return path;
}

export type Stretch = { start: number; end: number; path: number[]; final: number };

export type LongRun = {
  years: number;
  monthly: number;
  /** Everything put in, in today's dollars. */
  putIn: number;
  worst: Stretch;
  middle: Stretch;
  best: Stretch;
  /** The middle result if the same money had earned the Treasury bill rate instead. */
  bills: Stretch;
  /** How many stretches of this length history holds, and how many ended below what was put in. */
  stretches: number;
  behind: number;
};

function stretches(returns: readonly number[], years: number, monthly: number): Stretch[] {
  const out: Stretch[] = [];
  for (let start = FIRST_YEAR; start + years - 1 <= LAST_YEAR; start++) {
    const path = grow(returns, start, years, monthly);
    out.push({ start, end: start + years - 1, path, final: path[years] });
  }
  return out.sort((a, b) => a.final - b.final);
}

const middleOf = (s: Stretch[]) => s[Math.floor((s.length - 1) / 2)];

export function longRun(years: number, monthly: number): LongRun {
  const stocks = stretches(STOCKS, years, monthly);
  const putIn = monthly * 12 * years;
  return {
    years,
    monthly,
    putIn,
    worst: stocks[0],
    middle: middleOf(stocks),
    best: stocks[stocks.length - 1],
    bills: middleOf(stretches(BILLS, years, monthly)),
    stretches: stocks.length,
    behind: stocks.filter((s) => s.final < putIn).length,
  };
}

/** The highest average yearly return stocks managed over any `years` in a row, before inflation, percent. */
export function bestAverage(years: number): number {
  let best = -Infinity;
  for (let i = 0; i + years <= STOCKS.length; i++) {
    const total = STOCKS.slice(i, i + years).reduce((a, r) => a * (1 + r / 100), 1);
    best = Math.max(best, (Math.pow(total, 1 / years) - 1) * 100);
  }
  return best;
}

/** A year of interest on a card balance at the average rate, if the balance stays put. */
export const cardInterest = (balance: number) => (balance * CARD_RATE) / 100;
