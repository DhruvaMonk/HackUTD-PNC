"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { FluidEntry } from "@/lib/fluid-config";
import type { Scrub } from "@/lib/finance/scrub";
import type { ViewTransition } from "@/lib/solar-system";
import { sampleHoldings } from "@/lib/sample-holdings";

export function HoldingMoons({ fluid, scrub, conductor }: {
  fluid:FluidEntry; scrub:Scrub; conductor:ViewTransition;
}) {
  const group = useRef<THREE.Group>(null);
  const particles = useMemo(()=>{
    const positions=new Float32Array(70*3);
    for (let i=0;i<70;i++) {
      const y=1-2*i/69, r=Math.sqrt(1-y*y), phase=i*2.399963;
      positions.set([r*Math.cos(phase),y,r*Math.sin(phase)],i*3);
    }
    return positions;
  },[]);
  const format = fluid.data ? sampleHoldings(fluid.data.key,1) : [];
  useFrame(()=>{
    if (!group.current || !fluid.data) return;
    group.current.visible=conductor.p>.9;
    const sim=fluid.sim;
    group.current.position.set(sim.orbitX,sim.orbitY,sim.orbitZ);
    const value=fluid.data.shownAt(scrub.k);
    sampleHoldings(fluid.data.key,value).forEach((h,i)=>{
      const moon=group.current?.children[i];
      if (!moon) return;
      moon.visible=h.amount>0;
      const t=conductor.t*.22+i*Math.PI;
      const r=sim.ballRadius*(1.65+i*.35)+.18;
      moon.position.set(r*Math.cos(t),.3*Math.sin(t),r*Math.sin(t));
      moon.scale.setScalar(sim.ballRadius*.38*Math.cbrt(h.amount/Math.max(1,value)));
    });
  });
  return <group ref={group} visible={false}>{format.map(h=><points key={h.label}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[particles,3]} /></bufferGeometry>
    <pointsMaterial color={h.color} size={2.6} sizeAttenuation={false} transparent opacity={.88} depthWrite={false} fog={false} />
  </points>)}</group>;
}
