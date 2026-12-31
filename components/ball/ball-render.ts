import type { BallState } from "./ball-path";
import type { Gear } from "./gear-3d";
import type { PaddlePose } from "./pose";

/**
 * Everything the overlay paints. The ball and paddle come in two versions: flat drawings that are ready at
 * first paint (and stay when WebGL is missing or the visitor saves data), and the 3D tiles from gear-3d.
 */

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** 40 hole centres spread over the unit sphere (Fibonacci lattice). */
const HOLES: Array<[number, number, number]> = (() => {
  const n = 40;
  const out: Array<[number, number, number]> = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(1 - y * y);
    const a = i * ga;
    out.push([Math.cos(a) * rad, y, Math.sin(a) * rad]);
  }
  return out;
})();

const AXIS_TILT = 0.62; // spin axis leans toward the viewer so holes travel in ellipses
const AX = 0;
const AY = Math.sin(AXIS_TILT);
const AZ = Math.cos(AXIS_TILT);

function drawHoles(ctx: CanvasRenderingContext2D, r: number, spin: number) {
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  const k = 1 - c;
  const holeR = 0.15;
  for (let i = 0; i < HOLES.length; i++) {
    const [vx, vy, vz] = HOLES[i];
    // Rodrigues rotation about (AX, AY, AZ)
    const dot = AX * vx + AY * vy + AZ * vz;
    const cx = AY * vz - AZ * vy;
    const cy = AZ * vx - AX * vz;
    const cz = AX * vy - AY * vx;
    const x = vx * c + cx * s + AX * dot * k;
    const y = vy * c + cy * s + AY * dot * k;
    const z = vz * c + cz * s + AZ * dot * k;
    if (z < 0.1) continue;
    const px = x * r;
    const py = y * r;
    const ang = Math.atan2(py, px);
    const major = holeR * r;
    const minor = Math.max(0.6, major * z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = `rgba(62,76,0,${0.35 + 0.3 * z})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, minor, major, 0, 0, TAU);
    ctx.fill();
    // lit lower rim
    ctx.strokeStyle = `rgba(255,255,190,${0.22 * z})`;
    ctx.lineWidth = Math.max(0.5, r * 0.04);
    ctx.beginPath();
    ctx.ellipse(-minor * 0.12, 0, minor * 0.9, major * 0.92, 0, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
  }
}

/** Squash along the contact normal while touching, a hint of stretch at speed, and an exact circle at rest. */
function deform(ctx: CanvasRenderingContext2D, st: BallState, moving = 1) {
  if (st.squash > 0.002) {
    const a = Math.atan2(st.ny, st.nx);
    const s = clamp(st.squash, 0, 1) * 0.3;
    ctx.rotate(a);
    ctx.scale(1 - s, 1 + s * 0.6);
    ctx.rotate(-a);
    return;
  }
  const stretch = clamp((Math.hypot(st.vx, st.vy) - 900) / 16000, 0, 0.06) * moving;
  if (stretch > 0.004) {
    const a = Math.atan2(st.vy, st.vx);
    ctx.rotate(a);
    ctx.scale(1 + stretch, 1 - stretch * 0.6);
    ctx.rotate(-a);
  }
}

export type Rgb = [number, number, number];

const TILE_PAD = 1.04; // matches BALL_SCALE in gear-3d

/** 3D ball. Shaded at twice its drawn size, then scaled down, which is what smooths the hole edges. */
export function drawBall3D(ctx: CanvasRenderingContext2D, gear: Gear, dpr: number, cx: number, cy: number, r: number, st: BallState, spin: number, bounce: Rgb, moving = 1) {
  const w = r * 2 * TILE_PAD;
  const t = gear.ball(w * dpr * 2, spin, bounce);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  // real motion blur: the same ball a few milliseconds ago, faint
  const sp = Math.hypot(st.vx, st.vy);
  if (st.squash < 0.002 && sp > 900 && moving > 0) {
    const f = clamp((sp - 900) / 1800, 0, 1) * moving;
    for (let k = 4; k >= 1; k--) {
      const dt = 0.0042 * k * (0.6 + f * 0.7);
      ctx.globalAlpha = 0.2 * f * (1 - k / 5.5);
      ctx.drawImage(t.canvas, t.sx, t.sy, t.size, t.size, cx - st.vx * dt - w / 2, cy - st.vy * dt - w / 2, w, w);
    }
    ctx.globalAlpha = 1;
  }
  ctx.translate(cx, cy);
  deform(ctx, st, moving);
  ctx.drawImage(t.canvas, t.sx, t.sy, t.size, t.size, -w / 2, -w / 2, w, w);
  ctx.restore();
}

export function drawBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, st: BallState) {
  ctx.save();
  ctx.translate(cx, cy);
  deform(ctx, st);

  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, -r * 0.1, -r * 0.1, r * 1.25);
  g.addColorStop(0, "#f7ffa6");
  g.addColorStop(0.32, "#dcf34a");
  g.addColorStop(0.78, "#b5cd1f");
  g.addColorStop(1, "#869a10");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  drawHoles(ctx, r, st.spin);
  // core shadow on the lower right, then a small specular
  const sh = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.4, 0, 0, r * 1.05);
  sh.addColorStop(0, "rgba(40,50,0,0)");
  sh.addColorStop(1, "rgba(40,50,0,0.38)");
  ctx.fillStyle = sh;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.45, r * 0.2, r * 0.12, -0.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, floorY: number, r: number, h: number, squash: number) {
  const far = clamp(h / 320, 0, 1);
  const a = 0.42 * Math.exp(-h / 240);
  if (a < 0.015) return;
  const rx = r * (0.92 + 0.6 * far + squash * 0.35);
  const ry = rx * 0.22;
  const soft = 0.35 + 0.5 * far;
  ctx.save();
  ctx.translate(x + h * 0.16, floorY + 1); // light comes from the upper left
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(8,16,28,${a})`);
  g.addColorStop(1 - soft, `rgba(8,16,28,${a * 0.7})`);
  g.addColorStop(1, "rgba(8,16,28,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Wide soft shadow the paddle drops on the floor below it. */
export function drawPaddleShadow(ctx: CanvasRenderingContext2D, x: number, floorY: number, halfW: number, h: number) {
  const a = 0.3 * Math.exp(-h / 150);
  if (a < 0.02) return;
  ctx.save();
  ctx.translate(x + h * 0.16, floorY);
  ctx.scale(1, 0.13);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, halfW);
  g.addColorStop(0, `rgba(2,8,18,${a})`);
  g.addColorStop(0.55, `rgba(2,8,18,${a * 0.55})`);
  g.addColorStop(1, "rgba(2,8,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-halfW, -halfW, halfW * 2, halfW * 2);
  ctx.restore();
}

/** Dust ring and specks on a floor impact. `ink` is an rgb triple that reads on the surface. */
export function drawImpact(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, since: number, pow: number, ink: string) {
  const life = 0.3;
  if (since > life) return;
  const u = since / life;
  const e = 1 - Math.pow(1 - u, 3);
  if (pow < 0) return; // off the paddle: the squash and the recoil say it
  const rx = r * (0.9 + 1.5 * e * (0.5 + pow * 0.5));
  const ry = rx * 0.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 1.8 * (1 - u) + 0.5;
  ctx.strokeStyle = `rgba(${ink},${0.6 * (1 - u) * (0.4 + pow)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = `rgba(${ink},${0.6 * (1 - u)})`;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4;
    const dx = Math.cos(a) * r * (0.8 + 2.4 * e);
    const dy = -Math.abs(Math.sin(a)) * r * 1.4 * 4 * u * (1 - u) * pow;
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(0.4, 1.8 * (1 - u)), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function facePath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(-0.72, -2.9);
  ctx.bezierCurveTo(-0.85, -4.1, -3.75, -4.7, -3.75, -7.5);
  ctx.lineTo(-3.75, -12.0);
  ctx.bezierCurveTo(-3.75, -13.75, -2.95, -14.5, -1.5, -14.5);
  ctx.lineTo(1.5, -14.5);
  ctx.bezierCurveTo(2.95, -14.5, 3.75, -13.75, 3.75, -12.0);
  ctx.lineTo(3.75, -7.5);
  ctx.bezierCurveTo(3.75, -4.7, 0.85, -4.1, 0.72, -2.9);
  ctx.closePath();
}

function handlePath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(-0.66, -3.4);
  ctx.lineTo(0.66, -3.4);
  ctx.lineTo(0.7, 1.45);
  ctx.lineTo(-0.7, 1.45);
  ctx.closePath();
}

function paddleBody(ctx: CanvasRenderingContext2D, phi: number) {
  const DPR = ctx.canvas.clientWidth ? ctx.canvas.width / ctx.canvas.clientWidth : 1;
  const cyw = Math.max(0.12, Math.sin(phi)); // the face narrows as it turns edge-on
  const side = -Math.cos(phi);
  const depth = 0.62; // paddle core thickness, inches
  ctx.save();
  // soft drop shadow (fixed light direction, device-space offsets)
  ctx.shadowColor = "rgba(2,8,18,0.5)";
  ctx.shadowBlur = 20 * DPR;
  ctx.shadowOffsetX = 6 * DPR;
  ctx.shadowOffsetY = 12 * DPR;
  // thickness: the face slab seen edge-on as it turns
  ctx.save();
  ctx.translate(side * depth, 0);
  ctx.scale(cyw, 1);
  ctx.fillStyle = "#0a1626";
  facePath(ctx);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  ctx.save();
  ctx.scale(cyw, 1);

  // handle: overgrip wrap + ink butt cap
  handlePath(ctx);
  const hg = ctx.createLinearGradient(-0.7, 0, 0.7, 0);
  hg.addColorStop(0, "#c9c5b6");
  hg.addColorStop(0.35, "#f6f4ec");
  hg.addColorStop(0.7, "#f1efe4");
  hg.addColorStop(1, "#bdb9aa");
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.save();
  handlePath(ctx);
  ctx.clip();
  ctx.strokeStyle = "rgba(12,26,43,0.3)";
  ctx.lineWidth = 0.06;
  ctx.beginPath();
  for (let y = -3.5; y < 1.6; y += 0.46) {
    ctx.moveTo(-0.72, y + 0.34);
    ctx.lineTo(0.72, y - 0.1);
  }
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#0c1a2b";
  ctx.beginPath();
  ctx.moveTo(-0.7, 1.25);
  ctx.lineTo(0.7, 1.25);
  ctx.lineTo(0.9, 1.95);
  ctx.quadraticCurveTo(0, 2.25, -0.9, 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#dcf34a";
  ctx.fillRect(-0.7, 1.2, 1.4, 0.1);

  // face
  facePath(ctx);
  const fg = ctx.createLinearGradient(-3.75, -14.5, 3.75, -3);
  fg.addColorStop(0, "#3a77c4");
  fg.addColorStop(0.5, "#1f4f8f");
  fg.addColorStop(1, "#143361");
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.save();
  facePath(ctx);
  ctx.clip();
  // carbon weave
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (let i = -20; i < 20; i++) {
    ctx.moveTo(-4 + i * 0.24, -15);
    ctx.lineTo(8 + i * 0.24, -3);
    ctx.moveTo(-4 + i * 0.24, -3);
    ctx.lineTo(8 + i * 0.24, -15);
  }
  ctx.stroke();
  // swoosh: bold optic band with a thin paper stripe beneath it
  ctx.fillStyle = "#dcf34a";
  ctx.beginPath();
  ctx.moveTo(-4, -5.2);
  ctx.bezierCurveTo(-1.2, -6.2, 1.2, -8.6, 4, -12.9);
  ctx.lineTo(4, -10.1);
  ctx.bezierCurveTo(1.4, -7.4, -1.2, -5.2, -4, -3.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4f2ea";
  ctx.beginPath();
  ctx.moveTo(-4, -3.0);
  ctx.bezierCurveTo(-1.3, -4.6, 1.6, -6.6, 4, -9.5);
  ctx.lineTo(4, -8.9);
  ctx.bezierCurveTo(1.7, -6.0, -1.2, -4.0, -4, -2.4);
  ctx.closePath();
  ctx.fill();
  // sheen
  const sg = ctx.createLinearGradient(-3.8, -14.5, 1.5, -6);
  sg.addColorStop(0, "rgba(255,255,255,0.3)");
  sg.addColorStop(0.45, "rgba(255,255,255,0.05)");
  sg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sg;
  ctx.fillRect(-4, -15, 8, 12);
  const sg2 = ctx.createLinearGradient(0, -14.5, 0, -3);
  sg2.addColorStop(0.55, "rgba(0,0,0,0)");
  sg2.addColorStop(1, "rgba(5,12,26,0.35)");
  ctx.fillStyle = sg2;
  ctx.fillRect(-4, -15, 8, 12);
  // edge guard
  facePath(ctx);
  ctx.strokeStyle = "#0c1a2b";
  ctx.lineWidth = 0.46;
  ctx.stroke();
  ctx.save();
  ctx.translate(0, -8.7);
  ctx.scale(0.95, 0.975);
  ctx.translate(0, 8.7);
  facePath(ctx);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/** Flat paddle, posed like the 3D one: grip pivot at (px, py), `inch` page px per real inch. */
export function drawPaddle(ctx: CanvasRenderingContext2D, px: number, py: number, pose: PaddlePose, inch: number) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(pose.theta + Math.PI / 2); // the art is drawn upright
  ctx.scale(inch, inch * Math.cos(pose.lean));
  ctx.translate(0, -2.25); // butt cap onto the pivot
  paddleBody(ctx, pose.phi);
  ctx.restore();
}
