// Built-in pieces for the rooms of a home. LOOKS adds choices to pieces drawn elsewhere, whose
// first choice stays as it is. Same frame as ../modern.ts.
import * as THREE from "three";
import { back, C, fronts, leafGeometry, leafMat, mat, matrix, part, pot, random, screenMat, sofaSeats, v } from "../modern";
import type { Build, Builder } from "../modern";
import { ball, box, clear, cyl, dark, drawn, flatRing, lit, looks, pale, pipe, plate, ring, rod, rubber, screen, soft, steel, turned, xcyl, zcyl } from "./shapes";

type M = THREE.Material;
const wood = () => mat("#c9a47c", { roughness: 0.7 });
const TOYS = ["#d9534f", "#4a90d9", "#e8b93c", "#5fae6a", "#b06fc4", "#ee8a3c"];

/** Clothes on hangers along a rail at y. */
function clothes(b: Builder, len: number, y: number, z: number, drop: number, depth: number, seed = 5) {
  const rand = random(seed);
  const n = Math.max(3, Math.round(len / 0.07));
  for (let i = 0; i < n; i++) {
    if (rand() < 0.2) continue;
    const x = -len / 2 + ((i + 0.5) * len) / n;
    const long = drop * (0.55 + rand() * 0.45);
    soft(b, 0.035, long, depth * (0.75 + rand() * 0.25), x, y - 0.07 - long, z, mat(C.clothes[Math.floor(rand() * C.clothes.length)], { roughness: 1 }), 0.015);
    rod(b, [x, y - 0.075, z], [x, y + 0.012, z], 0.002, steel(), 4);
  }
}

/** Tapered legs at the corners of a w × d top. */
function feet(b: Builder, w: number, d: number, h: number, m: M, r = 0.018) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(b, r, r * 0.7, h, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), m, 10);
}

// ----- seats and storage -----

/** A tufted sofa: arms and back of one height, rolled over, buttons in rows (Chesterfield). */
const chesterfield: Build = (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const roll = Math.min(0.11, h * 0.14);
  const aw = roll * 1.7;
  const top = h - roll;
  soft(b, w - 0.04, h * 0.32, d - 0.03, 0, h * 0.1, 0, f, 0.03);
  soft(b, w - aw, top - h * 0.2, aw, 0, h * 0.2, zb + aw / 2, f, 0.03);
  xcyl(b, roll, w - 0.02, 0, top, zb + roll, f, 24);
  for (const sx of [-1, 1]) {
    soft(b, aw, top - h * 0.1, d - 0.02, sx * (w / 2 - aw / 2), h * 0.1, 0, f, 0.03);
    zcyl(b, roll, d, sx * (w / 2 - roll), top, 0, f, 24);
    ring(b, roll * 0.55, 0.004, sx * (w / 2 - roll), top, d / 2, f);
  }
  const n = Math.max(1, Math.round((w - 2 * aw) / 0.7));
  const cw = (w - 2 * aw) / n;
  for (let i = 0; i < n; i++) soft(b, cw - 0.01, h * 0.18, d - aw - 0.04, -w / 2 + aw + cw * (i + 0.5), h * 0.4, aw / 2, f, 0.05);
  // the buttons, every other row set off by half
  const button = mat("#1d1a18", { roughness: 0.6 });
  const step = 0.16;
  for (let r = 0; r < 2; r++) for (let x = -w / 2 + aw + 0.08 + (r % 2) * (step / 2); x < w / 2 - aw - 0.04; x += step) ball(b, 0.012, x, h * 0.64 + r * h * 0.13, zb + aw + 0.004, button, 1, 1, 0.5, 8);
  feet(b, w, d, h * 0.1, a, 0.03);
};

/** A sofa with upright channels in its back, round at both ends. */
const channel: Build = (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const legH = h * 0.14;
  const n = Math.max(6, Math.round(w / 0.16));
  const cw = w / n;
  for (let i = 0; i < n; i++) {
    const end = i === 0 || i === n - 1;
    soft(b, cw + 0.004, (end ? 0.84 : 1) * (h - legH), 0.2, -w / 2 + cw * (i + 0.5), legH, zb + 0.11, f, 0.07);
  }
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) soft(b, 0.2, (0.8 - k * 0.06) * (h - legH), (d - 0.2) / 4 + 0.01, sx * (w / 2 - 0.1), legH, zb + 0.2 + ((d - 0.22) * (k + 0.5)) / 4, f, 0.07);
  soft(b, w - 0.08, h * 0.22, d - 0.12, 0, legH, 0.03, f, 0.05);
  soft(b, w - 0.42, h * 0.2, d - 0.24, 0, legH + h * 0.2, 0.1, f, 0.07);
  feet(b, w - 0.1, d - 0.1, legH + 0.02, a, 0.014);
};

/** A sofa on three sides: a run along the back, one coming forward at each end. */
const sofaU: Build = (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const sd = Math.min(0.95, d * 0.45, w * 0.3);
  const [k, legH] = [h / 0.8, 0.06];
  const at = (x: number, z: number, sw: number, sl: number) => soft(b, sw, 0.24 * k, sl, x, legH, z, f, 0.04);
  at(0, zb + sd / 2, w, sd);
  soft(b, w, 0.36 * k, 0.18, 0, 0.3 * k, zb + 0.09, f, 0.06);
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - sd / 2);
    at(x, zb + sd + (d - sd) / 2 - 0.02, sd, d - sd + 0.04);
    soft(b, 0.18, 0.36 * k, d - 0.02, sx * (w / 2 - 0.09), 0.3 * k, 0, f, 0.06);
    // the long cushion of each side, its back cushions
    const len = d - sd - 0.02;
    soft(b, sd - 0.22, 0.17 * k, len, x - sx * 0.08, 0.24 * k, d / 2 - len / 2 - 0.01, f, 0.05);
    soft(b, 0.2, 0.4 * k, len * 0.86, sx * (w / 2 - 0.26), 0.38 * k, d / 2 - len / 2 - 0.05, f, 0.08);
  }
  sofaSeats(b, -w / 2 + 0.2, w - 0.4, zb + sd / 2, sd, f, true);
  const pillow = mat(C.pillow, { roughness: 1 });
  if ((b.options.cushions ?? "scatter") !== "none") for (const sx of [-1, 1]) soft(b, 0.42, 0.4, 0.13, sx * (w / 2 - 0.55), 0.42 * k, zb + 0.42, pillow, 0.06, -0.2, -sx * 0.7);
  if (b.options.cushions === "throw") soft(b, sd * 0.6, 0.02, 0.5, w / 2 - sd / 2 - 0.08, 0.41 * k, d / 2 - 0.4, mat("#d9b48a", { roughness: 1 }), 0.008);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [zb + 0.08, d / 2 - 0.08]) cyl(b, 0.018, 0.014, legH, x, 0, z, a, 8);
};

/** A chaise longue: one raised end (classic), or a lying wave of slats and leather. */
const chaise: Build = looks("style", {
  classic: (b, w, d, h, f, _c, a) => {
    // it lies along its width, the head end at the left
    const seat = h * 0.5;
    soft(b, w, h * 0.16, d, 0, h * 0.2, 0, f, 0.05);
    soft(b, w - 0.16, seat - h * 0.32, d - 0.04, 0.06, h * 0.34, 0, f, 0.05);
    soft(b, 0.17, h * 0.72, d, -w / 2 + 0.12, h * 0.26, 0, f, 0.08, 0, 0, 0.16);
    soft(b, w * 0.55, h * 0.42, 0.13, -w * 0.2, h * 0.34, back(d) + 0.07, f, 0.06);
    zcyl(b, 0.09, d * 0.7, -w / 2 + 0.34, seat + 0.09, 0.02, mat(C.pillow, { roughness: 1 }));
    feet(b, w - 0.06, d - 0.04, h * 0.21, a, 0.022);
  },
  wave: (b, w, d, h, f, _c, a) => {
    const line: [number, number][] = [[-0.5, 0.95], [-0.36, 0.6], [-0.2, 0.42], [-0.04, 0.42], [0.1, 0.58], [0.24, 0.56], [0.4, 0.4], [0.5, 0.36]];
    const c = new THREE.CatmullRomCurve3(line.map(([x, y]) => v(x * w, y * h - 0.03, 0)));
    const n = 40;
    for (let i = 0; i < n; i++) {
      const [p, q] = [c.getPoint(i / n), c.getPoint((i + 1) / n)];
      soft(b, p.distanceTo(q) + 0.012, 0.06, d, (p.x + q.x) / 2, (p.y + q.y) / 2 - 0.03, 0, f, 0.02, 0, 0, Math.atan2(q.y - p.y, q.x - p.x));
    }
    for (const sz of [-1, 1]) {
      pipe(b, [[-w * 0.3, 0.02, sz * d * 0.36], [0, 0.02, sz * d * 0.36], [w * 0.34, 0.02, sz * d * 0.36]], 0.015, a);
      for (const [x, y] of [[-0.24, 0.42], [0.26, 0.5]]) rod(b, [x * w, 0.02, sz * d * 0.36], [x * w * 0.9, y * h - 0.04, sz * d * 0.36], 0.014, a);
    }
  },
});

const BENCHES: Record<string, Build> = {
  upholstered: (b, w, d, h, f, _c, a) => {
    soft(b, w, h * 0.55, d, 0, h * 0.28, 0, f, 0.03);
    soft(b, w + 0.01, h * 0.2, d + 0.01, 0, h * 0.8, 0, f, 0.05);
    for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.2) for (const z of [-d * 0.2, d * 0.2]) ball(b, 0.012, x, h, z, dark(), 1, 0.4, 1, 8);
    feet(b, w, d, h * 0.3, a, 0.02);
  },
  chest: (b, w, d, h, f, _c, a) => {
    // a wooden blanket chest: panels in a frame, an overhanging lid, a flat cushion
    const lid = h * 0.9;
    box(b, w - 0.04, lid - 0.06, d - 0.04, 0, 0.05, 0, f);
    box(b, w - 0.02, 0.06, d - 0.02, 0, 0, 0, f);
    const n = Math.max(2, Math.round(w / 0.45));
    for (let i = 0; i <= n; i++) box(b, 0.05, lid - 0.09, 0.02, -w / 2 + 0.045 + (i * (w - 0.09)) / n, 0.06, d / 2 - 0.015, f);
    for (const y of [0.06, lid - 0.08]) box(b, w - 0.04, 0.05, 0.018, 0, y, d / 2 - 0.015, f);
    soft(b, w, 0.03, d, 0, lid - 0.02, 0, f, 0.008);
    soft(b, w - 0.06, h - lid, d - 0.06, 0, lid, 0, mat(C.linen, { roughness: 1 }), 0.02);
    box(b, 0.05, 0.05, 0.01, 0, lid - 0.075, d / 2, a);
  },
  outdoor: (b, w, d, h, f, _c, a) => {
    // a box for garden cushions: horizontal boards, a sloping lid, a handle at each end
    const n = Math.max(4, Math.round(h / 0.11));
    const top = h * 0.93;
    for (let i = 0; i < n; i++) box(b, w - 0.03, top / n - 0.008, d - 0.04, 0, (i * top) / n, 0, f);
    box(b, w - 0.05, top, d - 0.06, 0, 0, 0, dark());
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) box(b, 0.04, top, 0.04, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.025), f);
      rod(b, [sx * (w / 2 + 0.012), h * 0.6, -0.08], [sx * (w / 2 + 0.012), h * 0.6, 0.08], 0.01, a);
    }
    soft(b, w + 0.02, 0.04, d + 0.02, 0, top - 0.005, 0, f, 0.012, 0.04);
  },
};
const bench: Build = looks("style", BENCHES);

const clothesRail: Build = (b, w, d, h, f, _c, a) => {
  // a steel frame on two feet, a shelf low down for shoes
  const r = 0.014;
  const x = w / 2 - 0.03;
  const y = h - 0.02;
  for (const sx of [-1, 1]) {
    rod(b, [sx * x, 0.03, 0], [sx * x, y, 0], r, f);
    rod(b, [sx * x, 0.03, -d / 2 + 0.02], [sx * x, 0.03, d / 2 - 0.02], r, f);
    for (const sz of [-1, 1]) ball(b, 0.024, sx * x, 0.024, sz * (d / 2 - 0.03), rubber());
  }
  rod(b, [-w / 2, y, 0], [w / 2, y, 0], r, f);
  for (let i = 0; i < 5; i++) box(b, w - 0.06, 0.014, d * 0.13, 0, 0.13, -d * 0.36 + i * d * 0.18, a);
  if (b.options.holds === "nothing") return;
  clothes(b, w - 0.16, y, 0, h * 0.62, d * 0.85);
  for (const [i, xx] of [-0.32, -0.22, 0.12, 0.24].entries()) soft(b, 0.09, 0.07, 0.25, xx * w, 0.144, 0, mat(["#3a3a3a", "#e8e4dc"][i >> 1]), 0.03);
};

/** A wardrobe in a corner, its door set across it. */
const wardrobeCorner: Build = (b, w, d, h, f, _c, a) => {
  const t = 0.58;
  const [x0, x1, z0, z1] = [-w / 2, w / 2, -d / 2, d / 2];
  const [cx, cz] = [Math.max(x0 + 0.2, x1 - Math.max(0.1, w - t)), Math.max(z0 + 0.2, z1 - Math.max(0.1, d - t))];
  // seen from above: back along two walls, the front corner cut off
  const top: [number, number][] = [[x0, z0], [x1, z0], [x1, cz], [cx, z1], [x0, z1]];
  const s = new THREE.Shape(top.map(([x, z]) => new THREE.Vector2(x, -z)));
  const slab = (y: number, th: number, m: M, k = 1) => b.batch(new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }).rotateX(-Math.PI / 2).scale(k, 1, k), m, matrix(0, y, 0));
  slab(0, 0.08, dark(), 0.97);
  slab(0.08, h - 0.08, f);
  // the door in the slanting front
  const [mx, mz] = [(x1 + cx) / 2, (cz + z1) / 2];
  const len = Math.hypot(x1 - cx, z1 - cz);
  const g = b.above(() => fronts(b, -len / 2 + 0.02, len - 0.04, 0.1, h - 0.13, 0, 1, f, 1, "bar", a));
  g.userData.above = false;
  g.rotation.y = Math.atan2(z1 - cz, x1 - cx);
  g.position.set(mx, 0, mz);
};

const alarmClock: Build = looks("style", {
  digital: drawn([0.2, 0.08, 0.09], (s, f) => {
    soft(s, 0.2, 0.085, 0.07, 0, 0, 0, f, 0.02);
    s.box(0.18, 0.062, 0.004, 0, 0.012, 0.035, mat("#101214", { roughness: 0.2 }));
    const on = screen("#ff6a3a");
    for (const x of [-0.06, -0.03, 0.03, 0.06]) for (const [dx, dy, tw, th] of [[-0.008, 0, 0.003, 0.034], [0.008, 0, 0.003, 0.034], [0, 0.031, 0.016, 0.003], [0, 0, 0.016, 0.003]]) box(s, tw, th, 0.002, x + dx, 0.026 + dy, 0.038, on);
    for (const y of [0.034, 0.05]) box(s, 0.004, 0.004, 0.002, 0, y, 0.038, on);
  }),
  bells: drawn([0.13, 0.07, 0.17], (s, f, a) => {
    zcyl(s, 0.06, 0.05, 0, 0.075, 0, f, 28);
    zcyl(s, 0.052, 0.004, 0, 0.075, 0.026, pale(), 28);
    ring(s, 0.056, 0.005, 0, 0.075, 0.026, a);
    for (let i = 0; i < 12; i++) box(s, 0.003, 0.008, 0.002, Math.sin((i * Math.PI) / 6) * 0.044, 0.071 + Math.cos((i * Math.PI) / 6) * 0.044, 0.029, dark());
    rod(s, [0, 0.075, 0.031], [-0.018, 0.093, 0.031], 0.002, dark(), 5);
    rod(s, [0, 0.075, 0.031], [0.03, 0.09, 0.031], 0.0015, dark(), 5);
    for (const sx of [-1, 1]) {
      ball(s, 0.026, sx * 0.032, 0.14, 0, a, 1, 0.7, 1);
      rod(s, [sx * 0.03, 0.03, 0], [sx * 0.045, 0.005, 0.01], 0.005, a);
    }
    rod(s, [0, 0.13, 0], [0, 0.155, 0], 0.003, a);
    ball(s, 0.008, 0, 0.158, 0, a);
  }),
  sunrise: drawn([0.18, 0.12, 0.19], (s, f) => {
    // a light that rises like the sun: a round glowing face on a small foot, the time in it
    zcyl(s, 0.09, 0.05, 0, 0.1, -0.01, f, 32);
    zcyl(s, 0.08, 0.02, 0, 0.1, 0.02, lit("#ffe0b0"), 32, 0.074);
    rod(s, [0, 0.1, 0.0315], [0, 0.145, 0.0315], 0.0022, mat("#8a5a2c"), 5);
    rod(s, [0, 0.1, 0.0315], [-0.022, 0.082, 0.0315], 0.0028, mat("#8a5a2c"), 5);
    soft(s, 0.12, 0.02, 0.1, 0, 0, 0, f, 0.008);
  }),
});

/** A springy armchair: frames of bent wood, open at the back, a high cushion hung between them. */
const bentwood: Build = drawn([0.68, 0.82, 1.0], (s, f, a) => {
  type YZ = [number, number][];
  // a band along a curve in the side view, `w` wide across it
  const band = (line: YZ, n: number, x: number, bw: number, t: number, m: M, r = 0) => {
    const c = new THREE.CatmullRomCurve3(line.map(([z, y]) => v(0, y, z)), false, "centripetal");
    for (let i = 0; i < n; i++) {
      const [p, q] = [c.getPointAt(i / n), c.getPointAt((i + 1) / n)];
      const [len, tilt] = [p.distanceTo(q) + t * 0.3, -Math.atan2(q.y - p.y, q.z - p.z)];
      const at = [x, (p.y + q.y) / 2 - t / 2, (p.z + q.z) / 2] as const;
      if (r) soft(s, bw, t, len, ...at, m, r, tilt);
      else box(s, bw, t, len, ...at, m, tilt);
    }
  };
  for (const sx of [-1, 1]) {
    band([[-0.4, 0.012], [0.2, 0.012], [0.36, 0.06], [0.385, 0.2], [0.35, 0.42], [0.24, 0.535], [0.05, 0.545], [-0.22, 0.5]], 34, sx * 0.31, 0.05, 0.022, f);
    band([[0.3, 0.36], [0.05, 0.31], [-0.12, 0.34], [-0.26, 0.62], [-0.385, 0.96]], 24, sx * 0.255, 0.04, 0.02, f);
  }
  for (const [y, z] of [[0.35, 0.27], [0.31, -0.02], [0.012, -0.36], [0.9, -0.36]]) box(s, y < 0.1 ? 0.62 : 0.5, 0.02, 0.045, 0, y - 0.01, z, f);
  band([[0.36, 0.415], [0.2, 0.41], [0.0, 0.375], [-0.1, 0.4], [-0.21, 0.62], [-0.34, 0.965]], 13, 0, 0.53, 0.085, a, 0.035);
  soft(s, 0.44, 0.15, 0.09, 0, 0.8, -0.225, a, 0.04, -0.36);
});

/** Plain wooden shelving: ladders for uprights, boards between them, a cross of wire at the back. */
const woodShelving: Build = (b, w, d, h, f) => {
  const n = Math.max(1, Math.round(w / 0.87));
  const t = 0.032;
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + t / 2 + (i * (w - t)) / n;
    for (const sz of [-1, 1]) box(b, t, h, 0.044, x, 0, sz * (d / 2 - 0.022), f);
    const rungs = Math.max(3, Math.round(h / 0.4));
    for (let k = 0; k <= rungs; k++) box(b, 0.018, 0.044, d - 0.08, x, 0.06 + (k * (h - 0.16)) / rungs, 0, f);
  }
  const rows = Math.max(2, Math.round(h / 0.36));
  const rand = random(15);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + t / 2 + ((i + 0.5) * (w - t)) / n;
    const len = (w - t) / n - t;
    for (let r = 0; r < rows; r++) {
      const y = 0.1 + (r * (h - 0.16)) / (rows - 1);
      box(b, len, 0.02, d - 0.02, x, y, 0, f);
      if (r === rows - 1) continue;
      const room = (h - 0.16) / (rows - 1) - 0.05;
      if ((r + i) % 3 === 0) for (const s of [-1, 1]) soft(b, len * 0.42, Math.min(0.2, room), d * 0.8, x + s * len * 0.24, y + 0.02, 0, mat(s < 0 ? "#b9a582" : "#8d9299", { roughness: 1 }), 0.015);
      else for (let q = x - len * 0.45; q < x + len * (0.1 + rand() * 0.3); ) {
        const bw = 0.018 + rand() * 0.03;
        box(b, bw, Math.min(room, 0.18 + rand() * 0.1), d * 0.7, q + bw / 2, y + 0.02, 0, mat(C.book[Math.floor(rand() * C.book.length)]));
        q += bw + 0.002;
      }
    }
    for (const s of [-1, 1]) rod(b, [x - (s * len) / 2, h * 0.3, back(d) + 0.004], [x + (s * len) / 2, h * 0.8, back(d) + 0.004], 0.003, steel(), 5);
  }
};

// ----- dining -----

const benchBack: Build = (b, w, d, h, f) => {
  const seat = h * 0.53;
  soft(b, w, 0.07, d - 0.06, 0, seat - 0.07, 0.03, f, 0.03);
  soft(b, w, h - seat - 0.02, 0.08, 0, seat + 0.02, back(d) + 0.06, f, 0.03, -0.08);
  feet(b, w, d - 0.04, seat - 0.06, f, 0.022);
};
/** A bench round a corner, its back along the two walls. */
const benchCorner: Build = (b, w, d, h, f) => {
  const seat = h * 0.53;
  const s = Math.min(0.5, d * 0.45, w * 0.45);
  const cushion = mat("#8d8478", { roughness: 1 });
  const run = (len: number, x: number, z: number, along: "x" | "z") => {
    const [lw, ld] = along === "x" ? [len, s] : [s, len];
    box(b, lw, seat - 0.08, ld - 0.02, x, 0, z, f);
    box(b, lw + 0.004, 0.03, ld + 0.01, x, seat - 0.08, z, f);
    soft(b, lw - 0.03, 0.05, ld - 0.03, x, seat - 0.05, z, cushion, 0.02);
  };
  run(w, 0, back(d) + s / 2, "x");
  run(d - s, -w / 2 + s / 2, back(d) + s + (d - s) / 2, "z");
  soft(b, w, h - seat, 0.06, 0, seat, back(d) + 0.03, f, 0.015);
  soft(b, 0.06, h - seat, d, -w / 2 + 0.03, seat, 0, f, 0.015);
  soft(b, w - s * 0.4, h * 0.3, 0.07, s * 0.2, seat + 0.06, back(d) + 0.09, cushion, 0.03);
  soft(b, 0.07, h * 0.3, d - s * 0.4, -w / 2 + 0.09, seat + 0.06, s * 0.2, cushion, 0.03);
};

const barTable: Build = looks("style", {
  pedestal: (b, w, d, h, f, _c, a) => {
    const r = Math.min(w, d) / 2;
    b.batch(new THREE.CylinderGeometry(r, r, 0.035, 40).scale(w / (2 * r), 1, d / (2 * r)), f, matrix(0, h - 0.0175, 0));
    cyl(b, 0.035, 0.035, h - 0.05, 0, 0.015, 0, a);
    turned(b, [[0, 0], [r * 0.7, 0], [r * 0.7, 0.012], [0.05, 0.04], [0, 0.04]], 0, 0, 0, a, 36);
    flatRing(b, r * 0.55, 0.01, 0, h * 0.28, 0, a);
    for (let i = 0; i < 4; i++) rod(b, [0, h * 0.28, 0], [Math.cos((i * Math.PI) / 2) * r * 0.55, h * 0.28, Math.sin((i * Math.PI) / 2) * r * 0.55], 0.007, a);
  },
  frame: (b, w, d, h, f, _c, a) => {
    soft(b, w, 0.045, d, 0, h - 0.045, 0, f, 0.008);
    const [x, z, t] = [w / 2 - 0.06, d / 2 - 0.05, 0.035];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) box(b, t, h - 0.045, t, sx * x, 0, sz * z, a);
      for (const y of [0.2, h - 0.08]) box(b, t, t, 2 * z, sx * x, y, 0, a);
    }
    box(b, 2 * x, t, t, 0, 0.2, 0, a);
    box(b, 2 * x, t, t, 0, h - 0.08, 0, a);
  },
  // a breakfast bar: a top held by the wall, one leg at its free end
  wall: (b, w, d, h, f, _c, a) => {
    soft(b, w, 0.045, d, 0, h - 0.045, 0, f, 0.008);
    for (const sx of [-1, 1]) {
      box(b, 0.04, 0.03, d - 0.08, sx * (w / 2 - 0.12), h - 0.075, -0.03, a);
      box(b, 0.04, h - 0.05, 0.03, sx * (w / 2 - 0.12), 0, d / 2 - 0.06, a);
      box(b, 0.05, 0.14, 0.012, sx * (w / 2 - 0.12), h - 0.185, back(d) + 0.006, a);
    }
  },
});

/** A table (or desk) that folds down from the wall. */
const foldingTable: Build = (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const open = b.options.fold !== "closed";
  const t = 0.028;
  box(b, w, 0.09, 0.03, 0, h - 0.09 - t, zb + 0.015, f);
  if (open) {
    soft(b, w, t, d - 0.03, 0, h - t, 0.015, f, 0.006);
    for (const sx of [-1, 1]) {
      const x = sx * (w / 2 - 0.12);
      box(b, 0.022, h - t, 0.022, x, 0, zb + 0.011, a);
      box(b, 0.022, 0.022, d * 0.7, x, h - t - 0.022, zb + d * 0.35, a);
      rod(b, [x, 0.03, zb + 0.02], [x, h - t - 0.02, zb + d * 0.65], 0.011, a);
    }
  } else {
    // the leaf hangs down flat
    const leaf = Math.min(h - 0.1, 0.5);
    soft(b, w, leaf, t, 0, h - leaf, zb + 0.047, f, 0.006);
    for (const sx of [-1, 1]) zcyl(b, 0.012, 0.03, sx * (w / 2 - 0.15), h - t / 2, zb + 0.03, a, 12);
  }
};

// ----- kitchen -----

const fridgeRetro: Build = (b, w, d, h, f) => {
  // round shoulders, a chrome handle, the freezer's door above
  const legs = 0.05;
  const body = h - legs;
  soft(b, w, body, d - 0.07, 0, legs, -0.035, f, 0.09);
  const split = legs + body * 0.7;
  const zd = d / 2 - 0.045;
  soft(b, w - 0.01, split - legs - 0.012, 0.09, 0, legs + 0.005, zd, f, 0.045);
  soft(b, w - 0.01, legs + body - split - 0.012, 0.09, 0, split + 0.005, zd, f, 0.045);
  const chrome = mat(C.chrome, { metalness: 0.8, roughness: 0.2 });
  for (const [y, l] of [[split - 0.32, 0.24], [split + 0.07, 0.2]]) {
    soft(b, 0.03, l, 0.02, -w / 2 + 0.07, y, d / 2 + 0.022, chrome, 0.01);
    for (const yy of [y + 0.02, y + l - 0.04]) box(b, 0.018, 0.018, 0.03, -w / 2 + 0.07, yy, d / 2 + 0.008, chrome);
  }
  box(b, w * 0.3, 0.02, 0.006, w * 0.08, legs + body * 0.88, d / 2 + 0.001, chrome);
  for (const sx of [-1, 1]) for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) cyl(b, 0.02, 0.016, legs + 0.03, sx * (w / 2 - 0.09), 0, z, chrome);
};
/** Two doors over a wide freezer drawer. */
const fridgeFrench: Build = (b, w, d, h, f) => {
  const dz = d / 2 - 0.02;
  box(b, w, h - 0.03, d - 0.08, 0, 0.03, -0.04, dark());
  box(b, w - 0.06, 0.03, d - 0.12, 0, 0, -0.04, dark());
  const cut = h * 0.36;
  const bar = steel();
  for (const sx of [-1, 1]) {
    soft(b, w / 2 - 0.004, h - cut - 0.006, 0.07, sx * (w / 4), cut + 0.006, dz - 0.03, f, 0.012);
    soft(b, 0.022, (h - cut) * 0.6, 0.022, sx * 0.035, cut + (h - cut) * 0.12, dz + 0.04, bar, 0.008);
    for (const t of [0.15, 0.68]) box(b, 0.014, 0.014, 0.04, sx * 0.035, cut + (h - cut) * t, dz + 0.022, bar);
  }
  for (const [y, hh] of [[0.03, cut * 0.45], [0.03 + cut * 0.45 + 0.006, cut * 0.55 - 0.036]]) {
    soft(b, w - 0.004, hh, 0.07, 0, y, dz - 0.03, f, 0.012);
    soft(b, w * 0.7, 0.022, 0.022, 0, y + hh - 0.06, dz + 0.04, bar, 0.008);
    for (const sx of [-1, 1]) box(b, 0.014, 0.014, 0.04, sx * w * 0.32, y + hh - 0.056, dz + 0.022, bar);
  }
  // the water dispenser in the left door
  box(b, w * 0.17, h * 0.17, 0.004, -w * 0.27, cut + (h - cut) * 0.3, dz + 0.006, mat("#17191c", { roughness: 0.2 }));
  box(b, w * 0.1, 0.012, 0.003, -w * 0.27, cut + (h - cut) * 0.3 + h * 0.14, dz + 0.009, screen());
};

const applianceBase = (s: Builder, f: M, r: number, h: number) => {
  turned(s, [[0, 0], [r, 0], [r, h * 0.7], [r * 0.8, h], [0, h]], 0, 0, 0, f);
  zcyl(s, 0.014, 0.012, 0, h * 0.45, r - 0.002, steel(), 16);
};
/** Small machines for the worktop. */
const APPLIANCES: Record<string, Build> = {
  blender: drawn([0.18, 0.18, 0.42], (s, f) => {
    applianceBase(s, f, 0.085, 0.13);
    turned(s, [[0, 0.13], [0.05, 0.13], [0.075, 0.36], [0.07, 0.36], [0.045, 0.145], [0, 0.145]], 0, 0, 0, clear());
    cyl(s, 0.06, 0.05, 0.11, 0, 0.146, 0, mat("#d8697a", { roughness: 0.4 }));
    turned(s, [[0, 0.355], [0.078, 0.355], [0.078, 0.38], [0.03, 0.385], [0.03, 0.42], [0, 0.42]], 0, 0, 0, dark());
    pipe(s, [[0.07, 0.33, 0], [0.09, 0.31, 0], [0.088, 0.2, 0], [0.055, 0.17, 0]], 0.009, dark());
  }),
  rice_cooker: drawn([0.3, 0.3, 0.26], (s, f) => {
    turned(s, [[0, 0], [0.12, 0], [0.145, 0.04], [0.145, 0.17], [0.13, 0.22], [0.06, 0.245], [0, 0.245]], 0, 0, 0, f, 36);
    flatRing(s, 0.145, 0.004, 0, 0.17, 0, steel(), 36);
    soft(s, 0.08, 0.018, 0.03, 0, 0.242, 0, dark(), 0.008);
    soft(s, 0.1, 0.07, 0.02, 0, 0.06, 0.138, dark(), 0.008);
    box(s, 0.05, 0.022, 0.003, 0, 0.095, 0.149, screen("#3fd27a"));
    for (const sx of [-1, 1]) soft(s, 0.02, 0.02, 0.07, sx * 0.147, 0.13, 0, dark(), 0.008);
  }),
  soda_maker: drawn([0.14, 0.24, 0.43], (s, f) => {
    soft(s, 0.13, 0.03, 0.24, 0, 0, 0, f, 0.012);
    soft(s, 0.12, 0.42, 0.09, 0, 0.01, -0.07, f, 0.03);
    soft(s, 0.12, 0.1, 0.2, 0, 0.32, 0, f, 0.03);
    soft(s, 0.05, 0.012, 0.05, 0, 0.418, 0.05, dark(), 0.005);
    turned(s, [[0, 0.03], [0.04, 0.03], [0.042, 0.2], [0.018, 0.27], [0.016, 0.32], [0, 0.32]], 0, 0, 0.05, clear());
    cyl(s, 0.037, 0.037, 0.15, 0, 0.035, 0.05, mat("#a9d3e6", { transparent: true, opacity: 0.6 }));
  }),
  popcorn: drawn([0.3, 0.26, 0.42], (s, f) => {
    // a little cart-style machine: glass round the kettle, popcorn at the bottom, a striped roof
    soft(s, 0.3, 0.08, 0.26, 0, 0, 0, f, 0.01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(s, 0.012, 0.25, 0.012, sx * 0.135, 0.08, sz * 0.115, f);
    box(s, 0.27, 0.25, 0.23, 0, 0.08, 0, clear());
    const rand = random(3);
    for (let i = 0; i < 70; i++) ball(s, 0.013, (rand() - 0.5) * 0.24, 0.09 + rand() * 0.055, (rand() - 0.5) * 0.2, mat("#f6e7b4", { roughness: 1 }), 1, 1, 1, 6);
    turned(s, [[0, 0.22], [0.045, 0.22], [0.055, 0.28], [0, 0.28]], 0, 0, 0, steel());
    for (let i = 0; i < 6; i++) box(s, 0.052, 0.05, 0.28, -0.13 + i * 0.052, 0.33, 0, i % 2 ? pale() : f);
    soft(s, 0.24, 0.035, 0.2, 0, 0.38, 0, f, 0.012);
  }),
};

const waterCooler: Build = drawn([0.32, 0.32, 1.3], (s, f) => {
  soft(s, 0.32, 0.95, 0.32, 0, 0, 0, f, 0.02);
  box(s, 0.24, 0.22, 0.006, 0, 0.62, 0.158, dark());
  for (const [x, c] of [[-0.05, "#3f8fe0"], [0.05, "#d9443a"]] as const) {
    soft(s, 0.035, 0.04, 0.05, x, 0.78, 0.17, pale(), 0.008);
    box(s, 0.028, 0.012, 0.02, x, 0.82, 0.18, mat(c));
  }
  soft(s, 0.22, 0.015, 0.09, 0, 0.62, 0.17, steel(), 0.005);
  const water = mat("#7db8dc", { transparent: true, opacity: 0.55, roughness: 0.1 });
  turned(s, [[0, 0.95], [0.06, 0.95], [0.07, 0.99], [0.135, 1.04], [0.135, 1.12], [0.128, 1.13], [0.135, 1.14], [0.135, 1.26], [0.11, 1.3], [0, 1.3]], 0, 0, 0, water, 32);
});

/** A rail (or rack) on the wall above the worktop, and what hangs or stands on it. */
const kitchenRail = (own?: string): Build => (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const holds = own ?? b.options.holds ?? "utensils";
  const n = Math.max(2, Math.floor(w / 0.12));
  const X = (i: number) => -w / 2 + ((i + 0.5) * w) / n;
  if (holds === "knives") {
    const y = h * 0.62;
    soft(b, w, 0.05, 0.02, 0, y, zb + 0.01, f, 0.004);
    for (let i = 0; i < n; i++) {
      const l = h * (0.4 + 0.18 * ((i * 7) % 3) * 0.5);
      plate(b, [[-0.014, 0], [0.014, 0], [0.014, l * 0.75], [-0.012, l]], 0.003, X(i), y + 0.02, zb + 0.023, steel());
      soft(b, 0.022, h * 0.32, 0.018, X(i), y + 0.02 - h * 0.32, zb + 0.025, dark(), 0.006);
    }
    return;
  }
  if (holds === "spices") {
    const rows = Math.max(1, Math.round(h / 0.16));
    const jars = ["#b5523b", "#d9a53a", "#6b8a4a", "#8a5a3a", "#d8c9a0"];
    box(b, w, h, 0.01, 0, 0, zb + 0.005, f);
    for (const sx of [-1, 1]) box(b, 0.014, h, d, sx * (w / 2 - 0.007), 0, 0, f);
    for (let r = 0; r < rows; r++) {
      const y = (r * h) / rows;
      box(b, w, 0.012, d, 0, y, 0, f);
      rod(b, [-w / 2, y + 0.045, d / 2 - 0.006], [w / 2, y + 0.045, d / 2 - 0.006], 0.003, a);
      const m = Math.max(3, Math.floor(w / 0.062));
      for (let i = 0; i < m; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / m;
        cyl(b, 0.022, 0.022, 0.07, x, y + 0.012, 0.004, mat(jars[(i * 3 + r) % jars.length], { roughness: 0.4 }), 12);
        cyl(b, 0.021, 0.021, 0.014, x, y + 0.082, 0.004, dark(), 12);
      }
    }
    return;
  }
  const y = h - 0.03;
  const zr = zb + Math.min(0.05, d * 0.5);
  rod(b, [-w / 2, y, zr], [w / 2, y, zr], 0.008, f);
  for (const sx of [-1, 1]) rod(b, [sx * (w / 2 - 0.06), y, zb], [sx * (w / 2 - 0.06), y, zr], 0.007, f);
  if (holds === "pots") {
    const m = Math.max(2, Math.floor(w / 0.24));
    for (let i = 0; i < m; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / m;
      const r = Math.min(0.105, h * 0.24) * (1 - (i % 3) * 0.12);
      const c = y - 0.05 - h * 0.36 - r * 0.6;
      const pan = i % 2 ? a : dark();
      rod(b, [x, y - 0.02, zr + 0.012], [x, c + r, zr + 0.012], 0.009, pan);
      b.batch(new THREE.CylinderGeometry(r, r * 0.86, 0.045, 28).rotateX(-Math.PI / 2), pan, matrix(x, c, zr + 0.02));
      ring(b, r * 0.99, 0.003, x, c, zr + 0.042, steel());
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const [x, l, m] = [X(i), h * (0.5 + 0.1 * (i % 3)), i % 2 ? a : steel()];
    rod(b, [x, y - 0.015, zr + 0.01], [x, y - l, zr + 0.01], 0.005, m);
    if (i % 3 === 0) ball(b, 0.032, x, y - l - 0.02, zr + 0.012, m, 1, 1.1, 0.45);
    else if (i % 3 === 1) soft(b, 0.06, 0.085, 0.006, x, y - l - 0.075, zr + 0.01, m, 0.003);
    else for (let k = 0; k < 6; k++) ring(b, 0.018 + 0.002 * k, 0.0012, x, y - l - 0.02, zr + 0.01, m, 12);
  }
};

/** Bins behind each other's lids: one body, a coloured lid per kind of waste. */
const sortingBin: Build = (b, w, d, h, f) => {
  const n = Math.max(2, Math.round(w / 0.22));
  const lids = ["#6f7479", "#3f78b5", "#e0b23a", "#5f8f52", "#a5533f"];
  soft(b, w, h * 0.9, d, 0, 0, 0, f, 0.02);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    soft(b, w / n - 0.012, h * 0.1, d - 0.01, x, h * 0.9, 0, mat(lids[i % lids.length]), 0.02);
    box(b, 0.003, h * 0.84, 0.003, -w / 2 + (i * w) / n, 0.03, d / 2, dark());
    soft(b, 0.07, 0.015, 0.04, x, 0.02, d / 2 + 0.015, dark(), 0.005);
    soft(b, 0.05, 0.05, 0.003, x, h * 0.6, d / 2 + 0.001, mat(lids[i % lids.length]), 0.001);
  }
};

// ----- media -----

const projectorTable: Build = (b, w, d, h, f) => {
  const short = b.options.throw === "ultra_short";
  soft(b, w, h - 0.015, d, 0, 0.012, 0, f, Math.min(0.03, h * 0.3));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(b, 0.012, 0.012, 0.014, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), rubber(), 10);
  if (short) {
    // it stands right under its picture: the light leaves through a slot in the top, to the wall behind
    soft(b, w * 0.42, 0.006, d * 0.3, 0, h - 0.004, -d * 0.18, dark(), 0.002);
    b.add(new THREE.SphereGeometry(d * 0.09, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.4, 0.4, 1), screenMat(), 0, h - 0.003, -d * 0.2);
    for (let i = 0; i < 26; i++) box(b, 0.004, h * 0.5, 0.004, -w * 0.45 + (i * w * 0.9) / 25, h * 0.22, d / 2, dark());
  } else {
    zcyl(b, h * 0.36, 0.02, -w * 0.22, h * 0.52, d / 2, dark(), 28);
    b.add(new THREE.SphereGeometry(h * 0.27, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.4), screenMat(), -w * 0.22, h * 0.52, d / 2 + 0.009);
    for (let i = 0; i < 6; i++) box(b, w * 0.3, 0.004, 0.003, w * 0.22, h * (0.3 + i * 0.08), d / 2, dark());
    for (let i = 0; i < 4; i++) cyl(b, 0.007, 0.007, 0.004, w * (0.05 + i * 0.08), h - 0.003, 0, dark(), 10);
  }
};

/** A loudspeaker's drivers in a front at z: a cone that moves with the music, and a tweeter. */
function driver(b: Builder, x: number, y: number, r: number, z: number, moving = true) {
  zcyl(b, r * 1.1, 0.004, x, y, z + 0.001, steel(), 28);
  const draw = () => {
    b.add(new THREE.TorusGeometry(r * 0.86, r * 0.09, 6, 28), rubber(), x, y, z + 0.004);
    b.add(new THREE.CircleGeometry(r * 0.82, 28), mat("#2a2c30", { roughness: 0.8 }), x, y, z + 0.0035);
    b.add(new THREE.SphereGeometry(r * 0.3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.45), mat("#8d9299"), x, y, z + 0.0036);
  };
  if (moving) b.pulser(x, y, z, draw);
  else draw();
}
const speakerStand: Build = (b, w, d, h, f) => {
  const bh = Math.min(0.32, h * 0.32);
  soft(b, w, 0.02, d, 0, 0, 0, dark(), 0.006);
  cyl(b, 0.022, 0.022, h - bh - 0.03, 0, 0.015, 0, dark());
  box(b, w * 0.7, 0.012, d * 0.7, 0, h - bh - 0.016, 0, dark());
  const [bw, bd] = [w * 0.8, d * 0.85];
  soft(b, bw, bh, bd, 0, h - bh, 0, f, 0.008);
  driver(b, 0, h - bh * 0.63, bw * 0.36, bd / 2);
  driver(b, 0, h - bh * 0.22, bw * 0.16, bd / 2, false);
};
const speakerCentre: Build = (b, w, d, h, f) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.008);
  const r = Math.min(h * 0.38, w * 0.16);
  for (const sx of [-1, 1]) driver(b, sx * w * 0.32, h / 2, r, d / 2);
  driver(b, 0, h * 0.62, r * 0.45, d / 2, false);
  box(b, w * 0.12, 0.008, 0.003, 0, h * 0.2, d / 2, steel());
};

/** A rack for hi-fi: separates, records or consoles on its shelves. */
const hifiRack: Build = (b, w, d, h, f, _c, a) => {
  const holds = b.options.holds ?? "hifi";
  const n = Math.max(2, Math.round(h / 0.32));
  const t = 0.022;
  const gap = (h - t) / n;
  for (let i = 0; i <= n; i++) box(b, w, t, d, 0, Math.min(h - t, i * gap + (i ? 0 : 0.03)), 0, f);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(b, 0.014, 0.014, h, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), a, 10);
  const rand = random(17);
  for (let i = 0; i < n; i++) {
    const y = i * gap + t + (i ? 0 : 0.03);
    const room = gap - t - (i ? 0 : 0.03);
    if (holds === "records" && !(i === n - 1 && n > 2)) {
      for (let x = -w / 2 + 0.05; x < w / 2 - 0.05; x += 0.006 + rand() * 0.004) box(b, 0.004, Math.min(0.3, room - 0.015), Math.min(0.3, d - 0.04), x, y, 0, mat(C.book[Math.floor(rand() * C.book.length)]));
    } else if (holds === "consoles") {
      const kinds: [number, number, M][] = [[0.3, 0.06, dark()], [0.15, 0.2, pale()], [0.26, 0.05, mat("#8d9299")]];
      const [cw, ch, m] = kinds[i % 3];
      soft(b, Math.min(cw, w * 0.6), Math.min(ch, room * 0.8), d * 0.6, -w * 0.1, y, 0, m, 0.012);
      box(b, 0.03, 0.004, 0.003, -w * 0.1, y + 0.02, d * 0.3, screen());
      // a controller beside it
      soft(b, 0.09, 0.025, 0.05, w * 0.3, y, d * 0.1, i % 2 ? dark() : pale(), 0.012);
    } else {
      const ch = Math.min(0.12, room * 0.6);
      soft(b, Math.min(0.43, w - 0.1), ch, d * 0.8, 0, y + 0.012, 0, i % 2 ? steel() : dark(), 0.004);
      zcyl(b, ch * 0.24, 0.02, w * 0.2, y + 0.012 + ch / 2, d * 0.41, steel());
      box(b, w * 0.28, ch * 0.34, 0.003, -w * 0.1, y + 0.012 + ch * 0.4, d * 0.4, i % 2 ? dark() : screen("#7fc4e8"));
    }
  }
};

// ----- children -----

const toyShelf: Build = (b, w, d, h, f) => {
  const books = b.options.holds === "books";
  for (const sx of [-1, 1]) plate(b, [[-d / 2, 0], [d / 2, 0], [d / 2, h * 0.3], [-d * 0.1, h], [-d / 2, h]], 0.02, sx * (w / 2 - 0.01), 0, 0, f, -Math.PI / 2);
  box(b, w - 0.02, h, 0.012, 0, 0, back(d) + 0.006, f);
  const rows = Math.max(2, Math.round(h / 0.32));
  const cols = Math.max(2, Math.round(w / 0.3));
  const cw = (w - 0.05) / cols;
  for (let r = 0; r < rows; r++) {
    const y = 0.04 + (r * (h - 0.1)) / rows;
    const z = d / 2 - 0.02 - (y / h) * d * 0.55;
    const deep = z - back(d);
    if (books) {
      // picture books showing their covers, a lath holding them
      box(b, w - 0.04, 0.014, Math.min(0.09, deep), 0, y, z - 0.045, f);
      box(b, w - 0.04, 0.05, 0.012, 0, y + 0.02, z, f);
      for (let c = 0; c < cols; c++) {
        const m = mat(TOYS[(c + r * 2) % TOYS.length]);
        box(b, cw * 0.7, Math.min(0.26, h / rows - 0.05), 0.012, -w / 2 + 0.025 + cw * (c + 0.5), y + 0.014, z - 0.04, m, -0.18);
        box(b, cw * 0.4, 0.05, 0.004, -w / 2 + 0.025 + cw * (c + 0.5), y + 0.12, z - 0.045, pale(), -0.18);
      }
    } else {
      rod(b, [-w / 2, y + 0.02, z - 0.03], [w / 2, y + 0.02, z - 0.03], 0.008, wood());
      for (let c = 0; c < cols; c++) {
        const m = mat(TOYS[(c + r * 2) % TOYS.length], { roughness: 0.6 });
        const [x, bh, bd] = [-w / 2 + 0.025 + cw * (c + 0.5), Math.min(0.14, (h / rows) * 0.45), Math.min(0.28, deep - 0.02)];
        box(b, cw - 0.03, 0.01, bd, x, y + 0.03, z - bd / 2, m, 0.16);
        for (const s of [-1, 1]) box(b, 0.008, bh, bd, x + s * (cw / 2 - 0.018), y + 0.03, z - bd / 2, m, 0.16);
        box(b, cw - 0.03, bh, 0.008, x, y + 0.008, z, m, 0.16);
        for (let k = 0; k < 3; k++) ball(b, 0.035, x + (k - 1) * cw * 0.2, y + 0.03 + bh * 0.7, z - bd * 0.45, mat(TOYS[(c + r + k + 1) % TOYS.length]), 1, 1, 1, 10);
      }
    }
  }
};

const ballPit: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  const [kx, kz] = [w / (2 * r), d / (2 * r)];
  const t = Math.min(0.1, r * 0.18);
  b.batch(new THREE.LatheGeometry([[r - t, 0.02], [r, 0.02], [r, h - 0.03], [r - 0.03, h], [r - t + 0.03, h], [r - t, h - 0.03], [r - t, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 40).scale(kx, 1, kz), f);
  b.batch(new THREE.CylinderGeometry(r - 0.02, r - 0.02, 0.04, 40).scale(kx, 1, kz), f, matrix(0, 0.02, 0));
  const inner = r - t;
  b.batch(new THREE.CylinderGeometry(inner, inner, h * 0.5, 32).scale(kx, 1, kz), mat("#dfe6ea"), matrix(0, h * 0.27, 0));
  const rand = random(9);
  const colours = [mat("#f2f2f0"), mat("#9fc6dd"), mat("#f0b9c0"), mat("#c9ccd1")];
  const br = 0.035;
  for (let i = 0; i < Math.min(420, Math.round((inner * inner) / (br * br) * 1.1)); i++) {
    const [q, s] = [Math.sqrt(rand()) * (inner - br), rand() * Math.PI * 2];
    ball(b, br, Math.cos(s) * q * kx, h * 0.52 + rand() * 0.05, Math.sin(s) * q * kz, colours[i % 4], 1, 1, 1, 8);
  }
};

const babyMonitor: Build = looks("unit", {
  camera: drawn([0.09, 0.09, 0.13], (s, f) => {
    turned(s, [[0, 0], [0.042, 0], [0.042, 0.012], [0.02, 0.025], [0.016, 0.045], [0, 0.045]], 0, 0, 0, f);
    ball(s, 0.042, 0, 0.082, 0, f, 1, 1, 0.95, 24);
    zcyl(s, 0.024, 0.01, 0, 0.085, 0.038, dark());
    zcyl(s, 0.01, 0.004, 0, 0.085, 0.044, mat("#4a6a8a", { roughness: 0.1 }));
    for (const sx of [-1, 1]) ball(s, 0.013, sx * 0.028, 0.12, 0, f);
  }),
  parent: drawn([0.09, 0.05, 0.16], (s, f) => {
    soft(s, 0.085, 0.13, 0.025, 0, 0.002, 0, f, 0.012, -0.16);
    s.box(0.066, 0.055, 0.004, 0, 0.062, 0.0085, screenMat())!.rotation.x = -0.16;
    for (let i = 0; i < 3; i++) zcyl(s, 0.005, 0.003, -0.02 + i * 0.02, 0.035, 0.018, dark(), 10);
    rod(s, [0.03, 0.125, -0.01], [0.03, 0.16, -0.016], 0.005, dark());
  }),
});

const CLIMBING: Record<string, Build> = {
  triangle: (b, w, d, h, f) => {
    // a Pikler triangle: two ladders leaning on each other
    const n = Math.max(4, Math.round(h / 0.14));
    for (const s of [-1, 1]) {
      for (const sx of [-1, 1]) box(b, 0.022, Math.hypot(h, d / 2) - 0.02, 0.05, sx * (w / 2 - 0.011), h / 2 - Math.hypot(h, d / 2) / 2 + 0.01, (s * d) / 4, f, -s * Math.atan2(d / 2, h));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.4) / n;
        rod(b, [-w / 2 + 0.01, t * h, (s * d * (1 - t)) / 2], [w / 2 - 0.01, t * h, (s * d * (1 - t)) / 2], 0.014, mat(TOYS[i % TOYS.length]), 12);
      }
    }
    rod(b, [-w / 2, h - 0.03, 0], [w / 2, h - 0.03, 0], 0.016, f, 12);
  },
  climbing_wall: (b, w, d, h, f) => {
    // its holds, the mat in front
    const zb = back(d);
    box(b, w, h - 0.02, 0.03, 0, 0.02, zb + 0.03, f);
    const rand = random(12);
    for (let i = 0; i < Math.round(w * h * 11); i++) ball(b, 0.04 + rand() * 0.015, (rand() - 0.5) * (w - 0.15), 0.25 + rand() * (h - 0.35), zb + 0.05, mat(TOYS[i % TOYS.length], { roughness: 0.8 }), 1.2, 0.8, 0.8, 8);
    soft(b, w, 0.08, d - 0.1, 0, 0, 0.05, mat("#4d6a88", { roughness: 0.9 }), 0.02);
  },
};

const playpen: Build = (b, w, d, h, f) => {
  soft(b, w - 0.06, 0.04, d - 0.06, 0, 0, 0, mat("#e3ddd0", { roughness: 1 }), 0.015);
  const run = (len: number, x: number, z: number, along: boolean) => {
    const n = Math.max(3, Math.round(len / 0.09));
    const at = (i: number): [number, number] => (along ? [x - len / 2 + (i * len) / n, z] : [x, z - len / 2 + (i * len) / n]);
    for (const y of [0.02, h - 0.045]) soft(b, along ? len : 0.035, 0.045, along ? 0.035 : len, x, y, z, f, 0.012);
    for (let i = 1; i < n; i++) cyl(b, 0.008, 0.008, h - 0.08, at(i)[0], 0.05, at(i)[1], f, 8);
  };
  for (const s of [-1, 1]) {
    run(w - 0.02, 0, s * (d / 2 - 0.02), true);
    run(d - 0.02, s * (w / 2 - 0.02), 0, false);
    for (const q of [-1, 1]) soft(b, 0.045, h, 0.045, s * (w / 2 - 0.022), 0, q * (d / 2 - 0.022), f, 0.012);
  }
  for (const [i, [x, z]] of [[-0.2, 0.1], [0.15, -0.2], [0.25, 0.2]].entries()) ball(b, 0.06, x * w, 0.095, z * d, mat(TOYS[i]), 1, 1, 1, 14);
};

const nightLight: Build = looks("shape", {
  moon: drawn([0.18, 0.1, 0.2], (s, _f, a) => {
    const c: [number, number][] = [];
    for (let i = 0; i <= 20; i++) c.push([Math.cos(0.9 + (i / 20) * 4.5) * 0.085, Math.sin(0.9 + (i / 20) * 4.5) * 0.085]);
    for (let i = 20; i >= 0; i--) c.push([0.035 + Math.cos(1.25 + (i / 20) * 3.8) * 0.062, Math.sin(1.25 + (i / 20) * 3.8) * 0.062]);
    plate(s, c, 0.03, 0, 0.112, 0, lit("#ffe9b0"));
    soft(s, 0.12, 0.02, 0.09, 0, 0, 0, a, 0.006);
    cyl(s, 0.006, 0.006, 0.02, 0, 0.015, 0, a, 8);
  }),
  cloud: drawn([0.24, 0.12, 0.15], (s) => {
    for (const [x, y, r] of [[-0.065, 0.05, 0.05], [0, 0.075, 0.068], [0.065, 0.055, 0.052]]) ball(s, r, x, y, 0, lit("#f4f7ff"), 1, 1, 0.8, 20);
    soft(s, 0.2, 0.05, 0.09, 0, 0, 0, lit("#f4f7ff"), 0.024);
  }),
  bunny: drawn([0.14, 0.12, 0.22], (s) => {
    const m = lit("#fff1e2");
    ball(s, 0.062, 0, 0.058, 0, m, 1, 0.95, 0.95, 22);
    ball(s, 0.046, 0, 0.128, 0.008, m, 1.05, 0.95, 1, 20);
    for (const sx of [-1, 1]) {
      ball(s, 0.016, sx * 0.02, 0.185, 0, m, 1, 2.2, 0.7);
      ball(s, 0.005, sx * 0.017, 0.133, 0.053, dark(), 1, 1, 0.6, 8);
      ball(s, 0.018, sx * 0.035, 0.014, 0.045, m);
      ball(s, 0.009, sx * 0.02, 0.187, 0.008, mat("#eab0b0"), 1, 2.6, 0.5);
    }
    ball(s, 0.006, 0, 0.123, 0.055, mat("#e08a90"), 1.3, 0.8, 0.8, 10);
    ball(s, 0.02, 0, 0.045, -0.062, mat("#ffffff"));
  }),
  // it throws stars on the ceiling
  stars: drawn([0.16, 0.16, 0.17], (s, _f, a) => {
    turned(s, [[0, 0], [0.06, 0], [0.066, 0.05], [0, 0.05]], 0, 0, 0, a);
    ball(s, 0.068, 0, 0.1, 0, a, 1, 1, 1, 24);
    const rand = random(4);
    for (let i = 0; i < 46; i++) {
      const [q, y] = [rand() * Math.PI * 2, rand() * 1.1 - 0.15];
      const c = Math.sqrt(Math.max(0, 1 - Math.min(1, y) ** 2));
      ball(s, 0.0035 + rand() * 0.003, Math.cos(q) * c * 0.068, 0.1 + Math.min(1, y) * 0.068, Math.sin(q) * c * 0.068, lit("#dfe8ff"), 1, 1, 1, 6);
    }
  }),
});

// ----- bathroom and hall -----

const urinal: Build = drawn([0.36, 0.34, 0.65], (s, f, a) => {
  // the bowl: a half round shell, open in front, its lip standing out below
  const pts: [number, number][] = [[0.0, 0.0], [0.1, 0.0], [0.16, 0.08], [0.18, 0.2], [0.17, 0.45], [0.14, 0.6], [0.05, 0.65], [0, 0.65]];
  s.batch(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), 32).scale(1, 1, 0.9), f, matrix(0, 0, -0.01));
  s.batch(new THREE.SphereGeometry(0.13, 24, 14).scale(1, 1.7, 0.5), mat("#dfe2e2", { roughness: 0.25 }), matrix(0, 0.33, 0.125));
  s.batch(new THREE.TorusGeometry(0.135, 0.016, 8, 32).scale(1, 1.72, 1), f, matrix(0, 0.33, 0.115, 0.06));
  zcyl(s, 0.022, 0.006, 0, 0.17, 0.165, steel());
  box(s, 0.36, 0.65, 0.02, 0, 0, -0.16, f);
  soft(s, 0.09, 0.05, 0.02, 0, 0.6, -0.14, a, 0.006);
});

/** What hangs on a bathroom's wall. */
const BATH: Record<string, Build> = {
  paper_roll: drawn([0.16, 0.12, 0.13], (s, f) => {
    soft(s, 0.05, 0.05, 0.012, -0.055, 0.075, -0.054, f, 0.005);
    pipe(s, [[-0.055, 0.1, -0.05], [-0.065, 0.1, -0.005], [-0.055, 0.075, 0.002], [0.06, 0.075, 0.002]], 0.006, f);
    xcyl(s, 0.052, 0.1, 0.005, 0.062, 0.004, mat("#f7f6f2", { roughness: 1 }), 28);
    xcyl(s, 0.02, 0.102, 0.005, 0.062, 0.004, mat("#b99a74"));
    box(s, 0.1, 0.06, 0.002, 0.005, 0.004, 0.055, mat("#f7f6f2", { roughness: 1 }));
  }),
  soap: drawn([0.1, 0.11, 0.2], (s, f) => {
    soft(s, 0.09, 0.19, 0.085, 0, 0.01, -0.012, f, 0.025);
    box(s, 0.02, 0.07, 0.003, 0, 0.07, 0.032, mat("#7db8dc", { transparent: true, opacity: 0.8 }));
    soft(s, 0.05, 0.035, 0.03, 0, 0.012, 0.038, steel(), 0.008);
  }),
  paper_towels: drawn([0.28, 0.12, 0.34], (s, f) => {
    soft(s, 0.28, 0.31, 0.12, 0, 0.03, 0, f, 0.015);
    box(s, 0.02, 0.08, 0.003, 0, 0.2, 0.06, dark());
    zcyl(s, 0.01, 0.004, 0, 0.31, 0.06, steel());
    box(s, 0.2, 0.05, 0.03, 0, 0, 0.01, mat("#f4f2ec", { roughness: 1 }));
  }),
  hair_dryer: drawn([0.12, 0.13, 0.32], (s, f) => {
    soft(s, 0.09, 0.12, 0.03, 0, 0.19, -0.05, f, 0.01);
    zcyl(s, 0.036, 0.11, 0, 0.25, 0.01, f, 24, 0.03);
    zcyl(s, 0.024, 0.004, 0, 0.25, 0.066, dark());
    soft(s, 0.036, 0.13, 0.036, 0, 0.1, -0.01, f, 0.014, 0.12);
    pipe(s, [[0, 0.1, -0.01], [0.02, 0.02, 0], [0.045, 0.01, -0.02], [0.04, 0.12, -0.04], [0.02, 0.19, -0.05]], 0.004, dark());
  }),
};

const bathroomScale: Build = drawn([0.3, 0.3, 0.03], (s, f) => {
  soft(s, 0.3, 0.02, 0.3, 0, 0.008, 0, f, 0.009);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) cyl(s, 0.018, 0.018, 0.01, sx * 0.11, 0, sz * 0.11, rubber(), 14);
    box(s, 0.055, 0.002, 0.17, sx * 0.08, 0.028, 0.03, steel());
  }
  box(s, 0.09, 0.0015, 0.035, 0, 0.028, -0.105, screen("#dfe9ee"));
});

const footMat: Build = looks("use", {
  door: (b, w, d, h, f) => {
    soft(b, w, h, d, 0, 0, 0, rubber(), h * 0.4);
    box(b, w - 0.05, 0.004, d - 0.05, 0, h - 0.001, 0, f);
    // coir bristles: rows across it, darker and lighter
    const n = Math.max(6, Math.round(d / 0.03));
    for (let i = 0; i < n; i += 2) box(b, w - 0.06, 0.002, ((d - 0.06) / n) * 0.7, 0, h + 0.002, -d / 2 + 0.03 + ((i + 0.5) * (d - 0.06)) / n, dark());
  },
  bath: (b, w, d, h, f) => {
    soft(b, w, h, d, 0, 0, 0, f, h * 0.45);
    // tufts in rows
    const [nx, nz] = [Math.min(26, Math.round(w / 0.045)), Math.min(20, Math.round(d / 0.045))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) ball(b, 0.02, -w / 2 + ((i + 0.5) * w) / nx, h - 0.004, -d / 2 + ((j + 0.5) * d) / nz, f, 1, 0.5, 1, 6);
  },
});

const parcelBox: Build = (b, w, d, h, f, _c, a) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.01);
  const split = h * 0.7;
  const z = d / 2;
  for (const [y, hh] of [[0.05, split - 0.08], [split, h - split - 0.03]]) soft(b, w - 0.05, hh, 0.014, 0, y, z + 0.004, f, 0.005);
  box(b, w - 0.03, 0.01, 0.004, 0, split - 0.02, z, dark());
  // the slot for letters above, a keypad and a parcel sign on the door below
  box(b, w * 0.62, 0.028, 0.004, 0, h - 0.11, z + 0.012, dark());
  soft(b, w * 0.6, 0.05, 0.02, 0, h - 0.1, z + 0.014, a, 0.005, 0.3);
  soft(b, 0.07, 0.11, 0.012, w * 0.3, split * 0.55, z + 0.014, dark(), 0.004);
  for (let i = 0; i < 12; i++) box(b, 0.012, 0.012, 0.003, w * 0.3 - 0.018 + (i % 3) * 0.018, split * 0.55 + 0.02 + Math.floor(i / 3) * 0.02, z + 0.021, steel());
  box(b, w * 0.24, w * 0.2, 0.003, -w * 0.12, split * 0.5, z + 0.012, a);
  box(b, w * 0.03, w * 0.2, 0.003, -w * 0.12, split * 0.5, z + 0.014, f);
};

// ----- plants and decoration -----

const SOIL = () => mat(C.soil, { roughness: 1 });
/** A houseplant in a pot, each species drawn in its own way. */
const houseplant = (species: string): Build => (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  const rand = random(31);
  const leaves = (n: number, at: () => [number, number, number], size: number, m: M, hang = 0) => {
    for (let i = 0; i < n; i++) b.batch(leafGeometry(size, size * 0.5, 0.2), m, matrix(...at(), 0.5 + rand() * 0.9 + hang, rand() * Math.PI * 2, 0, 0.7 + rand() * 0.5));
  };
  const inBall = (cx: number, cy: number, cz: number, q: number, flat = 1) => (): [number, number, number] => {
    const [u, t, k] = [rand() * Math.PI * 2, Math.acos(2 * rand() - 1), Math.cbrt(0.4 + rand() * 0.6)];
    return [cx + Math.sin(t) * Math.cos(u) * q * k, cy + Math.cos(t) * q * k * flat, cz + Math.sin(t) * Math.sin(u) * q * k];
  };
  const bark = mat("#6a4e39", { roughness: 1 });
  if (species === "bonsai") {
    // a low dish, a bent trunk, flat pads of leaves
    const ph = h * 0.16;
    soft(b, 2 * r * 0.8, ph, r * 1.1, 0, 0, 0, f, 0.012);
    box(b, 2 * r * 0.72, 0.01, r * 0.95, 0, ph - 0.004, 0, mat("#5d6b3a", { roughness: 1 }));
    pipe(b, [[-r * 0.1, ph, 0], [r * 0.12, h * 0.32, 0.02], [-r * 0.16, h * 0.5, -0.01], [r * 0.05, h * 0.72, 0], [0, h * 0.85, 0]], h * 0.035, bark, 24);
    for (const [x, y, z, q] of [[-0.5, 0.58, 0.05, 0.42], [0.52, 0.68, -0.05, 0.4], [0, 0.9, 0, 0.46], [-0.1, 0.72, 0.3, 0.3]]) {
      rod(b, [0, h * (y - 0.08), 0], [x * r, h * y, z * r], h * 0.013, bark);
      ball(b, q * r, x * r, h * y, z * r, mat(C.leafDark, { roughness: 1 }), 1, 0.36, 0.8, 14);
      leaves(60, inBall(x * r, h * y, z * r, q * r, 0.42), h * 0.05, leafMat(C.leaf));
    }
    return;
  }
  const ph = Math.min(h * 0.32, r * 1.1);
  const pr = Math.min(r * 0.62, ph * 0.75);
  pot(b, pr, ph, f);
  if (species === "orchid") {
    leaves(7, () => [(rand() - 0.5) * 0.02, ph * 0.9, (rand() - 0.5) * 0.02], h * 0.32, leafMat("#4f7a45"), 0.3);
    for (const [k, s] of [[0, 1], [1, -1]]) {
      const top = h * (0.94 - k * 0.12);
      const curve = new THREE.CatmullRomCurve3([v(s * 0.01, ph * 0.9, 0), v(s * r * 0.12, h * 0.62, 0.01), v(s * r * 0.4, top, 0.02), v(s * r * 0.86, top - h * 0.1, 0.05)]);
      b.batch(new THREE.TubeGeometry(curve, 20, 0.0035, 5), mat("#6f8a4a"));
      for (let i = 0; i < 6; i++) {
        const p = curve.getPoint(0.62 + i * 0.075);
        for (let q = 0; q < 5; q++) b.batch(new THREE.CircleGeometry(h * 0.032, 10).scale(0.72, 1, 1).translate(0, h * 0.026, 0), leafMat(q % 2 ? "#f1dfe9" : "#e6b9d2"), matrix(p.x, p.y, p.z + 0.012, 0, s * 0.3, (q * Math.PI * 2) / 5));
        ball(b, h * 0.011, p.x, p.y, p.z + 0.018, mat("#c0407a"), 1, 1, 1, 8);
      }
    }
  } else if (species === "weeping_fig") {
    // braided stems and a loose hanging crown
    for (let k = 0; k < 3; k++) {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) pts.push([Math.cos((k * Math.PI * 2) / 3 + i * 0.9) * 0.016, ph * 0.9 + (i / 8) * h * 0.34, Math.sin((k * Math.PI * 2) / 3 + i * 0.9) * 0.016]);
      pipe(b, pts, 0.011, bark, 20);
    }
    for (let i = 0; i < 9; i++) rod(b, [0, ph + h * 0.28, 0], [Math.cos(i * 2.4) * r * 0.7, h * (0.66 + 0.025 * i), Math.sin(i * 2.4) * r * 0.7], 0.005, bark, 5);
    leaves(420, inBall(0, h * 0.72, 0, r * 0.88, (h * 0.27) / (r * 0.88)), Math.min(0.1, h * 0.06), leafMat(C.leaf), 1);
    leaves(200, inBall(0, h * 0.7, 0, r * 0.7, (h * 0.24) / (r * 0.7)), Math.min(0.1, h * 0.06), leafMat(C.leafDark), 1);
  } else if (species === "bamboo") {
    for (let i = 0; i < 9; i++) {
      const [x, z, top] = [(rand() - 0.5) * pr * 1.3, (rand() - 0.5) * pr * 1.3, h * (0.72 + rand() * 0.26)];
      const m = mat(i % 2 ? "#8fa04e" : "#7d9440", { roughness: 0.6 });
      const lean = (rand() - 0.5) * 0.1;
      rod(b, [x, ph * 0.8, z], [x + lean, top, z + lean * 0.6], 0.008, m, 7);
      for (let y = ph + 0.08; y < top; y += h * 0.1) flatRing(b, 0.009, 0.002, x + (lean * (y - ph)) / (top - ph), y, z, m, 8);
      leaves(16, () => [x + lean * 0.7 + (rand() - 0.5) * r * 0.7, h * 0.42 + rand() * (top - h * 0.42), z + (rand() - 0.5) * r * 0.7], h * 0.11, leafMat(i % 2 ? C.leafLight : C.leaf), 0.8);
    }
  } else if (species === "poinsettia") {
    leaves(60, inBall(0, h * 0.55, 0, r * 0.75, 0.6), h * 0.26, leafMat(C.leafDark), 0.4);
    for (let i = 0; i < 6; i++) {
      const [a, q] = [i * 1.05, i ? r * 0.5 : 0];
      const [x, y, z] = [Math.cos(a) * q, h * (i ? 0.78 : 0.9), Math.sin(a) * q];
      for (let k = 0; k < 9; k++) b.batch(leafGeometry(h * 0.24, h * 0.13, 0.25), leafMat(k % 2 ? "#c4262e" : "#a81c26"), matrix(x, y, z, 1.15 + (k % 3) * 0.1, (k * Math.PI * 2) / 9 + i, 0));
      ball(b, h * 0.02, x, y + 0.01, z, mat("#e0b23a"), 1, 1, 1, 8);
    }
  } else {
    // herbs: basil, parsley, chives in one pot
    for (const [i, c] of [C.leaf, C.leafLight, "#5b8a3c"].entries()) {
      const a = (i * Math.PI * 2) / 3;
      const [x, z] = [Math.cos(a) * pr * 0.45, Math.sin(a) * pr * 0.45];
      if (i === 2) for (let k = 0; k < 26; k++) rod(b, [x, ph * 0.85, z], [x + (rand() - 0.5) * r * 0.6, h * (0.8 + rand() * 0.2), z + (rand() - 0.5) * r * 0.6], 0.002, leafMat(c), 4);
      else leaves(80, inBall(x * 1.4, h * 0.66, z * 1.4, r * 0.5), h * 0.14, leafMat(c));
    }
  }
};

const PLANT_SHELF: Record<string, Build> = {
  rack: (b, w, d, h, f, _c, a) => {
    const n = Math.max(2, Math.round(h / 0.45));
    const t = 0.02;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.022, h, 0.022, sx * (w / 2 - 0.011), 0, sz * (d / 2 - 0.011), a);
    const rand = random(8);
    for (let i = 0; i < n; i++) {
      const y = 0.08 + (i * (h - 0.12)) / n;
      box(b, w, t, d, 0, y, 0, f);
      const up = 0.08 + ((i + 1) * (h - 0.12)) / n;
      // the grow light under the board above
      box(b, w - 0.08, 0.018, 0.04, 0, up - 0.02, 0, lit("#f3d9ff"));
      const m = Math.max(2, Math.round(w / 0.24));
      for (let k = 0; k < m; k++) {
        const x = -w / 2 + ((k + 0.5) * w) / m;
        cyl(b, 0.05, 0.038, 0.08, x, y + t, 0, mat(["#b5683f", "#eeece8", "#5d7a60"][(k + i) % 3]), 16);
        const lh = (h / n) * (0.34 + rand() * 0.2);
        for (let q = 0; q < 14; q++) b.batch(leafGeometry(lh, lh * 0.4, 0.3), leafMat([C.leaf, C.leafLight, C.leafDark][(k + q) % 3]), matrix(x, y + t + 0.07, 0, 0.3 + rand() * 0.7, rand() * Math.PI * 2, 0));
      }
    }
    box(b, w, 0.02, d, 0, h - 0.02, 0, f);
  },
  // a tray of herbs with its lamp on an arm, for the worktop
  countertop: (b, w, d, h, f) => {
    const th = Math.min(0.09, h * 0.25);
    soft(b, w, th, d, 0, 0, 0, f, 0.015);
    for (const sx of [-1, 1]) box(b, 0.014, h - th, 0.02, sx * (w / 2 - 0.02), th - 0.005, back(d) + 0.02, f);
    soft(b, w, 0.025, d * 0.6, 0, h - 0.025, back(d) + d * 0.3, f, 0.008);
    box(b, w - 0.05, 0.004, d * 0.45, 0, h - 0.029, back(d) + d * 0.32, lit("#fbeeff"));
    const n = Math.max(2, Math.round(w / 0.12));
    const rand = random(6);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      cyl(b, 0.03, 0.03, 0.008, x, th, 0, dark(), 14);
      for (let q = 0; q < 22; q++) b.batch(leafGeometry(h * 0.18, h * 0.1, 0.3), leafMat([C.leaf, C.leafLight, "#5b8a3c"][i % 3]), matrix(x + (rand() - 0.5) * 0.04, th + rand() * h * 0.25, (rand() - 0.5) * 0.04, 0.4 + rand() * 0.8, rand() * Math.PI * 2, 0));
    }
  },
};

const livingWall: Build = (b, w, d, h, f) => {
  const zb = back(d);
  const t = 0.05;
  box(b, w - 0.04, h - 0.04, 0.03, 0, 0.02, zb + 0.015, SOIL());
  for (const s of [-1, 1]) {
    box(b, t, h, Math.min(0.1, d), s * (w / 2 - t / 2), 0, zb + Math.min(0.1, d) / 2, f);
    box(b, w, t, Math.min(0.1, d), 0, s < 0 ? 0 : h - t, zb + Math.min(0.1, d) / 2, f);
  }
  const rand = random(21);
  const kinds = [C.leaf, C.leafLight, C.leafDark, "#8fb06a", "#6b8f4a", "#a8486a"];
  const n = Math.min(1100, Math.round(w * h * 420));
  for (let i = 0; i < n; i++) {
    const [x, y] = [(rand() - 0.5) * (w - 0.14), 0.08 + rand() * (h - 0.16)];
    // plants in clumps: neighbours share a kind
    const kind = Math.abs(Math.floor(Math.sin(Math.floor(x / 0.32) * 12.9 + Math.floor(y / 0.3) * 78.2) * 437)) % kinds.length;
    const size = 0.08 + 0.05 * (kind % 3);
    b.batch(leafGeometry(size, size * (kind % 2 ? 0.7 : 0.4), 0.35), leafMat(kinds[kind]), matrix(x, y, zb + 0.03, 0.7 + rand() * 0.9, (rand() - 0.5) * 1.6, (rand() - 0.5) * 2));
  }
};

const easel: Build = (b, w, d, h, f) => {
  const z = d / 2 - 0.05;
  for (const sx of [-1, 1]) rod(b, [sx * (w / 2 - 0.03), 0, z], [sx * 0.03, h * 0.98, -d * 0.1], 0.014, f);
  rod(b, [0, 0, back(d) + 0.02], [0, h * 0.94, -d * 0.1], 0.013, f);
  const at = (y: number) => z - ((z + d * 0.1) * y) / (h * 0.98);
  box(b, w * 0.8, 0.02, 0.07, 0, h * 0.4, at(h * 0.4) + 0.03, f);
  const [cw, ch] = [w * 0.82, h * 0.42];
  const lean = -Math.atan2(z + d * 0.1, h);
  const canvas = (x: number, y: number, pw: number, ph: number, c: string, k: number) => box(b, pw, ph, 0.004, x, y, at(y + ph / 2) + 0.032 + k * 0.002, mat(c), lean);
  box(b, cw, ch, 0.02, 0, h * 0.42, at(h * 0.42 + ch / 2) + 0.018, mat("#f4f1ea"), lean);
  canvas(0, h * 0.44, cw * 0.92, ch * 0.4, "#7f9f74", 0);
  canvas(0, h * 0.44 + ch * 0.4, cw * 0.92, ch * 0.5, "#a9cbdc", 0);
  canvas(cw * 0.2, h * 0.44 + ch * 0.62, cw * 0.16, cw * 0.16, "#f0c25a", 1);
  canvas(-cw * 0.18, h * 0.44 + ch * 0.3, cw * 0.3, ch * 0.22, "#5d7a60", 1);
};

// ----- choices for pieces drawn elsewhere -----

const shoji: Build = (b, w, d, h, f) => {
  // paper on a lattice, the panels folded a little
  const n = Math.max(2, Math.round(w / 0.5));
  const pw = w / n;
  const lean = Math.min(0.5, Math.atan2(d * 0.7, pw));
  const paper = mat("#f7f1e3", { roughness: 1, transparent: true, opacity: 0.92 });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + pw * (i + 0.5);
    const a = (i % 2 ? -1 : 1) * lean;
    const len = pw / Math.cos(lean);
    const put = (bw: number, bh: number, bd: number, px: number, y: number, m: M) => box(b, bw, bh, bd, x + Math.cos(a) * px, y, -Math.sin(a) * px, m, 0, a);
    put(len - 0.02, h - 0.04, 0.004, 0, 0.02, paper);
    for (const s of [-1, 1]) {
      put(0.028, h, 0.026, s * (len / 2 - 0.014), 0, f);
      put(len, 0.03, 0.024, 0, s < 0 ? 0 : h - 0.03, f);
    }
    for (const t of [1 / 3, 2 / 3]) put(0.01, h - 0.05, 0.014, (t - 0.5) * len, 0.025, f);
    for (let k = 1; k < 6; k++) put(len - 0.04, 0.01, 0.014, 0, (k * h) / 6, f);
  }
};

const candelabra: Build = (b, w, d, h, _f, _c, a) => {
  const wax = mat("#f6efe0", { roughness: 0.6 });
  const flame = lit("#ffc46b");
  const foot = h * 0.62;
  turned(b, [[0, 0], [Math.min(w * 0.22, d / 2), 0], [Math.min(w * 0.2, d / 2), 0.012], [0.012, 0.03], [0.009, foot], [0, foot]], 0, 0, 0, a);
  const candle = (x: number, y: number) => {
    turned(b, [[0, 0], [0.008, 0], [0.02, 0.012], [0.02, 0.016], [0, 0.016]], x, y, 0, a, 16);
    cyl(b, 0.009, 0.01, h * 0.26, x, y + 0.014, 0, wax, 12);
    ball(b, 0.006, x, y + 0.014 + h * 0.26 + 0.011, 0, flame, 1, 2, 1, 8);
  };
  candle(0, foot);
  for (const s of [-1, 1]) {
    pipe(b, [[0, h * 0.34, 0], [s * w * 0.24, h * 0.28, 0], [s * w * 0.42, h * 0.4, 0], [s * w * 0.42, h * 0.52, 0]], 0.006, a);
    candle(s * w * 0.42, h * 0.52);
  }
};
const ledCandles: Build = (b, w, d, h) => {
  const r = Math.min(w / 6.4, d / 2);
  for (const [i, k] of [0.72, 1, 0.5].entries()) {
    const x = (i - 1) * w * 0.34;
    const ch = h * k * 0.94;
    turned(b, [[0, 0], [r, 0], [r, ch], [r * 0.8, ch - 0.006], [0, ch - 0.02]], x, 0, 0, lit("#ffe6bd"), 24);
    ball(b, 0.007, x, ch - 0.003, 0, lit("#ffc46b"), 1, 2, 1, 8);
  }
};

/** Frames standing by themselves: one on its strut, one that shows its pictures on a screen, or a ledge with several. */
const oneFrame: Build = (b, w, d, h, _f, _c, a) => {
  soft(b, w, h, 0.014, 0, 0, 0, a, 0.004, -0.14);
  box(b, w - 0.04, h - 0.04, 0.003, 0, 0.02, 0.0085, mat("#f3f1ea"), -0.14);
  box(b, w - 0.09, h - 0.09, 0.003, 0, 0.045, 0.0105, mat("#8fb0c4"), -0.14);
  box(b, w - 0.09, (h - 0.09) * 0.4, 0.003, 0, 0.045, 0.0125 + h * 0.03, mat("#7f9468"), -0.14);
  box(b, 0.05, h * 0.7, 0.006, 0, 0, back(d) * 0.6, dark(), 0.3);
};
const digitalFrame: Build = (b, w, d, h, _f, _c, a) => {
  soft(b, w, h, 0.02, 0, 0, 0, a, 0.006, -0.14);
  b.box(w - 0.05, h - 0.05, 0.004, 0, 0.025, 0.011, screenMat())!.rotation.x = -0.14;
  box(b, w * 0.3, h * 0.6, 0.01, 0, 0, back(d) * 0.5, dark(), 0.35);
};
const ledge: Build = (b, w, d, h, _f, _c, a) => {
  const deep = Math.min(0.12, d);
  box(b, w, 0.02, deep, 0, 0, 0, a);
  box(b, w, 0.035, 0.012, 0, 0, deep / 2 - 0.006, a);
  const rand = random(14);
  const tones = ["#b5683f", "#4d6a88", "#5d7a60", "#c4b08f", "#d4a19b"];
  for (let x = -w / 2 + 0.02, i = 0; x < w / 2 - 0.08; i++) {
    const fw = Math.min(0.1 + rand() * 0.12, w / 2 - x);
    const fh = Math.min(h - 0.03, fw * (0.9 + rand() * 0.6));
    const fx = x + fw / 2;
    box(b, fw, fh, 0.014, fx, 0.02, -deep * 0.2 + (i % 2) * 0.02, i % 2 ? dark() : wood(), -0.08);
    box(b, fw - 0.02, fh - 0.02, 0.003, fx, 0.03, -deep * 0.2 + (i % 2) * 0.02 + 0.008, pale(), -0.08);
    box(b, fw - 0.055, fh - 0.055, 0.003, fx, 0.047, -deep * 0.2 + (i % 2) * 0.02 + 0.0095, mat(tones[i % tones.length]), -0.08);
    x += fw * 0.88;
  }
};

const cubePouf: Build = (b, w, d, h, f) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.05);
  for (const s of [-1, 1]) {
    pipe(b, [[-w / 2 + 0.03, h * 0.93, s * (d / 2 - 0.005)], [w / 2 - 0.03, h * 0.93, s * (d / 2 - 0.005)]], 0.006, f);
    pipe(b, [[s * (w / 2 - 0.005), h * 0.93, -d / 2 + 0.03], [s * (w / 2 - 0.005), h * 0.93, d / 2 - 0.03]], 0.006, f);
  }
};
const floorCushion: Build = (b, w, d, h, f) => {
  soft(b, w, h * 0.92, d, 0, 0, 0, f, h * 0.44);
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) ball(b, 0.014, x * w * 0.26, h * 0.9, z * d * 0.26, dark(), 1, 0.4, 1, 8);
};

const ORB: Record<string, Build> = {
  cube: (b, w, d, h) => soft(b, w, h, d, 0, 0, 0, lit("#fdf3ea"), 0.012),
  // to carry about: a handle over a glowing drum
  portable: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    cyl(b, r, r, h * 0.12, 0, 0, 0, f);
    cyl(b, r * 0.94, r * 0.94, h * 0.55, 0, h * 0.12, 0, lit("#fff0d2"));
    cyl(b, r, r, h * 0.06, 0, h * 0.67, 0, f);
    pipe(b, [[-r * 0.85, h * 0.7, 0], [-r * 0.75, h * 0.92, 0], [0, h - 0.008, 0], [r * 0.75, h * 0.92, 0], [r * 0.85, h * 0.7, 0]], 0.006, f);
  },
};

const banker: Build = drawn([0.3, 0.2, 0.38], (s, f, a) => {
  turned(s, [[0, 0], [0.08, 0], [0.08, 0.012], [0.03, 0.03], [0.012, 0.05], [0.01, 0.27], [0, 0.27]], 0, 0, -0.03, a);
  pipe(s, [[-0.09, 0.27, -0.03], [0, 0.29, -0.03], [0.09, 0.27, -0.03]], 0.006, a);
  const shade = new THREE.CylinderGeometry(0.075, 0.075, 0.27, 24, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
  s.batch(shade, mat(`#${f.color.getHexString()}`, { side: THREE.DoubleSide, roughness: 0.25 }), matrix(0, 0.29, 0.0, 0.25));
  xcyl(s, 0.014, 0.2, 0, 0.3, 0.005, lit());
  for (const sx of [-1, 1]) zcyl(s, 0.012, 0.01, sx * 0.137, 0.3, 0.0, a);
  pipe(s, [[0.06, 0.29, 0.03], [0.06, 0.22, 0.03]], 0.0015, a);
  ball(s, 0.005, 0.06, 0.215, 0.03, a);
});

const diffuser: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  const w0 = mat("#b98a5c", { roughness: 0.7 });
  turned(b, [[0, 0], [r * 0.8, 0], [r, h * 0.2], [r, h * 0.36], [0, h * 0.36]], 0, 0, 0, w0, 32);
  turned(b, [[0, h * 0.36], [r, h * 0.36], [r * 0.92, h * 0.62], [r * 0.4, h * 0.94], [r * 0.18, h], [r * 0.1, h * 0.97], [0, h * 0.97]], 0, 0, 0, f, 32);
  flatRing(b, r * 0.985, 0.004, 0, h * 0.37, 0, lit("#ffe2b0"), 32);
};

const steamCabin: Build = (b, w, d, h, f) => {
  // tiled inside, a bench round the back, a glass front, steam in the air
  const t = 0.07;
  const tile = mat("#c9d6d6", { roughness: 0.35 });
  box(b, w, 0.08, d, 0, 0, 0, f);
  box(b, w, 0.08, d, 0, h - 0.08, 0, f);
  box(b, w, h - 0.16, t, 0, 0.08, back(d) + t / 2, f);
  box(b, w - 2 * t, h - 0.16, 0.012, 0, 0.08, back(d) + t + 0.006, tile);
  for (const s of [-1, 1]) {
    box(b, t, h - 0.16, d, s * (w / 2 - t / 2), 0.08, 0, f);
    box(b, 0.012, h - 0.16, d - 2 * t, s * (w / 2 - t - 0.006), 0.08, 0, tile);
  }
  const deep = Math.min(0.5, d * 0.4);
  soft(b, w - 2 * t, 0.42, deep, 0, 0.08, back(d) + t + deep / 2, tile, 0.03);
  soft(b, w - 2 * t - 0.04, 0.05, deep, 0, 0.49, back(d) + t + deep / 2 + 0.02, pale(), 0.02);
  const n = Math.round((w - 2 * t) / 0.15);
  const joint = mat("#9fb0b0");
  for (let i = 1; i < n; i++) box(b, 0.004, h - 0.74, 0.002, -w / 2 + t + (i * (w - 2 * t)) / n, 0.58, back(d) + t + 0.013, joint);
  for (let y = 0.7; y < h - 0.15; y += 0.15) box(b, w - 2 * t, 0.004, 0.002, 0, y, back(d) + t + 0.013, joint);
  for (const s of [-1, 1]) box(b, 0.03, 0.02, 0.03, s * w * 0.3, 0.3, back(d) + t + deep + 0.01, steel());
  box(b, w * 0.5, 0.02, 0.04, 0, h - 0.11, back(d) + t + 0.05, lit("#cfe6ff"));
  box(b, w - 2 * t, h - 0.16, 0.012, 0, 0.08, d / 2 - 0.02, clear());
  for (const x of [-w * 0.2, w * 0.2]) box(b, 0.012, h - 0.16, 0.02, x, 0.08, d / 2 - 0.02, steel());
  box(b, 0.018, 0.4, 0.03, w * 0.2 - 0.07, h * 0.4, d / 2, steel());
  const rand = random(3);
  for (let i = 0; i < 7; i++) ball(b, 0.12 + rand() * 0.1, (rand() - 0.5) * w * 0.6, h * (0.45 + rand() * 0.35), (rand() - 0.6) * d * 0.4, mat("#ffffff", { transparent: true, opacity: 0.12, roughness: 1 }), 1.5, 0.8, 1, 12);
};

const pelletStove: Build = (b, w, d, h, f) => {
  // a box with its window, the pellets' lid on top, a slim flue behind
  const body = Math.min(1.1, h * 0.5);
  soft(b, w, body - 0.03, d * 0.88, 0, 0.03, d * 0.04, f, 0.03);
  box(b, w - 0.08, 0.03, d * 0.8, 0, 0, d * 0.04, dark());
  soft(b, w + 0.01, 0.03, d * 0.9, 0, body - 0.015, d * 0.04, dark(), 0.01);
  const z = d / 2 - 0.02;
  soft(b, w * 0.74, body * 0.44, 0.02, 0, body * 0.4, z, dark(), 0.008);
  box(b, w * 0.62, body * 0.34, 0.006, 0, body * 0.45, z + 0.01, mat("#2a1c14", { roughness: 0.1 }));
  const fire = part(mat("#ff9a3c", { emissive: "#ff7a1c", emissiveIntensity: 0.9 }), "fire");
  for (const [x, k] of [[-0.12, 0.7], [0, 1], [0.12, 0.75]]) ball(b, 0.035, x * w, body * (0.48 + 0.07 * k), z + 0.012, fire, 0.9, 2.4 * k, 0.15, 10);
  box(b, w * 0.4, 0.05, 0.02, 0, body * 0.455, z + 0.014, mat("#4a3a2c"));
  for (let i = 0; i < 4; i++) box(b, w * 0.6, 0.008, 0.004, 0, body * (0.13 + i * 0.05), z + 0.002, dark());
  b.box(w * 0.22, 0.05, 0.004, w * 0.2, body - 0.09, z + 0.001, screenMat());
  box(b, w * 0.5, 0.01, d * 0.3, 0, body + 0.013, -d * 0.08, f);
  cyl(b, 0.042, 0.042, h - body * 0.25, w * 0.2, body * 0.25, back(d) + 0.05, dark(), 18);
};

const outdoorSocket: Build = (b, w, d, h, f) => {
  // splash-proof: a housing with a hinged lid over each socket
  const n = Math.max(1, Number(b.options.gangs ?? "1"));
  const cw = w / n;
  soft(b, w, h, d * 0.7, 0, 0, back(d) + d * 0.35, f, 0.01);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5);
    soft(b, cw * 0.84, h * 0.76, d * 0.34, x, h * 0.08, back(d) + d * 0.82, mat("#c9ced2", { roughness: 0.4 }), 0.008);
    soft(b, cw * 0.3, 0.008, d * 0.2, x, h * 0.1, back(d) + d * 1.0, f, 0.003);
    xcyl(b, 0.004, cw * 0.6, x, h * 0.86, back(d) + d * 0.76, dark(), 8);
  }
};

/** Choices added to a piece that is drawn in another file: its first choice is that drawing. */
export const LOOKS: Record<string, [option: string, looks: Record<string, Build>]> = {
  sofa: ["style", { chesterfield, channel }],
  pouf: ["shape", { cube: cubePouf, cushion: floorCushion }],
  folding_screen: ["panels", { shoji }],
  dining_bench: ["shape", { back: benchBack }],
  fridge_freestanding: ["style", { retro: fridgeRetro }],
  fridge_double: ["doors", { french: fridgeFrench }],
  speaker_shelf: ["placement", { stand: speakerStand }],
  candles: ["style", { candelabra, led: ledCandles }],
  photo_frames: ["style", { single: oneFrame, digital: digitalFrame, ledge }],
  orb_lamp: ["shape", ORB],
  desk_lamp: ["style", { banker }],
  sauna_cabin: ["heat", { steam: steamCabin }],
  fireplace_stove: ["fuel", { pellet: pelletStove }],
  wall_socket: ["housing", { outdoor: outdoorSocket }],
};

export const BUILDERS: Record<string, Build> = {
  corner_bench: benchCorner,
  speaker_centre: speakerCentre,
  aroma_diffuser: diffuser,
  waste_sorting: sortingBin,
  cushion_box: BENCHES.outdoor,
  sofa_u: sofaU,
  armchair_bentwood: bentwood,
  shelving_wood: woodShelving,
  chaise_longue: chaise,
  storage_bench: bench,
  clothes_rail: clothesRail,
  wardrobe_corner: wardrobeCorner,
  alarm_clock: alarmClock,
  bar_table: barTable,
  folding_table: foldingTable,
  blender: APPLIANCES.blender,
  rice_cooker: APPLIANCES.rice_cooker,
  soda_maker: APPLIANCES.soda_maker,
  popcorn_maker: APPLIANCES.popcorn,
  water_cooler: waterCooler,
  kitchen_rail: kitchenRail(),
  knife_rail: kitchenRail("knives"),
  spice_rack: kitchenRail("spices"),
  projector_table: projectorTable,
  hifi_rack: hifiRack,
  toy_shelf: toyShelf,
  ball_pit: ballPit,
  baby_monitor: babyMonitor,
  climbing_frame: CLIMBING.triangle,
  climbing_wall: CLIMBING.climbing_wall,
  playpen,
  night_light: nightLight,
  urinal,
  toilet_roll_holder: BATH.paper_roll,
  soap_dispenser: BATH.soap,
  paper_towel_dispenser: BATH.paper_towels,
  hair_dryer: BATH.hair_dryer,
  bathroom_scale: bathroomScale,
  foot_mat: footMat,
  parcel_box: parcelBox,
  bonsai: houseplant("bonsai"),
  orchid: houseplant("orchid"),
  weeping_fig: houseplant("weeping_fig"),
  bamboo_potted: houseplant("bamboo"),
  poinsettia: houseplant("poinsettia"),
  herb_pot: houseplant("herbs"),
  plant_shelf: PLANT_SHELF.rack,
  herb_garden: PLANT_SHELF.countertop,
  living_wall: livingWall,
  easel,
};
