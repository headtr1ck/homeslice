import { describe, expect, it } from "vitest";
import { expandHouse } from "../model/expand";
import { OPENING_GROUPS, OPENING_PRESETS, applyPreset, presetOf } from "./openings";

describe("door & window library", () => {
  it("recognises an opening's preset and applies one", () => {
    expect(presetOf({ type: "door", style: "double", width: 1.5 })?.id).toBe("door_double");
    expect(presetOf({ width: 1.4, sill: 0, style: "fixed" })?.id).toBe("window_floor");
    expect(presetOf({ width: 1.0 })?.id).toBe("window");
    const arch = OPENING_PRESETS.find((p) => p.id === "opening_arch")!;
    expect(applyPreset(arch)).toEqual({ type: "opening", style: "arch", width: 1.2, sill: undefined, height: undefined });
  });
  it("kinds and how they open have defaults", () => {
    const { house } = expandHouse({
      schema: 2,
      id: "o",
      outline: { rect: [0, 0, 5, 5] },
      levels: [{ id: "g", rooms: [{ id: "r", rect: [0, 0, 5, 5] }], openings: [{ room: "r", side: "south", at: 1, width: 1, type: "door", hinge: "right", swing: "out" }, { room: "r", side: "north", at: 1, width: 1, type: "opening" }] }],
    });
    expect(house!.levels[0].openings.map((o) => [o.style, o.hinge, o.swing])).toEqual([
      ["single", "right", "out"],
      ["square", "left", "in"],
    ]);
  });
});

describe("designs", () => {
  it("every preset is known by its look, and in one group", () => {
    for (const p of OPENING_PRESETS) expect(presetOf({ type: p.type, width: p.width, ...Object.fromEntries(Object.entries(applyPreset(p)).filter(([, v]) => v !== undefined)) })?.id).toBe(p.id);
    expect(OPENING_GROUPS.flatMap((g) => g.presets.map((p) => p.id)).sort()).toEqual(OPENING_PRESETS.map((p) => p.id).sort());
  });
  it("a preset's design and top are ones its kind can have, and all of it passes the rules", () => {
    for (const { id, icon, ...p } of OPENING_PRESETS) {
      const { house, issues } = expandHouse({ schema: 2, id: "p", outline: { rect: [0, 0, 5, 5] }, levels: [{ id: "g", rooms: [{ id: "r", rect: [0, 0, 5, 5] }], openings: [{ room: "r", side: "south", at: 0.5, ...p }] }] });
      const o = house!.levels[0].openings[0];
      expect([issues.filter((i) => i.severity === "error"), o.design, o.head, o.color, o.shutters], id).toEqual([[], p.design, p.head, p.color, p.shutters]);
      expect(icon.length, id).toBeGreaterThan(20);
      expect(icon, id).not.toMatch(/NaN|undefined/);
    }
  });
  it("without a design it stays the plain kind, a design not in the library its nearest", () => {
    expect(presetOf({ width: 1.2, style: "double" })?.id).toBe("window_double");
    expect(presetOf({ width: 1, type: "door", design: "panels_6" })?.id).toBe("door_colonial");
  });
});

describe("kinds", () => {
  it("names an opening's kind, wide ones double by default", async () => {
    const { kindOf } = await import("./openings");
    expect([kindOf({ width: 1 }), kindOf({ width: 2.4 }), kindOf({ width: 1, style: "fixed" }), kindOf({ type: "door", width: 2.4, style: "sliding" }), kindOf({ type: "opening", width: 1, style: "arch" }), kindOf({ type: "door", width: 1.6, style: "glass_double" })]).toEqual([
      "window",
      "window_double",
      "window_fixed",
      "door_sliding",
      "opening_arch",
      "door_glass_double",
    ]);
  });
});

describe("a double window over a fixed pane", () => {
  it("splits at half its height unless told otherwise", () => {
    const { house } = expandHouse({
      schema: 2,
      id: "s",
      outline: { rect: [0, 0, 5, 5] },
      levels: [{ id: "g", rooms: [{ id: "r", rect: [0, 0, 5, 5] }], openings: [{ room: "r", side: "south", at: 1, width: 1.6, sill: 0, height: 2.2, style: "split" }, { room: "r", side: "north", at: 1, width: 1.6, sill: 0, height: 2.2, style: "split", split: 0.9 }] }],
    });
    expect(house!.levels[0].openings.map((o) => [o.style, o.split])).toEqual([
      ["split", 1.1],
      ["split", 0.9],
    ]);
    expect(presetOf({ width: 1.6, sill: 0, style: "split" })?.id).toBe("window_split");
  });
});
