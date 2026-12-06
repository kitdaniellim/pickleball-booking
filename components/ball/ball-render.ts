import type { BallState, PaddleGeom } from "./ball-path";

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

export function drawBall(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, st: BallState, wobble = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  // deformation: squash along the contact normal, otherwise stretch along velocity
  if (st.squash > 0.002) {
    const a = Math.atan2(st.ny, st.nx);
    const s = clamp(st.squash, 0, 1) * 0.3;
    ctx.rotate(a);
    ctx.scale(1 - s, 1 + s * 0.6);
    ctx.rotate(-a);
  } else {
    const sp = Math.hypot(st.vx, st.vy);
    const stretch = clamp(sp / 2800, 0, 0.14);
    if (stretch > 0.004) {
      const a = Math.atan2(st.vy, st.vx);
      ctx.rotate(a);
      ctx.scale(1 + stretch, 1 - stretch * 0.6);
      ctx.rotate(-a);
    } else if (wobble) {
      ctx.scale(1 + wobble, 1 - wobble);
    }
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
  const rx = r * (1.05 + 0.4 * far + squash * 0.35);
  const ry = rx * 0.22;
  const soft = 0.35 + 0.5 * far;
  ctx.save();
  ctx.translate(x, floorY + 1);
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

/** Dust ring and specks on a floor impact, or a spark burst on the paddle hit. */
export function drawImpact(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, since: number, pow: number) {
  const life = 0.42;
  if (since > life) return;
  const u = since / life;
  const e = 1 - Math.pow(1 - u, 3);
  if (pow < 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - u)})`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + (i / 6) * 2.4 - 0.2;
      const r0 = r * (1.2 + e * 1.2);
      const r1 = r0 + r * (0.8 - u * 0.6);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const rx = r * (0.9 + 2.9 * e * (0.5 + pow * 0.5));
  const ry = rx * 0.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.2 * (1 - u) + 0.6;
  ctx.strokeStyle = `rgba(220,243,74,${0.85 * (1 - u) * (0.4 + pow)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = `rgba(244,242,234,${0.7 * (1 - u)})`;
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

export function drawTrail(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, vx: number, vy: number) {
  const sp = Math.hypot(vx, vy);
  if (sp < 700) return;
  const f = clamp((sp - 700) / 1500, 0, 1);
  ctx.save();
  ctx.lineCap = "round";
  for (let k = 3; k >= 1; k--) {
    const dt = 0.011 * k * (0.6 + f * 0.6);
    ctx.strokeStyle = `rgba(220,243,74,${0.2 * f * (1 - (k - 1) / 3.2)})`;
    ctx.lineWidth = r * (1.85 - k * 0.25);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - vx * dt, cy - vy * dt);
    ctx.stroke();
  }
  ctx.restore();
}

/** Side-profile paddle: grip + court-blue head. Local +x runs away from the pivot, +y is the striking face. */
export function drawPaddle(ctx: CanvasRenderingContext2D, px: number, py: number, angle: number, geom: PaddleGeom) {
  const { scale: sc, handle, head, thick } = geom;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);

  const gw = 12 * sc;
  // grip
  ctx.fillStyle = "#1c2c40";
  roundRect(ctx, -10 * sc, -gw / 2, handle + 8 * sc, gw, 5 * sc);
  ctx.fill();
  ctx.strokeStyle = "#dcf34a";
  ctx.lineWidth = 2.2 * sc;
  for (let i = 0; i < 5; i++) {
    const gx = -4 * sc + i * 8 * sc;
    ctx.beginPath();
    ctx.moveTo(gx, -gw / 2 + 1);
    ctx.lineTo(gx + 5 * sc, gw / 2 - 1);
    ctx.stroke();
  }
  // head
  const hx = handle - 2 * sc;
  const hg = ctx.createLinearGradient(0, -thick / 2, 0, thick / 2);
  hg.addColorStop(0, "#173c6e");
  hg.addColorStop(0.55, "#1f4f8f");
  hg.addColorStop(1, "#3b78c4");
  ctx.fillStyle = hg;
  roundRect(ctx, hx, -thick / 2, head, thick, thick * 0.5);
  ctx.fill();
  ctx.strokeStyle = "rgba(244,242,234,0.9)";
  ctx.lineWidth = 2 * sc;
  roundRect(ctx, hx + 1, -thick / 2 + 1, head - 2, thick - 2, thick * 0.5);
  ctx.stroke();
  // face dots on the striking side
  ctx.fillStyle = "rgba(244,242,234,0.55)";
  const n = 7;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.arc(hx + head * (0.14 + (0.72 * i) / (n - 1)), thick * 0.22, 1.6 * sc, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) {
  const rr = Math.min(rad, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
