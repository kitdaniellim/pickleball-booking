"use client";

import { Component, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { CourtDiagram } from "./CourtDiagram";
import { CourtScene } from "./CourtScene";
import { CourtSkeleton } from "./CourtSkeleton";
import { ViewSwitcher } from "./ViewSwitcher";
import { useClubNight } from "./useClubNight";
import type { CourtView } from "./courtData";

export type { CourtView } from "./courtData";

export interface CourtPreviewProps {
  className?: string;
  /** drag / pinch to orbit, wheel to zoom. Default false. */
  interactive?: boolean;
  /** gentle auto-rotate; pauses on interaction and resumes after ~3.5s idle. Default false. */
  autoRotate?: boolean;
  /** camera preset. Omit to let the component keep its own (starts at "overview"). */
  view?: CourtView;
  onViewChange?: (v: CourtView) => void;
  /* additive, optional */
  /** dimension callouts (20 ft, 44 ft, Kitchen 7 ft, Net 34 in). Default false. */
  showLabels?: boolean;
  /** demo rally loop. Default true. Always off under prefers-reduced-motion. */
  rally?: boolean;
  /** floodlights on under a dark sky. Defaults to what it is outside in Cebu right now. */
  night?: boolean;
  /** render a small built-in view switcher over the canvas. Default false. */
  viewSwitcher?: boolean;
}

const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function hasWebGL() {
  try {
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl2") || cv.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn("CourtPreview: 3D scene failed, showing diagram.", err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Fallback({ className }: { className?: string }) {
  return (
    <div className={`relative flex items-center justify-center bg-ink ${className ?? ""}`}>
      <CourtDiagram className="h-full max-h-full w-auto max-w-full p-4" />
    </div>
  );
}

export function CourtPreview({
  className = "",
  interactive = false,
  autoRotate = false,
  view,
  onViewChange,
  showLabels = false,
  rally = true,
  viewSwitcher = false,
  night,
}: CourtPreviewProps) {
  const nightNow = useClubNight();
  const box = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(subscribeMotion, getMotion, () => false);
  const [webgl, setWebgl] = useState<"unknown" | "ok" | "none">("unknown");
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [dpr, setDpr] = useState(1.75);
  const [ownView, setOwnView] = useState<CourtView>("overview");
  const current = view ?? ownView;

  useEffect(() => {
    // one-time capability probe; has to run on the client after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebgl(hasWebGL() ? "ok" : "none");
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const on = () => setTabVisible(document.visibilityState === "visible");
    on();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  const onReady = useCallback(() => setReady(true), []);
  const change = (v: CourtView) => {
    setOwnView(v);
    onViewChange?.(v);
  };
  const active = inView && tabVisible;

  if (webgl === "none") return <Fallback className={className} />;

  return (
    <div ref={box} className={`relative isolate overflow-hidden bg-ink ${className}`}>
      {webgl === "ok" && (
        <Boundary fallback={<Fallback className="absolute inset-0" />}>
          <Canvas
            className="!absolute inset-0"
            frameloop={active ? "demand" : "never"}
            dpr={[1, dpr]}
            shadows="percentage"
            camera={{ fov: 36, near: 0.5, far: 600, position: [0, 60, -100] }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1;
              // shadows are static: render the map once
              gl.shadowMap.autoUpdate = false;
              gl.shadowMap.needsUpdate = true;
            }}
          >
            <PerformanceMonitor onDecline={() => setDpr(1)} />
            <CourtScene
              view={current}
              interactive={interactive}
              autoRotate={autoRotate}
              labels={showLabels}
              rally={rally}
              reduced={reduced}
              active={active}
              night={night ?? nightNow}
              onReady={onReady}
            />
          </Canvas>
        </Boundary>
      )}
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out ${ready ? "opacity-0" : "opacity-100"}`}
        aria-hidden={ready}
      >
        <CourtSkeleton className="h-full w-full" />
      </div>
      {viewSwitcher && (
        <div className="absolute inset-x-3 bottom-3 z-10">
          <ViewSwitcher value={current} onChange={change} size="sm" tone="dark" />
        </div>
      )}
    </div>
  );
}
