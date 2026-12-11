import { describe, expect, it } from "vitest";
import { alongLine, insideRing, lineMiddle, lineStretches, offsetLine, pieceShape, ringArea, smoothLine, smoothRing } from "./lines";
import type { Vec2 } from "./types";

const L: Vec2[] = [[0, 0], [4, 0], [4, 3]];

describe("pieces along a line", () => {
  it("a straight line is a stretch per stretch, turned along it", () => {
    const s = lineStretches(L);
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ at: [2, 0], length: 4, rotation: 0 });
    // south is clockwise from east: 90°
    expect(s[1].at).toEqual([4, 1.5]);
    expect(s[1].length).toBe(3);
    expect(s[1].rotation).toBeCloseTo(90, 6);
  });

  it("overlaps where stretches meet (a closed corner), not at the line's ends", () => {
    const s = lineStretches(L, false, 0.3);
    expect(s[0].length).toBeCloseTo(4.3, 6);
    expect(s[0].at[0]).toBeCloseTo(2.15, 6);
    expect(s[1].length).toBeCloseTo(3.3, 6);
    expect(s[1].at[1]).toBeCloseTo(1.35, 6);
  });

  it("a smooth line rounds its corners and keeps its ends; round them it is drawn in short chords", () => {
    const curve = smoothLine(L);
    expect(curve[0]).toEqual([0, 0]);
    expect(curve.at(-1)).toEqual([4, 3]);
    // the corner is cut: no point on it any more
    expect(curve.some(([x, y]) => x === 4 && y === 0)).toBe(false);
    const s = lineStretches(L, true);
    expect(s.length).toBeGreaterThan(6);
    // (the straight parts stay long; the curve is short chords)
    expect(s.filter((x) => x.length < 0.9).length).toBeGreaterThan(4);
    expect(s.reduce((t, x) => t + x.length, 0)).toBeGreaterThan(6);
  });

  it("offsets a line to one side, its corner kept the same distance from both stretches", () => {
    // to the left of east is north (−y)
    const o = offsetLine(L, 1);
    expect(o[0]).toEqual([0, -1]);
    expect(o[1][0]).toBeCloseTo(5, 6);
    expect(o[1][1]).toBeCloseTo(-1, 6);
    expect(o[2]).toEqual([5, 3]);
    expect(lineMiddle(L)).toEqual([2, 1.5]);
  });

  it("a hedge along a line is a hedge per stretch, overlapping at its corners, each its own variant", () => {
    const hedge: { type: string; at: Vec2; line?: Vec2[]; rotation: number; size: [number, number]; options?: Record<string, string> } = { type: "hedge", at: [2, 1.5], line: L, rotation: 0, size: [3, 0.6] };
    const parts = alongLine(hedge);
    expect(parts).toHaveLength(2);
    expect(parts[0].size).toEqual([4.3, 0.6]);
    expect(parts[1].rotation).toBeCloseTo(90, 6);
    expect(parts.map((p) => p.options?.variant)).toEqual(["1", "2"]);
    expect(parts[0].line).toBeUndefined();
    // a fence's stretches meet without overlapping; a piece without a line is itself
    expect(alongLine({ ...hedge, type: "fence" })[0].size).toEqual([4, 0.6]);
    const lone = { ...hedge, line: undefined };
    expect(alongLine(lone)).toEqual([lone]);
  });
});

describe("pieces filling an area of their own shape", () => {
  const square: Vec2[] = [[0, 0], [2, 0], [2, 2], [0, 2]];

  it("rounds an area's corners all the way round, measures it and tells what lies inside", () => {
    const round = smoothRing(square);
    expect(round.length).toBe(4 * 2 ** 4);
    // (each round cuts every corner, the closing one too: no corner point is left)
    expect(round.some(([x, y]) => (x === 0 || x === 2) && (y === 0 || y === 2))).toBe(false);
    expect(ringArea(square)).toBe(4);
    expect(ringArea([...square].reverse())).toBe(4);
    expect(ringArea(round)).toBeLessThan(4);
    expect(ringArea(round)).toBeGreaterThan(3);
    // an L: inside its arms, not in the corner it leaves out
    const L: Vec2[] = [[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]];
    expect(insideRing(L, [0.5, 2.5])).toBe(true);
    expect(insideRing(L, [2.5, 0.5])).toBe(true);
    expect(insideRing(L, [2, 2])).toBe(false);
  });

  it("gives a pond its area and a stream its line in its own frame: turned back, rounded if smooth", () => {
    const pond = pieceShape({ type: "water", at: [1, 1], area: square, rotation: 0 });
    expect(pond?.area).toEqual([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
    // a piece turned a quarter: its shape turned back, so it lands where it was drawn
    const turned = pieceShape({ type: "water", at: [1, 1], area: [[1, 1], [3, 1], [1, 2]], rotation: 90 });
    expect(turned?.area?.[1][0]).toBeCloseTo(0, 6);
    expect(turned?.area?.[1][1]).toBeCloseTo(-2, 6);
    expect(pieceShape({ type: "water", at: [1, 1], area: square, smooth: true, rotation: 0 })?.area?.length).toBe(64);
    expect(pieceShape({ type: "water", at: [2, 0], line: [[0, 0], [4, 0]], rotation: 0 })?.line).toEqual([[-2, 0], [2, 0]]);
    // a hedge along a line is drawn stretch by stretch; a plain piece is its rectangle
    expect(pieceShape({ type: "hedge", at: [2, 0], line: [[0, 0], [4, 0]], rotation: 0 })).toBeUndefined();
    expect(pieceShape({ type: "water", at: [2, 0], rotation: 0 })).toBeUndefined();
    // and a stream is one piece, its water running on
    expect(alongLine({ type: "water", at: [2, 0], line: [[0, 0], [4, 0]], rotation: 0, size: [1, 0.8] })).toHaveLength(1);
  });
});
