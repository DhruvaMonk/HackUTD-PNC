import { summaryOf, type Projection } from "./finance/projection";

export const EXAMPLE_INFLATION = .03;
export function inTodaysDollars(base: Projection): Projection {
  const convert = (rows: Projection["categories"][number]["forecast"]) => rows.map((f,i) => {
    const factor = (1 + EXAMPLE_INFLATION) ** ((i + 1) / 12);
    return {value:f.value/factor,lo:f.lo/factor,hi:f.hi/factor};
  });
  const categories = base.categories.map(c => ({
    ...c, forecast:convert(c.forecast), baseline:convert(c.baseline),
    insight:"Future amounts are expressed in today's dollars using an illustrative 3% annual inflation rate.",
  }));
  return {...base,version:base.version+":todays-dollars",categories,
    summary:summaryOf(categories,base.horizon),baselineSummary:summaryOf(categories,base.horizon,"baseline")};
}
