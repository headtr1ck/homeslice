import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { expandHouse } from "./expand";
import { pointInPolygon } from "./geometry";
import { cardRoom, cardRooms, onlyRooms, piecesOf, writeCardRooms } from "./rooms";
import { areaLightRooms } from "./lights";
import type { HouseInput, Vec2 } from "./types";
import { deriveWalls, hingeAtStart, type Wall } from "./walls";

const load = (raw: unknown) => {
  const house = expandHouse(raw).house!;
  return { house, walls: new Map<string, Wall[]>(house.levels.map((l) => [l.id, deriveWalls(l, house.walls)])) };
};
const detached = load(parse(readFileSync("examples/houses/detached.yaml", "utf8")));

describe("a card's rooms", () => {
  it("keeps the rooms named, by id, level/id or area, and says which it doesn't know", () => {
    const { house, missing } = onlyRooms(detached.house, detached.walls, ["kitchen", "first/bath", "attic"]);
    expect(house.levels.map((l) => l.rooms.map((r) => r.id))).toEqual([["kitchen"], ["bath"], []]);
    expect(missing).toEqual(["attic"]);
    const area = detached.house.levels[0].rooms.find((r) => r.id === "living")!.areaId!;
    expect(onlyRooms(detached.house, detached.walls, [area]).house.levels[0].rooms.map((r) => r.id)).toEqual(["living"]);
  });

  it("keeps every part of a room named, on every floor; a part named alone is only that part", () => {
    const raw = parse(readFileSync("examples/houses/detached.yaml", "utf8")) as HouseInput;
    raw.levels[1].rooms.find((r) => r.id === "landing")!.part_of = "ground/hall";
    const { house, walls } = load(raw);
    const ids = (...rooms: string[]) => onlyRooms(house, walls, rooms).house.levels.map((l) => l.rooms.map((r) => r.id));
    expect(ids("hall")).toEqual([["hall"], ["landing"], []]);
    expect(ids("ground/hall")).toEqual([["hall"], ["landing"], []]);
    expect(ids("landing")).toEqual([[], ["landing"], []]);
  });

  it("gives a part its main room's area, sensors and name, unless it has an area of its own", () => {
    const at = (id: string, more: object) => ({ id, rect: [0, 0, 4, 4], ...more });
    const h = (part: object) =>
      expandHouse({ schema: 2, id: "h", outline: "auto", levels: [
        { id: "g", rooms: [at("hall", { area_id: "hall", temperature: "sensor.hall" })] },
        { id: "f", rooms: [at("landing", { part_of: "g/hall", ...part })] },
      ] });
    const [, f] = h({}).house!.levels;
    expect(h({}).issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(f.rooms[0]).toMatchObject({ partOf: "g/hall", areaId: "hall", sharesArea: true, name: "hall", sensors: { temperature: "sensor.hall" } });
    // (the area's lights are placed once, in the main room)
    expect(areaLightRooms(f.rooms).size).toBe(0);
    const own = h({ area_id: "landing" }).house!.levels[1].rooms[0];
    expect(own).toMatchObject({ partOf: "g/hall", areaId: "landing" });
    expect(own.sensors).toBeUndefined();
    expect(areaLightRooms([own]).size).toBe(1);
  });

  it("tells the pieces of a room that stand apart", () => {
    const at = (x: number, y: number, w = 4, d = 4): Vec2[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
    // front | the house | back, and a patio that touches the back
    expect(piecesOf([at(0, 0), at(0, 14), at(0, 18)])).toEqual([0, 1, 1]);
    // two apart, joined by a third (along part of an edge, no corner in common)
    expect(piecesOf([at(0, 0), at(10, 0), at(4, 1, 6, 1)])).toEqual([0, 0, 0]);
    expect(piecesOf([at(0, 0)])).toEqual([0]);
  });

  it("keeps a whole floor, by its id or Home Assistant's; a room called the same comes first, level/* is the floor", () => {
    const { house, walls } = detached;
    const ids = (...rooms: string[]) => onlyRooms(house, walls, rooms).house.levels.map((l) => l.rooms.map((r) => r.id));
    const all = house.levels.map((l) => l.rooms.map((r) => r.id));
    expect(ids("first")).toEqual([[], all[1], []]);
    expect(ids(house.levels[1].floorId!)).toEqual(ids("first"));
    // as it is in the house: its outline and walls, the hole of the stairs up to it
    const alone = onlyRooms(house, walls, ["first"]);
    expect(alone.house.levels[1]).toBe(house.levels[1]);
    expect(alone.walls.get("first")).toBe(walls.get("first"));
    expect(alone.house.vertical).toMatchObject([{ part: "hole", from: 0, to: 1 }]);
    expect(ids("first", "kitchen")).toEqual([["kitchen"], all[1], []]);
    const same = { ...house, levels: house.levels.map((l, i) => (i ? l : { ...l, rooms: l.rooms.map((r) => (r.id === "kitchen" ? { ...r, id: "first" } : r)) })) };
    expect(onlyRooms(same, walls, ["first"]).house.levels.map((l) => l.rooms.length)).toEqual([1, 0, 0]);
    expect(onlyRooms(same, walls, ["first/*"]).house.levels.map((l) => l.rooms.length)).toEqual([0, all[1].length, 0]);
    // (a floor without rooms is no floor to show)
    expect(onlyRooms(house, walls, ["first", house.levels[2].id, "cellar/*"]).missing).toEqual([house.levels[2].id, "cellar/*"]);
  });

  it("keeps only their walls; those to a room left out face it", () => {
    const { house, walls } = onlyRooms(detached.house, detached.walls, ["kitchen"]);
    const kitchen = house.levels[0].rooms[0];
    const own = walls.get("ground")!;
    expect(own.length).toBeGreaterThan(3);
    expect(own.every((w) => w.rooms.includes("kitchen"))).toBe(true);
    const outward = own.filter((w) => w.outward);
    expect(outward.length).toBeGreaterThan(0);
    for (const w of outward) {
      const at = [(w.a[0] + w.b[0]) / 2 + w.normal[0] * 0.2, (w.a[1] + w.b[1]) / 2 + w.normal[1] * 0.2] as [number, number];
      expect(pointInPolygon(at, kitchen.polygon)).toBe(false);
    }
    // the floor reaches to the outside walls' outer face
    expect(house.levels[0].outer).toHaveLength(house.levels[0].outline.length);
  });

  it("a door of the room next door is this room's, hinged where it was", () => {
    const { house, walls } = load({
      schema: 2,
      id: "t",
      outline: { rect: [0, 0, 8, 4] },
      levels: [{ id: "g", rooms: [{ id: "a", rect: [0, 0, 4, 4] }, { id: "b", rect: [4, 0, 4, 4] }], openings: [{ room: "a", side: "east", at: 1, width: 0.9, type: "door", hinge: "right", swing: "out" }] }],
    });
    const before = walls.get("g")!.find((w) => w.openings.length)!;
    const some = onlyRooms(house, walls, ["b"]);
    const after = some.walls.get("g")!.find((w) => w.openings.length)!;
    expect(after.openings[0]).toMatchObject({ room: "b", hinge: "left", swing: "in" });
    expect(some.house.levels[0].openings).toMatchObject([{ room: "b" }]);
    const hinge = (w: Wall, polygon: [number, number][]) => {
      const o = w.openings[0];
      const t = hingeAtStart(w, o, polygon) ? o.start : o.end;
      const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      return [w.a[0] + ((w.b[0] - w.a[0]) * t) / l, w.a[1] + ((w.b[1] - w.a[1]) * t) / l].map((x) => Math.round(x * 100) / 100);
    };
    expect(hinge(after, house.levels[0].rooms[1].polygon)).toEqual(hinge(before, house.levels[0].rooms[0].polygon));
  });

  it("stairs: the flight with the room it starts in, only its hole with the room above", () => {
    expect(onlyRooms(detached.house, detached.walls, ["hall"]).house.vertical).toMatchObject([{ part: "flight", from: 0, to: 1 }]);
    expect(onlyRooms(detached.house, detached.walls, ["landing"]).house.vertical).toMatchObject([{ part: "hole", from: 0, to: 1 }]);
    expect(onlyRooms(detached.house, detached.walls, ["hall", "landing"]).house.vertical[0].part).toBeUndefined();
    expect(onlyRooms(detached.house, detached.walls, ["kitchen"]).house.vertical).toEqual([]);
  });

  it("a room inside another, shown alone, faces outwards all round; with the room round it, its walls stay inside walls", () => {
    const { house, walls } = load({ schema: 2, id: "t", outline: { rect: [0, 0, 8, 7] }, levels: [{ id: "g", rooms: [{ id: "hall", rect: [0, 0, 8, 7] }, { id: "bath", rect: [3, 2, 2, 2] }] }] });
    const alone = onlyRooms(house, walls, ["bath"]).walls.get("g")!;
    expect(alone).toHaveLength(4);
    expect(alone.every((w) => w.outward)).toBe(true);
    expect(onlyRooms(house, walls, ["bath", "hall"]).walls.get("g")!.some((w) => w.outward)).toBe(false);
  });

  it("a carport stays a building of its own, on its posts", () => {
    const ground = onlyRooms(detached.house, detached.walls, ["carport"]).house.levels[0];
    expect(ground.outline).toEqual([]);
    expect(ground.annexBuildings).toMatchObject([{ open: true }]);
  });
});

describe("a card's rooms option", () => {
  it("a list shows only its rooms, a map every room; both say what single labels show", () => {
    expect(cardRooms(undefined)).toEqual({ own: {} });
    expect(cardRooms([])).toEqual({ own: {} });
    expect(cardRooms("kitchen")).toEqual({ only: ["kitchen"], own: {} });
    expect(cardRooms({ kitchen: { name: false } })).toEqual({ own: { kitchen: { name: false } } });
    expect(cardRooms(["living", { kitchen: { values: [] } }])).toEqual({ only: ["living", "kitchen"], own: { kitchen: { values: [] } } });
  });

  it("is written as short as it can be, and read back the same", () => {
    expect(writeCardRooms(undefined, { kitchen: {} })).toBeUndefined();
    for (const rooms of [["living", { kitchen: { name: false } }], { kitchen: { name: false } }, ["living"]]) {
      const { only, own } = cardRooms(rooms);
      expect(writeCardRooms(only, own)).toEqual(rooms);
    }
  });

  it("goes by the room's id, and by level/id over that", () => {
    const own = { bath: { name: false, values: ["humidity"] }, "first/bath": { name: true } };
    expect(cardRoom(own, "ground", "bath")).toEqual({ name: false, values: ["humidity"] });
    expect(cardRoom(own, "first", "bath")).toEqual({ name: true, values: ["humidity"] });
    expect(cardRoom(own, "ground", "kitchen")).toEqual({});
  });
});
