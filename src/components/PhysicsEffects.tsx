"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { FluidEntry } from "@/lib/fluid-config";
import type { Scrub } from "@/lib/finance/scrub";
import type { ViewTransition } from "@/lib/solar-system";

export function PhysicsEffects({ fluids, scrub, conductor, haze, crash }: {
  fluids: FluidEntry[]; scrub: Scrub; conductor: ViewTransition; haze: boolean; crash: boolean;
}) {
  const halos = useRef<(THREE.Mesh | null)[]>([]);
  const debtWell = useRef<THREE.Mesh>(null);
  const wave = useRef<THREE.Mesh>(null);
  const recent = useRef<{key:string; age:number} | null>(null);
  useEffect(() => {
    const onPlan = (event: Event) => {
      const key = (event as CustomEvent<{category?:string}>).detail?.category;
      if (key) recent.current = {key,age:0};
    };
    window.addEventListener("plan-applied",onPlan);
    return () => window.removeEventListener("plan-applied",onPlan);
  },[]);
  useEffect(() => { if (crash) recent.current={key:"checking",age:0}; },[crash]);

  useFrame(({camera},dt) => {
    const galaxy = conductor.p > .9;
    fluids.forEach((f,i) => {
      const mesh = halos.current[i];
      const data = f.data;
      if (!mesh || !data) return;
      const month = scrub.k;
      const range = data.rangeAt(month);
      const mid = data.amountAt(month);
      const width = Math.max(0, data.radiusFor(range.hi)-data.radiusFor(range.lo));
      mesh.visible = galaxy && haze && month > 0 && width > .01;
      if (!mesh.visible) return;
      mesh.position.set(f.sim.orbitX,f.sim.orbitY,f.sim.orbitZ);
      mesh.scale.setScalar(Math.max(f.sim.ballRadius,data.radiusFor(mid)) + width*.5);
      mesh.quaternion.copy(camera.quaternion);
      (mesh.material as THREE.MeshBasicMaterial).opacity=Math.min(.28,.10+width);
    });
    const card = fluids.find(f=>f.data?.key==="card");
    const peak = card?.data ? card.data.shownAt(scrub.k) - card.data.shownAt(Math.max(0,scrub.k-1)) : 0;
    const well = debtWell.current;
    if (well) {
      well.visible = galaxy && !!card && peak > .5;
      if (well.visible && card) {
        well.position.set(card.sim.orbitX,card.sim.orbitY,card.sim.orbitZ);
        well.quaternion.copy(camera.quaternion);
        well.scale.setScalar(card.sim.ballRadius * Math.min(.7,.22+peak/1000));
      }
    }
    const ripple=recent.current;
    if (!wave.current) return;
    const target=ripple && fluids.find(f=>f.data?.key===ripple.key)?.sim;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    wave.current.visible=galaxy && !!target && !!ripple && ripple.age<1.25 && !calm;
    if (wave.current.visible && ripple && target) {
      ripple.age+=dt;
      wave.current.position.set(target.orbitX,target.orbitY,target.orbitZ);
      wave.current.quaternion.copy(camera.quaternion);
      wave.current.scale.setScalar(target.ballRadius + ripple.age*1.9);
      (wave.current.material as THREE.MeshBasicMaterial).opacity=.6*(1-ripple.age/1.25);
    }
  });

  return <>
    {fluids.map((f,i)=><mesh key={f.id} ref={el=>{halos.current[i]=el;}} visible={false}>
      <ringGeometry args={[.78,1,64]} />
      <meshBasicMaterial color={f.color} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>)}
    <mesh ref={debtWell} visible={false}>
      <circleGeometry args={[1,48]} />
      <meshBasicMaterial color="#0a0717" transparent opacity={.75} depthTest={false} depthWrite={false} />
    </mesh>
    <mesh ref={wave} visible={false}>
      <ringGeometry args={[.97,1,64]} />
      <meshBasicMaterial color="#bce9ff" transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  </>;
}
