/**
 * Scroll-driven pickleball trajectory.
 *
 * The ball lives in PAGE coordinates (floors are DOM anchors, so they never move relative to content).
 * We simulate it once per layout in time (gravity, vertical + horizontal drag, restitution with an
 * impact-speed fall-off, a short ground contact with squash), then pair the sim clock with a camera
 * S(t): the scroll offset that keeps the ball on screen. S(t) is piecewise linear between the
 * moments the ball touches each floor, so progress p = S / scrollMax maps 1:1 to sim time and the
 * whole scene is a pure function of p (scrubbing backwards is exact).
 *
 * Ball motion therefore follows real time: it accelerates on falls, hangs at apexes, and the
 * contact squash occupies a few pixels of scroll.
 */

import { BALL_IN, LENGTH_IN, ballOnFace, type PaddlePose } from "./pose";

export interface Anchor {
  /** page-space left/right bounds the ball may land within */
  x0: number;
  x1: number;
  /** page-space Y of the floor surface (top edge of the element) */
  y: number;
}

export interface PathInput {
  vw: number;
  vh: number;
  /** scrollHeight of the document */
  docH: number;
  anchors: Anchor[];
  /** resting place (final CTA): a floor plus the x the ball should end on */
  rest: Anchor & { x: number };
  /** pivot (the paddle's grip) in page space */
  paddle: { x: number; y: number };
}

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** accumulated roll in radians */
  spin: number;
  /** 0..1 squash along (nx, ny) while touching something */
  squash: number;
  nx: number;
  ny: number;
  /** floor the ball is currently heading to / resting on (page Y) */
  floorY: number;
  /** seconds since the last impact */
  since: number;
  impX: number;
  impY: number;
  /** 0..1 strength of the last impact */
  impPow: number;
  /** toward the viewer, inches: only matters for the shadow the ball drops on the paddle */
  z: number;
  /** paddle swing */
  paddle: PaddlePose;
  /** camera offset the ball was simulated with, page px */
  scroll: number;
  /** 0..1 */
  p: number;
}

export interface BallPath {
  radius: number;
  scrollMax: number;
  /** grip pivot in page space, and page px per real inch */
  paddle: { x: number; y: number; inch: number };
  /** page Y of the surface under the paddle */
  paddleFloor: number;
  /** ball in the hand: where it rests on the paddle before the serve */
  start: { x: number; y: number };
  /** table duration in seconds */
  duration: number;
  sample(p: number, out: BallState): BallState;
  /** simulated time at progress p, and the state at a given time */
  timeOf(p: number): number;
  sampleAt(t: number, out: BallState): BallState;
  /** when the ball first touches the final button. From here on it can run on its own clock. */
  tLand: number;
  /** debug: min/max of the ball's on-screen centre Y (px) over the whole path */
  screenRange: { min: number; max: number };
  /** debug: first/last bounce counts */
  bounces: number;
}

const DT = 1 / 240;

const G_FACTOR = 3.2; // g = 3.2 * vh  (812 -> ~2600 px/s^2)
const K_Y = 0.55; // vertical drag, 1/s
const K_X = 0.4; // horizontal drag, 1/s
const E0 = 0.72; // restitution
const CONTACT = 0.075; // seconds the ball spends squashed on a floor

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t: number) => Math.pow(clamp(t, 0, 1), 2.2);
const easeInOut = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const mixPose = (a: PaddlePose, b: PaddlePose, t: number): PaddlePose => ({
  theta: lerp(a.theta, b.theta, t),
  phi: lerp(a.phi, b.phi, t),
  lean: lerp(a.lean, b.lean, t),
});

interface Part {
  t0: number;
  t1: number;
  /** returns state at absolute time t (within [t0, t1]) */
  at: (t: number) => Partial<RawState>;
}
interface RawState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  omega: number;
  squash: number;
  nx: number;
  ny: number;
  floorY: number;
  z: number;
}

export function buildBallPath(input: PathInput): BallPath {
  const { vw, vh } = input;
  const r = vw < 640 ? clamp(vw * 0.046, 14.5, 20) : clamp(vw * 0.0175, 18, 26);
  const g = G_FACTOR * vh;
  const scrollMax = Math.max(1, input.docH - vh);
  const inch = r / BALL_IN; // ball and paddle share one real-world scale

  // --- closed-form vertical flight with linear drag (y down, v0 negative = up) ---
  const gk = g / K_Y;
  const yAt = (y0: number, v0: number, tau: number) => y0 + gk * tau + (v0 - gk) * (1 - Math.exp(-K_Y * tau)) / K_Y;
  const vAt = (v0: number, tau: number) => gk + (v0 - gk) * Math.exp(-K_Y * tau);
  /** time until the ball, launched from y0 with v0, comes back down to yL (the second root). */
  const solveT = (y0: number, v0: number, yL: number) => {
    let lo = v0 < 0 ? Math.log((gk - v0) / gk) / K_Y : 0; // apex
    let hi = lo + 0.05;
    while (yAt(y0, v0, hi) < yL && hi < 20) hi *= 1.6;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (yAt(y0, v0, mid) < yL) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  /** launch vy that reaches yL after exactly T */
  const v0ForT = (y0: number, yL: number, T: number) =>
    ((yL - y0 - gk * T) * K_Y) / (1 - Math.exp(-K_Y * T)) + gk;
  const xAt = (x0: number, vx0: number, tau: number) => x0 + (vx0 * (1 - Math.exp(-K_X * tau))) / K_X;
  const vxFor = (dx: number, T: number) => (dx * K_X) / (1 - Math.exp(-K_X * T));

  // ---------- floors ----------
  const hit = { x: 0, y: 0 };
  // at rest the paddle points left: keep its tip on screen
  const pivot = { x: Math.max(input.paddle.x, LENGTH_IN * inch + 14), y: input.paddle.y };

  let anchors = input.anchors
    .filter((a) => a.y > pivot.y + 40 && a.y < input.rest.y - vh * 0.22)
    .sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const restFloor = input.rest;
  if (anchors.length === 0) anchors = [{ x0: 0, x1: vw, y: Math.min(restFloor.y - vh * 0.5, pivot.y + vh * 0.5) }];

  // landing x per anchor: zig-zag across the viewport, clamped to what the element allows
  const padX = r + 6;
  const targets = anchors.map((a, i) => {
    const f = (i % 2 === 0 ? 0.72 : 0.27) + Math.sin(i * 2.1) * 0.05;
    const lo = a.x0 + padX;
    const hi = a.x1 - padX;
    return hi <= lo ? (a.x0 + a.x1) / 2 : clamp(f * vw, lo, hi);
  });

  const parts: Part[] = [];
  const keys: Array<[number, number]> = [[0, 0]]; // [t, scroll]
  const bounces: Array<{ t: number; x: number; y: number; pow: number }> = [];

  // ---------- paddle & toss ----------
  const Tt = 0.5; // toss duration
  const Tcp = 0.06; // contact with the paddle
  const firstFloor = anchors[0].y - r;
  const xFirst = targets[0];
  const T0 = clamp(0.62 + (firstFloor - pivot.y) / vh * 0.5, 0.55, 1.05); // serve flight time

  // fixed point: paddle angle depends on launch direction, launch on hit point
  const PHI_HIT = 0.42;
  let thetaHit = -1.2;
  let nrm = { x: Math.cos(thetaHit + Math.PI / 2), y: Math.sin(thetaHit + Math.PI / 2) };
  const launch = { vx: 300, vy: -200 };
  let zHit = 0;
  for (let it = 0; it < 6; it++) {
    nrm = { x: -Math.sin(thetaHit), y: Math.cos(thetaHit) };
    const c = ballOnFace({ theta: thetaHit, phi: PHI_HIT, lean: 0 });
    hit.x = pivot.x + c[0] * inch;
    hit.y = pivot.y + c[1] * inch;
    zHit = c[2];
    launch.vx = vxFor(xFirst - hit.x, T0);
    launch.vy = v0ForT(hit.y, firstFloor, T0);
    const phi = Math.atan2(launch.vy, launch.vx);
    thetaHit = clamp(phi - Math.PI / 2, -1.9, -0.25);
  }

  // Swing: held out like a tray with the ball on it, a small pop, wind back, through the ball, and over.
  const pRest: PaddlePose = { theta: -Math.PI + 0.1, phi: 0.78, lean: 0.2 };
  const pPop: PaddlePose = { theta: -Math.PI + 0.26, phi: 0.74, lean: 0.12 };
  const pBack: PaddlePose = { theta: Math.max(thetaHit - 1.5, -Math.PI - 0.32), phi: 0.6, lean: -0.16 };
  const pHitPose: PaddlePose = { theta: thetaHit, phi: PHI_HIT, lean: 0 };
  const pFollow: PaddlePose = { theta: thetaHit + 1.05, phi: 1.0, lean: 0.24 };
  const paddleAt = (t: number): PaddlePose => {
    if (t < 0.09) return mixPose(pRest, pPop, easeOut(t / 0.09));
    if (t < 0.28) return mixPose(pPop, pBack, easeInOut((t - 0.09) / 0.19));
    if (t < Tt) return mixPose(pBack, pHitPose, easeIn((t - 0.28) / (Tt - 0.28)));
    // the ball takes the speed: the paddle drops to a slow follow-through and never catches it
    return mixPose(pHitPose, pFollow, 1 - Math.exp(-Math.max(0, t - Tt - 0.03) / 0.42));
  };

  // toss: leaves the face it was resting on, rises, falls back onto the hit point exactly at Tt
  const c0 = ballOnFace(pRest);
  const tossStart = { x: pivot.x + c0[0] * inch, y: pivot.y + c0[1] * inch };
  const tossV0 = v0ForT(tossStart.y, hit.y, Tt);
  const tossVx = vxFor(hit.x - tossStart.x, Tt);
  parts.push({
    t0: 0,
    t1: Tt,
    at: (t) => ({
      x: xAt(tossStart.x, tossVx, t),
      y: yAt(tossStart.y, tossV0, t),
      vx: tossVx * Math.exp(-K_X * t),
      vy: vAt(tossV0, t),
      omega: 1.5,
      z: lerp(c0[2], zHit, t / Tt),
      floorY: anchors[0].y,
    }),
  });

  // paddle contact (ball squashed against the face), then launch
  const tHit = Tt;
  const sPaddle = 0.2;
  parts.push({
    t0: tHit,
    t1: tHit + Tcp,
    at: (t) => {
      const u = (t - tHit) / Tcp;
      const s = sPaddle * Math.sin(Math.PI * u);
      return {
        x: hit.x - nrm.x * s * r * 0.6,
        y: hit.y - nrm.y * s * r * 0.6,
        vx: 0,
        vy: 0,
        omega: 4 + u * 10,
        z: zHit,
        squash: s / 0.3,
        nx: nrm.x,
        ny: nrm.y,
        floorY: anchors[0].y,
      };
    },
  });
  bounces.push({ t: tHit, x: hit.x, y: hit.y, pow: -0.9 });

  const tLaunch0 = tHit + Tcp;
  const pHit = 0.035;
  keys.push([tHit, pHit * scrollMax]);

  // ---------- flights ----------
  type Flight = { x0: number; y0: number; vx: number; vy: number; T: number };
  const emitFlight = (t0: number, f: Flight, floorY: number): Part => ({
    t0,
    t1: t0 + f.T,
    at: (t) => {
      const tau = t - t0;
      return {
        x: xAt(f.x0, f.vx, tau),
        y: yAt(f.y0, f.vy, tau),
        vx: f.vx * Math.exp(-K_X * tau),
        vy: vAt(f.vy, tau),
        omega: (f.vx * Math.exp(-K_X * tau)) / r * 0.7,
        floorY,
      };
    },
  });

  const vcapUp = Math.sqrt(2 * g * vh * 0.17);
  const vminUp = Math.sqrt(2 * g * vh * 0.05);

  let t = tLaunch0;
  let cur: Flight = { x0: hit.x, y0: hit.y, vx: launch.vx, vy: launch.vy, T: T0 };
  let sPrev = pHit * scrollMax;
  let landingIndex = 0;
  let tLand = 0;

  /** surf = floor surface Y (page). Ball centre rests at surf - r. */
  const landOn = (surf: number, xLand: number, flight: Flight, yl: number, final = false) => {
    parts.push(emitFlight(t, flight, surf));
    const tl = t + flight.T;
    const vIn = vAt(flight.vy, flight.T);
    const vxIn = flight.vx * Math.exp(-K_X * flight.T);
    const minStep = vh * 0.12 * clamp(flight.T / 0.7, 0.4, 1);
    const sWanted = surf - yl;
    const sThis = final ? sWanted : Math.max(sWanted, sPrev + minStep);
    keys.push([tl, sThis]);
    sPrev = sThis;
    const pow = clamp(vIn / 1800, 0.15, 1);
    const smax = clamp(0.1 + 0.2 * pow, 0.1, 0.3);
    const skid = vxIn * CONTACT * 0.45;
    parts.push({
      t0: tl,
      t1: tl + CONTACT,
      at: (tt) => {
        const u = (tt - tl) / CONTACT;
        const s = smax * Math.sin(Math.PI * u);
        return {
          x: xLand + skid * u,
          y: surf - r + s * r,
          vx: vxIn * (1 - u),
          vy: 0,
          omega: lerp((vxIn / r) * 0.7, (vxIn * 0.8) / r, u),
          squash: s / 0.3,
          nx: 0,
          ny: -1,
          floorY: surf,
        };
      },
    });
    bounces.push({ t: tl, x: xLand, y: surf, pow });
    t = tl + CONTACT;
    return { vIn, xAfter: xLand + skid };
  };

  const ylFor = (i: number) => vh * (0.6 + 0.07 * Math.sin(i * 1.9 + 0.6));

  let x = hit.x;
  let vInPrev = 0;
  let xAfter = 0;
  for (let i = 0; i < anchors.length; i++) {
    const surf = anchors[i].y;
    if (i > 0) {
      const vUp = clamp(E0 * vInPrev, vminUp, vcapUp);
      const T = solveT(anchors[i - 1].y - r, -vUp, surf - r);
      cur = { x0: xAfter, y0: anchors[i - 1].y - r, vx: vxFor(targets[i] - xAfter, T), vy: -vUp, T };
    }
    const res = landOn(surf, targets[i], cur, ylFor(landingIndex++));
    vInPrev = res.vIn;
    xAfter = res.xAfter;
    x = targets[i];
  }

  // ---------- final: land on the rest floor, decaying hops, roll to a stop ----------
  {
    const restSurf = restFloor.y;
    const restC = restSurf - r;
    const prevC = anchors[anchors.length - 1].y - r;
    const dir = restFloor.x >= x ? 1 : -1;
    const dTotal = clamp(vw * 0.22, 70, 220);
    const xLand = clamp(restFloor.x - dir * dTotal, restFloor.x0 + padX, restFloor.x1 - padX);
    const vUp = clamp(E0 * vInPrev, vminUp, vcapUp);
    const T = solveT(prevC, -vUp, restC);
    cur = { x0: xAfter, y0: prevC, vx: vxFor(xLand - xAfter, T), vy: -vUp, T };
    const tl = t + T;
    const restScreen = restSurf - scrollMax;
    const room = Math.max(0, vh * 0.9 - restScreen);
    const dS = Math.min(clamp(scrollMax * 0.08, vh * 0.15, vh * 0.4), room);
    const sRest = clamp(scrollMax - dS, sPrev + vh * 0.05, scrollMax - 1);
    const res = landOn(restSurf, xLand, cur, 0, true);
    keys[keys.length - 1] = [tl, sRest];
    tLand = tl;
    sPrev = sRest;

    const hops: Array<{ T: number; vUp: number; vIn: number }> = [];
    let v = E0 * res.vIn;
    while (v > 140 && hops.length < 9) {
      const T2 = solveT(restC, -v, restC);
      const vIn = vAt(-v, T2);
      hops.push({ T: T2, vUp: v, vIn });
      v = E0 * vIn;
    }
    const rollT = 0.7;
    const weights = hops.map((h, j) => h.T * Math.pow(0.7, j));
    const wRoll = (weights.length ? weights[weights.length - 1] : 0.3) * 0.9;
    const wSum = weights.reduce((acc, w) => acc + w, 0) + wRoll;
    const dRest = restFloor.x - res.xAfter;
    let xh = res.xAfter;
    hops.forEach((h, j) => {
      const dx = (dRest * weights[j]) / wSum;
      const f: Flight = { x0: xh, y0: restC, vx: vxFor(dx, h.T), vy: -h.vUp, T: h.T };
      parts.push(emitFlight(t, f, restSurf));
      const tl2 = t + h.T;
      const dur = CONTACT * 0.8;
      const pow = clamp(h.vIn / 1800, 0.08, 0.6);
      const sm = clamp(0.06 + 0.2 * pow, 0.06, 0.2);
      const xl = xh + dx;
      const vxh = f.vx * Math.exp(-K_X * h.T);
      parts.push({
        t0: tl2,
        t1: tl2 + dur,
        at: (tt) => {
          const u = (tt - tl2) / dur;
          const s = sm * Math.sin(Math.PI * u);
          return { x: xl + vxh * 0.02 * u, y: restC + s * r, vx: vxh * (1 - u), vy: 0, omega: vxh / r, squash: s / 0.3, nx: 0, ny: -1, floorY: restSurf };
        },
      });
      bounces.push({ t: tl2, x: xl, y: restSurf, pow });
      t = tl2 + dur;
      xh = xl + vxh * 0.02;
    });
    const t0r = t;
    const dRoll = restFloor.x - xh;
    parts.push({
      t0: t0r,
      t1: t0r + rollT,
      at: (tt) => {
        const u = (tt - t0r) / rollT;
        const e = 1 - Math.pow(1 - u, 2);
        const vx = (dRoll * 2 * (1 - u)) / rollT;
        return { x: xh + dRoll * e, y: restC, vx, vy: 0, omega: vx / r, floorY: restSurf };
      },
    });
    t = t0r + rollT;
    keys.push([t, scrollMax]);
  }
  const tEnd = t;

  // ---------- sampling pass ----------
  const N = Math.ceil(tEnd / DT) + 1;
  const F = {
    p: new Float32Array(N),
    x: new Float32Array(N),
    y: new Float32Array(N),
    vx: new Float32Array(N),
    vy: new Float32Array(N),
    spin: new Float32Array(N),
    squash: new Float32Array(N),
    nx: new Float32Array(N),
    ny: new Float32Array(N),
    floorY: new Float32Array(N),
    since: new Float32Array(N),
    impX: new Float32Array(N),
    impY: new Float32Array(N),
    impPow: new Float32Array(N),
    z: new Float32Array(N),
    theta: new Float32Array(N),
    phi: new Float32Array(N),
    lean: new Float32Array(N),
    scroll: new Float32Array(N),
  };

  const camAt = (tt: number, kp: { i: number }) => {
    while (kp.i < keys.length - 2 && tt > keys[kp.i + 1][0]) kp.i++;
    const [ta, sa] = keys[kp.i];
    const [tb, sb] = keys[kp.i + 1];
    return lerp(sa, sb, clamp((tt - ta) / Math.max(1e-6, tb - ta), 0, 1));
  };

  const kp = { i: 0 };
  let pi = 0;
  let bi = -1;
  let ang = 0;
  let minSY = Infinity;
  let maxSY = -Infinity;
  let last: RawState = { x: hit.x, y: hit.y, vx: 0, vy: 0, omega: 0, squash: 0, nx: 0, ny: -1, floorY: anchors[0].y, z: 0 };
  let prevP = 0;
  for (let n = 0; n < N; n++) {
    const tt = Math.min(n * DT, tEnd);
    while (pi < parts.length - 1 && tt > parts[pi].t1) pi++;
    const part = parts[pi];
    const raw: RawState = { ...last, squash: 0, nx: 0, ny: -1, ...part.at(clamp(tt, part.t0, part.t1)) };
    last = raw;
    ang += raw.omega * DT;
    while (bi + 1 < bounces.length && bounces[bi + 1].t <= tt) bi++;
    const b = bounces[Math.max(bi, 0)];
    const S = camAt(tt, kp);
    const pp = Math.max(prevP, clamp(S / scrollMax, 0, 1));
    prevP = pp;
    F.p[n] = pp;
    F.x[n] = raw.x;
    F.y[n] = raw.y;
    F.vx[n] = raw.vx;
    F.vy[n] = raw.vy;
    F.spin[n] = ang;
    F.squash[n] = raw.squash;
    F.nx[n] = raw.nx;
    F.ny[n] = raw.ny;
    F.floorY[n] = raw.floorY;
    F.since[n] = bi < 0 ? 9 : tt - b.t;
    F.impX[n] = b.x;
    F.impY[n] = b.y;
    F.impPow[n] = bi < 0 ? 0 : b.pow;
    F.z[n] = raw.z;
    const pose = paddleAt(tt);
    F.theta[n] = pose.theta;
    F.phi[n] = pose.phi;
    F.lean[n] = pose.lean;
    F.scroll[n] = S;
    const sy = raw.y - S;
    if (tt > Tt) {
      minSY = Math.min(minSY, sy);
      maxSY = Math.max(maxSY, sy);
    }
  }
  F.p[N - 1] = 1;

  /** fractional table index at progress p */
  const indexOf = (p: number) => {
    const pc = clamp(p, 0, 1);
    let lo = 0;
    let hi = N - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (F.p[mid] <= pc) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const j = Math.min(N - 1, i + 1);
    const span = F.p[j] - F.p[i];
    return i + (span > 1e-9 ? clamp((pc - F.p[i]) / span, 0, 1) : 0);
  };
  const read = (at: number, out: BallState): BallState => {
    const i = Math.min(N - 1, Math.max(0, Math.floor(at)));
    const j = Math.min(N - 1, i + 1);
    const f = at - i;
    const L = (a: Float32Array) => lerp(a[i], a[j], f);
    out.x = L(F.x);
    out.y = L(F.y);
    out.vx = L(F.vx);
    out.vy = L(F.vy);
    out.spin = L(F.spin);
    out.squash = L(F.squash);
    out.nx = F.nx[i];
    out.ny = F.ny[i];
    out.floorY = F.floorY[i];
    out.since = F.since[i] + f * DT;
    out.impX = F.impX[i];
    out.impY = F.impY[i];
    out.impPow = F.impPow[i];
    out.z = L(F.z);
    out.paddle.theta = L(F.theta);
    out.paddle.phi = L(F.phi);
    out.paddle.lean = L(F.lean);
    out.scroll = L(F.scroll);
    out.p = L(F.p);
    return out;
  };
  const sample = (p: number, out: BallState) => read(indexOf(p), out);

  return {
    radius: r,
    scrollMax,
    paddle: { x: pivot.x, y: pivot.y, inch },
    paddleFloor: anchors[0].y,
    start: tossStart,
    duration: tEnd,
    sample,
    timeOf: (p) => indexOf(p) * DT,
    sampleAt: (t, out) => read(clamp(t / DT, 0, N - 1), out),
    tLand,
    screenRange: { min: minSY, max: maxSY },
    bounces: bounces.length,
  };
}

export const emptyState = (): BallState => ({
  x: 0, y: 0, vx: 0, vy: 0, spin: 0, squash: 0, nx: 0, ny: -1, floorY: 0, since: 9, impX: 0, impY: 0, impPow: 0, z: 0, paddle: { theta: 0, phi: 1, lean: 0 }, scroll: 0, p: 0,
});
