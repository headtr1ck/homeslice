import { describe, expect, it } from "vitest";
import { dropAt, widened, type Box } from "./placing";

const box = (left: number, top: number, width = 100, height = 50): Box => ({ left, top, right: left + width, bottom: top + height });

describe("placing cards", () => {
  // two beside each other, a wide one, one alone below it
  const boxes = [box(0, 0), box(108, 0), box(0, 58, 208), box(0, 116)];

  it("drops a card before or after the nearest one", () => {
    const drop = (from: number, x: number, y: number) => {
      const d = dropAt(boxes, from, x, y);
      return d && `${d.to} ${d.side} of ${d.at}`;
    };
    expect([drop(0, 190, 20), drop(0, 120, 20), drop(1, 10, 20)]).toEqual(["1 right of 1", "0 left of 1", "0 left of 0"]);
    // those alone in their row: above or below
    expect([drop(0, 100, 60), drop(0, 100, 104), drop(3, 100, 60), drop(0, 20, 400)]).toEqual(["1 top of 2", "2 bottom of 2", "2 top of 2", "3 bottom of 3"]);
    expect(dropAt([box(0, 0)], 0, 50, 20)).toBe(null);
  });

  it("writes a width as Home Assistant does, and nothing for one column", () => {
    const card = { type: "tile", entity: "light.a", grid_options: { rows: 2, columns: 6 } };
    expect(widened(card, 2, 3)).toEqual({ ...card, grid_options: { rows: 2, columns: 24 } });
    expect(widened(card, 3, 3)).toEqual({ ...card, grid_options: { rows: 2, columns: "full" } });
    expect(widened(card, 1, 3)).toEqual({ ...card, grid_options: { rows: 2 } });
    expect(widened({ type: "tile", grid_options: { columns: "full" } }, 1, 3)).toEqual({ type: "tile" });
  });
});
