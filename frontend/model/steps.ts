// Steps within one floor: a short flight between rooms on different floor heights, or from a
// terrace door down to the garden. Where they stand and what adjoins their upper end says how
// high they climb, so they follow when a floor's height changes.

import { innermost, pointInPolygon } from "./geometry";
import { flightLayout, stairFrame, stepCount } from "./stairs";
import { gardenGround } from "./terrain";
import type { Level, Room, Side, Vec2, Vertical } from "./types";

type Floor = Pick<Level, "rooms" | "outline" | "annexes" | "slab">;

/** The floor at a plan point of a level, in metres from the level's: a room may have its own height, a garden lies on the ground, a slab lower. */
export function floorHeight(level: Floor, p: Vec2): number {
  if (pointInPolygon(p, level.outline) || level.annexes.some((a) => pointInPolygon(p, a))) return innermost(level.rooms, p)?.floorLevel ?? 0;
  const garden = level.rooms.find((r) => r.kind === "outdoor" && pointInPolygon(p, r.polygon));
  return garden ? -level.slab + gardenGround(garden.ground, garden.furniture)(p) : 0;
}

/** Whether a stair joins two floor heights of one level (it leads to no other floor). */
export const isWithin = (v: Pick<Vertical, "from" | "to">) => v.from === v.to;

/** Whether a stair has a flight on this level. */
export const flightOn = (v: Vertical, index: number) => v.kind === "stairs" && v.part !== "hole" && index >= v.from && (index < v.to || (isWithin(v) && index === v.to));

/** Less than this between two floors is no step. */
const FLAT = 0.05;

/** What steps climb: from which floor, how high (0: it is no higher beyond their upper end), and the rooms at both ends. */
export function climbOf(level: Floor, v: Vertical): { base: number; rise: number; foot?: Room; top?: Room } {
  const { L, W, plan } = stairFrame(v);
  const last = flightLayout(v, L, W).flights[v.turns];
  const foot = plan([v.entry + 0.05, v.turns ? flightLayout(v, L, W).fw / 2 : W / 2]);
  // beyond the upper end, through a wall with a door too
  const beyond = (d: number) => plan(v.turns ? [(last.band[0] + last.band[1]) / 2, W + d] : [L + d, W / 2]);
  const base = floorHeight(level, foot);
  const at = [0.1, 0.2, 0.3, 0.4, 0.5].map(beyond).find((p) => floorHeight(level, p) - base > FLAT);
  return { base, rise: at ? floorHeight(level, at) - base : 0, foot: innermost(level.rooms, foot), top: at && innermost(level.rooms, at) };
}

/** The way steps drawn here climb: towards the highest floor beside them, the shorter way when two are as high; null: none is higher. */
export function climbsTowards(level: Floor, v: Omit<Vertical, "up" | "start">): { up: Side; start: Side } | null {
  const ways = (["north", "east", "south", "west"] as Side[]).map((up) => {
    const start: Side = up === "east" || up === "west" ? "south" : "west";
    const way = { ...v, up, start };
    return { up, start, rise: climbOf(level, way).rise, run: stairFrame(way).L };
  });
  const [best] = ways.filter((w) => w.rise > 0).sort((a, b) => b.rise - a.rise || a.run - b.run);
  return best ? { up: best.up, start: best.start } : null;
}

/** Whether a rectangle drawn on a level is meant for steps to a higher floor beside it, not for stairs a storey up: too short for those. */
export function fitsSteps(level: Floor, polygon: Vec2[]): boolean {
  const v = { id: "", kind: "stairs" as const, polygon, from: 0, to: 0, shape: "straight" as const, turns: 0, entry: 0 };
  const way = climbsTowards(level, v);
  if (!way) return false;
  const stair: Vertical = { ...v, ...way };
  const { rise } = climbOf(level, stair);
  return stairFrame(stair).L / Math.max(1, stepCount({ ...stair, within: { base: 0, rise } }, rise) - 1) <= 0.6;
}
