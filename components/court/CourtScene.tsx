/* eslint-disable react-hooks/immutability -- imperative frame-loop state (three.js objects and refs) is mutated on purpose */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Html, Lightformer, ContactShadows } from "@react-three/drei";
import { ballHoles } from "@/components/ball/pose";
import {
  BALL_R,
  COURT_L,
  COURT_W,
  KITCHEN,
  LINE_W,
  NET_CENTER_H,
  NET_POST_H,
  RALLY_CYCLE,
  SURROUND_L,
  SURROUND_W,
  easeOutQuint,
  introStart,
  rallyAt,
  viewLimits,
  viewPreset,
  type CamState,
  type CourtView,
} from "./courtData";

/** Shared mutable animation state (read/written inside frame callbacks only). */
export interface Sim {
  intro: number;
  rallyT: number;
  /** 0 = day, 1 = night */
  dark: number;
  /** each pole's lamp, 0..1 (a touch over 1 as it strikes) */
  lamps: [number, number, number, number];
  /** seconds since the lamps were last switched on */
  strike: number;
}

export const INTRO_CAMERA = 1.6;
const INTRO_TOTAL = 1.7;
const DAMP = 5.5;
const IDLE_RESUME = 3.5;

export const COLORS = {
  court: "#1f4f8f",
  kitchen: "#173c6e",
  turf: "#2e7a57",
  outer: "#c4bfae",
  sky: "#e3e9ea",
  ball: "#dcf34a",
  steel: "#8d98a5",
  dark: "#1c2c40",
};

/** [x, z] of the four light poles, in the order their lamps strike. */
const POLES: [number, number][] = [
  [-17, -14],
  [17, -14],
  [17, 14],
  [-17, 14],
];
const LAMP_H = 22.4;

/** What daylight and dark change. Lamps are separate, so they can strike one by one. */
const DAY = { sky: new THREE.Color(COLORS.sky), ground: new THREE.Color(COLORS.outer), wire: new THREE.Color("#9aa6b3"), hemi: 1.1, sun: 2.6, env: 0.55 };
const NIGHT = { sky: new THREE.Color("#0b1727"), ground: new THREE.Color("#1d2f49"), wire: new THREE.Color("#46566a"), hemi: 0.34, sun: 0.3, env: 0.12 };
const LAMP_OFF = new THREE.Color("#c3ccd4");
const LAMP_ON = new THREE.Color("#fff4d2").multiplyScalar(1.5);

/* ------------------------------ textures ------------------------------ */

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = true) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const ctx = cv.getContext("2d")!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const makeNetTexture = () =>
  canvasTexture(32, (c, s) => {
    c.strokeStyle = "#ffffff";
    c.lineWidth = 3.5;
    c.strokeRect(0, 0, s, s);
  });

const makeFenceTexture = () =>
  canvasTexture(64, (c, s) => {
    c.strokeStyle = "#ffffff";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, s / 2);
    c.lineTo(s / 2, 0);
    c.lineTo(s, s / 2);
    c.lineTo(s / 2, s);
    c.closePath();
    c.stroke();
  });

const makeBlobTexture = () =>
  canvasTexture(
    64,
    (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, "rgba(0,0,0,0.65)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    },
    false,
  );

/** Equirectangular map of a pickleball: optic yellow with its 26 holes. */
function makeBallTexture() {
  const w = 256;
  const h = 128;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  const img = c.createImageData(w, h);
  const holes = ballHoles();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = ((y + 0.5) / h) * Math.PI;
      const u = ((x + 0.5) / w) * Math.PI * 2;
      const d = [-Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)]; // three's sphere UV layout
      const near = Math.max(...holes.map((q) => q[0] * d[0] + q[1] * d[1] + q[2] * d[2]));
      const k = Math.min(1, Math.max(0, (near - 0.982) / 0.008)); // 0 shell, 1 hole
      const i = (y * w + x) * 4;
      img.data[i] = 220 + (84 - 220) * k;
      img.data[i + 1] = 243 + (96 - 243) * k;
      img.data[i + 2] = 74 + (12 - 74) * k;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Shared flat unit plane lying in XZ (scale.x = width, scale.z = depth). */
function makeFlatPlane() {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

/* ------------------------------ ground + lines ------------------------------ */

interface Seg {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  delay: number;
}

const hw = COURT_W / 2;
const hl = COURT_L / 2;
const w = LINE_W;
const SEGMENTS: Seg[] = [
  { x0: -hw, z0: -hl + w / 2, x1: hw, z1: -hl + w / 2, delay: 0 },
  { x0: hw, z0: hl - w / 2, x1: -hw, z1: hl - w / 2, delay: 0.05 },
  { x0: -hw + w / 2, z0: hl, x1: -hw + w / 2, z1: -hl, delay: 0.12 },
  { x0: hw - w / 2, z0: -hl, x1: hw - w / 2, z1: hl, delay: 0.17 },
  { x0: -hw, z0: -KITCHEN + w / 2, x1: hw, z1: -KITCHEN + w / 2, delay: 0.3 },
  { x0: hw, z0: KITCHEN - w / 2, x1: -hw, z1: KITCHEN - w / 2, delay: 0.35 },
  { x0: 0, z0: -KITCHEN, x1: 0, z1: -hl + w, delay: 0.45 },
  { x0: 0, z0: KITCHEN, x1: 0, z1: hl - w, delay: 0.5 },
];

function Ground({ flat, sim }: { flat: THREE.BufferGeometry; sim: RefObject<Sim> }) {
  const outer = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => void outer.current?.color.lerpColors(DAY.ground, NIGHT.ground, sim.current.dark));
  return (
    <group>
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial ref={outer} color={COLORS.outer} roughness={1} />
      </mesh>
      <mesh geometry={flat} scale={[SURROUND_W, 1, SURROUND_L]} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial color={COLORS.turf} roughness={0.95} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
      </mesh>
      <mesh geometry={flat} scale={[COURT_W, 1, COURT_L]} position={[0, 0.015, 0]} receiveShadow>
        <meshStandardMaterial color={COLORS.court} roughness={0.8} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={flat} scale={[COURT_W, 1, KITCHEN * 2]} position={[0, 0.03, 0]} receiveShadow>
        <meshStandardMaterial color={COLORS.kitchen} roughness={0.8} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
    </group>
  );
}

function CourtLines({ flat, sim }: { flat: THREE.BufferGeometry; sim: RefObject<Sim> }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    const t = sim.current.intro;
    SEGMENTS.forEach((s, i) => {
      const m = refs.current[i];
      if (!m) return;
      const p = easeOutQuint((t - 0.05 - s.delay) / 0.85);
      const dx = s.x1 - s.x0;
      const dz = s.z1 - s.z0;
      const horiz = Math.abs(dx) > Math.abs(dz);
      const len = Math.abs(horiz ? dx : dz);
      const cur = len * p;
      m.visible = p > 0.001;
      m.scale.set(horiz ? Math.max(cur, 0.001) : w, 1, horiz ? w : Math.max(cur, 0.001));
      m.position.set(s.x0 + Math.sign(dx) * (horiz ? cur / 2 : 0) + (horiz ? 0 : 0), 0.045, s.z0 + Math.sign(dz) * (horiz ? 0 : cur / 2));
      (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, p * 2.2);
    });
  });
  return (
    <group>
      {SEGMENTS.map((s, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          geometry={flat}
          visible={false}
        >
          <meshBasicMaterial color="#ffffff" transparent opacity={0} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------ net ------------------------------ */

const POST_X = 10.9;

export function Net() {
  const { netGeo, tapeGeo, tex } = useMemo(() => {
    const N = 40;
    const bottom = 0.12;
    const top = (x: number) => NET_POST_H - (NET_POST_H - NET_CENTER_H) * (1 - (x / POST_X) ** 2);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const tpos: number[] = [];
    const tidx: number[] = [];
    const cell = 0.2;
    for (let i = 0; i <= N; i++) {
      const x = -POST_X + (2 * POST_X * i) / N;
      const y = top(x);
      // the mesh stops where the tape starts: two sheets in one plane flicker
      pos.push(x, bottom, 0, x, y - 0.27, 0);
      uv.push((x + POST_X) / cell, 0, (x + POST_X) / cell, (y - 0.27 - bottom) / cell);
      tpos.push(x, y - 0.28, 0, x, y + 0.02, 0);
      if (i < N) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        tidx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const netGeo = new THREE.BufferGeometry();
    netGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    netGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    netGeo.setIndex(idx);
    netGeo.computeVertexNormals();
    const tapeGeo = new THREE.BufferGeometry();
    tapeGeo.setAttribute("position", new THREE.Float32BufferAttribute(tpos, 3));
    tapeGeo.setIndex(tidx);
    tapeGeo.computeVertexNormals();
    return { netGeo, tapeGeo, tex: makeNetTexture() };
  }, []);
  useEffect(() => () => {
    netGeo.dispose();
    tapeGeo.dispose();
    tex.dispose();
  }, [netGeo, tapeGeo, tex]);

  return (
    <group>
      <mesh geometry={netGeo}>
        <meshBasicMaterial map={tex} color="#1a2230" transparent alphaTest={0.04} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={tapeGeo}>
        <meshStandardMaterial color="#f4f2ea" roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* center strap */}
      <mesh position={[0, NET_CENTER_H / 2, 0]}>
        <boxGeometry args={[0.14, NET_CENTER_H, 0.05]} />
        <meshStandardMaterial color="#f4f2ea" />
      </mesh>
      {[-POST_X, POST_X].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 1.6, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.17, 3.2, 10]} />
            <meshStandardMaterial color={COLORS.dark} roughness={0.5} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.12, 12]} />
            <meshStandardMaterial color="#10161f" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------ fence, poles, props ------------------------------ */

const FENCE_H = 10;
const FX = SURROUND_W / 2 - 0.5;
const FZ = SURROUND_L / 2 - 0.5;

export function Fence({ sim, sides = "all" }: { sim: RefObject<Sim>; sides?: "all" | "back" }) {
  const { tex, geos, mat } = useMemo(() => {
    const tex = makeFenceTexture();
    const cell = 0.5;
    const mk = (len: number) => {
      const g = new THREE.PlaneGeometry(len, FENCE_H);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / cell), uv.getY(i) * (FENCE_H / cell));
      return g;
    };
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: DAY.wire, transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide });
    return { tex, geos: { x: mk(FZ * 2), z: mk(FX * 2) }, mat };
  }, []);
  const posts = useRef<THREE.InstancedMesh>(null);
  const postList = useMemo(() => {
    const list: [number, number][] = [];
    for (let x = -FX; x <= FX + 0.01; x += (FX * 2) / 3) list.push([x, -FZ], [x, FZ]);
    for (let z = -FZ + (FZ * 2) / 6; z < FZ - 0.1; z += (FZ * 2) / 6) list.push([-FX, z], [FX, z]);
    return sides === "all" ? list : list.filter(([x, z]) => z < -FZ + 0.1 || x > FX - 0.1);
  }, [sides]);
  useLayoutEffect(() => {
    const m = posts.current;
    if (!m) return;
    const o = new THREE.Object3D();
    postList.forEach(([x, z], i) => {
      o.position.set(x, FENCE_H / 2, z);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [postList]);
  useEffect(() => () => {
    tex.dispose();
    mat.dispose();
    geos.x.dispose();
    geos.z.dispose();
  }, [tex, geos, mat]);
  useFrame(() => void mat.color.lerpColors(DAY.wire, NIGHT.wire, sim.current.dark));
  const all = sides === "all";
  return (
    <group>
      <mesh geometry={geos.z} material={mat} position={[0, FENCE_H / 2, -FZ]} />
      <mesh geometry={geos.x} material={mat} position={[FX, FENCE_H / 2, 0]} rotation={[0, Math.PI / 2, 0]} />
      {all && <mesh geometry={geos.z} material={mat} position={[0, FENCE_H / 2, FZ]} />}
      {all && <mesh geometry={geos.x} material={mat} position={[-FX, FENCE_H / 2, 0]} rotation={[0, Math.PI / 2, 0]} />}
      <instancedMesh ref={posts} args={[undefined, undefined, postList.length]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, FENCE_H, 6]} />
        <meshStandardMaterial color="#59636f" roughness={0.6} metalness={0.4} />
      </instancedMesh>
      {(all ? [-FZ, FZ] : [-FZ]).map((z) => (
        <mesh key={z} position={[0, FENCE_H, z]}>
          <boxGeometry args={[FX * 2, 0.14, 0.14]} />
          <meshStandardMaterial color="#59636f" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      {(all ? [-FX, FX] : [FX]).map((x) => (
        <mesh key={x} position={[x, FENCE_H, 0]}>
          <boxGeometry args={[0.14, 0.14, FZ * 2]} />
          <meshStandardMaterial color="#59636f" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function LightPoles({ sim }: { sim: RefObject<Sim> }) {
  const lamps = useMemo(() => POLES.map(() => new THREE.MeshBasicMaterial({ color: LAMP_OFF, toneMapped: false })), []);
  useEffect(() => () => lamps.forEach((m) => m.dispose()), [lamps]);
  useFrame(() => lamps.forEach((m, i) => m.color.lerpColors(LAMP_OFF, LAMP_ON, sim.current.lamps[i])));
  return (
    <group>
      {POLES.map(([x, z], i) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh position={[0, 11, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.26, 22, 8]} />
            <meshStandardMaterial color="#6b7683" roughness={0.5} metalness={0.5} />
          </mesh>
          <group position={[0, LAMP_H, 0]} rotation={[0, Math.atan2(-x, -z), 0]}>
            <mesh rotation={[0.45, 0, 0]}>
              <boxGeometry args={[3.4, 0.45, 1.8]} />
              <meshStandardMaterial color="#2a323d" roughness={0.5} metalness={0.4} />
            </mesh>
            <mesh position={[0, -0.12, 0.35]} rotation={[0.45, 0, 0]} material={lamps[i]}>
              <boxGeometry args={[3.0, 0.1, 1.4]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/** Sun, sky and floodlights. Switching to night dims the sky first, then the lamps strike pole by pole. */
export function Lighting({ night, sim, reduced, power = 1 }: { night: boolean; sim: RefObject<Sim>; reduced: boolean; power?: number }) {
  const { scene, invalidate, gl } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const spots = useRef<(THREE.SpotLight | null)[]>([]);
  const targets = useMemo(
    () =>
      POLES.map(([x, z]) => {
        const o = new THREE.Object3D();
        o.position.set(x * 0.16, 0, z * 0.42);
        return o;
      }),
    [],
  );
  const lit = useRef(false);

  useEffect(() => {
    patchSim(sim.current, { strike: 0 });
    invalidate();
  }, [night, sim, invalidate]);

  useFrame((_, delta) => {
    const m = sim.current;
    const dt = Math.min(delta, 0.05);
    const goal = night ? 1 : 0;
    let moving = false;
    if (reduced || !lit.current) {
      // first frame, or no motion wanted: start in the right state
      patchSim(m, { dark: goal, lamps: [goal, goal, goal, goal] });
      lit.current = true;
      gl.shadowMap.needsUpdate = true;
    } else {
      m.strike += dt;
      if (m.dark !== goal) {
        m.dark = night ? Math.min(1, m.dark + dt / 0.7) : Math.max(0, m.dark - dt / 0.5);
        moving = true;
      }
      for (let i = 0; i < 4; i++) {
        let v = 0;
        if (night) {
          // cold LEDs: a jump to nearly full, a dip, then steady
          const u = m.strike - 0.42 - i * 0.16;
          v = u <= 0 ? 0 : u < 0.05 ? (u / 0.05) * 1.12 : u < 0.11 ? 1.12 - ((u - 0.05) / 0.06) * 0.5 : Math.min(1, 0.62 + (u - 0.11) / 0.35);
        }
        if (v !== m.lamps[i]) {
          m.lamps[i] = v;
          moving = true;
        }
      }
    }
    const k = m.dark * m.dark * (3 - 2 * m.dark);
    if (hemi.current) hemi.current.intensity = DAY.hemi + (NIGHT.hemi - DAY.hemi) * k;
    if (sun.current) sun.current.intensity = DAY.sun + (NIGHT.sun - DAY.sun) * k;
    patchSim(scene, { environmentIntensity: DAY.env + (NIGHT.env - DAY.env) * k });
    if (scene.background instanceof THREE.Color) scene.background.lerpColors(DAY.sky, NIGHT.sky, k);
    if (scene.fog) scene.fog.color.lerpColors(DAY.sky, NIGHT.sky, k);
    spots.current.forEach((l, i) => {
      if (l) l.intensity = 1150 * power * m.lamps[i];
    });
    if (moving) invalidate();
  }, -5);

  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffffff", "#5f7f66", 1.1]} />
      <directionalLight
        ref={sun}
        position={[-24, 44, -16]}
        intensity={2.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={5}
        shadow-camera-far={120}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      {POLES.map(([x, z], i) => (
        <spotLight
          key={`${x}${z}`}
          ref={(l) => {
            spots.current[i] = l;
          }}
          target={targets[i]}
          position={[x * 0.93, LAMP_H - 0.4, z * 0.93]}
          color="#fff3da"
          intensity={0}
          angle={0.92}
          penumbra={0.75}
          decay={2}
          castShadow={i % 2 === 0}
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0006}
          shadow-normalBias={0.05}
          shadow-radius={3}
        />
      ))}
      {targets.map((t, i) => (
        <primitive key={i} object={t} />
      ))}
    </>
  );
}

export function Furniture() {
  const wood = "#b98a56";
  return (
    <group>
      {/* bench, facing the court (-x), along z */}
      <group position={[12.2, 0, -1.5]}>
        <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.3, 0.14, 6]} />
          <meshStandardMaterial color={wood} roughness={0.8} />
        </mesh>
        <mesh position={[0.62, 2.2, 0]} rotation={[0, 0, 0.12]} castShadow>
          <boxGeometry args={[0.12, 1.3, 6]} />
          <meshStandardMaterial color={wood} roughness={0.8} />
        </mesh>
        {[-2.6, 2.6].map((z) => (
          <mesh key={z} position={[0, 0.7, z]} castShadow>
            <boxGeometry args={[1.1, 1.4, 0.14]} />
            <meshStandardMaterial color={COLORS.dark} roughness={0.5} metalness={0.4} />
          </mesh>
        ))}
      </group>
      {/* shade structure over the bench */}
      <group position={[12.7, 0, -1.5]}>
        {[
          [-1.45, -5.2, 7],
          [-1.45, 5.2, 7],
          [1.45, -5.2, 8.4],
          [1.45, 5.2, 8.4],
        ].map(([x, z, h]) => (
          <mesh key={`${x}${z}`} position={[x, h / 2, z]} castShadow>
            <cylinderGeometry args={[0.12, 0.12, h, 8]} />
            <meshStandardMaterial color="#59636f" roughness={0.5} metalness={0.4} />
          </mesh>
        ))}
        <mesh position={[0, 7.72, 0]} rotation={[0, 0, 0.5]} castShadow>
          <boxGeometry args={[3.3, 0.12, 11.6]} />
          <meshStandardMaterial color="#e8e6dc" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

function RestingBalls({ geo, mat }: { geo: THREE.BufferGeometry; mat: THREE.Material }) {
  return (
    <group>
      <mesh geometry={geo} material={mat} position={[1.6, BALL_R + 0.03, -0.9]} castShadow />
      <mesh geometry={geo} material={mat} position={[-2.4, BALL_R + 0.03, 1.5]} castShadow />
    </group>
  );
}

function RallyBall({
  geo,
  mat,
  sim,
  enabled,
}: {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  sim: RefObject<Sim>;
  enabled: boolean;
}) {
  const ball = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const tmp = useRef<[number, number, number]>([0, 0, 0]);
  const blobTex = useMemo(() => makeBlobTexture(), []);
  useEffect(() => () => blobTex.dispose(), [blobTex]);
  useFrame(() => {
    const b = ball.current;
    const s = blob.current;
    if (!b || !s) return;
    const live = enabled && sim.current.intro > INTRO_CAMERA * 0.85 && rallyAt(sim.current.rallyT, tmp.current);
    b.visible = s.visible = !!live;
    if (!live) return;
    const [x, y, z] = tmp.current;
    b.position.set(x, y, z);
    b.rotation.set(z * 1.4, sim.current.rallyT * 2.2, x * 0.8);
    const k = 1 + y * 0.12;
    s.position.set(x, 0.05, z);
    s.scale.set(0.9 * k, 1, 0.9 * k);
    (s.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 0.85 / (1 + y * 0.35));
  });
  return (
    <>
      <mesh ref={ball} geometry={geo} material={mat} visible={false} />
      <mesh ref={blob} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <planeGeometry args={[1.2, 1.2]} />
        <meshBasicMaterial map={blobTex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-5} polygonOffsetUnits={-5} />
      </mesh>
    </>
  );
}

/* ------------------------------ dimension callouts ------------------------------ */

function Dims({ flat }: { flat: THREE.BufferGeometry }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#dcf34a", toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const bar = (cx: number, cz: number, sx: number, sz: number, key: string) => (
    <mesh key={key} geometry={flat} material={mat} position={[cx, 0.05, cz]} scale={[sx, 1, sz]} />
  );
  const t = 0.14;
  const tick = 1.2;
  const label = "pointer-events-none select-none whitespace-nowrap rounded-full bg-ink/85 px-2.5 py-1 font-display text-[13px] font-semibold uppercase leading-none tracking-wide text-paper";
  return (
    <group>
      {/* width */}
      {bar(0, -24.2, COURT_W, t, "w")}
      {bar(-hw, -24.2, t, tick, "w0")}
      {bar(hw, -24.2, t, tick, "w1")}
      {/* length */}
      {bar(-13, 0, t, COURT_L, "l")}
      {bar(-13, -hl, tick, t, "l0")}
      {bar(-13, hl, tick, t, "l1")}
      {/* kitchen */}
      {bar(-11.5, -KITCHEN / 2, t, KITCHEN, "k")}
      {bar(-11.5, -KITCHEN, tick * 0.8, t, "k0")}
      {bar(-11.5, 0, tick * 0.8, t, "k1")}
      <Html position={[0, 0.3, -25.6]} center zIndexRange={[20, 0]}>
        <div className={label}>20 ft</div>
      </Html>
      <Html position={[-13, 0.3, 0]} center zIndexRange={[20, 0]}>
        <div className={label}>44 ft</div>
      </Html>
      <Html position={[-8.2, 0.3, -KITCHEN / 2]} center zIndexRange={[20, 0]}>
        <div className={label}>Kitchen 7 ft</div>
      </Html>
      <Html position={[0, NET_CENTER_H + 0.9, 0]} center zIndexRange={[20, 0]}>
        <div className={label}>Net 34 in</div>
      </Html>
    </group>
  );
}

/* ------------------------------ camera rig ------------------------------ */

interface RigState {
  init: boolean;
  cur: CamState;
  goal: CamState;
  from: CamState;
  aspect: number;
  moved: boolean;
  dragging: boolean;
  lastInput: number;
  anchor: number | null;
  dir: number;
  timer: ReturnType<typeof setTimeout> | null;
  view: CourtView;
}

function patchSim<T extends object>(target: T, patch: Partial<T>) {
  Object.assign(target, patch);
}
const now = () => performance.now() / 1000;
function setCanvasStyle(el: HTMLElement, touchAction: string, cursor: string) {
  el.style.touchAction = touchAction;
  el.style.cursor = cursor;
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const KEYS = ["tx", "ty", "tz", "theta", "phi", "logR", "fov"] as const;

function nearestTheta(theta: number, ref: number) {
  const tau = Math.PI * 2;
  return theta + Math.round((ref - theta) / tau) * tau;
}

function Rig({
  view,
  interactive,
  autoRotate,
  rally,
  reduced,
  active,
  labels,
  sim,
  onReady,
}: {
  view: CourtView;
  interactive: boolean;
  autoRotate: boolean;
  rally: boolean;
  reduced: boolean;
  active: boolean;
  labels: boolean;
  sim: RefObject<Sim>;
  onReady?: () => void;
}) {
  const { camera, gl, invalidate } = useThree();
  const st = useRef<RigState | null>(null);
  const readyRef = useRef(false);

  // wake the demand loop whenever an input that changes the picture changes
  useEffect(() => {
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [view, rally, labels, reduced, active, autoRotate, invalidate]);

  // view prop -> new goal
  useEffect(() => {
    const s = st.current;
    if (!s) return;
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const g = viewPreset(view, aspect);
    g.theta = nearestTheta(g.theta, s.goal.theta);
    s.goal = g;
    s.view = view;
    s.moved = false;
    s.anchor = null;
    s.lastInput = now();
    invalidate();
  }, [view, gl, invalidate]);

  // pointer / wheel orbit
  useEffect(() => {
    if (!interactive) return;
    const el = gl.domElement;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const touch = () => {
      const s = st.current;
      if (!s) return;
      s.moved = true;
      s.anchor = null;
      s.lastInput = now();
      invalidate();
    };
    const limits = () => viewLimits(st.current?.view ?? "overview");
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      if (st.current) st.current.dragging = true;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
      setCanvasStyle(el, "none", "grabbing");
      touch();
    };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      const s = st.current;
      if (!p || !s) return;
      const lim = limits();
      if (pts.size === 1) {
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const k = ((Math.PI * 2) / Math.max(300, el.clientHeight)) * (lim.look ? -0.55 : 1);
        s.goal.theta -= dx * k;
        s.goal.phi = clamp(s.goal.phi - dy * k, lim.phiMin, lim.phiMax);
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (pts.size === 2 && !lim.look) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) s.goal.logR = clamp(s.goal.logR - Math.log(d / pinch), Math.log(lim.rMin), Math.log(lim.rMax));
        pinch = d;
      }
      touch();
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      pinch = 0;
      if (pts.size === 0) {
        if (st.current) st.current.dragging = false;
        setCanvasStyle(el, "none", "grab");
      }
      touch();
    };
    const wheel = (e: WheelEvent) => {
      const s = st.current;
      if (!s) return;
      const lim = limits();
      if (lim.look) return;
      e.preventDefault();
      s.goal.logR = clamp(s.goal.logR + e.deltaY * 0.0012, Math.log(lim.rMin), Math.log(lim.rMax));
      touch();
    };
    setCanvasStyle(el, "none", "grab");
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      setCanvasStyle(el, "", "");
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [interactive, gl, invalidate]);

  useEffect(
    () => () => {
      const s = st.current;
      if (s?.timer) clearTimeout(s.timer);
    },
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const size = state.size;
    const aspect = size.width / Math.max(1, size.height);
    let s = st.current;
    if (!s) {
      const goal = viewPreset(view, aspect);
      s = st.current = {
        init: true,
        goal,
        cur: { ...goal },
        from: reduced ? { ...goal } : introStart(goal),
        aspect,
        moved: false,
        dragging: false,
        lastInput: now(),
        anchor: null,
        dir: 1,
        timer: null,
        view,
      };
      if (reduced) patchSim(sim.current, { intro: INTRO_TOTAL });
    }
    if (s.timer) {
      clearTimeout(s.timer);
      patchSim(s, { timer: null });
    }

    if (Math.abs(aspect - s.aspect) > 0.02) {
      patchSim(s, { aspect });
      if (!s.moved) {
        const g = viewPreset(s.view, aspect);
        g.theta = nearestTheta(g.theta, s.goal.theta);
        patchSim(s, { goal: g });
      }
    }

    const sm = sim.current;
    const introActive = sm.intro < INTRO_TOTAL;
    if (introActive) patchSim(sm, { intro: Math.min(INTRO_TOTAL, sm.intro + dt) });

    const lim = viewLimits(s.view);
    const canAuto = autoRotate && !reduced && !introActive && !s.dragging && !lim.look;
    let rotating = false;
    if (canAuto) {
      const idle = now() - s.lastInput;
      if (idle > IDLE_RESUME) {
        rotating = true;
        if (s.anchor === null) {
          s.anchor = s.goal.theta;
          s.dir = 1;
        }
        if (s.view === "overview" && aspect >= 0.95) s.goal.theta += 0.09 * dt;
        else {
          s.goal.theta += s.dir * 0.07 * dt;
          if (Math.abs(s.goal.theta - s.anchor) > 0.45) s.dir *= -1;
        }
      }
    }

    // camera
    let settled = true;
    if (sm.intro < INTRO_CAMERA && !reduced) {
      const p = easeOutQuint(sm.intro / INTRO_CAMERA);
      for (const k of KEYS) s.cur[k] = lerp(s.from[k], s.goal[k], p);
      settled = false;
    } else if (reduced) {
      for (const k of KEYS) s.cur[k] = s.goal[k];
    } else {
      const f = 1 - Math.exp(-DAMP * dt);
      for (const k of KEYS) {
        const d = s.goal[k] - s.cur[k];
        const eps = k === "theta" || k === "phi" || k === "logR" ? 2e-4 : 2e-3;
        if (Math.abs(d) > eps) {
          s.cur[k] += d * f;
          settled = false;
        } else s.cur[k] = s.goal[k];
      }
    }

    const c = s.cur;
    const r = Math.exp(c.logR);
    const sp = Math.sin(c.phi);
    camera.position.set(c.tx + r * sp * Math.sin(c.theta), Math.max(0.6, c.ty + r * Math.cos(c.phi)), c.tz + r * sp * Math.cos(c.theta));
    camera.lookAt(c.tx, c.ty, c.tz);
    const persp = camera as THREE.PerspectiveCamera;
    if (Math.abs(persp.fov - c.fov) > 0.01) {
      patchSim(persp, { fov: c.fov });
      persp.updateProjectionMatrix();
    }

    // rally clock
    const rallyOn = rally && !reduced;
    if (rallyOn && sm.intro > INTRO_CAMERA * 0.85) patchSim(sm, { rallyT: (sm.rallyT + dt) % (RALLY_CYCLE * 50) });

    if (!readyRef.current) {
      readyRef.current = true;
      onReady?.();
    }

    const animating = introActive || !settled || rotating || rallyOn;
    if (animating) invalidate();
    else if (autoRotate && !reduced && !lim.look && !s.dragging) {
      // sleep until the idle timeout elapses, then resume rotating
      const wait = Math.max(50, (IDLE_RESUME - (now() - s.lastInput)) * 1000 + 30);
      s.timer = setTimeout(() => invalidate(), wait);
    }
  }, -10);

  return null;
}

/* ------------------------------ scene ------------------------------ */

export interface CourtSceneProps {
  view: CourtView;
  interactive: boolean;
  autoRotate: boolean;
  labels: boolean;
  rally: boolean;
  reduced: boolean;
  active: boolean;
  night: boolean;
  onReady?: () => void;
}

export const newSim = (): Sim => ({ intro: 0, rallyT: 0, dark: 0, lamps: [0, 0, 0, 0], strike: 9 });

export function CourtScene({ view, interactive, autoRotate, labels, rally, reduced, active, night, onReady }: CourtSceneProps) {
  const sim = useRef<Sim>(newSim());
  const { flat, ballGeo, ballMat } = useMemo(
    () => ({
      flat: makeFlatPlane(),
      ballGeo: new THREE.SphereGeometry(BALL_R, 32, 20),
      ballMat: new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.55 }),
    }),
    [],
  );
  useEffect(
    () => () => {
      flat.dispose();
      ballGeo.dispose();
      ballMat.map?.dispose();
      ballMat.dispose();
    },
    [flat, ballGeo, ballMat],
  );

  return (
    <>
      <color attach="background" args={[COLORS.sky]} />
      <fog attach="fog" args={[COLORS.sky, 150, 400]} />
      <Lighting night={night} sim={sim} reduced={reduced} />
      <Environment resolution={64} environmentIntensity={0.55}>
        <Lightformer form="rect" intensity={2.2} position={[0, 12, -10]} scale={[30, 8, 1]} rotation-x={Math.PI / 2.4} color="#ffffff" />
        <Lightformer form="rect" intensity={1.2} position={[-12, 5, 8]} scale={[10, 6, 1]} color="#cfe3ff" />
        <Lightformer form="ring" intensity={1.5} position={[10, 8, 10]} scale={6} color="#fff1d0" />
      </Environment>

      <Ground flat={flat} sim={sim} />
      <CourtLines flat={flat} sim={sim} />
      <Net />
      <Fence sim={sim} />
      <LightPoles sim={sim} />
      <Furniture />
      <RestingBalls geo={ballGeo} mat={ballMat} />
      <RallyBall geo={ballGeo} mat={ballMat} sim={sim} enabled={rally && !reduced} />
      {labels && <Dims flat={flat} />}
      <ContactShadows position={[0, 0.06, 0]} scale={[44, 66]} resolution={512} blur={2.2} opacity={0.4} far={9} frames={1} />

      <Rig
        view={view}
        interactive={interactive}
        autoRotate={autoRotate}
        rally={rally}
        reduced={reduced}
        active={active}
        labels={labels}
        sim={sim}
        onReady={onReady}
      />
    </>
  );
}
