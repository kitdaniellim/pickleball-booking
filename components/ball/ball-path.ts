/**
 * Scroll-driven pickleball choreography.
 *
 * Everything is a PURE function of window.scrollY (page px): scrubbing backwards is exact.
 * The ball lives in page coordinates and moves through a list of "beats":
 *
 *   hero serve  ->  beat 1  ->  beat 2  ->  ...  ->  finale (button)
 *
 * Each beat owns a scroll range:
 *   [ landing contact + settle hops ]  [ REST: ball sits on the surface and scrolls with it ]
 *   [ push-off squash ]  [ one big arc to the next surface ]
 *
 * The rest range is the "dwell": the section is read while the ball is calm. The arc is a true
 * parabola (lift above the chord between the two surfaces), linear in scroll, so it hangs at the
 * apex and falls fast. Beats that sit closer than MIN_GAP to the previous one are skipped so the
 * ball does not chain-bounce through short sections.
 */

export interface Surface {
  /** page-space left/right bounds of the surface */
  x0: number;
  x1: number;
  /** page-space Y of the surface (top edge of the element) */
  y: number;
  /** dark surface: scuff marks render light */
  dark: boolean;
}

export interface Candidate extends Surface {
  /** landing and rest x (already picked clear of text) */
  x: number;
}

export interface FinalSpot extends Surface {
  /** the ball strikes the button here, then hops to xRest */
  xLand: number;
  xRest: number;
}

export interface PathInput {
  vw: number;
  vh: number;
  /** scrollHeight of the document */
  docH: number;
  candidates: Candidate[];
  final: FinalSpot | null;
  /** serve: grip x (page) and the baseline the ball is served from */
  paddleX: number;
  floor: Surface;
}

export interface BallState {
  x: number;
  y: number;
  /** depth scale (ball comes toward the viewer at the apex) */
  scale: number;
  spin: number;
  /** 0..1 compression along (nx, ny) */
  squash: number;
  nx: number;
  ny: number;
  /** 0..~0.3 stretch along `sAng` */
  stretch: number;
  sAng: number;
  /** screen speed in px per scroll px (for trail) */
  speed: number;
  flight: boolean;
  /** ball is calm: the stage may animate a breathing idle */
  rest: boolean;
  surf: Surface;
  impX: number;
  impY: number;
  impPow: number;
  /** scroll px since the last impact */
  impSince: number;
  /** 0 = paddle strike, 1 = surface */
  impKind: number;
  impAng: number;
  /** paddle angle (rad, 0 = handle down / face up, clockwise positive) and yaw about its long axis */
  th: number;
  yaw: number;
  ghost: [number, number, number];
  ghostA: [number, number, number];
  /** finale: 1 at the strike, springs back through 0 (negative = overshoot) */
  press: number;
  /** finale: optic glow pulse 0..1 */
  glow: number;
}

export interface BeatInfo {
  y: number;
  /** scroll where the ball lands, is settled, and launches again */
  land: number;
  settled: number;
  launch: number;
  x: number;
}

export interface BallPath {
  radius: number;
  /** px per inch of paddle */
  inch: number;
  scrollMax: number;
  pivot: { x: number; y: number };
  sample(s: number, out: BallState): BallState;
  beats: BeatInfo[];
  serve: { hit: number; launch: number };
  /** debug: lowest/highest on-screen centre Y of the ball after the serve */
  screenRange: { min: number; max: number };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const easeOut3 = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t: number) => Math.pow(clamp(t, 0, 1), 2.2);

/** horizontal progress of an arc: most of the sideways travel is spent while the ball climbs */
const ex = (u: number) => 1 - Math.pow(1 - Math.min(1, u / 0.8), 2.4);
const EX_D0 = 2.4 / 0.8;

/** shared scale for contact squash vs. centre drop (ball bottom stays pinned to the surface) */
export const SQUASH_K = 0.34;

interface Seg {
  s0: number;
  s1: number;
  at: (s: number, o: BallState) => void;
}
interface Imp {
  s: number;
  x: number;
  y: number;
  pow: number;
  kind: number;
  ang: number;
}
interface Sched {
  y: number;
  land: number;
  settled: number;
  launch: number;
  wset: number;
  fin: boolean;
}

export function buildBallPath(inp: PathInput): BallPath {
  const { vw, vh } = inp;
  const scrollMax = Math.max(1, inp.docH - vh);
  const inch = clamp(vw * 0.0105, 10.4, 15.2);
  const r = 1.55 * inch;
  const topMin = Math.max(96 + r, vh * 0.11);

  const SIN = 0.58 * vh; // floor's screen Y when the ball has settled
  const WSET = 0.26 * vh;
  const WFIN = 0.3 * vh;
  const WPUSH = 0.035 * vh;
  const ARC_MIN = 0.42 * vh;
  const ARC_PREF = 0.5 * vh;
  const DW_MIN = 0.03 * vh;
  const DW_MAX = 0.44 * vh;
  const MIN_GAP = 0.75 * vh;
  const sHit = 0.17 * vh;
  const cp = 0.04 * vh;
  const follow = 0.24 * vh;
  const launch0 = sHit + cp;

  // ---------- pick beats ----------
  const surfs: Array<Candidate & { fin: boolean; xRest: number }> = [];
  for (const c of [...inp.candidates].sort((a, b) => a.y - b.y)) {
    const prevY = surfs.length ? surfs[surfs.length - 1].y : -Infinity;
    if (c.y - prevY >= MIN_GAP) surfs.push({ ...c, fin: false, xRest: c.x });
  }
  const fin = inp.final;
  if (fin) {
    while (surfs.length && fin.y - surfs[surfs.length - 1].y < MIN_GAP) surfs.pop();
    surfs.push({ x0: fin.x0, x1: fin.x1, y: fin.y, dark: fin.dark, x: fin.xLand, xRest: fin.xRest, fin: true });
  }
  if (!surfs.length) surfs.push({ x0: 0, x1: vw, y: inp.floor.y + vh, dark: false, x: vw * 0.8, xRest: vw * 0.8, fin: true });

  // ---------- schedule ----------
  const schedule = (list: typeof surfs): Sched[] | null => {
    const out: Sched[] = [];
    for (let k = 0; k < list.length; k++) {
      const isFin = list[k].fin && k === list.length - 1;
      const wset = isFin ? WFIN : WSET;
      const prevMin = k === 0 ? launch0 : out[k - 1].settled + DW_MIN;
      const pref = isFin ? scrollMax - WFIN : list[k].y - SIN - wset;
      const land = Math.max(pref, prevMin + ARC_MIN);
      if (land + wset > scrollMax + 1) return null;
      const settled = land + wset;
      if (k > 0) {
        const pa = out[k - 1].settled;
        out[k - 1].launch = clamp(land - ARC_PREF, pa + DW_MIN, Math.min(pa + DW_MAX, land - ARC_MIN));
      }
      out.push({ y: list[k].y, land, settled, launch: k === 0 ? launch0 : 0, wset, fin: isFin });
    }
    out[out.length - 1].launch = Infinity;
    return out;
  };
  let sched = schedule(surfs);
  while (!sched && surfs.length > 1) {
    surfs.splice(surfs.length - 2, 1);
    sched = schedule(surfs);
  }
  if (!sched) {
    // degenerate page: one arc, landing as late as allowed
    const wset = Math.min(WFIN, scrollMax * 0.2);
    const land = Math.max(launch0 + 10, scrollMax - wset);
    sched = [{ y: surfs[surfs.length - 1].y, land, settled: scrollMax, launch: Infinity, wset, fin: true }];
  }
  const S = sched;
  const n = S.length;

  // ---------- paddle & serve ----------
  const Lc = 9.0 * inch; // grip -> strike point
  const Lt = 14.5 * inch; // grip -> face tip
  const px = inp.paddleX;
  const target0 = { x: surfs[0].x, y: surfs[0].y - r };

  const makeSwing = (thHit: number) => {
    const back = thHit - 0.95;
    const wind = back - 0.12;
    const fol = thHit + 1.25;
    const sWind = 0.4 * sHit;
    const th = (s: number) => {
      if (s <= 0) return back;
      if (s < sWind) return lerp(back, wind, smooth(s / sWind));
      if (s < sHit) return lerp(wind, thHit, easeIn((s - sWind) / (sHit - sWind)));
      return lerp(thHit, fol, easeOut3((s - sHit) / follow));
    };
    const yaw = (s: number) => {
      if (s <= 0) return 0.35;
      if (s < sWind) return lerp(0.35, 0.9, smooth(s / sWind));
      if (s < sHit) return lerp(0.9, 0, easeIn((s - sWind) / (sHit - sWind)));
      return lerp(0, 0.42, easeOut3((s - sHit) / follow));
    };
    return { th, yaw, back };
  };

  interface Arc {
    sa: number;
    sb: number;
    xA: number;
    yA: number;
    xB: number;
    yB: number;
    H: number;
    /** sweep sideways only at the very end (finale: comes in low from the gutter, clear of the heading) */
    late?: boolean;
  }
  const arcPos = (a: Arc, s: number) => {
    const t = clamp((s - a.sa) / (a.sb - a.sa), 0, 1);
    return {
      t,
      x: a.xA + (a.xB - a.xA) * (a.late ? Math.pow(t, 5) : ex(t)),
      y: a.yA + (a.yB - a.yA) * t - 4 * a.H * t * (1 - t),
    };
  };
  const makeArc = (xA: number, yA: number, sa: number, xB: number, yB: number, sb: number, late = false): Arc => {
    const W = sb - sa;
    let H = clamp(W * 0.5, 0.08 * vh, 0.3 * vh);
    const arc: Arc = { sa, sb, xA, yA, xB, yB, H, late };
    for (let i = 0; i < 16; i++) {
      let minScreen = Infinity;
      for (let j = 1; j <= 24; j++) {
        const p = arcPos(arc, sa + (W * j) / 24);
        minScreen = Math.min(minScreen, p.y - (sa + (W * j) / 24));
      }
      if (minScreen >= topMin || H < 0.04 * vh) break;
      H *= 0.88;
      arc.H = H;
    }
    return arc;
  };

  // pivot height: the ready pose (tip down-left) must clear the baseline
  let thetaHit = -1.0;
  let swing = makeSwing(thetaHit);
  let py = inp.floor.y - 10 - 0.9 * inch;
  const pivotFor = (th: number) => {
    const c = Math.cos(th - 0.95);
    return inp.floor.y - 2.2 * inch - Math.max(0, -c * Lt, c * 2 * inch);
  };
  const C = (th: number) => ({ x: px + Lc * Math.sin(th), y: py - Lc * Math.cos(th) });
  let arc0: Arc = makeArc(px, py, launch0, target0.x, target0.y, S[0].land);
  for (let it = 0; it < 8; it++) {
    swing = makeSwing(thetaHit);
    py = pivotFor(thetaHit);
    const c0 = C(swing.th(launch0));
    arc0 = makeArc(c0.x, c0.y, launch0, target0.x, target0.y, S[0].land);
    const vx = (arc0.xB - arc0.xA) * EX_D0;
    const vy = arc0.yB - arc0.yA - 4 * arc0.H - (arc0.sb - arc0.sa);
    thetaHit = clamp(Math.atan2(vy, vx), -1.25, -0.55);
  }
  swing = makeSwing(thetaHit);
  py = pivotFor(thetaHit);
  const cHit = C(thetaHit);
  const cLaunch = C(swing.th(launch0));
  arc0 = makeArc(cLaunch.x, cLaunch.y, launch0, target0.x, target0.y, S[0].land);
  const launchAng = Math.atan2(
    arc0.yB - arc0.yA - 4 * arc0.H - (arc0.sb - arc0.sa),
    (arc0.xB - arc0.xA) * EX_D0,
  );

  const floorSurf = inp.floor;
  const segs: Seg[] = [];
  const imps: Imp[] = [];

  // toss: ball is held beside the face, rises, and falls onto the strike point exactly at sHit
  const toss0 = { x: cHit.x + 1.1 * inch, y: cHit.y + 3.0 * inch };
  const tossLift = 4.5 * inch;
  segs.push({
    s0: 0,
    s1: sHit,
    at: (s, o) => {
      const v = s / sHit;
      o.x = lerp(toss0.x, cHit.x, v);
      o.y = lerp(toss0.y, cHit.y, v) - 4 * tossLift * v * (1 - v);
      o.scale = 1 + 0.05 * 4 * v * (1 - v);
      o.flight = true;
      o.rest = s < 2;
      o.surf = floorSurf;
    },
  });
  // contact: ball is pressed on the face while it keeps swinging
  segs.push({
    s0: sHit,
    s1: launch0,
    at: (s, o) => {
      const v = (s - sHit) / cp;
      const c = C(swing.th(s));
      o.x = c.x;
      o.y = c.y;
      o.squash = 0.7 * Math.sin(Math.PI * v);
      o.nx = Math.cos(launchAng);
      o.ny = Math.sin(launchAng);
      o.surf = floorSurf;
    },
  });
  imps.push({ s: sHit, x: cHit.x, y: cHit.y, pow: 1, kind: 0, ang: launchAng });

  // ---------- beats ----------
  const beats: BeatInfo[] = [];
  let prev: { x: number; y: number; surf: Surface } | null = null;
  let screenMin = Infinity;
  let screenMax = -Infinity;
  for (let k = 0; k < n; k++) {
    const sc = S[k];
    const sf = surfs[k];
    const cy = sf.y - r; // ball centre when resting
    const surf: Surface = { x0: sf.x0, x1: sf.x1, y: sf.y, dark: sf.dark };

    // arc from the previous rest (or the serve) to this landing
    let arc: Arc;
    if (k === 0) arc = arc0;
    else {
      const pr = prev!;
      const launch = S[k - 1].launch;
      // push-off squash on the previous surface
      const pSurf = pr.surf;
      segs.push({
        s0: launch,
        s1: launch + WPUSH,
        at: (s, o) => {
          const v = (s - launch) / WPUSH;
          o.squash = 0.5 * smooth(v);
          o.x = pr.x;
          o.y = pr.y + SQUASH_K * o.squash * r;
          o.nx = 0;
          o.ny = -1;
          o.surf = pSurf;
        },
      });
      arc = makeArc(pr.x, pr.y, launch + WPUSH, sf.x, cy, sc.land, sc.fin);
    }
    const a = arc;
    segs.push({
      s0: a.sa,
      s1: a.sb,
      at: (s, o) => {
        const p = arcPos(a, s);
        o.x = p.x;
        o.y = p.y;
        o.scale = 1 + 0.09 * 4 * p.t * (1 - p.t);
        o.flight = true;
        o.surf = surf;
      },
    });
    for (let j = 0; j <= 24; j++) {
      const ss = a.sa + ((a.sb - a.sa) * j) / 24;
      const p = arcPos(a, ss);
      screenMin = Math.min(screenMin, p.y - ss);
      screenMax = Math.max(screenMax, p.y - ss);
    }

    // landing + settle hops
    const pow1 = clamp(0.55 + (a.H / (0.3 * vh)) * 0.45, 0.5, 1);
    const w = sc.fin ? [0.1, 0.34, 0.08, 0.2, 0.06] : [0.17, 0.27, 0.08, 0.2, 0.06];
    const ws = w.map((f) => f * sc.wset);
    const t1 = sc.land;
    const t2 = t1 + ws[0];
    const t3 = t2 + ws[1];
    const t4 = t3 + ws[2];
    const t5 = t4 + ws[3];
    const t6 = t5 + ws[4];
    const h2 = sc.fin ? 1.45 * r : clamp(a.H * 0.2, 1.3 * r, 3.0 * r);
    const h3 = h2 * 0.28;
    const xRest = sf.xRest;
    const xL = sf.x;
    const land = (s0: number, s1: number, pow: number, x: number) =>
      segs.push({
        s0,
        s1,
        at: (s, o) => {
          const v = (s - s0) / (s1 - s0);
          o.squash = pow * Math.sin(Math.PI * v);
          o.x = x;
          o.y = cy + SQUASH_K * o.squash * r;
          o.nx = 0;
          o.ny = -1;
          o.surf = surf;
        },
      });
    land(t1, t2, pow1, xL);
    imps.push({ s: t1, x: xL, y: sf.y, pow: pow1, kind: 1, ang: 0 });
    segs.push({
      s0: t2,
      s1: t3,
      at: (s, o) => {
        const v = (s - t2) / (t3 - t2);
        o.x = lerp(xL, xRest, smooth(v));
        o.y = cy - 4 * h2 * v * (1 - v);
        o.flight = true;
        o.surf = surf;
      },
    });
    land(t3, t4, pow1 * 0.38, xRest);
    imps.push({ s: t3, x: xRest, y: sf.y, pow: pow1 * 0.38, kind: 1, ang: 0 });
    segs.push({
      s0: t4,
      s1: t5,
      at: (s, o) => {
        const v = (s - t4) / (t5 - t4);
        o.x = xRest;
        o.y = cy - 4 * h3 * v * (1 - v);
        o.flight = true;
        o.surf = surf;
      },
    });
    land(t5, t6, pow1 * 0.14, xRest);
    imps.push({ s: t5, x: xRest, y: sf.y, pow: pow1 * 0.14, kind: 1, ang: 0 });
    // rest
    const restEnd = k === n - 1 ? Infinity : S[k].launch;
    segs.push({
      s0: t6,
      s1: restEnd,
      at: (_s, o) => {
        o.x = xRest;
        o.y = cy;
        o.rest = true;
        o.surf = surf;
      },
    });
    beats.push({ y: sf.y, land: sc.land, settled: sc.settled, launch: sc.launch, x: xRest });
    prev = { x: xRest, y: cy, surf };
  }
  segs.sort((p, q) => p.s0 - q.s0);
  imps.sort((p, q) => p.s - q.s);
  // make the first rest start exactly where the settle ends even if rounding left a hairline gap
  const segStarts = segs.map((q) => q.s0);

  const finLand = sched[n - 1].fin ? sched[n - 1].land : Infinity;
  const GH = 0.012 * vh;
  const tmp = {} as BallState;

  const findSeg = (s: number) => {
    let lo = 0;
    let hi = segStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segStarts[mid] <= s) lo = mid;
      else hi = mid - 1;
    }
    return segs[lo];
  };
  const findImp = (s: number) => {
    let lo = -1;
    let hi = imps.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (imps[mid].s <= s) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  const base = (s: number, o: BallState) => {
    o.x = 0;
    o.y = 0;
    o.scale = 1;
    o.squash = 0;
    o.nx = 0;
    o.ny = -1;
    o.flight = false;
    o.rest = false;
    findSeg(s).at(s, o);
  };

  const sample = (sIn: number, o: BallState): BallState => {
    const s = clamp(sIn, 0, scrollMax);
    base(s, o);
    // velocity (screen px per scroll px) for stretch + trail
    o.stretch = 0;
    o.sAng = 0;
    o.speed = 0;
    if (o.flight) {
      const d = 2;
      base(s + d, tmp);
      const x1 = tmp.x;
      const y1 = tmp.y;
      base(s - d, tmp);
      const vxs = (x1 - tmp.x) / (2 * d);
      const vys = (y1 - tmp.y) / (2 * d) - 1;
      const sp = Math.hypot(vxs, vys);
      o.speed = sp;
      o.sAng = Math.atan2(vys, vxs);
      o.stretch = clamp((sp - 1.2) * 0.07, 0, 0.26);
      base(s, o);
      o.speed = sp;
      o.sAng = Math.atan2(vys, vxs);
      o.stretch = clamp((sp - 1.2) * 0.07, 0, 0.26);
    }
    // spin follows horizontal travel (rolling sense) plus a hard spin off the serve
    const since = clamp((s - launch0) / (0.5 * vh), 0, 1);
    o.spin = (0.85 * o.x) / r + (s > launch0 ? -7 * easeOut3(since) : 0);
    o.surf = o.surf ?? floorSurf;

    const ii = findImp(s);
    if (ii >= 0) {
      const im = imps[ii];
      o.impX = im.x;
      o.impY = im.y;
      o.impPow = im.pow;
      o.impSince = s - im.s;
      o.impKind = im.kind;
      o.impAng = im.ang;
    } else {
      o.impX = 0;
      o.impY = 0;
      o.impPow = 0;
      o.impSince = 1e9;
      o.impKind = 1;
      o.impAng = 0;
    }

    const th = swing.th(s);
    o.th = th;
    o.yaw = swing.yaw(s);
    const dth = Math.abs(th - swing.th(s - GH));
    const fast = clamp((dth - 0.03) / 0.09, 0, 1);
    for (let g = 0; g < 3; g++) {
      o.ghost[g] = swing.th(s - GH * (g + 1) * 1.15);
      o.ghostA[g] = fast * [0.2, 0.12, 0.06][g];
    }

    // finale button reaction (spring press + glow pulse)
    const tau = (s - finLand) / (0.2 * vh);
    if (tau >= 0 && tau <= 1.6) {
      const tt = Math.min(1, tau);
      o.press = Math.exp(-3.4 * tau) * Math.cos(8.2 * tau) * (1 - tt * tt * tt) * (tau < 0.02 ? tau / 0.02 : 1);
      o.glow = easeOut3(Math.min(1, tau / 0.1)) * Math.exp(-2.6 * tau) * (1 - smooth((tau - 1) / 0.6));
    } else {
      o.press = 0;
      o.glow = 0;
    }
    return o;
  };

  return {
    radius: r,
    inch,
    scrollMax,
    pivot: { x: px, y: py },
    sample,
    beats,
    serve: { hit: sHit, launch: launch0 },
    screenRange: { min: screenMin, max: screenMax },
  };
}

export const emptyState = (): BallState => ({
  x: 0,
  y: 0,
  scale: 1,
  spin: 0,
  squash: 0,
  nx: 0,
  ny: -1,
  stretch: 0,
  sAng: 0,
  speed: 0,
  flight: false,
  rest: false,
  surf: { x0: 0, x1: 0, y: 0, dark: false },
  impX: 0,
  impY: 0,
  impPow: 0,
  impSince: 1e9,
  impKind: 1,
  impAng: 0,
  th: 0,
  yaw: 0,
  ghost: [0, 0, 0],
  ghostA: [0, 0, 0],
  press: 0,
  glow: 0,
});
