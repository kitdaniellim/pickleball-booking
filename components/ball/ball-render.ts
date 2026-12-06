import { SQUASH_K, type BallState } from "./ball-path";

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

let DPR = 1;
export function setRenderDpr(d: number) {
  DPR = d;
}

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

const AXIS_TILT = 0.62;
const AY = Math.sin(AXIS_TILT);
const AZ = Math.cos(AXIS_TILT);

function drawHoles(ctx: CanvasRenderingContext2D, r: number, spin: number) {
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  const k = 1 - c;
  const holeR = 0.15;
  for (let i = 0; i < HOLES.length; i++) {
    const [vx, vy, vz] = HOLES[i];
    const dot = AY * vy + AZ * vz;
    const cx = AY * vz - AZ * vy;
    const cy = AZ * vx;
    const cz = -AY * vx;
    const x = vx * c + cx * s;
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
    ctx.strokeStyle = `rgba(255,255,190,${0.22 * z})`;
    ctx.lineWidth = Math.max(0.5, r * 0.04);
    ctx.beginPath();
    ctx.ellipse(-minor * 0.12, 0, minor * 0.9, major * 0.92, 0, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, st: BallState, wobble = 0, spinAdd = 0) {
  const r = r0 * st.scale;
  ctx.save();
  ctx.translate(cx, cy);
  if (st.squash > 0.002) {
    const a = Math.atan2(st.ny, st.nx);
    const s = clamp(st.squash, 0, 1);
    ctx.rotate(a);
    ctx.scale(1 - SQUASH_K * s, 1 + 0.24 * s);
    ctx.rotate(-a);
  } else if (st.stretch > 0.004) {
    ctx.rotate(st.sAng);
    ctx.scale(1 + st.stretch, 1 - st.stretch * 0.55);
    ctx.rotate(-st.sAng);
  } else if (wobble) {
    ctx.scale(1 + wobble, 1 - wobble);
  }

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
  drawHoles(ctx, r, st.spin + spinAdd);
  const sh = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.4, 0, 0, r * 1.05);
  sh.addColorStop(0, "rgba(40,50,0,0)");
  sh.addColorStop(1, "rgba(40,50,0,0.4)");
  ctx.fillStyle = sh;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.45, r * 0.2, r * 0.12, -0.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Soft contact shadow on the surface: grows and softens with height, sharpens on touchdown. */
export function drawShadow(ctx: CanvasRenderingContext2D, x: number, surfY: number, r: number, h: number, squash: number, vis: number) {
  const k = h / r;
  const a = (0.5 * Math.exp(-k / 7)) * vis;
  if (a < 0.015) return;
  const far = clamp(k / 12, 0, 1);
  const rx = r * (1.1 + 0.55 * far + squash * 0.35);
  const ry = Math.max(2, rx * 0.2);
  ctx.save();
  ctx.translate(x, surfY);
  ctx.scale(1, ry / rx);
  const soft = 0.3 + 0.5 * far;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(4,10,20,${a})`);
  g.addColorStop(1 - soft, `rgba(4,10,20,${a * 0.65})`);
  g.addColorStop(1, "rgba(4,10,20,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  if (k < 3) {
    const t = 1 - k / 3;
    ctx.scale(1, 1);
    ctx.fillStyle = `rgba(2,6,14,${0.55 * t * vis})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.55, rx * 0.12, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Dust ring and a fading scuff on the surface after a landing (distances are scroll px). */
export function drawImpact(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, since: number, pow: number, vh: number, dark: boolean) {
  const ringLife = 0.1 * vh;
  const scuffLife = 0.42 * vh;
  if (since < scuffLife) {
    const t = since / scuffLife;
    const a = 0.34 * pow * (1 - t) * (1 - t);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = dark ? `rgba(244,242,234,${a})` : `rgba(12,26,43,${a})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (0.8 + 1.3 * pow), 1.6, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.5, 1.5, r * (0.35 + 0.5 * pow), 1.1, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (since > ringLife) return;
  const u = since / ringLife;
  const e = 1 - Math.pow(1 - u, 3);
  const rx = r * (0.9 + 3.2 * e * (0.4 + pow * 0.6));
  const ry = rx * 0.18;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.6 * (1 - u) + 0.6;
  ctx.strokeStyle = `rgba(220,243,74,${0.9 * (1 - u) * (0.35 + pow * 0.65)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = `rgba(244,242,234,${0.75 * (1 - u) * pow})`;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.4;
    const dx = Math.cos(a) * r * (0.8 + 2.6 * e);
    const dy = -Math.abs(Math.sin(a)) * r * 1.6 * 4 * u * (1 - u) * pow;
    ctx.beginPath();
    ctx.arc(dx, dy, Math.max(0.4, 2 * (1 - u)), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Paddle strike: sharp flash ring plus a few speed lines fanning back from the launch direction. */
export function drawFlash(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, since: number, ang: number, vh: number) {
  const life = 0.09 * vh;
  if (since > life) return;
  const u = since / life;
  const e = 1 - Math.pow(1 - u, 3);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.strokeStyle = `rgba(255,255,255,${0.95 * (1 - u)})`;
  ctx.lineWidth = 3.2 * (1 - u) + 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * (1.15 + 1.9 * e), 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = `rgba(220,243,74,${0.9 * (1 - u)})`;
  ctx.lineWidth = 2 * (1 - u) + 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * (0.9 + 1.2 * e), 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = `rgba(244,242,234,${0.85 * (1 - u)})`;
  ctx.lineWidth = 2.4 * (1 - u) + 0.6;
  for (let i = 0; i < 6; i++) {
    const a = ang + Math.PI + (i - 2.5) * 0.28;
    const r0 = r * (1.3 + e * 1.1);
    const r1 = r0 + r * (1.5 - u * 1.0) * (i % 2 ? 0.75 : 1);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTrail(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, st: BallState) {
  if (st.speed < 2.2 || st.squash > 0.002) return;
  const f = clamp((st.speed - 2.2) / 2.2, 0, 1);
  const dx = Math.cos(st.sAng);
  const dy = Math.sin(st.sAng);
  ctx.save();
  ctx.lineCap = "round";
  for (let k = 3; k >= 1; k--) {
    const len = r * (0.9 + 0.8 * f) * k;
    ctx.strokeStyle = `rgba(220,243,74,${0.2 * f * (1 - (k - 1) / 3.2)})`;
    ctx.lineWidth = r * (1.85 - k * 0.3);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - dx * len, cy - dy * len);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Paddle. Drawn face-on in INCHES (the caller scales by px/inch). Origin = grip, -y = toward the
// face. Total length 16.5 in: handle 5, face 11.5 tall x 7.5 wide.
// ---------------------------------------------------------------------------------------------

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

function drawMark(ctx: CanvasRenderingContext2D) {
  // abstract "DY": a D and a Y built from strokes
  ctx.save();
  ctx.translate(-1.55, -12.1);
  ctx.strokeStyle = "#f4f2ea";
  ctx.lineWidth = 0.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(0, -0.55);
  ctx.lineTo(0, 0.55);
  ctx.moveTo(0, -0.55);
  ctx.bezierCurveTo(0.95, -0.55, 0.95, 0.55, 0, 0.55);
  ctx.moveTo(1.5, -0.55);
  ctx.lineTo(2.0, 0.05);
  ctx.lineTo(2.5, -0.55);
  ctx.moveTo(2.0, 0.05);
  ctx.lineTo(2.0, 0.55);
  ctx.stroke();
  ctx.restore();
}

function paddleBody(ctx: CanvasRenderingContext2D, yaw: number) {
  const cyw = Math.max(0.12, Math.cos(yaw));
  const side = Math.sin(yaw);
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
  drawMark(ctx);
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

function paddleGhost(ctx: CanvasRenderingContext2D, yaw: number, a: number) {
  ctx.save();
  ctx.scale(Math.max(0.12, Math.cos(yaw)), 1);
  facePath(ctx);
  ctx.fillStyle = `rgba(58,119,196,${a})`;
  ctx.fill();
  ctx.fillStyle = `rgba(220,243,74,${a * 0.5})`;
  ctx.fillRect(-0.7, -3.4, 1.4, 4.8);
  ctx.restore();
}

export function drawPaddle(ctx: CanvasRenderingContext2D, px: number, py: number, inch: number, st: BallState, ghosts = true) {
  if (ghosts) {
    for (let g = 2; g >= 0; g--) {
      if (st.ghostA[g] < 0.01) continue;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(st.ghost[g]);
      ctx.scale(inch, inch);
      paddleGhost(ctx, st.yaw, st.ghostA[g]);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(st.th);
  ctx.scale(inch, inch);
  paddleBody(ctx, st.yaw);
  ctx.restore();
}
