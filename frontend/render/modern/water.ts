// Water of its own shape: a pond of any outline (stones, a stone coping or reeds round it), a
// stream along a line (a brook, a rocky stream, a canal, a dry creek bed), and the pools drawn
// to an outline of their own (an in-ground pool, a frame pool, a steel-wall pool, a quick-up, a
// paddling pool). Without a shape (b.shape) each is drawn as before, at its size.
// The water is `part(…, "water")`: a linked pump or light makes it glow.
import * as THREE from "three";
import { insideRing } from "../../model/lines";
import type { Vec2 } from "../../model/types";
import { C, glowing, leafMat, mat, part, random } from "../modern";
import type { Build, Builder } from "../modern";
import { at3, ccw, densify, flat, offsetRing, sideLine, skin, slab, spaced, wall } from "../outline";
import { BUILDERS as GARDEN } from "./garden";
import { BUILDERS as POOLS } from "./pools-halloween";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = () => V(0, 1, 0);
const pondWater = () => glowing(part(mat("#3f7f9a", { roughness: 0.05 }), "water"));
const clearWater = () => glowing(part(mat("#3fa4c8", { transparent: true, opacity: 0.7, roughness: 0.05 }), "water"));
const tint = (m: THREE.MeshStandardMaterial, k: number) => mat("#" + m.color.clone().multiplyScalar(k).getHexString(), { roughness: 0.95 });

/** A rough stone: a squashed, turned icosahedron, for batching. */
function stone(b: Builder, rand: () => number, m: THREE.Material, x: number, y: number, z: number, size: number, flatten = 0.5) {
  const g = new THREE.IcosahedronGeometry(1, 0);
  b.batch(g, m, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3)), V(size * (1.1 + rand() * 0.4), size * flatten, size * (0.9 + rand() * 0.3))));
}

/** A flat band between two lines of points (a stream's water, its bed), facing up. */
function ribbon(left: Vec2[], right: Vec2[], y: number): THREE.BufferGeometry {
  return skin(at3(left, y), at3(right, y), false, UP);
}

/** The pond's outline when it has none of its own: an irregular round in its box. */
function pondRing(w: number, d: number): Vec2[] {
  const edge = (a: number) => 0.84 + 0.06 * Math.sin(2 * a + 1) + 0.04 * Math.sin(3 * a + 2.2) + 0.02 * Math.sin(5 * a);
  return Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return [(Math.cos(a) * w * edge(a)) / 2, (-Math.sin(a) * d * edge(a)) / 2] as Vec2;
  });
}

/** Reeds in a clump: blades leaning out a little, a few with a brown head (bulrushes). */
function reeds(b: Builder, rand: () => number, x: number, z: number, tall: number, blade: THREE.Material, head: THREE.Material) {
  const n = 7 + Math.floor(rand() * 5);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 0.08;
    const t = tall * (0.6 + rand() * 0.4);
    const lean = 0.08 + rand() * 0.12;
    const g = new THREE.ConeGeometry(0.008, t, 3).translate(0, t / 2, 0);
    b.batch(g, blade, new THREE.Matrix4().compose(V(x + Math.cos(a) * r, 0, z + Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean)), V(1, 1, 1)));
    if (i % 4 === 0) b.batch(new THREE.CylinderGeometry(0.014, 0.014, t * 0.12, 6), head, new THREE.Matrix4().makeTranslation(x + Math.cos(a) * (r + lean * t * 0.8), t * 0.88, z + Math.sin(a) * (r + lean * t * 0.8)));
  }
}

/** Lily pads (each with its notch) inside an outline, a flower on some. */
function lilies(b: Builder, rand: () => number, ring: Vec2[], y: number, count: number, scale: number) {
  const inner = offsetRing(ring, -0.25);
  const xs = inner.map((p) => p[0]);
  const zs = inner.map((p) => p[1]);
  const pad = leafMat("#4f8a3a");
  const pad2 = leafMat("#5f9a44");
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 20; tries++) {
    const x = Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs));
    const z = Math.min(...zs) + rand() * (Math.max(...zs) - Math.min(...zs));
    if (!insideRing(inner, [x, z])) continue;
    const pr = (0.07 + rand() * 0.06) * scale;
    b.batch(new THREE.CircleGeometry(pr, 14, 0.25, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2), placed % 2 ? pad : pad2, new THREE.Matrix4().makeRotationY(rand() * Math.PI * 2).setPosition(x, y + 0.004, z));
    if (placed % 3 === 1) {
      const petal = mat(placed % 2 ? "#f4c6d6" : "#f6f2ea", { roughness: 0.7 });
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        const g = new THREE.ConeGeometry(0.014, 0.05, 4).translate(0, 0.025, 0);
        b.batch(g, petal, new THREE.Matrix4().compose(V(x + Math.cos(a) * 0.012, y + 0.008, z + Math.sin(a) * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, -0.9 + (p % 2) * 0.35, "YXZ")), V(1, 1, 1)));
      }
      b.batch(new THREE.SphereGeometry(0.012, 8, 4), mat("#e8c24a"), new THREE.Matrix4().makeTranslation(x, y + 0.016, z));
    }
    placed++;
  }
}

/**
 * A pond: its outline (its own area, or an irregular round), the water lit by a linked pump,
 * the liner's dark band under the edge, and round it (options.edge) a ring of flat stones, a
 * stone coping or reeds between a few stones; lily pads on the water.
 */
const pond: Build = (b, w, d, h, f) => {
  const rand = random(313);
  const ring = ccw(b.shape.area ?? pondRing(w, d));
  const edge = b.options.edge ?? "stones";
  const wy = h * 0.4;
  b.add(flat(offsetRing(ring, -0.01), wy), pondWater());
  // a dark band under the water's edge (the liner seen through the shallows)
  const band = flat(offsetRing(ring, 0.08), wy - 0.004);
  b.batch(band, mat("#3b3f3a", { roughness: 1 }));
  // how big it is: the stones grow with it
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  const ss = Math.min(2.2, Math.max(0.5, Math.sqrt(((Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs))) / (2.6 * 1.8))));
  const stones = [f, tint(f, 0.85), tint(f, 1.12)];
  if (edge === "coping") {
    // a formal pond: a stone kerb round it, its slabs jointed
    const cw = 0.24;
    b.add(slab(offsetRing(ring, cw), 0, h, ring), f);
    const joint = mat("#55524c", { roughness: 1 });
    for (const s of spaced(ring, 0.5, true)) {
      const g = new THREE.BoxGeometry(0.008, 0.002, cw);
      b.batch(g, joint, new THREE.Matrix4().makeRotationY(Math.atan2(s.out[0], s.out[1])).setPosition(s.p[0] + (s.out[0] * cw) / 2, h + 0.001, s.p[1] + (s.out[1] * cw) / 2));
    }
  } else {
    // stones on the edge, smaller ones between and outside them (fewer among reeds)
    const step = (edge === "reeds" ? 0.6 : 0.24) * ss;
    spaced(ring, step, true).forEach((s, i) => {
      const size = (0.1 + rand() * 0.05) * ss;
      stone(b, rand, stones[i % 3], s.p[0] + s.out[0] * 0.04, Math.min(size * 0.25, wy * 0.6), s.p[1] + s.out[1] * 0.04, size);
      if (i % 2 && edge !== "reeds") {
        const o = 0.12 + rand() * 0.05;
        const small = (0.06 + rand() * 0.03) * ss;
        stone(b, rand, stones[(i + 1) % 3], s.p[0] + s.out[0] * o + s.along[0] * step * 0.5, Math.min(small * 0.25, wy * 0.6), s.p[1] + s.out[1] * o + s.along[1] * step * 0.5, small);
      }
    });
    if (edge === "reeds") {
      // reeds and bulrushes in clumps along the edge, standing in the shallows
      const blade = leafMat("#6f8f3e");
      const head = mat("#5a3e26", { roughness: 0.9 });
      spaced(ring, 0.45, true).forEach((s, i) => {
        if (i % 3 === 2) return;
        const tall = Math.min(1.4, 0.7 + rand() * 0.6) * Math.min(1.2, ss);
        reeds(b, rand, s.p[0] - s.out[0] * 0.06, s.p[1] - s.out[1] * 0.06, tall, blade, head);
      });
    }
  }
  lilies(b, rand, ring, wy, Math.round(5 * ss), Math.sqrt(ss));
};

/**
 * A stream along its line (or straight along its width), its width the piece's depth:
 * options.style brook (a gentle stream, a few stones, banks of soil), rocky (boulders on its
 * banks and in it, white water by them), canal (straight stone walls, the water lower) or dry
 * (a bed of pebbles, no water).
 */
const stream: Build = (b, w, d, h, f) => {
  const rand = random(521);
  const style = b.options.style ?? "brook";
  const line = densify(b.shape.line ?? [[-w / 2, 0], [w / 2, 0]], 0.25);
  const n = line.length;
  // a natural stream widens and narrows a little; a canal keeps its width
  const half = (i: number) => (d / 2) * (style === "canal" ? 1 : 1 + 0.16 * Math.sin(i * 0.55 + 1) + 0.08 * Math.sin(i * 1.3));
  const left = sideLine(line, half);
  const right = sideLine(line, (i) => -half(i));
  const stones = [f, tint(f, 0.85), tint(f, 1.12)];
  if (style === "canal") {
    // stone walls with a coping, the water lower between them, a dark bed
    const cw = Math.min(0.25, d * 0.3);
    const wy = h * 0.55;
    // (the bed a little above the lawn: closer, the two flicker through each other)
    b.batch(ribbon(left, right, 0.02), mat("#2f3b3d", { roughness: 1 }));
    for (const [edge, s] of [[left, 1], [right, -1]] as [Vec2[], number][]) {
      const outer = sideLine(line, (i) => s * (half(i) + cw));
      // the coping on top, the wall's face towards the water, its back towards the garden
      const toWater = () => V(line[0][0] - edge[0][0], 0, line[0][1] - edge[0][1]);
      b.add(skin(at3(edge, h), at3(outer, h), false, UP), f);
      b.add(skin(at3(edge, 0), at3(edge, h), false, toWater), tint(f, 0.8));
      b.add(skin(at3(outer, 0), at3(outer, h), false, () => toWater().negate()), f);
      // joints across the coping
      for (const p of spaced(edge, 0.5, false)) {
        const g = new THREE.BoxGeometry(0.008, 0.002, cw);
        b.batch(g, mat("#55524c", { roughness: 1 }), new THREE.Matrix4().makeRotationY(Math.atan2(p.out[0], p.out[1])).setPosition(p.p[0] + p.out[0] * s * (cw / 2), h + 0.001, p.p[1] + p.out[1] * s * (cw / 2)));
      }
    }
    b.add(ribbon(left, right, wy), clearWater());
    return;
  }
  const bedW = (i: number) => half(i) + 0.06;
  const bedL = sideLine(line, bedW);
  const bedR = sideLine(line, (i) => -bedW(i));
  if (style === "dry") {
    // a dry creek bed: pebbles in it, bigger stones on its edges
    b.batch(ribbon(bedL, bedR, 0.015), mat("#8d887d", { roughness: 1 }));
    const pebble = [mat("#a7a296", { roughness: 0.9 }), mat("#7f7a70", { roughness: 0.9 }), mat("#c2bdb1", { roughness: 0.9 })];
    for (let i = 0; i + 1 < n; i++) {
      const count = Math.round(d * 10);
      for (let k = 0; k < count; k++) {
        const t = rand();
        const across = (rand() - 0.5) * 2 * half(i) * 0.95;
        const [a, c] = [line[i], line[i + 1]];
        const [ux, uz] = [c[0] - a[0], c[1] - a[1]];
        const len = Math.hypot(ux, uz) || 1;
        const size = 0.025 + rand() * 0.035;
        stone(b, rand, pebble[k % 3], a[0] + ux * t + (uz / len) * across, size * 0.2, a[1] + uz * t - (ux / len) * across, size, 0.45);
      }
    }
    for (const [edge, s] of [[left, 1], [right, -1]] as [Vec2[], number][])
      spaced(edge, 0.35, false).forEach((p, i) => {
        const size = 0.07 + rand() * 0.07;
        stone(b, rand, stones[i % 3], p.p[0] + p.out[0] * s * 0.03, size * 0.25, p.p[1] + p.out[1] * s * 0.03, size);
      });
    return;
  }
  // a brook or a rocky stream: its bed of dark soil and stones, the water over it, stones on
  // its banks (boulders, and some in the water, with white water by them, when it is rocky)
  // (the water just above the ground: higher, it would float over its banks)
  const wy = 0.035;
  b.batch(ribbon(bedL, bedR, 0.012), mat("#4a4033", { roughness: 1 }));
  b.batch(ribbon(left, right, 0.02), mat("#3d4a44", { roughness: 1 }));
  b.add(ribbon(left, right, wy), glowing(part(mat("#3f7f9a", { transparent: true, opacity: 0.85, roughness: 0.05 }), "water")));
  const rocky = style === "rocky";
  for (const [edge, s] of [[left, 1], [right, -1]] as [Vec2[], number][])
    spaced(edge, rocky ? 0.28 : 0.7, false).forEach((p, i) => {
      if (!rocky && rand() < 0.35) return;
      const size = rocky ? 0.1 + rand() * 0.16 : 0.06 + rand() * 0.06;
      stone(b, rand, stones[i % 3], p.p[0] + p.out[0] * s * (size * 0.5), size * 0.3, p.p[1] + p.out[1] * s * (size * 0.5), size, rocky ? 0.65 : 0.5);
    });
  // grass tufts on a brook's banks
  if (!rocky) {
    const blade = leafMat("#5f8a3c");
    for (const [edge, s] of [[left, 1], [right, -1]] as [Vec2[], number][])
      spaced(edge, 0.5, false).forEach((p, i) => {
        if (i % 2) return;
        for (let k = 0; k < 6; k++) {
          const a = rand() * Math.PI * 2;
          const t = 0.12 + rand() * 0.12;
          const g = new THREE.ConeGeometry(0.006, t, 3).translate(0, t / 2, 0);
          b.batch(g, blade, new THREE.Matrix4().compose(V(p.p[0] + p.out[0] * s * 0.12 + Math.cos(a) * 0.04, 0, p.p[1] + p.out[1] * s * 0.12 + Math.sin(a) * 0.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3)), V(1, 1, 1)));
        }
      });
  } else {
    // stones in the water, white water just downstream of each
    const foam = mat("#eef4f6", { transparent: true, opacity: 0.5, roughness: 0.4 });
    for (let i = 2; i + 2 < n; i += 3) {
      const across = (rand() - 0.5) * half(i) * 1.2;
      const [a, c] = [line[i], line[i + 1]];
      const [ux, uz] = [c[0] - a[0], c[1] - a[1]];
      const len = Math.hypot(ux, uz) || 1;
      const [x, z] = [a[0] + (uz / len) * across, a[1] - (ux / len) * across];
      const size = 0.08 + rand() * 0.08;
      stone(b, rand, stones[i % 3], x, wy * 0.6, z, size, 0.7);
      const g = new THREE.CircleGeometry(size * 0.8, 10).rotateX(-Math.PI / 2).scale(1.8, 1, 0.6);
      b.batch(g, foam, new THREE.Matrix4().makeRotationY(-Math.atan2(uz, ux)).setPosition(x + (ux / len) * size * 1.4, wy + 0.003, z + (uz / len) * size * 1.4));
    }
  }
};

// ----- pools to an outline of their own -----

const LINER = "#8fcbe0";
const POOL: Record<string, string> = { blue: "#5fb0d6", white: "#d9edf2", anthracite: "#45535c", sand: "#d6c7a2" };
const MOSAIC: Record<string, string> = { blue: "#1f5f8a", white: "#2f7fae", anthracite: "#1d2328", sand: "#2f6f8a" };

/** Where a ladder goes into a pool: the middle of its longest side, looking in. */
function ladderSpot(ring: Vec2[]): { p: Vec2; inward: Vec2; along: Vec2 } {
  const r = ccw(ring);
  let best = 0;
  let len = 0;
  for (let i = 0; i < r.length; i++) {
    const [a, c] = [r[i], r[(i + 1) % r.length]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l > len) (len = l), (best = i);
  }
  const [a, c] = [r[best], r[(best + 1) % r.length]];
  const along: Vec2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  return { p: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], inward: [-along[1], along[0]], along };
}

/** A steel pool ladder over an edge at height top, down to `bottom` inside. */
function ladder(b: Builder, ring: Vec2[], top: number, bottom: number, reach: number) {
  const steel = mat(C.chrome, { metalness: 0.8, roughness: 0.25 });
  const { p, inward, along } = ladderSpot(ring);
  b.above(() => {
    for (const s of [-0.24, 0.24]) {
      const base = V(p[0] + along[0] * s, 0, p[1] + along[1] * s);
      const at = (o: number, y: number) => base.clone().add(V(inward[0] * o, y, inward[1] * o));
      const curve = new THREE.CatmullRomCurve3([at(-reach, top), at(-reach, top + 0.3), at(0, top + 0.42), at(reach * 0.6, top + 0.32), at(reach * 0.7, (top + bottom) / 2), at(reach * 0.8, bottom + 0.004)], false, "centripetal");
      b.batch(new THREE.TubeGeometry(curve, 20, 0.02, 6, false), steel);
    }
  });
}

/** An in-ground pool of its own outline: a coping round it, tiles at the waterline, sides falling to a floor, the water, a ladder. */
const ingroundArea: Build = (b, _w, _d, h, _f, color, a) => {
  const ring = ccw(b.shape.area!);
  const base = POOL[color] ?? POOL.blue;
  const cw = 0.3;
  const inner = offsetRing(ring, -cw);
  b.add(slab(offsetRing(ring, 0), 0, h, inner), a);
  const yTop = h * 0.85;
  const yB = 0.002;
  const tiles = offsetRing(ring, -cw - 0.06);
  const floor = offsetRing(ring, -cw - 0.4);
  b.batch(skin(at3(inner, yTop), at3(tiles, yTop - 0.012), true, UP), mat(MOSAIC[color] ?? MOSAIC.blue, { roughness: 0.3 }));
  b.batch(skin(at3(tiles, yTop - 0.012), at3(floor, yB), true, UP), mat("#" + new THREE.Color(base).multiplyScalar(0.7).getHexString(), { roughness: 0.6 }));
  b.batch(flat(floor, yB), mat(base, { roughness: 0.6 }));
  const yW = h * 0.6;
  b.add(flat(inner, yW), clearWater());
  ladder(b, inner, h, yB, 0.18);
};

/** A quick-up pool of its own outline: walls sloping in to an inflated ring, the liner, the water. */
const quickupArea: Build = (b, _w, _d, h, f) => {
  const ring = ccw(b.shape.area!);
  const rt = Math.min(0.13, h * 0.17);
  const top = h - rt * 1.2;
  const topRing = offsetRing(ring, -0.12);
  const ringM = mat("#" + f.color.clone().lerp(new THREE.Color("#ffffff"), 0.12).getHexString(), { roughness: 0.3 });
  b.add(skin(at3(ring, 0), at3(topRing, top), true, (m) => V(m.x, 0, m.z)), f);
  b.add(wall(offsetRing(topRing, -0.012), 0, top, true), mat(LINER, { roughness: 0.5 }));
  b.add(flat(offsetRing(ring, -0.02), 0.004), mat(LINER, { roughness: 0.5 }));
  const tube = new THREE.CatmullRomCurve3(at3(topRing, h - rt), true, "centripetal");
  b.add(new THREE.TubeGeometry(tube, Math.max(48, topRing.length * 2), rt, 10, true), ringM);
  b.add(flat(offsetRing(topRing, -0.03), top - 0.05), clearWater());
};

/** A frame pool of its own outline: liner walls, the sleeve round the top rail, legs along it, the water. */
const frameArea: Build = (b, _w, _d, h, f) => {
  const ring = ccw(b.shape.area!);
  const rr = 0.022;
  const yR = h - rr - 0.006;
  const steel = mat("#dde1e5", { metalness: 0.55, roughness: 0.35 });
  const joint = mat("#8d939a", { roughness: 0.5 });
  b.add(wall(ring, 0, yR), f);
  b.add(wall(offsetRing(ring, -0.012), 0.01, yR, true), mat(LINER, { roughness: 0.55 }));
  b.add(flat(offsetRing(ring, -0.02), 0.004), mat(LINER, { roughness: 0.55 }));
  b.add(slab(offsetRing(ring, 0.025), yR - 0.07, h - (yR - 0.07), offsetRing(ring, -0.03)), mat("#" + f.color.clone().multiplyScalar(0.82).getHexString(), { roughness: 0.7 }));
  for (const s of spaced(ring, 0.8, true)) {
    const [x, z] = [s.p[0] + s.out[0] * 0.03, s.p[1] + s.out[1] * 0.03];
    b.batch(new THREE.CylinderGeometry(0.019, 0.019, yR - 0.08, 8), steel, new THREE.Matrix4().makeTranslation(x, 0.03 + (yR - 0.08) / 2, z));
    b.batch(new THREE.BoxGeometry(0.055, 0.09, 0.055), joint, new THREE.Matrix4().makeTranslation(x, yR - 0.035, z));
    b.batch(new THREE.BoxGeometry(0.06, 0.035, 0.09), joint, new THREE.Matrix4().makeTranslation(x, 0.0175, z));
  }
  b.add(flat(offsetRing(ring, -0.03), yR - 0.13), clearWater());
};

/** A steel-wall pool of its own outline: cladding boards, a rim on top, the liner with its band, the water, a ladder. */
const steelWallArea: Build = (b, _w, _d, h, f, color) => {
  const ring = ccw(b.shape.area!);
  const yRim = h - 0.045;
  const y0 = 0.07;
  const groove = mat(color === "oak" ? "#5a4330" : "#1c1d20", { roughness: 1 });
  b.add(wall(ring, y0, yRim), f);
  b.add(wall(offsetRing(ring, -0.01), 0, y0), mat("#2b2c2e", { roughness: 0.9 }));
  for (const s of spaced(ring, 0.14, true)) b.batch(new THREE.BoxGeometry(0.008, yRim - y0, 0.006), groove, new THREE.Matrix4().makeRotationY(-Math.atan2(s.along[1], s.along[0])).setPosition(s.p[0] + s.out[0] * 0.003, y0 + (yRim - y0) / 2, s.p[1] + s.out[1] * 0.003));
  b.add(slab(offsetRing(ring, 0.07), yRim, h - yRim, offsetRing(ring, -0.1)), f);
  const liner = offsetRing(ring, -0.09);
  b.add(wall(liner, yRim - 0.16, yRim, true), mat("#2f6f96", { roughness: 0.4 }));
  b.add(wall(liner, 0.01, yRim - 0.16, true), mat(LINER, { roughness: 0.5 }));
  b.add(flat(liner, 0.01), mat(LINER, { roughness: 0.5 }));
  b.add(flat(offsetRing(liner, -0.005), h - 0.2), clearWater());
  ladder(b, liner, h, 0.01, 0.2);
};

/** A paddling pool of its own outline: three stacked air rings, a floor, the water. */
const paddlingArea: Build = (b, _w, _d, h, _f, color) => {
  const ring = ccw(b.shape.area!);
  const rt = h / 6;
  const hex = ({ blue: "#3f8fd8", pink: "#ee8ab0", green: "#56b865", yellow: "#f2c72a" } as Record<string, string>)[color] ?? "#3f8fd8";
  const mid = offsetRing(ring, -rt);
  [mat(hex, { roughness: 0.3 }), mat("#f3f2ee", { roughness: 0.3 }), mat(hex, { roughness: 0.3 })].forEach((m, i) => {
    const curve = new THREE.CatmullRomCurve3(at3(mid, rt * (1 + 2 * i)), true, "centripetal");
    b.add(new THREE.TubeGeometry(curve, Math.max(36, mid.length * 2), rt * 1.02, 8, true), m);
  });
  b.add(flat(mid, 0.004), mat("#" + new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), 0.45).getHexString(), { roughness: 0.5 }));
  b.add(flat(offsetRing(mid, -rt * 0.55), rt * 3.6), clearWater());
};

/** A pool with an outline of its own drawn to it, else as it was. */
const shaped = (area: Build, plain: Build): Build => (b, ...rest) => (b.shape.area ? area(b, ...rest) : plain(b, ...rest));

export const BUILDERS: Record<string, Build> = {
  pond,
  stream,
  pool_inground: shaped(ingroundArea, POOLS.pool_inground),
  pool_quickup: shaped(quickupArea, POOLS.pool_quickup),
  pool_frame: shaped(frameArea, POOLS.pool_frame),
  pool_steel_wall: shaped(steelWallArea, POOLS.pool_steel_wall),
  paddling_pool: shaped(paddlingArea, POOLS.paddling_pool),
  // the clad pool: as a steel-wall pool of its outline (its boards, its rim)
  pool: shaped(steelWallArea, GARDEN.pool),
};
