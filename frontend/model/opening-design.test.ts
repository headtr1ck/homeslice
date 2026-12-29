import { describe, expect, it } from "vitest";
import { OPENING_COLORS, OPENING_STYLES, designsFor, headsFor, isDesigned, openingFront, openingOutline, sidedness, type Look } from "./opening-design";
import { FINISHES } from "./modern";
import type { OpeningType } from "./types";

const area = (pts: [number, number][]) => pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0) / 2;
/** Every kind with every design and head it can have. */
const all: Look[] = (Object.keys(OPENING_STYLES) as OpeningType[]).flatMap((type) =>
  OPENING_STYLES[type].flatMap((style) => [undefined, ...designsFor(type, style)].flatMap((design) => [undefined, ...headsFor(type, style)].map((head) => ({ type, style, design, head })))),
);

describe("how doors and windows look from the front", () => {
  it("every kind, design and top builds at several sizes and stays in its opening", () => {
    for (const look of all)
      for (const [w, h] of [[0.6, look.type === "window" ? 0.6 : 1.6], [1, 2.1], [2.6, 2.4]])
        for (const hinge of ["left", "right"] as const) {
          const front = openingFront({ ...look, hinge }, w, h);
          const name = JSON.stringify([look, w, h, hinge]);
          // (a barn door hangs before the wall, larger than its hole, its rollers above it)
          const [side, over] = look.style === "barn" ? [0.06, 0.3] : [0.001, 0.001];
          for (const p of [...front.fixed, ...front.sashes.flatMap((s) => s.parts)]) {
            if (p.pts.length < 3) expect.fail(`${name}: ${p.role} with ${p.pts.length} corners`);
            // (one check a part: there are many)
            if (!p.pts.every(([x, y]) => x > -side && x < w + side && y > -0.001 && y < h + over)) expect.fail(`${name}: ${p.role} at ${p.pts}`);
          }
        }
  });
  it("turned round for the right: the leaf that slides, the folded stack and the side panel are on the other side", () => {
    for (const style of ["sliding_glass", "lift_slide", "slider", "sliding_triple", "folding", "entrance_sidelight"] as const) {
      const type = style === "slider" ? "window" : "door";
      const [left, right] = (["left", "right"] as const).map((hinge) => openingFront({ type, style, design: "slim", hinge }, 2.4, 2.1).sashes[0]);
      expect(left.x[0], style).toBeLessThan(0.1);
      expect(right.x[1], style).toBeCloseTo(2.4 - left.x[0]);
      expect(right.how).toBe(left.how);
    }
  });
  it("whatever opens has a moving part, and says what left and right mean for it", () => {
    for (const look of all.filter((l) => l.type === "door")) expect(openingFront(look, 1.6, 2.1).sashes.some((s) => s.how !== "fixed"), JSON.stringify(look)).toBe(true);
    expect([sidedness("door", "single"), sidedness("door", "barn"), sidedness("window", "slider"), sidedness("door", "double"), sidedness("garage_door", "single"), sidedness("opening", "round")]).toEqual(["hinge", "slide", "slide", undefined, undefined, undefined]);
  });
  it("three panels slide before the last one; folding leaves count from the hinges", () => {
    const triple = openingFront({ type: "door", style: "sliding_triple" }, 1.8, 2.1).sashes;
    for (const s of triple.slice(0, 2)) expect(s.x[0] + s.reach! * (s.x[1] - s.x[0])).toBeGreaterThan(triple[2].x[0] - 0.1);
    expect(openingFront({ type: "door", style: "folding" }, 3, 2.1).sashes.map((s) => s.reach)).toEqual([0, 1, 2, 3]);
  });
  it("the wall fills what an arch or a circle leaves of its opening", () => {
    const rest = (o: Look, w: number, h: number) => openingFront(o, w, h).around!.reduce((s, p) => s + Math.abs(area(p)), 0);
    expect(rest({ type: "opening", style: "arch" }, 2, 2.4)).toBeCloseTo(2 - Math.PI / 2, 1);
    expect(rest({ type: "opening", style: "round" }, 2, 2)).toBeCloseTo(4 - Math.PI, 1);
    expect(Math.abs(area(openingOutline({ type: "window", style: "round" }, 2, 2)))).toBeCloseTo(Math.PI, 1);
    expect(openingOutline({ type: "window", style: "single" }, 1, 2)).toHaveLength(4);
  });
  it("plain kinds are drawn as they always were; colours are finishes with a name", () => {
    for (const style of ["single", "double", "triple", "fixed", "split", "triangle"] as const) expect(isDesigned({ type: "window", style })).toBe(false);
    for (const style of ["dutch", "barn", "folding", "sidelights", "sliding_triple", "pivot"] as const) expect(isDesigned({ type: "door", style })).toBe(true);
    expect(OPENING_COLORS.filter((c) => !FINISHES[c])).toEqual([]);
  });
});
