"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import Intro from "./intro";
import { SampleImport } from "./SampleImport";
import { DEFAULT_PERSONA } from "@/lib/finance/synth";

// WebGL only exists in the browser, so skip server rendering for the scene.
const FluidScene = dynamic(() => import("./FluidScene"), { ssr: false });

export default function FluidLoader() {
  const [revealed, setRevealed] = useState(false);
  const [sampleImported, setSampleImported] = useState(false);
  const onComplete = useCallback(() => setRevealed(true), []);

  return (
    <>
      <div inert={!revealed} aria-hidden={!revealed}>
        {sampleImported ? <FluidScene /> : (
          <section aria-label="Empty Galaxy" className="grid h-dvh place-items-center bg-[#070b17]">
            <SampleImport
              persona={DEFAULT_PERSONA}
              onOpenGalaxy={() => setSampleImported(true)}
              className="rounded-full border border-cyan-300/40 bg-cyan-200/10 px-5 py-2.5 text-sm text-cyan-50 hover:bg-cyan-200/20"
            />
          </section>
        )}
      </div>
      {!revealed && <Intro ready={true} onComplete={onComplete} />}
    </>
  );
}
