/** Shared paddle geometry: the path engine, the flat fallback and the 3D renderer all read the pose from here. */

export interface PaddlePose {
  /** angle of the long axis, grip to head, in page space (y down, 0 = pointing right) */
  theta: number;
  /** how far the hitting face is turned toward the viewer: 0 = edge-on, PI/2 = face-on */
  phi: number;
  /** head leaning toward (+) or away from (-) the viewer */
  lean: number;
}

/** Real sizes in inches. */
export const BALL_IN = 1.45;
/** grip pivot to the middle of the face */
export const STRIKE_IN = 10.95;
export const HALF_CORE = 0.27;
/** ball centre to the middle of the paddle's core when it touches the face */
export const CONTACT_IN = BALL_IN + HALF_CORE;
/** whole paddle, grip pivot to the tip */
export const LENGTH_IN = 16.8;

/** The 3D paddle's picture is centred this far up its axis from the grip pivot, and spans this many inches. */
export const TILE_CENTRE_IN = 8.2;
export const TILE_IN = 22;

export type Vec3 = [number, number, number];

/** Long axis and face normal as unit vectors. Page space: x right, y DOWN, z toward the viewer. */
export function frame({ theta, phi, lean }: PaddlePose): { u: Vec3; n: Vec3 } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const cl = Math.cos(lean);
  const u: Vec3 = [c * cl, s * cl, Math.sin(lean)];
  const cp = Math.cos(phi);
  const n0: Vec3 = [-s * cp, c * cp, Math.sin(phi)];
  const d = n0[0] * u[0] + n0[1] * u[1] + n0[2] * u[2];
  const n: Vec3 = [n0[0] - u[0] * d, n0[1] - u[1] * d, n0[2] - u[2] * d];
  const l = Math.hypot(...n) || 1;
  return { u, n: [n[0] / l, n[1] / l, n[2] / l] };
}

/** Where the ball's centre sits when it touches the middle of the face, in inches from the grip pivot. */
export function ballOnFace(pose: PaddlePose): Vec3 {
  const { u, n } = frame(pose);
  return [u[0] * STRIKE_IN + n[0] * CONTACT_IN, u[1] * STRIKE_IN + n[1] * CONTACT_IN, u[2] * STRIKE_IN + n[2] * CONTACT_IN];
}

/** Directions of the 26 holes: 13 opposite pairs spread by repulsion, so you can look straight through the ball. */
export function ballHoles(): Vec3[] {
  const n = 13;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pts: Vec3[] = Array.from({ length: n }, (_, i) => {
    const y = 1 - (i + 0.5) / n;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(i * golden) * r, y, Math.sin(i * golden) * r];
  });
  for (let it = 0; it < 260; it++) {
    const step = (0.06 * (1 - it / 260) + 0.004) * 0.2;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const f: Vec3 = [0, 0, 0];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        for (const s of [1, -1]) {
          const d = [p[0] - pts[j][0] * s, p[1] - pts[j][1] * s, p[2] - pts[j][2] * s];
          const k = 1 / Math.pow(d[0] * d[0] + d[1] * d[1] + d[2] * d[2], 1.5);
          for (let a = 0; a < 3; a++) f[a] += d[a] * k;
        }
      }
      const q = [p[0] + f[0] * step, p[1] + f[1] * step, p[2] + f[2] * step];
      const l = Math.hypot(q[0], q[1], q[2]);
      pts[i] = [q[0] / l, q[1] / l, q[2] / l];
    }
  }
  return pts.flatMap((p): Vec3[] => [p, [-p[0], -p[1], -p[2]]]);
}
