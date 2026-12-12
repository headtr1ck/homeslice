import { describe, expect, it } from "vitest";
import type { Vec2 } from "./types";
import { hingeAtStart, leftIsStart } from "./walls";

// a wall along x from (0,0) to (4,0); plan y points south
const wall = { a: [0, 0] as Vec2, b: [4, 0] as Vec2 };
const door = { start: 1, end: 2 };
const south: Vec2[] = [[0, 0], [4, 0], [4, 3], [0, 3]];
const north: Vec2[] = [[0, -3], [4, -3], [4, 0], [0, 0]];

describe("which end is left, seen from the room (#81)", () => {
  it("from the room south of the wall, facing north: the west end (the wall's start)", () => {
    expect(leftIsStart(wall, door, south)).toBe(true);
    expect(hingeAtStart(wall, { ...door, hinge: "left" }, south)).toBe(true);
    expect(hingeAtStart(wall, { ...door, hinge: "right" }, south)).toBe(false);
  });

  it("from the room north of it, facing south: the east end", () => {
    expect(leftIsStart(wall, door, north)).toBe(false);
    expect(hingeAtStart(wall, { ...door, hinge: "left" }, north)).toBe(false);
  });

  it("the same door whichever way the wall runs", () => {
    const back = { a: wall.b, b: wall.a };
    // the west end is now the wall's end: 4 - 2 … 4 - 1
    expect(leftIsStart(back, { start: 2, end: 3 }, south)).toBe(false);
    expect(hingeAtStart(back, { start: 2, end: 3, hinge: "left" }, south)).toBe(false);
  });
});
