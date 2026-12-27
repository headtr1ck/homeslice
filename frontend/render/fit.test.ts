import { describe, expect, it } from "vitest";
import type { Vec2 } from "../model/types";
import { fitAround, hull, UNMOVED, type Rect } from "./fit";

const rect = (left: number, top: number, right: number, bottom: number): Rect => ({ left, top, right, bottom });
const box = (l: number, t: number, r: number, b: number): Vec2[] => hull([[l, t], [r, t], [r, b], [l, b], [(l + r) / 2, (t + b) / 2]]);

describe("the house between the buttons", () => {
  it("draws the points around a shape", () => {
    expect(box(0, 0, 4, 2)).toHaveLength(4);
    expect(hull([[0, 0], [2, 0], [1, 1], [1, 3], [0, 0]])).toEqual([[0, 0], [2, 0], [1, 3]]);
  });

  it("stays where nothing covers it, also beside a slanted side", () => {
    expect(fitAround([box(200, 20, 780, 580)], [rect(8, 8, 120, 140)], 800, 600)).toBe(UNMOVED);
    // the corner is over the shape's box, not over the shape
    expect(fitAround([hull([[0, 300], [400, 0], [800, 300], [400, 600]])], [rect(8, 8, 120, 100)], 800, 600)).toBe(UNMOVED);
    expect(fitAround([], [rect(0, 0, 9, 9)], 800, 600)).toBe(UNMOVED);
    // buttons beside the card (above it on a phone)
    expect(fitAround([box(0, 0, 800, 600)], [rect(0, -60, 800, -10)], 800, 600)).toBe(UNMOVED);
  });

  it("moves aside where there is room, as little as it takes", () => {
    const fit = fitAround([box(100, 20, 500, 580)], [rect(8, 8, 120, 140)], 800, 600);
    expect(fit).toEqual({ s: 1, x: 28, y: 0 });
  });

  it("gets a little smaller where there is none; not too small", () => {
    const fit = fitAround([box(20, 20, 780, 400)], [rect(8, 8, 120, 140)], 800, 600);
    expect(fit.s).toBe(1);
    expect(fit.y).toBeGreaterThan(120);
    const wide = fitAround([box(20, 20, 780, 580)], [rect(8, 8, 120, 140)], 800, 600);
    expect(wide.s).toBeLessThan(1);
    expect(wide.s).toBeGreaterThanOrEqual(0.75);
    // the shape moved: clear of the buttons and on the card
    const left = (20 - 400) * wide.s + 400 + wide.x;
    const top = (20 - 300) * wide.s + 300 + wide.y;
    expect(left >= 128 || top >= 148).toBe(true);
    expect((780 - 400) * wide.s + 400 + wide.x).toBeLessThanOrEqual(800);
    // a card in the middle: nowhere to go
    expect(fitAround([box(20, 20, 780, 580)], [rect(300, 200, 500, 400)], 800, 600)).toBe(UNMOVED);
  });

  it("keeps what may be covered on the card (a garden)", () => {
    const [rooms, garden, bar] = [box(200, 20, 600, 400), box(200, 400, 600, 580), [rect(0, 0, 800, 60)]];
    const bottom = (fit: { s: number; y: number }) => (580 - 300) * fit.s + 300 + fit.y;
    expect(bottom(fitAround([rooms], bar, 800, 600))).toBeGreaterThan(600);
    const fit = fitAround([rooms], bar, 800, 600, [garden]);
    expect(fit.s).toBeLessThan(1);
    expect(bottom(fit)).toBeLessThanOrEqual(600);
    // (under a button itself: it stays)
    expect(fitAround([rooms], [rect(300, 450, 500, 550)], 800, 600, [garden])).toBe(UNMOVED);
  });

  it("moves only a little when the house or a button changes a little", () => {
    const taken = [rect(8, 8, 121, 152)];
    const fits = Array.from({ length: 12 }, (_, i) => fitAround([box(20 + i, 60 - i, 780 - i / 2, 540 + i)], taken, 800, 600));
    fits.slice(1).forEach((fit, i) => {
      expect(Math.abs(fit.s - fits[i].s)).toBeLessThanOrEqual(0.021);
      expect(Math.hypot(fit.x - fits[i].x, fit.y - fits[i].y)).toBeLessThanOrEqual(12);
    });
  });
});
