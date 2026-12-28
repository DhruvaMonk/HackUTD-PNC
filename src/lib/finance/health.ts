import { cashAt, spendingAt, BENCHMARK_MONTHS } from "./crash";
import type { Projection } from "./projection";
import { formatUSD } from "./scene-bridge";

export function health(p: Projection, k = 0) {
  const left = p.summary.surplus[k];
  const spending = spendingAt(p, k);
  const cash = cashAt(p, k);
  const coverage = spending ? cash / spending : Infinity;
  const debtChange = p.summary.debt[12] - p.summary.debt[0];
  const lasts = spending ? coverage.toFixed(1) + " months" : "no current spending";
  return {
    left, lasts,
    sentence: "You " + (left < 0 ? "spend " : "have ") + formatUSD(Math.abs(left)) +
      (left < 0 ? " more than you earn this month" : " left this month") +
      (spending ? ", and your cash covers " + lasts + " at this pace." : "."),
    measures: [
      { name: "Monthly balance", value: formatUSD(left), watch: left < 0,
        rule: "Watch when spending exceeds income.",
        detail: formatUSD(left + spending) + " comes in and " + formatUSD(spending) + " goes out." },
      { name: "Cash buffer", value: lasts, watch: coverage < BENCHMARK_MONTHS,
        rule: "Watch below three months. Divide checking plus savings by monthly spending.",
        detail: formatUSD(cash) + " is available without touching retirement." },
      { name: "Card debt", value: formatUSD(p.summary.debt[0]), watch: debtChange > 0,
        rule: "Watch if the forecast balance rises over 12 months.",
        detail: "In a year the forecast is " + formatUSD(p.summary.debt[12]) + "." },
    ],
  };
}
