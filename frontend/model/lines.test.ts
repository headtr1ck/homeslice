import { describe, expect, it } from "vitest";
import { alongLine, lineMiddle, lineStretches, offsetLine, smoothLine } from "./lines";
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
