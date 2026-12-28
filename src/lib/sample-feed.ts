import { summaryOf, type Projection } from "./finance/projection";
import type { CategoryKey } from "./finance/synth";

type FeedEntry = { source:string; text:string; key:CategoryKey; amount:number };
export const sampleEvents: readonly FeedEntry[] = [
  {source:"Sample wallet",text:"Linked a wallet holding $120. The displayed total grows because another asset is now visible.",key:"crypto",amount:120},
  {source:"Sample bank",text:"A $40 bill cleared. Checking and net worth both fell.",key:"checking",amount:-40},
  {source:"Sample brokerage",text:"Retirement holdings gained $30. Checking stayed the same.",key:"retirement",amount:30},
  {source:"Sample wallet",text:"The wallet’s market value dropped $12. No money moved between accounts.",key:"crypto",amount:-12},
];

export function replaySampleFeed(base:Projection, count:number): Projection {
  const events = sampleEvents.slice(0,count);
  if (!events.length) return base;
  const changes = new Map<CategoryKey,number>();
  for (const e of events) changes.set(e.key,(changes.get(e.key) ?? 0)+e.amount);
  const categories = base.categories.map(c => {
    const delta = changes.get(c.key) ?? 0;
    if (!delta) return c;
    const edit = (value:number)=>Math.max(0,value+delta);
    const row = (f:typeof c.forecast[number])=>({value:edit(f.value),lo:edit(f.lo),hi:edit(f.hi)});
    return {...c, history:c.history.map((v,i)=>i===c.history.length-1?edit(v):v),
      forecast:c.forecast.map(row),baseline:c.baseline.map(row),
      insight:"This view includes a dated update from the simulated source replay."};
  });
  const wallet=changes.get("crypto") ?? 0;
  if (wallet>0) {
    const rows=Array.from({length:base.horizon},()=>({value:wallet,lo:wallet,hi:wallet}));
    categories.push({key:"crypto",label:"Crypto wallet",kind:"balance",history:base.months.map((_,i)=>i===base.months.length-1?wallet:0),
      forecast:rows,baseline:rows,plans:[],insight:"Illustrative wallet value held flat after the last sample update.",
      model:{kind:"naive",confidence:0,rationale:"No wallet history is used.",source:"heuristic"}});
  }
  return {...base,version:base.version+":replay:"+count,categories,track:null,
    summary:summaryOf(categories,base.horizon),baselineSummary:summaryOf(categories,base.horizon,"baseline")};
}
