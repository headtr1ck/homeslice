// A house with only some of its rooms, for a card of one room (or a few): what stands in
// them, their walls with their doors and windows, and nothing else to draw or to compute.

import { edgeDistance, innermost, labelPoint, pointInPolygon, within } from "./geometry";
import { roomsOutlines } from "./faces";
import { isWithin } from "./steps";
import type { House, Level, Room, Vec2, Vertical } from "./types";
import { outerFace, type Wall, type WallOpening } from "./walls";

/** Whether a card's `rooms:` entry names this room: its id, `level/room` where two floors use one id, its HA area, or the room it is part of. */
export const names = (level: Pick<Level, "id">, room: Pick<Room, "id" | "areaId" | "partOf">, id: string) =>
  id === room.id || id === `${level.id}/${room.id}` || id === room.areaId || (!!room.partOf && (id === room.partOf || id === room.partOf.split("/")[1]));

/** Which of these shapes on one floor hang together (up to a wall apart): for each, the first of its group. */
export function piecesOf(polygons: Vec2[][]): number[] {
  const first = polygons.map((_, i) => i);
  const near = (a: Vec2[], b: Vec2[]) => a.some((p) => edgeDistance(p, b) < 0.5) || b.some((p) => edgeDistance(p, a) < 0.5);
  polygons.forEach((a, i) => {
    for (let j = 0; j < i; j++) {
      if (first[i] === first[j] || !near(a, polygons[j])) continue;
      const [to, from] = [Math.min(first[i], first[j]), Math.max(first[i], first[j])];
      first.forEach((x, k) => x === from && (first[k] = to));
    }
  });
  return first;
}

/** Whether it names this whole floor: its id or its HA floor, unless a room is called that; `level/*` is always the floor. */
export const namesFloor = (house: House, level: Level, id: string) =>
  level.rooms.some((r) => r.kind !== "void") &&
  (id === `${level.id}/*` || ((id === level.id || id === level.floorId) && !house.levels.some((l) => l.rooms.some((r) => names(l, r, id)))));

/** What a card shows of one room: its label without the name, or with other readings than the card's `values`. */
export interface CardRoom {
  name?: boolean;
  values?: string[];
}
/** A card's `rooms:`: a list shows only these rooms (or floors), a map all of them; both can say what a room's label shows. */
export type CardRooms = string | (string | Record<string, CardRoom>)[] | Record<string, CardRoom>;

/** A card's `rooms:` taken apart: the only rooms it shows (undefined: all), and what it says about single ones. */
export function cardRooms(rooms: CardRooms | undefined): { only?: string[]; own: Record<string, CardRoom> } {
  const list = typeof rooms === "string" ? [rooms] : rooms;
  if (!Array.isArray(list)) return { own: list ?? {} };
  const own = Object.assign({}, ...list.filter((x) => typeof x !== "string")) as Record<string, CardRoom>;
  return { ...(list.length ? { only: list.flatMap((x) => (typeof x === "string" ? [x] : Object.keys(x))) } : {}), own };
}

/** The other way round, as short as it can be written. */
export function writeCardRooms(only: string[] | undefined, own: Record<string, CardRoom>): CardRooms | undefined {
  const said = Object.fromEntries(Object.entries(own).filter(([, o]) => o && Object.keys(o).length));
  if (only) return only.map((id) => (said[id] ? { [id]: said[id] } : id));
  return Object.keys(said).length ? said : undefined;
}

/** What a card says about this room: by its id, over that by `level/room` (where two floors use one id). */
export const cardRoom = (own: Record<string, CardRoom>, levelId: string, roomId: string): CardRoom => ({ ...own[roomId], ...own[`${levelId}/${roomId}`] });

/** The house without what stands in its gardens, for a card that leaves them out; what hangs on a wall (a wallbox, a lamp) stays. */
export const clearedOutdoors = (house: House): House => ({
  ...house,
  levels: house.levels.map((l) => ({ ...l, rooms: l.rooms.map((r) => (r.kind === "outdoor" ? { ...r, furniture: r.furniture.filter((f) => f.mount === "wall") } : r)) })),
});

/**
 * The house reduced to the rooms and floors named (all levels stay, so their order and heights do; the
 * other levels are empty). `missing`: the entries that name neither.
 */
export function onlyRooms(house: House, walls: Map<string, Wall[]>, ids: string[]): { house: House; walls: Map<string, Wall[]>; missing: string[] } {
  const missing = ids.filter((id) => !house.levels.some((l) => namesFloor(house, l, id) || l.rooms.some((r) => names(l, r, id))));
  const outWalls = new Map<string, Wall[]>();
  const whole = new Set<number>();
  const levels = house.levels.map((level): Level => {
    // (a roof level stays: the rooms under it keep their slopes; the card doesn't draw it)
    if (level.kind === "roof") return level;
    // (a whole floor is as it is in the house, a landing that is no room of its own included)
    if (ids.some((id) => namesFloor(house, level, id))) {
      whole.add(level.index);
      outWalls.set(level.id, walls.get(level.id) ?? []);
      return level;
    }
    const named = level.rooms.filter((r) => r.kind !== "void" && ids.some((id) => names(level, r, id)));
    // (shafts and closets drawn as holes in a room's floor stay holes)
    const rooms = level.rooms.filter((r) => named.includes(r) || (r.kind === "void" && named.some((n) => within(r.polygon, n.polygon))));
    const kept = (levelWalls: Wall[]) => levelWalls.flatMap((w) => keepWall(w, named) ?? []);
    const own = kept(walls.get(level.id) ?? []);
    outWalls.set(level.id, own);
    // their floor: the outer edge of the rooms inside, each edge out to the face of its wall
    const inside = named.filter((r) => r.kind === "room" || (level.outline.length > 0 && pointInPolygon(labelPoint(r.polygon), level.outline)));
    const groups = roomsOutlines(inside.map((r) => r.polygon));
    // (a shed or a carport stays a building of its own)
    const building = (poly: Vec2[]) => level.annexes.findIndex((b) => pointInPolygon(labelPoint(poly), b));
    const [outline = [], ...others] = groups.filter((g) => building(g) < 0);
    const annexes = [...others, ...groups.filter((g) => building(g) >= 0)];
    const openings = level.openings.flatMap((o) => {
      const at = own.flatMap((w) => w.openings).find((x) => x.id.replace(/~\d+$/, "") === o.id);
      return at ? [{ ...o, room: at.room }] : [];
    });
    return {
      ...level,
      rooms,
      openings,
      outline,
      outer: outline.length ? outerFace(outline, own) : [],
      annexes,
      annexesOuter: annexes.map((a) => outerFace(a, own)),
      annexBuildings: annexes.map((a) => level.annexBuildings[building(a)] ?? { roof: "flat", pitch: 0, open: false }),
      railings: level.railings.filter((r) => named.some((n) => pointInPolygon(middle(r.a, r.b), n.polygon))),
    };
  });
  // a room that shows on a level: at a plan point
  const over = (index: number, v: Vertical) => whole.has(index) || (levels[index]?.rooms.some((r) => r.kind !== "void" && pointInPolygon(labelPoint(v.polygon), r.polygon)) ?? false);
  return {
    house: {
      ...house,
      levels,
      // stairs storey by storey: the flight with the room it starts in, the hole and its railing with the one it leads to
      // (steps within a level: with the room they stand in)
      vertical: house.vertical.flatMap((v) =>
        isWithin(v) ? (over(v.from, v) ? [v] : []) :
        Array.from({ length: v.to - v.from }, (_, i): Vertical => ({ ...v, from: v.from + i, to: v.from + i + 1 })).flatMap((s): Vertical[] => {
          const [flight, hole] = [over(s.from, s), over(s.to, s)];
          return flight && hole ? [s] : flight ? [{ ...s, part: "flight" }] : hole ? [{ ...s, part: "hole" }] : [];
        }),
      ),
      robots: house.robots.filter((r) => levels[r.levelIndex]?.rooms.some((x) => pointInPolygon(r.dock, x.polygon))),
      // the energy flows and the sections are of the whole house
      energy: [],
      sections: [],
    },
    walls: outWalls,
    missing,
  };
}

const middle = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * A wall as the rooms shown need it, or null: one of them has to stand on it. An inside wall
 * to a room left out is seen from outside now: it gives way to the camera like an outside
 * wall, and a door defined from the other room is this room's.
 */
function keepWall(w: Wall, rooms: Room[]): Wall | null {
  const mine = rooms.filter((r) => w.rooms.includes(r.id));
  const m = middle(w.a, w.b);
  if (!mine.length) return !w.rooms.length && w.type === "interior" && rooms.some((r) => pointInPolygon(m, r.polygon)) ? w : null;
  if (w.type !== "interior") return w;
  // the rooms shown on its two sides (a room may lie inside another: the innermost)
  const [front, back] = [0.1, -0.1].map((d) => innermost(rooms, [m[0] + w.normal[0] * d, m[1] + w.normal[1] * d]));
  if (front && back) return w;
  const room = front ?? back ?? mine[0];
  // its normal away from the room
  const wall = front ? turned(w) : w;
  return {
    ...wall,
    outward: true,
    // (no step down to a room that isn't there)
    ...(wall.floors ? { floors: [wall.floors[1], wall.floors[1]] as [number, number] } : {}),
    openings: wall.openings.map((o) => (o.room === room.id ? o : seenFrom(o, room.id))),
  };
}

/** The same wall drawn the other way (its normal on the other side). */
function turned(w: Wall): Wall {
  const length = Math.hypot(w.line[1][0] - w.line[0][0], w.line[1][1] - w.line[0][1]);
  return {
    ...w,
    a: w.b,
    b: w.a,
    line: [w.line[1], w.line[0]],
    normal: [-w.normal[0], -w.normal[1]],
    extendStart: w.extendEnd,
    extendEnd: w.extendStart,
    ...(w.floors ? { floors: [w.floors[1], w.floors[0]] as [number, number] } : {}),
    openings: w.openings.map((o) => ({ ...o, start: length - o.end, end: length - o.start })).reverse(),
  };
}

/** A door or window as the room on its other side has it: left is right, in is out. */
const seenFrom = (o: WallOpening, room: string): WallOpening => ({ ...o, room, hinge: o.hinge === "left" ? "right" : "left", swing: o.swing === "in" ? "out" : "in", tip: 1 - o.tip });
