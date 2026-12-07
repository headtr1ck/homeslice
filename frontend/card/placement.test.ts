import { describe, expect, it } from "vitest";
import { edgesFor, placedOver, withoutEdges } from "./placement";

const area = { width: 400, height: 200 };

describe("placing in the card editor's preview", () => {
  it("measures from the nearest edges, in percent", () => {
    expect(edgesFor({ x0: 40, y0: 30, x1: 140, y1: 60 }, area)).toEqual({ left: "10%", top: "15%" });
    expect(edgesFor({ x0: 260, y0: 120, x1: 360, y1: 170 }, area)).toEqual({ right: "10%", bottom: "15%" });
  });

  it("snaps to a small margin close to an edge, and never goes past it", () => {
    expect(edgesFor({ x0: 6, y0: 4, x1: 106, y1: 34 }, area)).toEqual({ left: "2%", top: "2%" });
    expect(edgesFor({ x0: 320, y0: 170, x1: 410, y1: 205 }, area)).toEqual({ right: "2%", bottom: "2%" });
  });

  it("goes below the house without edges, keeping the rest", () => {
    expect(withoutEdges({ type: "light", top: "2%", right: "4%" })).toEqual({ type: "light" });
    expect(placedOver({ bottom: "3%" })).toBe(true);
    expect(placedOver({})).toBe(false);
  });
});
