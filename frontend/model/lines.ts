// Pieces and lights along a line (a hedge, a fence, a path, an LED strip): the line's points,
// its corners rounded if it is smooth, and the straight stretches it is drawn in.
import type { Tile } from "./tiles";
import type { Vec2 } from "./types";

/**
 * A line with its corners rounded: each round cuts every corner (a quarter in from both of
 * its sides), so after a few the line is a smooth curve; its ends stay where they are.
 */
export function smoothLine(points: Vec2[], rounds = 4): Vec2[] {
  let pts = points;
  for (let r = 0; r < rounds && pts.length > 2; r++) {
    const next: Vec2[] = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const q: Vec2 = [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25];
      const s: Vec2 = [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75];
      if (i > 0) next.push(q);
      if (i + 2 < pts.length) next.push(s);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

/** A stretch of a line: its middle, its length and its turn (degrees clockwise from east, as a piece's rotation lays its width along it). */
export interface Stretch {
  at: Vec2;
  length: number;
  rotation: number;
}

/**
 * The straight stretches a piece along the line is drawn in: one per stretch of a straight
 * line; along a smooth one, chords about `step` long. `overlap` lengthens each where it meets
 * the next (a hedge's or a path's corners closed, no gap), not at the line's two ends.
 */
export function lineStretches(points: Vec2[], smooth = false, overlap = 0, step = 0.5): Stretch[] {
  let pts = smooth ? smoothLine(points) : points;
  if (smooth) {
    // the curve's many small pieces joined into chords of about `step`
    const chords: Vec2[] = [pts[0]];
    let run = 0;
    for (let i = 1; i < pts.length; i++) {
      run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (run >= step || i === pts.length - 1) {
        chords.push(pts[i]);
        run = 0;
      }
    }
    pts = chords;
  }
  const out: Stretch[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const before = i > 0 ? overlap : 0;
    const after = i + 2 < pts.length ? overlap : 0;
    const mid = (after - before) / 2;
    out.push({ at: [(a[0] + b[0]) / 2 + ux * mid, (a[1] + b[1]) / 2 + uy * mid], length: len + before + after, rotation: (Math.atan2(uy, ux) * 180) / Math.PI });
  }
  return out;
}

/** A line moved sideways by `d` metres (positive: to its left, looking along it from its start), its corners kept. */
export function offsetLine(points: Vec2[], d: number): Vec2[] {
  const normal = (a: Vec2, b: Vec2): Vec2 => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // (plan y runs south: the left of east is north, −y)
    return [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
  };
  return points.map((p, i) => {
    const n0 = i > 0 ? normal(points[i - 1], p) : null;
    const n1 = i + 1 < points.length ? normal(p, points[i + 1]) : null;
    if (!n0 || !n1) {
      const n = (n0 ?? n1)!;
      return [p[0] + n[0] * d, p[1] + n[1] * d] as Vec2;
    }
    // at a corner: along the mitre, so both sides stay d away
    const m: Vec2 = [n0[0] + n1[0], n0[1] + n1[1]];
    const ml = Math.hypot(m[0], m[1]) || 1;
    const cos = (m[0] * n0[0] + m[1] * n0[1]) / ml;
    const k = d / Math.max(0.25, cos);
    return [p[0] + (m[0] / ml) * k, p[1] + (m[1] / ml) * k] as Vec2;
  });
}

/** A line's middle: the centre of the box round its points (a piece along it keeps its handle there). */
export function lineMiddle(points: Vec2[]): Vec2 {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/** What a piece along a line needs of a piece (the expanded house's furniture). */
interface Laid {
  type: string;
  at: Vec2;
  line?: Vec2[];
  smooth?: boolean;
  rotation: number;
  size: [number, number];
  options?: Record<string, string>;
}

/**
 * A piece as it is drawn: itself, or, laid along a line, one piece per stretch (its width
 * the stretch's length, turned along it). A hedge's and a path's stretches overlap by half
 * their depth where they meet, so corners close; a fence's posts meet. Each stretch grows its
 * own variant (a long hedge doesn't repeat), unless the piece names one.
 */
export function alongLine<T extends Laid>(f: T): T[] {
  // (a stream is drawn in one piece, its water running on)
  if (!f.line || f.line.length < 2 || f.type === "water") return [f];
  const overlap = f.type === "fence" ? 0 : f.size[1] / 2;
  return lineStretches(f.line, f.smooth, overlap).map((st, i) => {
    const { line: _line, smooth: _smooth, ...rest } = f;
    return { ...rest, at: st.at, rotation: ((st.rotation % 360) + 360) % 360, size: [st.length, f.size[1]], options: { variant: String((i % 9) + 1), ...f.options } } as unknown as T;
  });
}

/** A closed shape (an area's corners) with its corners rounded: each round cuts every corner, the closing one too. */
export function smoothRing(points: Vec2[], rounds = 4): Vec2[] {
  let pts = points;
  for (let r = 0; r < rounds && pts.length > 2; r++) {
    const next: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = next;
  }
  return pts;
}

/** A closed shape's area in square metres (its corners in either order). */
export function ringArea(points: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[i], points[(i + 1) % points.length]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

/** Whether a point lies inside a closed shape (any shape, its corners in either order). */
export function insideRing(points: Vec2[], p: Vec2): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = [points[i], points[j]];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** The box round some points: its smallest and largest corner. */
export function pointsBox(points: Vec2[]): { min: Vec2; max: Vec2 } {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

/** A piece's own shape in its frame (x east, z south of its centre, before it turns): the area it fills or the line it follows, rounded if it is smooth. */
export interface PieceShape {
  area?: Vec2[];
  line?: Vec2[];
  /** Light tiles as they are laid out (model/tiles.ts). */
  tiles?: Tile[];
  /** What a neon sign says. */
  text?: string;
}

/**
 * The shape a pond, a pool, a bed or a path fills (its area), or the line a stream follows,
 * in the piece's own frame: the builder draws it there and the piece then turns and moves
 * as any other. Undefined for a piece of its plain rectangle (and for hedges, fences and
 * paths along a line: they are drawn stretch by stretch).
 */
export function pieceShape(f: { type: string; at: Vec2; area?: Vec2[]; line?: Vec2[]; smooth?: boolean; tiles?: Tile[]; text?: string; rotation: number; mirror?: boolean }): PieceShape | undefined {
  if (f.tiles) return { tiles: f.tiles };
  if (f.text) return { text: f.text };
  const pts = f.area ?? (f.type === "water" ? f.line : undefined);
  if (!pts) return undefined;
  const a = (-f.rotation * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const local = pts.map(([x, y]): Vec2 => {
    const [dx, dy] = [x - f.at[0], y - f.at[1]];
    const lx = dx * c - dy * s;
    // (a mirrored piece flips its frame: its shape stays where it was drawn)
    return [f.mirror ? -lx : lx, dx * s + dy * c];
  });
  const round = (v: number) => Math.round(v * 1000) / 1000;
  if (f.area) return { area: (f.smooth ? smoothRing(local) : local).map(([x, z]) => [round(x), round(z)]) };
  return { line: (f.smooth ? smoothLine(local) : local).map(([x, z]) => [round(x), round(z)]) };
}
