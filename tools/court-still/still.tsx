/* eslint-disable react-hooks/immutability -- a one-shot render script, it sets the three.js camera directly */
/**
 * Renders the hero picture of the court (night, floodlights on, transparent background) from the same
 * models the live 3D preview uses. Not part of the site build: see docs/reference.md for how to run it.
 */
import { createRoot } from "react-dom/client";
import { useMemo, useRef, useEffect } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";
import { COLORS, Fence, Furniture, LightPoles, Lighting, Net, newSim } from "../../components/court/CourtScene";
import { BALL_R, COURT_L, COURT_W, KITCHEN, LINE_W, SURROUND_L, SURROUND_W } from "../../components/court/courtData";

interface Shot {
  w: number;
  h: number;
  /** camera: spherical round the target, feet and radians */
  target: [number, number, number];
  theta: number;
  phi: number;
  r: number;
  fov: number;
  bg?: string;
  exposure?: number;
}

function Line({ x, z, w, l }: { x: number; z: number; w: number; l: number }) {
  return (
    <mesh position={[x, 0.05, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, l]} />
      <meshStandardMaterial color="#ffffff" roughness={0.8} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-4} />
    </mesh>
  );
}

function Slab() {
  const hw = COURT_W / 2;
  const hl = COURT_L / 2;
  const t = LINE_W * 1.25;
  const flat = (w: number, l: number, y: number, c: string, k: number) => (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, l]} />
      <meshStandardMaterial color={c} roughness={0.85} polygonOffset polygonOffsetFactor={-k} polygonOffsetUnits={-k} />
    </mesh>
  );
  return (
    <group>
      <RoundedBox args={[SURROUND_W + 6, 1.7, SURROUND_L + 0.6]} radius={0.35} smoothness={5} position={[0, -0.86, 0]} receiveShadow castShadow>
        <meshStandardMaterial color={COLORS.turf} roughness={0.95} />
      </RoundedBox>
      {flat(COURT_W, COURT_L, 0.015, COLORS.court, 2)}
      {flat(COURT_W, KITCHEN * 2, 0.03, COLORS.kitchen, 3)}
      <Line x={0} z={-hl + t / 2} w={COURT_W} l={t} />
      <Line x={0} z={hl - t / 2} w={COURT_W} l={t} />
      <Line x={-hw + t / 2} z={0} w={t} l={COURT_L} />
      <Line x={hw - t / 2} z={0} w={t} l={COURT_L} />
      <Line x={0} z={-KITCHEN + t / 2} w={COURT_W} l={t} />
      <Line x={0} z={KITCHEN - t / 2} w={COURT_W} l={t} />
      <Line x={0} z={-(KITCHEN + hl) / 2} w={t} l={hl - KITCHEN} />
      <Line x={0} z={(KITCHEN + hl) / 2} w={t} l={hl - KITCHEN} />
    </group>
  );
}

function Cam({ s }: { s: Shot }) {
  const { camera, gl, scene, advance } = useThree();
  useEffect(() => {
    const c = camera as THREE.PerspectiveCamera;
    const sp = Math.sin(s.phi);
    c.position.set(s.target[0] + s.r * sp * Math.sin(s.theta), s.target[1] + s.r * Math.cos(s.phi), s.target[2] + s.r * sp * Math.cos(s.theta));
    c.lookAt(...s.target);
    c.fov = s.fov;
    c.near = 5;
    c.far = 500;
    c.updateProjectionMatrix();
    let n = 0;
    const t = setInterval(() => {
      gl.shadowMap.needsUpdate = true;
      advance(performance.now());
      if (++n === 6) {
        clearInterval(t);
        document.title = "done";
      }
    }, 120);
    return () => clearInterval(t);
  }, [camera, gl, scene, advance, s]);
  return null;
}

function Scene({ s }: { s: Shot }) {
  const sim = useRef(newSim());
  const ball = useMemo(() => new THREE.MeshStandardMaterial({ color: "#dcf34a", roughness: 0.5, emissive: "#5a6410", emissiveIntensity: 0.5 }), []);
  return (
    <>
      {s.bg && <color attach="background" args={[s.bg]} />}
      <Lighting night sim={sim} reduced power={1} />
      <Environment resolution={64} environmentIntensity={0.1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 12, -10]} scale={[30, 8, 1]} rotation-x={Math.PI / 2.4} />
        <Lightformer form="rect" intensity={1.2} position={[-12, 5, 8]} scale={[10, 6, 1]} color="#cfe3ff" />
      </Environment>
      <Slab />
      <Net />
      <Fence sim={sim} sides="back" />
      <LightPoles sim={sim} />
      <Furniture />
      {[
        [1.6, -0.9],
        [-4.2, 9.5],
      ].map(([x, z]) => (
        <mesh key={x} position={[x, BALL_R * 1.3, z]} material={ball} castShadow>
          <sphereGeometry args={[BALL_R * 1.3, 24, 16]} />
        </mesh>
      ))}
      <Cam s={s} />
    </>
  );
}

(window as unknown as { shoot: (s: Shot) => void }).shoot = (s) => {
  const el = document.getElementById("root")!;
  el.style.width = `${s.w}px`;
  el.style.height = `${s.h}px`;
  createRoot(el).render(
    <Canvas
      frameloop="never"
      dpr={window.devicePixelRatio}
      shadows="percentage"
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = s.exposure ?? 1.15;
      }}
    >
      <Scene s={s} />
    </Canvas>,
  );
};
