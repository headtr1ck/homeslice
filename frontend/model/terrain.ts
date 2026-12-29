// A garden's terrain: the ground's height anywhere in it, from the heights at its corners and
// at points inside (RoomInput.ground). The ground passes through every corner and every point:
//  - the corners: straight along each edge between two corners, blended smoothly inside (mean
//    value coordinates, the polygon's own interpolation: corners on one tilted plane give that
//    plane, an even slope);
//  - the points: a thin-plate spline through them, held at the corners' surface along the edge
//    (the smoothest sheet through them all: hills, no cones);
//  - a point with a reach: lifts the ground round it only that far, fading out smoothly.
import { insideRing, smoothRing } from "./lines";
import { DEFAULT_KIND, resolveKind } from "./modern";
import type { FurnitureType, Ground, Vec2 } from "./types";

/** The ground's height at a point of the garden, in metres above (−: below) the house's ground. */
export type HeightAt = (p: Vec2) => number;

const flat: HeightAt = () => 0;
const made = new WeakMap<Ground, HeightAt>();

/** The garden's ground as a function of where (built once per ground). */
export function terrain(ground: Ground | undefined): HeightAt {
  if (!ground) return flat;
  let f = made.get(ground);
  if (!f) made.set(ground, (f = build(ground)));
  return f;
}

/** A garden's ground from its input: its corners (where they are, as written) with their heights, its points from `min` (its north-west corner). */
export function groundOf(room: { ground?: { corners?: number[]; points?: { at: [number, number]; height: number; reach?: number }[] } }, corners: Vec2[], min: Vec2): Ground | undefined {
  if (!room.ground) return undefined;
  return {
    corners: corners.map((at, k) => ({ at, height: room.ground!.corners?.[k] ?? 0 })),
    points: (room.ground.points ?? []).map((p) => ({ at: [min[0] + p.at[0], min[1] + p.at[1]] as Vec2, height: p.height, ...(p.reach ? { reach: p.reach } : {}) })),
  };
}

/** Whether a garden's ground is flat after all (every height 0). */
export function isFlat(ground: Ground | undefined): boolean {
  return !ground || (ground.corners.every((c) => c.height === 0) && ground.points.every((p) => p.height === 0));
}

function build(g: Ground): HeightAt {
  const poly = g.corners.map((c) => c.at);
  const hs = g.corners.map((c) => c.height);
  const corners: HeightAt = hs.every((h) => h === hs[0]) ? () => hs[0] : (p) => edgeBlend(poly, hs, p);
  // the points the sheet passes through (those with a reach are mounds on it, after)
  const free = g.points.filter((p) => !p.reach);
  const sheet = free.length ? spline(poly, free.map((p) => p.at), free.map((p) => p.height - corners(p.at))) : null;
  const base: HeightAt = sheet ? (p) => corners(p) + sheet(p) : corners;
  const mounds = g.points.filter((p) => p.reach && p.reach > 0).map((p) => ({ at: p.at, reach: p.reach!, lift: p.height - base(p.at) }));
  if (!mounds.length) return base;
  return (p) => {
    let h = base(p);
    for (const m of mounds) {
      const t = Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) / m.reach;
      if (t < 1) h += m.lift * (1 - t * t) ** 2;
    }
    return h;
  };
}

/**
 * The corners' heights blended over the polygon (mean value coordinates): exact at each
 * corner, straight along each edge, smooth inside; outside it, the nearest edge's height.
 */
export function edgeBlend(poly: Vec2[], hs: number[], p: Vec2): number {
  const n = poly.length;
  if (!insideRing(poly, p)) return nearestEdge(poly, hs, p);
  const s = poly.map(([x, y]) => [x - p[0], y - p[1]] as Vec2);
  const r = s.map(([x, y]) => Math.hypot(x, y));
  for (let i = 0; i < n; i++) if (r[i] < 1e-9) return hs[i];
  const tan: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const area = s[i][0] * s[j][1] - s[j][0] * s[i][1];
    const dot = s[i][0] * s[j][0] + s[i][1] * s[j][1];
    // on an edge: straight between its two corners
    if (Math.abs(area) < 1e-12 && dot < 0) return (r[j] * hs[i] + r[i] * hs[j]) / (r[i] + r[j]);
    tan.push((r[i] * r[j] - dot) / area);
  }
  let sum = 0;
  let wsum = 0;
  for (let i = 0; i < n; i++) {
    const w = (tan[(i - 1 + n) % n] + tan[i]) / r[i];
    sum += w * hs[i];
    wsum += w;
  }
  return Math.abs(wsum) > 1e-12 ? sum / wsum : nearestEdge(poly, hs, p);
}

/** The height on the polygon's edge nearest a point (straight between its corners). */
function nearestEdge(poly: Vec2[], hs: number[], p: Vec2): number {
  let best = Infinity;
  let h = hs[0];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    const [a, b] = [poly[i], poly[j]];
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len2));
    const d = Math.hypot(p[0] - (a[0] + (b[0] - a[0]) * t), p[1] - (a[1] + (b[1] - a[1]) * t));
    if (d < best) [best, h] = [d, hs[i] + (hs[j] - hs[i]) * t];
  }
  return h;
}

/** The thin-plate kernel: r² log r. */
const kernel = (r: number) => (r < 1e-9 ? 0 : r * r * Math.log(r));

/**
 * A thin-plate spline through `values` at `at`, held at 0 along the polygon's edge (sampled):
 * what the points add to the corners' surface, fading to nothing at the garden's edge.
 */
function spline(poly: Vec2[], at: Vec2[], values: number[]): HeightAt {
  // the edge, sampled (not too close to a point: it would fight it)
  let perimeter = 0;
  for (let i = 0; i < poly.length; i++) perimeter += Math.hypot(poly[(i + 1) % poly.length][0] - poly[i][0], poly[(i + 1) % poly.length][1] - poly[i][1]);
  const step = Math.max(0.5, perimeter / 120);
  const edge: Vec2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) edge.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const keep = edge.filter((e) => at.every((p) => Math.hypot(e[0] - p[0], e[1] - p[1]) > 0.3));
  const pts = [...at, ...keep];
  const rhs = [...values, ...keep.map(() => 0)];
  const n = pts.length;
  // [K P; Pᵀ 0] [w; a] = [v; 0]
  const size = n + 3;
  const A: number[][] = Array.from({ length: size }, () => new Array(size).fill(0));
  const b = new Array(size).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = kernel(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
    A[i][n] = A[n][i] = 1;
    A[i][n + 1] = A[n + 1][i] = pts[i][0];
    A[i][n + 2] = A[n + 2][i] = pts[i][1];
    b[i] = rhs[i];
  }
  const x = solve(A, b);
  if (!x) return () => 0;
  return (p) => {
    let v = x[n] + x[n + 1] * p[0] + x[n + 2] * p[1];
    for (let i = 0; i < n; i++) v += x[i] * kernel(Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    return v;
  };
}

/** Solves A x = b (Gaussian elimination with partial pivoting); null if it has no single answer. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const k = M[r][c] / M[c][c];
      if (k) for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
    x[r] = s / M[r][r];
  }
  return x;
}

/**
 * Contour lines of the ground every `interval` metres over a polygon (marching squares on a
 * grid of `cell`): for the plan. Each line a segment [a, b] with its height.
 */
export function contours(f: HeightAt, poly: Vec2[], interval = 0.25, cell = 0.25): { a: Vec2; b: Vec2; height: number }[] {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell));
  const ny = Math.max(1, Math.ceil((y1 - y0) / cell));
  const [dx, dy] = [(x1 - x0) / nx, (y1 - y0) / ny];
  const h: number[][] = [];
  for (let j = 0; j <= ny; j++) {
    h.push([]);
    for (let i = 0; i <= nx; i++) h[j].push(f([x0 + i * dx, y0 + j * dy]));
  }
  const all = h.flat();
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const out: { a: Vec2; b: Vec2; height: number }[] = [];
  if (hi - lo < 1e-6) return out;
  // (not at the very lowest or highest height: a line along an edge that lies there says nothing)
  for (let level = Math.ceil((lo + 1e-6) / interval) * interval; level < hi - 1e-6; level += interval) {
    // (exactly on a level: a hair above, so a flat stretch draws no line along every cell)
    const v = level + 1e-7;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c: [Vec2, number][] = [
          [[x0 + i * dx, y0 + j * dy], h[j][i]],
          [[x0 + (i + 1) * dx, y0 + j * dy], h[j][i + 1]],
          [[x0 + (i + 1) * dx, y0 + (j + 1) * dy], h[j + 1][i + 1]],
          [[x0 + i * dx, y0 + (j + 1) * dy], h[j + 1][i]],
        ];
        const cross: Vec2[] = [];
        for (let k = 0; k < 4; k++) {
          const [[pa, ha], [pb, hb]] = [c[k], c[(k + 1) % 4]];
          if (ha < v !== hb < v) {
            const t = (v - ha) / (hb - ha);
            cross.push([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t]);
          }
        }
        for (let k = 0; k + 1 < cross.length; k += 2) {
          const [a, b] = [cross[k], cross[k + 1]];
          if (insideRing(poly, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) out.push({ a, b, height: Math.round(level * 100) / 100 });
        }
      }
  }
  return out;
}

// ----- what lies on the slope, what is level -----

/** What the terrain needs of a piece of the garden (the expanded house's, plan coordinates). */
export interface GroundPiece {
  type: string;
  model?: string;
  at: Vec2;
  area?: Vec2[];
  smooth?: boolean;
  line?: Vec2[];
  size: [number, number];
  rotation: number;
  options?: Record<string, string>;
}

/** The built-in piece a garden piece is drawn as (its own, or its type's) and its options, older names as they are now. */
function kindOf(f: GroundPiece): { id?: string; options: Record<string, string> } {
  const named = f.model?.startsWith("modern:") ? f.model.slice(7) : f.model ? undefined : DEFAULT_KIND[f.type as FurnitureType];
  return named ? resolveKind(named, f.options) : { options: {} };
}

/**
 * Pieces that make the ground under them level, as built on a slope: a pond or a pool (water
 * lies level), a paved terrace or a deck of its own shape.
 */
export function levelsGround(f: GroundPiece): boolean {
  const { id, options } = kindOf(f);
  if (f.type === "water") return id !== "stream";
  return f.type === "garden_path" && !!f.area && id === "path_paving" && ["paving", "boardwalk"].includes(options.surface ?? "paving");
}

/** Pieces that lie along the slope, bent with the ground: paths, beds, gravel, streams. */
export function followsGround(f: GroundPiece): boolean {
  if (levelsGround(f)) return false;
  const kind = kindOf(f).id;
  return f.type === "garden_path" || (f.type === "flower_bed" && kind === "flower_bed") || (f.type === "water" && kind === "stream");
}

/** A piece's outline on the plan: its own area (rounded if smooth), or its turned rectangle. */
function outlineOf(f: GroundPiece): Vec2[] {
  if (f.area) return f.smooth ? smoothRing(f.area) : f.area;
  const a = (f.rotation * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const [w, d] = [f.size[0] / 2, f.size[1] / 2];
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([x, y]) => [f.at[0] + x * c - y * s, f.at[1] + x * s + y * c]);
}

/** How far a point is from an outline's edge. */
function edgeDistance(ring: Vec2[], p: Vec2): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len2));
    best = Math.min(best, Math.hypot(p[0] - (a[0] + (b[0] - a[0]) * t), p[1] - (a[1] + (b[1] - a[1]) * t)));
  }
  return best;
}

/** How wide the ground blends from a level spot back into the slope round it, in metres. */
const BLEND = 1.5;

/**
 * The garden's ground with its level spots: under a pond, a pool, a terrace or a deck, level at
 * the ground's height at its middle, blending back into the slope within 1.5 m round it.
 */
export function groundWith(base: HeightAt, pieces: GroundPiece[]): HeightAt {
  const spots = pieces.filter(levelsGround).map((f) => ({ ring: outlineOf(f), height: base(f.at) }));
  if (!spots.length) return base;
  return (p) => {
    // the nearest spot wins (inside one: its height)
    let best: { height: number; d: number } | null = null;
    for (const s of spots) {
      if (insideRing(s.ring, p)) return s.height;
      const d = edgeDistance(s.ring, p);
      if (d < BLEND && (!best || d < best.d)) best = { height: s.height, d };
    }
    if (!best) return base(p);
    const t = best.d / BLEND;
    const k = t * t * (3 - 2 * t);
    return best.height * (1 - k) + base(p) * k;
  };
}

const withPieces = new Map<string, HeightAt>();

/** A garden's ground with its level spots (built once per ground and level pieces: a few kept). */
export function gardenGround(ground: Ground | undefined, pieces: GroundPiece[]): HeightAt {
  if (!ground) return flat;
  const level = pieces.filter(levelsGround).map((f) => [f.at, f.area, f.smooth, f.size, f.rotation]);
  if (!level.length) return terrain(ground);
  const key = JSON.stringify([ground, level]);
  let f = withPieces.get(key);
  if (!f) {
    f = groundWith(terrain(ground), pieces);
    withPieces.set(key, f);
    if (withPieces.size > 16) withPieces.delete(withPieces.keys().next().value!);
  }
  return f;
}
