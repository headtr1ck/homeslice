import { describe, expect, it } from "vitest";
import { popupId, popupStyle, spanClasses } from "./popup";

describe("a room's panel", () => {
  it("has a width and columns where they are set", () => {
    expect([popupStyle(), popupStyle({ width: 900 }), popupStyle({ width: 1400, columns: 2 }), popupStyle({ width: -5, columns: "x" as never })]).toEqual(["", "--popup-width:900px", "--popup-width:1400px;--popup-columns:2", ""]);
  });

  it("gives a card as many columns as there can be", () => {
    const span = (columns: unknown, layout?: object) => spanClasses({ type: "tile", grid_options: { columns, rows: 2 } }, layout);
    expect([spanClasses({ type: "tile" }), span(6), span("x"), span("full")]).toEqual([[], [], [], ["wide", "span-full"]]);
    // three columns fit in the usual width, two in 700px, four in 1400px
    expect([span(24), span(36), span(24, { width: 700 }), span(36, { width: 1400 }), span(24, { columns: 2 })].map((c) => c[1])).toEqual(["span-2", "span-full", "span-full", "span-3", "span-full"]);
  });
});

describe("a popup of one's own", () => {
  it("gets an id from its name, a number where that is taken", () => {
    expect([popupId("TV & Music", []), popupId("Küche", []), popupId(" 客厅 ", []), popupId("!?", []), popupId("Cameras", ["cameras", "cameras_2"])]).toEqual(["tv_music", "kuche", "客厅", "popup", "cameras_3"]);
  });
});
