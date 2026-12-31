import * as THREE from "three";
import { BALL_IN, HALF_CORE, TILE_CENTRE_IN, TILE_IN, ballHoles, frame, type PaddlePose } from "./pose";

/**
 * Real 3D ball and paddle for the scroll overlay.
 *
 * One small offscreen WebGL canvas renders a "tile" per object and BallStage composites it into its 2D
 * canvas, so shadows, dust and squash stay where they were and only a few hundred pixels are ever shaded.
 *
 * Units are inches (a pickleball is 2.9 in across, a paddle 16.5 in long). x right, y up, z toward the viewer.
 */

export interface Tile {
  canvas: HTMLCanvasElement;
  sx: number;
  sy: number;
  size: number;
}

export interface Gear {
  /** ball seen from the front; `spin` is the accumulated roll, `bounce` the colour of the surface under it */
  ball(px: number, spin: number, bounce: [number, number, number]): Tile;
  /** paddle, tile centred TILE_CENTRE_IN up its axis. `ball` (inches from the pivot, y down) shades the face. */
  paddle(px: number, pose: PaddlePose, ball: [number, number, number] | null): Tile;
  dispose(): void;
}

/* ------------------------------------------------------------------ ball ------------------------------------------------------------------ */

const BALL_SCALE = 1.04; // tile half-width in ball radii

const ballFrag = /* glsl */ `
precision highp float;
uniform mat3 uToLocal;
uniform vec3 uHoles[26];
uniform vec3 uBounce;
varying vec2 vQ;

const float RI = 0.915;   // inner wall
const float RH = 0.158;   // hole radius
const vec3 BASE = vec3(0.716, 0.896, 0.069); // #dcf34a, linear
const vec3 L = vec3(-0.44, 0.72, 0.537);

float nearest(vec3 d, out vec3 h) {
  float m = -1.0;
  for (int i = 0; i < 26; i++) {
    float c = dot(d, uHoles[i]);
    if (c > m) { m = c; h = uHoles[i]; }
  }
  return m;
}

vec3 plastic(vec3 n, float occ) {
  float ndl = dot(n, L);
  float key = smoothstep(-0.30, 1.0, ndl);
  key = key * key * 1.12;
  vec3 sky = mix(vec3(0.20, 0.23, 0.30), vec3(0.62, 0.66, 0.70), n.y * 0.5 + 0.5);
  // light leaks through thin plastic, so the shaded side stays yellow instead of going grey
  vec3 leak = vec3(0.30, 0.31, 0.03) * (1.0 - min(key, 1.0)) * 0.42;
  vec3 col = BASE * (key * 1.08 * vec3(1.0, 0.985, 0.94) + sky * 0.36 * occ) + leak * occ;
  col += uBounce * BASE * max(-n.y, 0.0) * 1.15 * occ;
  vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
  float s = max(dot(n, hv), 0.0);
  col += (pow(s, 110.0) * 0.62 + pow(s, 16.0) * 0.09) * occ;
  float fr = pow(1.0 - max(n.z, 0.0), 3.5);
  col += fr * vec3(0.42, 0.50, 0.62) * 0.24 * (0.35 + 0.65 * max(n.y + 0.35, 0.0));
  return col;
}

vec4 trace(vec2 q) {
  float rr = dot(q, q);
  if (rr >= 1.0) return vec4(0.0);
  vec3 P = vec3(q, sqrt(1.0 - rr));
  vec3 D = vec3(0.0, 0.0, -1.0);
  vec3 h;
  vec3 pl = uToLocal * P;
  float c = nearest(pl, h);
  float s = sqrt(max(1.0 - c * c, 0.0));
  vec3 H = h * uToLocal; // hole axis back in view space
  if (s > RH) {
    // rounded lip round each hole, then a faint moulding seam on the equator
    float lip = 1.0 - smoothstep(RH, RH + 0.05, s);
    vec3 n = normalize(P + (H - P * c) / max(s, 1e-3) * lip * 0.62);
    vec3 col = plastic(n, 1.0);
    float seam = 1.0 - smoothstep(0.006, 0.02, abs(dot(pl, vec3(0.31, 0.93, 0.19))));
    col *= 1.0 - 0.13 * seam * (1.0 - lip);
    return vec4(col, 1.0);
  }
  // down the hole: does the ray meet the cut wall before it reaches the inside?
  vec3 o = P - H * dot(P, H);
  vec3 d = D - H * dot(D, H);
  float a = max(dot(d, d), 1e-5);
  float b = dot(o, d);
  float t = (-b + sqrt(max(b * b - a * (dot(o, o) - RH * RH), 0.0))) / a;
  vec3 W = P + D * t;
  if (dot(W, W) > RI * RI) {
    vec3 n = normalize(H * dot(W, H) - W);
    float deep = clamp((1.0 - length(W)) / (1.0 - RI), 0.0, 1.0);
    return vec4(plastic(n, 0.62 - 0.30 * deep) * (0.86 - 0.30 * deep), 1.0);
  }
  // inside: the far wall, lit through the shell, or straight out through an opposite hole
  vec3 Q = vec3(q, -sqrt(max(RI * RI - rr, 0.0)));
  vec3 h2;
  float c2 = nearest(uToLocal * (Q / RI), h2);
  float s2 = sqrt(max(1.0 - c2 * c2, 0.0)) * RI;
  if (s2 < RH) {
    vec3 H2 = h2 * uToLocal;
    vec3 o2 = Q - H2 * dot(Q, H2);
    vec3 d2 = D - H2 * dot(D, H2);
    float a2 = max(dot(d2, d2), 1e-5);
    float b2 = dot(o2, d2);
    float t2 = (-b2 + sqrt(max(b2 * b2 - a2 * (dot(o2, o2) - RH * RH), 0.0))) / a2;
    vec3 W2 = Q + D * t2;
    if (dot(W2, W2) > 1.0) return vec4(0.0, 0.0, 0.0, 0.10); // clear through to the page
    return vec4(BASE * vec3(0.40, 0.42, 0.30), 1.0);
  }
  vec3 ni = -Q / RI;
  float lit = 0.16 + 0.34 * max(dot(ni, L), 0.0) + 0.10 * max(ni.y, 0.0);
  float rim2 = smoothstep(RH, RH + 0.10, s2);
  return vec4(BASE * vec3(0.86, 0.90, 0.55) * lit * (0.72 + 0.28 * rim2), 1.0);
}

vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  vec4 c = trace(vQ * ${BALL_SCALE.toFixed(3)});
  gl_FragColor = vec4(toSrgb(min(c.rgb, 1.0)) * c.a, c.a);
}
`;

const ballVert = /* glsl */ `
varying vec2 vQ;
void main() { vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/* ----------------------------------------------------------------- paddle ----------------------------------------------------------------- */

/** Face outline, upright, throat at the bottom. Same shield as the flat drawing; y up from the grip pivot. */
function faceOutline(): THREE.Shape {
  const s = new THREE.Shape();
  const Y = 2.25; // the flat art had its butt cap 2.25 in below its origin
  s.moveTo(-0.66, 2.9 + Y);
  s.bezierCurveTo(-0.85, 4.15 + Y, -3.75, 4.7 + Y, -3.75, 7.5 + Y);
  s.lineTo(-3.75, 12.0 + Y);
  s.bezierCurveTo(-3.75, 13.75 + Y, -2.95, 14.5 + Y, -1.5, 14.5 + Y);
  s.lineTo(1.5, 14.5 + Y);
  s.bezierCurveTo(2.95, 14.5 + Y, 3.75, 13.75 + Y, 3.75, 12.0 + Y);
  s.lineTo(3.75, 7.5 + Y);
  s.bezierCurveTo(3.75, 4.7 + Y, 0.85, 4.15 + Y, 0.66, 2.9 + Y);
  s.closePath();
  return s;
}

/** Face graphic: court blue, optic band, paper stripe. No lettering. */
function faceArt(): THREE.CanvasTexture {
  const W = 512;
  const H = 832;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  // art space: x -4..4, y -15..-2 (upright, y down), as in the flat drawing
  c.setTransform(W / 8, 0, 0, H / 13, W / 2, (15 * H) / 13);
  const g = c.createLinearGradient(-3.75, -14.5, 3.75, -3);
  g.addColorStop(0, "#2f6cb8");
  g.addColorStop(0.5, "#1f4f8f");
  g.addColorStop(1, "#163a6d");
  c.fillStyle = g;
  c.fillRect(-4, -15, 8, 13);
  c.fillStyle = "#dcf34a";
  c.beginPath();
  c.moveTo(-4, -5.2);
  c.bezierCurveTo(-1.2, -6.2, 1.2, -8.6, 4, -12.9);
  c.lineTo(4, -10.1);
  c.bezierCurveTo(1.4, -7.4, -1.2, -5.2, -4, -3.4);
  c.closePath();
  c.fill();
  c.fillStyle = "#f4f2ea";
  c.beginPath();
  c.moveTo(-4, -3.0);
  c.bezierCurveTo(-1.3, -4.6, 1.6, -6.6, 4, -9.5);
  c.lineTo(4, -8.9);
  c.bezierCurveTo(1.7, -6.0, -1.2, -4.0, -4, -2.4);
  c.closePath();
  c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Woven texture used as a bump on the face. */
function weave(): THREE.CanvasTexture {
  const n = 32;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#808080";
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const over = (i + j) % 2 === 0;
      const x = (i * n) / 2;
      const y = (j * n) / 2;
      const g = over ? c.createLinearGradient(x, 0, x + n / 2, 0) : c.createLinearGradient(0, y, 0, y + n / 2);
      g.addColorStop(0, "#555");
      g.addColorStop(0.5, "#c8c8c8");
      g.addColorStop(1, "#555");
      c.fillStyle = g;
      c.fillRect(x, y, n / 2, n / 2);
    }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(34, 52);
  t.anisotropy = 8;
  return t;
}

/** Grip: rounded-rectangle bar with an overlapping spiral of tape modelled into the surface. */
function gripGeometry(y0: number, y1: number): THREE.BufferGeometry {
  const A = 72;
  const B = 150;
  const pos: number[] = [];
  const idx: number[] = [];
  const turns = 9.5;
  for (let j = 0; j <= B; j++) {
    const v = j / B;
    const y = y0 + (y1 - y0) * v;
    const flare = 1 + 0.1 * Math.pow(1 - v, 6);
    for (let i = 0; i <= A; i++) {
      const u = i / A;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const p = 2.6; // superellipse: between an oval and a rounded box
      const k = Math.pow(Math.pow(Math.abs(ca), p) + Math.pow(Math.abs(sa), p), -1 / p);
      const w = (v * turns - u + 20) % 1; // position across one wrap of tape
      const step = 0.05 * (1 - w) + 0.05 * Math.exp(-w * 26) - 0.03 * Math.exp(-(1 - w) * 26);
      const rx = (0.63 + step) * flare;
      const rz = (0.53 + step) * flare;
      pos.push(ca * k * rx, y, sa * k * rz);
    }
  }
  const row = A + 1;
  for (let j = 0; j < B; j++)
    for (let i = 0; i < A; i++) {
      const q = j * row + i;
      idx.push(q, q + row, q + 1, q + 1, q + row, q + row + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Offset an outline outward by d (sampled points, outward normals). */
function grow(pts: THREE.Vector2[], d: number): THREE.Vector2[] {
  const n = pts.length;
  const ccw = THREE.ShapeUtils.area(pts) > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
    return new THREE.Vector2(p.x + t.y * d * ccw, p.y - t.x * d * ccw);
  });
}

function buildPaddle(env: THREE.Texture) {
  const group = new THREE.Group();
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => (trash.push(o), o);

  const outline = faceOutline();
  const art = keep(faceArt());
  const bump = keep(weave());

  // face: core with the graphic on both sides
  const core = keep(new THREE.ExtrudeGeometry(outline, { depth: HALF_CORE * 2, bevelEnabled: false, curveSegments: 28 }));
  core.translate(0, 0, -HALF_CORE);
  const uv = core.attributes.uv as THREE.BufferAttribute;
  const cp = core.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cp.getX(i) + 4) / 8, (cp.getY(i) - 2.25 - 2) / 13);
  const face = keep(
    new THREE.MeshPhysicalMaterial({ map: art, bumpMap: bump, bumpScale: 0.35, roughness: 0.6, metalness: 0, specularIntensity: 0.45, clearcoat: 0.08, clearcoatRoughness: 0.4, envMap: env, envMapIntensity: 0.5 }),
  );
  const rubber = keep(new THREE.MeshStandardMaterial({ color: "#101d2e", roughness: 0.5, metalness: 0.1, envMap: env, envMapIntensity: 1.25 }));
  const faceMesh = new THREE.Mesh(core, [face, rubber]);
  faceMesh.receiveShadow = true;
  group.add(faceMesh);

  // edge guard: a rounded rim that wraps the core and laps over both faces
  const pts = outline.getPoints(28);
  if (pts[0].distanceTo(pts[pts.length - 1]) < 1e-4) pts.pop();
  const rim = new THREE.Shape(grow(pts, 0.1));
  rim.holes.push(new THREE.Path(grow(pts, -0.2).reverse()));
  const guard = keep(new THREE.ExtrudeGeometry(rim, { depth: 0.52, bevelEnabled: true, bevelThickness: 0.075, bevelSize: 0.06, bevelSegments: 3, curveSegments: 1 }));
  guard.translate(0, 0, -0.26);
  const guardMesh = new THREE.Mesh(guard, rubber);
  guardMesh.castShadow = true;
  group.add(guardMesh);

  // handle: core stub into the throat, taped grip, rubber collar, flared butt cap with an optic ring
  const tape = keep(new THREE.MeshStandardMaterial({ color: "#f1efe6", roughness: 0.86, envMap: env, envMapIntensity: 0.55, side: THREE.DoubleSide }));
  const grip = keep(gripGeometry(0.72, 5.35));
  const gripMesh = new THREE.Mesh(grip, tape);
  gripMesh.castShadow = gripMesh.receiveShadow = true;
  group.add(gripMesh);

  const ring = (r0: number, r1: number, h: number, y: number, m: THREE.Material) => {
    const g = keep(new THREE.CylinderGeometry(r1, r0, h, 40, 1));
    const mesh = new THREE.Mesh(g, m);
    mesh.scale.z = 0.86;
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
  };
  const optic = keep(new THREE.MeshStandardMaterial({ color: "#dcf34a", roughness: 0.5, envMap: env, envMapIntensity: 0.5 }));
  ring(0.72, 0.7, 0.34, 5.42, rubber); // collar
  ring(0.79, 0.76, 0.1, 0.7, optic);
  ring(0.86, 0.8, 0.52, 0.4, rubber);
  ring(0.7, 0.86, 0.14, 0.08, rubber);

  return { group, dispose: () => trash.forEach((t) => t.dispose()) };
}

/** A few soft boxes: enough for a clean highlight along the edge guard and a sheen across the face. */
function studio(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const s = new THREE.Scene();
  const box = (w: number, h: number, x: number, y: number, z: number, color: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.background = new THREE.Color("#1b2a3e");
  box(9, 5, -4, 7, 5, "#ffffff", 7);
  box(3, 9, 8, 2, 2, "#cfe0ff", 5);
  box(8, 2.5, 2, -1, -8, "#dff0ff", 5);
  box(10, 10, 0, -8, 0, "#2a4d7c", 0.9);
  const gen = new THREE.PMREMGenerator(renderer);
  const rt = gen.fromScene(s, 0.035);
  gen.dispose();
  s.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return rt;
}

/* ---------------------------------------------------------------- renderer ---------------------------------------------------------------- */

/** @param size largest tile, in device pixels. Rejects when WebGL is unavailable. */
export async function createGear(size: number): Promise<Gear> {
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // ball pass
  const ballScene = new THREE.Scene();
  const ballCam = new THREE.Camera();
  const ballUniforms = { uToLocal: { value: new THREE.Matrix3() }, uHoles: { value: ballHoles().map((h) => new THREE.Vector3(...h)) }, uBounce: { value: new THREE.Vector3() } };
  const ballMat = new THREE.ShaderMaterial({
    vertexShader: ballVert,
    fragmentShader: ballFrag,
    uniforms: ballUniforms,
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const ballQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ballMat);
  ballQuad.frustumCulled = false;
  ballScene.add(ballQuad);
  const axis = new THREE.Vector3(0.18, 0.4, 0.9).normalize(); // mostly a roll in the page, leaning so holes travel in ellipses
  const base = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.35, 0.2));
  const q = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();

  // paddle pass
  const scene = new THREE.Scene();
  const envRt = studio(renderer);
  const paddle = buildPaddle(envRt.texture);
  scene.add(paddle.group);
  const key = new THREE.DirectionalLight("#fffaf0", 2.3);
  key.position.set(-13, 21, 16);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  key.shadow.radius = 4;
  key.shadow.intensity = 0.9;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const back = new THREE.DirectionalLight("#bcd6ff", 1.7);
  back.position.set(14, 6, -12);
  const front = new THREE.DirectionalLight("#eaf2ff", 1.15); // keeps the face readable when it turns away from the key
  front.position.set(6, -4, 30);
  scene.add(back, front, new THREE.HemisphereLight("#e6eeff", "#2a4d7c", 0.85));
  // stands in for the ball: casts its shadow on the face, draws nothing itself
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(BALL_IN, 24, 16), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  proxy.castShadow = true;
  scene.add(proxy);

  const DIST = 62; // inches: a long lens, just enough perspective to feel solid
  const cam = new THREE.PerspectiveCamera((2 * Math.atan(TILE_IN / 2 / DIST) * 180) / Math.PI, 1, 10, 140);
  cam.position.set(0, 0, DIST);

  const U = new THREE.Vector3();
  const N = new THREE.Vector3();
  const W = new THREE.Vector3();

  // compile off the main path so the first 3D frame doesn't stall the scroll
  await Promise.all([renderer.compileAsync(scene, cam), renderer.compileAsync(ballScene, ballCam)]);

  const begin = (px: number) => {
    const s = Math.min(size, Math.max(8, Math.round(px)));
    renderer.setViewport(0, 0, s, s);
    renderer.setScissor(0, 0, s, s);
    renderer.setScissorTest(true);
    renderer.clear();
    return s;
  };

  return {
    ball(px, spin, bounce) {
      const s = begin(px);
      // page spin is clockwise-positive with y down; the view has y up
      q.setFromAxisAngle(axis, -spin).multiply(base);
      ballUniforms.uToLocal.value.setFromMatrix4(m4.makeRotationFromQuaternion(q)).transpose();
      ballUniforms.uBounce.value.set(...bounce);
      renderer.render(ballScene, ballCam);
      return { canvas, sx: 0, sy: size - s, size: s };
    },
    paddle(px, pose, ball) {
      const s = begin(px);
      const { u, n } = frame(pose);
      U.set(u[0], -u[1], u[2]); // page y is down, the scene's is up
      N.set(n[0], -n[1], n[2]);
      W.crossVectors(U, N);
      const g = paddle.group;
      g.matrixAutoUpdate = false;
      g.matrix.makeBasis(W, U, N).setPosition(-U.x * TILE_CENTRE_IN, -U.y * TILE_CENTRE_IN, 0);
      g.matrixWorldNeedsUpdate = true;
      proxy.visible = !!ball;
      if (ball) proxy.position.set(ball[0] - U.x * TILE_CENTRE_IN, -ball[1] - U.y * TILE_CENTRE_IN, ball[2]);
      renderer.render(scene, cam);
      return { canvas, sx: 0, sy: size - s, size: s };
    },
    dispose() {
      paddle.dispose();
      envRt.dispose();
      ballMat.dispose();
      ballQuad.geometry.dispose();
      proxy.geometry.dispose();
      proxy.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
