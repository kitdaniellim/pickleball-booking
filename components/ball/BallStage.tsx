"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { buildBallPath, emptyState, type Anchor, type BallPath } from "./ball-path";
import { drawBall, drawImpact, drawPaddle, drawShadow, drawTrail } from "./ball-render";

const DPR_CAP = 2;

/**
 * Fixed full-viewport canvas overlay. Measures the page's `[data-ball-anchor]` floors, builds the
 * trajectory table, and draws the ball as a pure function of scroll progress. Redraws only when the
 * scroll position changes, plus a light idle tick at the two resting ends.
 */
export function BallStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cx = ctx;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = emptyState();
    let path: BallPath | null = null;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let lastScroll = -1;
    let lastIdle = 0;
    let sig = "";
    // Layout changes (e.g. an FAQ item opening) rebuild the path, which moves the ball for the same
    // scroll position. Glide from the last drawn spot to the new one instead of snapping.
    const BLEND_S = 0.35;
    let lastDrawn: { x: number; y: number } | null = null;
    let blendFrom: { x: number; y: number } | null = null;
    let blendStart = 0;

    const measure = (): { sig: string; build: () => BallPath | null } => {
      const sy = window.scrollY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const docH = document.documentElement.scrollHeight;
      const anchors: Anchor[] = [];
      let rest: (Anchor & { x: number }) | null = null;
      document.querySelectorAll<HTMLElement>("[data-ball-anchor]").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width < 8) return;
        const a: Anchor = { x0: b.left, x1: b.right, y: b.top + sy };
        if (el.dataset.ballAnchor === "rest") rest = { ...a, x: b.left + b.width * 0.74 };
        else anchors.push(a);
      });
      const pad = document.querySelector<HTMLElement>("[data-ball-paddle]");
      const pb = pad?.getBoundingClientRect();
      const paddle = pb ? { x: pb.left + pb.width * 0.4, y: pb.top + sy + pb.height * 0.86 } : { x: vw * 0.3, y: vh * 0.65 };
      const r = rest as (Anchor & { x: number }) | null;
      const signature = [vw, vh, docH, anchors.map((a) => `${Math.round(a.y)}:${Math.round(a.x0)}`).join(","), r ? Math.round(r.y) : 0].join("|");
      return {
        sig: signature,
        build: () => {
          if (!r) return null;
          return buildBallPath({ vw, vh, docH, anchors, rest: r, paddle });
        },
      };
    };

    const draw = (time: number) => {
      if (!path) return;
      const scrollY = window.scrollY;
      const p = reduced ? 1 : path.scrollMax > 0 ? Math.min(1, Math.max(0, scrollY / path.scrollMax)) : 0;
      const idle = !reduced && (p < 0.004 || p > 0.996);
      if (blendFrom && blendStart < 0) blendStart = time;
      const blending = blendFrom !== null && time - blendStart < BLEND_S;
      if (!blending) blendFrom = null;
      if (!idle && !blending && scrollY === lastScroll) return;
      if (idle && scrollY === lastScroll && time - lastIdle < 0.033) return;
      lastScroll = scrollY;
      lastIdle = time;

      path.sample(p, state);
      const r = path.radius;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, h);

      // paddle (page-anchored, swing angle from progress)
      const pad = path.paddle;
      const padY = pad.y - scrollY;
      if (padY > -300 && padY < h + 300) {
        const angle = reduced ? path.sample(0.08, emptyState()).paddle : state.paddle;
        drawPaddle(cx, pad.x, padY, angle, pad.geom);
      }

      let bx = state.x;
      let by = state.y - scrollY;
      if (blendFrom) {
        const t = Math.min(1, (time - blendStart) / BLEND_S);
        const e = 1 - Math.pow(1 - t, 3);
        bx = blendFrom.x + (bx - blendFrom.x) * e;
        by = blendFrom.y + (by - blendFrom.y) * e;
      }
      let wobble = 0;
      if (idle) {
        // gentle breathing at the two resting ends
        const s = Math.sin(time * 2.1);
        wobble = 0.012 * s;
        if (p < 0.004) by += Math.sin(time * 1.6) * 2.5;
      }
      if (by < -r * 3 || by > h + r * 3) {
        lastDrawn = null; // offscreen: nothing visible to glide from
        return;
      }

      const floorScreen = state.floorY - scrollY;
      if (floorScreen > -40 && floorScreen < h + 40) {
        drawShadow(cx, bx, floorScreen, r, Math.max(0, state.floorY - (state.y + r)), state.squash);
      }
      if (!reduced) {
        drawImpact(cx, state.impX, state.impY - scrollY, r, state.since, state.impPow);
        if (state.squash < 0.002) drawTrail(cx, bx, by, r, state.vx, state.vy);
      }
      drawBall(cx, bx, by, r, state, wobble);
      lastDrawn = { x: bx, y: by };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };

    const rebuild = () => {
      const m = measure();
      if (m.sig === sig && path) return;
      sig = m.sig;
      resize();
      if (path && lastDrawn && !reduced) {
        blendFrom = lastDrawn;
        blendStart = -1; // stamped with the ticker clock on the next draw
      }
      path = m.build();
      lastScroll = -1;
    };

    rebuild();
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(rebuild, 120);
    };
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    window.addEventListener("resize", schedule);
    window.addEventListener("load", schedule);
    document.fonts?.ready.then(schedule).catch(() => {});

    const tick = (time: number) => draw(time);
    gsap.ticker.add(tick);
    // Dev/test hook: lets a headless run read the path diagnostics.
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __ball?: () => BallPath | null }).__ball = () => path;
    }

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("load", schedule);
      gsap.ticker.remove(tick);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[var(--z-ball)] h-full w-full"
    />
  );
}
