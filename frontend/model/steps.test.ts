import { describe, expect, it } from "vitest";
import { expandHouse } from "./expand";
import { deriveWalls } from "./walls";
import { onlyRooms } from "./rooms";
import { fitsSteps } from "./steps";
import { stairTreads, stepCount } from "./stairs";
import type { HouseInput, Vec2, VerticalInput } from "./types";

/** A kitchen at 0, a living room 0.45 m down east of it, a garden north of both. */
const house = (steps: Partial<VerticalInput>, living = -0.45) => {
  const input: HouseInput = {
    schema: 2,
    id: "t",
    outline: { rect: [0, 0, 10, 4] },
    levels: [{ id: "g", rooms: [{ id: "kitchen", rect: [0, 0, 5, 4], floor: "tile_white" }, { id: "living", rect: [5, 0, 5, 4], floor_level: living }, { id: "garden", kind: "outdoor", rect: [0, -4, 10, 4] }], walls: [{ between: ["kitchen", "living"], type: "open" }] }],
    vertical: [{ id: "steps", rect: [5, 1, 0.6, 2], from: "g", to: "g", ...steps }],
  };
  const { house, issues } = expandHouse(input);
  return { house: house!, issues, v: house!.vertical[0] };
};
const box = ([x, y, w, d]: number[]): Vec2[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

describe("steps within a level", () => {
  it("climb from the lower room to the higher one, in its floor, the last step being that floor", () => {
    const { v, issues } = house({});
    expect(issues).toEqual([]);
    expect(v).toMatchObject({ up: "west", within: { base: -0.45, rise: 0.45 }, treads: "solid", finish: "tile_white" });
    expect(stepCount(v, 0.45)).toBe(3);
    const treads = stairTreads(v, 0.45);
    expect(treads.map((t) => Math.round(t.top * 100) / 100)).toEqual([0.15, 0.3]);
    // the highest one stands against the kitchen's edge
    expect(Math.min(...treads[1].poly.map((p) => p[0]))).toBeCloseTo(5);
    // and they are as wide as drawn
    const along = treads[0].poly.map((p) => p[1]);
    expect([Math.min(...along), Math.max(...along)]).toEqual([1, 3]);
  });

  it("follow the floor's height, as many as set", () => {
    expect(stepCount(house({}, -0.9).v, 0.9)).toBe(5);
    expect(stepCount(house({ steps: 4 }).v, 0.45)).toBe(4);
    // now the living room is the higher one: the same place leads nowhere
    const up = house({}, 0.45);
    expect(up.v.within!.rise).toBe(0);
    expect(up.issues[0]).toMatchObject({ severity: "warning", path: "vertical.steps" });
    expect(stairTreads(up.v, 0)).toEqual([]);
  });

  it("no more than one step up: nothing to draw, the floor's edge is the step (unless a number is set)", () => {
    const { v, issues } = house({}, -0.15);
    expect(issues).toEqual([]);
    expect(stairTreads(v, v.within!.rise)).toEqual([]);
    expect(stepCount(v, v.within!.rise)).toBe(1);
    expect(stairTreads(house({ steps: 2 }, -0.15).v, 0.15)).toHaveLength(1);
    expect(stepCount(house({}, -0.25).v, 0.25)).toBe(2);
  });

  it("reach through a wall to a door, and up from the garden to the house", () => {
    const { v } = house({ rect: [1, -0.6, 1.5, 0.42] });
    expect(v).toMatchObject({ up: "south", within: { base: -0.25, rise: 0.25 }, finish: "concrete" });
  });

  it("turn once: an L along the edge", () => {
    const { v } = house({ rect: [5, 1, 1.2, 1.2], turns: 1, up: "north", start: "east" });
    expect(v.within!.rise).toBeCloseTo(0.45);
    expect(stairTreads(v, 0.45)).toHaveLength(3);
  });

  it("a short rectangle by a higher floor is meant for steps, a long one for stairs", () => {
    const level = house({}).house.levels[0];
    expect(fitsSteps(level, box([5, 1, 0.6, 2]))).toBe(true);
    expect(fitsSteps(level, box([5, 1, 3.5, 1]))).toBe(false);
    expect(fitsSteps(level, box([1, 1, 0.6, 2]))).toBe(false);
  });

  it("show on a card of the room they stand in", () => {
    const { house: h } = house({});
    const walls = new Map(h.levels.map((l) => [l.id, deriveWalls(l, h.walls)]));
    expect(onlyRooms(h, walls, ["living"]).house.vertical).toHaveLength(1);
    expect(onlyRooms(h, walls, ["kitchen"]).house.vertical).toHaveLength(0);
  });
});
