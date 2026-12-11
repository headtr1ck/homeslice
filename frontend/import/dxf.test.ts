import { describe, expect, it } from "vitest";
import { dxfToHouse, readDxf } from "./dxf";
import { expandHouse } from "../model/expand";
import type { Vec2 } from "../model/types";

// a DXF as CAD programs write it: pairs of lines, a group code and a value
const dxf = (entities: string[], units?: number) =>
  [
    ...(units === undefined ? [] : ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC"]),
    "0", "SECTION", "2", "ENTITIES",
    ...entities,
    "0", "ENDSEC", "0", "EOF",
  ].join("\n");
const line = ([x1, y1]: Vec2, [x2, y2]: Vec2) => ["0", "LINE", "8", "WALLS", "10", String(x1), "20", String(y1), "11", String(x2), "21", String(y2)].join("\n");
const poly = (points: Vec2[], closed = true) => ["0", "LWPOLYLINE", "8", "ROOMS", "90", String(points.length), "70", closed ? "1" : "0", ...points.flatMap(([x, y]) => ["10", String(x), "20", String(y)])].join("\n");
const text = ([x, y]: Vec2, t: string) => ["0", "TEXT", "8", "LABELS", "10", String(x), "20", String(y), "40", "250", "1", t].join("\n");
const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const edges = (p: Vec2[]) => p.map((a, i) => line(a, p[(i + 1) % p.length]));

// a 10 × 8 m flat in millimetres: 360 mm outside walls, a 120 mm wall between living room (west) and bedroom
const walls = [...edges(rect(0, 0, 10000, 8000)), ...edges(rect(360, 360, 9640, 7640)), line([4940, 360], [4940, 7640]), line([5060, 360], [5060, 7640])];
const rooms = [poly(rect(360, 360, 4940, 7640)), poly(rect(5060, 360, 9640, 7640)), text([2000, 4000], "Living room"), text([2000, 3000], "28.5 m²"), text([7000, 4000], "Bedroom")];

describe("DXF drawings", () => {
  it("reads lines, polylines, arcs and texts, and the units", () => {
    const d = readDxf(dxf([...walls, ...rooms, ["0", "ARC", "10", "0", "20", "0", "40", "900", "50", "0", "51", "90"].join("\n")], 4));
    expect(d.scale).toBe(0.001);
    expect(d.unitsGiven).toBe(true);
    expect(d.closed).toHaveLength(2);
    expect(d.texts.map((t) => t.text)).toEqual(["Living room", "28.5 m²", "Bedroom"]);
    expect(d.segments.length).toBeGreaterThan(walls.length + 8);
    expect(() => readDxf("hello")).toThrow(/DXF/);
  });

  it("room shapes become rooms, named by their labels, meeting on the wall between them", () => {
    const found = dxfToHouse(dxf([...walls, ...rooms], 4));
    expect(found.rooms).toBe(2);
    expect(found.guessed).toBe(false);
    const level = found.house.levels[0];
    expect(level.rooms.map((r) => [r.id, r.name])).toEqual([["living_room", "Living room"], ["bedroom", "Bedroom"]]);
    const { house, issues } = expandHouse(found.house);
    expect(issues.filter((i) => i.severity === "error")).toEqual([]);
    const [living, bedroom] = house!.levels[0].rooms.map((r) => r.polygon);
    const xs = (p: Vec2[]) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))];
    // they share the wall's centre line; the outside walls' centres are 18 cm in from the outer face
    expect(xs(living)[1]).toBeCloseTo(5, 2);
    expect(xs(bedroom)[0]).toBeCloseTo(5, 2);
    expect(xs(living)[0]).toBeCloseTo(0.18, 2);
    expect(xs(bedroom)[1]).toBeCloseTo(9.82, 2);
    // north up: the drawing's top (y 8000) is the plan's top
    expect(Math.min(...living.map((q) => q[1]))).toBeCloseTo(0.18, 2);
  });

  it("walls drawn as loose lines: the rooms are the areas they close off (no strips of wall)", () => {
    const found = dxfToHouse(dxf([...walls, rooms[2], rooms[4]]));
    expect(found.rooms).toBe(2);
    // no units named: 10 000 across is millimetres
    expect(found.guessed).toBe(true);
    expect(found.house.levels[0].rooms.map((r) => r.name).sort()).toEqual(["Bedroom", "Living room"]);
  });

  it("no closed shapes at all: says so", () => {
    expect(() => dxfToHouse(dxf([line([0, 0], [5000, 0])], 4))).toThrow(/No rooms/);
  });
});
