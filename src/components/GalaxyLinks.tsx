"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SYSTEMS, accounts, balance, type Move, type Destination } from "@/lib/galaxy";
import type { FluidEntry } from "@/lib/fluid-config";
import type { ViewTransition } from "@/lib/solar-system";
import type { Projection } from "@/lib/finance/projection";
import { formatUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";

export type DragPath = { hover: boolean; active: boolean; end: THREE.Vector3; target: Destination | null };
type Labels = RefObject<(HTMLButtonElement | null)[]>;
const chip = "rounded-full border border-white/20 bg-[#080e23]/85 px-3 py-1 text-sm text-white hover:border-white/70";
const explanations = [
  "Income pays your bills. What remains is your monthly balance.",
  "Savings and retirement both count toward what you own.",
  "Card debt reduces net worth. Paying it also reduces checking.",
];

export function GalaxyNav({ labels, focus, onFocus, hidden }: {
  labels: Labels; focus: number; onFocus: (i: number) => void; hidden: boolean;
}) {
  useEffect(() => {
    if (focus < 0) return;
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") onFocus(-1); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focus, onFocus]);
  if (hidden) return null;
  return focus < 0 ? (
    <nav aria-label="Explore the galaxy">
      {SYSTEMS.map((s,i) => <button key={s.name} ref={el => { labels.current[i] = el; }}
        style={{ color:s.color, opacity:0 }} className="absolute left-0 top-0 z-[5] rounded-full bg-[#060b1a]/75 px-2 py-1 text-sm hover:underline"
        onClick={() => onFocus(i)} aria-label={"Zoom into " + s.name}>{s.name} ↗</button>)}
    </nav>
  ) : (
    <section className="absolute left-1/2 top-[4.6rem] z-10 w-[min(96vw,39rem)] -translate-x-1/2 text-center text-white">
      <div className="flex justify-center gap-2"><button className={chip} onClick={() => onFocus(-1)}>← Galaxy</button>
        {SYSTEMS.map((s,i) => <button className={chip} style={{color: s.color, borderColor:i===focus?s.color:undefined}}
          key={s.name} aria-pressed={i===focus} onClick={() => onFocus(i)}>{s.name}</button>)}
      </div>
      <p className="mt-2 text-white/85">{explanations[focus]}</p>
    </section>
  );
}

// One world-space path follows both moving fluid centers, even during a camera move.
export function GalaxyLinks({ fluids, conductor, trial, labels, path }: {
  path: DragPath;
  fluids: FluidEntry[]; conductor: ViewTransition; trial: Destination | null; labels: Labels;
}) {
  const projected = useMemo(() => new THREE.Vector3(), []);
  const age = useRef(0);
  const packet = useRef<THREE.Points>(null);
  const positions = useMemo(() => new Float32Array(30*3), []);
  const strands = useMemo(() => {
    const coords = [];
    for (let arm=0; arm<3; arm++) {
      const a = SYSTEMS[arm].center, b = SYSTEMS[(arm+1)%3].center;
      for (let j=0;j<450;j++) {
        const u=j/450, wave=Math.sin(Math.PI*u), w=wave*(1.2+0.55*Math.sin(j*13.1));
        coords.push(a[0]+(b[0]-a[0])*u+(b[2]-a[2])*w*.12, wave*Math.sin(j*1.7)*.24,
          a[2]+(b[2]-a[2])*u-(b[0]-a[0])*w*.12);
      }
    }
    // Faint spiral arms share the same 3D space and parallax as the systems.
    for (let i=0;i<4200;i++) {
      const t=(i%700)/700;
      const r=1+18*t+Math.sin(i*121.31)*1.4;
      const theta=t*3.5+Math.PI*2*Math.floor(i/700)/6+.16*Math.sin(i*353.29);
      coords.push(Math.cos(theta)*r, -1.5+Math.sin(i*24.73)*.7, Math.sin(theta)*r*.78);
    }
    return new Float32Array(coords);
  },[]);
  const dust = useRef<THREE.Points>(null);
  useEffect(() => { age.current = 0; }, [trial]);
  useFrame(({camera,size},dt) => {
    const ready = conductor.p > .92;
    if (dust.current) dust.current.visible = ready;
    SYSTEMS.forEach((system,i) => {
      const el = labels.current[i];
      if (!el) return;
      projected.set(...system.center).project(camera);
      const x=(projected.x+1)*size.width/2, y=(1-projected.y)*size.height/2;
      el.style.opacity = ready ? "1" : "0";
      el.style.transform = "translate3d("+x+"px,"+(y-17)+"px,0) translate(-50%,-100%)";
    });
    const cloud = packet.current;
    if (!cloud) return;
    const source = fluids.find(f => f.data?.key==="checking")?.sim;
    const dest = fluids.find(f => f.data?.key===trial)?.sim;
    cloud.visible = ready && !!source && (path.active || (!!trial && age.current < 3));
    if (!cloud.visible || !source) return;
    age.current += dt;
    const attribute = cloud.geometry.getAttribute("position");
    if (path.active) {
      const end = path.end;
      for (let i=0;i<30;i++) {
        const t = (i/30 + conductor.t*.6)%1, arc = Math.sin(t*Math.PI);
        attribute.setXYZ(i,source.orbitX*(1-t)+end.x*t+arc*.07*Math.cos(i*4),
          source.orbitY*(1-t)+end.y*t+arc*.7,
          source.orbitZ*(1-t)+end.z*t+arc*.08*Math.sin(i*4));
      }
      attribute.needsUpdate = true;
      return;
    }
    for (let i=0;i<30;i++) {
      const t=Math.max(0,Math.min(1,(age.current-i*.032)/1.9));
      const h=Math.sin(t*Math.PI);
      attribute.setXYZ(i, source.orbitX*(1-t)+(dest?.orbitX ?? -16)*t+h*.12*Math.sin(i*3),
        source.orbitY*(1-t)+(dest?.orbitY ?? 0)*t+2*h,
        source.orbitZ*(1-t)+(dest?.orbitZ ?? 10)*t-h*(2+.14*Math.sin(i*7)));
    }
    attribute.needsUpdate=true;
  });
  return <>
    <points ref={dust} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[strands,3]} /></bufferGeometry>
      <pointsMaterial color="#98b7ff" size={1.25} sizeAttenuation={false} transparent opacity={.17} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </points>
    <points ref={packet} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]} /></bufferGeometry>
      <pointsMaterial color="#a8fff0" size={3.5} sizeAttenuation={false} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
    </points>
  </>;
}

export function Trial({from,to,move,scrub,close,confirm,adjust}: {
  adjust:(move: Move)=>void;
  from:Projection; to:Projection; move:Move; scrub:Scrub; close:()=>void; confirm:()=>void;
}) {
  const k=Math.min(12, Math.round(useSyncExternalStore(scrub.subscribe,scrub.get,scrub.get)));
  const diff=to.summary.netWorth[k]-from.summary.netWorth[k];
  const kind=move.destination;
  const limit = Math.floor(Math.min(balance(from,"checking"), kind==="card" ? balance(from,"card") : Infinity));
  const money = (n:number) => n.toLocaleString("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0, maximumFractionDigits:2});
  const change=(key:"checking"|"card"|"retirement"|"savings") =>
    money(balance(from,key))+" → "+money(balance(to,key));
  return <section aria-label="Review demo transfer" className="absolute top-[4.7rem] left-1/2 z-10 w-[min(96vw,44rem)] -translate-x-1/2 rounded-2xl bg-[#070b17]/85 p-2 text-center text-white">
    <p>Preview · {money(move.amount)} from checking to {accounts[kind]} · No real money moves</p>
    {limit>0 && <input aria-label="Preview amount in dollars" type="range" min={1} max={limit} step={1}
      value={Math.min(limit,Math.round(move.amount))} className="w-[min(20rem,75vw)] accent-teal-200"
      onChange={e=>adjust({...move,amount:Number(e.target.value)})} />}
    <p>Checking {change("checking")} {kind!=="bill" && " · "+accounts[kind]+" "+change(kind)}</p>
    <p className="text-sm text-white/75">{kind==="card"?"Assumes 2% monthly interest avoided":kind==="retirement"?
      "Assumes 6% annual growth":kind==="savings"?"Transfer between accounts":"One-time expense"} · {k===0?"Today":"Month "+k} vs. no move
      <strong className="ml-1 text-white">{diff>0.5?"+":""}{formatUSD(diff)}</strong></p>
    <div className="mt-2 flex justify-center gap-2">
      <button className={chip} onClick={close}>Cancel</button>
      <button className={chip+" text-emerald-200"} onClick={confirm}>Confirm demo transfer</button>
    </div>
  </section>;
}
