// Built-in pieces for the garden, the balcony, the street and the building itself, and lamps,
// many of them a family with a choice. LOOKS adds choices to pieces drawn elsewhere, whose
// first choice stays as it is. Same frame as ../modern.ts.
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { back, C, foliage, leafMat, mat, matrix, part, random, screenMat, v } from "../modern";
import type { Build, Builder } from "../modern";
import { ball, box, clear, cyl, dark, drawn, flatRing, lit, looks, pale, pipe, plate, ring, rod, rubber, soft, steel, turned, wheelRing, xcyl, zcyl } from "./shapes";

type M = THREE.Material;
const paint = (f: THREE.MeshStandardMaterial) => mat(`#${f.color.getHexString()}`, { roughness: 0.32, metalness: 0.3 });
const flame = () => part(mat("#ff9a3c", { emissive: "#ff7a1c", emissiveIntensity: 0.9 }), "fire");
const cells = () => mat("#16233c", { roughness: 0.18, metalness: 0.45 });

/** A solar module lying in the plane through (x, y, z), its upper edge leaning back by `lean` from upright. */
function solarModule(b: Builder, w: number, l: number, x: number, y: number, z: number, lean: number) {
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  box(b, w, l, 0.03, x, y + (l / 2) * c - l / 2, z - (l / 2) * s, dark(), -lean);
  const at = (u: number, bw: number, bl: number, m: M, off: number, xx = 0) => box(b, bw, bl, 0.002, x + xx, y + u * c - bl / 2 + off * s, z - u * s + off * c, m, -lean);
  at(l / 2, w - 0.03, l - 0.03, cells(), 0.016);
  const n = Math.max(3, Math.round(l / 0.18));
  for (let i = 1; i < n; i++) at((i * l) / n, w - 0.03, 0.004, steel(), 0.0175);
  for (let i = 1; i < 4; i++) at(l / 2, 0.004, l - 0.03, steel(), 0.0175, -w / 2 + (i * w) / 4);
}

// ----- garden and balcony -----

const smoker: Build = looks("style", {
  // a barrel with its firebox at the side
  offset: drawn([1.3, 0.7, 1.35], (s, f) => {
    xcyl(s, 0.24, 0.85, 0.12, 0.83, 0, f, 28);
    for (const x of [-0.31, 0.55]) xcyl(s, 0.245, 0.015, x, 0.83, 0, dark(), 28);
    xcyl(s, 0.18, 0.4, -0.5, 0.68, 0, f, 24);
    cyl(s, 0.045, 0.045, 0.42, 0.45, 0.93, -0.1, f, 16);
    cyl(s, 0.07, 0.07, 0.015, 0.45, 1.33, -0.1, dark(), 16);
    for (const x of [-0.25, 0.5]) for (const sz of [-1, 1]) rod(s, [x, 0, sz * 0.24], [x, 0.7, sz * 0.14], 0.018, dark());
    for (const sz of [-1, 1]) wheelRing(s, 0.13, 0.02, -0.27, 0.15, sz * 0.29, rubber());
    box(s, 0.8, 0.03, 0.42, 0.13, 0.28, 0, steel());
    box(s, 0.8, 0.03, 0.22, 0.12, 0.76, 0.32, mat("#8f6940", { roughness: 0.8 }));
    pipe(s, [[-0.08, 0.98, 0.2], [-0.06, 0.99, 0.29], [0.3, 0.99, 0.29], [0.32, 0.98, 0.2]], 0.012, steel(), 20);
    zcyl(s, 0.045, 0.012, 0.12, 1.0, 0.18, pale());
  }),
  // it feeds itself with wood pellets, its display on the hopper
  pellet: drawn([1.3, 0.7, 1.25], (s, f) => {
    xcyl(s, 0.25, 0.75, 0.12, 0.85, 0, f, 30);
    for (const x of [-0.26, 0.5]) xcyl(s, 0.255, 0.012, x, 0.85, 0, steel(), 30);
    soft(s, 0.32, 0.42, 0.52, -0.46, 0.66, 0, f, 0.02);
    soft(s, 0.34, 0.03, 0.54, -0.46, 1.08, 0, dark(), 0.01);
    s.box(0.13, 0.06, 0.004, -0.46, 0.93, 0.262, screenMat());
    zcyl(s, 0.02, 0.012, -0.36, 0.86, 0.266, steel());
    cyl(s, 0.045, 0.045, 0.36, 0.62, 0.88, -0.05, dark(), 16);
    cyl(s, 0.07, 0.05, 0.03, 0.62, 1.22, -0.05, dark(), 16);
    for (const x of [-0.5, 0.42]) for (const sz of [-1, 1]) box(s, 0.045, 0.66, 0.045, x, 0, sz * 0.22, dark());
    box(s, 0.92, 0.02, 0.42, -0.04, 0.22, 0, dark());
    box(s, 0.75, 0.025, 0.2, 0.12, 0.72, 0.34, steel());
    pipe(s, [[-0.08, 0.98, 0.21], [-0.06, 0.99, 0.3], [0.3, 0.99, 0.3], [0.32, 0.98, 0.21]], 0.012, steel(), 20);
  }),
});

const playTower: Build = (b, w, d, h, f, _c, a) => {
  // a platform under a gable roof at the left, its ladder at the back, the slide to the right
  const tw = Math.min(w * 0.42, 1.4);
  const td = Math.min(d, 1.4);
  const x0 = -w / 2 + tw / 2;
  const deck = h * 0.46;
  const eave = h * 0.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.09, eave, 0.09, x0 + sx * (tw / 2 - 0.045), 0, sz * (td / 2 - 0.045), f);
  const n = Math.max(4, Math.round(td / 0.14));
  for (let i = 0; i < n; i++) box(b, tw, 0.03, td / n - 0.008, x0, deck - 0.03, -td / 2 + ((i + 0.5) * td) / n, f);
  // railings on three sides
  const m = Math.max(4, Math.round(tw / 0.14));
  for (const sz of [-1, 1]) for (let i = 0; i < m; i++) box(b, 0.07, h * 0.2, 0.02, x0 - tw / 2 + ((i + 0.5) * tw) / m, deck, sz * (td / 2 - 0.02), f);
  for (const sz of [-1, 1]) box(b, tw, 0.05, 0.035, x0, deck + h * 0.2, sz * (td / 2 - 0.02), f);
  // the roof
  const rise = h - eave;
  const slope = Math.atan2(rise, td / 2);
  const len = Math.hypot(rise, td / 2) + 0.12;
  for (const s of [-1, 1]) box(b, tw + 0.2, 0.025, len, x0, eave + rise / 2 - 0.02, s * (td / 4 + 0.03), a, s * slope);
  for (const sx of [-1, 1]) plate(b, [[-td / 2, 0], [td / 2, 0], [0, rise - 0.03]], 0.02, x0 + sx * (tw / 2 - 0.03), eave, 0, f, Math.PI / 2);
  // rungs up its left side
  for (let y = 0.25; y < deck; y += 0.25) rod(b, [x0 - tw / 2 + 0.02, y, -td * 0.22], [x0 - tw / 2 + 0.02, y, td * 0.22], 0.02, a);
  for (const sz of [-1, 1]) box(b, 0.05, deck + 0.02, 0.05, x0 - tw / 2 + 0.02, 0, sz * td * 0.22, f);
  // the slide
  const [sx0, sx1] = [x0 + tw / 2, w / 2];
  const line = new THREE.CatmullRomCurve3([v(sx0 - 0.05, deck + 0.02, 0), v(sx0 + 0.1, deck, 0), v(sx0 + (sx1 - sx0) * 0.75, deck * 0.2, 0), v(sx1 - 0.15, 0.12, 0), v(sx1, 0.12, 0)]);
  for (let i = 0; i < 26; i++) {
    const [p, q] = [line.getPoint(i / 26), line.getPoint((i + 1) / 26)];
    const ang = Math.atan2(q.y - p.y, q.x - p.x);
    box(b, p.distanceTo(q) + 0.01, 0.02, 0.46, (p.x + q.x) / 2, (p.y + q.y) / 2 - 0.01, 0, a, 0, 0, ang);
    for (const s of [-1, 1]) box(b, p.distanceTo(q) + 0.01, 0.13, 0.025, (p.x + q.x) / 2, (p.y + q.y) / 2, s * 0.24, a, 0, 0, ang);
  }
  // sand under the platform
  for (const s of [-1, 1]) box(b, tw, 0.14, 0.03, x0, 0, s * (td / 2 - 0.02), f);
  box(b, tw - 0.08, 0.09, td - 0.08, x0, 0, 0, mat("#dcc48e", { roughness: 1 }));
};

const valveBox: Build = (b, w, d, h, f) => {
  // a box in the ground, its lid open: valves in a row on their pipe
  for (const s of [-1, 1]) {
    box(b, w, h * 0.5, 0.025, 0, 0, s * (d / 2 - 0.0125), f);
    box(b, 0.025, h * 0.5, d, s * (w / 2 - 0.0125), 0, 0, f);
  }
  box(b, w - 0.05, 0.01, d - 0.05, 0, 0, 0, mat(C.soil, { roughness: 1 }));
  soft(b, w, h * 0.92, 0.03, 0, h * 0.08, back(d) + 0.015, f, 0.012, -0.08);
  const n = Math.max(2, Math.round(w / 0.13));
  rod(b, [-w / 2 + 0.03, h * 0.18, -d * 0.12], [w / 2 - 0.03, h * 0.18, -d * 0.12], 0.014, dark());
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    cyl(b, 0.03, 0.03, h * 0.2, x, h * 0.18, 0, dark(), 14);
    cyl(b, 0.016, 0.016, h * 0.1, x, h * 0.38, 0, part(mat("#3f8fe0", { roughness: 0.5 }), "led"), 12);
    rod(b, [x, h * 0.18, -d * 0.12], [x, h * 0.18, d / 2 - 0.04], 0.012, dark());
  }
};

/** A screen against wind and looks. */
const SCREENS: Record<string, Build> = {
  bamboo: (b, w, d, h, f) => {
    const n = Math.max(8, Math.round(w / 0.032));
    const rand = random(33);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      cyl(b, w / n / 2, w / n / 2, h - rand() * 0.04, x, 0, 0, i % 3 ? f : mat("#b89a5e", { roughness: 0.7 }), 8);
      if (i % 2) flatRing(b, w / n / 2 + 0.001, 0.0025, x, h * (0.2 + rand() * 0.6), 0, f, 8);
    }
    for (const y of [0.12, 0.5, 0.88]) for (const s of [-1, 1]) box(b, w, 0.02, 0.006, 0, h * y, s * Math.min(d / 2, w / n / 2 + 0.004), dark());
  },
  glass: (b, w, d, h, f) => {
    const n = Math.max(1, Math.round(w / 1.2));
    for (let i = 0; i <= n; i++) box(b, 0.04, h, Math.min(d, 0.05), -w / 2 + 0.02 + (i * (w - 0.04)) / n, 0, 0, f);
    box(b, w, 0.03, 0.03, 0, 0.05, 0, f);
    for (let i = 0; i < n; i++) box(b, (w - 0.04) / n - 0.05, h - 0.1, 0.008, -w / 2 + 0.02 + ((i + 0.5) * (w - 0.04)) / n, 0.08, 0, mat("#e3eef0", { transparent: true, opacity: 0.55, roughness: 0.5 }));
  },
  // an awning pulled out sideways from its case
  awning: (b, w, _d, h, f) => {
    soft(b, 0.11, h, 0.11, -w / 2 + 0.055, 0, 0, steel(), 0.02);
    box(b, w - 0.12, h - 0.08, 0.004, 0.02, 0.05, 0, f);
    cyl(b, 0.025, 0.025, h, w / 2 - 0.03, 0, 0, steel());
    rod(b, [w / 2 - 0.05, h * 0.5, -0.03], [w / 2 - 0.05, h * 0.5 + 0.18, -0.03], 0.01, dark());
  },
  wicker: (b, w, d, h, f) => {
    const n = Math.max(2, Math.round(w / 0.9));
    for (let i = 0; i <= n; i++) box(b, 0.035, h, Math.min(d, 0.04), -w / 2 + 0.018 + (i * (w - 0.036)) / n, 0, 0, dark());
    const rows = Math.max(10, Math.round(h / 0.045));
    for (let r = 0; r < rows; r++) for (let i = 0; i < n * 3; i++) box(b, (w / (n * 3)) * 0.99, (h / rows) * 0.82, 0.006, -w / 2 + ((i + 0.5) * w) / (n * 3), (r * h) / rows, (r + i) % 2 ? 0.006 : -0.006, f);
  },
};
const privacy: Build = looks("material", SCREENS);

const railingPlanter: Build = (b, w, d, h, f) => {
  // it hangs over a railing: the box in front, its hooks reaching back
  const bh = Math.min(0.2, h * 0.5);
  soft(b, w, bh, d * 0.8, 0, 0, d * 0.1, f, 0.012);
  box(b, w - 0.04, 0.01, d * 0.7, 0, bh - 0.008, d * 0.1, mat(C.soil, { roughness: 1 }));
  for (const sx of [-1, 1]) {
    const x = sx * w * 0.36;
    pipe(b, [[x, bh * 0.4, back(d) + d * 0.19], [x, bh + 0.02, back(d) + d * 0.19], [x, bh + 0.03, back(d) + 0.01], [x, bh * 0.5, back(d) + 0.01]], 0.005, steel(), 20);
  }
  const rand = random(41);
  foliage(b, rand, 0, bh + (h - bh) * 0.32, d * 0.12, w * 0.47, (h - bh) * 0.42, d * 0.42, Math.round(w * 320), 0.05, [C.leaf, C.leafLight, C.leafDark], false);
  const flowers = ["#d9536f", "#e8a0b8", "#f3ead2", "#b04a8a"];
  for (let i = 0; i < Math.round(w * 60); i++) {
    const [x, y, z] = [(rand() - 0.5) * w * 0.9, bh + (h - bh) * (0.35 + rand() * 0.55), d * 0.12 + (rand() - 0.4) * d * 0.7];
    for (let k = 0; k < 5; k++) b.batch(new THREE.CircleGeometry(0.014, 7).translate(0, 0.012, 0), leafMat(flowers[i % 4]), matrix(x, y, z, -0.5, 0, (k * Math.PI * 2) / 5));
  }
};

/** Solar for a balcony: hung on the railing, or propped up on the ground. */
const balconySolar: Build = looks("place", {
  railing: (b, w, d, h) => {
    const n = Math.max(1, Math.round(w / 1.75));
    const lean = Math.atan2(Math.max(0.02, d - 0.06), h);
    const l = Math.hypot(h, d - 0.06);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      solarModule(b, w / n - 0.02, l - 0.02, x, 0.01, d / 2 - 0.03, lean);
      for (const s of [-1, 1]) {
        const xx = x + s * (w / n) * 0.3;
        rod(b, [xx, 0.04, d / 2 - 0.06], [xx, 0.04, back(d) + 0.01], 0.01, steel());
        pipe(b, [[xx, h - 0.03, back(d) + 0.04], [xx, h + 0.02, back(d) + 0.02], [xx, h - 0.06, back(d) + 0.005]], 0.005, steel());
      }
    }
  },
  ground: (b, w, d, h) => {
    const n = Math.max(1, Math.round(w / 1.15));
    const l = Math.hypot(h - 0.06, d - 0.06);
    const lean = Math.atan2(d - 0.06, h - 0.06);
    for (let i = 0; i < n; i++) solarModule(b, w / n - 0.02, l, -w / 2 + ((i + 0.5) * w) / n, 0.05, d / 2 - 0.03, lean);
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 0.05 + (i * (w - 0.1)) / n;
      box(b, 0.035, 0.035, d, x, 0, 0, steel());
      box(b, 0.03, h - 0.04, 0.03, x, 0, back(d) + 0.05, steel());
      soft(b, 0.2, 0.06, 0.2, x, 0.03, -d * 0.15, mat("#a8a59f", { roughness: 1 }), 0.01);
    }
  },
});

const powerStation: Build = drawn([0.4, 0.28, 0.32], (s, f) => {
  soft(s, 0.38, 0.25, 0.27, 0, 0.015, 0, f, 0.03);
  soft(s, 0.38, 0.02, 0.27, 0, 0, 0, rubber(), 0.008);
  for (const sx of [-1, 1]) pipe(s, [[sx * 0.17, 0.25, -0.08], [sx * 0.175, 0.305, -0.05], [sx * 0.175, 0.305, 0.05], [sx * 0.17, 0.25, 0.08]], 0.012, dark());
  s.box(0.12, 0.06, 0.004, -0.1, 0.16, 0.136, screenMat());
  for (const x of [0.06, 0.13]) {
    zcyl(s, 0.026, 0.004, x, 0.185, 0.136, dark(), 22);
    for (const k of [-1, 1]) zcyl(s, 0.0035, 0.003, x + k * 0.0095, 0.185, 0.139, rubber(), 8);
  }
  for (let i = 0; i < 4; i++) box(s, 0.022, 0.009, 0.004, 0.03 + i * 0.036, 0.1, 0.136, rubber());
  for (let i = 0; i < 9; i++) box(s, 0.004, 0.11, 0.18 / 9, 0.191, 0.07, -0.08 + i * 0.02, i % 2 ? dark() : f);
});

const iceBath: Build = looks("style", {
  barrel: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      box(b, (2 * Math.PI * r) / n - 0.004, h, 0.035, Math.sin(a) * (r - 0.02), 0, Math.cos(a) * (r - 0.02), f, 0, a);
    }
    for (const y of [0.18, 0.78]) flatRing(b, r, 0.008, 0, h * y, 0, dark(), 40);
    cyl(b, r - 0.04, r - 0.04, h * 0.84, 0, 0, 0, part(mat("#8fc4d8", { roughness: 0.08, transparent: true, opacity: 0.85 }), "water"), 36);
    const rand = random(2);
    for (let i = 0; i < 9; i++) box(b, 0.05, 0.04, 0.05, (rand() - 0.5) * r, h * 0.82, (rand() - 0.5) * r, mat("#e9f4f8", { transparent: true, opacity: 0.8, roughness: 0.1 }), rand(), rand() * 3);
    for (let i = 0; i < 2; i++) soft(b, 0.5, 0.05, 0.2, 0, i * 0.2 + 0.12, r + 0.08 - i * 0.02, f, 0.01);
  },
  // an insulated chest with its chiller beside it
  insulated: (b, w, d, h, f) => {
    const cw = w - 0.42;
    const x0 = -w / 2 + cw / 2;
    for (const s of [-1, 1]) {
      soft(b, cw, h, 0.07, x0, 0, s * (d / 2 - 0.035), f, 0.03);
      soft(b, 0.07, h, d, x0 + s * (cw / 2 - 0.035), 0, 0, f, 0.03);
    }
    box(b, cw - 0.1, h * 0.86, d - 0.1, x0, 0.02, 0, part(mat("#8fc4d8", { roughness: 0.08, transparent: true, opacity: 0.85 }), "water"));
    soft(b, 0.34, h * 0.6, d * 0.6, w / 2 - 0.17, 0, 0, dark(), 0.03);
    zcyl(b, h * 0.18, 0.006, w / 2 - 0.17, h * 0.3, d * 0.3, steel(), 26);
    pipe(b, [[w / 2 - 0.3, h * 0.2, 0], [w / 2 - 0.42, h * 0.22, 0]], 0.02, rubber());
    b.box(0.1, 0.05, 0.004, w / 2 - 0.17, h * 0.51, d * 0.3 + 0.001, screenMat());
  },
});

const GARDEN_LIGHT: Record<string, Build> = {
  // a spot on a spike, lighting a bush
  spike: (b, w, d, h, f) => {
    const r = Math.min(w, d) * 0.4;
    cyl(b, 0.012, 0.012, h * 0.55, 0, 0, 0, f);
    zcyl(b, r * 0.8, r * 2, 0, h * 0.74, 0, f, 22, r);
    zcyl(b, r * 0.86, 0.006, 0, h * 0.74, r * 1.0, lit(), 22);
    box(b, 0.02, h * 0.2, 0.012, 0, h * 0.5, 0, f);
  },
  torch: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    cyl(b, 0.014, 0.018, h * 0.72, 0, 0, 0, f);
    turned(b, [[0, h * 0.7], [r * 0.4, h * 0.7], [r, h * 0.84], [r * 0.92, h * 0.84], [r * 0.3, h * 0.73], [0, h * 0.73]], 0, 0, 0, f, 20);
    for (const [x, k] of [[0, 1], [-0.35, 0.7], [0.35, 0.65]]) ball(b, r * 0.36, x * r, h * 0.84 + r * 0.45 * k, 0, lit("#ffb45c"), 0.8, Math.min(2, (h * 0.075) / (r * 0.36)) * k, 0.8, 12);
  },
  // a mushroom of light along a path
  path: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    cyl(b, 0.014, 0.014, h * 0.86, 0, 0, 0, f);
    turned(b, [[0, h * 0.88], [r, h * 0.84], [r * 0.95, h * 0.88], [r * 0.4, h * 0.98], [0, h]], 0, 0, 0, f, 26);
    cyl(b, r * 0.36, r * 0.3, h * 0.08, 0, h * 0.79, 0, lit(), 18);
  },
};
const HEATER: Record<string, Build> = {
  pyramid: (b, w, d, h, f) => {
    const s = Math.min(w, d);
    const at = (k: number, y: number, m: M, t = 0.018) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(b, [sx * s * 0.42, h * 0.3, sz * s * 0.42], [sx * s * k, y, sz * s * k], t, m);
    };
    box(b, s * 0.9, h * 0.3, s * 0.9, 0, 0, 0, f);
    at(0.16, h * 0.92, f);
    cyl(b, 0.055, 0.055, h * 0.56, 0, h * 0.32, 0, mat("#e8eef0", { transparent: true, opacity: 0.4, roughness: 0.1 }), 18);
    for (let i = 0; i < 7; i++) ball(b, 0.035, 0, h * (0.36 + i * 0.07), 0, flame(), 0.8, 1.5, 0.8, 8);
    for (let i = 1; i < 6; i++) for (const s1 of [0, 1]) for (const sg of [-1, 1]) {
      const k = 0.42 - (i / 6) * 0.26;
      const y = h * (0.3 + (i / 6) * 0.62);
      rod(b, s1 ? [-s * k, y, sg * s * k] : [sg * s * k, y, -s * k], s1 ? [s * k, y, sg * s * k] : [sg * s * k, y, s * k], 0.004, steel(), 5);
    }
    box(b, s * 0.4, 0.02, s * 0.4, 0, h * 0.94, 0, f);
    soft(b, s * 0.5, 0.03, s * 0.5, 0, h - 0.035, 0, f, 0.01);
  },
  // an electric bar on a stand
  electric: (b, w, d, h, f) => {
    const r = Math.min(w, d) * 0.36;
    turned(b, [[0, 0], [r, 0], [r, 0.03], [0.03, 0.05], [0, 0.05]], 0, 0, 0, f, 30);
    cyl(b, 0.022, 0.022, h - 0.16, 0, 0.04, 0, f);
    soft(b, w, 0.13, 0.1, 0, h - 0.15, 0.02, f, 0.03, 0.3);
    box(b, w * 0.86, 0.06, 0.006, 0, h - 0.125, 0.068, part(mat("#ff7a3c", { emissive: "#ff5a1c", emissiveIntensity: 0.8 }), "warm"), 0.3);
  },
};
/** A pergola's posts and frame with a flat roof: slats that turn, or glass. */
const roofed = (louvres: boolean): Build => (b, w, d, h, f) => {
  const p = Math.min(0.15, w * 0.06);
  const beam = 0.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(b, p, h, p, sx * (w / 2 - p / 2), 0, sz * (d / 2 - p / 2), f);
    box(b, p + 0.06, 0.015, p + 0.06, sx * (w / 2 - p / 2), 0, sz * (d / 2 - p / 2), dark());
  }
  for (const s of [-1, 1]) {
    box(b, w - 2 * p, beam, p * 0.8, 0, h - beam, s * (d / 2 - p / 2), f);
    box(b, p * 0.8, beam, d - 2 * p, s * (w / 2 - p / 2), h - beam, 0, f);
  }
  if (louvres) {
    const n = Math.max(6, Math.round((d - 2 * p) / 0.2));
    for (let i = 0; i < n; i++) soft(b, w - 2 * p, 0.02, ((d - 2 * p) / n) * 0.98, 0, h - beam * 0.55, -d / 2 + p + ((i + 0.5) * (d - 2 * p)) / n, f, 0.006, 0.6);
  } else {
    box(b, w - 2 * p, 0.012, d - 2 * p, 0, h - 0.05, 0, clear());
    const n = Math.max(2, Math.round(w / 0.9));
    for (let i = 1; i < n; i++) box(b, 0.05, 0.08, d - 2 * p, -w / 2 + (i * w) / n, h - 0.13, 0, f);
  }
  for (const s of [-1, 1]) box(b, w - 2 * p, 0.012, 0.012, 0, h - beam - 0.012, s * (d / 2 - p), lit());
};
const colourBulbs: Build = (b, w, _d, h, f) => {
  // the string between two posts, its bulbs in many colours
  const z = 0;
  for (const s of [-1, 1]) cyl(b, 0.025, 0.03, h, s * (w / 2 - 0.03), 0, z, f, 12);
  const y = (t: number) => h - 0.06 - Math.sin(((t * 2) % 1) * Math.PI) * Math.min(0.35, w * 0.08);
  const n = Math.max(8, Math.round(w / 0.25));
  pipe(b, Array.from({ length: 25 }, (_, i) => [-w / 2 + 0.03 + (i * (w - 0.06)) / 24, y(i / 24), z] as [number, number, number]), 0.005, rubber(), 60);
  const col = ["#ff5a4a", "#ffc23c", "#4ac46a", "#4a8aff", "#d86ae0"];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = -w / 2 + 0.03 + t * (w - 0.06);
    cyl(b, 0.012, 0.012, 0.03, x, y(t) - 0.035, z, rubber(), 8);
    ball(b, 0.032, x, y(t) - 0.062, z, lit(col[i % 5]), 1, 1.15, 1, 12);
  }
};

// ----- street -----

const quad: Build = drawn([1.1, 1.9, 1.15], (s, f) => {
  const p = paint(f);
  for (const sx of [-1, 1]) for (const z of [-0.62, 0.62]) {
    xcyl(s, 0.29, 0.24, sx * 0.42, 0.29, z, rubber(), 26);
    for (let i = 0; i < 14; i++) box(s, 0.24, 0.03, 0.05, sx * 0.42, 0.29 + Math.cos(i * 0.4488) * 0.285 - 0.015, z + Math.sin(i * 0.4488) * 0.285, rubber(), i * 0.4488);
    xcyl(s, 0.14, 0.25, sx * 0.42, 0.29, z, steel(), 18);
    rod(s, [sx * 0.3, 0.3, z], [sx * 0.12, 0.42, z * 0.8], 0.025, dark());
    rod(s, [sx * 0.3, 0.34, z], [sx * 0.14, 0.72, z * 0.86], 0.03, mat("#e0b23a"));
    // the fender, following its wheel
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.27;
      soft(s, 0.32, 0.035, 0.12, sx * 0.4, 0.29 + Math.cos(a) * 0.4, z + Math.sin(a) * 0.4, p, 0.015, a);
    }
  }
  soft(s, 0.34, 0.3, 0.75, 0, 0.3, 0, dark(), 0.05);
  soft(s, 0.4, 0.24, 0.5, 0, 0.62, 0.32, p, 0.09);
  soft(s, 0.3, 0.13, 0.72, 0, 0.74, -0.28, rubber(), 0.05);
  soft(s, 0.4, 0.26, 0.24, 0, 0.56, 0.78, p, 0.07);
  for (const sx of [-1, 1]) zcyl(s, 0.06, 0.02, sx * 0.12, 0.72, 0.9, mat("#f4f1e6", { emissive: "#fff4d6", emissiveIntensity: 0.5 }), 18);
  for (const z of [-0.72, 0.66]) {
    for (let i = 0; i < 5; i++) rod(s, [-0.3 + i * 0.15, 0.88, z - 0.2], [-0.3 + i * 0.15, 0.88, z + 0.2], 0.01, dark());
    for (const k of [-0.2, 0.2]) rod(s, [-0.34, 0.88, z + k], [0.34, 0.88, z + k], 0.012, dark());
  }
  rod(s, [0, 0.8, 0.42], [0, 1.02, 0.3], 0.03, dark());
  pipe(s, [[-0.42, 1.08, 0.14], [-0.2, 1.08, 0.27], [0, 1.04, 0.3], [0.2, 1.08, 0.27], [0.42, 1.08, 0.14]], 0.014, dark(), 26);
  for (const sx of [-1, 1]) rod(s, [sx * 0.31, 1.08, 0.2], [sx * 0.43, 1.08, 0.13], 0.02, rubber());
  box(s, 0.3, 0.05, 0.02, 0, 0.62, -0.92, mat("#b3261e", { emissive: "#7a120d", emissiveIntensity: 0.4 }));
});

const motorScooter: Build = drawn([0.7, 1.85, 1.15], (s, f) => {
  const p = paint(f);
  for (const z of [-0.64, 0.66]) {
    wheelRing(s, 0.19, 0.055, 0, 0.245, z, rubber(), 30);
    xcyl(s, 0.15, 0.07, 0, 0.245, z, steel(), 22);
  }
  // the leg shield, the flat floor, the body under the seat
  soft(s, 0.42, 0.62, 0.07, 0, 0.32, 0.42, p, 0.03, -0.3);
  soft(s, 0.32, 0.07, 0.56, 0, 0.26, 0.12, p, 0.02);
  soft(s, 0.36, 0.44, 0.86, 0, 0.32, -0.44, p, 0.13);
  soft(s, 0.24, 0.12, 0.38, 0, 0.38, 0.68, p, 0.06, 0.1);
  soft(s, 0.3, 0.11, 0.74, 0, 0.74, -0.42, dark(), 0.05);
  rod(s, [0, 0.36, 0.6], [0, 0.96, 0.34], 0.03, dark());
  soft(s, 0.24, 0.17, 0.2, 0, 0.88, 0.36, p, 0.06);
  zcyl(s, 0.055, 0.02, 0, 0.96, 0.465, mat("#f4f1e6", { emissive: "#fff4d6", emissiveIntensity: 0.5 }), 20);
  for (const sx of [-1, 1]) {
    rod(s, [sx * 0.08, 1.0, 0.34], [sx * 0.33, 1.02, 0.26], 0.017, rubber());
    rod(s, [sx * 0.16, 1.02, 0.32], [sx * 0.24, 1.12, 0.3], 0.005, dark());
    ball(s, 0.045, sx * 0.26, 1.12, 0.29, dark(), 1.2, 0.8, 0.35, 12);
  }
  box(s, 0.2, 0.05, 0.02, 0, 0.62, -0.87, mat("#b3261e", { emissive: "#7a120d", emissiveIntensity: 0.4 }));
  soft(s, 0.12, 0.1, 0.46, 0.17, 0.2, -0.55, dark(), 0.04);
  zcyl(s, 0.05, 0.4, -0.18, 0.28, -0.72, steel(), 18);
});

/** The parts bicycles share: wheels, saddle, handlebar, pedals. */
function wheel(s: Builder, r: number, z: number, x = 0) {
  wheelRing(s, r - 0.018, 0.018, x, r, z, rubber(), 36);
  wheelRing(s, r - 0.042, 0.008, x, r, z, steel(), 32);
  for (let i = 0; i < 20; i++) rod(s, [x + (i % 2 ? 0.025 : -0.025), r, z], [x, r + Math.cos(i * 0.314) * (r - 0.045), z + Math.sin(i * 0.314) * (r - 0.045)], 0.0013, steel(), 3);
  xcyl(s, 0.02, 0.09, x, r, z, steel(), 12);
}
function rider(s: Builder, bb: [number, number, number], seat: [number, number, number], bar: [number, number, number], half: number) {
  soft(s, 0.15, 0.05, 0.25, 0, seat[1], seat[2], rubber(), 0.02);
  pipe(s, [[-half, bar[1] + 0.02, bar[2] - 0.08], [-half * 0.5, bar[1] + 0.02, bar[2]], [0, bar[1], bar[2]], [half * 0.5, bar[1] + 0.02, bar[2]], [half, bar[1] + 0.02, bar[2] - 0.08]], 0.011, dark(), 24);
  for (const sx of [-1, 1]) {
    rod(s, [sx * half * 0.7, bar[1] + 0.02, bar[2] - 0.03], [sx * half, bar[1] + 0.02, bar[2] - 0.09], 0.017, rubber());
    rod(s, [sx * 0.07, bb[1], bb[2]], [sx * 0.08, bb[1] + sx * 0.1, bb[2] + 0.12], 0.01, steel());
    box(s, 0.09, 0.02, 0.06, sx * 0.13, bb[1] + sx * 0.1 - 0.01, bb[2] + 0.12, dark());
  }
  xcyl(s, 0.09, 0.008, 0.05, bb[1], bb[2], dark(), 26);
}
const BIKE: Record<string, Build> = {
  // a step-through city bike with its battery on the down tube and a motor at the pedals
  electric: drawn([0.62, 1.8, 1.1], (s, f) => {
    const p = paint(f);
    const R = 0.345;
    wheel(s, R, -0.55);
    wheel(s, R, 0.55);
    const bb: [number, number, number] = [0, 0.3, -0.06];
    rod(s, bb, [0, 0.86, -0.27], 0.02, p);
    soft(s, 0.08, 0.14, 0.62, 0, 0.42, 0.16, p, 0.035, -0.78);
    soft(s, 0.075, 0.09, 0.42, 0, 0.5, 0.2, dark(), 0.03, -0.78);
    xcyl(s, 0.09, 0.12, 0, 0.3, -0.06, dark(), 22);
    rod(s, [0, 0.66, 0.39], [0, 0.98, 0.29], 0.024, p);
    for (const sx of [-1, 1]) {
      rod(s, [sx * 0.045, 0.64, 0.41], [sx * 0.05, R, 0.55], 0.014, dark());
      rod(s, [sx * 0.03, 0.3, -0.08], [sx * 0.055, R, -0.55], 0.012, p);
      rod(s, [sx * 0.02, 0.74, -0.24], [sx * 0.055, R, -0.55], 0.01, p);
      rod(s, [sx * 0.07, 0.72, -0.8], [sx * 0.07, 0.72, -0.3], 0.007, dark());
      rod(s, [sx * 0.07, 0.72, -0.7], [sx * 0.06, R, -0.55], 0.006, dark());
    }
    for (const z of [-0.78, -0.6, -0.42]) rod(s, [-0.07, 0.72, z], [0.07, 0.72, z], 0.006, dark());
    rod(s, [0, 0.98, 0.29], [0, 1.06, 0.33], 0.016, dark());
    rider(s, bb, [0, 0.93, -0.31], [0, 1.06, 0.33], 0.31);
    s.box(0.06, 0.04, 0.012, 0, 1.08, 0.32, screenMat());
    soft(s, 0.05, 0.05, 0.04, 0, 0.88, 0.37, mat("#f4f1e6", { emissive: "#fff4d6", emissiveIntensity: 0.4 }), 0.012);
  }),
  // a long bike with its box in front
  cargo: drawn([0.7, 2.5, 1.1], (s, f) => {
    const p = paint(f);
    wheel(s, 0.32, -0.92);
    wheel(s, 0.25, 1.0);
    const bb: [number, number, number] = [0, 0.3, -0.42];
    rod(s, bb, [0, 0.82, -0.64], 0.02, p);
    rod(s, [0, 0.74, -0.6], [0, 0.72, -0.06], 0.02, p);
    rod(s, bb, [0, 0.22, 0.02], 0.024, p);
    rod(s, [0, 0.22, 0.02], [0, 0.24, 0.74], 0.024, p);
    rod(s, [0, 0.24, 0.0], [0, 0.98, -0.1], 0.022, p);
    rod(s, [0, 0.24, 0.74], [0, 0.6, 0.86], 0.022, p);
    for (const sx of [-1, 1]) {
      rod(s, [sx * 0.03, 0.3, -0.44], [sx * 0.055, 0.32, -0.92], 0.012, p);
      rod(s, [sx * 0.02, 0.72, -0.6], [sx * 0.055, 0.32, -0.92], 0.01, p);
      rod(s, [sx * 0.05, 0.56, 0.86], [sx * 0.055, 0.25, 1.0], 0.013, p);
    }
    const wood = mat("#c9a47c", { roughness: 0.7 });
    box(s, 0.5, 0.02, 0.68, 0, 0.29, 0.4, wood);
    for (const sx of [-1, 1]) plate(s, [[-0.36, 0], [0.32, 0], [0.4, 0.42], [-0.38, 0.32]], 0.016, sx * 0.27, 0.29, 0.4, p, -Math.PI / 2);
    box(s, 0.54, 0.42, 0.016, 0, 0.29, 0.77, p, 0.18);
    box(s, 0.54, 0.32, 0.016, 0, 0.29, 0.03, p, -0.05);
    box(s, 0.48, 0.03, 0.2, 0, 0.44, 0.17, wood);
    rider(s, bb, [0, 0.9, -0.68], [0, 1.02, -0.12], 0.3);
    rod(s, [0, 0.82, -0.64], [0, 0.92, -0.67], 0.013, steel());
    box(s, 0.13, 0.02, 0.4, 0, 0.7, -0.98, dark());
  }),
  kids: drawn([0.5, 1.2, 0.75], (s, f) => {
    const p = paint(f);
    wheel(s, 0.2, -0.36);
    wheel(s, 0.2, 0.36);
    const bb: [number, number, number] = [0, 0.2, -0.04];
    for (const [a, c] of [[bb, [0, 0.45, -0.17]], [[0, 0.36, -0.12], [0, 0.48, 0.2]], [bb, [0, 0.42, 0.22]], [[0, 0.58, 0.18], [0, 0.4, 0.24]]] as [[number, number, number], [number, number, number]][]) rod(s, a, c, 0.018, p);
    for (const sx of [-1, 1]) {
      rod(s, [sx * 0.03, 0.2, -0.06], [sx * 0.045, 0.2, -0.36], 0.01, p);
      rod(s, [sx * 0.04, 0.4, 0.24], [sx * 0.045, 0.2, 0.36], 0.011, p);
      // stabilisers
      rod(s, [sx * 0.05, 0.2, -0.36], [sx * 0.17, 0.08, -0.38], 0.007, steel());
      wheelRing(s, 0.05, 0.012, sx * 0.18, 0.062, -0.38, rubber(), 18);
      for (let i = 0; i < 4; i++) rod(s, [sx * 0.24, 0.64, 0.08], [sx * (0.24 + i * 0.008), 0.55 - (i % 2) * 0.02, 0.05 - i * 0.012], 0.003, mat(["#d9534f", "#e8b93c", "#4a90d9", "#f2f2f0"][i]), 4);
    }
    rider(s, bb, [0, 0.48, -0.19], [0, 0.63, 0.16], 0.22);
    soft(s, 0.2, 0.12, 0.13, 0, 0.5, 0.3, mat("#c9a47c", { roughness: 0.9 }), 0.03);
  }),
};
const bikeWall: Build = (b, w, d, h, f) => {
  // a rail on the wall, hooks for the front wheels, gutters for the back ones
  const zb = back(d);
  const n = Math.max(1, Math.round(w / 0.4));
  box(b, w, 0.07, 0.03, 0, h - 0.12, zb + 0.015, f);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    pipe(b, [[x, h - 0.09, zb + 0.03], [x, h - 0.09, zb + d * 0.55], [x, h - 0.02, zb + d * 0.7]], 0.009, f);
    box(b, 0.07, 0.36, 0.012, x, 0.02, zb + 0.006, f);
    for (const sx of [-1, 1]) box(b, 0.01, 0.36, 0.05, x + sx * 0.035, 0.02, zb + 0.03, f);
  }
};

/** What stands on a trailer: a boat, or a box with a lid. */
const boatTrailer: Build = drawn([2.0, 5.6, 1.6], (s, f) => {
  const galv = mat("#a3a8ac", { metalness: 0.55, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    rod(s, [sx * 0.55, 0.42, -2.3], [sx * 0.55, 0.42, 1.0], 0.04, galv);
    rod(s, [sx * 0.55, 0.42, 1.0], [0, 0.42, 2.3], 0.04, galv);
    wheelRing(s, 0.22, 0.07, sx * 0.88, 0.29, -0.7, rubber(), 28);
    xcyl(s, 0.17, 0.12, sx * 0.88, 0.29, -0.7, steel(), 20);
    soft(s, 0.24, 0.04, 0.8, sx * 0.88, 0.62, -0.7, dark(), 0.02);
    box(s, 0.14, 0.08, 0.03, sx * 0.7, 0.4, -2.55, mat("#b3261e", { emissive: "#7a120d", emissiveIntensity: 0.4 }));
  }
  for (const z of [-2.2, -0.7, 0.6]) box(s, 1.2, 0.06, 0.08, 0, 0.4, z, galv);
  rod(s, [0, 0.42, 2.2], [0, 0.42, 2.7], 0.04, galv);
  rod(s, [0, 0.06, 2.45], [0, 0.6, 2.45], 0.03, galv);
  xcyl(s, 0.08, 0.06, 0, 0.08, 2.45, rubber());
  // the hull, station by station: a keel, a chine, a rail, narrowing to the bow
  const hull = paint(f);
  const white = mat("#f1f1ee", { roughness: 0.35 });
  const N = 22;
  const at = (t: number) => {
    const k = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.45) / 0.55) ** 2.2));
    const z = -2.4 + t * 4.7;
    const lift = Math.max(0, t - 0.55) ** 2 * 1.3;
    return { z, keel: 0.5 + lift, chine: [0.74 * k, 0.72 + lift * 0.6], rail: [0.9 * k, 1.12 + t * 0.14] };
  };
  // one skin per colour, smooth along the boat and sharp at its chines
  const skins = new Map<M, number[]>([[hull, []], [white, []]]);
  const quad = (m: M, pts: number[][]) => skins.get(m)!.push(...[0, 1, 2, 0, 2, 3].flatMap((i) => pts[i]));
  for (let i = 0; i < N; i++) {
    const [p, q] = [at(i / N), at((i + 1) / N)];
    for (const x of [-1, 1]) {
      const side = (m: M, a: number[], b0: number[], c: number[], d0: number[]) => quad(m, x > 0 ? [a, b0, c, d0] : [a, d0, c, b0]);
      side(white, [0, p.keel, p.z], [x * p.chine[0], p.chine[1], p.z], [x * q.chine[0], q.chine[1], q.z], [0, q.keel, q.z]);
      side(hull, [x * p.chine[0], p.chine[1], p.z], [x * p.rail[0], p.rail[1], p.z], [x * q.rail[0], q.rail[1], q.z], [x * q.chine[0], q.chine[1], q.z]);
      side(white, [x * p.rail[0], p.rail[1], p.z], [0, p.rail[1] + (i > 11 ? 0.04 : -0.3), p.z], [0, q.rail[1] + (i > 11 ? 0.04 : -0.3), q.z], [x * q.rail[0], q.rail[1], q.z]);
      rod(s, [x * p.rail[0], p.rail[1], p.z], [x * q.rail[0], q.rail[1], q.z], 0.025, dark(), 6);
    }
  }
  const e = at(0);
  plate(s, [[0, e.keel], [e.chine[0], e.chine[1]], [e.rail[0], e.rail[1]], [-e.rail[0], e.rail[1]], [-e.chine[0], e.chine[1]]], 0.05, 0, 0, e.z + 0.02, white);
  for (const [m, at3] of skins) s.batch(toCreasedNormals(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at3, 3)), 0.5), m);
  // console and screen, seats, the outboard motor
  soft(s, 0.8, 0.34, 0.3, 0, 0.98, 0.1, white, 0.05);
  box(s, 0.84, 0.24, 0.012, 0, 1.3, 0.2, mat("#8fb0c0", { transparent: true, opacity: 0.5, roughness: 0.1 }), -0.5);
  for (const sx of [-1, 1]) soft(s, 0.46, 0.3, 0.42, sx * 0.32, 0.92, -0.6, mat("#e6dccb", { roughness: 0.8 }), 0.06);
  soft(s, 1.3, 0.24, 0.4, 0, 0.9, -1.8, mat("#e6dccb", { roughness: 0.8 }), 0.06);
  soft(s, 0.32, 0.44, 0.44, 0, 1.14, -2.58, dark(), 0.1);
  soft(s, 0.13, 0.6, 0.18, 0, 0.58, -2.6, dark(), 0.04);
});
const boxTrailer: Build = (b, w, d, h, f) => {
  const p = paint(f);
  const r = Math.min(0.29, h * 0.2);
  const len = d * 0.76;
  const z0 = back(d) + len / 2;
  const y = r * 1.5;
  const bw = w - 0.36;
  soft(b, bw, h - y, len, 0, y, z0, p, 0.04);
  box(b, bw + 0.012, 0.03, len + 0.012, 0, y + (h - y) * 0.52, z0, dark());
  for (const sx of [-1, 1]) {
    wheelRing(b, r - 0.06, 0.06, sx * (w / 2 - 0.09), r, z0 - 0.1, rubber(), 26);
    xcyl(b, r * 0.6, 0.12, sx * (w / 2 - 0.09), r, z0 - 0.1, steel(), 18);
    soft(b, 0.18, 0.03, r * 2.7, sx * (w / 2 - 0.09), r * 2.1, z0 - 0.1, dark(), 0.012);
    rod(b, [sx * bw * 0.4, y, z0 + len / 2 - 0.1], [0, y, d / 2 - 0.12], 0.03, steel());
    box(b, 0.13, 0.08, 0.02, sx * bw * 0.4, y + 0.05, back(d), mat("#b3261e", { emissive: "#7a120d", emissiveIntensity: 0.4 }));
  }
  ball(b, 0.05, 0, y, d / 2 - 0.08, dark());
};

// ----- the building -----

const COLUMN: Record<string, Build> = {
  // a rolled steel section
  steel: (b, w, d, h, f) => {
    const t = Math.min(w, d) * 0.09;
    for (const s of [-1, 1]) box(b, w, h - 0.03, t, 0, 0.015, s * (d / 2 - t / 2), f);
    box(b, t, h - 0.03, d - 2 * t, 0, 0.015, 0, f);
    for (const y of [0, h - 0.015]) box(b, w, 0.015, d, 0, y, 0, f);
  },
  classic: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    for (const y of [0, h - 0.06]) box(b, 2 * r, 0.06, 2 * r, 0, y, 0, f);
    turned(b, [[0, 0.06], [r * 0.95, 0.06], [r * 0.98, 0.1], [r * 0.86, 0.13], [r * 0.9, 0.17], [r * 0.78, 0.2], [r * 0.66, h - 0.2], [r * 0.76, h - 0.18], [r * 0.7, h - 0.15], [r * 0.94, h - 0.06], [0, h - 0.06]], 0, 0, 0, f, 40);
    // flutes: slim ribs round the shaft
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      rod(b, [Math.sin(a) * r * 0.775, 0.22, Math.cos(a) * r * 0.775], [Math.sin(a) * r * 0.665, h - 0.22, Math.cos(a) * r * 0.665], r * 0.045, f, 6);
    }
  },
  // half a column on the wall
  pilaster: (b, w, d, h, f) => {
    box(b, w * 0.8, h - 0.2, d * 0.7, 0, 0.12, back(d) + d * 0.35, f);
    for (const s of [-1, 1]) box(b, w * 0.09, h - 0.34, d * 0.14, s * w * 0.26, 0.17, back(d) + d * 0.76, f);
    for (const [y, hh, k] of [[0, 0.12, 1], [0.12, 0.03, 0.9], [h - 0.11, 0.03, 0.9], [h - 0.08, 0.08, 1]]) box(b, w * k, hh, d * k, 0, y, back(d) + (d * k) / 2, f);
  },
};
const CEILING_BEAM: Record<string, Build> = {
  steel: (b, w, d, h, f) => {
    const t = Math.min(d, h) * 0.09;
    for (const y of [0, h - t]) box(b, w, t, d, 0, y, 0, f);
    box(b, w, h - 2 * t, t, 0, t, 0, f);
  },
  // a grid of beams with a moulding in every field
  coffered: (b, w, d, h, f) => {
    const [nx, nz] = [Math.max(1, Math.round(w / 0.9)), Math.max(1, Math.round(d / 0.9))];
    const t = 0.12;
    const [cw, cd] = [(w - t) / nx, (d - t) / nz];
    box(b, w, 0.012, d, 0, h - 0.012, 0, f);
    for (let i = 0; i <= nx; i++) box(b, t, h - 0.012, d, -w / 2 + t / 2 + i * cw, 0, 0, f);
    for (let i = 0; i <= nz; i++) box(b, w, h - 0.012, t, 0, 0, -d / 2 + t / 2 + i * cd, f);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (const s of [-1, 1]) {
      const [x, z] = [-w / 2 + t / 2 + (i + 0.5) * cw, -d / 2 + t / 2 + (j + 0.5) * cd];
      box(b, 0.03, 0.04, cd - t, x + s * (cw / 2 - t / 2 - 0.015), h - 0.052, z, f);
      box(b, cw - t, 0.04, 0.03, x, h - 0.052, z + s * (cd / 2 - t / 2 - 0.015), f);
    }
  },
};
const glassBlocks: Build = (b, w, d, h, f) => {
  const [nx, ny] = [Math.max(1, Math.round(w / 0.2)), Math.max(1, Math.round(h / 0.2))];
  const [cw, ch] = [w / nx, h / ny];
  const block = mat("#cfe5ea", { transparent: true, opacity: 0.5, roughness: 0.12 });
  for (let i = 0; i <= nx; i++) box(b, 0.012, h, d * 0.8, -w / 2 + Math.min(w - 0.006, Math.max(0.006, i * cw)), 0, 0, f);
  for (let j = 0; j <= ny; j++) box(b, w, 0.012, d * 0.8, 0, Math.min(h - 0.012, Math.max(0, j * ch - 0.006)), 0, f);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    box(b, cw - 0.012, ch - 0.012, d * 0.9, -w / 2 + (i + 0.5) * cw, j * ch + 0.006, 0, block);
    for (const s of [-1, 1]) b.batch(new THREE.TorusGeometry(Math.min(cw, ch) * 0.3, 0.005, 3, 12), block, matrix(-w / 2 + (i + 0.5) * cw, (j + 0.5) * ch, s * d * 0.45));
  }
};

const platform: Build = (b, w, d, h, f, _c, a) => {
  // boards on a step or two in front, a band of light under the edge
  const steps = Math.max(0, Math.round(h / 0.18) - 1);
  const tread = Math.min(0.3, d / (steps + 2));
  const deck = d - steps * tread;
  for (let i = 0; i <= steps; i++) {
    const [y, depth] = [(h * (i + 1)) / (steps + 1), deck + (steps - i) * tread];
    const z = back(d) + depth / 2;
    box(b, w, y - 0.025, depth - 0.03, 0, 0, z - 0.015, a);
    soft(b, w, 0.025, depth, 0, y - 0.025, z, f, 0.006);
    if (b.options.edge === "led") box(b, w - 0.04, 0.012, 0.006, 0, y - 0.045, back(d) + depth - 0.026, lit());
  }
  const n = Math.max(2, Math.round(deck / 0.16));
  for (let i = 1; i < n; i++) box(b, w - 0.01, 0.0015, 0.004, 0, h, back(d) + (i * deck) / n, dark());
};

/** What covers a wall (or a part of it). */
const wallPanel: Build = looks("style", {
  slats: (b, w, d, h, f) => {
    box(b, w, h, d * 0.35, 0, 0, back(d) + d * 0.175, mat("#1f2022", { roughness: 1 }));
    const n = Math.max(3, Math.round(w / 0.042));
    for (let i = 0; i < n; i++) box(b, (w / n) * 0.64, h, d * 0.65, -w / 2 + ((i + 0.5) * w) / n, 0, back(d) + d * 0.675, f);
  },
  // framed panels up to half the wall's height
  wainscot: (b, w, d, h, f) => {
    box(b, w, h - 0.03, d * 0.4, 0, 0, back(d) + d * 0.2, f);
    soft(b, w, 0.035, d, 0, h - 0.035, 0, f, 0.008);
    box(b, w, 0.12, d * 0.75, 0, 0, back(d) + d * 0.375, f);
    const n = Math.max(1, Math.round(w / 0.55));
    const [pw, ph] = [w / n - 0.12, h - 0.32];
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      for (const s of [-1, 1]) {
        box(b, 0.022, ph, d * 0.35, x + s * (pw / 2 - 0.011), 0.2, back(d) + d * 0.55, f);
        box(b, pw, 0.022, d * 0.35, x, s < 0 ? 0.2 : 0.2 + ph - 0.022, back(d) + d * 0.55, f);
      }
    }
  },
  // sound-absorbing cushions covered in fabric
  fabric: (b, w, d, h, f) => {
    const [nx, ny] = [Math.max(1, Math.round(w / 0.6)), Math.max(1, Math.round(h / 0.6))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) soft(b, w / nx - 0.008, h / ny - 0.008, d, -w / 2 + ((i + 0.5) * w) / nx, (j * h) / ny + 0.004, 0, f, Math.min(0.02, d * 0.45));
  },
  foam: (b, w, d, h, f) => {
    const [nx, ny] = [Math.max(1, Math.min(40, Math.round(w / 0.1))), Math.max(1, Math.min(40, Math.round(h / 0.1)))];
    box(b, w, h, d * 0.3, 0, 0, back(d) + d * 0.15, f);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const s = Math.min(w / nx, h / ny);
      b.batch(new THREE.ConeGeometry(s * 0.7, d * 0.7, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2), f, matrix(-w / 2 + ((i + 0.5) * w) / nx, ((j + 0.5) * h) / ny, back(d) + d * 0.65));
    }
  },
  hexagons: (b, w, d, h, f, _c, a) => {
    const r = Math.min(0.13, w / 3, h / 3);
    const [dx, dy] = [r * Math.sqrt(3), r * 1.5];
    const rows = Math.max(1, Math.floor((h - 2 * r) / dy) + 1);
    const y0 = (h - ((rows - 1) * dy + 2 * r)) / 2 + r;
    for (let j = 0; j < rows; j++) {
      const n = Math.max(1, Math.floor((w - (j % 2 ? dx / 2 : 0)) / dx));
      for (let i = 0; i < n; i++) b.batch(new THREE.CylinderGeometry(r - 0.004, r - 0.004, d * (0.7 + 0.3 * (((i * 3 + j * 5) % 4) / 3)), 6).rotateX(Math.PI / 2), (i * 2 + j) % 5 === 0 ? a : f, matrix(-w / 2 + dx / 2 + i * dx + (j % 2 ? dx / 2 : 0), y0 + j * dy, 0));
    }
  },
});

const atticLadder: Build = (b, w, d, h, f) => {
  // a hatch in the ceiling; open, its ladder leads down in front of it
  const t = 0.03;
  const y = h - 0.05;
  const L = Math.min(d, 1.2);
  const zh = back(d) + L / 2;
  for (const s of [-1, 1]) {
    box(b, w, 0.05, 0.04, 0, y, zh + s * (L / 2 - 0.02), pale());
    box(b, 0.04, 0.05, L, s * (w / 2 - 0.02), y, zh, pale());
  }
  if (b.options.fold === "closed") {
    box(b, w - 0.08, t, L - 0.08, 0, y, zh, pale());
    ring(b, 0.03, 0.004, 0, y - 0.03, zh + L * 0.35, steel());
    return;
  }
  box(b, w - 0.08, 0.004, L - 0.08, 0, h - 0.004, zh, rubber());
  // hinged at the back, the hatch hangs down with the ladder on it
  const foot = d / 2 - 0.05;
  const top = back(d) + 0.12;
  const lean = Math.atan2(foot - top, y);
  const len = Math.hypot(foot - top, y);
  const P = (u: number): [number, number] => [y - u * Math.cos(lean), top + u * Math.sin(lean)];
  const mid = P(len / 2);
  const hatch = P(L * 0.45);
  box(b, w - 0.1, L * 0.86, t, 0, hatch[0] - L * 0.43, hatch[1] - 0.05, pale(), -lean);
  for (const s of [-1, 1]) box(b, 0.028, len, 0.075, s * (w * 0.3), mid[0] - len / 2, mid[1], f, -lean);
  const n = Math.max(5, Math.round(y / 0.24));
  for (let i = 1; i < n; i++) {
    const p = P((i * len) / n);
    box(b, w * 0.6, 0.022, 0.085, 0, p[0], p[1], f);
  }
  rod(b, [w * 0.34, P(len * 0.12)[0], P(len * 0.12)[1] + 0.07], [w * 0.34, P(len * 0.5)[0], P(len * 0.5)[1] + 0.07], 0.012, dark());
};

const handrail: Build = (b, w, d, h, f, _c, a) => {
  // along a wall; taller than its bar, it climbs from the left to the right with the stairs
  const r = 0.021;
  const rise = Math.max(0, h - 0.09);
  const z = d / 2 - r;
  const y = (x: number) => 0.06 + ((x + w / 2) / w) * rise;
  rod(b, [-w / 2 + 0.02, y(-w / 2 + 0.02), z], [w / 2 - 0.02, y(w / 2 - 0.02), z], r, f, 16);
  for (const s of [-1, 1]) ball(b, r, s * (w / 2 - 0.02), y(s * (w / 2 - 0.02)), z, f);
  const n = Math.max(2, Math.round(w / 0.9));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    zcyl(b, 0.025, 0.006, x, y(x) - 0.05, back(d) + 0.003, a);
    pipe(b, [[x, y(x) - 0.05, back(d) + 0.004], [x, y(x) - 0.05, z], [x, y(x) - r, z]], 0.006, a);
  }
  if (b.options.edge === "led") rod(b, [-w / 2 + 0.04, y(-w / 2 + 0.04) - r, z - 0.006], [w / 2 - 0.04, y(w / 2 - 0.04) - r, z - 0.006], 0.006, lit(), 6);
};

const halfWall: Build = (b, w, d, h, f, _c, a) => {
  box(b, w, h - 0.03, d, 0, 0, 0, f);
  soft(b, w + 0.03, 0.035, d + 0.04, 0, h - 0.035, 0, a, 0.008);
  for (const s of [-1, 1]) box(b, w, 0.06, 0.012, 0, 0, s * (d / 2 + 0.006), a);
};

// ----- lamps and season -----

/** Flat lights under the ceiling. */
const LIGHT_PANELS: Record<string, Build> = {
  square: (b, w, d, h, f) => {
    soft(b, w, h * 0.7, d, 0, h * 0.3, 0, f, 0.006);
    box(b, w - 0.03, h * 0.32, d - 0.03, 0, 0, 0, lit("#fffaf0"));
  },
  round: (b, w, d, h, f) => {
    b.batch(new THREE.CylinderGeometry(0.5, 0.5, h * 0.7, 44).scale(w, 1, d), f, matrix(0, h * 0.65, 0));
    b.batch(new THREE.CylinderGeometry(0.47, 0.47, h * 0.32, 44).scale(w, 1, d), lit("#fffaf0"), matrix(0, h * 0.16, 0));
  },
  // a tube light for the cellar and the garage
  batten: (b, w, d, h, f) => {
    soft(b, w, h * 0.5, d * 0.8, 0, h * 0.5, 0, f, 0.008);
    xcyl(b, Math.min(d, h) * 0.36, w - 0.06, 0, h * 0.4, 0, lit("#f8fbff"));
    for (const s of [-1, 1]) soft(b, 0.035, h * 0.8, d, s * (w / 2 - 0.018), h * 0.1, 0, f, 0.008);
  },
  hexagons: (b, w, d, h, f) => {
    // a honeycomb of light bars
    const r = Math.min(0.24, w / 3.6, d / 3.2);
    const seen = new Set<string>();
    const [dx, dz] = [r * Math.sqrt(3), r * 1.5];
    const [nx, nz] = [Math.max(1, Math.floor(w / dx)), Math.max(1, Math.floor((d - r / 2) / dz))];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx - (j % 2 && nx > 1 ? 1 : 0); i++) {
      const [cx, cz] = [(i - (nx - 1) / 2) * dx + (j % 2 && nx > 1 ? dx / 2 : 0), (j - (nz - 1) / 2) * dz];
      for (let k = 0; k < 6; k++) {
        const P = (q: number): [number, number] => [cx + Math.sin((q * Math.PI) / 3) * r, cz + Math.cos((q * Math.PI) / 3) * r];
        const [p, q] = [P(k), P(k + 1)];
        const key = `${Math.round((p[0] + q[0]) * 50)}/${Math.round((p[1] + q[1]) * 50)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        rod(b, [p[0], h * 0.4, p[1]], [q[0], h * 0.4, q[1]], Math.min(0.014, h * 0.35), lit("#f8fbff"));
        ball(b, Math.min(0.02, h * 0.4), p[0], h * 0.42, p[1], f, 1, 1, 1, 8);
      }
    }
    for (const s of [-1, 1]) rod(b, [s * dx * 0.5, h * 0.4, 0], [s * dx * 0.5, h, 0], 0.003, f, 5);
  },
  // a starry sky of light points
  stars: (b, w, d, h) => {
    box(b, w, h * 0.7, d, 0, h * 0.3, 0, mat("#12151f", { roughness: 1 }));
    const rand = random(77);
    for (let i = 0; i < Math.min(420, Math.round(w * d * 55)); i++) {
      // through the panel: seen from below and from above
      const r = 0.005 + rand() ** 4 * 0.012;
      ball(b, r, (rand() - 0.5) * (w - 0.04), h * 0.55, (rand() - 0.5) * (d - 0.04), lit(i % 7 ? "#eef3ff" : "#ffe2b8"), 1, (h * 0.46) / r, 1, 6);
    }
  },
};
const ceilingPanel: Build = looks("shape", LIGHT_PANELS);

const pictureLight: Build = (b, w, d, h, f) => {
  const z = d / 2 - 0.02;
  box(b, w * 0.2, h * 0.6, 0.012, 0, 0, back(d) + 0.006, f);
  pipe(b, [[0, h * 0.35, back(d) + 0.01], [0, h * 0.95, back(d) + d * 0.35], [0, h * 0.8, z - 0.02]], 0.006, f, 20);
  xcyl(b, Math.min(0.02, h * 0.25), w, 0, h * 0.72, z - 0.004, f);
  box(b, w - 0.03, 0.006, 0.018, 0, h * 0.72 - Math.min(0.02, h * 0.25) - 0.002, z - 0.006, lit());
};

const batGarland: Build = (b, w, _d, h, f) => {
  const y = (t: number) => h - 0.02 - Math.sin(t * Math.PI) * h * 0.4;
  pipe(b, Array.from({ length: 13 }, (_, i) => [-w / 2 + (i * w) / 12, y(i / 12), 0] as [number, number, number]), 0.003, dark(), 40);
  const n = Math.max(3, Math.round(w / 0.24));
  const half: [number, number][] = [[0, 0.028], [0.012, 0.045], [0.022, 0.026], [0.05, 0.06], [0.11, 0.045], [0.094, 0.004], [0.072, 0.012], [0.055, -0.014], [0.034, -0.004], [0.012, -0.034], [0, -0.04]];
  const bat = [...half, ...half.slice(1, -1).reverse().map(([x, yy]) => [-x, yy] as [number, number])];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const drop = 0.05 + (i % 2) * h * 0.2;
    const [x, yy] = [-w / 2 + t * w, y(t)];
    rod(b, [x, yy, 0], [x, yy - drop, 0], 0.0015, dark(), 4);
    plate(b, bat, 0.006, x, yy - drop - 0.03, 0, f, (i % 3) * 0.12 - 0.12);
    for (const s of [-1, 1]) ball(b, 0.0035, x + s * 0.006, yy - drop - 0.006, 0.005, lit("#ff9a3c"), 1, 1, 1, 6);
  }
};

export const LOOKS: Record<string, [option: string, looks: Record<string, Build>]> = {
  garden_light: ["style", GARDEN_LIGHT],
  patio_heater: ["style", HEATER],
  pergola: ["roof", { louvres: roofed(true), glass: roofed(false) }],
  string_lights: ["bulbs", { colourful: colourBulbs }],
  bicycle: ["style", BIKE],
  bike_rack: ["place", { wall: bikeWall }],
  trailer: ["load", { box: boxTrailer }],
  ceiling_beam: ["style", CEILING_BEAM],
  column: ["shape", COLUMN],
};

export const BUILDERS: Record<string, Build> = {
  motor_scooter: motorScooter,
  boat_trailer: boatTrailer,
  coffered_ceiling: CEILING_BEAM.coffered,
  glass_block_wall: glassBlocks,
  side_awning: SCREENS.awning,
  star_ceiling: LIGHT_PANELS.stars,
  bbq_smoker: smoker,
  play_tower: playTower,
  valve_box: valveBox,
  privacy_screen: privacy,
  railing_planter: railingPlanter,
  balcony_solar: balconySolar,
  power_station: powerStation,
  ice_bath: iceBath,
  quad_bike: quad,
  platform,
  wall_panel: wallPanel,
  attic_ladder: atticLadder,
  handrail,
  half_wall: halfWall,
  ceiling_panel: ceilingPanel,
  picture_light: pictureLight,
  halloween_bats: batGarland,
};
