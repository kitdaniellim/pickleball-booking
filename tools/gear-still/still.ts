/** Renders transparent stills of the 3D ball and paddle for the share picture and the ticket. See docs/reference.md. */
import { createGear } from "../../components/ball/gear-3d";
import { BALL_IN, TILE_CENTRE_IN, TILE_IN, ballOnFace, frame, type PaddlePose } from "../../components/ball/pose";

const PAD = 1.04;

async function ball(px: number, spin: number, bounce: [number, number, number]) {
  const g = await createGear(px * 2);
  const t = g.ball(px * 2, spin, bounce);
  const cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const c = cv.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  c.drawImage(t.canvas, t.sx, t.sy, t.size, t.size, 0, 0, px, px);
  return cv.toDataURL("image/png");
}

/** Ball resting on the paddle, `inch` px per inch. */
async function hand(inch: number, pose: PaddlePose, spin: number) {
  const css = TILE_IN * inch;
  const g = await createGear(css * 2);
  const at = ballOnFace(pose);
  const cv = document.createElement("canvas");
  cv.width = cv.height = css;
  const c = cv.getContext("2d")!;
  c.imageSmoothingQuality = "high";
  const p = g.paddle(css * 2, pose, at);
  c.drawImage(p.canvas, p.sx, p.sy, p.size, p.size, 0, 0, css, css);
  const { u } = frame(pose);
  const r = BALL_IN * inch * PAD;
  const x = css / 2 + (at[0] - u[0] * TILE_CENTRE_IN) * inch;
  const y = css / 2 + (at[1] - u[1] * TILE_CENTRE_IN) * inch;
  const b = g.ball(r * 4, spin, [0.03, 0.09, 0.22]);
  c.drawImage(b.canvas, b.sx, b.sy, b.size, b.size, x - r, y - r, r * 2, r * 2);
  return cv.toDataURL("image/png");
}

Object.assign(window, { ball, hand });
