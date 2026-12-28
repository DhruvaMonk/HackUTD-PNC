"use client";

import { useState } from "react";
import type { Projection } from "@/lib/finance/projection";
import { health } from "@/lib/finance/health";
import { formatUSD } from "@/lib/finance/scene-bridge";
import { FLOW_CATEGORIES } from "@/lib/finance/adjust";
import type { CategoryKey } from "@/lib/finance/synth";
import type { ForecastAdjustment } from "@/lib/chat/types";
import { newId } from "@/lib/chat/profile";
import { GLASS } from "./ui";

const button = "rounded-full border border-white/25 bg-slate-950/75 px-3 py-1.5 text-sm text-white hover:bg-white/20";
export function Overview({ localOnly, base, view, page, open, lose, preview, save, close }: {
  localOnly?: boolean;
  base: Projection; view: Projection; page: "health" | "change" | null;
  open: (page: "health" | "change") => void; lose: () => void;
  preview: (key: CategoryKey, amount: number) => void;
  save: (plan: ForecastAdjustment) => void; close: () => void;
}) {
  const [key, setKey] = useState<CategoryKey>("discretionary");
  const [amount, setAmount] = useState(0);
  const stats = health(base);
  const future = health(view, 12);
  const category = base.categories.find(c => c.key === key)!;
  const update = (next: CategoryKey, value: number) => {
    const c = base.categories.find(row => row.key === next)!;
    const floor = -Math.floor(Math.min(...c.forecast.map(f => f.value)));
    const bounded = Math.max(floor, Math.min(5000, Math.round(value)));
    setKey(next);
    setAmount(bounded);
    preview(next, bounded);
  };
  if (!page) return (
    <section className="absolute top-[4.6rem] max-sm:top-[6rem] left-1/2 z-10 w-[min(96vw,43rem)] -translate-x-1/2 text-center text-white">
      <p className="text-[0.98rem] font-medium drop-shadow-md">{stats.sentence}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button className={button} onClick={() => open("health")}>Am I okay?</button>
        <button className={button} onClick={lose}>What if I lose my income?</button>
        <button className={button} onClick={() => { open("change"); update(key, 0); }}>What can I change?</button>
      </div>
    </section>
  );
  const note = category.label + " " + (amount > 0 ? "+" : "") + formatUSD(amount) + " per month";
  return (
    <aside className={GLASS + " absolute right-4 top-20 z-20 max-h-[calc(100dvh-13rem)] w-[min(92vw,21rem)] overflow-auto rounded-3xl p-5 text-white"}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{page === "health" ? "Am I okay?" : "Try a change"}</h2>
        <button className={button} onClick={close}>Close</button>
      </div>
      {page === "health" ? stats.measures.map(m => (
        <details key={m.name} className="mt-4 border-t border-white/15 pt-3 text-sm">
          <summary className="cursor-pointer">
            <span className={m.watch ? "text-amber-200" : "text-emerald-200"}>{m.watch ? "! Watch" : "✓ Steady"}</span>{" "}
            <strong className="ml-2">{m.name} · {m.value}</strong>
            <span className="mt-1 block text-white/80">{m.detail}</span>
          </summary>
          <p className="mt-2 text-white/65">{m.rule}</p>
        </details>
      )) : (
        <div className="mt-4 space-y-3 text-sm">
          <select aria-label="Category" className="w-full rounded-xl bg-slate-900 p-2" value={key}
            onChange={e => update(e.target.value as CategoryKey, amount)}>
            {base.categories.filter(c => FLOW_CATEGORIES.includes(c.key)).map(c =>
              <option value={c.key} key={c.key}>{c.label}</option>)}
          </select>
          <label className="flex items-center justify-between">Monthly change ($)
            <input type="number" className="w-24 rounded-lg bg-white/10 p-2" value={amount || ""}
              placeholder="0" onChange={e => update(key, Number(e.target.value))} />
          </label>
          <input aria-label="Monthly adjustment" className="w-full accent-cyan-200" type="range" min={-500} max={500} step={5}
            value={amount} onChange={e => update(key, Number(e.target.value))} />
          <p className="text-white/70">Negative cuts the amount. Positive adds to it. The outline shows today.</p>
          <div aria-live="polite" className="space-y-2 border-y border-white/15 py-3 tabular-nums">
            <h3 className="font-semibold">After 12 months</h3>
            {Object.entries({
              "Monthly balance": formatUSD(future.left),
              Checking: formatUSD(view.categories.find(c => c.key === "checking")!.forecast[11].value),
              "Net worth": formatUSD(view.summary.netWorth[12]),
              "Cash buffer": future.lasts,
            }).map(([label,value]) => <p className="flex justify-between" key={label}>{label}<strong>{value}</strong></p>)}
            <p className="text-cyan-200">Net worth change vs. original {formatUSD(view.summary.netWorth[12] - base.summary.netWorth[12])}</p>
          </div>
          <div className="flex gap-2">
            <button className={button + " disabled:opacity-40"} disabled={localOnly || !amount || base.adjustments.length >= 24}
              onClick={() => save({id:newId("plan"), category:key, kind:"level_shift", mode:"add",
                amount:Math.abs(amount), direction:amount > 0 ? "increase" : "decrease", startOffset:1,
                everyMonths:1, evidence:note, note})}>Keep as my plan</button>
            <button className={button} onClick={close}>Undo</button>
            {localOnly && <span className="text-white/65">Preview only in your universe.</span>}
          </div>
        </div>
      )}
    </aside>
  );
}
