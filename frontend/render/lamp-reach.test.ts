import { describe, expect, it } from "vitest";
import { type Blocker, reachMap } from "./lamp-reach";

// a lamp 2 m up, a wall 2 m to its east running north to south; the map's side is 14 m
const wall = (gaps: Blocker["gaps"]): Blocker[] => [{ a: [2, -5], b: [2, 5], gaps }];
/** Whether light arrives at a spot (metres from the lamp) at a height over the floor. */
const lit = (gaps: Blocker["gaps"], x: number, y: number, height = 0) => {
  const size = 140;
  const map = reachMap([0, 0], 2, wall(gaps), 0, 2.6, size);
  const k = (Math.floor((y + 7) * 10) * size + Math.floor((x + 7) * 10)) * 4;
  return map[k + 2] === 1 && height - 2 >= map[k] && height - 2 <= map[k + 1];
};

describe("where a lamp's light gets to", () => {
  it("stops at a wall", () => {
    expect(lit([], 1.5, 0)).toBe(true);
    expect(lit([], 2.5, 0)).toBe(false);
  });
  it("falls through a door as a wedge, under its top", () => {
    const door = [{ start: 4.5, end: 5.5, from: 0, to: 2 }];
    expect(lit(door, 2.5, 0)).toBe(true);
    // twice as far as the wall: twice as wide as the door
    expect(lit(door, 4, 0.8)).toBe(true);
    expect(lit(door, 4, 1.2)).toBe(false);
    expect(lit(door, 4, 0, 2.3)).toBe(false);
  });
  it("behind a window reaches the floor only further out", () => {
    const window = [{ start: 4.4, end: 5.6, from: 0.9, to: 2.1 }];
    // 2 m / (1.1 / 2) = 3.6 m from the lamp
    expect(lit(window, 3.3, 0)).toBe(false);
    expect(lit(window, 4, 0)).toBe(true);
    expect(lit(window, 3.3, 0, 1)).toBe(true);
  });
});
