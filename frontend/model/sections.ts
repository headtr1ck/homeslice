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
