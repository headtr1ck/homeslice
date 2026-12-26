// What a section keeps. Its line may step: straight stretches across the view, joined by
// steps straight back or forth, so one cut can catch rooms that are not in one line. Each
// stretch keeps the strip of the plan across from it, beyond the line; a section with a
// depth keeps only so far, and what lies further back is drawn faded.

import { clipHalfPlane, edgeDistance, pointInPolygon, signedArea } from "./geometry";
import type { House, Section, Side, Vec2 } from "./types";
import { wallFoot } from "./walls";

/** The way one looks, on the plan. */
export const LOOK: Record<Side, Vec2> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** How far before its line a section cuts: walls on the line stay whole. */
export const CUT_SLACK = 0.02;

/**
 * One straight stretch of a section's line and the strip of the plan across from it: the
 * points p with `from ≤ axis·p ≤ to` (the first and last strips run on without end) and
 * `n·p + c ≥ 0` (beyond the line, n turned the way one looks).
 */
export interface Strip {
  n: Vec2;
  c: number;
  axis: Vec2;
  from: number;
  to: number;
}

/** The axis across the view: x when looking north or south, y when looking east or west. */
export function acrossAxis(look: Side): Vec2 {
  const d = LOOK[look];
  return [Math.abs(d[1]), Math.abs(d[0])];
}

/** The strips of a section, in order across the view. */
export function sectionStrips(s: Pick<Section, "line" | "look">): Strip[] {
  const d = LOOK[s.look];
  const axis = acrossAxis(s.look);
  const u = (p: Vec2) => p[0] * axis[0] + p[1] * axis[1];
  const pts = u(s.line[s.line.length - 1]) < u(s.line[0]) ? [...s.line].reverse() : s.line;
  const strips: Strip[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    // a step (straight back or forth) only joins two stretches
    if (u(b) - u(a) < 1e-6) continue;
    let n: Vec2 = [-(b[1] - a[1]), b[0] - a[0]];
    if (n[0] * d[0] + n[1] * d[1] < 0) n = [-n[0], -n[1]];
    const len = Math.hypot(n[0], n[1]);
    n = [n[0] / len, n[1] / len];
    strips.push({ n, c: -(n[0] * a[0] + n[1] * a[1]) + CUT_SLACK, axis, from: u(a), to: u(b) });
  }
  if (strips.length) {
    strips[0].from = -Infinity;
    strips[strips.length - 1].to = Infinity;
  }
  return strips;
}

/** The pieces of a polygon a section keeps (with its depth: only those before it), one per strip. */
export function sectionParts(s: Section, poly: Vec2[], margin = 0, withDepth = true): Vec2[][] {
  const parts: Vec2[][] = [];
  for (const st of sectionStrips(s)) {
    let q = poly;
    if (st.from > -Infinity) q = clipHalfPlane(q, st.axis, -st.from);
    if (st.to < Infinity) q = clipHalfPlane(q, [-st.axis[0], -st.axis[1]], st.to);
    q = clipHalfPlane(q, st.n, st.c - margin);
    if (withDepth && s.depth !== undefined) q = clipHalfPlane(q, [-st.n[0], -st.n[1]], s.depth - st.c);
    if (q.length) parts.push(q);
  }
  return parts;
}

const area = (parts: Vec2[][]) => parts.reduce((sum, q) => sum + Math.abs(signedArea(q)), 0);

/**
 * The rooms a section shows, as `level/room`: those its line cuts through, and with a depth
 * also those within it.
 */
export function sectionRooms(house: House, s: Section): Set<string> {
  const caught = new Set<string>();
  for (const level of house.levels)
    for (const r of level.rooms) {
      const whole = Math.abs(signedArea(r.polygon));
      const kept = area(sectionParts(s, r.polygon, 0, false));
      const cut = kept > 0.05 && kept < whole - 0.05;
      if (cut || (s.depth !== undefined && area(sectionParts(s, r.polygon)) > 0.05)) caught.add(`${level.id}/${r.id}`);
    }
  return caught;
}

/** Rooms (not gardens or voids) that no section shows, by level; empty without sections. */
export function roomsNoSectionShows(house: House): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!house.sections.length) return out;
  const caught = new Set(house.sections.flatMap((s) => [...sectionRooms(house, s)]));
  for (const level of house.levels)
    for (const r of level.rooms)
      if (r.kind === "room" && !caught.has(`${level.id}/${r.id}`)) (out.get(level.id) ?? out.set(level.id, []).get(level.id)!).push(r.id);
  return out;
}

/** Where a line (p0 + t·d) runs inside a polygon with holes: its stretches, as [t0, t1]. */
export function lineInside(p0: Vec2, d: Vec2, outer: Vec2[], holes: Vec2[][] = []): [number, number][] {
  const crossings = (poly: Vec2[]) => {
    const ts: number[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const e: Vec2 = [b[0] - a[0], b[1] - a[1]];
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) return;
      const w: Vec2 = [a[0] - p0[0], a[1] - p0[1]];
      const t = (w[0] * e[1] - w[1] * e[0]) / den;
      const s = (w[0] * d[1] - w[1] * d[0]) / den;
      // (a corner counts once: its edges meet it at s = 0 and s = 1)
      if (s >= 0 && s < 1) ts.push(t);
    });
    ts.sort((x, y) => x - y);
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 1e-9) out.push([ts[i], ts[i + 1]]);
    return out;
  };
  let inside = crossings(outer);
  for (const h of holes)
    for (const [h0, h1] of crossings(h))
      inside = inside.flatMap(([t0, t1]): [number, number][] => (h1 <= t0 || h0 >= t1 ? [[t0, t1]] : [...(h0 > t0 ? [[t0, h0] as [number, number]] : []), ...(h1 < t1 ? [[h1, t1] as [number, number]] : [])]));
  return inside;
}

/** What a floor offers a cut: its walls (with their doors and windows) and its slabs. */
export interface CutSource {
  walls: { a: Vec2; b: Vec2; normal: Vec2; thickness: number; height: number; floors?: [number, number]; extendStart: number; extendEnd: number; openings: { start: number; end: number; sill: number; height: number }[] }[];
  /** (`top`, `depth`: a slab of a room on its own floor height; else the level's) */
  slabs: { outer: Vec2[]; holes: Vec2[][]; top?: number; depth?: number }[];
  slab: number;
}

/** A face where a section cuts a wall or a slab: from a to b on the plan (in the cut), from y0 to y1 above the floor. */
export interface CutFace {
  a: Vec2;
  b: Vec2;
  y0: number;
  y1: number;
}

/**
 * The faces where a section cuts a floor's walls and slabs, a hair beyond its line (so they
 * stay): solid, as an architect draws a section, with gaps where a door or window is cut.
 */
export function stripFaces(strips: Strip[], src: CutSource): CutFace[] {
  const faces: CutFace[] = [];
  for (const st of strips) {
    const p0: Vec2 = [st.n[0] * (0.002 - st.c), st.n[1] * (0.002 - st.c)];
    const d: Vec2 = [-st.n[1], st.n[0]];
    // the strip's stretch of the line
    const du = d[0] * st.axis[0] + d[1] * st.axis[1];
    const u0 = p0[0] * st.axis[0] + p0[1] * st.axis[1];
    const ends = [(st.from - u0) / du, (st.to - u0) / du].map((t) => (Number.isFinite(t) ? t : t > 0 ? 1e6 : -1e6));
    const [lo, hi] = [Math.min(...ends), Math.max(...ends)];
    const at = (t: number): Vec2 => [p0[0] + d[0] * t, p0[1] + d[1] * t];
    const stretches = (intervals: [number, number][]) => intervals.map(([t0, t1]): [number, number] => [Math.max(t0, lo), Math.min(t1, hi)]).filter(([t0, t1]) => t1 - t0 > 1e-4);
    for (const w of src.walls) {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
      const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
      const t = w.thickness / 2;
      const foot = wallFoot(w);
      const p = (along: number, side: number): Vec2 => [w.a[0] + u[0] * along + w.normal[0] * t * side, w.a[1] + u[1] * along + w.normal[1] * t * side];
      const body = [p(-w.extendStart, -1), p(len + w.extendEnd, -1), p(len + w.extendEnd, 1), p(-w.extendStart, 1)];
      for (const [t0, t1] of stretches(lineInside(p0, d, body))) {
        // a door or window where the line crosses the wall: only below and above it
        const m = at((t0 + t1) / 2);
        const along = (m[0] - w.a[0]) * u[0] + (m[1] - w.a[1]) * u[1];
        const o = w.openings.find((x) => along > x.start && along < x.end);
        const solid: [number, number][] = o ? [[foot, o.sill], [o.sill + o.height, w.height]] : [[foot, w.height]];
        for (const [y0, y1] of solid) if (y1 - y0 > 1e-3) faces.push({ a: at(t0), b: at(t1), y0, y1: Math.min(y1, w.height) });
      }
    }
    for (const sl of src.slabs) for (const [t0, t1] of stretches(lineInside(p0, d, sl.outer, sl.holes))) faces.push({ a: at(t0), b: at(t1), y0: (sl.top ?? 0) - (sl.depth ?? src.slab), y1: sl.top ?? 0 });
  }
  return faces;
}

/** A strip of one floor: cut at the front of the room the section picks there (null: no room, cut at its line). */
export interface Column extends Strip {
  room: string | null;
  /** The section's strip it lies in (for its depth). */
  strip: number;
}

/**
 * How a section cuts one floor: the line only picks, in each stretch across, the room it
 * passes through; that room is shown whole, seen from the front (cut just inside its front
 * wall, so its furniture stays whole and its front wall goes). Where the line passes through
 * no room (a stairwell, outside), it cuts at the line.
 */
export function sectionColumns(s: Pick<Section, "line" | "look">, rooms: { id: string; polygon: Vec2[] }[], walls: { a: Vec2; b: Vec2; thickness: number }[]): Column[] {
  const strips = sectionStrips(s);
  const d = LOOK[s.look];
  const axis = acrossAxis(s.look);
  const u = (p: Vec2) => p[0] * axis[0] + p[1] * axis[1];
  const point = (uu: number, vv: number): Vec2 => [axis[0] * uu + d[0] * vv, axis[1] * uu + d[1] * vv];
  // every corner of a room, and where the line steps, starts a new stretch
  const cuts = [...new Set([...strips.flatMap((st) => [st.from, st.to]), ...rooms.flatMap((r) => r.polygon.map(u))].filter(Number.isFinite).map((x) => Math.round(x * 1e6) / 1e6))].sort((a, b) => a - b);
  const bounds = [-Infinity, ...cuts, Infinity];
  const columns: Column[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const [from, to] = [bounds[i], bounds[i + 1]];
    if (to - from < 1e-4) continue;
    const mid = from === -Infinity ? (to === Infinity ? 0 : to - 1) : to === Infinity ? from + 1 : (from + to) / 2;
    const k = strips.findIndex((st) => mid >= st.from && mid <= st.to);
    const st = strips[k];
    // where the line is in this stretch: on its strip's plane
    const lineV = (uu: number) => -(st.c + uu * (st.n[0] * axis[0] + st.n[1] * axis[1])) / (st.n[0] * d[0] + st.n[1] * d[1]);
    const q = point(mid, lineV(mid));
    const room = rooms.find((r) => pointInPolygon(q, r.polygon));
    const plain: Column = { ...st, from, to, room: null, strip: k };
    if (!room) {
      columns.push(plain);
      continue;
    }
    // the room's front at both ends of the stretch (a hair inside them): its front edge
    const front = (uu: number): Vec2 | null => {
      const vq = lineV(uu);
      const run = lineInside(point(uu, 0), d, room.polygon).find(([a, b]) => vq >= a - 1e-6 && vq <= b + 1e-6) ?? lineInside(point(uu, 0), d, room.polygon)[0];
      return run ? point(uu, run[0]) : null;
    };
    const ends = [from === -Infinity ? mid - 0.5 : from + Math.min(0.01, (to - from) / 4), to === Infinity ? mid + 0.5 : to - Math.min(0.01, (to - from) / 4)];
    const [f1, f2] = ends.map(front);
    if (!f1 || !f2) {
      columns.push(plain);
      continue;
    }
    let n: Vec2 = [-(f2[1] - f1[1]), f2[0] - f1[0]];
    if (n[0] * d[0] + n[1] * d[1] < 0) n = [-n[0], -n[1]];
    const len = Math.hypot(n[0], n[1]) || 1;
    n = [n[0] / len, n[1] / len];
    // just inside the front wall (the wall on that edge: half its thickness from the edge),
    // clear of its windows' sill boards
    const m: Vec2 = [(f1[0] + f2[0]) / 2, (f1[1] + f2[1]) / 2];
    const wall = walls.find((w) => {
      const wl = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
      const wu: Vec2 = [(w.b[0] - w.a[0]) / wl, (w.b[1] - w.a[1]) / wl];
      const along = (m[0] - w.a[0]) * wu[0] + (m[1] - w.a[1]) * wu[1];
      const off = Math.abs((m[0] - w.a[0]) * wu[1] - (m[1] - w.a[1]) * wu[0]);
      return off < 0.02 && along > -0.01 && along < wl + 0.01 && Math.abs(wu[0] * n[0] + wu[1] * n[1]) < 0.05;
    });
    const inset = (wall ? wall.thickness / 2 : 0) + 0.06;
    columns.push({ n, c: -(n[0] * f1[0] + n[1] * f1[1]) - inset, axis, from, to, room: room.id, strip: k });
  }
  // stretches cut alike, side by side: one
  const merged: Column[] = [];
  for (const c of columns) {
    const last = merged[merged.length - 1];
    if (last && last.room === c.room && last.strip === c.strip && Math.abs(last.n[0] - c.n[0]) < 1e-6 && Math.abs(last.n[1] - c.n[1]) < 1e-6 && Math.abs(last.c - c.c) < 1e-6) last.to = c.to;
    else merged.push({ ...c });
  }
  return merged;
}

/** Whether a floor's columns keep a point of the plan (and, with a depth, before it). */
export function columnAt(columns: Column[], strips: Strip[], depth: number | undefined, p: Vec2): boolean {
  const c = columns.find((x) => {
    const uu = p[0] * x.axis[0] + p[1] * x.axis[1];
    return uu >= x.from && uu <= x.to;
  });
  if (!c || c.n[0] * p[0] + c.n[1] * p[1] + c.c < 0) return false;
  const st = strips[c.strip];
  return depth === undefined || st.n[0] * p[0] + st.n[1] * p[1] + st.c <= depth;
}

/**
 * Whether a section shows what is at a plan point (a lamp, a person, a note): kept by the
 * cut and, where the line picks a room, in that room. What is in a room behind it is
 * hidden by its walls, and its notes would sit on the room shown. A point on a wall or
 * outside every room goes by the cut alone.
 */
export function sectionShows(columns: Column[], strips: Strip[], depth: number | undefined, rooms: { id: string; polygon: Vec2[] }[], p: Vec2): boolean {
  if (!columnAt(columns, strips, depth, p)) return false;
  const u = (c: Column) => p[0] * c.axis[0] + p[1] * c.axis[1];
  const col = columns.find((c) => u(c) >= c.from && u(c) <= c.to);
  if (!col?.room) return true;
  const room = rooms.find((r) => pointInPolygon(p, r.polygon));
  return !room || room.id === col.room;
}

/** A door or window a section marks: in a removed front wall (an outline) or in a side wall (seen edge on: its own sign). */
export interface OpeningMark {
  opening: string;
  kind: "front" | "side";
  /** Where it is drawn: across the cut, a hair beyond it (plan points). */
  a: Vec2;
  b: Vec2;
  y0: number;
  y1: number;
}

/**
 * The doors and windows of a floor's shown rooms that the drawing would not show: those in
 * the front walls a section removes (drawn as outlines where they are), and those in side
 * walls (seen edge on; drawn as a sign in the wall). Those in back walls show as they are.
 */
export function sectionOpenings(
  look: Side,
  columns: Column[],
  rooms: { id: string; polygon: Vec2[] }[],
  walls: { a: Vec2; b: Vec2; thickness: number; openings: { id: string; start: number; end: number; sill: number; height: number }[] }[],
): OpeningMark[] {
  const d = LOOK[look];
  const axis = acrossAxis(look);
  const u = (p: Vec2) => p[0] * axis[0] + p[1] * axis[1];
  // a point at a column's cut, across at uu (a hair beyond, so it stays)
  const atCut = (c: Column, uu: number): Vec2 => {
    const nd = c.n[0] * d[0] + c.n[1] * d[1];
    const v = (0.003 - c.c - uu * (c.n[0] * axis[0] + c.n[1] * axis[1])) / nd;
    return [axis[0] * uu + d[0] * v, axis[1] * uu + d[1] * v];
  };
  const marks: OpeningMark[] = [];
  for (const w of walls) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const wu: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const side = Math.abs(wu[0] * axis[0] + wu[1] * axis[1]) < 0.3;
    for (const o of w.openings) {
      const along = (o.start + o.end) / 2;
      const m: Vec2 = [w.a[0] + wu[0] * along, w.a[1] + wu[1] * along];
      // the shown room this door or window belongs to: on its edge, in a stretch it shows
      const col = columns.find((c) => {
        if (!c.room) return false;
        const room = rooms.find((r) => r.id === c.room);
        if (!room || edgeDistance(m, room.polygon) > 0.05) return false;
        const slack = side ? w.thickness / 2 + 0.01 : 0;
        return u(m) >= c.from - slack && u(m) <= c.to + slack;
      });
      if (!col) continue;
      if (side) {
        marks.push({ opening: o.id, kind: "side", a: atCut(col, u(m) - w.thickness / 2), b: atCut(col, u(m) + w.thickness / 2), y0: o.sill, y1: o.sill + o.height });
        continue;
      }
      // in front of the cut (its wall removed): an outline; behind it, it shows itself
      if (col.n[0] * m[0] + col.n[1] * m[1] + col.c >= 0) continue;
      const ends = [o.start, o.end].map((t) => u([w.a[0] + wu[0] * t, w.a[1] + wu[1] * t]));
      marks.push({ opening: o.id, kind: "front", a: atCut(col, Math.min(...ends)), b: atCut(col, Math.max(...ends)), y0: o.sill, y1: o.sill + o.height });
    }
  }
  return marks;
}

/** How near the front wall a piece counts as standing against it (metres from the wall's face). */
export const FRONT_REACH = 0.3;

/**
 * What a section does with a piece of furniture (its footprint's box on the plan): drawn as
 * it is, as an outline (it stands against the removed front wall, or hangs on it: it would
 * hide the room), or not at all (it stands where another room is shown).
 */
export function pieceInSection(columns: Column[], room: string, box: { min: Vec2; max: Vec2 }): "shown" | "outline" | "hidden" {
  const centre: Vec2 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2];
  const col = columns.find((c) => {
    const u = centre[0] * c.axis[0] + centre[1] * c.axis[1];
    return u >= c.from && u <= c.to;
  });
  // where the line passes through no room it cuts as it is
  if (!col || !col.room) return "shown";
  if (col.room !== room) return "hidden";
  const corners: Vec2[] = [box.min, [box.max[0], box.min[1]], box.max, [box.min[0], box.max[1]]];
  const nearest = Math.min(...corners.map((p) => col.n[0] * p[0] + col.n[1] * p[1] + col.c));
  // (the cut is a little inside the wall's face: what is nearer than the reach from the face)
  return nearest < FRONT_REACH - 0.06 ? "outline" : "shown";
}
