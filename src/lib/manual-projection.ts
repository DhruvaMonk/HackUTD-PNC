import { summaryOf, type Projection } from "./finance/projection";
import type { CategoryKey } from "./finance/synth";

export function manualProjection(template: Projection, amounts: Partial<Record<CategoryKey,number>>): Projection {
  const categories = template.categories.map(c => {
    const value = amounts[c.key] ?? 0;
    const forecast = Array.from({length:template.horizon},()=>({value,lo:value,hi:value}));
    return {...c, history:[value], forecast, baseline:forecast, plans:[],
      insight:"Starting estimate. The amount stays flat until you preview a change.",
      model:{kind:"naive" as const,confidence:0,rationale:"One month of manual input.",source:"heuristic" as const}};
  });
  const summary = summaryOf(categories,template.horizon);
  return {...template,persona:"Your universe",version:template.version+":manual:"+JSON.stringify(amounts),
    months:template.months.slice(-1),categories,summary,baselineSummary:summary,track:null,adjustments:[],
    stale:false,agent:{live:false,note:"Local starting estimates"}};
}
