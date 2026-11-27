import * as THREE from 'three';
import type { SportId } from '../data/sports';

/*
 * Every ball is painted procedurally: each texel of an equirectangular canvas is mapped
 * back to a point on the unit sphere (matching THREE.SphereGeometry's UVs) and coloured
 * by a small function of that point. No image assets needed.
 */

const W = 1024;
const H = 512;

type Painter = (x: number, y: number, z: number, n: number, out: Float32Array) => void;
export type BallTexture = { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Writes rgb (0–255) and bump (0–1) into out. */
function set(out: Float32Array, r: number, g: number, b: number, bump: number) {
  out[0] = r;
  out[1] = g;
  out[2] = b;
  out[3] = bump;
}

/** Blends the colour in out towards rgb by t. */
function blend(out: Float32Array, r: number, g: number, b: number, t: number) {
  out[0] += (r - out[0]) * t;
  out[1] += (g - out[1]) * t;
  out[2] += (b - out[2]) * t;
}

const basketball: Painter = (x, y, z, n, out) => {
  const shade = 0.86 + n * 0.18;
  set(out, 205 * shade, 86 * shade, 28 * shade, 0.45 + n * 0.35);
  // Two perpendicular great circles plus two curved side seams around the x axis
  const ring = Math.abs(Math.abs(x) - (0.66 - 0.34 * y * y)) / Math.max(0.35, Math.sqrt(1 - x * x));
  const d = Math.min(Math.abs(y), Math.abs(x), ring);
  const seam = 1 - smoothstep(0.012, 0.02, d);
  blend(out, 24, 15, 10, seam);
  out[3] *= 1 - seam * 0.92;
};

const tennis: Painter = (x, y, z, n, out) => {
  const shade = 0.8 + n * 0.32;
  set(out, 208 * shade, 230 * shade, 58 * shade, 0.5 + (n - 0.5) * 0.7);
  // The seam is the zero set of f = y + k(x² − z²): a closed curve that splits the ball into two equal halves
  const k = 1.75;
  const f = y + k * (x * x - z * z);
  const gx = 2 * k * x;
  const gy = 1;
  const gz = -2 * k * z;
  const gp = gx * x + gy * y + gz * z;
  const tx = gx - gp * x;
  const ty = gy - gp * y;
  const tz = gz - gp * z;
  const d = Math.abs(f) / Math.max(0.2, Math.sqrt(tx * tx + ty * ty + tz * tz));
  const seam = 1 - smoothstep(0.022, 0.03, d);
  blend(out, 246, 246, 236, seam);
  const groove = Math.exp(-(((d - 0.03) / 0.006) ** 2));
  out[3] = out[3] * (1 - seam) + 0.4 * seam - groove * 0.35;
};

// Truncated-icosahedron layout: 12 pentagon centres (icosahedron vertices) + 20 hexagon centres (face centroids)
const SOCCER_CENTERS = (() => {
  const p = (1 + Math.sqrt(5)) / 2;
  const verts: number[][] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) verts.push([0, a, b * p], [a, b * p, 0], [b * p, 0, a]);
  const norm = (v: number[]) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const centers = verts.map(norm);
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        const [a, b, c] = [verts[i], verts[j], verts[k]];
        if (Math.abs(dist(a, b) - 2) < 1e-6 && Math.abs(dist(b, c) - 2) < 1e-6 && Math.abs(dist(a, c) - 2) < 1e-6) {
          centers.push(norm([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]));
        }
      }
  return Float32Array.from(centers.flat());
})();

const soccer: Painter = (x, y, z, n, out) => {
  let best1 = -2;
  let best2 = -2;
  let i1 = 0;
  for (let i = 0; i < 32; i++) {
    const c = i * 3;
    const dot = x * SOCCER_CENTERS[c] + y * SOCCER_CENTERS[c + 1] + z * SOCCER_CENTERS[c + 2] - (i < 12 ? 0.012 : 0);
    if (dot > best1) {
      best2 = best1;
      best1 = dot;
      i1 = i;
    } else if (dot > best2) {
      best2 = dot;
    }
  }
  const d = (Math.acos(Math.min(1, best2)) - Math.acos(Math.min(1, best1))) * 0.5;
  const shade = 0.96 + n * 0.06;
  if (i1 < 12) set(out, 20 * shade, 20 * shade, 24 * shade, 0.5);
  else set(out, 240 * shade, 240 * shade, 234 * shade, 0.5);
  out[3] = 0.35 + Math.min(d, 0.1) * 5;
  const seam = 1 - smoothstep(0.006, 0.011, d);
  blend(out, 70, 70, 76, seam);
  out[3] *= 1 - seam * 0.85;
};

const VOLLEY_COLORS = [
  [245, 196, 40],
  [30, 78, 200],
  [244, 242, 234],
];

const volleyball: Painter = (x, y, z, n, out) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  let face: number;
  let m: number;
  let second: number;
  let u: number;
  if (ax >= ay && ax >= az) {
    face = 0; m = ax; second = Math.max(ay, az); u = y / ax;
  } else if (ay >= az) {
    face = 1; m = ay; second = Math.max(ax, az); u = z / ay;
  } else {
    face = 2; m = az; second = Math.max(ax, ay); u = x / az;
  }
  // Each cube face is three strips; adjacent faces run perpendicular, like a real panel ball
  const band = u < -1 / 3 ? 0 : u > 1 / 3 ? 2 : 1;
  const c = VOLLEY_COLORS[(face + (band === 1 ? 0 : 1)) % 3];
  const shade = 0.95 + n * 0.07;
  const dBand = Math.abs(Math.abs(u) - 1 / 3) * m * 0.9;
  const dFace = (m - second) * 0.75;
  const d = Math.min(dBand, dFace);
  set(out, c[0] * shade, c[1] * shade, c[2] * shade, 0.35 + Math.min(d, 0.08) * 6);
  const seam = 1 - smoothstep(0.005, 0.01, d);
  blend(out, 40, 40, 48, seam);
  out[3] *= 1 - seam * 0.85;
};

const PAINTERS: Record<SportId, Painter> = { basketball, tennis, soccer, volleyball };

function paint(painter: Painter) {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = W;
  colorCanvas.height = bumpCanvas.height = H;
  const colorCtx = colorCanvas.getContext('2d')!;
  const bumpCtx = bumpCanvas.getContext('2d')!;
  const color = colorCtx.createImageData(W, H);
  const bump = bumpCtx.createImageData(W, H);
  const out = new Float32Array(4);

  const cosPhi = new Float32Array(W);
  const sinPhi = new Float32Array(W);
  for (let px = 0; px < W; px++) {
    const phi = ((px + 0.5) / W) * Math.PI * 2;
    cosPhi[px] = Math.cos(phi);
    sinPhi[px] = Math.sin(phi);
  }

  for (let py = 0; py < H; py++) {
    const theta = ((py + 0.5) / H) * Math.PI;
    const st = Math.sin(theta);
    const y = Math.cos(theta);
    for (let px = 0; px < W; px++) {
      const x = -cosPhi[px] * st;
      const z = sinPhi[px] * st;
      const n = hash(px, py) * 0.45 + hash(px >> 1, py >> 1) * 0.35 + hash(px >> 2, py >> 2) * 0.2;
      painter(x, y, z, n, out);
      const i = (py * W + px) * 4;
      color.data[i] = out[0];
      color.data[i + 1] = out[1];
      color.data[i + 2] = out[2];
      color.data[i + 3] = 255;
      const b = clamp01(out[3]) * 255;
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = b;
      bump.data[i + 3] = 255;
    }
  }
  colorCtx.putImageData(color, 0, 0);
  bumpCtx.putImageData(bump, 0, 0);
  return { colorCanvas, bumpCanvas };
}

export async function buildTextures(anisotropy: number, onProgress?: (p: number) => void) {
  const ids = Object.keys(PAINTERS) as SportId[];
  const result = {} as Record<SportId, BallTexture>;
  for (let i = 0; i < ids.length; i++) {
    const { colorCanvas, bumpCanvas } = paint(PAINTERS[ids[i]]);
    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const bump = new THREE.CanvasTexture(bumpCanvas);
    for (const t of [map, bump]) {
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = anisotropy;
    }
    result[ids[i]] = { map, bump };
    onProgress?.((i + 1) / ids.length);
    // Yield so the preloader counter keeps animating between balls
    await new Promise((r) => setTimeout(r, 0));
  }
  return result;
}

export function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.2)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
