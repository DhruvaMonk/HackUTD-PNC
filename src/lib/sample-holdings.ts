import type { CategoryKey } from "./finance/synth";

// Fractions are invented for the example. Round one share, then use the
// remainder so the holdings always reconcile to the parent balance.
export function sampleHoldings(key: CategoryKey, value: number) {
  if (key!=="retirement" && key!=="crypto") return [];
  const cents=Math.round(Math.max(0,value)*100);
  const first=Math.round(cents*(key==="retirement"?.7:.65));
  return [
    {label:key==="retirement"?"Stock fund":"Token A",amount:first/100,color:"#b9b1ff"},
    {label:key==="retirement"?"Bond fund":"Token B",amount:(cents-first)/100,color:"#77ddf1"},
  ];
}
