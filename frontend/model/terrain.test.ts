import { describe, expect, it } from "vitest";
import { contours, followsGround, groundWith, isFlat, levelsGround, terrain } from "./terrain";
import type { Ground, Vec2 } from "./types";

const square = (h: number[]): Ground => ({ corners: ([[0, 0], [10, 0], [10, 10], [0, 10]] as Vec2[]).map((at, i) => ({ at, height: h[i] })), points: [] });

describe("a garden's terrain", () => {
  it("is flat without one, and at its corners' heights when they are all alike", () => {
    expect(terrain(undefined)([3, 3])).toBe(0);
    expect(terrain(square([0.5, 0.5, 0.5, 0.5]))([3, 7])).toBe(0.5);
    expect(isFlat(square([0, 0, 0, 0]))).toBe(true);
    expect(isFlat(square([0, 0, -1, 0]))).toBe(false);
  });

  it("two corners lowered: an even slope, straight along the edges and the same inside", () => {
    const f = terrain(square([0, 0, -1.5, -1.5]));
    expect(f([0, 0])).toBeCloseTo(0, 9);
    expect(f([10, 10])).toBeCloseTo(-1.5, 9);
    // along the east edge, and across the middle: the same fall everywhere
    expect(f([10, 5])).toBeCloseTo(-0.75, 9);
    for (const p of [[5, 5], [2, 2.5], [8, 7.5], [3, 9]] as Vec2[]) expect(f(p)).toBeCloseTo(-0.15 * p[1], 6);
  });

  it("keeps an even slope even on an L-shaped garden, and blends smoothly where it isn't", () => {
    const L: Vec2[] = [[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]];
    const plane = (p: Vec2) => 0.1 * p[0] - 0.2 * p[1];
    const f = terrain({ corners: L.map((at) => ({ at, height: plane(at) })), points: [] });
    for (const p of [[1, 1], [5, 1], [1, 5], [1.5, 3]] as Vec2[]) expect(f(p)).toBeCloseTo(plane(p), 6);
    // one corner lifted: between its neighbours' heights inside, never past them
    const g = terrain(square([1, 0, 0, 0]));
    expect(g([2, 2])).toBeGreaterThan(0.4);
    expect(g([2, 2])).toBeLessThan(1);
    expect(g([8, 8])).toBeGreaterThanOrEqual(0);
    expect(g([8, 8])).toBeLessThan(0.15);
  });

  it("passes through each point, smooth between, the edges still the corners'", () => {
    const ground = square([0, 0, -1, -1]);
    ground.points = [{ at: [5, 5], height: 1 }, { at: [3, 7], height: -1.2 }];
    const f = terrain(ground);
    expect(f([5, 5])).toBeCloseTo(1, 6);
    expect(f([3, 7])).toBeCloseTo(-1.2, 6);
    // the edges barely move
    expect(f([10, 5])).toBeCloseTo(-0.5, 1);
    expect(f([5, 0])).toBeCloseTo(0, 1);
    // a hill: lower the further from its top
    expect(f([6, 4])).toBeLessThan(1);
    expect(f([6, 4])).toBeGreaterThan(f([8, 2]));
  });

  it("a point with a reach is a mound only that far round it", () => {
    const ground = square([0, 0, -1, -1]);
    ground.points = [{ at: [4, 4], height: 0.6, reach: 1.5 }];
    const f = terrain(ground);
    expect(f([4, 4])).toBeCloseTo(0.6, 9);
    // past its reach: the slope as it was
    expect(f([4, 6])).toBeCloseTo(-0.6, 6);
    expect(f([6, 4])).toBeCloseTo(-0.4, 6);
    // halfway: between the slope and the top
    expect(f([4.75, 4])).toBeGreaterThan(-0.4);
    expect(f([4.75, 4])).toBeLessThan(0.6);
  });

  it("draws contour lines across a slope, one every 25 cm, level with the slope's edge", () => {
    const f = terrain(square([0, 0, -1, -1]));
    const lines = contours(f, [[0, 0], [10, 0], [10, 10], [0, 10]]);
    const heights = [...new Set(lines.map((l) => l.height))].sort((a, b) => a - b);
    expect(heights).toEqual([-0.75, -0.5, -0.25]);
    // each runs east–west: both its ends at the same y
    for (const l of lines) expect(Math.abs(l.a[1] - l.b[1])).toBeLessThan(1e-6);
  });
});

describe("what lies on the slope and what is level", () => {
  const piece = (type: string, model?: string, extra = {}) => ({ type, model, at: [5, 5] as Vec2, size: [2, 2] as [number, number], rotation: 0, ...extra });

  it("ponds, pools, terraces and decks level the ground; paths, beds, gravel and streams follow it", () => {
    expect(levelsGround(piece("water"))).toBe(true);
    expect(levelsGround(piece("water", "modern:pool_frame"))).toBe(true);
    expect(levelsGround(piece("water", "modern:stream"))).toBe(false);
    expect(followsGround(piece("water", "modern:stream"))).toBe(true);
    // a terrace or a deck of its own shape is level; a paved path, gravel, crazy paving follow the slope
    const area = { area: [[4, 4], [6, 4], [6, 6], [4, 6]] as Vec2[] };
    expect(levelsGround(piece("garden_path", undefined, area))).toBe(true);
    expect(levelsGround(piece("garden_path", "modern:path_boardwalk", area))).toBe(true);
    expect(followsGround(piece("garden_path", "modern:path_gravel", area))).toBe(true);
    expect(levelsGround(piece("garden_path", "modern:path_paving", { ...area, options: { surface: "boardwalk" } }))).toBe(true);
    expect(followsGround(piece("garden_path", "modern:path_paving", { ...area, options: { surface: "stepping" } }))).toBe(true);
    expect(followsGround(piece("garden_path", "modern:path_paving"))).toBe(true);
    expect(followsGround(piece("flower_bed"))).toBe(true);
    // a raised bed, a bench, a tree stand upright where they are
    expect(followsGround(piece("flower_bed", "modern:raised_bed"))).toBe(false);
    expect(followsGround(piece("bench"))).toBe(false);
  });

  it("a level spot: flat under the piece at the ground's height at its middle, back to the slope beyond 1.5 m", () => {
    const slope = terrain(square([0, 0, -2, -2]));
    const f = groundWith(slope, [piece("water", "modern:pool_inground")]);
    // the pool from (4, 4) to (6, 6): level at the slope's height at (5, 5)
    for (const p of [[4.1, 4.1], [5.9, 5.9], [5, 5]] as Vec2[]) expect(f(p)).toBeCloseTo(-1, 6);
    expect(f([5, 8])).toBeCloseTo(slope([5, 8]), 9);
    // in between, between the two
    const h = f([5, 6.7]);
    expect(h).toBeLessThan(-1);
    expect(h).toBeGreaterThan(slope([5, 6.7]));
  });
});
