// What changed between two versions of a house ("before the renovation" and now): floors and
// rooms added or taken away, rooms grown or shrunk, doors and windows, furniture added, taken
// away or moved. Pure: the editor lists it and draws the old rooms over the plan.
import { signedArea } from "../model/geometry";
import type { FurnitureInput, HouseInput, LevelInput, RoomInput } from "../model/types";
import { roomPolygon } from "./ops";

export type ChangeKey =
  | "floor_added"
  | "floor_removed"
  | "room_added"
  | "room_removed"
  | "room_resized"
  | "room_reshaped"
  | "room_changed"
  | "openings"
  | "furniture"
  | "roof"
  | "other";

export interface Change {
  key: ChangeKey;
  /** The floor it is on (now, or then for what was taken away). */
  level?: string;
  room?: string;
  /** Areas in m² (resized), counts (openings, furniture). */
  from?: number;
  to?: number;
  added?: number;
  removed?: number;
  moved?: number;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const area = (m: HouseInput, r: RoomInput) => Math.abs(signedArea(roomPolygon(m, r)));

/**
 * Two lists of things matched up: those just alike first, then those of one kind (`kindOf`)
 * that changed (moved, turned, recoloured), the rest added or taken away.
 */
function matchUp<T>(was: T[], now: T[], kindOf: (x: T) => string) {
  const left = [...was];
  const fresh: T[] = [];
  for (const x of now) {
    const i = left.findIndex((y) => same(x, y));
    if (i >= 0) left.splice(i, 1);
    else fresh.push(x);
  }
  let moved = 0;
  const added: T[] = [];
  for (const x of fresh) {
    const i = left.findIndex((y) => kindOf(y) === kindOf(x));
    if (i >= 0) {
      left.splice(i, 1);
      moved++;
    } else added.push(x);
  }
  return { added: added.length, removed: left.length, moved };
}

const pieceKind = (f: FurnitureInput) => `${f.type}|${f.model ?? ""}|${f.entity ?? ""}`;

/** A room without what is counted on its own (its shape, its furniture). */
const roomRest = ({ polygon, rect, furniture, ...rest }: RoomInput) => (void polygon, void rect, void furniture, rest);
const levelRest = ({ rooms, openings, ...rest }: LevelInput) => (void rooms, void openings, rest);

/** What changed from `was` to `now`, floor by floor in the order they are now (then those gone). */
export function compareHouses(was: HouseInput, now: HouseInput): Change[] {
  const out: Change[] = [];
  const before = new Map(was.levels.map((l) => [l.id, l]));
  for (const level of now.levels) {
    const old = before.get(level.id);
    if (!old) {
      out.push({ key: "floor_added", level: level.id });
      continue;
    }
    const oldRooms = new Map(old.rooms.map((r) => [r.id, r]));
    for (const room of level.rooms) {
      const then = oldRooms.get(room.id);
      if (!then) {
        out.push({ key: "room_added", level: level.id, room: room.id });
        continue;
      }
      const [a, b] = [area(was, then), area(now, room)];
      if (Math.abs(a - b) >= 0.05) out.push({ key: "room_resized", level: level.id, room: room.id, from: Math.round(a * 10) / 10, to: Math.round(b * 10) / 10 });
      else if (!same(roomPolygon(was, then), roomPolygon(now, room))) out.push({ key: "room_reshaped", level: level.id, room: room.id });
      const pieces = matchUp(then.furniture ?? [], room.furniture ?? [], pieceKind);
      if (pieces.added || pieces.removed || pieces.moved) out.push({ key: "furniture", level: level.id, room: room.id, ...pieces });
      if (!same(roomRest(then), roomRest(room))) out.push({ key: "room_changed", level: level.id, room: room.id });
    }
    for (const room of old.rooms) if (!level.rooms.some((r) => r.id === room.id)) out.push({ key: "room_removed", level: level.id, room: room.id });
    const openings = matchUp(old.openings ?? [], level.openings ?? [], (o) => `${o.room}|${o.type ?? "window"}`);
    if (openings.added || openings.removed || openings.moved) out.push({ key: "openings", level: level.id, ...openings });
    if (!same(levelRest(old), levelRest(level)) && !out.some((c) => c.level === level.id)) out.push({ key: "other", level: level.id });
  }
  for (const level of was.levels) if (!now.levels.some((l) => l.id === level.id)) out.push({ key: "floor_removed", level: level.id });
  if (!same(was.roof, now.roof)) out.push({ key: "roof" });
  // anything else (the outline, walls, energy, the house book): said once
  if (!out.length && !same(was, now)) out.push({ key: "other" });
  return out;
}
