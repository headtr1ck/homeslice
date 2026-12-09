// Big flowers drawn as flowers, not painted on leaf cards: a hibiscus's trumpet, a hydrangea's
// head, a rose. Each is a small cupped (or domed) disc carrying a painted flower, so it keeps
// its shape from the side, and a bush shows a few large blooms among its leaves.
import * as THREE from "three";
import { mat, random } from "../modern";
import type { Builder } from "../modern";
import { cardMaterial, vary } from "./leafcards";

/** The kinds of big flower a bush can carry. */
export type Head = "hibiscus" | "hydrangea" | "rose" | "camellia" | "truss";

/** A species' flowers: their kind, how wide one is (metres) and their colours. */
export interface Heads {
  kind: Head;
  size: number;
  colors: string[];
}

const SIZE = 512;
const cache = new Map<string, THREE.MeshStandardMaterial | null>();

/** A rounded petal out along +x from (0, 0), `r` long and `w` wide, a little ruffled at its end. */
function petal(c: CanvasRenderingContext2D, r: number, w: number, rand: () => number) {
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(r * 0.35, -w * 0.5, r * 0.75, -w, r * 0.95, -w * 0.55);
  // the ruffled end: a few soft waves
  const waves = 3;
  for (let k = 0; k < waves; k++) {
    const y0 = -w * 0.55 + ((k + 1) / waves) * w * 1.1;
    c.quadraticCurveTo(r * (1.02 + rand() * 0.04), y0 - w * 0.18, r * (0.95 + rand() * 0.03), y0);
  }
  c.bezierCurveTo(r * 0.75, w, r * 0.35, w * 0.5, 0, 0);
  c.fill();
}

/** Paints one flower of the kind, centred, `r` its radius. */
function paint(c: CanvasRenderingContext2D, kind: Head, colors: string[], rand: () => number) {
  const r = SIZE * 0.47;
  const col = () => vary(colors[Math.floor(rand() * colors.length)], 0.92 + rand() * 0.14);
  c.translate(SIZE / 2, SIZE / 2);
  if (kind === "hibiscus") {
    // five broad, overlapping petals, a deep eye and fine veins running out from it
    const base = colors[0];
    const turn = rand() * Math.PI;
    for (let k = 0; k < 5; k++) {
      c.save();
      c.rotate(turn + (k / 5) * Math.PI * 2 + (rand() - 0.5) * 0.15);
      const g = c.createRadialGradient(0, 0, r * 0.04, 0, 0, r);
      g.addColorStop(0, vary(base, 0.35));
      g.addColorStop(0.22, vary(base, 0.55));
      g.addColorStop(0.32, vary(base, 0.95));
      g.addColorStop(1, vary(base, 1.08));
      c.fillStyle = g;
      petal(c, r, r * 0.62, rand);
      c.strokeStyle = `rgba(0, 0, 0, 0.12)`;
      c.lineWidth = 1.5;
      for (let q = -3; q <= 3; q++) {
        c.beginPath();
        c.moveTo(r * 0.1, 0);
        c.quadraticCurveTo(r * 0.5, q * r * 0.06, r * 0.9, q * r * 0.11);
        c.stroke();
      }
      c.restore();
    }
  } else if (kind === "rose" || kind === "camellia") {
    // rings of rounded petals, smaller and deeper towards the heart (a camellia's open, with yellow stamens)
    const base = col();
    const rings = kind === "rose" ? 5 : 3;
    for (let ring = 0; ring < rings; ring++) {
      const n = (kind === "rose" ? 5 : 7) + ring;
      const rr = r * (1 - ring * (kind === "rose" ? 0.18 : 0.24));
      for (let k = 0; k < n; k++) {
        c.save();
        c.rotate((k / n) * Math.PI * 2 + ring * 0.7 + rand() * 0.25);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rr);
        g.addColorStop(0, vary(base, 0.7 - ring * 0.05));
        g.addColorStop(0.8, vary(base, 1 - ring * 0.08));
        g.addColorStop(1, vary(base, 1.1 - ring * 0.08));
        c.fillStyle = g;
        petal(c, rr, rr * 0.5, rand);
        c.restore();
      }
    }
    if (kind === "camellia") {
      c.fillStyle = "#f0c840";
      for (let k = 0; k < 40; k++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * r * 0.17;
        c.beginPath();
        c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.025, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = vary(base, 0.55);
      c.beginPath();
      c.arc(0, 0, r * 0.08, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === "hydrangea") {
    // a head of many four-petalled florets, overlapping, a ragged edge
    for (let k = 0; k < 260; k++) {
      const a = rand() * Math.PI * 2;
      const d = Math.pow(rand(), 0.6) * r * 0.86;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const f = r * (0.1 + rand() * 0.035);
      const base = vary(colors[Math.floor(rand() * colors.length)], 0.85 + rand() * 0.25);
      const t = rand() * Math.PI;
      for (let q = 0; q < 4; q++) {
        const b = t + (q / 4) * Math.PI * 2;
        c.fillStyle = vary(base, 0.92 + rand() * 0.12);
        c.beginPath();
        c.ellipse(x + Math.cos(b) * f * 0.5, y + Math.sin(b) * f * 0.5, f * 0.52, f * 0.4, b, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = vary(base, 0.6);
      c.beginPath();
      c.arc(x, y, f * 0.1, 0, Math.PI * 2);
      c.fill();
    }
  } else {
    // a rhododendron's truss: funnel flowers in a ring round a few in the middle, spotted throats
    const at: [number, number][] = [[0, 0]];
    for (let k = 0; k < 5; k++) at.push([((k + rand() * 0.3) / 5) * Math.PI * 2, r * 0.33]);
    for (let k = 0; k < 9; k++) at.push([((k + rand() * 0.4) / 9) * Math.PI * 2, r * 0.66]);
    for (const [a, d] of at.reverse()) {
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const f = r * 0.34;
      const base = col();
      c.save();
      c.translate(x, y);
      for (let q = 0; q < 5; q++) {
        c.save();
        c.rotate(rand() * 0.3 + (q / 5) * Math.PI * 2);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, f);
        g.addColorStop(0, vary(base, 0.6));
        g.addColorStop(0.4, base);
        g.addColorStop(1, vary(base, 1.12));
        c.fillStyle = g;
        petal(c, f, f * 0.55, rand);
        c.restore();
      }
      c.fillStyle = vary(base, 0.45);
      for (let q = 0; q < 6; q++) {
        c.beginPath();
        c.arc((rand() - 0.5) * f * 0.3, -f * 0.15 - rand() * f * 0.25, f * 0.03, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  }
}

/** The painted flower's material (one per kind and colours). */
function headMat(h: Heads): THREE.MeshStandardMaterial | null {
  const key = `${h.kind}|${h.colors.join(",")}`;
  if (cache.has(key)) return cache.get(key)!;
  // without a canvas (tests, a worker) the flowers in their colour, unpainted
  if (typeof document === "undefined") {
    const plain = mat(h.colors[0], { side: THREE.DoubleSide, roughness: 0.8 });
    cache.set(key, plain);
    return plain;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d")!;
  paint(c, h.kind, h.colors, random(key.length * 977 + h.kind.charCodeAt(0)));
  const m = cardMaterial(c, SIZE, true);
  cache.set(key, m);
  return m;
}

/**
 * A flower's surface, a unit wide and facing +y: a cup opening upwards (a hibiscus, a rose),
 * its petals rippled, or a dome (a hydrangea's head, a truss), the painted flower mapped from above.
 */
function headGeometry(kind: Head): THREE.BufferGeometry {
  const rings = 5;
  const seg = 20;
  const dome = kind === "hydrangea" || kind === "truss";
  const deep = kind === "hibiscus" ? 0.32 : kind === "rose" ? 0.42 : 0.22;
  // a dome is a cap of a ball, curling a little under at its rim (a hydrangea's head is nearly round)
  const tall = kind === "hydrangea" ? 1 : 0.7;
  const pos: number[] = [0, dome ? 0.5 * tall : 0, 0];
  const uv: number[] = [0.5, 0.5];
  for (let j = 1; j <= rings; j++) {
    const p = j / rings;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ripple = kind === "hibiscus" ? 0.05 * Math.sin(a * 5) * p : 0;
      if (dome) {
        // lumpy: clusters of florets bulging out of the ball here and there
        const t = p * (Math.PI / 2) * 1.15;
        const k = 0.5 * (1 + 0.07 * Math.sin(a * 5 + j) * Math.sin(t * 4 + 1));
        pos.push(Math.cos(a) * Math.sin(t) * k, Math.cos(t) * k * tall, Math.sin(a) * Math.sin(t) * k);
      } else pos.push(Math.cos(a) * p * 0.5, deep * Math.pow(p, 1.5) + ripple, Math.sin(a) * p * 0.5);
      uv.push(0.5 + Math.cos(a) * p * 0.5, 0.5 + Math.sin(a) * p * 0.5);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < seg; i++) idx.push(0, 1 + ((i + 1) % seg), 1 + i);
  for (let j = 1; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const a = 1 + (j - 1) * seg + i;
      const b2 = 1 + (j - 1) * seg + ((i + 1) % seg);
      const c = a + seg;
      const d = b2 + seg;
      idx.push(a, b2, d, a, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Draws flowers of the species at each place, facing out along its direction (from the bush's
 * middle, and up), all as one mesh; a hibiscus's long column of stamens too.
 */
export function drawHeads(b: Builder, h: Heads, at: { p: THREE.Vector3; out: THREE.Vector3 }[], seed: number) {
  const m = headMat(h);
  if (!m || !at.length) return;
  const rand = random(seed);
  const unit = headGeometry(h.kind);
  const parts: THREE.BufferGeometry[] = [];
  const stamens: THREE.BufferGeometry[] = [];
  const tips: THREE.BufferGeometry[] = [];
  for (const { p, out } of at) {
    const s = h.size * (0.8 + rand() * 0.4);
    const facing = out.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, facing).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI * 2));
    const mtx = new THREE.Matrix4().compose(p, q, new THREE.Vector3(s, s, s));
    parts.push(unit.clone().applyMatrix4(mtx));
    if (h.kind === "hibiscus") {
      // the column of stamens standing out of the trumpet, a yellow brush at its end
      const len = s * 0.55;
      const col = new THREE.CylinderGeometry(s * 0.012, s * 0.018, len, 4, 1, true).translate(0, len / 2, 0);
      const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.25);
      stamens.push(col.applyQuaternion(lean).applyMatrix4(mtx.clone().scale(new THREE.Vector3(1 / s, 1 / s, 1 / s))));
      const tip = new THREE.IcosahedronGeometry(s * 0.04, 0).translate(0, len, 0).applyQuaternion(lean);
      tips.push(tip.applyMatrix4(mtx.clone().scale(new THREE.Vector3(1 / s, 1 / s, 1 / s))));
    }
  }
  b.add(merge(parts), m);
  if (stamens.length) {
    b.add(merge(stamens), mat(vary(h.colors[0], 0.9), { roughness: 0.7 }));
    b.add(merge(tips), mat("#f2c84a", { roughness: 0.6 }));
  }
}

/** Geometries of the same attributes as one (indexed or not, made non-indexed). */
function merge(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(flat[0].attributes)) {
    const size = flat[0].getAttribute(name).itemSize;
    const all = new Float32Array(flat.reduce((n, g) => n + g.getAttribute(name).array.length, 0));
    let o = 0;
    for (const g of flat) {
      all.set(g.getAttribute(name).array as Float32Array, o);
      o += g.getAttribute(name).array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  return out;
}
