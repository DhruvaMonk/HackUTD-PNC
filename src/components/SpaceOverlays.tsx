"use client";

/**
 * Things drawn over the planets in the Galaxy view: cores, names, the ring of what Orbit
 * guessed (track record), the ring that points at what to watch, and the meteor.
 */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { FluidEntry } from "@/lib/fluid-config";
import type { DragPath } from "./GalaxyLinks";
import { SYSTEMS } from "@/lib/galaxy";
import { keyInsight } from "@/lib/finance/insight";
import type { Projection } from "@/lib/finance/projection";
import { compactUSD, formatUSD } from "@/lib/finance/scene-bridge";
import type { Scrub } from "@/lib/finance/scrub";
import type { CategoryKey } from "@/lib/finance/synth";
import { amountsAt, type TrackRecord } from "@/lib/finance/track-record";
import { clamp01, type ViewTransition } from "@/lib/solar-system";
import { VERDICT_COLOR } from "./TrackRecordPanel";

/** How long a meteor flies before it hits. The scene waits this long to apply the crash. */
export const METEOR_MS = 1300;

/** Pixels from the top of one name tag to the bottom of it. */
const TAG_HEIGHT = 38;

function DustCircle({ count }: { count: number }) {
  const points = useMemo(() => {
    const xyz = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = 2 * Math.PI * i / count;
      xyz[3*i] = Math.cos(t);
      xyz[3*i+1] = Math.sin(t);
    }
    return xyz;
  }, [count]);
  return <bufferGeometry><bufferAttribute attach="attributes-position" args={[points, 3]} /></bufferGeometry>;
}

/** Overlays only belong to the settled Galaxy view. */
const arrived = (c: ViewTransition) => clamp01((c.p - 0.85) / 0.15);

/** A lit core and a faint glow inside each cloud of dots, so planets read as bodies from far away. */
export function PlanetCores({ fluids, conductor, scrub, past }: { scrub: Scrub; past: boolean; fluids: FluidEntry[]; conductor: ViewTransition }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ camera }) => {
    const a = arrived(conductor);
    fluids.forEach((f, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.visible = !!f.data && a > 0.01;
      if (!g.visible) return;
      g.position.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ);
      g.scale.setScalar(f.sim.ballRadius);
      const [core, glow, outline] = g.children as THREE.Mesh[];
      outline.visible = !past && scrub.k > 0;
      outline.quaternion.copy(camera.quaternion);
      outline.scale.setScalar(f.data!.radiusAt(0) / Math.max(0.001, f.sim.ballRadius));
      (core.material as THREE.MeshLambertMaterial).opacity = a * Math.min(0.78, 0.14 + Math.max(0, f.sim.ballRadius - 0.78) * 0.48);
      (glow.material as THREE.MeshBasicMaterial).opacity = a * 0.055;
    });
  });
  return (
    <>
      {fluids.map((f, i) => (
        <group key={f.id} ref={(el) => void (refs.current[i] = el)} visible={false}>
          <mesh>
            <sphereGeometry args={[0.97, 40, 28]} />
            <meshLambertMaterial color={f.color} emissive={f.color} emissiveIntensity={0.22} transparent depthWrite={false} fog={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[1.32, 32, 20]} />
            <meshBasicMaterial color={f.color} transparent side={THREE.BackSide} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
          </mesh>
          <points renderOrder={6}>
            <DustCircle count={36} />
            <pointsMaterial color={f.color} size={1.4} sizeAttenuation={false} transparent opacity={0.72}
              blending={THREE.AdditiveBlending} depthTest={false} depthWrite={false} fog={false} />
          </points>
        </group>
      ))}
    </>
  );
}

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
      // The gap is drawn straight from the dollars: a guess 10% too high is a ring 10% too wide.
      // Sizing the ring by volume, like the planets, would hide all but the biggest misses.
      const { guess, actual } = amountsAt(row, rewind.k);
      const off = actual > 0 ? Math.min(Math.max(guess / actual, 0.4), 2) : 1;
      g.scale.setScalar(f.data.radiusFor(actual) * off);
      g.children.forEach((c) => {
        const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = a;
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
            <mesh rotation-x={-Math.PI / 2} renderOrder={5}>
              <ringGeometry args={[0.95, 1.05, 72]} />
              <meshBasicMaterial color={color} transparent side={THREE.DoubleSide} depthTest={false} depthWrite={false} fog={false} />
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
  const ref = useRef<THREE.Points>(null);
  const mat = useRef<THREE.PointsMaterial>(null);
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
    <points ref={ref} rotation-x={-Math.PI / 2} renderOrder={5} visible={false}>
      <DustCircle count={24} />
      <pointsMaterial ref={mat} color="#c9eaff" size={2} sizeAttenuation={false} transparent depthTest={false} depthWrite={false} fog={false} />
    </points>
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

/** Slides the whole view left while a panel covers the right side, so no planet hides behind it. */
export function PanelShift({ open }: { open: boolean }) {
  const dx = useRef(0);
  useFrame(({ camera, size }, delta) => {
    const want = open && size.width > 900 ? 205 : 0;
    dx.current += (want - dx.current) * (1 - Math.exp(-Math.min(delta, 0.05) / 0.16));
    if (Math.abs(want - dx.current) < 0.3) dx.current = want;
    const cam = camera as THREE.PerspectiveCamera;
    if (dx.current === 0) {
      if (cam.view?.enabled) cam.clearViewOffset();
    } else cam.setViewOffset(size.width, size.height, dx.current, 0, size.width, size.height);
  });
  return null;
}

/** Moves the HTML name tags to where their planets are. The tags themselves are plain DOM. */
export function LabelTracker({
  sidePanel,
  path,
  fluids,
  tags,
  conductor,
  scrub,
  track,
  rewind,
}: {
  fluids: FluidEntry[];
  sidePanel: boolean;
  path: DragPath;
  tags: RefObject<(HTMLDivElement | null)[]>;
  conductor: ViewTransition;
  scrub: Scrub;
  track: TrackRecord | null;
  rewind: Scrub;
}) {
  const v = useMemo(() => new THREE.Vector3(), []);
  const visibility = useRef(new WeakMap<HTMLElement, number>());
  useFrame(({ camera, size }, delta) => {
    const a = arrived(conductor);
    const placed: { el: HTMLElement; x: number; y: number; width: number; key: string; index: number }[] = [];
    const bodies = SYSTEMS.map(s => {
      v.set(...s.center).project(camera);
      return { x:(v.x+1)*size.width/2, y:(1-v.y)*size.height/2-9, r:25 };
    });
    fluids.forEach((f, i) => {
      const el = tags.current[i];
      if (!el) return;
      if (!f.data || a === 0) {
        el.style.opacity = "0";
        visibility.current.delete(el);
        return;
      }
      v.set(f.sim.orbitX, f.sim.orbitY, f.sim.orbitZ).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      // sit just under the planet, whatever the zoom
      const r = (f.sim.ballRadius * size.height) / (2 * Math.tan(THREE.MathUtils.degToRad(22.5)) * camera.position.length());
      bodies.push({ x, y, r });

      const amount = el.lastElementChild as HTMLElement | null;
      const row = track?.rows.find((r) => r.key === f.data!.key);
      // in the track record, say the guess out loud too: small gaps are hard to see
      const now = row && amountsAt(row, rewind.k);
      const value = f.data.shownAt(scrub.k);
      const diff = Math.round(value) - Math.round(f.data.amountAt(0));
      const good = (f.data.cat.kind === "balance" || f.data.cat.kind === "inflow") === (diff > 0);
      const change = scrub.k > 0 ? "  " + (diff > 0 ? "+" : diff < 0 ? "−" : "") + formatUSD(Math.abs(diff)) : "";
      const canReceive = ["savings","retirement","card"].includes(f.data.key);
      const text = path.active && canReceive ? (path.target===f.data.key ? "Release to preview" : f.data.key==="card" ? "Pay" : f.data.key==="retirement" ? "Invest" : "Save") : now ? `${compactUSD(now.actual)}, guessed ${compactUSD(now.guess)}` : formatUSD(value) + change;
      if (amount && amount.textContent !== text) amount.textContent = text;
      const width = Math.max(f.data.label.length * 7.5, text.length * 7) + 10;
      placed.push({ el, x, y: y + r + 5, width, key:f.data.key, index: bodies.length - 1 });
      if (amount) amount.style.color = row ? VERDICT_COLOR[row.verdict] : !diff ? "" : good ? "#91f4cc" : "#ffb4ab";
    });
    // Keep the transform locked to the projected body. Fade only the less
    // important tag on a close pass, never swap their ordering by screen Y.
    const visible: typeof placed = [];
    for (const t of placed) {
      const mid = t.y + TAG_HEIGHT / 2;
      const half = t.width / 2;
      const old = visibility.current.get(t.el) ?? 0;
      const gap = old > 0.5 ? 1 : 6;
      const panelEdge = sidePanel ? size.width - Math.min(size.width*.95, 365) : size.width;
      const clipped = t.x < half || t.x + half > panelEdge || t.y < 156 || t.y > size.height - 224;
      const blocked = clipped ||
        visible.some(o => Math.abs(o.x - t.x) < half + o.width/2 + gap && Math.abs(o.y - t.y) < TAG_HEIGHT + gap) ||
        bodies.some((b, i) => i !== t.index &&
          Math.hypot(Math.max(0, Math.abs(b.x - t.x) - half),
            Math.max(0, Math.abs(b.y - mid) - TAG_HEIGHT/2)) < b.r + gap);
      if (!blocked) visible.push(t);
      const key = t.key;
      const target = clipped ? 0 : path.active ? (key && ["card","savings","retirement","checking"].includes(key) ? 1 : .1)
        : blocked ? 0 : 1;
      const opacity = old + (target - old) * (1 - Math.exp(-delta * 12));
      visibility.current.set(t.el, opacity);
      t.el.style.opacity = (opacity * a).toFixed(3);
      t.el.style.transform = `translate3d(${t.x.toFixed(2)}px, ${t.y.toFixed(2)}px, 0) translateX(-50%)`;
    }
  });
  return null;
}
