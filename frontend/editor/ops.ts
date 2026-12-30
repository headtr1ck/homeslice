// Pure editing operations on the input (short-form) model. They never mutate their input:
// each returns a new model, which keeps undo/redo trivial and makes them easy to test.

import { bbox, dist, edgeDistance, labelPoint, normalizeOrientation, pointInPolygon, project, signedArea } from "../model/geometry";
import { expandHouse } from "../model/expand";
import { LOOK } from "../model/sections";
import { FURNITURE, mountOf, surfaceUnder } from "../model/furniture";
import { lineMiddle, offsetLine, pointsBox } from "../model/lines";
import { edgeBlend } from "../model/terrain";
import { closedFaces, roomsOutline } from "../model/faces";
import { deriveWalls } from "../model/walls";
import type {
  RoofPartInput, CameraInput, Coord, EnergyInput, FacadeOpeningInput, FurnitureInput, HouseInput, InfoInput, LevelInput, LightType, OpeningInput, OpeningSource, OpeningType, PieceInput, RoomInput, ShapeInput, RobotInput, RoofInput, Side, Vec2, VerticalInput, WallInput, WallThickness } from "../model/types";
import { ROOM_READINGS } from "../model/types";

/** Points closer than this count as the same corner (shared by neighbouring rooms). */
export const SAME_POINT = 0.01;

const round = (v: number) => Math.round(v * 1000) / 1000;

export function clone<T>(v: T): T {
  return structuredClone(v);
}

function coord(model: HouseInput, c: Coord, axis: "x" | "y"): number {
  return typeof c === "number" ? c : model.grid?.[axis]?.[c] ?? 0;
}

/** A room's polygon in metres (positive orientation), whether it is stored as rect or polygon. */
export function roomPolygon(model: HouseInput, room: RoomInput): Vec2[] {
  if (room.polygon) return normalizeOrientation(room.polygon.map(([x, y]) => [coord(model, x, "x"), coord(model, y, "y")] as Vec2));
  if (room.rect) {
    const [x, y, w, d] = room.rect;
    const x0 = coord(model, x, "x");
    const y0 = coord(model, y, "y");
    return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
  }
  return [];
}

/** Stores a polygon back; axis-aligned rectangles stay `rect` (shorter, easier to read and write). */
export function setRoomPolygon(room: RoomInput, poly: Vec2[]): RoomInput {
  const p = poly.map(([x, y]) => [round(x), round(y)] as Vec2);
  const { min, max } = bbox(p);
  const isRect =
    p.length === 4 &&
    p.every(([x, y]) => (Math.abs(x - min[0]) < 1e-6 || Math.abs(x - max[0]) < 1e-6) && (Math.abs(y - min[1]) < 1e-6 || Math.abs(y - max[1]) < 1e-6));
  const out: RoomInput = { ...room };
  delete out.rect;
  delete out.polygon;
  if (isRect) out.rect = [min[0], min[1], round(max[0] - min[0]), round(max[1] - min[1])];
  else out.polygon = p;
  // a garden's corner heights follow their corners (stored in another order, or one added)
  if (room.ground?.corners) out.ground = { ...room.ground, corners: carriedHeights(room, out) };
  return out;
}

/** A room's corners as written: a rect's from the north-west (north-east, south-east, south-west), a polygon's as listed. */
export function writtenCorners(room: RoomInput, model?: HouseInput): Vec2[] {
  const c = (v: Coord, axis: "x" | "y") => (model ? coord(model, v, axis) : typeof v === "number" ? v : 0);
  if (room.polygon) return room.polygon.map(([x, y]) => [c(x, "x"), c(y, "y")] as Vec2);
  if (room.rect) {
    const [x, y, w, d] = room.rect;
    const [x0, y0] = [c(x, "x"), c(y, "y")];
    return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
  }
  return [];
}

/**
 * A garden's corner heights for its new shape: a corner where one was keeps its height; corners
 * moved (one dragged, the room moved, its corners stored the other way round) take the height of
 * the old corner nearest where they came from; a new corner the height of the ground where it is.
 * `from` maps an old corner to where it went (a turn, a mirror), if it is known.
 */
function carriedHeights(before: RoomInput, after: RoomInput, from?: (p: Vec2) => Vec2): number[] {
  const old = writtenCorners(before).map((p) => (from ? from(p) : p));
  const hs = old.map((_, k) => before.ground?.corners?.[k] ?? 0);
  const now = writtenCorners(after);
  const out: (number | undefined)[] = now.map(() => undefined);
  const used = new Set<number>();
  now.forEach((p, i) => {
    const k = old.findIndex((o, j) => !used.has(j) && dist(o, p) < 0.01);
    if (k >= 0) (out[i] = hs[k]), used.add(k);
  });
  const freeNew = now.map((_, i) => i).filter((i) => out[i] === undefined);
  const freeOld = old.map((_, j) => j).filter((j) => !used.has(j));
  if (freeNew.length && freeNew.length === freeOld.length) {
    // moved together: matched after the shift between where they were and where they are
    const mid = (pts: Vec2[]) => [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length] as Vec2;
    const [a, b] = [mid(freeOld.map((j) => old[j])), mid(freeNew.map((i) => now[i]))];
    for (const i of freeNew) {
      let best = -1;
      for (const j of freeOld) if (!used.has(j) && (best < 0 || dist([old[j][0] + b[0] - a[0], old[j][1] + b[1] - a[1]], now[i]) < dist([old[best][0] + b[0] - a[0], old[best][1] + b[1] - a[1]], now[i]))) best = j;
      out[i] = hs[best];
      used.add(best);
    }
  } else for (const i of freeNew) out[i] = Math.round(edgeBlend(old, hs, now[i]) * 100) / 100;
  return out.map((h) => h ?? 0);
}

// ----- a garden's terrain -----

/** A room of a level, by id (for the terrain's operations). */
function roomOf(m: HouseInput, levelId: string, roomId: string): RoomInput | undefined {
  return level(m, levelId).rooms.find((r) => r.id === roomId);
}

/** A garden's terrain on (every corner at the house's ground, to drag up or down) or off (flat again). */
export function setTerrain(model: HouseInput, levelId: string, roomId: string, on: boolean): HouseInput {
  const m = clone(model);
  const room = roomOf(m, levelId, roomId);
  if (!room) return m;
  if (on) room.ground = { corners: writtenCorners(room, m).map(() => 0), ...(room.ground?.points ? { points: room.ground.points } : {}) };
  else delete room.ground;
  return m;
}

/** One corner of a garden's terrain at a height (metres above, −: below, the house's ground). */
export function setCornerHeight(model: HouseInput, levelId: string, roomId: string, corner: number, height: number): HouseInput {
  const m = clone(model);
  const room = roomOf(m, levelId, roomId);
  if (!room?.ground) return m;
  const corners = room.ground.corners ?? writtenCorners(room, m).map(() => 0);
  corners[corner] = round(height);
  room.ground.corners = corners;
  return m;
}

/** A point of a garden's terrain added where `at` is on the plan, at the ground's height there plus `lift`; returns its index. */
export function addGroundPoint(model: HouseInput, levelId: string, roomId: string, at: Vec2, height: number): { model: HouseInput; index: number } {
  const m = clone(model);
  const room = roomOf(m, levelId, roomId);
  if (!room?.ground) return { model: m, index: -1 };
  const { min } = bbox(roomPolygon(m, room));
  const points = [...(room.ground.points ?? []), { at: [round(at[0] - min[0]), round(at[1] - min[1])] as [number, number], height: round(height) }];
  room.ground.points = points;
  return { model: m, index: points.length - 1 };
}

/** A point of a garden's terrain moved (`at` on the plan), lifted or lowered, its reach set (null: none). */
export function setGroundPoint(model: HouseInput, levelId: string, roomId: string, index: number, patch: { at?: Vec2; height?: number; reach?: number | null }): HouseInput {
  const m = clone(model);
  const room = roomOf(m, levelId, roomId);
  const point = room?.ground?.points?.[index];
  if (!room || !point) return m;
  const { min } = bbox(roomPolygon(m, room));
  if (patch.at) point.at = [round(patch.at[0] - min[0]), round(patch.at[1] - min[1])];
  if (patch.height !== undefined) point.height = round(patch.height);
  if (patch.reach === null) delete point.reach;
  else if (patch.reach !== undefined) point.reach = round(Math.max(0.2, patch.reach));
  return m;
}

export function deleteGroundPoint(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const m = clone(model);
  const room = roomOf(m, levelId, roomId);
  if (!room?.ground?.points) return m;
  room.ground.points = room.ground.points.filter((_, i) => i !== index);
  if (!room.ground.points.length) delete room.ground.points;
  return m;
}

export function level(model: HouseInput, levelId: string): LevelInput {
  const l = model.levels.find((x) => x.id === levelId);
  if (!l) throw new Error(`no level ${levelId}`);
  return l;
}

/** Polygon of an outline (or any rect/polygon shape). */
export function shapePolygon(model: HouseInput, shape: ShapeInput | "auto" | undefined): Vec2[] {
  return shape && shape !== "auto" ? roomPolygon(model, { id: "", ...shape }) : [];
}

/** Whether this level's outline follows its rooms (`outline: auto`). */
export function outlineIsAuto(model: HouseInput, levelId: string): boolean {
  const l = level(model, levelId);
  return l.outline === "auto" || (model.outline === "auto" && !l.outline);
}

/** The outline `auto` gives a level: the outer edge of its rooms, else the house's. */
export function autoOutline(model: HouseInput, levelId: string): Vec2[] {
  const own = roomsOutline(level(model, levelId).rooms.filter((r) => r.kind !== "outdoor").map((r) => roomPolygon(model, r)));
  return own.length ? own : houseOutlinePolygon(model);
}

/** The house's outline (façades, roof, new levels): the lowest level's when it is `auto`. */
export function houseOutlinePolygon(model: HouseInput): Vec2[] {
  if (model.outline !== "auto") return shapePolygon(model, model.outline);
  for (const l of model.levels) {
    const own = roomsOutline(l.rooms.filter((r) => r.kind !== "outdoor").map((r) => roomPolygon(model, r)));
    if (own.length) return own;
  }
  return [];
}

/**
 * An automatic outline made fixed (as it is now): the house's the lowest level's, and each
 * level whose rooms reach further (an overhang) gets its own. Or back to following the rooms.
 */
export function setOutlineAuto(model: HouseInput, auto: boolean): HouseInput {
  const m = clone(model);
  if (auto) {
    m.outline = "auto";
    for (const l of m.levels) delete l.outline;
    return m;
  }
  if (m.outline !== "auto") return m;
  const house = houseOutlinePolygon(model);
  const shapeOf = (poly: Vec2[]) => {
    const { id: _id, ...shape } = setRoomPolygon({ id: "" }, poly);
    return shape as ShapeInput;
  };
  for (const l of m.levels) {
    if (l.outline && l.outline !== "auto") continue;
    const own = outlineIsAuto(model, l.id) ? autoOutline(model, l.id) : house;
    const same = own.length === house.length && own.every((p) => house.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6));
    if (!same && own.length) l.outline = shapeOf(own);
    else delete l.outline;
  }
  m.outline = house.length ? shapeOf(house) : undefined;
  return m;
}

/**
 * The outline a level uses: its own, or the house outline shared by every level without
 * one. Editing it affects all `levels` listed.
 */
export function outlineScope(model: HouseInput, levelId: string): { owner: "house" | "level" | "auto"; levels: string[]; poly: Vec2[] } {
  const l = level(model, levelId);
  // following the rooms: editing it moves their corners on its edge, nothing else to write
  if (outlineIsAuto(model, levelId)) return { owner: "auto", levels: [levelId], poly: autoOutline(model, levelId) };
  if (l.outline) return { owner: "level", levels: [levelId], poly: shapePolygon(model, l.outline) };
  return { owner: "house", levels: model.levels.filter((x) => !x.outline).map((x) => x.id), poly: shapePolygon(model, model.outline) };
}

function writeOutline(m: HouseInput, levelId: string, owner: "house" | "level" | "auto", poly: Vec2[]) {
  if (owner === "auto") return;
  const { id: _id, ...shape } = setRoomPolygon({ id: "" }, poly);
  if (owner === "house") m.outline = shape;
  else level(m, levelId).outline = shape;
}

const onSegmentOf = (a: Vec2, b: Vec2) => (p: Vec2) => {
  const pr = project(p, a, b);
  return pr.distance < SAME_POINT && pr.t > -SAME_POINT && pr.t < pr.length + SAME_POINT;
};

function mapRooms(m: HouseInput, levelId: string, fn: (p: Vec2) => Vec2 | null) {
  const l = level(m, levelId);
  l.rooms = l.rooms.map((room) => {
    const poly = roomPolygon(m, room);
    const moved = poly.map((p) => fn(p) ?? p);
    return moved.some((p, i) => p !== poly[i]) ? setRoomPolygon(room, moved) : room;
  });
}

/**
 * Moves every room corner at `from` (shared corners move together) to `to`. A corner of
 * the outline moves the outline too, on every level sharing it.
 */
export function moveVertex(model: HouseInput, levelId: string, from: Vec2, to: Vec2, linked = true): HouseInput {
  const m = clone(model);
  const scope = outlineScope(m, levelId);
  const outlineCorner = scope.poly.some((p) => dist(p, from) < SAME_POINT);
  const at = (p: Vec2) => (dist(p, from) < SAME_POINT ? to : null);
  if (!outlineCorner) {
    mapRooms(m, levelId, at);
    return m;
  }
  // the floors above and below with their own outline cornered here too move along
  for (const other of linked ? [scope, ...otherScopes(model, scope)] : [scope]) {
    if (other !== scope && !other.poly.some((p) => at(p))) continue;
    for (const id of other.levels) mapRooms(m, id, at);
    writeOutline(m, other.levels[0], other.owner, other.poly.map((p) => at(p) ?? p));
  }
  return m;
}

/** The outlines of the other levels (each once: the house's shared one, a level's own, or auto). */
function otherScopes(model: HouseInput, scope: ReturnType<typeof outlineScope>): ReturnType<typeof outlineScope>[] {
  const out: ReturnType<typeof outlineScope>[] = [];
  const seen = new Set(scope.levels);
  for (const l of model.levels) {
    if (seen.has(l.id)) continue;
    const other = outlineScope(model, l.id);
    other.levels.forEach((id) => seen.add(id));
    out.push(other);
  }
  return out;
}

/**
 * Makes side `i` of a polygon (wall centre lines) `delta` metres longer by moving the
 * wall at its east or south end, like dragging it: neighbouring rooms follow.
 */
export function resizeSide(model: HouseInput, levelId: string, poly: Vec2[], i: number, delta: number): HouseInput {
  const n = poly.length;
  const p = poly[i];
  const q = poly[(i + 1) % n];
  const length = dist(p, q) || 1;
  const u: Vec2 = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
  if (u[0] + u[1] >= 0) return moveEdge(model, levelId, q, poly[(i + 2) % n], [u[0] * delta, u[1] * delta]);
  return moveEdge(model, levelId, poly[(i - 1 + n) % n], p, [-u[0] * delta, -u[1] * delta]);
}

/**
 * Moves a wall: every corner on the segment a–b (including T-junctions of neighbouring
 * rooms) moves by `delta`, so the rooms on both sides follow. A segment on the outline
 * moves the whole façade: the full outline edge, with every room along it, on every level
 * sharing the outline.
 */
export function moveEdge(model: HouseInput, levelId: string, a: Vec2, b: Vec2, delta: Vec2, linked = true): HouseInput {
  const m = clone(model);
  const scope = outlineScope(m, levelId);
  const edges = (poly: Vec2[]) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]] as [Vec2, Vec2]);
  const facade = edges(scope.poly).find(([p, q]) => onSegmentOf(p, q)(a) && onSegmentOf(p, q)(b));
  const shift = (p: Vec2): Vec2 => [p[0] + delta[0], p[1] + delta[1]];
  if (!facade) {
    const on = onSegmentOf(a, b);
    mapRooms(m, levelId, (p) => (on(p) ? shift(p) : null));
    return m;
  }
  const on = onSegmentOf(facade[0], facade[1]);
  for (const id of scope.levels) mapRooms(m, id, (p) => (on(p) ? shift(p) : null));
  writeOutline(m, levelId, scope.owner, scope.poly.map((p) => (on(p) ? shift(p) : p)));
  if (!linked) return m;
  // the same façade on the floors above and below (their own outline edge in line with
  // this one, side by side with it): it moves along
  const length = dist(facade[0], facade[1]);
  for (const other of otherScopes(model, scope)) {
    const same = edges(other.poly).filter(([p, q]) => {
      const [pp, pq] = [project(p, facade[0], facade[1]), project(q, facade[0], facade[1])];
      if (pp.distance > SAME_POINT || pq.distance > SAME_POINT) return false;
      return Math.min(Math.max(pp.t, pq.t), length) - Math.max(Math.min(pp.t, pq.t), 0) > SAME_POINT;
    });
    if (!same.length) continue;
    const onOther = (p: Vec2) => same.some(([x, y]) => onSegmentOf(x, y)(p));
    for (const id of other.levels) mapRooms(m, id, (p) => (onOther(p) ? shift(p) : null));
    writeOutline(m, other.levels[0], other.owner, other.poly.map((p) => (onOther(p) ? shift(p) : p)));
  }
  return m;
}

/**
 * Room corners lying just inside an outside wall (within `near`) where a room side runs
 * along it: two walls side by side, mostly a slip. Returns the rooms concerned, how far
 * off they are at most, and the house with those corners put on the outside wall.
 */
export function besideOutline(model: HouseInput, levelId: string, near = 0.3): { rooms: string[]; off: number; fixed: HouseInput } | null {
  const scope = outlineScope(model, levelId);
  if (scope.owner === "auto") return null;
  const l = level(model, levelId);
  const edges = scope.poly.map((p, i) => [p, scope.poly[(i + 1) % scope.poly.length]] as [Vec2, Vec2]);
  const inside = l.rooms.filter((r) => (r.kind ?? "room") === "room");
  const moves: { from: Vec2; to: Vec2 }[] = [];
  const rooms = new Set<string>();
  let off = 0;
  for (const r of inside) {
    const poly = roomPolygon(model, r);
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      for (const [a, b] of edges) {
        const [pp, pq] = [project(p, a, b), project(q, a, b)];
        if (pp.distance > near || pq.distance > near) continue;
        if (pp.distance < SAME_POINT && pq.distance < SAME_POINT) continue;
        // beside it along a good stretch, not just a corner nearby
        if (Math.min(Math.max(pp.t, pq.t), pp.length) - Math.max(Math.min(pp.t, pq.t), 0) < 0.5) continue;
        // (and nothing between, the room itself neither: a narrow room there is no slip)
        const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const foot = project(mid, a, b);
        const gap: Vec2 = [(mid[0] + a[0] + ((b[0] - a[0]) * foot.t) / foot.length) / 2, (mid[1] + a[1] + ((b[1] - a[1]) * foot.t) / foot.length) / 2];
        if (foot.distance > SAME_POINT && inside.some((o) => pointInPolygon(gap, roomPolygon(model, o)))) continue;
        const onto = (t: number): Vec2 => [round(a[0] + ((b[0] - a[0]) * t) / pp.length), round(a[1] + ((b[1] - a[1]) * t) / pp.length)];
        for (const [x, pr] of [[p, pp], [q, pq]] as const)
          if (pr.distance >= SAME_POINT && !moves.some((mv) => dist(mv.from, x) < SAME_POINT)) {
            moves.push({ from: x, to: onto(pr.t) });
            off = Math.max(off, pr.distance);
          }
        rooms.add(r.id);
      }
    });
  }
  if (!moves.length) return null;
  const fixed = clone(model);
  mapRooms(fixed, levelId, (p) => moves.find((mv) => dist(mv.from, p) < SAME_POINT)?.to ?? null);
  return { rooms: [...rooms], off, fixed };
}

/** Gives a level its own copy of the house outline (e.g. for an overhang), or drops it again. */
export function setOwnOutline(model: HouseInput, levelId: string, own: boolean): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  if (own && !l.outline && m.outline === "auto") {
    const { id: _id, ...shape } = setRoomPolygon({ id: "" }, autoOutline(model, levelId));
    l.outline = shape;
  } else if (own && !l.outline && m.outline) l.outline = clone(m.outline);
  if (!own) delete l.outline;
  return m;
}

/** Moves a level to a new position in the bottom-to-top list. */
export function moveLevel(model: HouseInput, levelId: string, toIndex: number): HouseInput {
  const m = clone(model);
  const from = m.levels.findIndex((l) => l.id === levelId);
  if (from < 0) return m;
  const [l] = m.levels.splice(from, 1);
  m.levels.splice(Math.max(0, Math.min(m.levels.length, toIndex)), 0, l);
  return m;
}

/**
 * Moves one piece of wall (e.g. the wall between two rooms) without dragging the rest of
 * the room sides it lies on: room sides containing the piece get corners at its ends
 * first, then only the piece moves.
 */
export function moveWallPiece(model: HouseInput, levelId: string, a: Vec2, b: Vec2, delta: Vec2): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const onPiece = onSegmentOf(a, b);
  const moved = (p: Vec2): Vec2 => [round(p[0] + delta[0]), round(p[1] + delta[1])];
  l.rooms = l.rooms.map((room) => {
    const poly = roomPolygon(m, room);
    const out: Vec2[] = [];
    let changed = false;
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      if (onPiece(p)) {
        const prev = poly[(i - 1 + poly.length) % poly.length];
        const tp = project(p, a, b).t;
        const len = dist(a, b);
        const inner = tp > SAME_POINT && tp < len - SAME_POINT;
        // where a neighbouring side runs along the piece, or past its end
        const runs = (x: Vec2) => {
          const pr = project(x, a, b);
          if (pr.distance > SAME_POINT) return "off";
          return (tp < SAME_POINT && pr.t < -SAME_POINT) || (tp > len - SAME_POINT && pr.t > len + SAME_POINT) ? "beyond" : "along";
        };
        const rp = runs(prev);
        const rq = runs(q);
        if (!inner && rp !== "along" && rq !== "along") {
          // only touches the piece at its end: stays put
          out.push(p);
        } else {
          // a T-junction keeps a corner that stays put on the side running past the end
          if (rp === "beyond") out.push(p);
          out.push(moved(p));
          if (rq === "beyond") out.push(p);
          changed = true;
        }
      } else out.push(p);
      // where the piece ends in the middle of this side, the side gets a step:
      // a corner that stays and one that moves with the wall
      const pa = project(a, p, q);
      const pb = project(b, p, q);
      if (pa.distance > SAME_POINT || pb.distance > SAME_POINT) return;
      const s0 = Math.max(0, Math.min(pa.t, pb.t));
      const s1 = Math.min(pa.length, Math.max(pa.t, pb.t));
      if (s1 - s0 < SAME_POINT) return;
      const at = (t: number): Vec2 => [p[0] + ((q[0] - p[0]) * t) / pa.length, p[1] + ((q[1] - p[1]) * t) / pa.length];
      if (s0 > SAME_POINT) out.push(at(s0), moved(at(s0)));
      if (s1 < pa.length - SAME_POINT) out.push(moved(at(s1)), at(s1));
      changed = true;
    });
    return changed ? setRoomPolygon(room, out) : room;
  });
  return m;
}

/** Inserts a corner on an edge of every room that has that edge (keeps neighbours connected). */
export function splitEdge(model: HouseInput, levelId: string, a: Vec2, b: Vec2, at: Vec2): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.rooms = l.rooms.map((room) => {
    const poly = roomPolygon(m, room);
    const out: Vec2[] = [];
    let changed = false;
    poly.forEach((p, i) => {
      out.push(p);
      const q = poly[(i + 1) % poly.length];
      const same = (dist(p, a) < SAME_POINT && dist(q, b) < SAME_POINT) || (dist(p, b) < SAME_POINT && dist(q, a) < SAME_POINT);
      if (same) {
        out.push(at);
        changed = true;
      }
    });
    return changed ? setRoomPolygon(room, out) : room;
  });
  return m;
}

/** Removes a corner from every room that has it (a room keeps at least 3 corners). */
export function removeVertex(model: HouseInput, levelId: string, at: Vec2): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  // every room with that corner: its neighbours joined directly
  l.rooms = l.rooms.map((room) => {
    const poly = roomPolygon(m, room);
    const out = poly.filter((p) => dist(p, at) >= SAME_POINT);
    return out.length !== poly.length && out.length >= 3 ? setRoomPolygon(room, out) : room;
  });
  // a drawn outline with that corner too (the floor's own, or the house's it uses)
  const scope = outlineScope(m, levelId);
  if (scope.owner !== "auto") {
    const out = scope.poly.filter((p) => dist(p, at) >= SAME_POINT);
    if (out.length !== scope.poly.length && out.length >= 3) writeOutline(m, levelId, scope.owner, out);
  }
  return m;
}

export function uniqueRoomId(l: LevelInput, base = "room"): string {
  const ids = new Set(l.rooms.map((r) => r.id));
  if (!ids.has(base)) return base;
  for (let i = 2; ; i++) if (!ids.has(`${base}_${i}`)) return `${base}_${i}`;
}

export function addRoom(model: HouseInput, levelId: string, poly: Vec2[], props: Partial<RoomInput> = {}): { model: HouseInput; id: string } {
  const m = clone(model);
  const l = level(m, levelId);
  const id = props.id ?? uniqueRoomId(l);
  l.rooms.push(setRoomPolygon({ ...props, id }, normalizeOrientation(poly)));
  return { model: m, id };
}

export function deleteRoom(model: HouseInput, levelId: string, roomId: string): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.rooms = l.rooms.filter((r) => r.id !== roomId);
  l.openings = (l.openings ?? []).filter((o) => o.room !== roomId);
  dropLostParts(m);
  return m;
}

/** Changes room properties; renaming the id also updates the openings that refer to it. */
export function updateRoom(model: HouseInput, levelId: string, roomId: string, patch: Partial<RoomInput>): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.rooms = l.rooms.map((r) => {
    if (r.id !== roomId) return r;
    const next = { ...r, ...patch };
    for (const [k, v] of Object.entries(patch)) if (v === undefined || v === "") delete (next as Record<string, unknown>)[k];
    return next;
  });
  if (patch.id && patch.id !== roomId) {
    for (const o of l.openings ?? []) if (o.room === roomId) o.room = patch.id;
    repoint(m, (key) => (key === `${levelId}/${roomId}` ? `${levelId}/${patch.id}` : key));
  }
  return m;
}

// ----- rooms made of several parts -----

/** The room a room is part of, as `level/room`. */
const mainKey = (levelId: string, r: RoomInput) => (!r.part_of || r.part_of.includes("/") ? r.part_of : `${levelId}/${r.part_of}`);

/** Points every part to the room `to` says instead of its main room (none: a room of its own again), written as short as it goes. */
function repoint(m: HouseInput, to: (key: string) => string | undefined) {
  for (const l of m.levels)
    for (const r of l.rooms) {
      const key = mainKey(l.id, r);
      if (!key) continue;
      const next = to(key);
      if (!next) delete r.part_of;
      else r.part_of = next.startsWith(`${l.id}/`) ? next.slice(l.id.length + 1) : next;
    }
}

/** Parts of rooms that are gone are rooms of their own. */
function dropLostParts(m: HouseInput) {
  const there = new Set(m.levels.flatMap((l) => l.rooms.map((r) => `${l.id}/${r.id}`)));
  repoint(m, (key) => (there.has(key) ? key : undefined));
}

/** Every part of the room this one belongs to, the main room first (only itself: it has no parts). */
export function roomParts(model: HouseInput, levelId: string, roomId: string): { level: string; room: RoomInput }[] {
  const all = model.levels.flatMap((l) => l.rooms.map((room) => ({ level: l.id, room, key: `${l.id}/${room.id}`, main: mainKey(l.id, room) })));
  const own = all.find((x) => x.key === `${levelId}/${roomId}`);
  const main = own?.main ?? own?.key;
  return all.filter((x) => x.key === main || x.main === main).sort((a, b) => Number(!!a.main) - Number(!!b.main)).map(({ level, room }) => ({ level, room }));
}

/** The area a room's devices are in: its own, else the one of the room it is part of. */
export const roomArea = (model: HouseInput, levelId: string, r: RoomInput) => r.area_id ?? (r.part_of ? roomParts(model, levelId, r.id)[0]?.room.area_id : undefined);

/** An entry that only opens the two rooms to each other. */
const plainlyOpen = (w: WallInput, a: string, b: string) => Object.keys(w).length === 1 && !!w.between?.includes(a) && w.between.includes(b);

/**
 * Merges `other` (with its own parts, if it has any) into `room`, wherever it is: one room on
 * cards, each part as it stands. The wall between two that touch goes, unless a door or window
 * is in it. Null: nothing to merge.
 */
export function mergeRooms(model: HouseInput, room: { level: string; room: string }, other: { level: string; room: string }): HouseInput | null {
  const m = clone(model);
  const mine = roomParts(m, room.level, room.room);
  const theirs = roomParts(m, other.level, other.room);
  if (!mine.length || !theirs.length || mine[0].room === theirs[0].room || [...mine, ...theirs].some((x) => x.room.kind === "void")) return null;
  const main = `${mine[0].level}/${mine[0].room.id}`;
  for (const x of theirs) x.room.part_of = main;
  repoint(m, (key) => key);
  const { house } = expandHouse(model);
  for (const l of m.levels) {
    const here = house?.levels.find((x) => x.id === l.id);
    const walls = here ? deriveWalls(here, house!.walls, []) : [];
    const indoor = (parts: typeof mine) => parts.filter((x) => x.level === l.id && (x.room.kind ?? "room") === "room").map((x) => x.room.id);
    for (const a of indoor(mine))
      for (const b of indoor(theirs)) {
        const between = walls.filter((w) => w.rooms.includes(a) && w.rooms.includes(b) && w.type !== "open");
        if (between.length && !between.some((w) => w.openings.length)) (l.walls ??= []).push({ between: [a, b] });
      }
  }
  return m;
}

/** Makes a part the main one of its room; without an area of its own it takes over the room's, with its name and sensors. */
export function makeMainPart(model: HouseInput, levelId: string, roomId: string): HouseInput {
  const m = clone(model);
  const parts = roomParts(m, levelId, roomId);
  const was = parts[0].room;
  const now = parts.find((x) => x.level === levelId && x.room.id === roomId)!.room;
  if (now === was) return m;
  if (!now.area_id) {
    // (a room without area and name goes by its id)
    if (!was.area_id) was.name ??= was.id;
    for (const k of ["area_id", "name", "display_name", ...ROOM_READINGS] as const) {
      const [a, b] = [was[k], now[k]];
      if (a === undefined) delete now[k];
      else now[k] = a;
      if (b === undefined) delete was[k];
      else was[k] = b;
    }
  }
  for (const x of parts) x.room.part_of = `${levelId}/${roomId}`;
  delete now.part_of;
  repoint(m, (key) => key);
  return m;
}

/** Makes a part a room of its own again, with a wall to the others it touches. */
export function separateRoom(model: HouseInput, levelId: string, roomId: string): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const others = roomParts(m, levelId, roomId).filter((x) => x.level === levelId && x.room.id !== roomId);
  for (const r of l.rooms) if (r.id === roomId) delete r.part_of;
  l.walls = l.walls?.filter((w) => !others.some((x) => plainlyOpen(w, roomId, x.room.id)));
  if (!l.walls?.length) delete l.walls;
  return m;
}

const OPPOSITE: Record<Side, Side> = { north: "south", south: "north", east: "west", west: "east" };

/**
 * Which sides (as seen from room `a`) of the boundary between rooms a and b are open,
 * according to the level's wall entries.
 */
export function openSides(model: HouseInput, levelId: string, a: string, b: string, allSides: Side[]): Side[] {
  const open = new Set<Side>();
  for (const w of level(model, levelId).walls ?? []) {
    if (!w.between || (w.type ?? "open") !== "open") continue;
    const [x, y] = w.between;
    if (!((x === a && y === b) || (x === b && y === a))) continue;
    if (!w.side) allSides.forEach((s) => open.add(s));
    else open.add(x === a ? w.side : OPPOSITE[w.side]);
  }
  return allSides.filter((s) => open.has(s));
}

/**
 * Opens or closes one side (seen from room `a`) of the boundary between rooms a and b.
 * Rewrites that pair's entries: one entry without side when everything is open.
 */
export function setBoundaryOpen(model: HouseInput, levelId: string, a: string, b: string, side: Side, open: boolean, allSides: Side[]): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const sides = new Set(openSides(m, levelId, a, b, allSides));
  if (open) sides.add(side);
  else sides.delete(side);
  // entries that open this pair are rewritten; walls with their own thickness stay
  const others = (l.walls ?? []).filter((w) => !(w.between && w.between.includes(a) && w.between.includes(b) && (w.type ?? "open") === "open"));
  const mine = sides.size === allSides.length ? [{ between: [a, b] as [string, string] }] : [...sides].map((s) => ({ between: [a, b] as [string, string], side: s }));
  l.walls = [...others, ...mine];
  if (!l.walls.length) delete l.walls;
  return m;
}

/** The own thickness of one side (seen from `a`) of the wall between two rooms, if set. */
const r2 = (p: Vec2): [number, number] => [round(p[0]), round(p[1])];
const sameLine = (l: [Vec2, Vec2], m: [Vec2, Vec2]) => {
  const d = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return (d(l[0], m[0]) < 0.02 && d(l[1], m[1]) < 0.02) || (d(l[0], m[1]) < 0.02 && d(l[1], m[0]) < 0.02);
};

/**
 * Which walls between two rooms are open, segment by segment: `open` the lines of the open
 * ones, of `count` in all. Settings for the pair (a side, all along) become per-segment ones,
 * so the others keep how they are; all open is one entry for the pair again.
 */
export function setOpenSegments(model: HouseInput, levelId: string, a: string, b: string, open: [Vec2, Vec2][], count: number): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const others = (l.walls ?? []).filter((w) => !(w.between && w.between.includes(a) && w.between.includes(b) && (w.type ?? "open") === "open"));
  const mine: WallInput[] = count > 0 && open.length >= count ? [{ between: [a, b] }] : open.map((line) => ({ between: [a, b] as [string, string], along: [r2(line[0]), r2(line[1])] as [[number, number], [number, number]] }));
  l.walls = [...others, ...mine];
  if (!l.walls.length) delete l.walls;
  return m;
}

/** One wall segment between two rooms with its own thickness; undefined: as the others. */
export function setSegmentThickness(model: HouseInput, levelId: string, a: string, b: string, line: [Vec2, Vec2], thickness: number | undefined): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.walls = (l.walls ?? []).filter((w) => !(w.between && w.type === "wall" && w.between.includes(a) && w.between.includes(b) && w.along && sameLine(w.along as [Vec2, Vec2], line)));
  if (thickness !== undefined) l.walls.push({ between: [a, b], along: [r2(line[0]), r2(line[1])], type: "wall", thickness: round(thickness) });
  if (!l.walls.length) delete l.walls;
  return m;
}

/** A segment's own thickness (an entry along it), if it has one. */
export function segmentThickness(model: HouseInput, levelId: string, a: string, b: string, line: [Vec2, Vec2]): number | undefined {
  return (level(model, levelId).walls ?? []).filter((w) => w.between && w.type === "wall" && w.between.includes(a) && w.between.includes(b) && w.along && sameLine(w.along as [Vec2, Vec2], line)).at(-1)?.thickness;
}

/** Whether the wall between two rooms is open all along (a slanted wall has no side to open alone). */
export function boundaryOpenAll(model: HouseInput, levelId: string, a: string, b: string): boolean {
  return (level(model, levelId).walls ?? []).some((w) => !!w.between && (w.type ?? "open") === "open" && !w.side && w.between.includes(a) && w.between.includes(b));
}

/** Opens (or builds) the wall between two rooms all along. */
export function setBoundaryOpenAll(model: HouseInput, levelId: string, a: string, b: string, open: boolean): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const others = (l.walls ?? []).filter((w) => !(w.between && w.between.includes(a) && w.between.includes(b) && (w.type ?? "open") === "open"));
  l.walls = open ? [...others, { between: [a, b] }] : others;
  if (!l.walls.length) delete l.walls;
  return m;
}

/** The thickness of the wall between two rooms on one side (seen from `a`), or all along (null). */
export function boundaryThickness(model: HouseInput, levelId: string, a: string, b: string, side: Side | null): number | undefined {
  let found: number | undefined;
  for (const w of level(model, levelId).walls ?? []) {
    if (!w.between || w.type !== "wall" || w.thickness === undefined) continue;
    const [x, y] = w.between;
    if (!((x === a && y === b) || (x === b && y === a))) continue;
    if (!w.side || (side && (x === a ? w.side : OPPOSITE[w.side]) === side)) found = w.thickness;
  }
  return found;
}

/** Gives one side (seen from `a`) of the wall between two rooms its own thickness; undefined: the house's. */
export function setBoundaryThickness(model: HouseInput, levelId: string, a: string, b: string, side: Side | null, thickness: number | undefined): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  if (!side) {
    // all along (a slanted wall): one entry for the pair
    l.walls = (l.walls ?? []).filter((w) => !(w.between && w.type === "wall" && w.between.includes(a) && w.between.includes(b)));
    if (thickness !== undefined) l.walls.push({ between: [a, b], type: "wall", thickness: round(thickness) });
    if (!l.walls.length) delete l.walls;
    return m;
  }
  const mine = (w: WallInput) => !!w.between && w.type === "wall" && w.between.includes(a) && w.between.includes(b) && (!w.side || (w.between[0] === a ? w.side : OPPOSITE[w.side]) === side);
  // an entry for all sides keeps applying to the others
  const whole = (l.walls ?? []).find((w) => mine(w) && !w.side);
  const rest = (l.walls ?? []).filter((w) => !mine(w));
  if (whole) for (const s of ["north", "south", "east", "west"] as Side[]) if (s !== side) rest.push({ ...whole, between: [a, b], side: s });
  if (thickness !== undefined) rest.push({ between: [a, b], side, type: "wall", thickness: round(thickness) });
  l.walls = rest;
  if (!l.walls.length) delete l.walls;
  return m;
}

/** Simple house-wide settings (undefined removes one). */
export function updateHouse(model: HouseInput, patch: Partial<Pick<HouseInput, "north" | "name" | "display_name" | "weather" | "snow_depth">>): HouseInput {
  const m = clone(model);
  Object.assign(m, patch);
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (m as unknown as Record<string, unknown>)[k];
  return m;
}

/** Marks a cover as reporting its position the other way round (or not). */
export function setCoverInverted(model: HouseInput, cover: string, inverted: boolean): HouseInput {
  const m = clone(model);
  const list = (m.inverted_covers ?? []).filter((c) => c !== cover);
  if (inverted) list.push(cover);
  if (list.length) m.inverted_covers = list;
  else delete m.inverted_covers;
  return m;
}

/** House-wide wall thicknesses (metres); undefined: the default. */
export function setWallThickness(model: HouseInput, patch: Partial<WallThickness>): HouseInput {
  const m = clone(model);
  const next = { ...(m.walls ?? {}), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (next as Record<string, unknown>)[k];
  if (Object.keys(next).length) m.walls = next;
  else delete m.walls;
  return m;
}

/** Sides of the house shared with a neighbour (for the whole house, or one level). */
export function setPartyWalls(model: HouseInput, sides: Side[], levelId?: string): HouseInput {
  const m = clone(model);
  const target: { party_walls?: Side[] } = levelId ? level(m, levelId) : m;
  if (sides.length) target.party_walls = [...sides];
  else delete target.party_walls;
  return m;
}

/** Default sill and height for a type of opening; undefined fields go back to the built-in default. */
export function setOpeningDefaults(model: HouseInput, type: OpeningType, patch: { sill?: number; height?: number }): HouseInput {
  const m = clone(model);
  const all = { ...(m.opening_defaults ?? {}) };
  const next = { ...(all[type] ?? {}), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (next as Record<string, unknown>)[k];
  if (Object.keys(next).length) all[type] = next;
  else delete all[type];
  if (Object.keys(all).length) m.opening_defaults = all;
  else delete m.opening_defaults;
  return m;
}

/**
 * A wall piece's spot against the nearest wall of its room: its back on the wall's inside
 * face, turned to face into the room. `inner` is the room inside its walls.
 */
export function wallSnap(inner: Vec2[], p: Vec2, depth: number): { at: Vec2; rotation: number } | null {
  let best: { d: number; foot: Vec2; n: Vec2 } | null = null;
  inner.forEach((a, i) => {
    const b = inner[(i + 1) % inner.length];
    const len = dist(a, b);
    if (len < 0.2) return;
    const u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const t = Math.max(0, Math.min(len, (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]));
    const foot: Vec2 = [a[0] + u[0] * t, a[1] + u[1] * t];
    const d = dist(foot, p);
    // the normal that points into the room
    let n: Vec2 = [-u[1], u[0]];
    const mid: Vec2 = [(a[0] + b[0]) / 2 + n[0] * 0.01, (a[1] + b[1]) / 2 + n[1] * 0.01];
    if (!insidePolygon(mid, inner)) n = [u[1], -u[0]];
    if (!best || d < best.d) best = { d, foot, n };
  });
  if (!best) return null;
  const { foot, n } = best as { d: number; foot: Vec2; n: Vec2 };
  // rotation 0 has the back to the north; the back goes against the wall (-n)
  const rotation = ((Math.round((Math.atan2(-n[0], n[1]) * 180) / Math.PI) % 360) + 360) % 360;
  return { at: [round(foot[0] + (n[0] * depth) / 2), round(foot[1] + (n[1] * depth) / 2)], rotation };
}

/** Floor pieces that usually stand with their back to a wall (a fridge, a bed, a sofa). */
export const AGAINST_WALL = new Set<string>(["sofa", "tv", "shelf", "kitchen", "fridge", "bed", "bed_single", "wardrobe", "desk", "bathtub", "shower", "toilet", "sink", "washer", "dryer"]);

/**
 * Where a piece clicked in the library goes in its room: a free spot (over none of
 * `others`, and off `label`, the room's name, where it can be) as near to `near` as can be.
 * With `wall`, it stands with its back against a wall (turned to face into the room) if
 * one has room for it. Null when the room has no space for it at all.
 */
export function freeSpot(inner: Vec2[], size: [number, number], others: Footprint[], near: Vec2, opts: { wall?: boolean; label?: Footprint } = {}): { at: Vec2; rotation: number } | null {
  const step = 0.1;
  const overlap = (a: Footprint, b: Footprint) =>
    Math.min(a.c[0] + a.half[0], b.c[0] + b.half[0]) - Math.max(a.c[0] - a.half[0], b.c[0] - b.half[0]) > 0.01 &&
    Math.min(a.c[1] + a.half[1], b.c[1] + b.half[1]) - Math.max(a.c[1] - a.half[1], b.c[1] - b.half[1]) > 0.01;
  // the whole footprint in the room: its corners, the middles of its sides and its centre (a few mm in)
  const fits = (f: Footprint) => {
    const [hx, hy] = [f.half[0] - 0.005, f.half[1] - 0.005];
    for (const [sx, sy] of [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [0, 0]])
      if (!insidePolygon([f.c[0] + sx * hx, f.c[1] + sy * hy], inner)) return false;
    return true;
  };
  let best: { score: number; at: Vec2; rotation: number } | null = null;
  const offer = (c: Vec2, rotation: number, extra: number) => {
    const half = footprintHalf(size, rotation) ?? ([Math.max(...size) / 2, Math.max(...size) / 2] as Vec2);
    const f = { c, half };
    if (!fits(f) || others.some((o) => overlap(f, o))) return;
    // over the room's name only when nothing else is free
    const score = dist(c, near) + extra + (opts.label && overlap(f, opts.label) ? 100 : 0);
    if (!best || score < best.score - 1e-9) best = { score, at: [round(c[0]), round(c[1])], rotation };
  };
  if (opts.wall)
    inner.forEach((a, i) => {
      const b = inner[(i + 1) % inner.length];
      const len = dist(a, b);
      if (len < size[0]) return;
      const u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      // the normal that points into the room; rotation 0 has the back to the north
      let n: Vec2 = [-u[1], u[0]];
      const mid: Vec2 = [(a[0] + b[0]) / 2 + n[0] * 0.01, (a[1] + b[1]) / 2 + n[1] * 0.01];
      if (!insidePolygon(mid, inner)) n = [u[1], -u[0]];
      const rotation = ((Math.round((Math.atan2(-n[0], n[1]) * 180) / Math.PI) % 360) + 360) % 360;
      for (let t = size[0] / 2; t <= len - size[0] / 2 + 1e-9; t += step)
        offer([a[0] + u[0] * t + (n[0] * size[1]) / 2, a[1] + u[1] * t + (n[1] * size[1]) / 2], rotation, 0);
    });
  // anywhere in the room (only if no wall has room, when a wall was asked for)
  const { min, max } = bbox(inner);
  for (let x = min[0] + step / 2; x < max[0]; x += step) for (let y = min[1] + step / 2; y < max[1]; y += step) offer([x, y], 0, opts.wall ? 50 : 0);
  return best;
}

/**
 * Mirrors a piece along the plan's x (left–right) or y (top–bottom) axis. Pieces only
 * know one mirror (left–right in their own frame): front–back is that plus a half turn.
 */
export function flipFurniture(f: FurnitureInput, axis: "x" | "y"): Partial<FurnitureInput> {
  const turned = (((f.rotation ?? 0) % 180) + 180) % 180 === 90;
  const own = (axis === "x") !== turned; // the flip is the piece's own left–right one
  return { mirror: f.mirror ? undefined : true, ...(own ? {} : { rotation: ((f.rotation ?? 0) + 180) % 360 }) };
}

/** A piece's footprint for snapping: its centre and half size along x and y. */
export interface Footprint {
  c: Vec2;
  half: Vec2;
}

/** Half sizes along x and y of a piece turned by a multiple of 90° (null otherwise). */
export function footprintHalf(size: [number, number], rotation: number): Vec2 | null {
  const r = ((rotation % 360) + 360) % 360;
  if (r % 90 !== 0) return null;
  return r % 180 === 0 ? [size[0] / 2, size[1] / 2] : [size[1] / 2, size[0] / 2];
}

/**
 * Snaps a dragged piece: its sides to wall faces (`walls`, axis-aligned segments) and
 * to other pieces (touching them or lined up with them), its centre to theirs and to
 * `centres` (e.g. the room's middle). Each axis snaps on its own, within `tol` metres.
 */
export function snapFurniture(
  piece: Footprint,
  walls: [Vec2, Vec2][],
  others: Footprint[],
  centres: Vec2[],
  tol: number,
  /** Whether a point is in the room: a piece only goes against a wall from the room's side. */
  inRoom?: (p: Vec2) => boolean,
): { c: Vec2; guide: { x?: number; y?: number } } {
  // the smallest move per axis wins
  const best: [{ d: number; at?: number }, { d: number; at?: number }] = [{ d: Infinity }, { d: Infinity }];
  const offer = (axis: 0 | 1, d: number, at: number) => {
    if (Math.abs(d) <= tol && Math.abs(d) < Math.abs(best[axis].d)) best[axis] = { d, at };
  };
  const lo = (f: Footprint, axis: 0 | 1) => f.c[axis] - f.half[axis];
  const hi = (f: Footprint, axis: 0 | 1) => f.c[axis] + f.half[axis];
  const overlaps = (f: Footprint, a0: number, a1: number, axis: 0 | 1, margin = 0) => Math.min(hi(f, axis), a1) - Math.max(lo(f, axis), a0) > -margin;
  for (const [a, b] of walls) {
    // a wall along y (constant x) snaps x, if it runs beside the piece; walls drawn a few
    // millimetres off straight (up to about 2°) count too
    for (const axis of [0, 1] as const) {
      const other = (1 - axis) as 0 | 1;
      const run = b[other] - a[other];
      if (Math.abs(a[axis] - b[axis]) > 1e-6 && Math.abs(a[axis] - b[axis]) > Math.abs(run) * 0.035) continue;
      if (!overlaps(piece, Math.min(a[other], b[other]), Math.max(a[other], b[other]), other)) continue;
      // the face where the piece runs along it: its nearest point decides, so the piece stays out of the wall
      const faceAt = (q: number) => (Math.abs(run) < 1e-9 ? a[axis] : a[axis] + ((b[axis] - a[axis]) * (Math.max(Math.min(a[other], b[other]), Math.min(Math.max(a[other], b[other]), q)) - a[other])) / run);
      const ends = [faceAt(lo(piece, other)), faceAt(hi(piece, other))];
      // which side of the face the room is on (a piece never snaps into the wall behind it)
      const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const probe: Vec2 = [...mid] as Vec2;
      probe[axis] += 0.05;
      const roomAbove = inRoom ? inRoom(probe) : null;
      if (roomAbove !== false) {
        const face = Math.max(...ends);
        offer(axis, face - lo(piece, axis), face);
      }
      if (roomAbove !== true) {
        const face = Math.min(...ends);
        offer(axis, face - hi(piece, axis), face);
      }
    }
  }
  for (const o of others) {
    for (const axis of [0, 1] as const) {
      const other = (1 - axis) as 0 | 1;
      // only pieces nearby in the other direction (a row of cabinets, a chair at a table)
      if (!overlaps(piece, lo(o, other), hi(o, other), other, 1)) continue;
      for (const [mine, edge] of [
        [lo(piece, axis), hi(o, axis)], // touching on one side
        [hi(piece, axis), lo(o, axis)], // …or the other
        [lo(piece, axis), lo(o, axis)], // lined up
        [hi(piece, axis), hi(o, axis)],
        [piece.c[axis], o.c[axis]], // centred
      ])
        offer(axis, edge - mine, edge);
    }
  }
  for (const c of centres) for (const axis of [0, 1] as const) offer(axis, c[axis] - piece.c[axis], c[axis]);
  const guide: { x?: number; y?: number } = {};
  if (best[0].at !== undefined) guide.x = best[0].at;
  if (best[1].at !== undefined) guide.y = best[1].at;
  return { c: [piece.c[0] + (best[0].at !== undefined ? best[0].d : 0), piece.c[1] + (best[1].at !== undefined ? best[1].d : 0)], guide };
}

function insidePolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ----- free-standing walls -----

/** Indexes of a level's free-standing walls in its `walls` list. */
export function freeWallIndexes(model: HouseInput, levelId: string): number[] {
  return (level(model, levelId).walls ?? []).flatMap((w, i) => (w.line && (w.type ?? "wall") === "wall" ? [i] : []));
}

/** The level's free-standing railings (lines with type railing), by their place in `walls`. */
export function railingIndexes(model: HouseInput, levelId: string): number[] {
  return (level(model, levelId).walls ?? []).flatMap((w, i) => (w.line && w.type === "railing" ? [i] : []));
}

export function addFreeWall(model: HouseInput, levelId: string, a: Vec2, b: Vec2): { model: HouseInput; index: number } {
  const m = clone(model);
  const l = level(m, levelId);
  l.walls = [...(l.walls ?? []), { line: [[round(a[0]), round(a[1])], [round(b[0]), round(b[1])]] }];
  return { model: m, index: l.walls.length - 1 };
}

export function updateFreeWall(model: HouseInput, levelId: string, index: number, patch: { line?: [Vec2, Vec2]; thickness?: number; type?: "wall" | "railing"; railing?: "glass" | "metal" | "wood" }): HouseInput {
  const m = clone(model);
  const w = level(m, levelId).walls?.[index];
  if (!w?.line) return m;
  // a wall or a railing (a railing has no thickness; a wall no railing style)
  if (patch.type === "railing") {
    w.type = "railing";
    delete w.thickness;
  } else if (patch.type === "wall") {
    delete w.type;
    delete w.railing;
  }
  if ("railing" in patch) {
    if (patch.railing && patch.railing !== "metal") w.railing = patch.railing;
    else delete w.railing;
  }
  if (patch.line) w.line = patch.line.map((p) => [round(p[0]), round(p[1])]) as [Vec2, Vec2];
  if ("thickness" in patch && w.type !== "railing") {
    if (patch.thickness === undefined) delete w.thickness;
    else w.thickness = round(patch.thickness);
  }
  return m;
}

export function deleteFreeWall(model: HouseInput, levelId: string, index: number): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.walls = (l.walls ?? []).filter((_, i) => i !== index);
  if (!l.walls.length) delete l.walls;
  return m;
}

// ----- openings -----

export function addOpening(model: HouseInput, levelId: string, opening: OpeningInput): { model: HouseInput; source: OpeningSource } {
  const m = clone(model);
  const l = level(m, levelId);
  l.openings = [...(l.openings ?? []), opening];
  return { model: m, source: { kind: "level", index: l.openings.length - 1 } };
}

/** The editable fields of an opening, as the level sees it (covers are per level for façades). */
export function readOpening(model: HouseInput, levelId: string, src: OpeningSource): OpeningInput | null {
  if (src.kind === "level") return level(model, levelId).openings?.[src.index] ?? null;
  const f = model.facade_openings?.[src.index];
  if (!f) return null;
  // its own fields (style, hinge, split…) as they are; covers, contacts, locks and blinds this level's
  const { id: _id, levels: _levels, covers, contacts, tilts, locks, blinds, ...own } = f;
  const opening: OpeningInput = { ...own, room: "", cover: covers?.[levelId], contact: contacts?.[levelId], tilt: tilts?.[levelId], lock: locks?.[levelId], blind: blinds?.[levelId] };
  for (const k of Object.keys(opening) as (keyof OpeningInput)[]) if (opening[k] === undefined) delete opening[k];
  return opening;
}

/**
 * Changes an opening. For a façade opening, geometry changes apply to every level
 * sharing it, while cover and contact are set for this level only.
 */
export function updateOpening(model: HouseInput, levelId: string, src: OpeningSource, patch: Partial<OpeningInput>): HouseInput {
  const m = clone(model);
  const clean = <T extends object>(o: T) => {
    for (const [k, v] of Object.entries(o)) if (v === undefined || v === "") delete (o as Record<string, unknown>)[k];
    return o;
  };
  if (src.kind === "level") {
    const list = level(m, levelId).openings ?? [];
    list[src.index] = clean({ ...list[src.index], ...patch });
    return m;
  }
  const f = m.facade_openings![src.index];
  const { cover, contact, tilt, lock, blind, room: _room, side: _side, ...geometry } = patch;
  Object.assign(f, geometry);
  if ("cover" in patch) f.covers = clean({ ...f.covers, [levelId]: cover }) as Record<string, string>;
  if ("contact" in patch) f.contacts = clean({ ...f.contacts, [levelId]: contact }) as Record<string, string>;
  if ("tilt" in patch) f.tilts = clean({ ...f.tilts, [levelId]: tilt }) as Record<string, string>;
  if ("lock" in patch) f.locks = clean({ ...f.locks, [levelId]: lock }) as Record<string, string>;
  if ("blind" in patch) f.blinds = clean({ ...f.blinds, [levelId]: blind }) as Record<string, string>;
  clean(f);
  return m;
}

/** Removes an opening from this level (a façade opening stays on the other levels). */
export function deleteOpening(model: HouseInput, levelId: string, src: OpeningSource): HouseInput {
  const m = clone(model);
  if (src.kind === "level") {
    const l = level(m, levelId);
    l.openings = (l.openings ?? []).filter((_, i) => i !== src.index);
    if (!l.openings.length) delete l.openings;
    return m;
  }
  const f = m.facade_openings![src.index];
  f.levels = f.levels.filter((x) => x !== levelId);
  if (!f.levels.length) m.facade_openings!.splice(src.index, 1);
  if (!m.facade_openings!.length) delete m.facade_openings;
  return m;
}

/**
 * Puts an outside door or window on these levels: a level's own opening becomes a
 * stacked façade opening (its position then counts from the house outline's corner);
 * a façade opening just changes its levels. Blinds and contacts stay per level.
 */
export function setOpeningLevels(model: HouseInput, levelId: string, src: OpeningSource, levels: string[]): { model: HouseInput; source: OpeningSource } {
  const m = clone(model);
  const order = (ids: string[]) => m.levels.map((l) => l.id).filter((id) => ids.includes(id) || id === levelId);
  if (src.kind === "facade") {
    const f = m.facade_openings?.[src.index];
    if (!f) return { model: m, source: src };
    f.levels = order(levels);
    for (const key of ["covers", "contacts", "tilts", "locks", "blinds"] as const) {
      const map = f[key];
      if (!map) continue;
      for (const id of Object.keys(map)) if (!f.levels.includes(id)) delete map[id];
      if (!Object.keys(map).length) delete f[key];
    }
    return { model: m, source: src };
  }
  const l = level(m, levelId);
  const o = l.openings?.[src.index];
  const room = o && l.rooms.find((r) => r.id === o.room);
  if (!o || !room) return { model: m, source: src };
  const along = o.side === "north" || o.side === "south" ? 0 : 1;
  const house = houseOutlinePolygon(m);
  const base = bbox(house.length ? house : outlineScope(m, levelId).poly).min[along];
  // (how it looks and opens goes with it; blinds, sensors and locks are this level's)
  const { room: _room, cover: _cover, contact: _contact, tilt: _tilt, lock: _lock, blind: _blind, ...same } = o;
  const f: FacadeOpeningInput = {
    ...same,
    at: round(bbox(roomPolygon(m, room)).min[along] + o.at - base),
    levels: order(levels),
    ...(o.cover ? { covers: { [levelId]: o.cover } } : {}),
    ...(o.contact ? { contacts: { [levelId]: o.contact } } : {}),
    ...(o.tilt ? { tilts: { [levelId]: o.tilt } } : {}),
    ...(o.lock ? { locks: { [levelId]: o.lock } } : {}),
    ...(o.blind ? { blinds: { [levelId]: o.blind } } : {}),
  };
  l.openings = l.openings!.filter((_, i) => i !== src.index);
  if (!l.openings.length) delete l.openings;
  m.facade_openings = [...(m.facade_openings ?? []), f];
  return { model: m, source: { kind: "facade", index: m.facade_openings.length - 1 } };
}

// ----- snapping -----

export interface SnapContext {
  /** Grid step in metres (0 = off). */
  grid: number;
  /** Corners to snap to (this level and the level below). */
  points: Vec2[];
  /** x and y values to align with (auto 90°: neighbouring corners' coordinates). */
  align: { x: number[]; y: number[] };
  /** Snap distance in metres (depends on zoom). */
  tolerance: number;
  /** Corners the snapped point is joined to by a wall: it keeps that wall at 0°, 45°, 90°… */
  anchors?: Vec2[];
  /** Walls (centre lines) to snap onto: a wall ending on another's middle meets it exactly. */
  segments?: [Vec2, Vec2][];
}

export interface Snapped {
  p: Vec2;
  /** What it snapped to, for the hint next to the cursor. */
  kind: "point" | "wall" | "angle" | "align" | "grid" | "free";
  /** The corner snapped to (kind "point"). */
  target?: Vec2;
  /** Coordinates it lined up with (kind "align"), for guide lines. */
  alignX?: number;
  alignY?: number;
  /** Diagonal walls it snapped to (kind "angle"), from their corner to the point. */
  rays?: [Vec2, Vec2][];
}

/** Snaps a value to the nearest target within tolerance; null if none. */
export function snapValue(v: number, targets: number[], tolerance: number): number | null {
  let best: number | null = null;
  for (const t of targets) if (Math.abs(t - v) < tolerance && (best === null || Math.abs(t - v) < Math.abs(best - v))) best = t;
  return best;
}

export function snap(p: Vec2, ctx: SnapContext): Snapped {
  let best: Vec2 | null = null;
  let bestD = ctx.tolerance;
  for (const q of ctx.points) {
    const d = dist(p, q);
    if (d < bestD) [best, bestD] = [q, d];
  }
  if (best) return { p: [best[0], best[1]], kind: "point", target: [best[0], best[1]] };
  const ax = snapValue(p[0], ctx.align.x, ctx.tolerance);
  const ay = snapValue(p[1], ctx.align.y, ctx.tolerance);
  const g = (v: number) => (ctx.grid > 0 ? Math.round(v / ctx.grid) * ctx.grid : v);
  const angled = snapAngle(p, ctx, ax, ay, g);
  const onWall = snapOnWall(p, ctx, angled, ax, ay, g);
  if (onWall) return onWall;
  if (angled) return angled;
  if (ax !== null || ay !== null)
    return { p: [round(ax ?? g(p[0])), round(ay ?? g(p[1]))], kind: "align", ...(ax !== null ? { alignX: ax } : {}), ...(ay !== null ? { alignY: ay } : {}) };
  if (ctx.grid > 0) return { p: [round(g(p[0])), round(g(p[1]))], kind: "grid" };
  return { p, kind: "free" };
}

/**
 * Onto the nearest wall within reach: where the straight (or 45°) line from the anchor
 * crosses it, else at an aligned coordinate along it, else on the grid along it, else the
 * nearest point of it.
 */
function snapOnWall(p: Vec2, ctx: SnapContext, angled: Snapped | null, ax: number | null, ay: number | null, g: (v: number) => number): Snapped | null {
  let best: { a: Vec2; b: Vec2; q: Vec2; d: number } | null = null;
  for (const [a, b] of ctx.segments ?? []) {
    const { distance, t, length } = project(p, a, b);
    if (length < 1e-9 || t < -1e-6 || t > length + 1e-6 || distance >= ctx.tolerance || (best && distance >= best.d)) continue;
    const u: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    best = { a, b, q: [a[0] + u[0] * t, a[1] + u[1] * t], d: distance };
  }
  if (!best) return null;
  const { a, b } = best;
  const on = (q: Vec2) => {
    const { distance, t, length } = project(q, a, b);
    return distance < 1e-6 && t > -1e-6 && t < length + 1e-6;
  };
  const result = (q: Vec2, extra: Partial<Snapped> = {}): Snapped => ({ p: [round(q[0]), round(q[1])], kind: "wall", target: [round(q[0]), round(q[1])], ...extra });
  // the line drawn from its anchor: where it meets the wall
  if (angled && ctx.anchors?.length) {
    const from = ctx.anchors[0];
    const d: Vec2 = [angled.p[0] - from[0], angled.p[1] - from[1]];
    const w: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const den = d[0] * w[1] - d[1] * w[0];
    if (Math.abs(den) > 1e-9) {
      const t = ((a[0] - from[0]) * w[1] - (a[1] - from[1]) * w[0]) / den;
      const q: Vec2 = [from[0] + d[0] * t, from[1] + d[1] * t];
      if (on(q) && dist(q, p) < ctx.tolerance * 1.5) return result(q, { rays: angled.rays, alignX: angled.alignX, alignY: angled.alignY });
    }
  }
  const vertical = Math.abs(a[0] - b[0]) < 1e-9;
  const horizontal = Math.abs(a[1] - b[1]) < 1e-9;
  if (vertical) {
    const y = ay ?? g(best.q[1]);
    if (on([a[0], y])) return result([a[0], y], ay !== null ? { alignY: ay } : {});
  }
  if (horizontal) {
    const x = ax ?? g(best.q[0]);
    if (on([x, a[1]])) return result([x, a[1]], ax !== null ? { alignX: ax } : {});
  }
  return result(best.q);
}

/**
 * Keeps the walls to `ctx.anchors` straight or at 45°: the point moves onto the nearest
 * such line through an anchor when it is close (onto the crossing of two of them, or of
 * one with an aligned coordinate; else along it on the grid).
 */
function snapAngle(p: Vec2, ctx: SnapContext, ax: number | null, ay: number | null, g: (v: number) => number): Snapped | null {
  const step = Math.PI / 4;
  const rays: { a: Vec2; u: Vec2 }[] = [];
  for (const a of ctx.anchors ?? []) {
    if (dist(p, a) < ctx.tolerance * 2) continue;
    const angle = Math.round(Math.atan2(p[1] - a[1], p[0] - a[0]) / step) * step;
    const u: Vec2 = [Math.round(Math.cos(angle) * 1e9) / 1e9, Math.round(Math.sin(angle) * 1e9) / 1e9];
    const t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
    if (dist(p, [a[0] + u[0] * t, a[1] + u[1] * t]) < ctx.tolerance) rays.push({ a, u });
  }
  if (!rays.length) return null;
  const result = (q: Vec2, used: typeof rays): Snapped => {
    const r: Snapped = { p: [round(q[0]), round(q[1])], kind: "align" };
    for (const { a, u } of used) {
      if (u[0] === 0) r.alignX = a[0];
      else if (u[1] === 0) r.alignY = a[1];
      else (r.rays ??= []).push([a, r.p]), (r.kind = "angle");
    }
    if (ax !== null && r.p[0] === round(ax)) r.alignX ??= ax;
    if (ay !== null && r.p[1] === round(ay)) r.alignY ??= ay;
    return r;
  };
  // two walls: where they cross
  for (let i = 0; i < rays.length; i++)
    for (let j = i + 1; j < rays.length; j++) {
      const [r1, r2] = [rays[i], rays[j]];
      const den = r1.u[0] * r2.u[1] - r1.u[1] * r2.u[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = ((r2.a[0] - r1.a[0]) * r2.u[1] - (r2.a[1] - r1.a[1]) * r2.u[0]) / den;
      const q: Vec2 = [r1.a[0] + r1.u[0] * t, r1.a[1] + r1.u[1] * t];
      if (dist(p, q) < ctx.tolerance * 1.5) return result(q, [r1, r2]);
    }
  const { a, u } = rays[0];
  // on the line: at an aligned coordinate, or else on the grid
  if (u[0] === 0) return result([a[0], ay ?? g(p[1])], [rays[0]]);
  if (u[1] === 0) return result([ax ?? g(p[0]), a[1]], [rays[0]]);
  const slope = u[1] / u[0];
  if (ax !== null) return result([ax, a[1] + (ax - a[0]) * slope], [rays[0]]);
  if (ay !== null) return result([a[0] + (ay - a[1]) / slope, ay], [rays[0]]);
  const x = a[0] + g(p[0] - a[0]);
  return result([x, a[1] + (x - a[0]) * slope], [rays[0]]);
}

// ----- readouts -----

export const area = (poly: Vec2[]) => Math.abs(signedArea(poly));

/** Interior angle at corner i in degrees (positively oriented polygon). */
export function cornerAngle(poly: Vec2[], i: number): number {
  const p = poly[(i - 1 + poly.length) % poly.length];
  const q = poly[i];
  const r = poly[(i + 1) % poly.length];
  const a1 = Math.atan2(p[1] - q[1], p[0] - q[0]);
  const a2 = Math.atan2(r[1] - q[1], r[0] - q[0]);
  let deg = ((a1 - a2) * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return deg;
}

// ----- history -----

export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(private limit = 200) {}

  push(previous: T) {
    this.past.push(previous);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  undo(current: T): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(current);
    return prev;
  }

  redo(current: T): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(current);
    return next;
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }
}

// ----- houses and levels -----

/** "Living Room" → "living_room": ids are lower-case letters, digits and _. */
export function slug(text: string, fallback = "item"): string {
  const s = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return s || fallback;
}

export function uniqueId(taken: Iterable<string>, base: string): string {
  const ids = new Set(taken);
  if (!ids.has(base)) return base;
  for (let i = 2; ; i++) if (!ids.has(`${base}_${i}`)) return `${base}_${i}`;
}

export interface AreaSeed {
  area_id: string;
  name: string;
}

/** Area names that are most likely outside (English and German). */
const OUTDOOR = /garden|garten|terrace|terrasse|patio|balcon|balkon|yard|deck|porch|veranda|pool|driveway|einfahrt|outdoor|outside|au(ss|ß)en|hof\b|wintergarden|wintergarten/i;

export const looksOutdoor = (a: AreaSeed) => OUTDOOR.test(a.name) || OUTDOOR.test(a.area_id);

/**
 * Placeholder rooms for areas: a grid of rectangles filling `rect` (x, y, width, depth),
 * sharing walls, so a new level starts as a valid plan the user only has to reshape.
 * Areas that sound like outside (garden, terrace, …) become outdoor areas in a 3 m strip
 * south of the house.
 */
export function layoutRooms(rect: [number, number, number, number], areas: AreaSeed[], taken: string[] = []): RoomInput[] {
  const [x0, y0, w, d] = rect;
  const ids = [...taken];
  const make = (a: AreaSeed, r: [number, number, number, number], props: Partial<RoomInput> = {}): RoomInput => {
    const id = uniqueId(ids, slug(a.area_id, "room"));
    ids.push(id);
    return { id, area_id: a.area_id, ...props, rect: r };
  };
  const indoor = areas.filter((a) => !looksOutdoor(a));
  const outdoor = areas.filter(looksOutdoor);
  const snap = (v: number) => Math.round(v * 20) / 20;
  const rooms: RoomInput[] = [];
  if (indoor.length) {
    const cols = Math.max(1, Math.round(Math.sqrt((indoor.length * w) / d)));
    const rows = Math.ceil(indoor.length / cols);
    indoor.forEach((a, i) => {
      const row = Math.floor(i / cols);
      // the last row shares the full width between what is left
      const inRow = row === rows - 1 ? indoor.length - row * cols : cols;
      const col = i - row * cols;
      const xa = snap(x0 + (w * col) / inRow);
      const xb = snap(x0 + (w * (col + 1)) / inRow);
      const ya = snap(y0 + (d * row) / rows);
      const yb = snap(y0 + (d * (row + 1)) / rows);
      rooms.push(make(a, [xa, ya, round(xb - xa), round(yb - ya)]));
    });
  }
  outdoor.forEach((a, i) => {
    const xa = snap(x0 + (w * i) / outdoor.length);
    const xb = snap(x0 + (w * (i + 1)) / outdoor.length);
    rooms.push(make(a, [xa, round(y0 + d), round(xb - xa), 3], { kind: "outdoor" }));
  });
  return rooms;
}

export interface LevelSeed {
  floor_id?: string;
  /** More HA floors on this level (their areas are in `areas` too). */
  include_floors?: string[];
  name?: string;
  areas: AreaSeed[];
}

/**
 * Which HA floors get their own level and which join another: floors that look like
 * outside (by name, or all their areas) join the ground floor (level 0, else the lowest
 * level at or above 0, else the lowest). `floors` are listed bottom to top.
 */
export function suggestMerges(floors: { floor_id: string; name: string; level?: number | null; areas: AreaSeed[] }[]): Record<string, string> {
  const outside = (f: (typeof floors)[number]) =>
    looksOutdoor({ area_id: f.floor_id, name: f.name }) || (f.areas.length > 0 && f.areas.every(looksOutdoor));
  const indoor = floors.filter((f) => !outside(f));
  const ground = indoor.find((f) => f.level === 0) ?? indoor.find((f) => (f.level ?? 0) >= 0) ?? indoor[0];
  const merges: Record<string, string> = {};
  if (!ground) return merges;
  for (const f of floors) if (f !== ground && outside(f)) merges[f.floor_id] = ground.floor_id;
  return merges;
}

/** A new house: one level per seed (bottom to top), each with placeholder rooms for its areas. */
export function newHouse(id: string, name: string, size: [number, number], levels: LevelSeed[]): HouseInput {
  const [w, d] = size.map(round);
  const ids: string[] = [];
  const out: LevelInput[] = (levels.length ? levels : [{ name: "Ground floor", areas: [] }]).map((seed) => {
    const lid = uniqueId(ids, slug(seed.floor_id ?? seed.name ?? "level", "level"));
    ids.push(lid);
    const l: LevelInput = { id: lid, rooms: layoutRooms([0, 0, w, d], seed.areas) };
    if (seed.floor_id) l.floor_id = seed.floor_id;
    else if (seed.name) l.name = seed.name;
    if (seed.include_floors?.length) l.include_floors = [...seed.include_floors];
    return l;
  });
  return {
    schema: 2,
    id,
    name,
    // the outside walls follow the rooms (which start filling the size given); no rooms yet: the size given
    outline: out.some((l) => l.rooms.length) ? "auto" : { rect: [0, 0, w, d] },
    levels: out,
  };
}

/**
 * Adds a level at `index` (0 = bottom). It uses the house outline; placeholder rooms are
 * laid out for `seed.areas` inside the outline's bounding box.
 */
export function addLevel(model: HouseInput, index: number, seed: LevelSeed): { model: HouseInput; id: string } {
  const m = clone(model);
  const id = uniqueId(
    m.levels.map((l) => l.id),
    slug(seed.floor_id ?? seed.name ?? "level", "level"),
  );
  const poly = houseOutlinePolygon(m);
  const { min, max } = poly.length ? bbox(poly) : { min: [0, 0] as Vec2, max: [10, 8] as Vec2 };
  const l: LevelInput = { id, rooms: layoutRooms([min[0], min[1], round(max[0] - min[0]), round(max[1] - min[1])], seed.areas) };
  if (seed.floor_id) l.floor_id = seed.floor_id;
  else if (seed.name) l.name = seed.name;
  m.levels.splice(Math.max(0, Math.min(m.levels.length, index)), 0, l);
  return { model: m, id };
}

/**
 * Removes a level and everything that refers to it: its rows in stacked façade openings
 * and stairs or shafts that start or end there.
 */
export function deleteLevel(model: HouseInput, levelId: string): HouseInput {
  const m = clone(model);
  if (m.levels.length <= 1) return m;
  m.levels = m.levels.filter((l) => l.id !== levelId);
  if (m.facade_openings) {
    m.facade_openings = m.facade_openings
      .map((o) => {
        const next = { ...o, levels: o.levels.filter((l) => l !== levelId) };
        for (const key of ["covers", "contacts", "tilts", "locks", "blinds"] as const) {
          if (!next[key]) continue;
          const map = { ...next[key] };
          delete map[levelId];
          if (Object.keys(map).length) next[key] = map;
          else delete next[key];
        }
        return next;
      })
      .filter((o) => o.levels.length);
    if (!m.facade_openings.length) delete m.facade_openings;
  }
  if (m.vertical) {
    m.vertical = m.vertical.filter((v) => v.from !== levelId && v.to !== levelId);
    if (!m.vertical.length) delete m.vertical;
  }
  dropLostParts(m);
  return m;
}

/** A room without its links to Home Assistant (its copy on another floor is a new place). */
function unlinkRoom(r: RoomInput): RoomInput {
  const out = clone(r);
  delete out.area_id;
  delete out.awning;
  delete out.underfloor;
  delete out.floor_level;
  delete out.display_name;
  // (part of a room on another floor: the copy is a room of its own)
  if (out.part_of?.includes("/")) delete out.part_of;
  for (const kind of ROOM_READINGS) delete out[kind];
  delete out.lights;
  delete out.cameras;
  delete out.devices;
  for (const f of out.furniture ?? []) {
    delete f.entity;
    delete f.readings;
  }
  return out;
}

/**
 * A copy of a floor right above it: its outline, rooms, walls, openings and furniture,
 * without what links them to Home Assistant (areas, entities). Not a HA floor yet.
 */
export function duplicateLevel(model: HouseInput, levelId: string): { model: HouseInput; id: string } {
  const m = clone(model);
  const i = m.levels.findIndex((l) => l.id === levelId);
  const src = m.levels[i];
  const id = uniqueId(
    m.levels.map((l) => l.id),
    `${levelId}_copy`,
  );
  const copy: LevelInput = { ...clone(src), id, rooms: src.rooms.map(unlinkRoom) };
  delete copy.floor_id;
  delete copy.include_floors;
  delete copy.display_name;
  copy.name = `${src.name ?? src.floor_id ?? src.id} (2)`;
  if (copy.openings) copy.openings = copy.openings.map(({ cover: _c, contact: _k, tilt: _t, lock: _l, blind: _b, ...o }) => o);
  m.levels.splice(i + 1, 0, copy);
  return { model: m, id };
}

/**
 * Moves a room with its furniture to another floor, same place on the plan; its doors and
 * windows go along, walls naming it stay behind (they'd name a room that is not there).
 */
export function moveRoomToLevel(model: HouseInput, fromId: string, roomId: string, toId: string): { model: HouseInput; roomId: string } {
  const m = clone(model);
  const from = level(m, fromId);
  const to = level(m, toId);
  const room = from.rooms.find((r) => r.id === roomId);
  if (!room || fromId === toId) return { model: m, roomId };
  const newId = uniqueRoomId(to, roomId);
  const main = mainKey(fromId, room);
  if (main) room.part_of = main;
  from.rooms = from.rooms.filter((r) => r !== room);
  to.rooms.push({ ...room, id: newId });
  const going = (from.openings ?? []).filter((o) => o.room === roomId);
  from.openings = (from.openings ?? []).filter((o) => o.room !== roomId);
  if (!from.openings.length) delete from.openings;
  if (going.length) to.openings = [...(to.openings ?? []), ...going.map((o) => ({ ...o, room: newId }))];
  if (from.walls) {
    from.walls = from.walls.filter((w) => !w.between?.includes(roomId));
    if (!from.walls.length) delete from.walls;
  }
  repoint(m, (key) => (key === `${fromId}/${roomId}` ? `${toId}/${newId}` : key));
  return { model: m, roomId: newId };
}

/** Moves a piece to another floor, same spot: into the room there that holds it, else the first (pieces stand relative to their room). */
export function movePieceToLevel(model: HouseInput, fromId: string, roomId: string, index: number, toId: string): { model: HouseInput; roomId: string | null } {
  const m = clone(model);
  const room = level(m, fromId).rooms.find((r) => r.id === roomId);
  const piece = room?.furniture?.[index];
  const to = level(m, toId);
  if (!room || !piece || fromId === toId || !to.rooms.length) return { model: m, roomId: null };
  const origin = bbox(roomPolygon(m, room)).min;
  const spot: Vec2 = [origin[0] + piece.at[0], origin[1] + piece.at[1]];
  const target = roomAt(m, to.rooms, spot) ?? to.rooms[0];
  const there = bbox(roomPolygon(m, target)).min;
  room.furniture = room.furniture!.filter((_, i) => i !== index);
  if (!room.furniture.length) delete room.furniture;
  (target.furniture ??= []).push({ ...piece, at: [round(spot[0] - there[0]), round(spot[1] - there[1])] });
  return { model: m, roomId: target.id };
}

/** Changes level properties; empty values are dropped (defaults apply). Renaming the id updates references. */
export function updateLevel(model: HouseInput, levelId: string, patch: Partial<Omit<LevelInput, "rooms">>): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  Object.assign(l, patch);
  for (const [k, v] of Object.entries(patch)) if (v === undefined || v === "") delete (l as unknown as Record<string, unknown>)[k];
  const id = patch.id;
  if (id && id !== levelId) {
    for (const o of m.facade_openings ?? []) {
      o.levels = o.levels.map((x) => (x === levelId ? id : x));
      for (const key of ["covers", "contacts", "tilts", "locks", "blinds"] as const) {
        const map = o[key];
        if (map && levelId in map) {
          map[id] = map[levelId];
          delete map[levelId];
        }
      }
    }
    for (const v of m.vertical ?? []) {
      if (v.from === levelId) v.from = id;
      if (v.to === levelId) v.to = id;
    }
    repoint(m, (key) => (key.startsWith(`${levelId}/`) ? `${id}/${key.slice(levelId.length + 1)}` : key));
  }
  return m;
}

// ----- stairs and shafts -----

/**
 * A new stair from `from` to `to` in `rect`: it climbs along the longer side; a nearly
 * square stairwell gets a U (two quarter turns). `to` the same level: steps between two of its floor heights.
 */
export function addStairs(model: HouseInput, rect: [number, number, number, number], from: string, to: string): { model: HouseInput; id: string } {
  const m = clone(model);
  const [x, y, w, d] = rect.map(round) as [number, number, number, number];
  const id = uniqueId((m.vertical ?? []).map((v) => v.id), "stairs");
  const long = Math.max(w, d) / Math.max(0.01, Math.min(w, d));
  // (steps within a level climb to the higher floor beside them, by themselves)
  const v: VerticalInput = { id, kind: "stairs", rect: [x, y, w, d], from, to, ...(from === to ? {} : { up: w >= d ? "east" : "south" }) };
  if (long < 1.8 && from !== to) {
    // nearly square: a U, turning back on itself over winders
    v.turns = 2;
    v.turn = "winders";
    v.start = w >= d ? "south" : "west";
  }
  m.vertical = [...(m.vertical ?? []), v];
  return { model: m, id };
}

export function updateStairs(model: HouseInput, id: string, patch: Partial<VerticalInput>): HouseInput {
  const m = clone(model);
  m.vertical = (m.vertical ?? []).map((v) => {
    if (v.id !== id) return v;
    const next = { ...v, ...patch };
    for (const [k, val] of Object.entries(patch)) if (val === undefined || val === "" || (k === "entry" && val === 0)) delete (next as Record<string, unknown>)[k];
    // a turn needs a start side across the climb
    const across: Side[] = next.up === "north" || next.up === "south" ? ["east", "west"] : ["north", "south"];
    const turns = !!next.turns || next.shape === "u_turn" || next.shape === "l_turn" || next.shape === "spiral" || next.shape === "curved";
    // (steps within a level that find their own way need none)
    if (turns && !(next.from === next.to && !next.up) && (!next.start || !across.includes(next.start))) next.start = across[1];
    if (!turns && next.start && !across.includes(next.start)) delete next.start;
    return next;
  });
  return m;
}

export function deleteStairs(model: HouseInput, id: string): HouseInput {
  const m = clone(model);
  m.vertical = (m.vertical ?? []).filter((v) => v.id !== id);
  if (!m.vertical.length) delete m.vertical;
  return m;
}

/** The stairwell's rectangle (x, y, width, depth); polygons are reduced to their bounds. */
export function stairsRect(model: HouseInput, v: VerticalInput): [number, number, number, number] {
  const poly = shapePolygon(model, v);
  const { min, max } = bbox(poly);
  return [round(min[0]), round(min[1]), round(max[0] - min[0]), round(max[1] - min[1])];
}

export function setStairsRect(model: HouseInput, id: string, rect: [number, number, number, number]): HouseInput {
  const m = clone(model);
  m.vertical = (m.vertical ?? []).map((v) => {
    if (v.id !== id) return v;
    const next = { ...v, rect: rect.map(round) as [number, number, number, number] };
    delete next.polygon;
    return next;
  });
  return m;
}

// ----- lights -----

/**
 * Puts a light into a room (taking it out of any other room on the level) at `at`,
 * metres from the room's north-west corner; `at` undefined places it automatically.
 */
export function placeLight(model: HouseInput, levelId: string, roomId: string, entity: string, at?: [number, number]): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  for (const r of l.rooms) {
    if (r.id === roomId || !r.lights) continue;
    r.lights = r.lights.filter((x) => x.entity !== entity);
    if (!r.lights.length) delete r.lights;
  }
  const room = l.rooms.find((r) => r.id === roomId);
  if (!room) return m;
  const entry = room.lights?.find((x) => x.entity === entity) ?? { entity };
  if (at) entry.at = [round(at[0]), round(at[1])];
  else delete entry.at;
  room.lights = [...(room.lights ?? []).filter((x) => x.entity !== entity), entry];
  return m;
}

/**
 * Changes how a light looks: its type (spots, strip, indirect…), and for spots and strips
 * their extra points. `at` (room-relative) pins a light that was placed automatically, as
 * spots and strips need one. Switching back to a lamp drops what only the others use.
 */
export function setLightShape(
  model: HouseInput,
  levelId: string,
  roomId: string,
  entity: string,
  shape: { type?: LightType; spots?: [number, number][]; to?: [number, number] | null; height?: number | null; line?: [number, number][] | null; smooth?: boolean },
  at?: [number, number],
): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room) return m;
  const entry = room.lights?.find((x) => x.entity === entity) ?? { entity };
  if (!entry.at && at) entry.at = [round(at[0]), round(at[1])];
  if (shape.type !== undefined) {
    if (shape.type === "lamp") delete entry.type;
    else entry.type = shape.type;
    if (shape.type !== "spot") delete entry.spots;
    if (shape.type !== "strip") {
      delete entry.to;
      delete entry.height;
      delete entry.line;
      delete entry.smooth;
    }
    // a new strip runs 1.5 m east from where the light is
    if (shape.type === "strip" && !entry.to && entry.at) entry.to = [round(entry.at[0] + 1.5), entry.at[1]];
  }
  if (shape.spots !== undefined) {
    if (shape.spots.length) entry.spots = shape.spots.map(([x, y]) => [round(x), round(y)] as [number, number]);
    else delete entry.spots;
  }
  if (shape.to === null) delete entry.to;
  else if (shape.to) entry.to = [round(shape.to[0]), round(shape.to[1])];
  if (shape.height === null) delete entry.height;
  else if (shape.height !== undefined) entry.height = shape.height;
  // a strip along a line: its points instead of its two ends, its handle at the line's middle
  if (shape.line === null) {
    delete entry.line;
    delete entry.smooth;
  } else if (shape.line) {
    entry.line = shape.line.map(([x, y]) => [round(x), round(y)] as [number, number]);
    const mid = lineMiddle(entry.line);
    entry.at = [round(mid[0]), round(mid[1])];
    delete entry.to;
  }
  if (shape.smooth !== undefined) {
    if (shape.smooth && entry.line) entry.smooth = true;
    else delete entry.smooth;
  }
  room.lights = [...(room.lights ?? []).filter((x) => x.entity !== entity), entry];
  return m;
}

/** Adds a camera to a room at a room-relative point. */
export function addCamera(model: HouseInput, levelId: string, roomId: string, entity: string, at: [number, number]): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room) return m;
  room.cameras = [...(room.cameras ?? []), { entity, at: [round(at[0]), round(at[1])] }];
  return m;
}

/** Changes a camera (undefined drops a field back to its default). */
export function updateCamera(model: HouseInput, levelId: string, roomId: string, index: number, patch: Partial<CameraInput>): HouseInput {
  const m = clone(model);
  const c = level(m, levelId).rooms.find((r) => r.id === roomId)?.cameras?.[index];
  if (!c) return m;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete (c as unknown as Record<string, unknown>)[k];
    else (c as unknown as Record<string, unknown>)[k] = k === "at" ? [round((v as number[])[0]), round((v as number[])[1])] : v;
  }
  return m;
}

/** Puts a device's hidden point into a room at a room-relative point (from wherever it was on this floor); without one it goes. */
export function placeDevice(model: HouseInput, levelId: string, roomId: string, entity: string, at?: [number, number]): HouseInput {
  const m = clone(model);
  for (const r of level(m, levelId).rooms) {
    const devices = (r.devices ?? []).filter((d) => d.entity !== entity);
    if (at && r.id === roomId) devices.push({ entity, at: [round(at[0]), round(at[1])] });
    if (devices.length) r.devices = devices;
    else delete r.devices;
  }
  return m;
}

export function removeCamera(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room?.cameras) return m;
  room.cameras = room.cameras.filter((_, i) => i !== index);
  if (!room.cameras.length) delete room.cameras;
  return m;
}

/** Shows or hides a light in a room's list (hiding an area light needs an entry). */
export function setLightHidden(model: HouseInput, levelId: string, roomId: string, entity: string, hidden: boolean): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room) return m;
  const entry = room.lights?.find((x) => x.entity === entity) ?? { entity };
  if (hidden) entry.hidden = true;
  else delete entry.hidden;
  room.lights = [...(room.lights ?? []).filter((x) => x.entity !== entity), entry];
  return m;
}

/**
 * Drops a light's entry from a room. Lights of the room's area then go back to
 * automatic placement; lights from elsewhere leave the room.
 */
export function removeLight(model: HouseInput, levelId: string, roomId: string, entity: string): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room?.lights) return m;
  room.lights = room.lights.filter((x) => x.entity !== entity);
  if (!room.lights.length) delete room.lights;
  return m;
}

// ----- roof -----

/** Sets roof properties (creating the roof); `null` removes it. */
export function setRoof(model: HouseInput, roof: Partial<RoofInput> | null): HouseInput {
  const m = clone(model);
  if (roof === null) delete m.roof;
  else {
    const next = { ...(m.roof ?? {}), ...roof };
    for (const [k, v] of Object.entries(roof)) if (v === undefined) delete (next as Record<string, unknown>)[k];
    m.roof = next;
  }
  return m;
}

/** Ready-made roofs: a preset fills a roof part's shape, ridge, pitch and covering. */
export const ROOF_PRESETS: Record<string, Partial<RoofPartInput>> = {
  gable_left_right: { shape: "gable", ridge: "left_right", pitch: 38 },
  gable_up_down: { shape: "gable", ridge: "up_down", pitch: 38 },
  tuscan: { shape: "hip", pitch: 22, finish: "roof_clay" },
  hip: { shape: "hip", pitch: 30 },
  shed: { shape: "shed", pitch: 10, finish: "roof_metal" },
  flat: { shape: "flat", finish: "roof_green" },
};

/**
 * Adds a roof level on top: one part over the top floor (from the house's roof, if it has
 * one, which it replaces).
 */
export function addRoofLevel(model: HouseInput, cover: [number, number, number, number], preset = "gable_left_right"): { model: HouseInput; id: string } {
  const m = clone(model);
  const old = m.roof;
  const part: RoofPartInput = {
    id: "main",
    rect: cover,
    ...ROOF_PRESETS[preset],
    ...(old?.shape ? { shape: old.shape } : {}),
    ...(old?.ridge ? { ridge: old.ridge === "north_south" ? "up_down" : "left_right" } : {}),
    ...(old?.pitch ? { pitch: old.pitch } : {}),
    ...(old?.overhang !== undefined ? { overhang: old.overhang } : {}),
    ...(old?.finish ? { finish: old.finish } : {}),
    ...(old?.high ? { high: old.high } : {}),
    ...(old?.dormers?.length ? { dormers: old.dormers } : {}),
    ...(old?.windows?.length ? { windows: old.windows } : {}),
  };
  delete m.roof;
  const ids = new Set(m.levels.map((l) => l.id));
  let id = "roof";
  for (let n = 2; ids.has(id); n++) id = `roof_${n}`;
  m.levels.push({ id, kind: "roof", name: "Roof", rooms: [], roofs: [part] });
  return { model: m, id };
}

/** Changes a roof part (`undefined` removes a field); a preset first, then the patch. */
export function updateRoofPart(model: HouseInput, levelId: string, index: number, patch: Partial<RoofPartInput>, preset?: string): HouseInput {
  const m = clone(model);
  const parts = level(m, levelId).roofs ?? [];
  const part = parts[index];
  if (!part) return m;
  const next: RoofPartInput = { ...part, ...(preset ? ROOF_PRESETS[preset] : {}), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete (next as unknown as Record<string, unknown>)[k];
  // a preset sets its shape fresh: no high side or covering left from another
  if (preset) for (const k of ["high"] as const) if (!(k in ROOF_PRESETS[preset])) delete next[k];
  parts[index] = next;
  return m;
}

export function addRoofPart(model: HouseInput, levelId: string, rect: [number, number, number, number]): { model: HouseInput; index: number } {
  const m = clone(model);
  const l = level(m, levelId);
  const parts = (l.roofs ??= []);
  const ids = new Set(parts.map((p) => p.id));
  let id = `part_${parts.length + 1}`;
  for (let n = parts.length + 2; ids.has(id); n++) id = `part_${n}`;
  parts.push({ id, rect, shape: "gable", ridge: "left_right" });
  return { model: m, index: parts.length - 1 };
}

export function removeRoofPart(model: HouseInput, levelId: string, index: number): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  l.roofs = (l.roofs ?? []).filter((_, i) => i !== index);
  return m;
}

/**
 * Solar panels on a roof part: `rows` × `columns` of `modern:solar_panel`, upright, in a
 * block centred on the slope facing `side` (pieces at part-relative positions).
 */
export function addSolarPanels(model: HouseInput, levelId: string, index: number, rows: number, columns: number, side: "near" | "far"): HouseInput {
  const m = clone(model);
  const part = level(m, levelId).roofs?.[index];
  if (!part?.rect) return m;
  const [, , w, d] = part.rect;
  const upDown = part.ridge === "up_down";
  // panels: 1.13 along the eave, 1.72 up the slope; their block centred on its slope
  const along = upDown ? d : w;
  const across = upDown ? w : d;
  const slopeMid = side === "far" ? across * 0.72 : across * 0.28;
  const pieces: FurnitureInput[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
      const a = along / 2 + (c - (columns - 1) / 2) * 1.15;
      const u = slopeMid + (r - (rows - 1) / 2) * 1.75 * (side === "far" ? -1 : 1);
      pieces.push({ type: "item", model: "modern:solar_panel", at: upDown ? [u, a] : [a, u], rotation: upDown ? 90 : 0 });
    }
  part.furniture = [...(part.furniture ?? []), ...pieces];
  return m;
}

// ----- energy -----

// ----- robots -----

export function addRobot(model: HouseInput, robot: RobotInput): { model: HouseInput; index: number } {
  const m = clone(model);
  m.robots = [...(m.robots ?? []), { ...robot, dock: [round(robot.dock[0]), round(robot.dock[1])] }];
  return { model: m, index: m.robots.length - 1 };
}

export function updateRobot(model: HouseInput, index: number, patch: Partial<RobotInput>): HouseInput {
  const m = clone(model);
  const r = m.robots?.[index];
  if (!r) return m;
  Object.assign(r, patch);
  for (const [k, v] of Object.entries(patch)) if (v === undefined || v === "") delete (r as unknown as Record<string, unknown>)[k];
  r.dock = [round(r.dock[0]), round(r.dock[1])];
  return m;
}

export function deleteRobot(model: HouseInput, index: number): HouseInput {
  const m = clone(model);
  m.robots = (m.robots ?? []).filter((_, i) => i !== index);
  if (!m.robots.length) delete m.robots;
  return m;
}

/** Where the robot's live position comes from; null switches it off. */
export function setRobotPosition(model: HouseInput, index: number, position: { entity?: string; attribute?: string; service?: string } | null): HouseInput {
  const m = clone(model);
  const r = m.robots?.[index];
  if (!r) return m;
  if (!position) {
    delete r.position;
    return m;
  }
  // a different source makes the old calibration meaningless
  const same = (r.position?.entity ?? r.entity) === (position.entity ?? r.entity) && r.position?.attribute === position.attribute && r.position?.service === position.service;
  r.position = {
    ...(position.entity && position.entity !== r.entity ? { entity: position.entity } : {}),
    ...(position.service ? { service: position.service } : position.attribute ? { attribute: position.attribute } : {}),
    ...(same && r.position?.points ? { points: r.position.points } : {}),
  };
  return m;
}

/** Adds a calibration point: the robot's own reading there, and the spot on the plan. */
export function addRobotPoint(model: HouseInput, index: number, reading: Vec2, plan: Vec2): HouseInput {
  const m = clone(model);
  const r = m.robots?.[index];
  if (!r) return m;
  r.position ??= {};
  r.position.points = [...(r.position.points ?? []), [[reading[0], reading[1]], [round(plan[0]), round(plan[1])]]];
  return m;
}

export function clearRobotPoints(model: HouseInput, index: number): HouseInput {
  const m = clone(model);
  const p = m.robots?.[index]?.position;
  if (p) delete p.points;
  return m;
}

/** Every energy item's id (given, or the one the model derives from its name or kind). */
export function energyIds(model: HouseInput): string[] {
  const { house } = expandHouse(model);
  const ids = (model.energy ?? []).map((e) => e.id ?? "");
  for (const e of house?.energy ?? []) ids[e.index] = e.id;
  return ids;
}

/**
 * Connects an item's flow line to another item (by index), or back to the hub (null).
 * The target's id is written down, so renaming it later keeps the line.
 */
export function connectEnergy(model: HouseInput, from: number, to: number | null): HouseInput {
  const m = clone(model);
  const e = m.energy?.[from];
  if (!e || to === from) return m;
  if (to === null) {
    delete e.to;
    return m;
  }
  const target = m.energy?.[to];
  if (!target) return m;
  const ids = energyIds(model);
  target.id ??= ids[to];
  e.to = target.id;
  return m;
}

export function addEnergy(model: HouseInput, item: EnergyInput): { model: HouseInput; index: number } {
  const m = clone(model);
  m.energy = [...(m.energy ?? []), item];
  return { model: m, index: m.energy.length - 1 };
}

export function updateEnergy(model: HouseInput, index: number, patch: Partial<EnergyInput>): HouseInput {
  const m = clone(model);
  const e = m.energy?.[index];
  if (!e) return m;
  Object.assign(e, patch);
  for (const [k, v] of Object.entries(patch)) if (v === undefined || v === "") delete (e as unknown as Record<string, unknown>)[k];
  if (e.at) e.at = [round(e.at[0]), round(e.at[1])];
  return m;
}

export function deleteEnergy(model: HouseInput, index: number): HouseInput {
  const m = clone(model);
  const id = energyIds(model)[index];
  m.energy = (m.energy ?? []).filter((_, i) => i !== index);
  // lines to it go back to the hub
  for (const e of m.energy) if (e.to === id) delete e.to;
  if (!m.energy.length) delete m.energy;
  return m;
}

/**
 * Replaces a level's rooms with copies of another level's (shapes, kinds and wall
 * entries; no area links, lights or openings): a quick start for a floor whose walls
 * mostly stack on the one below.
 */
export function copyRooms(model: HouseInput, fromLevel: string, toLevel: string): HouseInput {
  const m = clone(model);
  const src = level(m, fromLevel);
  const dst = level(m, toLevel);
  dst.rooms = src.rooms
    .filter((r) => (r.kind ?? "room") !== "outdoor")
    .map((r) => {
      const copy: RoomInput = { ...clone(r) };
      delete copy.area_id;
      delete copy.lights;
      delete copy.awning;
      delete copy.name;
      return copy;
    });
  const ids = new Set(dst.rooms.map((r) => r.id));
  dst.walls = (src.walls ?? []).filter((w) => !w.between || w.between.every((id) => ids.has(id))).map((w) => clone(w));
  if (!dst.walls.length) delete dst.walls;
  dst.openings = (dst.openings ?? []).filter((o) => ids.has(o.room));
  if (!dst.openings.length) delete dst.openings;
  dropLostParts(m);
  return m;
}

// ----- furniture -----

/**
 * A small piece onto the surface it was put on (a coffee machine on the worktop, a lamp
 * on the nightstand), or back on the floor: its elevation, written when it is placed or
 * moved, so the house file says where it stands. Changes `room` in place.
 */
function settle(room: RoomInput, index: number) {
  const list = room.furniture ?? [];
  const f = list[index];
  if (!f) return;
  const placed = (x: FurnitureInput) => ({ ...x, size: x.size ?? FURNITURE[x.type].size, height: x.height ?? FURNITURE[x.type].height, mount: mountOf(x) });
  const top = surfaceUnder(placed(f), list.filter((_, i) => i !== index).map(placed));
  if (top === undefined) return;
  if (top > 0) f.elevation = round(top);
  else delete f.elevation;
}

export function addFurniture(model: HouseInput, levelId: string, roomId: string, item: FurnitureInput): { model: HouseInput; index: number } {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room) return { model: m, index: -1 };
  room.furniture = [...(room.furniture ?? []), { ...item, at: [round(item.at[0]), round(item.at[1])] }];
  settle(room, room.furniture.length - 1);
  return { model: m, index: room.furniture.length - 1 };
}

export function updateFurniture(model: HouseInput, levelId: string, roomId: string, index: number, patch: Partial<FurnitureInput>): HouseInput {
  const m = clone(model);
  const f = level(m, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f) return m;
  // a piece along a line: its line moves as it moves and turns round it as it turns
  if (f.line && !patch.line) {
    if (patch.at) f.line = f.line.map(([x, y]) => [round(x + patch.at![0] - f.at[0]), round(y + patch.at![1] - f.at[1])]);
    if (patch.rotation !== undefined) f.line = turnPoints(f.line, (patch.at ?? f.at) as Vec2, patch.rotation - (f.rotation ?? 0));
  }
  // so does a piece filling an area: its corners
  if (f.area && !patch.area) {
    if (patch.at) f.area = f.area.map(([x, y]) => [round(x + patch.at![0] - f.at[0]), round(y + patch.at![1] - f.at[1])]);
    if (patch.rotation !== undefined) f.area = turnPoints(f.area, (patch.at ?? f.at) as Vec2, patch.rotation - (f.rotation ?? 0));
  }
  Object.assign(f, patch);
  for (const [k, v] of Object.entries(patch)) if (v === undefined || (k === "rotation" && v === 0)) delete (f as unknown as Record<string, unknown>)[k];
  f.at = [round(f.at[0]), round(f.at[1])];
  if (f.rotation !== undefined) f.rotation = ((f.rotation % 360) + 360) % 360 || undefined;
  if (f.rotation === undefined) delete f.rotation;
  return m;
}

/** Points turned `deg` clockwise (seen from above) round a point, rounded to the centimetre. */
function turnPoints(points: [number, number][], about: Vec2, deg: number): [number, number][] {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return points.map(([x, y]) => {
    const [dx, dy] = [x - about[0], y - about[1]];
    return [round(about[0] + dx * c - dy * s), round(about[1] + dx * s + dy * c)];
  });
}

export function deleteFurniture(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const m = clone(model);
  const room = level(m, levelId).rooms.find((r) => r.id === roomId);
  if (!room?.furniture) return m;
  room.furniture = room.furniture.filter((_, i) => i !== index);
  if (!room.furniture.length) delete room.furniture;
  return m;
}

/** Moves a piece to a plan position, into whichever room it now stands in. Returns its new place. */
export function moveFurniture(model: HouseInput, levelId: string, roomId: string, index: number, to: Vec2, toRoom: string): { model: HouseInput; room: string; index: number } {
  const src = level(model, levelId).rooms.find((r) => r.id === roomId);
  const piece = src?.furniture?.[index];
  const target = level(model, levelId).rooms.find((r) => r.id === toRoom);
  if (!piece || !target) return { model, room: roomId, index };
  const { min } = bbox(roomPolygon(model, target));
  const at: [number, number] = [to[0] - min[0], to[1] - min[1]];
  if (toRoom === roomId) {
    const m = updateFurniture(model, levelId, roomId, index, { at });
    settle(level(m, levelId).rooms.find((r) => r.id === roomId)!, index);
    return { model: m, room: roomId, index };
  }
  const removed = deleteFurniture(model, levelId, roomId, index);
  // (a line's points from the new room's corner, moved as the piece is)
  const from = bbox(roomPolygon(model, src)).min;
  const moved = (pts: [number, number][]) => pts.map(([x, y]) => [round(from[0] + x + to[0] - (from[0] + piece.at[0]) - min[0]), round(from[1] + y + to[1] - (from[1] + piece.at[1]) - min[1])] as [number, number]);
  const added = addFurniture(removed, levelId, toRoom, { ...piece, at, ...(piece.line ? { line: moved(piece.line) } : {}), ...(piece.area ? { area: moved(piece.area) } : {}) });
  return { model: added.model, room: toRoom, index: added.index };
}

/**
 * Adds a pack's pieces to the house: the same piece again is skipped, another one with a
 * taken id gets a new id. Returns the model and the ids it added.
 */
export function mergePieces(model: HouseInput, pieces: PieceInput[]): { model: HouseInput; added: string[] } {
  const m = clone(model);
  const list = (m.pieces ??= []);
  const added: string[] = [];
  for (const p of pieces) {
    const same = list.find((x) => x.id === p.id);
    if (same && JSON.stringify(same) === JSON.stringify(p)) continue;
    const id = same ? uniqueId(list.map((x) => x.id), p.id) : p.id;
    list.push({ ...clone(p), id });
    added.push(id);
  }
  if (!list.length) delete m.pieces;
  return { model: m, added };
}

/** Changes, adds (no id yet in the house) or with null removes one of the house's own pieces. */
export function setPiece(model: HouseInput, id: string, piece: PieceInput | null): HouseInput {
  const m = clone(model);
  const list = m.pieces ?? [];
  const i = list.findIndex((p) => p.id === id);
  if (piece === null) {
    list.splice(i, 1);
    // pieces placed in the house become their type's own again
    for (const l of m.levels) for (const r of l.rooms) for (const f of r.furniture ?? []) if (f.model === `piece:${id}`) delete f.model;
  }
  else if (i >= 0) list[i] = clone(piece);
  else list.push(clone(piece));
  if (list.length) m.pieces = list;
  else delete m.pieces;
  return m;
}

/** A shape's corners in the order its curves count them (a rect's: north-west first, clockwise). */
export function shapeCorners(model: HouseInput, s: ShapeInput | undefined): Vec2[] {
  if (s?.polygon) return s.polygon.map(([x, y]) => [coord(model, x, "x"), coord(model, y, "y")] as Vec2);
  if (s?.rect) {
    const [x, y, w, d] = s.rect;
    const x0 = coord(model, x, "x");
    const y0 = coord(model, y, "y");
    return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
  }
  return [];
}

const withCurve = <S extends ShapeInput>(s: S, edge: number, bulge: number): S => {
  const curves = (s.curves ?? []).filter((c) => c.edge !== edge);
  if (Math.abs(bulge) > 1e-3) curves.push({ edge, bulge: round(bulge) });
  const out: S = { ...s, curves: curves.sort((a, b) => a.edge - b.edge) };
  if (!curves.length) delete out.curves;
  return out;
};

/**
 * Bends one wall of a room, or of the outline (then rooms running the whole length of that
 * outside wall, on every floor sharing the outline, bend with it; a room along only a part
 * of it would need a slice of the arc: drawn straight): `bulge` metres off the straight line.
 */
export function bendEdge(model: HouseInput, levelId: string, target: { room: string } | "outline", edge: number, bulge: number): HouseInput {
  // a curve is the outline's own: an automatic one becomes fixed first
  let m = clone(model);
  if (target !== "outline") {
    const l = level(m, levelId);
    l.rooms = l.rooms.map((r) => (r.id === target.room ? withCurve(r, edge, bulge) : r));
    return m;
  }
  if (outlineIsAuto(m, levelId)) m = setOutlineAuto(m, false);
  const scope = outlineScope(m, levelId);
  const shape = (scope.owner === "house" ? m.outline! : level(m, levelId).outline!) as ShapeInput;
  const corners = shapeCorners(m, shape);
  const [a, b] = [corners[edge], corners[(edge + 1) % corners.length]];
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < SAME_POINT;
  if (scope.owner === "house") m.outline = withCurve(shape, edge, bulge);
  else level(m, levelId).outline = withCurve(shape, edge, bulge);
  for (const id of scope.levels) {
    const l = level(m, id);
    l.rooms = l.rooms.map((r) => {
      const pts = shapeCorners(m, r);
      const i = pts.findIndex((p, k) => {
        const q = pts[(k + 1) % pts.length];
        return (same(p, a) && same(q, b)) || (same(p, b) && same(q, a));
      });
      if (i < 0) return r;
      // a room outside that wall (a garden) bends the other way: its edge follows the same arc
      const { min, max } = bbox(pts);
      const inside = pointInPolygon([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2], corners);
      return withCurve(r, i, inside ? bulge : -bulge);
    });
  }
  return m;
}

/**
 * Reshapes a room to `keep` and makes rooms of `parts` beside it (on what was its floor):
 * furniture, lights, cameras, roof windows, doors and windows go with the part they are in
 * (else stay), each still in the same place in the house.
 */
function splitInto(m: HouseInput, l: LevelInput, roomId: string, keep: Vec2[], parts: { poly: Vec2[]; room: RoomInput }[]) {
  const room = l.rooms.find((r) => r.id === roomId)!;
  const oldMin = bbox(roomPolygon(m, room)).min;
  const { furniture, lights, cameras, devices, roof_windows } = room;
  const polys = [keep, ...parts.map((p) => p.poly)];
  const rooms = [setRoomPolygon({ ...room }, keep), ...parts.map((p) => setRoomPolygon({ ...p.room }, p.poly))];
  for (const r of rooms) {
    delete r.furniture;
    delete r.lights;
    delete r.cameras;
    delete r.devices;
    delete r.roof_windows;
  }
  const mins = polys.map((p) => bbox(p).min);
  const pick = (rel: [number, number]) => {
    const i = polys.findIndex((p, k) => k > 0 && pointInPolygon([oldMin[0] + rel[0], oldMin[1] + rel[1]], p));
    return i < 0 ? 0 : i;
  };
  const rebase = (rel: [number, number], to: number): [number, number] => [round(oldMin[0] + rel[0] - mins[to][0]), round(oldMin[1] + rel[1] - mins[to][1])];
  for (const f of furniture ?? []) {
    const to = pick(f.at);
    (rooms[to].furniture ??= []).push({ ...f, at: rebase(f.at, to), ...(f.line ? { line: f.line.map((p) => rebase(p, to)) } : {}), ...(f.area ? { area: f.area.map((p) => rebase(p, to)) } : {}) });
  }
  for (const c of cameras ?? []) {
    const to = pick(c.at);
    (rooms[to].cameras ??= []).push({ ...c, at: rebase(c.at, to) });
  }
  for (const d of devices ?? []) {
    const to = pick(d.at);
    (rooms[to].devices ??= []).push({ ...d, at: rebase(d.at, to) });
  }
  for (const w of roof_windows ?? []) {
    const to = pick(w.at);
    (rooms[to].roof_windows ??= []).push({ ...w, at: rebase(w.at, to) });
  }
  for (const li of lights ?? []) {
    // placed by Homeslice (no at): it stays with the room
    const to = li.at ? pick(li.at) : 0;
    const moved = { ...li };
    if (li.at) moved.at = rebase(li.at, to);
    if (li.to) moved.to = rebase(li.to, to);
    if (li.spots) moved.spots = li.spots.map((x) => rebase(x, to));
    (rooms[to].lights ??= []).push(moved);
  }
  l.rooms = l.rooms.flatMap((r) => (r.id === roomId ? rooms : [r]));
  // doors and windows: to the part whose side of that name runs past them, the one nearest that side
  for (const o of l.openings ?? []) {
    if (o.room !== roomId) continue;
    const along = o.side === "north" || o.side === "south" ? 0 : 1;
    const mid = oldMin[along] + o.at + o.width / 2;
    // how far out each part's own edge at the opening reaches towards that side (smaller: further)
    const across = 1 - along;
    const sign = o.side === "north" || o.side === "west" ? 1 : -1;
    const edge = (p: Vec2[]) => {
      let best = Infinity;
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length];
        if (Math.abs(a[across] - b[across]) > 1e-6) return;
        if (Math.min(a[along], b[along]) - 1e-6 <= mid && mid <= Math.max(a[along], b[along]) + 1e-6) best = Math.min(best, sign * a[across]);
      });
      return best;
    };
    let to = 0;
    polys.forEach((p, k) => {
      if (edge(p) < edge(polys[to]) - 1e-6) to = k;
    });
    o.room = rooms[to].id;
    o.at = round(oldMin[along] + o.at - mins[to][along]);
  }
}

/**
 * Divides a room along a line (it has to cross the room's outline exactly twice) into two
 * rooms with no wall between them: an open kitchen and its dining area, say. The larger part
 * keeps the room's id and area; the other is a new room with the same finishes and no area
 * yet. Furniture, lights, cameras, roof windows and doors and windows go with the part they
 * are in, still in the same place.
 */
export function divideRoom(model: HouseInput, levelId: string, roomId: string, a: Vec2, b: Vec2): { model: HouseInput; ids: [string, string] } | null {
  const m = clone(model);
  const l = level(m, levelId);
  const room = l.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const poly = roomPolygon(m, room);
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  if (Math.hypot(d[0], d[1]) < 1e-9) return null;
  // which side of the line each corner is on (0: on it)
  const side = (p: Vec2) => {
    const s = d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0]);
    return Math.abs(s) < 1e-9 ? 0 : Math.sign(s);
  };
  const parts: [Vec2[], Vec2[]] = [[], []];
  let crossings = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) parts[0].push(p);
    if (sp <= 0) parts[1].push(p);
    if (sp === 0) crossings++;
    if (sp * sq < 0) {
      // the line crosses this edge between its ends
      const t = (d[0] * (a[1] - p[1]) - d[1] * (a[0] - p[0])) / (d[0] * (q[1] - p[1]) - d[1] * (q[0] - p[0]));
      const x: Vec2 = [round(p[0] + t * (q[0] - p[0])), round(p[1] + t * (q[1] - p[1]))];
      parts[0].push(x);
      parts[1].push(x);
      crossings++;
    }
  });
  if (crossings !== 2 || parts.some((p) => p.length < 3 || Math.abs(signedArea(p)) < 0.05)) return null;
  const [big, small] = Math.abs(signedArea(parts[0])) >= Math.abs(signedArea(parts[1])) ? parts : [parts[1], parts[0]];
  const id = uniqueId(
    l.rooms.map((r) => r.id),
    `${roomId}_2`,
  );
  const { area_id: _area, name: _name, part_of: _part, ...keep } = room;
  splitInto(m, l, roomId, big, [{ poly: small, room: { ...keep, id } }]);
  // open to the same neighbours as before, and to each other
  const walls = l.walls ?? [];
  const shared = walls.filter((w) => w.between?.includes(roomId)).map((w) => ({ ...w, between: w.between!.map((x) => (x === roomId ? id : x)) as [string, string] }));
  l.walls = [...walls, ...shared, { between: [roomId, id] }];
  return { model: m, ids: [roomId, id] };
}

/**
 * Gives a Home Assistant area a place on this level: an existing room, or a closed shape
 * (drawn with free-standing walls) that becomes a room. The area leaves the level's other
 * rooms; walls along the new room's edges are its walls now and go as free-standing ones.
 */
export function assignArea(
  model: HouseInput,
  levelId: string,
  areaId: string | undefined,
  target: { room: string } | { polygon: Vec2[]; host?: { room: string; keep?: Vec2[] } },
): { model: HouseInput; room: string } {
  const m = clone(model);
  const l = level(m, levelId);
  // no area: just the room (a shape the walls closed, completed)
  if (areaId) for (const r of l.rooms) if (r.area_id === areaId && !("room" in target && r.id === target.room)) delete r.area_id;
  if ("room" in target) {
    const r = l.rooms.find((x) => x.id === target.room);
    if (r && areaId) {
      r.area_id = areaId;
      // a placeholder name gives way to the area's
      delete r.name;
    }
    return { model: m, room: target.room };
  }
  const poly = target.polygon;
  const onEdge = (p: Vec2) => poly.some((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const { distance, t, length } = project(p, a, b);
    return distance < 0.01 && t > -0.01 && t < length + 0.01;
  });
  if (l.walls) {
    l.walls = l.walls.filter((w) => {
      if (!w.line || (w.type ?? "wall") !== "wall") return true;
      const [a, b] = w.line.map(([x, y]) => [coord(m, x, "x"), coord(m, y, "y")] as Vec2);
      return !(onEdge(a) && onEdge(b) && onEdge([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]));
    });
    if (!l.walls.length) delete l.walls;
  }
  const id = uniqueId(
    l.rooms.map((r) => r.id),
    areaId ? slug(areaId, "room") : "room",
  );
  const props = areaId ? { id, area_id: areaId } : { id };
  // carved out of a room the walls cut up: the room keeps the rest, with what stands there
  // (a shape wholly inside the room needs no carving: the new room is a hole in it)
  const host = target.host?.keep && l.rooms.find((r) => r.id === target.host!.room);
  if (host) {
    const { area_id: _a, name: _n, part_of: _p, furniture: _f, lights: _l, cameras: _c, devices: _d, roof_windows: _w, railing: _r, ...finishes } = host;
    splitInto(m, l, host.id, normalizeOrientation(target.host!.keep!), [{ poly: normalizeOrientation(poly), room: { ...finishes, ...props } }]);
    return { model: m, room: id };
  }
  const added = addRoom(m, levelId, normalizeOrientation(poly), props);
  return { model: added.model, room: added.id };
}

/** The innermost room at p (a room inside another is a hole in it, so it wins). */
export function roomAt<R extends RoomInput>(model: HouseInput, rooms: R[], p: Vec2): R | undefined {
  let best: R | undefined;
  let bestArea = Infinity;
  for (const r of rooms) {
    const poly = roomPolygon(model, r);
    if (!pointInPolygon(p, poly)) continue;
    const a = Math.abs(signedArea(poly));
    if (a < bestArea) {
      bestArea = a;
      best = r;
    }
  }
  return best;
}

/**
 * A room drawn over others takes its space from them: their walls along its sides stay (cut
 * where its corners are), the parts it covers go, a room it cuts in two keeps the larger
 * piece (the other becomes a room without an area), one it covers wholly goes (its area is
 * free again). What stands in the covered parts, and their doors and windows on its sides,
 * moves to it, in place. A room drawn wholly inside another is a hole in it.
 */
export function drawRoomOver(model: HouseInput, levelId: string, poly: Vec2[], props: Partial<RoomInput> = {}): { model: HouseInput; id: string } {
  const m = clone(model);
  const l = level(m, levelId);
  const P = normalizeOrientation(poly.map(([x, y]) => [round(x), round(y)] as Vec2));
  const id = props.id ?? uniqueRoomId(l);
  const added: RoomInput = setRoomPolygon({ ...props, id } as RoomInput, P);
  const pMin = bbox(P).min;
  const ring = (q: Vec2[]): [Vec2, Vec2][] => q.map((a, i) => [a, q[(i + 1) % q.length]]);
  const { min: pLo, max: pHi } = bbox(P);
  for (const r of [...l.rooms]) {
    if (r.kind === "void") continue;
    const R = roomPolygon(m, r);
    const { min, max } = bbox(R);
    if (min[0] >= pHi[0] - 1e-6 || max[0] <= pLo[0] + 1e-6 || min[1] >= pHi[1] - 1e-6 || max[1] <= pLo[1] + 1e-6) continue;
    const faces = closedFaces([...ring(R), ...ring(P)], 0.01, 0).filter((f) => pointInPolygon(labelPoint(f), R));
    const nested = P.every((p) => pointInPolygon(p, R) && edgeDistance(p, R) > 0.01);
    const covered = nested ? [P] : faces.filter((f) => pointInPolygon(labelPoint(f), P));
    if (!covered.length) continue;
    // what stands in the covered part goes to the new room, in place
    const rMin = min;
    const inP = (rel: [number, number]) => pointInPolygon([rMin[0] + rel[0], rMin[1] + rel[1]], P);
    const toNew = (rel: [number, number]): [number, number] => [round(rMin[0] + rel[0] - pMin[0]), round(rMin[1] + rel[1] - pMin[1])];
    const split = <T extends { at: [number, number] }>(list: T[] | undefined, into: (x: T) => void): T[] | undefined => {
      if (!list) return list;
      const stay = list.filter((x) => !inP(x.at));
      for (const x of list) if (inP(x.at)) into({ ...x, at: toNew(x.at) });
      return stay.length ? stay : undefined;
    };
    r.furniture = split(r.furniture, (x) => (added.furniture ??= []).push(x));
    r.cameras = split(r.cameras, (x) => (added.cameras ??= []).push(x));
    r.devices = split(r.devices, (x) => (added.devices ??= []).push(x));
    r.roof_windows = split(r.roof_windows, (x) => (added.roof_windows ??= []).push(x));
    if (r.lights) {
      const stay = r.lights.filter((li) => !li.at || !inP(li.at));
      for (const li of r.lights)
        if (li.at && inP(li.at)) (added.lights ??= []).push({ ...li, at: toNew(li.at), ...(li.to ? { to: toNew(li.to) } : {}), ...(li.spots ? { spots: li.spots.map(toNew) } : {}) });
      r.lights = stay.length ? stay : undefined;
    }
    for (const k of ["furniture", "cameras", "devices", "roof_windows", "lights"] as const) if (r[k] === undefined) delete r[k];
    // its doors and windows on the new room's sides
    for (const o of l.openings ?? []) {
      if (o.room !== r.id) continue;
      const along = o.side === "north" || o.side === "south" ? 0 : 1;
      const across = 1 - along;
      const mid = rMin[along] + o.at + o.width / 2;
      const sign = o.side === "north" || o.side === "west" ? 1 : -1;
      let line = Infinity;
      R.forEach((a, i) => {
        const b = R[(i + 1) % R.length];
        if (Math.abs(a[across] - b[across]) < 1e-6 && Math.min(a[along], b[along]) - 1e-6 <= mid && mid <= Math.max(a[along], b[along]) + 1e-6) line = Math.min(line, sign * a[across]);
      });
      if (!Number.isFinite(line)) continue;
      const at: Vec2 = along === 0 ? [mid, sign * line] : [sign * line, mid];
      if (edgeDistance(at, P) < 1e-3) {
        o.room = id;
        o.at = round(mid - o.width / 2 - pMin[along]);
      }
    }
    if (nested) continue;
    const rest = faces.filter((f) => !covered.includes(f));
    if (!rest.length) {
      // covered wholly: it goes (what was in it is the new room's now)
      l.rooms = l.rooms.filter((x) => x !== r);
      if (l.walls) l.walls = l.walls.filter((w) => !w.between?.includes(r.id));
      if (l.openings) l.openings = l.openings.filter((o) => o.room !== r.id);
      continue;
    }
    const centre = labelPoint(R);
    const keep = rest.find((f) => pointInPolygon(centre, f)) ?? rest.reduce((a, b) => (Math.abs(signedArea(a)) >= Math.abs(signedArea(b)) ? a : b));
    const { area_id: _a, name: _n, part_of: _o, furniture: _f, lights: _l, cameras: _c, devices: _d, roof_windows: _w, id: _id, rect: _r, polygon: _p, ...finishes } = r;
    const taken = [...l.rooms.map((x) => x.id), id];
    const parts = rest
      .filter((f) => f !== keep)
      .map((f) => {
        const pid = uniqueId(taken, `${r.id}_2`);
        taken.push(pid);
        return { poly: f, room: { ...finishes, id: pid } as RoomInput };
      });
    splitInto(m, l, r.id, keep, parts);
  }
  if (l.openings && !l.openings.length) delete l.openings;
  if (l.walls && !l.walls.length) delete l.walls;
  l.rooms.push(added);
  dropLostParts(m);
  return { model: m, id };
}


/** The parts of a→b not lying along any of the segments (a wall drawn over walls adds only what is new). */
export function uncoveredPieces(a: Vec2, b: Vec2, segments: [Vec2, Vec2][], min = 0.05): [Vec2, Vec2][] {
  const length = dist(a, b);
  if (length < 1e-9) return [];
  const covered: [number, number][] = [];
  for (const [c, d] of segments) {
    const pc = project(c, a, b);
    const pd = project(d, a, b);
    if (pc.distance > 0.01 || pd.distance > 0.01) continue;
    covered.push([Math.min(pc.t, pd.t), Math.max(pc.t, pd.t)]);
  }
  covered.sort((x, y) => x[0] - y[0]);
  const out: [Vec2, Vec2][] = [];
  const at = (t: number): Vec2 => [round(a[0] + ((b[0] - a[0]) * t) / length), round(a[1] + ((b[1] - a[1]) * t) / length)];
  let from = 0;
  for (const [s, e] of covered) {
    if (s - from >= min) out.push([at(from), at(Math.min(s, length))]);
    from = Math.max(from, e);
    if (from >= length) break;
  }
  if (length - from >= min) out.push([at(from), at(length)]);
  return out;
}

const SIDES_CW: Side[] = ["north", "east", "south", "west"];

/**
 * Turns a floor (by 90°, 180° or 270°, clockwise on the plan, around `about`) and moves it by
 * `by`: its rooms with everything in them (furniture, lamps, cameras, roof windows), its doors
 * and windows (onto the side they face now, in the same place), its drawn walls, its own
 * outline, the robots and energy items on it. A robot's map of another floor, say, put in line.
 */
export function transformLevel(model: HouseInput, levelId: string, t: { turn: 0 | 90 | 180 | 270; about: Vec2; by: Vec2 }): HouseInput {
  const m = clone(model);
  const l = level(m, levelId);
  const k = t.turn / 90;
  const at = ([x, y]: Vec2): Vec2 => {
    let dx = x - t.about[0];
    let dy = y - t.about[1];
    // clockwise on the plan (y points south): north becomes east
    for (let i = 0; i < k; i++) [dx, dy] = [-dy, dx];
    return [round(t.about[0] + dx + t.by[0]), round(t.about[1] + dy + t.by[1])];
  };
  const side = (s: Side): Side => SIDES_CW[(SIDES_CW.indexOf(s) + k) % 4];
  const oldRooms = new Map(l.rooms.map((r) => [r.id, roomPolygon(m, r)]));
  // doors and windows: where their middle is in the house now
  const openingAt = new Map<OpeningInput, Vec2>();
  for (const o of l.openings ?? []) {
    const poly = oldRooms.get(o.room);
    if (!poly) continue;
    const { min, max } = bbox(poly);
    const along = min[o.side === "north" || o.side === "south" ? 0 : 1] + o.at + o.width / 2;
    openingAt.set(o, o.side === "north" ? [along, min[1]] : o.side === "south" ? [along, max[1]] : o.side === "west" ? [min[0], along] : [max[0], along]);
  }
  l.rooms = l.rooms.map((r) => {
    const poly = oldRooms.get(r.id)!;
    const from = bbox(poly).min;
    const moved = poly.map(at);
    const to = bbox(moved).min;
    const rel = (p: [number, number]): [number, number] => {
      const w = at([from[0] + p[0], from[1] + p[1]]);
      return [round(w[0] - to[0]), round(w[1] - to[1])];
    };
    const next = setRoomPolygon({ ...r }, moved);
    // a garden's terrain: its corners' heights go where its corners went, its points as its pieces
    if (r.ground?.corners) next.ground = { ...next.ground, corners: carriedHeights(r, next, at) };
    if (r.ground?.points) next.ground = { ...next.ground, points: r.ground.points.map((pt) => ({ ...pt, at: rel(pt.at) })) };
    if (r.furniture) next.furniture = r.furniture.map((f) => ({ ...f, at: rel(f.at), ...(f.line ? { line: f.line.map(rel) } : {}), ...(f.area ? { area: f.area.map(rel) } : {}), ...(t.turn || f.rotation ? { rotation: ((f.rotation ?? 0) + t.turn) % 360 } : {}) }));
    if (r.cameras) next.cameras = r.cameras.map((c) => ({ ...c, at: rel(c.at), ...(c.direction !== undefined || t.turn ? { direction: ((c.direction ?? 180) + t.turn) % 360 } : {}) }));
    if (r.devices) next.devices = r.devices.map((d) => ({ ...d, at: rel(d.at) }));
    if (r.roof_windows) next.roof_windows = r.roof_windows.map((w) => ({ ...w, at: rel(w.at) }));
    if (r.lights) next.lights = r.lights.map((li) => ({ ...li, ...(li.at ? { at: rel(li.at) } : {}), ...(li.to ? { to: rel(li.to) } : {}), ...(li.spots ? { spots: li.spots.map(rel) } : {}), ...(li.line ? { line: li.line.map(rel) } : {}) }));
    if (r.wall_sides) next.wall_sides = Object.fromEntries(Object.entries(r.wall_sides).map(([s, v]) => [side(s as Side), v]));
    return next;
  });
  for (const o of l.openings ?? []) {
    const mid = openingAt.get(o);
    const poly = l.rooms.find((r) => r.id === o.room);
    if (!mid || !poly) continue;
    o.side = side(o.side);
    const { min } = bbox(roomPolygon(m, poly));
    const w = at(mid);
    o.at = round((o.side === "north" || o.side === "south" ? w[0] - min[0] : w[1] - min[1]) - o.width / 2);
  }
  if (l.walls)
    l.walls = l.walls.map((w) => ({
      ...w,
      ...(w.line && w.line.every((p) => typeof p[0] === "number" && typeof p[1] === "number") ? { line: (w.line as [Vec2, Vec2]).map(at) as [Vec2, Vec2] } : {}),
      ...(w.side ? { side: side(w.side) } : {}),
    }));
  if (l.party_walls) l.party_walls = l.party_walls.map(side);
  // a floor of its own shape keeps it, turned; one sharing a drawn house outline gets its own
  if (l.outline && l.outline !== "auto") {
    const { id: _id, ...shape } = setRoomPolygon({ id: "" }, shapePolygon(m, l.outline).map(at));
    l.outline = shape;
  } else if (!l.outline && m.outline && m.outline !== "auto") {
    const { id: _id, ...shape } = setRoomPolygon({ id: "" }, shapePolygon(m, m.outline).map(at));
    l.outline = shape;
  }
  for (const r of m.robots ?? [])
    if (r.level === levelId) {
      r.dock = at(r.dock);
      if (r.position?.points) r.position.points = r.position.points.map(([reading, plan]) => [reading, at(plan)]);
    }
  for (const e of m.energy ?? []) if (e.level === levelId && e.at) e.at = at(e.at);
  return m;
}

/**
 * A piece's, room's or door's info with a change: what becomes empty (a blank note, the
 * last link, private off) goes, and an info with nothing left is no info at all, so the
 * house file stays short.
 */
export function editInfo(info: InfoInput | undefined, patch: Partial<InfoInput>): InfoInput | undefined {
  const next: Record<string, unknown> = { ...info, ...patch };
  for (const [k, v] of Object.entries(next)) {
    const empty = v === undefined || v === false || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length) || (v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);
    if (empty) delete next[k];
  }
  return Object.keys(next).length ? (next as InfoInput) : undefined;
}

/** A section's line with one more step: its longest stretch split in the middle, the rest 1 m further back. */
export function addSectionStep(model: HouseInput, index: number): HouseInput {
  const next = structuredClone(model);
  const s = next.sections?.[index];
  if (!s) return model;
  const look = LOOK[s.look];
  const u = (p: [number, number]) => Math.abs(look[1]) * p[0] + Math.abs(look[0]) * p[1];
  let k = 0;
  s.line.forEach((p, i) => {
    if (i && Math.abs(u(p) - u(s.line[i - 1])) > Math.abs(u(s.line[k + 1]) - u(s.line[k]))) k = i - 1;
  });
  const [a, b] = [s.line[k], s.line[k + 1]];
  const r = (x: number) => Math.round(x * 100) / 100;
  const mid: [number, number] = [r((a[0] + b[0]) / 2), r((a[1] + b[1]) / 2)];
  const back = (p: [number, number]): [number, number] => [r(p[0] + look[0]), r(p[1] + look[1])];
  s.line = [...s.line.slice(0, k + 1), mid, back(mid), ...s.line.slice(k + 1).map(back)];
  return next;
}

/** A stepped section straight again: from its first point across to where its last one is. */
export function straightenSection(model: HouseInput, index: number): HouseInput {
  const next = structuredClone(model);
  const s = next.sections?.[index];
  if (!s) return model;
  const [a, b] = [s.line[0], s.line[s.line.length - 1]];
  // the end comes forward or back to the start's line
  s.line = [a, s.look === "north" || s.look === "south" ? [b[0], a[1]] : [a[0], b[1]]];
  return next;
}

// ----- pieces and strips along a line -----

/** A line with a point added in the middle of its longest stretch (a corner to drag). */
export function withPointAdded(line: [number, number][]): [number, number][] {
  let k = 0;
  let best = -1;
  for (let i = 0; i + 1 < line.length; i++) {
    const len = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    if (len > best) [best, k] = [len, i];
  }
  const [a, b] = [line[k], line[k + 1]];
  return [...line.slice(0, k + 1), [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)], ...line.slice(k + 1)];
}

/** A hedge, fence or path laid along a line: its two ends where it stood (along its width), then more points can be added. */
export function layAlongLine(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f || f.line) return model;
  const w = (f.size ?? FURNITURE[f.type].size)[0];
  const a = ((f.rotation ?? 0) * Math.PI) / 180;
  const [dx, dy] = [(Math.cos(a) * w) / 2, (Math.sin(a) * w) / 2];
  return updateFurniture(model, levelId, roomId, index, { line: [[round(f.at[0] - dx), round(f.at[1] - dy)], [round(f.at[0] + dx), round(f.at[1] + dy)]] });
}

/** A piece's line changed (a point moved, one added, rounded or not): its handle stays at the line's middle. */
export function setPieceLine(model: HouseInput, levelId: string, roomId: string, index: number, line: [number, number][], smooth?: boolean): HouseInput {
  const mid = lineMiddle(line);
  const rounded = line.map(([x, y]) => [round(x), round(y)] as [number, number]);
  return updateFurniture(model, levelId, roomId, index, { line: rounded, at: [round(mid[0]), round(mid[1])], ...(smooth !== undefined ? { smooth: smooth || undefined } : {}) });
}

/** A piece along a line standing straight again: from its line's first point to its last. */
export function straightenPiece(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f?.line) return model;
  const [a, b] = [f.line[0], f.line[f.line.length - 1]];
  const d = (f.size ?? FURNITURE[f.type].size)[1];
  return updateFurniture(model, levelId, roomId, index, {
    line: undefined,
    smooth: undefined,
    at: [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)],
    size: [Math.max(0.2, round(Math.hypot(b[0] - a[0], b[1] - a[1]))), d],
    rotation: round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI),
  });
}

/**
 * A hedge planted along a path (or another piece along a line), on one side of it (`side` 1:
 * left looking along it, −1: right), just clear of it: the path's line moved out by half of
 * each one's depth. Returns the model and the new hedge's index.
 */
export function plantAlong(model: HouseInput, levelId: string, roomId: string, index: number, side: 1 | -1, item: Omit<FurnitureInput, "at">): { model: HouseInput; index: number } {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f?.line) return { model, index: -1 };
  const own = (f.size ?? FURNITURE[f.type].size)[1];
  const depth = (item.size ?? FURNITURE[item.type].size)[1];
  const line = offsetLine(f.line, side * (own / 2 + depth / 2 + 0.05)).map(([x, y]) => [round(x), round(y)] as [number, number]);
  const mid = lineMiddle(line);
  return addFurniture(model, levelId, roomId, { ...item, at: [round(mid[0]), round(mid[1])], line, ...(f.smooth ? { smooth: true } : {}) });
}

/** An LED strip along a path's edge (`side` as plantAlong), a few centimetres above the ground: a light on that line. */
export function stripAlong(model: HouseInput, levelId: string, roomId: string, index: number, side: 1 | -1, entity: string): HouseInput {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f?.line) return model;
  const own = (f.size ?? FURNITURE[f.type].size)[1];
  const line = offsetLine(f.line, side * Math.max(0, own / 2 - 0.03));
  const m = setLightShape(model, levelId, roomId, entity, { type: "strip", line, height: 0.05, ...(f.smooth ? { smooth: true } : {}) }, lineMiddle(line));
  return m;
}

// ----- pieces filling an area of their own shape -----

/** An area with a corner added in the middle of its longest side (the closing side counts too). */
export function withCornerAdded(area: [number, number][]): [number, number][] {
  let k = 0;
  let best = -1;
  for (let i = 0; i < area.length; i++) {
    const [a, b] = [area[i], area[(i + 1) % area.length]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best) [best, k] = [len, i];
  }
  const [a, b] = [area[k], area[(k + 1) % area.length]];
  return [...area.slice(0, k + 1), [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)], ...area.slice(k + 1)];
}

/**
 * A pond, a pool, a bed or a path drawn as an area: its rectangle's four corners (as it stood,
 * turned), then corners can be added and dragged. A pool or pond still of type item becomes
 * water (an area is for water, beds and paths).
 */
export function drawAsArea(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f || f.area) return model;
  const [w, d] = f.size ?? FURNITURE[f.type].size;
  const corners: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const area = turnPoints(corners.map(([x, y]) => [f.at[0] + x, f.at[1] + y]), f.at as Vec2, f.rotation ?? 0);
  // (its corners as it stood: turned already, so it turns no more)
  return updateFurniture(model, levelId, roomId, index, { area, line: undefined, rotation: undefined, ...(f.type === "item" ? { type: "water" as const } : {}) });
}

/** A piece's area changed (a corner moved, one added, rounded or not): its handle stays in the middle of it. */
export function setPieceArea(model: HouseInput, levelId: string, roomId: string, index: number, area: [number, number][], smooth?: boolean): HouseInput {
  const mid = lineMiddle(area);
  const rounded = area.map(([x, y]) => [round(x), round(y)] as [number, number]);
  return updateFurniture(model, levelId, roomId, index, { area: rounded, at: [round(mid[0]), round(mid[1])], ...(smooth !== undefined ? { smooth: smooth || undefined } : {}) });
}

/** A piece of its own shape a rectangle again: the box round its area. */
export function rectangleAgain(model: HouseInput, levelId: string, roomId: string, index: number): HouseInput {
  const f = level(model, levelId).rooms.find((r) => r.id === roomId)?.furniture?.[index];
  if (!f?.area) return model;
  const { min, max } = pointsBox(f.area);
  return updateFurniture(model, levelId, roomId, index, {
    area: undefined,
    smooth: undefined,
    rotation: undefined,
    at: [round((min[0] + max[0]) / 2), round((min[1] + max[1]) / 2)],
    size: [Math.max(0.2, round(max[0] - min[0])), Math.max(0.2, round(max[1] - min[1]))],
  });
}
