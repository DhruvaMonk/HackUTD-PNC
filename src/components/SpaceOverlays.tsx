"use client";

/**
 * Things drawn over the planets in the Galaxy view: names, the ring of what Orbit
 * guessed (track record), the ring that points at what to watch, and the meteor.
 */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { FluidEntry } from "@/lib/fluid-config";
import { keyInsight } from "@/lib/finance/insight";
import type { Projection } from "@/lib/finance/projection";
import { compactUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";
import type { CategoryKey } from "@/lib/finance/synth";
import { amountsAt, type TrackRecord } from "@/lib/finance/track-record";
import { clamp01, type ViewTransition } from "@/lib/solar-system";
import { VERDICT_COLOR } from "./TrackRecordPanel";

/** How long a meteor flies before it hits. The scene waits this long to apply the crash. */
export const METEOR_MS = 1300;

/** Overlays only belong to the settled Galaxy view. */
const arrived = (c: ViewTransition) => clamp01((c.p - 0.85) / 0.15);

/** One ring per planet, laid flat because the Galaxy view looks straight down. */
export function GuessRings({
  fluids,
  track,
  rewind,
  conductor,
}: {
  fluids: FluidEntry[];
  track: TrackRecord;
  rewind: Scrub;
  conductor: ViewTransition;
}) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const rows = useMemo(() => new Map(track.rows.map((r) => [r.key, r])), [track]);
  useFrame(() => {
    const a = arrived(conductor);
    fluids.forEach((f, i) => {
      const g = refs.current[i];
      const row = f.data && rows.get(f.data.key);
      if (!g) return;
      g.visible = !!row && a > 0.01;
      if (!row || !f.data) return;
      g.position.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ);
      g.scale.setScalar(f.data.radiusFor(amountsAt(row, rewind.k).guess));
      g.children.forEach((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = a * (c.name === "ring" ? 0.95 : 0.13);
      });
    });
  });
  return (
    <>
      {fluids.map((f, i) => {
        const row = f.data && rows.get(f.data.key);
        const color = row ? VERDICT_COLOR[row.verdict] : "#fff";
        return (
          <group key={f.id} ref={(el) => void (refs.current[i] = el)} visible={false}>
            <mesh name="ring" rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.98, 1.07, 72]} />
              <meshBasicMaterial color={color} transparent side={THREE.DoubleSide} depthTest={false} depthWrite={false} fog={false} />
            </mesh>
            <mesh name="ball">
              <icosahedronGeometry args={[1, 2]} />
              <meshBasicMaterial color={color} wireframe transparent depthWrite={false} fog={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** A slow pulse around the planet the one-line insight is about. */
export function FocusRing({
  fluids,
  projection,
  scrub,
  conductor,
}: {
  fluids: FluidEntry[];
  projection: Projection;
  scrub: Scrub;
  conductor: ViewTransition;
}) {
  // which planet that is, worked out again only when the slider reaches another month
  const seen = useRef<{ p: Projection | null; k: number; key: CategoryKey | null }>({ p: null, k: -1, key: null });
  const ref = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const k = Math.round(scrub.k);
    if (seen.current.p !== projection || seen.current.k !== k)
      seen.current = { p: projection, k, key: keyInsight(projection, k)?.key ?? null };
    const f = fluids.find((x) => x.data?.key === seen.current.key);
    const a = arrived(conductor);
    if (!ref.current || !mat.current) return;
    ref.current.visible = !!f && a > 0.01;
    if (!f) return;
    const beat = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2);
    ref.current.position.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ);
    ref.current.scale.setScalar(f.sim.ballRadius + 0.16 + beat * 0.07);
    mat.current.opacity = a * (0.45 + 0.5 * (1 - beat));
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[0.94, 1, 72]} />
      <meshBasicMaterial ref={mat} color="#ffffff" transparent side={THREE.DoubleSide} depthTest={false} depthWrite={false} fog={false} />
    </mesh>
  );
}

/** The bad month, arriving. Purely visual: the numbers change on a timer that matches it. */
export function Meteor({
  fluids,
  target,
  conductor,
  landed,
}: {
  fluids: FluidEntry[];
  target: CategoryKey;
  conductor: ViewTransition;
  /** Start at the flash instead of the approach. */
  landed: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const flashMat = useRef<THREE.MeshBasicMaterial>(null);
  const t = useRef(landed ? METEOR_MS : 0);
  const tmp = useMemo(() => ({ to: new THREE.Vector3(), from: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);
  useFrame((_, delta) => {
    t.current += delta * 1000;
    const f = fluids.find((x) => x.data?.key === target);
    if (!f || !group.current || !flash.current || !flashMat.current || arrived(conductor) < 0.5) return;
    tmp.to.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ);
    // from well outside the system, on the far side of the target from the sun
    tmp.from.copy(tmp.to).setY(0).normalize().multiplyScalar(20).setY(4);
    const p = Math.min(t.current / METEOR_MS, 1);
    group.current.visible = p < 1;
    group.current.position.lerpVectors(tmp.from, tmp.to, p * p);
    tmp.from.sub(tmp.to).normalize();
    group.current.quaternion.setFromUnitVectors(tmp.up, tmp.from); // the tail points back the way it came
    const after = clamp01((t.current - METEOR_MS) / 700);
    flash.current.visible = p >= 1 && after < 1;
    flash.current.position.copy(tmp.to);
    flash.current.scale.setScalar(0.4 + after * 3.2);
    flashMat.current.opacity = 0.7 * (1 - after);
  });
  return (
    <>
      <group ref={group} visible={false}>
        <mesh>
          <icosahedronGeometry args={[0.22, 1]} />
          <meshBasicMaterial color="#ffd9a8" fog={false} />
        </mesh>
        <mesh position-y={1.3}>
          <coneGeometry args={[0.2, 2.6, 20, 1, true]} />
          <meshBasicMaterial color="#ff7a3c" transparent opacity={0.5} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      </group>
      <mesh ref={flash} visible={false}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshBasicMaterial ref={flashMat} color="#ffb27a" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </mesh>
    </>
  );
}

/** Moves the HTML name tags to where their planets are. The tags themselves are plain DOM. */
export function LabelTracker({
  fluids,
  tags,
  conductor,
  scrub,
  track,
  rewind,
}: {
  fluids: FluidEntry[];
  tags: RefObject<(HTMLDivElement | null)[]>;
  conductor: ViewTransition;
  scrub: Scrub;
  track: TrackRecord | null;
  rewind: Scrub;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const a = arrived(conductor);
    fluids.forEach((f, i) => {
      const el = tags.current[i];
      if (!el) return;
      el.style.opacity = f.data ? String(a) : "0";
      if (!f.data || a === 0) return;
      v.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      // sit just under the planet, whatever the zoom
      const r = (f.sim.ballRadius * size.height) / (2 * Math.tan(THREE.MathUtils.degToRad(22.5)) * camera.position.length());
      el.style.transform = `translate(-50%, 0) translate(${x.toFixed(1)}px, ${(y + r + 4).toFixed(1)}px)`;
      const amount = el.lastElementChild;
      const row = track?.rows.find((r) => r.key === f.data!.key);
      const text = compactUSD(row ? amountsAt(row, rewind.k).actual : f.data.shownAt(scrub.k));
      if (amount && amount.textContent !== text) amount.textContent = text;
    });
  });
  return null;
}
