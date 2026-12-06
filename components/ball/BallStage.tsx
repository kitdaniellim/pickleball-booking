"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { buildBallPath, emptyState, type BallPath, type Candidate, type FinalSpot, type Surface } from "./ball-path";
import { drawBall, drawFlash, drawImpact, drawPaddle, drawShadow, drawTrail, setRenderDpr } from "./ball-render";

const DPR_CAP = 2;

interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Page-space boxes of visible text lines and interactive controls (read once per layout, never per frame). */
function collectObstacles(sy: number): Box[] {
  const out: Box[] = [];
  const root = document.querySelector("main");
  if (!root) return out;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || el.tagName === "STYLE" || el.closest('[aria-hidden="true"]')) continue;
    range.selectNodeContents(node);
    for (const b of Array.from(range.getClientRects())) {
      if (b.width < 2 || b.height < 2) continue;
      out.push({ x0: b.left, x1: b.right, y0: b.top + b.height * 0.14 + sy, y1: b.bottom - b.height * 0.2 + sy });
    }
  }
  root.querySelectorAll<HTMLElement>("a,button,summary").forEach((el) => {
    if (el.closest('[aria-hidden="true"]')) return;
    const b = el.getBoundingClientRect();
    if (b.width > 2) out.push({ x0: b.left, x1: b.right, y0: b.top + sy, y1: b.bottom + sy });
  });
  return out;
}

const parseRgb = (c: string) => {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
};
function isDark(el: HTMLElement | null): boolean {
  while (el) {
    const c = parseRgb(getComputedStyle(el).backgroundColor);
    if (c && c.a > 0.5) return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 < 0.45;
    el = el.parentElement;
  }
  return false;
}

/** Pick the rest x along an element's top edge: closest to the wanted side, clear of text above it. */
function pickX(spans: Array<[number, number]>, y: number, r: number, side: "left" | "right", obs: Box[]): number {
  let best = (spans[0][0] + spans[0][1]) / 2;
  let bestCost = Infinity;
  const want = side === "right" ? Math.max(...spans.map((s) => s[1])) : Math.min(...spans.map((s) => s[0]));
  for (const [a, b] of spans) {
    let lo = a + r + 8;
    let hi = b - r - 8;
    if (hi < lo) lo = hi = (a + b) / 2;
    for (let x = lo; x <= hi + 0.5; x += 6) {
      const rest: Box = { x0: x - r - 10, x1: x + r + 10, y0: y - 2 * r - 8, y1: y - 2 };
      const lane: Box = { x0: x - r - 2, x1: x + r + 2, y0: y - 2 * r - 200, y1: y - 2 * r - 8 };
      let cost = Math.abs(x - want);
      for (const o of obs) {
        if (hit(rest, o)) {
          cost += 5000;
          break;
        }
      }
      for (const o of obs) {
        if (hit(lane, o)) {
          cost += 60;
          break;
        }
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = x;
      }
    }
  }
  return best;
}

/**
 * Fixed full-viewport canvas overlay. Measures the page's `[data-ball-anchor]` surfaces, builds the
 * choreography, and draws everything as a pure function of scroll position. Redraws only when the
 * scroll position changes, plus a light idle tick while the ball rests.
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
    let restEl: HTMLElement | null = null;
    let lastPress = "";
    // Layout changes (e.g. an FAQ item opening) rebuild the path, which moves the ball for the same
    // scroll position. Glide from the last drawn spot to the new one instead of snapping.
    const BLEND_S = 0.35;
    let lastDrawn: { x: number; y: number } | null = null;
    let blendFrom: { x: number; y: number } | null = null;
    let blendStart = 0;

    const measure = () => {
      const sy = window.scrollY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const docH = document.documentElement.scrollHeight;
      const inch = Math.min(15.2, Math.max(10.4, vw * 0.0105));
      const r = 1.55 * inch;
      const desktop = vw >= 900;

      const raw: Array<{ el: HTMLElement; x0: number; x1: number; y: number }> = [];
      let finalEl: HTMLElement | null = null;
      document.querySelectorAll<HTMLElement>("[data-ball-anchor]").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width < 8) return;
        if (el.dataset.ballAnchor === "rest") finalEl = el;
        else raw.push({ el, x0: b.left, x1: b.right, y: b.top + sy });
      });
      raw.sort((a, b) => a.y - b.y);
      // elements sharing a top edge (a row of cards) are one surface
      const groups: Array<typeof raw> = [];
      for (const a of raw) {
        const g = groups[groups.length - 1];
        if (g && Math.abs(g[0].y - a.y) < 4) g.push(a);
        else groups.push([a]);
      }

      const pad = document.querySelector<HTMLElement>("[data-ball-paddle]");
      const flo = document.querySelector<HTMLElement>("[data-ball-floor]");
      const pb = pad?.getBoundingClientRect();
      const fb = flo?.getBoundingClientRect();
      const floorY = fb ? fb.top + sy : pb ? pb.bottom + sy - 36 : vh * 0.9;
      const floor: Surface = { x0: 0, x1: vw, y: floorY, dark: true };
      const paddleX = pb ? pb.left + pb.width * (desktop ? 0.28 : 0.58) : vw * 0.3;

      const fEl = finalEl as HTMLElement | null;
      const signature = [
        vw,
        vh,
        docH,
        Math.round(floorY),
        groups.map((g) => `${Math.round(g[0].y)}:${Math.round(g[0].x0)}:${g.length}`).join(","),
        fEl ? Math.round(fEl.getBoundingClientRect().top + sy) : 0,
      ].join("|");

      return {
        sig: signature,
        build: (): BallPath | null => {
          if (!fEl) return null;
          const obs = collectObstacles(sy);
          const candidates: Candidate[] = groups.map((g) => {
            const first = g[0];
            const side = (first.el.dataset.ballRest === "left" ? "left" : "right") as "left" | "right";
            const x = pickX(
              g.map((e) => [e.x0, e.x1] as [number, number]),
              first.y,
              r,
              side,
              obs,
            );
            const x0 = Math.min(...g.map((e) => e.x0));
            const x1 = Math.max(...g.map((e) => e.x1));
            return { x0, x1, y: first.y, dark: isDark(first.el), x };
          });
          const fb2 = fEl.getBoundingClientRect();
          const final: FinalSpot = {
            x0: fb2.left,
            x1: fb2.right,
            y: fb2.top + sy,
            dark: isDark(fEl),
            xLand: fb2.left + fb2.width * (desktop ? 0.5 : 0.62),
            xRest: fb2.right - (r + 14),
          };
          restEl = fEl;
          return buildBallPath({ vw, vh, docH, candidates, final, paddleX, floor });
        },
      };
    };

    const setVars = (press: number, glow: number) => {
      if (!restEl) return;
      const key = `${press.toFixed(3)}|${glow.toFixed(3)}`;
      if (key === lastPress) return;
      lastPress = key;
      restEl.style.setProperty("--press", press.toFixed(3));
      restEl.style.setProperty("--glow", glow.toFixed(3));
    };

    const draw = (time: number) => {
      if (!path) return;
      const scrollY = window.scrollY;
      const s = reduced ? path.scrollMax : scrollY;
      if (blendFrom && blendStart < 0) blendStart = time;
      const blending = blendFrom !== null && time - blendStart < BLEND_S;
      if (!blending) blendFrom = null;

      path.sample(s, state);
      const idle = !reduced && state.rest;
      if (!idle && !blending && scrollY === lastScroll) return;
      if (idle && !blending && scrollY === lastScroll && time - lastIdle < 0.033) return;
      lastScroll = scrollY;
      lastIdle = time;

      const r = path.radius;
      const vh = h;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, h);

      // paddle (page-anchored; static ready pose under reduced motion)
      const pv = path.pivot;
      const padY = pv.y - scrollY;
      if (padY > -300 && padY < h + 300) {
        if (reduced) {
          const ps = emptyState();
          path.sample(0, ps);
          drawPaddle(cx, pv.x, padY, path.inch, ps, false);
        } else {
          drawPaddle(cx, pv.x, padY, path.inch, state);
        }
      }

      let bx = state.x;
      let by = state.y - scrollY;
      let wobble = 0;
      if (idle) {
        const t = time;
        wobble = 0.014 * Math.sin(t * 2.1);
        if (state.surf.y > 0 && state.y < state.surf.y - r * 2.2) by += Math.sin(t * 1.6) * 2.5; // held in the hand
      }
      if (blendFrom) {
        const t = Math.min(1, (time - blendStart) / BLEND_S);
        const e = 1 - Math.pow(1 - t, 3);
        bx = blendFrom.x + (bx - blendFrom.x) * e;
        by = blendFrom.y + (by - blendFrom.y) * e;
      }
      if (!reduced) setVars(state.press, state.glow);
      if (by < -r * 3 || by > h + r * 3) {
        lastDrawn = null;
        return;
      }

      const sf = state.surf;
      const surfScreen = sf.y - scrollY;
      if (surfScreen > -60 && surfScreen < h + 60) {
        const edge = 30;
        const vis = Math.min(1, Math.max(0, (bx - (sf.x0 - edge)) / edge), Math.max(0, (sf.x1 + edge - bx) / edge));
        drawShadow(cx, bx, surfScreen, r * state.scale, Math.max(0, sf.y - (state.y + r)), state.squash, vis);
      }
      if (!reduced) {
        const imY = state.impY - scrollY;
        if (state.impKind === 1) drawImpact(cx, state.impX, imY, r, state.impSince, state.impPow, vh, sf.dark);
        drawTrail(cx, bx, by, r * state.scale, state);
      }
      drawBall(cx, bx, by, r, state, wobble);
      if (!reduced && state.impKind === 0) drawFlash(cx, state.impX, state.impY - scrollY, r, state.impSince, state.impAng, vh);
      lastDrawn = { x: bx, y: by };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
      setRenderDpr(dpr);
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
        blendStart = -1;
      }
      path = m.build();
      lastScroll = -1;
      // test hook: beat scroll positions as JSON on the canvas element
      if (path) {
        canvas.dataset.beats = JSON.stringify({
          scrollMax: path.scrollMax,
          serve: path.serve,
          beats: path.beats.map((b) => ({ y: Math.round(b.y), land: Math.round(b.land), settled: Math.round(b.settled), launch: Number.isFinite(b.launch) ? Math.round(b.launch) : null, x: Math.round(b.x) })),
        });
      }
    };

    rebuild();
    // test hook: sample the choreography at an arbitrary scroll position
    (canvas as unknown as { __sample?: (y: number) => { x: number; y: number; sq: number } }).__sample = (y) => {
      const o = emptyState();
      path?.sample(y, o);
      return { x: o.x, y: o.y, sq: o.squash };
    };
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

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("load", schedule);
      gsap.ticker.remove(tick);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[var(--z-ball)] h-full w-full" />;
}
