"use client";
import { sampleEvents } from "@/lib/sample-feed";

export function SampleFeed({step,next,close}: {step:number;next:()=>void;close:()=>void}) {
  const event=sampleEvents[step-1];
  return <section aria-label="Simulated account connections"
    className="absolute left-1/2 top-[5.5rem] z-20 w-[min(92vw,37rem)] -translate-x-1/2 rounded-2xl border border-white/20 bg-slate-950/95 p-3 text-center text-sm text-white">
    <p className="text-cyan-200">Simulated bank · brokerage · wallet</p>
    <p className="mt-1 min-h-10" aria-live="polite">{event ? event.source+" · "+event.text : "Play each update to see which accounts change."}</p>
    <button onClick={next} disabled={step>=sampleEvents.length} className="mr-4 underline disabled:opacity-50">Next update</button>
    <button onClick={close} className="underline">End replay</button>
  </section>;
}
