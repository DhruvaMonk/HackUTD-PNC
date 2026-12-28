"use client";

import { useEffect, useRef, useState } from "react";
import type { DirectorMove } from "@/lib/director";

export type SceneStep = { move:DirectorMove; caption:string };
export function DirectorPlayer({ steps, onMove, onStop }: {
  steps: SceneStep[]; onMove: (move:DirectorMove) => void; onStop: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const apply = useRef(onMove);
  useEffect(() => { apply.current = onMove; }, [onMove]);
  useEffect(() => { apply.current(steps[index].move); }, [index,steps]);
  useEffect(() => {
    if (!playing || index >= steps.length - 1) return;
    const timer = window.setTimeout(() => setIndex(i => i + 1), 2500);
    return () => window.clearTimeout(timer);
  }, [playing,index,steps.length]);
  return <section aria-label="Pluto scene playback"
    className="absolute left-1/2 top-[4.75rem] z-20 w-[min(92vw,35rem)] -translate-x-1/2 rounded-2xl border border-white/20 bg-slate-950/90 p-3 text-center text-sm text-white">
    <p aria-live="polite">{steps[index].caption}</p>
    <div className="mt-2 flex justify-center gap-4">
      <button className="underline" disabled={index===steps.length-1} onClick={() => setPlaying(p=>!p)}>{playing ? "Pause" : "Resume"}</button>
      <button className="underline disabled:opacity-40" disabled={index===steps.length-1} onClick={() => {setPlaying(false);setIndex(i=>i+1);}}>Next</button>
      <button className="underline" onClick={onStop}>Stop</button>
    </div>
    <details className="mt-2 text-left text-white/75">
      <summary className="cursor-pointer">How did you answer this?</summary>
      <ol className="ml-5 list-decimal py-1">
        {steps.map((step,i) => <li key={i}>{step.caption} <span className="text-white/55">Computed by Orbit.</span></li>)}
      </ol>
    </details>
  </section>;
}
