// Big flowers drawn as flowers, not painted on leaf cards: a hibiscus's trumpet, a hydrangea's
// head, a rose. Each is a small cupped (or domed) disc carrying a painted flower, so it keeps
// its shape from the side, and a bush shows a few large blooms among its leaves.
import * as THREE from "three";
import { mat, random } from "../modern";
import type { Builder } from "../modern";
import { cardMaterial, vary } from "./leafcards";

/** The kinds of big flower a bush (or a flower bed) carries. */
export type Head =
  | "hibiscus"
  | "hydrangea"
  | "rose"
  | "camellia"
  | "truss"
  | "tulip"
  | "daffodil"
  | "crocus"
  | "iris"
  | "allium"
  | "peony"
  | "poppy"
  | "bell"
  | "coneflower"
  | "sunflower"
  | "dahlia";

/** A species' flowers: their kind, how wide one is (metres) and their colours. */
export interface Heads {
  kind: Head;
  size: number;
  colors: string[];
  /** Fewer triangles in each (a bed of a hundred tulips). */
  small?: boolean;
}

/** Kinds whose every flower is one colour (a bed of tulips in several): a material per colour. */
const SPLIT: Head[] = ["tulip", "crocus", "iris", "peony", "poppy", "coneflower", "dahlia", "bell", "daffodil"];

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
  } else if (kind === "tulip" || kind === "crocus") {
    // six long petals from the cup's floor (the middle) to its rim, deeper at their base, fine veins;
    // a crocus's with an orange stigma in its heart
    const base = colors[0];
    for (let k = 0; k < 6; k++) {
      c.save();
      c.rotate((k / 6) * Math.PI * 2 + (k % 2) * 0.12 + rand() * 0.1);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, kind === "tulip" ? vary(base, 0.45) : "#f4f0e0");
      g.addColorStop(0.3, vary(base, 0.85));
      g.addColorStop(1, vary(base, 1.08));
      c.fillStyle = g;
      petal(c, r, r * 0.48, rand);
      c.strokeStyle = "rgba(0, 0, 0, 0.1)";
      c.lineWidth = 1.5;
      for (let q = -2; q <= 2; q++) {
        c.beginPath();
        c.moveTo(r * 0.2, 0);
        c.lineTo(r * 0.92, q * r * 0.07);
        c.stroke();
      }
      c.restore();
    }
    if (kind === "crocus") {
      c.fillStyle = "#f08a1c";
      for (let k = 0; k < 3; k++) {
        c.save();
        c.rotate((k / 3) * Math.PI * 2);
        c.fillRect(0, -r * 0.02, r * 0.3, r * 0.04);
        c.restore();
      }
    }
  } else if (kind === "daffodil") {
    // six pointed petals round the trumpet (drawn in 3D)
    const base = colors[0];
    for (let k = 0; k < 6; k++) {
      c.save();
      c.rotate((k / 6) * Math.PI * 2);
      c.fillStyle = vary(base, 0.95 + rand() * 0.1);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(r * 0.5, -r * 0.3, r, 0);
      c.quadraticCurveTo(r * 0.5, r * 0.3, 0, 0);
      c.fill();
      c.restore();
    }
  } else if (kind === "poppy") {
    // four broad, crumpled petals, a black blotch at their base, a ring of dark stamens
    const base = colors[0];
    for (let k = 0; k < 4; k++) {
      c.save();
      c.rotate((k / 4) * Math.PI * 2 + rand() * 0.2);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, "#1a1214");
      g.addColorStop(0.2, "#1a1214");
      g.addColorStop(0.24, vary(base, 0.9));
      g.addColorStop(1, vary(base, 1.05));
      c.fillStyle = g;
      petal(c, r, r * 0.75, rand);
      c.restore();
    }
    c.fillStyle = "#2a2230";
    for (let k = 0; k < 50; k++) {
      const a = rand() * Math.PI * 2;
      const d = r * (0.1 + rand() * 0.1);
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.018, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "#6a7a4a";
    c.beginPath();
    c.arc(0, 0, r * 0.08, 0, Math.PI * 2);
    c.fill();
  } else if (kind === "coneflower" || kind === "sunflower") {
    // a daisy: many narrow petals round a disc (a sunflower's wide and brown, two rows of gold petals)
    const sun = kind === "sunflower";
    const eye = sun ? 0.42 : 0.26;
    const n = sun ? 34 : 15;
    for (let row = 0; row < (sun ? 2 : 1); row++)
      for (let k = 0; k < n; k++) {
        c.save();
        c.rotate(((k + row * 0.5) / n) * Math.PI * 2 + rand() * 0.05);
        c.fillStyle = vary(colors[0], (row ? 0.9 : 1) * (0.92 + rand() * 0.14));
        c.beginPath();
        c.ellipse(r * (eye + (1 - eye) * 0.5), 0, r * (1 - eye) * 0.52, r * (sun ? 0.07 : 0.1), 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * eye);
    g.addColorStop(0, sun ? "#3a2412" : "#a8501c");
    g.addColorStop(0.7, sun ? "#5a3816" : "#c86a22");
    g.addColorStop(1, sun ? "#2a1a0c" : "#8a3e14");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r * eye, 0, Math.PI * 2);
    c.fill();
    // the seeds in their spirals
    c.fillStyle = sun ? "rgba(255, 200, 80, 0.25)" : "rgba(255, 160, 40, 0.4)";
    for (let k = 0; k < (sun ? 300 : 90); k++) {
      const d = Math.sqrt(k / (sun ? 300 : 90)) * r * eye * 0.95;
      const a = k * 2.39996;
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.012, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === "allium") {
    // a ball of small six-pointed star florets
    for (let k = 0; k < 220; k++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r * 0.92;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const f = r * 0.07;
      c.fillStyle = vary(colors[Math.floor(rand() * colors.length)], 0.85 + rand() * 0.3);
      for (let q = 0; q < 6; q++) {
        const b2 = rand() + (q / 6) * Math.PI * 2;
        c.beginPath();
        c.ellipse(x + Math.cos(b2) * f * 0.5, y + Math.sin(b2) * f * 0.5, f * 0.5, f * 0.16, b2, 0, Math.PI * 2);
        c.fill();
      }
    }
  } else if (kind === "peony" || kind === "dahlia") {
    // a peony: ruffled petals crowded in rings; a dahlia: neat rings of many small cupped petals
    const base = colors[0];
    const rings = kind === "peony" ? 7 : 9;
    for (let ring = 0; ring < rings; ring++) {
      const rr = r * (1 - ring / (rings + 1));
      const n = kind === "peony" ? 7 + ring : 14 + ring;
      for (let k = 0; k < n; k++) {
        c.save();
        c.rotate((k / n) * Math.PI * 2 + ring * 0.37 + rand() * (kind === "peony" ? 0.4 : 0.05));
        const g = c.createRadialGradient(0, 0, 0, 0, 0, rr);
        g.addColorStop(0, vary(base, 0.65));
        g.addColorStop(0.75, vary(base, 0.95 - ring * 0.02));
        g.addColorStop(1, vary(base, 1.12 - ring * 0.02));
        c.fillStyle = g;
        if (kind === "peony") petal(c, rr, rr * 0.55, rand);
        else {
          c.beginPath();
          c.ellipse(rr * 0.72, 0, rr * 0.28, rr * 0.11, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }
  } else if (kind === "iris") {
    // three broad falls with a yellow beard and white veins, three narrower standards between
    const base = colors[0];
    for (let k = 0; k < 6; k++) {
      const fall = k % 2 === 0;
      c.save();
      c.rotate((k / 6) * Math.PI * 2);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, vary(base, 0.6));
      g.addColorStop(1, vary(base, fall ? 0.95 : 1.15));
      c.fillStyle = g;
      petal(c, r * (fall ? 1 : 0.8), r * (fall ? 0.55 : 0.38), rand);
      if (fall) {
        c.strokeStyle = "rgba(255, 255, 255, 0.35)";
        c.lineWidth = 2;
        for (let q = -2; q <= 2; q++) {
          c.beginPath();
          c.moveTo(r * 0.15, 0);
          c.lineTo(r * 0.55, q * r * 0.08);
          c.stroke();
        }
        c.fillStyle = "#f2c230";
        c.fillRect(r * 0.1, -r * 0.035, r * 0.35, r * 0.07);
      }
      c.restore();
    }
  } else if (kind === "bell") {
    // a foxglove's bell from inside: five short lobes at the rim, its throat paler and spotted
    const base = colors[0];
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, "#f4eaf0");
    g.addColorStop(0.55, vary(base, 1.15));
    g.addColorStop(1, base);
    c.fillStyle = g;
    c.beginPath();
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * Math.PI * 2;
      const rr = r * (0.88 + 0.1 * Math.cos(a * 5));
      if (k === 0) c.moveTo(rr, 0);
      else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.fill();
    c.fillStyle = vary(base, 0.45);
    for (let k = 0; k < 40; k++) {
      const a = Math.PI * 0.5 + (rand() - 0.5) * 1.6;
      const d = r * (0.2 + rand() * 0.4);
      c.beginPath();
      c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.03, 0, Math.PI * 2);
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
function headMat(h: { kind: Head; colors: string[] }): THREE.MeshStandardMaterial | null {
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
 * A flower's surface, a unit wide and facing +y, the painted flower mapped on from its middle
 * out: a cup opening upwards (a hibiscus, a rose, a poppy), its petals rippled; a bowl closing in
 * again at its rim (a tulip, a foxglove's bell); a dome or a ball (a hydrangea's head, an allium);
 * or a disc whose petals droop (a coneflower).
 */
function headGeometry(kind: Head, small = false): THREE.BufferGeometry {
  const rings = small ? 3 : 5;
  const seg = small ? 12 : 20;
  // a ball's cap: how far round it goes (a quarter is a hemisphere) and how tall it is
  const ball: Partial<Record<Head, [number, number]>> = { hydrangea: [0.58, 1], truss: [0.58, 0.7], allium: [0.95, 1], peony: [0.62, 0.85], dahlia: [0.55, 0.8], iris: [0.45, 0.8] };
  // a bowl: from its floor round to its rim (past halfway it closes in), how tall
  const bowl: Partial<Record<Head, [number, number]>> = { tulip: [0.62, 1.5], crocus: [0.55, 1.4], bell: [0.5, 1.9] };
  const deep = kind === "hibiscus" ? 0.32 : kind === "rose" ? 0.42 : kind === "poppy" ? 0.3 : kind === "coneflower" ? -0.32 : kind === "sunflower" ? -0.06 : kind === "daffodil" ? 0.08 : 0.22;
  const cap = ball[kind];
  const cup = bowl[kind];
  const pos: number[] = [0, cap ? 0.5 * cap[1] : cup ? -0.5 * cup[1] : 0, 0];
  const uv: number[] = [0.5, 0.5];
  for (let j = 1; j <= rings; j++) {
    const p = j / rings;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      if (cap) {
        // lumpy: clusters of florets bulging out of the ball here and there
        const t = p * Math.PI * cap[0];
        const k = 0.5 * (1 + 0.07 * Math.sin(a * 5 + j) * Math.sin(t * 4 + 1));
        pos.push(Math.cos(a) * Math.sin(t) * k, Math.cos(t) * k * cap[1], Math.sin(a) * Math.sin(t) * k);
      } else if (cup) {
        const t = p * Math.PI * cup[0];
        // the petals' tips flaring a little at the rim
        const k = 0.5 * (1 + (kind === "bell" ? 0.25 : 0.08) * Math.pow(p, 4));
        pos.push(Math.cos(a) * Math.sin(t) * k, -Math.cos(t) * 0.5 * cup[1], Math.sin(a) * Math.sin(t) * k);
      } else {
        const ripple = kind === "hibiscus" || kind === "poppy" ? 0.05 * Math.sin(a * (kind === "poppy" ? 4 : 5)) * p : 0;
        pos.push(Math.cos(a) * p * 0.5, deep * Math.pow(p, 1.5) + ripple, Math.sin(a) * p * 0.5);
      }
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
  if (!at.length) return;
  const rand = random(seed);
  const unit = headGeometry(h.kind, h.small);
  // one colour to a flower (tulips of several): a material, and a mesh, per colour
  const split = SPLIT.includes(h.kind);
  const looks = split ? h.colors.map((c) => [c]) : [h.colors];
  const parts: THREE.BufferGeometry[][] = looks.map(() => []);
  const stamens: THREE.BufferGeometry[] = [];
  const tips: THREE.BufferGeometry[] = [];
  const extras: THREE.BufferGeometry[] = [];
  for (const { p, out } of at) {
    const s = h.size * (0.8 + rand() * 0.4);
    const facing = out.clone().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, facing).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * Math.PI * 2));
    const mtx = new THREE.Matrix4().compose(p, q, new THREE.Vector3(s, s, s));
    parts[split ? Math.floor(rand() * looks.length) : 0].push(unit.clone().applyMatrix4(mtx));
    const unscaled = () => mtx.clone().scale(new THREE.Vector3(1 / s, 1 / s, 1 / s));
    // a daffodil's trumpet, a coneflower's orange cone
    if (h.kind === "daffodil") extras.push(new THREE.CylinderGeometry(s * 0.17, s * 0.11, s * 0.32, small(h) ? 6 : 10, 1, true).translate(0, s * 0.16, 0).applyMatrix4(unscaled()));
    if (h.kind === "coneflower") extras.push(new THREE.ConeGeometry(s * 0.14, s * 0.16, small(h) ? 6 : 10).translate(0, s * 0.02, 0).applyMatrix4(unscaled()));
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
  for (const [i, list] of parts.entries()) {
    const m = list.length && headMat({ kind: h.kind, colors: looks[i] });
    if (m) b.add(merge(list), m);
  }
  if (extras.length) b.add(merge(extras), mat(h.kind === "daffodil" ? "#f0a41c" : "#b0561c", { roughness: 0.8, side: THREE.DoubleSide }));
  if (stamens.length) {
    b.add(merge(stamens), mat(vary(h.colors[0], 0.9), { roughness: 0.7 }));
    b.add(merge(tips), mat("#f2c84a", { roughness: 0.6 }));
  }
}

const small = (h: Heads) => !!h.small;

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
