import { describe, expect, it } from "vitest";
import { addSectionStep, straightenSection } from "../editor/ops";
import { expandHouse } from "./expand";
import { columnAt, pieceInSection, roomsNoSectionShows, sectionColumns, sectionOpenings, sectionParts, sectionRooms, sectionShows, sectionStrips, stripFaces } from "./sections";
import { deriveWalls } from "./walls";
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
// what a section keeps on a floor without rooms: cut at its line (with a depth: only so far)
const keeps = (s: Section, p: [number, number]) => columnAt(sectionColumns(s, [], []), sectionStrips(s), s.depth, p);

describe("sections", () => {
  it("a stepped line is a strip per stretch, each keeping what lies beyond it", () => {
    const strips = sectionStrips(stepped);
    expect(strips).toHaveLength(2);
    expect([strips[0].from, strips[0].to, strips[1].from, strips[1].to]).toEqual([-Infinity, 3, 3, Infinity]);
    // the west strip cuts at 2 m, the east one at 5 m (looking north: smaller y stays)
    expect(keeps(stepped, [1, 1])).toBe(true);
    expect(keeps(stepped, [1, 3])).toBe(false);
    expect(keeps(stepped, [6, 3])).toBe(true);
    expect(keeps(stepped, [6, 5.5])).toBe(false);
    // drawn from east to west: the same strips
    expect(sectionStrips({ ...stepped, line: [...stepped.line].reverse() }).map((s) => [s.from, s.to])).toEqual(strips.map((s) => [s.from, s.to]));
  });

  it("with a depth, what lies further back is not kept (drawn faded)", () => {
    const deep: Section = { id: "d", name: "d", line: [[-1, 8], [9, 8]], look: "north", depth: 3 };
    expect(keeps(deep, [4, 7])).toBe(true);
    expect(keeps(deep, [4, 2])).toBe(false);
    expect(keeps(deep, [4, 9])).toBe(false);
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
    const faces = stripFaces(sectionStrips(s), {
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

  it("picks, per stretch across, the room the line passes through, shown whole from the front", () => {
    const rooms = expandHouse(model()).house!.levels[0].rooms;
    const walls = [{ a: [0, 4] as [number, number], b: [8, 4] as [number, number], thickness: 0.2 }];
    const cols = sectionColumns(stepped, rooms, walls);
    const at = (x: number) => cols.find((c) => x >= c.from && x <= c.to)!;
    // outside the house and through the stairwell: cut at the line
    expect(at(-0.5).room).toBeNull();
    expect(at(6).room).toBeNull();
    // the hall: from its front, just inside the wall to the living room (y 4, 20 cm thick)
    expect(at(1.5).room).toBe("hall");
    expect(-at(1.5).c * at(1.5).n[1]).toBeCloseTo(4 - 0.16, 6);
    // the living room, where the line steps through it: whole, from the garden side
    expect(at(4).room).toBe("living");
    expect(-at(4).c * at(4).n[1]).toBeCloseTo(10 - 0.06, 6);
    // the hall's furniture stays whole; the living room in front of it is gone
    const strips = sectionStrips(stepped);
    expect(columnAt(cols, strips, undefined, [1.5, 3.5])).toBe(true);
    expect(columnAt(cols, strips, undefined, [1.5, 5])).toBe(false);
    expect(columnAt(cols, strips, undefined, [4, 9.5])).toBe(true);
  });

  it("marks the doors and windows the drawing would not show: in the front wall an outline, in a side wall a sign", () => {
    const house = expandHouse({
      schema: 2,
      id: "w",
      outline: { rect: [0, 0, 6, 4] },
      levels: [
        {
          id: "g",
          rooms: [{ id: "r", rect: [0, 0, 6, 4] }],
          openings: [
            { room: "r", side: "south", at: 1, width: 1.2 },
            { room: "r", side: "west", at: 1, width: 1 },
            { room: "r", side: "north", at: 3, width: 1 },
          ],
        },
      ],
      sections: [{ id: "s", line: [[-1, 2], [7, 2]], look: "north" }],
    }).house!;
    const level = house.levels[0];
    const walls = deriveWalls(level, house.walls, []);
    const cols = sectionColumns(house.sections[0], level.rooms, walls);
    const marks = sectionOpenings("north", cols, level.rooms, walls);
    const side = (k: string) => level.openings.find((o) => o.side === k)!.id;
    // the south window (its wall removed): an outline; the west one: a sign; the north one shows itself
    expect(marks.map((m) => [m.opening, m.kind]).sort()).toEqual([[side("south"), "front"], [side("west"), "side"]].sort());
    const front = marks.find((m) => m.kind === "front")!;
    // where it is across, at its height, drawn at the cut (just inside the south wall)
    expect([Math.min(front.a[0], front.b[0]), Math.max(front.a[0], front.b[0])].map((x) => Math.round(x * 100) / 100)).toEqual([1, 2.2]);
    expect(front.a[1]).toBeLessThan(4);
    expect(front.a[1]).toBeGreaterThan(3.7);
  });

  it("furniture: against the removed front wall an outline, the rest as it is, none where another room shows", () => {
    const rooms = expandHouse(model()).house!.levels[0].rooms;
    const cols = sectionColumns(stepped, rooms, [{ a: [0, 4], b: [8, 4], thickness: 0.2 }]);
    // the hall (whole from the front, its front wall at y 4): a cabinet against that wall…
    expect(pieceInSection(cols, "hall", { min: [0.5, 3.4], max: [1.5, 3.8] })).toBe("outline");
    // …a chair in the middle, a coat rack at the back
    expect(pieceInSection(cols, "hall", { min: [1, 1.5], max: [1.6, 2.1] })).toBe("shown");
    expect(pieceInSection(cols, "hall", { min: [0.2, 0.1], max: [0.8, 0.5] })).toBe("shown");
    // the living room's sofa in front of the hall: not drawn; at the garden wall where the
    // living room shows: an outline
    expect(pieceInSection(cols, "living", { min: [0.5, 6], max: [2.5, 7] })).toBe("hidden");
    expect(pieceInSection(cols, "living", { min: [4.1, 9.0], max: [4.9, 9.8] })).toBe("outline");
  });

  it("lamps, people and notes: only those in the rooms it shows, not in rooms behind them", () => {
    const rooms = expandHouse(model()).house!.levels[0].rooms;
    const cols = sectionColumns(stepped, rooms, [{ a: [0, 4], b: [8, 4], thickness: 0.2 }]);
    const shows = (p: [number, number]) => sectionShows(cols, sectionStrips(stepped), undefined, rooms, p);
    // the living room, where the line steps through it: shown, its stairs corner too…
    expect(shows([4, 8])).toBe(true);
    expect(shows([4, 5])).toBe(true);
    // …but not the kitchen behind it, though the cut keeps it
    expect(columnAt(cols, sectionStrips(stepped), undefined, [4, 2])).toBe(true);
    expect(shows([4, 2])).toBe(false);
    // the hall as it is; in front of it nothing; outside the house by the line alone
    expect(shows([1.5, 2])).toBe(true);
    expect(shows([1.5, 6])).toBe(false);
    expect(shows([-0.5, 1])).toBe(true);
  });
});
