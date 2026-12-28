"use client";
import { useId, useRef } from "react";
import type { CategoryKey } from "@/lib/finance/synth";
import type { Projection } from "@/lib/finance/projection";

export function ManualUniverse({ source, values, onSave, onExit }: {
  source: Projection; values:Partial<Record<CategoryKey,number>> | null; onSave:(values:Partial<Record<CategoryKey,number>>)=>void; onExit:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const title=useId();
  return <>
    <button type="button" className="rounded px-1 text-white/75 hover:underline"
      onClick={()=>dialog.current?.showModal()}>{values ? "Edit amounts" : "Make your own"}</button>
    {values && <button type="button" className="rounded px-1 text-white/75 hover:underline" onClick={onExit}>Back to profiles</button>}
    <dialog ref={dialog} aria-labelledby={title}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,30rem)] overflow-auto rounded-2xl border border-white/20 bg-[#0c1428] p-5 text-sm text-white backdrop:bg-black/80">
      <h2 id={title} className="text-xl">Make your own universe</h2>
      <p className="my-3 text-white/80">Enter balances and typical monthly amounts. Blank fields are zero. Values stay in this tab until you leave this view or reload.</p>
      <form onSubmit={event=>{
        event.preventDefault();
        const data=new FormData(event.currentTarget);
        const values:Partial<Record<CategoryKey,number>>={};
        for (const category of source.categories) {
          const value=Number(data.get(category.key));
          if (!Number.isFinite(value) || value<0 || value>100000000) return;
          values[category.key]=value;
        }
        onSave(values);dialog.current?.close();event.currentTarget.reset();
      }}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {source.categories.map(c=><label key={c.key} className="block">{c.label}{c.kind==="inflow" || c.kind==="outflow" ? " per month" : " balance"}
            <input name={c.key} type="number" min="0" max="100000000" step=".01" inputMode="decimal" placeholder="0" defaultValue={values?.[c.key]}
              className="mt-1 w-full rounded bg-white/10 p-2" />
          </label>)}
        </div>
        <div className="mt-4 flex gap-3">
          <button type="button" className="underline" onClick={()=>dialog.current?.close()}>Cancel</button>
          <button className="rounded-full border border-white/25 px-3 py-2">Open my universe</button>
        </div>
      </form>
    </dialog>
  </>;
}
