// What a section keeps. Its line may step: straight stretches across the view, joined by
// steps straight back or forth, so one cut can catch rooms that are not in one line. Each
// stretch keeps the strip of the plan across from it, beyond the line; a section with a
// depth keeps only so far, and what lies further back is drawn faded.

import { clipHalfPlane, signedArea } from "./geometry";
import type { House, Section, Side, Vec2 } from "./types";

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

/**
 * What a section does at a point of the plan: "near" (kept and drawn), "far" (beyond its
 * depth: drawn faded) or null (cut away). `margin` moves the cut back (labels keep clear of it).
 */
export function sectionAt(s: Section, p: Vec2, margin = 0): "near" | "far" | null {
  for (const st of sectionStrips(s)) {
    const u = p[0] * st.axis[0] + p[1] * st.axis[1];
    if (u < st.from || u > st.to) continue;
    const dist = st.n[0] * p[0] + st.n[1] * p[1] + st.c;
    if (dist < margin) return null;
    return s.depth !== undefined && dist > s.depth ? "far" : "near";
  }
  return null;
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
  walls: { a: Vec2; b: Vec2; normal: Vec2; thickness: number; height: number; extendStart: number; extendEnd: number; openings: { start: number; end: number; sill: number; height: number }[] }[];
  slabs: { outer: Vec2[]; holes: Vec2[][] }[];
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
export function sectionFaces(s: Section, src: CutSource): CutFace[] {
  const faces: CutFace[] = [];
  for (const st of sectionStrips(s)) {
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
      const p = (along: number, side: number): Vec2 => [w.a[0] + u[0] * along + w.normal[0] * t * side, w.a[1] + u[1] * along + w.normal[1] * t * side];
      const body = [p(-w.extendStart, -1), p(len + w.extendEnd, -1), p(len + w.extendEnd, 1), p(-w.extendStart, 1)];
      for (const [t0, t1] of stretches(lineInside(p0, d, body))) {
        // a door or window where the line crosses the wall: only below and above it
        const m = at((t0 + t1) / 2);
        const along = (m[0] - w.a[0]) * u[0] + (m[1] - w.a[1]) * u[1];
        const o = w.openings.find((x) => along > x.start && along < x.end);
        const solid: [number, number][] = o ? [[0, o.sill], [o.sill + o.height, w.height]] : [[0, w.height]];
        for (const [y0, y1] of solid) if (y1 - y0 > 1e-3) faces.push({ a: at(t0), b: at(t1), y0, y1: Math.min(y1, w.height) });
      }
    }
    for (const sl of src.slabs) for (const [t0, t1] of stretches(lineInside(p0, d, sl.outer, sl.holes))) faces.push({ a: at(t0), b: at(t1), y0: -src.slab, y1: 0 });
  }
  return faces;
}

/**
 * The rooms that get a label while a section is shown: those it shows, and rooms it keeps
 * whole that none of those stands in front of (across the view they would share a place).
 */
export function sectionLabelled(house: House, s: Section): Set<string> {
  const shown = sectionRooms(house, s);
  const axis = acrossAxis(s.look);
  const span = (poly: Vec2[]) => {
    const us = poly.map((p) => p[0] * axis[0] + p[1] * axis[1]);
    return [Math.min(...us), Math.max(...us)];
  };
  const out = new Set(shown);
  for (const level of house.levels) {
    const front = level.rooms.filter((r) => shown.has(`${level.id}/${r.id}`)).map((r) => span(r.polygon));
    for (const r of level.rooms) {
      const key = `${level.id}/${r.id}`;
      if (shown.has(key) || area(sectionParts(s, r.polygon)) < 0.05) continue;
      const [a, b] = span(r.polygon);
      if (!front.some(([c, d]) => Math.min(b, d) - Math.max(a, c) > 0.3)) out.add(key);
    }
  }
  return out;
}
