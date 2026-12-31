"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { buildBallPath, emptyState, type Anchor, type BallPath } from "./ball-path";
import { drawBall, drawBall3D, drawImpact, drawPaddle, drawPaddleShadow, drawShadow, type Rgb } from "./ball-render";
import type { Gear } from "./gear-3d";
import { TILE_CENTRE_IN, TILE_IN, frame, type PaddlePose } from "./pose";
import { pock } from "./pock";

const DPR_CAP = 2;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Any CSS colour to 0..255 rgb, by letting the canvas parse it. */
function rgbReader() {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  const seen = new Map<string, Rgb>();
  return (css: string): Rgb => {
    const hit = seen.get(css);
    if (hit || !x) return hit ?? [12, 26, 43];
    x.fillStyle = "#000";
    x.fillStyle = css;
    x.fillRect(0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data;
    const v: Rgb = [d[0], d[1], d[2]];
    seen.set(css, v);
    return v;
  };
}

/** Colour of the surface an anchor stands for: its own background, or the nearest one behind it. */
function surfaceColour(el: HTMLElement): string {
  for (let e: HTMLElement | null = el.matches("[data-ball-anchor=rest]") ? ((el.firstElementChild as HTMLElement) ?? el) : el; e; e = e.parentElement) {
    const bg = getComputedStyle(e).backgroundColor;
    if (bg && bg !== "transparent" && !/(,|\/)\s*0\)$/.test(bg)) return bg;
  }
  return "#0c1a2b";
}

/**
 * Fixed full-viewport canvas overlay. Measures the page's `[data-ball-anchor]` floors, builds the
 * trajectory table, and draws the ball as a pure function of scroll progress. Redraws only when the
 * scroll position changes, plus a light tick while the paddle waits in the hero.
 *
 * Flat drawings paint first; the 3D ball and paddle load once the page is idle and fade in over them.
 * In the hero, pressing `[data-ball-tap]` bats the ball straight up.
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
    const rest = emptyState();
    let path: BallPath | null = null;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let lastScroll = -1;
    let lastDraw = 0;
    let sig = "";
    const readRgb = rgbReader();
    const floors = new Map<number, { rgb: Rgb; el: HTMLElement }>();
    let lastHit = NaN;
    /** simulated time on show. Follows the scroll until the ball reaches the last button, then runs by itself. */
    let clock = -1;

    // Layout changes (e.g. an FAQ item opening) rebuild the path, which moves the ball for the same
    // scroll position. Glide from the last drawn spot to the new one instead of snapping.
    const BLEND_S = 0.35;
    let lastDrawn: { x: number; y: number } | null = null;
    let blendFrom: { x: number; y: number } | null = null;
    let blendStart = 0;

    // --- 3D ---
    let gear: Gear | null = null;
    let gearAt = -1; // ticker time the 3D pair started fading in
    let gone = false;
    const loadGear = async () => {
      const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      if (net?.saveData || /2g/.test(net?.effectiveType ?? "")) return;
      try {
        const m = await import("./gear-3d");
        if (gone || !path) return;
        const d = Math.min(window.devicePixelRatio || 1, DPR_CAP);
        const g = await m.createGear(Math.ceil(TILE_IN * path.paddle.inch * Math.max(d, 1.5)));
        if (gone) return g.dispose();
        gear = g;
        lastScroll = -1;
      } catch {
        /* no WebGL: the flat drawings stay */
      }
    };
    let idleId = 0;
    const whenIdle = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(() => void loadGear(), { timeout: 2000 });
      else idleId = setTimeout(() => void loadGear(), 400) as unknown as number;
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    // --- in the hand: the paddle leans to the pointer, and a press bats the ball up ---
    const aim = { x: 0, y: 0, tx: 0, ty: 0 };
    const toy = { h: 0, v: 0, kick: 0, kv: 0, spin: 0, live: false };
    const TOY_G = 2300;
    /** ticker time of the last sign of life. The held paddle sways for a few seconds after it, then goes still. */
    let stirred = 0;
    /** ticker time the page last moved: blur and dust clear when it stops, so nothing hangs in the air */
    let movedAt = 0;
    const CLEAR_S = 0.32;
    const STILL_S = 8;
    const bat = () => {
      if (!path || reduced || window.scrollY / path.scrollMax > 0.01) return;
      toy.kv = 420; // the paddle always swings
      if (toy.h < 78 && toy.v < 300) {
        const room = Math.min(path.start.y - 96, h * 0.34);
        toy.v = Math.sqrt(2 * TOY_G * Math.max(60, room));
        pock(1);
      }
      toy.live = true;
      stirred = gsap.ticker.time;
    };
    const stepToy = (dt: number) => {
      if (!toy.live) return;
      toy.kv += (-1500 * toy.kick - 46 * toy.kv) * dt;
      toy.kick += toy.kv * dt;
      if (toy.h > 0 || toy.v > 0) {
        toy.v -= TOY_G * dt;
        toy.h += toy.v * dt;
        toy.spin += dt * 3.4;
        if (toy.h <= 0) {
          toy.h = 0;
          const up = -toy.v * 0.46;
          if (up > 130) {
            pock(Math.min(0.5, up / 900));
            toy.kv = -up * 0.16;
          }
          toy.v = up > 130 ? up : 0;
        }
      }
      if (toy.h === 0 && toy.v === 0 && Math.abs(toy.kick) < 0.1 && Math.abs(toy.kv) < 2) {
        toy.kick = toy.kv = 0;
        toy.live = false;
      }
    };
    const onTap = (e: Event) => {
      if ((e.target as Element | null)?.closest?.("[data-ball-tap]")) bat();
    };
    document.addEventListener("click", onTap);
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const onMove = (e: PointerEvent) => {
      aim.tx = (e.clientX / Math.max(1, w)) * 2 - 1;
      aim.ty = (e.clientY / Math.max(1, h)) * 2 - 1;
      stirred = gsap.ticker.time;
    };
    if (fine && !reduced) window.addEventListener("pointermove", onMove, { passive: true });

    const measure = (): { sig: string; build: () => BallPath | null } => {
      const sy = window.scrollY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const docH = document.documentElement.scrollHeight;
      const anchors: Anchor[] = [];
      let end: (Anchor & { x: number }) | null = null;
      floors.clear();
      document.querySelectorAll<HTMLElement>("[data-ball-anchor]").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width < 8) return;
        const a: Anchor = { x0: b.left, x1: b.right, y: b.top + sy };
        floors.set(Math.round(a.y), { rgb: readRgb(surfaceColour(el)), el });
        if (el.dataset.ballAnchor === "rest") end = { ...a, x: b.left + b.width * 0.74 };
        else anchors.push(a);
      });
      const pad = document.querySelector<HTMLElement>("[data-ball-paddle]");
      const pb = pad?.getBoundingClientRect();
      const paddle = pb ? { x: pb.left + pb.width * (vw < 1024 ? 0.4 : 0.47), y: pb.top + sy + pb.height * 0.72 } : { x: vw * 0.3, y: vh * 0.65 };
      const r = end as (Anchor & { x: number }) | null;
      const signature = [vw, vh, docH, anchors.map((a) => `${Math.round(a.y)}:${Math.round(a.x0)}`).join(","), r ? Math.round(r.y) : 0, Math.round(paddle.x), Math.round(paddle.y)].join("|");
      return { sig: signature, build: () => (r ? buildBallPath({ vw, vh, docH, anchors, rest: r, paddle }) : null) };
    };

    const paintPaddle = (pose: PaddlePose, x: number, y: number, ball: [number, number, number] | null, m: number) => {
      if (!path) return;
      const inch = path.paddle.inch;
      if (m < 1) {
        cx.globalAlpha = 1 - m;
        drawPaddle(cx, x, y, pose, inch);
      }
      if (gear && m > 0) {
        const css = inch * TILE_IN;
        const t = gear.paddle(css * Math.max(dpr, 1.5), pose, ball);
        const { u } = frame(pose);
        cx.globalAlpha = m;
        cx.imageSmoothingQuality = "high";
        cx.drawImage(t.canvas, t.sx, t.sy, t.size, t.size, x + u[0] * TILE_CENTRE_IN * inch - css / 2, y + u[1] * TILE_CENTRE_IN * inch - css / 2, css, css);
      }
      cx.globalAlpha = 1;
    };

    const paintBall = (x: number, y: number, r: number, st: typeof state, spin: number, bounce: Rgb, m: number, moving = 0) => {
      if (m < 1) {
        cx.globalAlpha = 1 - m;
        drawBall(cx, x, y, r, st);
        cx.globalAlpha = 1;
      }
      if (gear && m > 0) {
        cx.globalAlpha = m;
        drawBall3D(cx, gear, dpr, x, y, r, st, spin, bounce, moving);
        cx.globalAlpha = 1;
      }
    };

    const draw = (time: number) => {
      if (!path) return;
      const scrollY = window.scrollY;
      const p = path.scrollMax > 0 ? Math.min(1, Math.max(0, scrollY / path.scrollMax)) : 0;
      const dt = Math.min(0.033, Math.max(0, time - lastDraw));
      if (gear && gearAt < 0) gearAt = time;
      const m = gear ? (reduced ? 1 : smooth(0, 0.35, time - gearAt)) : 0;

      if (blendFrom && blendStart < 0) blendStart = time;
      const blending = blendFrom !== null && time - blendStart < BLEND_S;
      if (!blending) blendFrom = null;

      const hand = reduced ? 0 : 1 - smooth(0, 0.012, p); // 1 while the ball is still on the paddle
      if (hand === 0) toy.live = false;
      const want = path.timeOf(p);
      let running = false;
      if (reduced || clock < 0) clock = want;
      else if (want > path.tLand) {
        clock = Math.min(path.duration, Math.max(clock, path.tLand) + dt);
        running = clock < path.duration;
      } else if (clock > path.tLand + 0.02 && clock > want) {
        clock = Math.max(want, clock - dt * 6); // scrolled back up: run the hops backwards, quickly
        running = clock > want;
      } else clock = want;
      if (scrollY !== lastScroll) movedAt = stirred = time;
      if (running) movedAt = time;
      const moving = 1 - smooth(0.08, CLEAR_S, time - movedAt);
      const busy = blending || toy.live || running || (m > 0 && m < 1) || (!reduced && time - movedAt < CLEAR_S + 0.05);
      const sway = 1 - smooth(STILL_S - 3, STILL_S, time - stirred);
      if (!busy && scrollY === lastScroll && !(hand > 0 && time - stirred < STILL_S && time - lastDraw >= 0.032)) return;
      lastScroll = scrollY;
      lastDraw = time;
      if (hand > 0) {
        aim.x += (aim.tx - aim.x) * Math.min(1, dt * 5);
        aim.y += (aim.ty - aim.y) * Math.min(1, dt * 5);
        stepToy(dt);
      } else if (toy.h || toy.kick) Object.assign(toy, { h: 0, v: 0, kick: 0, kv: 0 });

      path.sampleAt(clock, state);
      const r = path.radius;
      const { inch } = path.paddle;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, h);

      // ---- hero: paddle (page-anchored) ----
      const padY = path.paddle.y - scrollY;
      const heroVisible = padY > -20 * inch && padY < h + 20 * inch;
      const breathe = hand * sway * Math.sin(time * 1.5);
      const lift = hand * (breathe * 2.2 - toy.kick);
      if (heroVisible) {
        const src = reduced ? path.sample(0, rest) : state;
        const pose: PaddlePose = {
          theta: src.paddle.theta + hand * (0.012 * breathe - 0.05 * aim.y + toy.kick * 0.0035),
          phi: src.paddle.phi + hand * (0.03 * sway * Math.sin(time * 0.9) + 0.13 * aim.x),
          lean: src.paddle.lean + hand * 0.12 * aim.y,
        };
        const { u } = frame(pose);
        const floor = path.paddleFloor - scrollY;
        drawPaddleShadow(cx, path.paddle.x + u[0] * TILE_CENTRE_IN * inch, floor, (Math.abs(u[0]) * 9 + 3) * inch, Math.max(0, floor - padY - u[1] * TILE_CENTRE_IN * inch));
        const near: [number, number, number] | null =
          reduced || p < 0.06 ? [(src.x - path.paddle.x) / inch, (src.y - hand * toy.h - path.paddle.y) / inch, src.z] : null;
        paintPaddle(pose, path.paddle.x, padY + lift, near, m);
        if (reduced) paintBall(src.x, src.y - scrollY, r, src, src.spin, [0, 0, 0], m);
      }
      if (reduced) {
        path.sample(1, state);
        const by = state.y - scrollY;
        if (by > -r * 3 && by < h + r * 3) {
          drawShadow(cx, state.x, state.floorY - scrollY, r, 0, 0);
          paintBall(state.x, by, r, state, state.spin, [0.1, 0.12, 0.02], m);
        }
        return;
      }

      // ---- ball ----
      let bx = state.x;
      let by = state.y - scrollY + lift - hand * toy.h;
      if (blendFrom) {
        const t = Math.min(1, (time - blendStart) / BLEND_S);
        const e = 1 - Math.pow(1 - t, 3);
        bx = blendFrom.x + (bx - blendFrom.x) * e;
        by = blendFrom.y + (by - blendFrom.y) * e;
      }
      if (by < -r * 3 || by > h + r * 3) {
        lastDrawn = null; // offscreen: nothing visible to glide from
        return;
      }

      const floorScreen = state.floorY - scrollY;
      const height = Math.max(0, state.floorY - (state.y + r));
      const floor = floors.get(Math.round(state.floorY))?.rgb ?? [12, 26, 43];
      if (p > 0.035 && floorScreen > -40 && floorScreen < h + 40) drawShadow(cx, bx, floorScreen, r, height, state.squash);
      const struck = floors.get(Math.round(state.impY));
      const under = struck?.rgb ?? floor;
      // tell the surface it was hit, so it can give a little (see WeekBoard)
      if (state.impPow > 0.12 && state.impX !== lastHit) {
        if (state.since < 0.12 && struck) {
          struck.el.dispatchEvent(new CustomEvent("ball-hit", { detail: { x: state.impX, pow: state.impPow } }));
          if (struck.el.dataset.ballAnchor === "rest") {
            // the button sinks under the ball and comes back
            const sink = 7 * state.impPow;
            struck.el.animate([{ transform: "none" }, { transform: `translateY(${sink}px)`, offset: 0.25 }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" });
          }
        }
        lastHit = state.impX;
      }
      const light = under[0] * 0.3 + under[1] * 0.59 + under[2] * 0.11 > 140;
      if (moving > 0) {
        cx.globalAlpha = moving;
        drawImpact(cx, state.impX, state.impY - scrollY, r, state.since, state.impPow, light ? "12,26,43" : "244,242,234");
        cx.globalAlpha = 1;
      }

      // the ball picks up colour from whatever it is about to land on
      const k = Math.exp(-height / (r * 5)) * 0.9;
      const lin = (v: number) => Math.pow(v / 255, 2.2) * k;
      paintBall(bx, by, r, state, state.spin + toy.spin, [lin(floor[0]), lin(floor[1]), lin(floor[2])], m, moving);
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
      const next = measure();
      if (next.sig === sig && path) return;
      sig = next.sig;
      resize();
      if (path && lastDrawn && !reduced) {
        blendFrom = lastDrawn;
        blendStart = -1; // stamped with the ticker clock on the next draw
      }
      path = next.build();
      clock = -1;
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
      (window as unknown as { __ball?: () => unknown }).__ball = () => ({ path, gear: !!gear, toy });
    }

    return () => {
      gone = true;
      window.clearTimeout(timer);
      if ("cancelIdleCallback" in window) window.cancelIdleCallback(idleId);
      clearTimeout(idleId);
      ro.disconnect();
      document.removeEventListener("click", onTap);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("load", schedule);
      window.removeEventListener("load", whenIdle);
      gsap.ticker.remove(tick);
      gear?.dispose();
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
