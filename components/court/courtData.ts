/** Pure data for the court preview: dimensions (1 unit = 1 ft), view presets and the demo rally plan. No three imports. */

export type CourtView = "overview" | "baseline" | "kitchen" | "player";

export const VIEWS: { id: CourtView; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "baseline", label: "Baseline" },
  { id: "kitchen", label: "Kitchen" },
  { id: "player", label: "Player" },
];

export const COURT_W = 20;
export const COURT_L = 44;
export const KITCHEN = 7;
export const SURROUND_W = 30;
export const SURROUND_L = 60;
export const LINE_W = 2 / 12;
export const NET_POST_H = 3;
export const NET_CENTER_H = 34 / 12;
export const BALL_R = 0.16; // real ball is 0.12; slightly oversized so it reads from the aerial view
export const GRAVITY = 32.2;

/** Camera state in spherical form around `target`. phi is polar from +Y, theta is azimuth from +Z toward +X. */
export interface CamState {
  tx: number;
  ty: number;
  tz: number;
  theta: number;
  phi: number;
  /** log of the orbit radius so zoom feels even */
  logR: number;
  fov: number;
}

export interface ViewLimits {
  phiMin: number;
  phiMax: number;
  rMin: number;
  rMax: number;
  /** first-person: radius is fixed and drag direction is inverted (look around) */
  look: boolean;
}

const deg = (d: number) => (d * Math.PI) / 180;

/** Build a state from an eye point and the point it looks at. */
function fromEye(eye: [number, number, number], at: [number, number, number]): CamState {
  const dx = eye[0] - at[0];
  const dy = eye[1] - at[1];
  const dz = eye[2] - at[2];
  const r = Math.hypot(dx, dy, dz);
  return { tx: at[0], ty: at[1], tz: at[2], theta: Math.atan2(dx, dz), phi: Math.acos(dy / r), logR: Math.log(r), fov: 40 };
}

/** First-person: orbit radius is tiny so the camera effectively sits on the target and drag looks around. */
function fromLook(eye: [number, number, number], at: [number, number, number]): CamState {
  const s = fromEye(eye, at);
  const r = 0.05;
  // camera = target + r*dir(theta, phi); look direction = -dir. Put the target r ahead of the eye.
  const fx = at[0] - eye[0];
  const fy = at[1] - eye[1];
  const fz = at[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz);
  return {
    tx: eye[0] + (fx / fl) * r,
    ty: eye[1] + (fy / fl) * r,
    tz: eye[2] + (fz / fl) * r,
    theta: s.theta,
    phi: s.phi,
    logR: Math.log(r),
    fov: 40,
  };
}

/** `aspect` < 1 (portrait) pushes aerial views back so the whole court still fits. */
export function viewPreset(view: CourtView, aspect: number): CamState {
  const fit = aspect >= 1.25 ? 1 : 1 + (1.25 - aspect) * 1.3;
  switch (view) {
    case "overview": {
      // tall screens look down the length of the court, so it fills the frame instead of being cut at the sides
      if (aspect < 0.95) return { tx: 0, ty: 0, tz: -2, theta: deg(162), phi: deg(46), logR: Math.log(118 - 34 * Math.max(0, aspect - 0.5)), fov: 36 };
      return { tx: 0, ty: 0, tz: 0, theta: deg(150), phi: deg(57), logR: Math.log(64 * fit), fov: 36 };
    }
    case "baseline": {
      const s = fromEye([0, 5.6, -27], [0, 2.2, 3]);
      s.fov = 46;
      s.logR += Math.log(1 + (fit - 1) * 0.55);
      return s;
    }
    case "kitchen":
      return { ...fromEye([9.5, 3.6, -12], [-1, 1.4, 2]), fov: 52 };
    case "player":
      return { ...fromLook([4.5, 5.6, -17], [-1.5, 2.6, 8]), fov: 64 };
  }
}

export function viewLimits(view: CourtView): ViewLimits {
  switch (view) {
    case "overview":
      return { phiMin: deg(14), phiMax: deg(84), rMin: 26, rMax: 150, look: false };
    case "baseline":
      return { phiMin: deg(40), phiMax: deg(87), rMin: 14, rMax: 80, look: false };
    case "kitchen":
      return { phiMin: deg(45), phiMax: deg(87), rMin: 6, rMax: 50, look: false };
    case "player":
      return { phiMin: deg(70), phiMax: deg(112), rMin: 0.05, rMax: 0.05, look: true };
  }
}

/** Where the intro fly-in starts, relative to the first preset. */
export function introStart(goal: CamState): CamState {
  return { ...goal, theta: goal.theta - 0.95, phi: deg(18), logR: goal.logR + 0.32 };
}

export const easeOutQuint = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 5);

/* ------------------------------ demo rally ------------------------------ */

export interface Leg {
  /** seconds from cycle start */
  t0: number;
  dur: number;
  from: [number, number, number];
  to: [number, number, number];
  vy: number;
  /** a ground contact happens at the end of this leg */
  bounce: boolean;
}

type P = [number, number, number];
const R = BALL_R;

/** Plan one parabolic leg; lengthens the flight until the ball clears the net by `clear` ft. */
function leg(t0: number, from: P, to: P, dur: number, bounce: boolean, clear = 3.5): Leg {
  let T = dur;
  const crosses = from[2] * to[2] < 0;
  for (let i = 0; i < 40; i++) {
    const vy = (to[1] - from[1] + 0.5 * GRAVITY * T * T) / T;
    if (!crosses) return { t0, dur: T, from, to, vy, bounce };
    const u = -from[2] / (to[2] - from[2]);
    const tau = u * T;
    const y = from[1] + vy * tau - 0.5 * GRAVITY * tau * tau;
    if (y >= clear) return { t0, dur: T, from, to, vy, bounce };
    T += 0.05;
  }
  const vy = (to[1] - from[1] + 0.5 * GRAVITY * T * T) / T;
  return { t0, dur: T, from, to, vy, bounce };
}

/**
 * One point: serve, deep return, third-shot drop into the kitchen, two dinks, a speed-up and a lob.
 * Every ground contact lands in a legal zone: the serve beyond the kitchen line in the diagonal box,
 * kitchen bounces only on ground strokes after a bounce, never on a volley (there are no volleys here).
 * Each "shot" is: hit point -> bounce -> next hit point (the ball keeps travelling after the bounce).
 */
function buildRally(): { legs: Leg[]; total: number; end: P } {
  // [hit point, bounce point, next hit point, flight seconds to bounce]
  const shots: [P, P, P, number][] = [
    [[4.5, 3, -22.5], [-5, R, 13], [-5.5, 2.6, 17.5], 0.95], // serve, diagonal box
    [[-5.5, 2.6, 17.5], [3.5, R, -14], [4, 2.5, -18], 1.0], // deep return
    [[4, 2.5, -18], [-3, R, 3.5], [-3.4, 2.1, 6.4], 1.15], // third-shot drop, bounces in kitchen
    [[-3.4, 2.1, 6.4], [2.5, R, -3.8], [2.7, 2.1, -6.4], 0.85], // dink
    [[2.7, 2.1, -6.4], [-1.5, R, 4.2], [-1.7, 2.3, 6.5], 0.85], // dink
    [[-1.7, 2.8, 6.5], [1.5, R, -12], [2, 2.6, -15], 0.8], // speed-up
    [[2, 2.6, -15], [-4, R, 18], [-4.4, R, 21], 1.9], // lob; final hop
  ];
  const legs: Leg[] = [];
  let t = 0;
  shots.forEach(([hit, bounce, next], i) => {
    const l1 = leg(t, hit, bounce, shots[i][3], true);
    legs.push(l1);
    t += l1.dur;
    const last = i === shots.length - 1;
    const l2 = leg(t, bounce, next, last ? 0.55 : 0.4, last);
    legs.push(l2);
    t += l2.dur;
  });
  return { legs, total: t, end: shots[shots.length - 1][2] };
}

const RALLY = buildRally();
export const RALLY_LEGS = RALLY.legs;
/** seconds the ball is live; the loop then rests this long hidden before the next serve */
export const RALLY_LIVE = RALLY.total;
export const RALLY_REST = 1.1;
export const RALLY_CYCLE = RALLY_LIVE + RALLY_REST;

/** Ball position at cycle time `t`, or null when resting between points. */
export function rallyAt(t: number, out: [number, number, number]): boolean {
  const c = t % RALLY_CYCLE;
  if (c >= RALLY_LIVE) return false;
  let l = RALLY_LEGS[0];
  for (const cand of RALLY_LEGS) {
    if (c >= cand.t0) l = cand;
    else break;
  }
  const tau = Math.min(c - l.t0, l.dur);
  const u = tau / l.dur;
  out[0] = l.from[0] + (l.to[0] - l.from[0]) * u;
  out[2] = l.from[2] + (l.to[2] - l.from[2]) * u;
  out[1] = Math.max(R, l.from[1] + l.vy * tau - 0.5 * GRAVITY * tau * tau);
  return true;
}
