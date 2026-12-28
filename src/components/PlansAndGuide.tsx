"use client";

import { useId, useRef, useState } from "react";
import type { ForecastAdjustment } from "@/lib/chat/types";
import { formatUSD } from "@/lib/finance/scene-bridge";

export function PlansAndGuide({plans, remove}: {plans:ForecastAdjustment[]; remove:(id:string)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const title=useId();
  const [tab,setTab]=useState<"plans"|"guide">("plans");
  const [feedback,setFeedback]=useState("");
  const open=(next:typeof tab)=>{setTab(next);setFeedback("");dialog.current?.showModal();};
  return <>
    <div className="absolute right-4 top-16 z-10 flex gap-3 text-xs text-white/80 max-sm:top-[4.65rem]">
      <button className="hover:underline" onClick={()=>open("plans")}>My Plan</button>
      <button className="hover:underline" onClick={()=>open("guide")}>Quick guide</button>
    </div>
    <dialog ref={dialog} aria-labelledby={title}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,28rem)] overflow-auto rounded-2xl border border-white/20 bg-[#0c1428] p-5 text-sm text-white backdrop:bg-black/75">
      <div className="mb-3 flex items-center justify-between">
        <h2 id={title} className="text-xl">{tab==="plans"?"My Plan":"Quick guide"}</h2>
        <button autoFocus type="button" onClick={()=>dialog.current?.close()} className="underline">Close</button>
      </div>
      {tab==="guide" ? <ol className="list-decimal space-y-2 pl-5 text-white/85">
        <li>Choose a sun or use Find account to inspect a planet.</li>
        <li>Move the timeline to compare today with the forecast.</li>
        <li>Ask Pluto or try a monthly change. Preview the effect before keeping it.</li>
      </ol> : <>
        {plans.length===0 ? <p>Keep a change in Galaxy to see it here.</p> :
          <ul className="space-y-3">{plans.map(plan=><li key={plan.id} className="flex items-center justify-between gap-3 border-b border-white/15 pb-2">
            <span>{plan.note} <span className="block text-white/65">Month {plan.startOffset} · {formatUSD(plan.amount)}</span></span>
            <button aria-label={"Remove "+plan.note} className="underline" onClick={()=>remove(plan.id)}>Remove</button>
          </li>)}</ul>}
        <button disabled={!plans.length} onClick={async ()=>{
          try {
            await navigator.clipboard.writeText(plans.map(p=>p.note+" · Month "+p.startOffset+" · "+formatUSD(p.amount)).join("\n"));
            setFeedback("Plan copied.");
          } catch { setFeedback("Clipboard unavailable. You can select the plan text above."); }
        }} className="mt-4 rounded-full border border-white/25 px-3 py-2 disabled:opacity-40">Copy plan</button>
        <p aria-live="polite" className="mt-2">{feedback}</p>
      </>}
    </dialog>
  </>;
}
