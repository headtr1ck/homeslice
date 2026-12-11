// Paths of their own shape (an area): a paved terrace with its slabs cut at the edge, a deck,
// crazy paving, a gravel garden. Without one each is drawn at its size as before (and the gravel,
// new, as a rectangle). Paths along a line are drawn stretch by stretch, each a rectangle.
import * as THREE from "three";
import { insideRing } from "../../model/lines";
import type { Vec2 } from "../../model/types";
import { mat, random } from "../modern";
import type { Build, Builder } from "../modern";
import { ccw, offsetRing, slab, wall } from "../outline";
import { BUILDERS as GARDEN_EXTRA } from "./garden-extra";
import { bbox, BUILDERS as OUTSIDE } from "./outside";

/** The part of an outline inside a convex box (Sutherland–Hodgman: the box's four sides cut it in turn). */
export function clipToBox(ring: Vec2[], x0: number, z0: number, x1: number, z1: number): Vec2[] {
  let pts = ring;
  const sides: [(p: Vec2) => boolean, (a: Vec2, c: Vec2) => Vec2][] = [
    [(p) => p[0] >= x0, (a, c) => [x0, a[1] + ((c[1] - a[1]) * (x0 - a[0])) / (c[0] - a[0])]],
    [(p) => p[0] <= x1, (a, c) => [x1, a[1] + ((c[1] - a[1]) * (x1 - a[0])) / (c[0] - a[0])]],
    [(p) => p[1] >= z0, (a, c) => [a[0] + ((c[0] - a[0]) * (z0 - a[1])) / (c[1] - a[1]), z0]],
    [(p) => p[1] <= z1, (a, c) => [a[0] + ((c[0] - a[0]) * (z1 - a[1])) / (c[1] - a[1]), z1]],
  ];
  for (const [inside, cross] of sides) {
    if (!pts.length) break;
    const out: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [a, c] = [pts[(i - 1 + pts.length) % pts.length], pts[i]];
      if (inside(c)) {
        if (!inside(a)) out.push(cross(a, c));
        out.push(c);
      } else if (inside(a)) out.push(cross(a, c));
    }
    pts = out;
  }
  return pts;
}

/** An outline's box. */
function box(ring: Vec2[]) {
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** A rectangle's outline, for a piece without one of its own. */
const rect = (w: number, d: number): Vec2[] => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];

/** Slabs in a running bond over the outline, those on its edge cut along it, on a dark bed that shows in the joints. */
const pavingArea: Build = (b, _w, _d, h, f) => {
  const ring = ccw(b.shape.area!);
  const rand = random(401);
  const gap = 0.008;
  b.batch(slab(offsetRing(ring, -0.002), 0, h * 0.6), mat("#3d3b38", { roughness: 1 }));
  const { x0, x1, z0, z1 } = box(ring);
  const [sw, sd] = [0.6, 0.4];
  for (let z = z0, r = 0; z < z1 - 0.01; z += sd, r++)
    for (let x = x0 - (r % 2 ? sw / 2 : 0); x < x1 - 0.01; x += sw) {
      const [a, c, e, g] = [x + gap / 2, z + gap / 2, x + sw - gap / 2, z + sd - gap / 2];
      const corners: Vec2[] = [[a, c], [e, c], [e, g], [a, g]];
      const top = h * (0.94 + rand() * 0.06);
      // whole inside: a plain box; on the edge: the slab cut along the outline
      if (corners.every((p) => insideRing(ring, p)) && !ring.some((p) => p[0] > a && p[0] < e && p[1] > c && p[1] < g)) bbox(b, e - a, top, g - c, (a + e) / 2, 0, (c + g) / 2, f);
      else {
        const cut = clipToBox(ring, a, c, e, g);
        if (cut.length >= 3) b.batch(slab(cut, 0, top), f);
      }
    }
};

/** Deck boards across the outline, each cut where it leaves it, a dark fascia round the edge. */
const boardwalkArea: Build = (b, _w, _d, h, f) => {
  const ring = ccw(b.shape.area!);
  const rand = random(409);
  const bh = h * 0.4;
  b.add(wall(offsetRing(ring, -0.01), 0, h - bh), mat("#3a332d", { roughness: 1 }));
  const { x0, x1, z0, z1 } = box(ring);
  const bw = 0.15;
  for (let z = z0 + bw / 2; z < z1; z += bw) {
    // where this board's line runs inside the outline: between pairs of crossings
    const xs: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const [a, c] = [ring[i], ring[(i + 1) % ring.length]];
      if (a[1] > z !== c[1] > z) xs.push(a[0] + ((c[0] - a[0]) * (z - a[1])) / (c[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // each run of the board cut along the outline at both its ends
      const [a, c] = [Math.max(x0, xs[k]) - 0.3, Math.min(x1, xs[k + 1]) + 0.3];
      const cut = clipToBox(ring, a, z - bw / 2 + 0.005, c, z + bw / 2 - 0.005);
      if (cut.length >= 3) b.batch(slab(cut, h - bh, bh * (0.92 + rand() * 0.08)), f);
    }
  }
};

/** Crazy paving: irregular flat stones over the outline, lawn showing between them. */
const steppingArea: Build = (b, _w, _d, h, f) => {
  const ring = ccw(b.shape.area!);
  const rand = random(587);
  const { x0, x1, z0, z1 } = box(ring);
  const tones = [f, mat("#" + (f as THREE.MeshStandardMaterial).color.clone().multiplyScalar(0.94).getHexString(), { roughness: 0.95 })];
  const cell = 0.4;
  const inner = offsetRing(ring, -0.12);
  for (let z = z0 + cell / 2; z < z1; z += cell)
    for (let x = x0 + cell / 2; x < x1; x += cell) {
      const [cx, cz] = [x + (rand() - 0.5) * cell * 0.3, z + (rand() - 0.5) * cell * 0.3];
      if (!insideRing(inner, [cx, cz])) continue;
      // a stone of five to seven corners, about the cell's size less a joint
      const n = 5 + Math.floor(rand() * 3);
      const r = cell * 0.5;
      const stone: Vec2[] = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + rand() * 0.4;
        const rr = r * (0.8 + rand() * 0.25);
        return [cx + Math.cos(a) * rr, cz + Math.sin(a) * rr];
      });
      b.batch(slab(stone, 0, h * (0.85 + rand() * 0.15)), tones[Math.floor(rand() * 2)]);
    }
};

/** Gravel: a bed of small stones over the outline (or its rectangle), a steel edge round it. */
function gravel(b: Builder, ring: Vec2[], h: number, f: THREE.MeshStandardMaterial) {
  const rand = random(613);
  b.batch(slab(ring, 0, h * 0.7), f);
  const { x0, x1, z0, z1 } = box(ring);
  const tones = [0.62, 0.85, 1.18].map((k) => mat("#" + f.color.clone().multiplyScalar(k).getHexString(), { roughness: 1 }));
  const count = Math.min(3500, Math.round((x1 - x0) * (z1 - z0) * 110));
  for (let i = 0; i < count; i++) {
    const [x, z] = [x0 + rand() * (x1 - x0), z0 + rand() * (z1 - z0)];
    if (!insideRing(ring, [x, z])) continue;
    const s = 0.018 + rand() * 0.02;
    const g = new THREE.IcosahedronGeometry(1, 0);
    b.batch(g, tones[i % 3], new THREE.Matrix4().compose(new THREE.Vector3(x, h * 0.7, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand() * 6, rand())), new THREE.Vector3(s * 1.3, s * 0.5, s)));
  }
  b.add(wall(ring, 0, h), mat("#3b3d40", { roughness: 0.6, metalness: 0.4 }));
}

const shaped = (area: Build, plain: Build): Build => (b, ...rest) => (b.shape.area ? area(b, ...rest) : plain(b, ...rest));

export const BUILDERS: Record<string, Build> = {
  path_paving: shaped(pavingArea, OUTSIDE.path_paving),
  path_boardwalk: shaped(boardwalkArea, OUTSIDE.path_boardwalk),
  path_stepping: shaped(steppingArea, GARDEN_EXTRA.path_stepping),
  path_gravel: (b, w, d, h, f) => gravel(b, ccw(b.shape.area ?? rect(w, d)), h, f),
};
