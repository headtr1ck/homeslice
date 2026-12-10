import { describe, expect, it } from "vitest";
import { addSectionStep, straightenSection } from "../editor/ops";
import { expandHouse } from "./expand";
import { roomsNoSectionShows, sectionAt, sectionFaces, sectionLabelled, sectionParts, sectionRooms, sectionStrips } from "./sections";
import type { HouseInput, Section } from "./types";

// the demo house's ground floor: hall and kitchen in the north (y 0–4), the stairs' corner
// of the living room at y 4–6 in the east, the living room in the south
const model = (): HouseInput => ({
  schema: 2,
  id: "t",
  outline: { rect: [0, 0, 8, 10] },
  levels: [
    {
      id: "ground",
      rooms: [
        { id: "hall", rect: [0, 0, 3, 4] },
        { id: "kitchen", rect: [3, 0, 5, 4] },
        { id: "living", polygon: [[0, 4], [5, 4], [5, 6], [8, 6], [8, 10], [0, 10]] },
      ],
    },
  ],
});
const stepped: Section = { id: "s", name: "s", line: [[-1, 2], [3, 2], [3, 5], [9, 5]], look: "north" };

describe("sections", () => {
  it("a stepped line is a strip per stretch, each keeping what lies beyond it", () => {
    const strips = sectionStrips(stepped);
    expect(strips).toHaveLength(2);
    expect([strips[0].from, strips[0].to, strips[1].from, strips[1].to]).toEqual([-Infinity, 3, 3, Infinity]);
    // the west strip cuts at 2 m, the east one at 5 m (looking north: smaller y stays)
    expect(sectionAt(stepped, [1, 1])).toBe("near");
    expect(sectionAt(stepped, [1, 3])).toBeNull();
    expect(sectionAt(stepped, [6, 3])).toBe("near");
    expect(sectionAt(stepped, [6, 5.5])).toBeNull();
    // drawn from east to west: the same strips
    expect(sectionStrips({ ...stepped, line: [...stepped.line].reverse() }).map((s) => [s.from, s.to])).toEqual(strips.map((s) => [s.from, s.to]));
  });

  it("with a depth, what lies further back is far", () => {
    const deep: Section = { id: "d", name: "d", line: [[-1, 8], [9, 8]], look: "north", depth: 3 };
    expect(sectionAt(deep, [4, 7])).toBe("near");
    expect(sectionAt(deep, [4, 2])).toBe("far");
    expect(sectionAt(deep, [4, 9])).toBeNull();
    // the pieces of a room before the depth: the living room's part between y 5 and 8
    const parts = sectionParts(deep, [[0, 0], [8, 0], [8, 10], [0, 10]]);
    expect(parts).toHaveLength(1);
    const ys = parts[0].map((p) => p[1]);
    // (the cut a little before the line: walls on it stay whole)
    expect(Math.min(...ys)).toBeCloseTo(5.02, 6);
    expect(Math.max(...ys)).toBeCloseTo(8.02, 6);
  });

  it("shows the rooms it cuts through, and those within its depth; the checklist names the rest", () => {
    const house = expandHouse({ ...model(), sections: [{ id: "s", line: stepped.line as [number, number][], look: "north" }] }).house!;
    expect([...sectionRooms(house, house.sections[0])].sort()).toEqual(["ground/hall", "ground/living"]);
    expect(roomsNoSectionShows(house).get("ground")).toEqual(["kitchen"]);
    // a depth reaching back into the kitchen
    const deep = expandHouse({ ...model(), sections: [{ id: "s", line: stepped.line as [number, number][], look: "north", depth: 2 }] }).house!;
    expect(roomsNoSectionShows(deep).size).toBe(0);
    // labels: the rooms it shows (the kitchen stands behind the living room's corner)…
    expect([...sectionLabelled(house, house.sections[0])].sort()).toEqual(["ground/hall", "ground/living"]);
    // …and a room in plain view, nothing in front of it
    const plain = expandHouse({ schema: 2, id: "p", outline: { rect: [0, 0, 8, 4] }, levels: [{ id: "g", rooms: [{ id: "a", rect: [0, 0, 4, 4] }, { id: "b", rect: [4, 0, 4, 4] }] }], sections: [{ id: "s", line: [[-1, 2], [4, 2], [4, 5], [9, 5]], look: "north" }] }).house!;
    expect([...sectionLabelled(plain, plain.sections[0])].sort()).toEqual(["g/a", "g/b"]);
    // …but not the hall and kitchen behind the living room
    const front = expandHouse({ ...model(), sections: [{ id: "f", line: [[-1, 8], [9, 8]], look: "north" }] }).house!;
    expect([...sectionLabelled(front, front.sections[0])]).toEqual(["ground/living"]);
    // no sections: nothing to say
    expect(roomsNoSectionShows(expandHouse(model()).house!).size).toBe(0);
  });

  it("a step added in the editor splits the longest stretch; straight again goes back to one", () => {
    const m: HouseInput = { ...model(), sections: [{ id: "s", line: [[-1, 2], [9, 2]], look: "north" }] };
    const step = addSectionStep(m, 0).sections![0].line;
    // looking north, a metre further back is a metre further north
    expect(step).toEqual([[-1, 2], [4, 2], [4, 1], [9, 1]]);
    expect(expandHouse(addSectionStep(m, 0)).issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(addSectionStep(addSectionStep(m, 0), 0).sections![0].line).toHaveLength(6);
    expect(straightenSection(addSectionStep(m, 0), 0).sections![0].line).toEqual([[-1, 2], [9, 2]]);
  });

  it("cuts walls and slabs as solid faces, with a gap where a window is", () => {
    const s: Section = { id: "s", name: "s", line: [[-1, 5], [9, 5]], look: "north" };
    const faces = sectionFaces(s, {
      walls: [{ a: [0, 0], b: [0, 10], normal: [-1, 0], thickness: 0.2, height: 2.5, extendStart: 0, extendEnd: 0, openings: [{ start: 4, end: 6, sill: 1, height: 1 }] }],
      slabs: [{ outer: [[0, 0], [8, 0], [8, 10], [0, 10]], holes: [[[5, 4], [7, 4], [7, 6], [5, 6]]] }],
      slab: 0.25,
    });
    const round = (v: number) => Math.round(v * 1000) / 1000;
    const walls = faces.filter((f) => f.y1 > 0).map((f) => [round(f.a[0]), round(f.b[0]), f.y0, f.y1]);
    // the wall, 20 cm thick, below and above the window
    expect(walls.sort()).toEqual([[-0.1, 0.1, 0, 1], [-0.1, 0.1, 2, 2.5]].sort());
    // the slab, with the stairwell's hole in it, a hair beyond the line
    const slabs = faces.filter((f) => f.y1 === 0);
    expect(slabs.map((f) => [round(Math.min(f.a[0], f.b[0])), round(Math.max(f.a[0], f.b[0]))]).sort((x, y) => x[0] - y[0])).toEqual([[0, 5], [7, 8]]);
    expect(round(slabs[0].a[1])).toBe(5.018);
  });
});
