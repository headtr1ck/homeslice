import { describe, expect, it } from "vitest";
import { asControls, columnsOf, isJoined, isTiles, layoutOf, linesOf, looksOf, modesOf, offeredChoices, planTurn, roomParts, roomsNamed, ROOM_USUAL, showOf, shownOf, unknownControls, usualFloors, withControls } from "./controls";
import type { HomesliceCardConfig } from "./homeslice-card";

const card = (c: Partial<HomesliceCardConfig>): HomesliceCardConfig => ({ type: "custom:homeslice-card", ...c });

describe("the card's controls", () => {
  it("leaves a card without them as it is", () => {
    const c = card({ walk: true, buttons: [{ entity: "light.a" }] });
    expect(withControls(c)).toBe(c);
  });

  it("shows what is listed and nothing else", () => {
    const c = withControls(card({ walk: true, buttons: [{ entity: "light.a" }], roof: "toggle", room_labels: "toggle", controls: [{ items: ["floors", "menu"] }, { items: ["layers"] }] }));
    expect(c).toMatchObject({ walk: false, all_off: false, time_travel: false, menu: true, roof: "show" });
    expect(c.buttons).toBeUndefined();
    expect(c.room_labels).toBeUndefined();
    expect(c.layers).toHaveLength(6);
  });

  it("keeps the card's options as what it starts with", () => {
    const roof = (c: Partial<HomesliceCardConfig>) => withControls(card({ ...c, controls: [{ items: ["roof"] }] })).roof;
    expect([roof({}), roof({ roof: "show" }), roof({ roof: "hide" }), roof({ roof: "toggle" }), roof({ view: { roof: true } })]).toEqual(["toggle_hidden", "toggle", "toggle_hidden", "toggle", "toggle"]);
    expect(withControls(card({ layers: ["energy"], controls: [{ items: ["layers"] }] })).layers).toEqual(["energy"]);
    expect(withControls(card({ roof: "hide", room_labels: "hide", controls: [] }))).toMatchObject({ roof: "hide", room_labels: "hide" });
  });

  it("writes the usual options as a list, everything where it was", () => {
    const usual = card({ interactive: true, walk: true, roof: "toggle_hidden", layers: ["energy"], controls_corner: "top_right", controls_direction: "vertical", buttons: [{ entity: "scene.a" }] });
    const list = card({ ...usual, ...asControls(usual) });
    expect(list.controls).toEqual([
      { items: ["floors"] },
      { position: "top_right", layout: "column", items: ["turn"] },
      { position: "top_right", layout: "column", items: ["walk", "layers", "roof"] },
      { position: "bottom_right", items: [{ entity: "scene.a" }] },
    ]);
    expect(withControls(list)).toMatchObject({ walk: true, roof: "toggle_hidden", layers: ["energy"], menu: false });
    expect(list.walk ?? list.buttons ?? list.controls_corner).toBeUndefined();
  });

  it("puts floors in a column and the rest in a row unless told", () => {
    expect([layoutOf({ items: ["floors"] }), layoutOf({ items: [{ floors: ["ground"] }] }), layoutOf({ items: ["floors", "roof"] }), layoutOf({ layout: "dropdown", items: ["roof"] })]).toEqual(["column", "column", "row", "dropdown"]);
    expect([usualFloors({ items: ["floors"] }), usualFloors({ position: "top_right", items: ["floors"] }), usualFloors({ layout: "column", items: ["floors"] })]).toEqual([true, false, false]);
  });

  it("puts things below the house in a row; knows the rooms it names", () => {
    expect([layoutOf({ position: "below", items: ["rooms"] }), layoutOf({ position: "below", items: ["floors"] }), layoutOf({ position: "below", layout: "dropdown", items: ["rooms"] })]).toEqual(["row", "row", "dropdown"]);
    expect(roomsNamed(card({ controls: [{ items: ["rooms", { rooms: "all" }, { rooms: ["hall"] }, { room: "ground/kitchen" }, { name: "x", tap_action: {} }] }] }))).toEqual(["hall", "ground/kitchen"]);
  });

  it("names what it doesn't know", () => {
    expect(unknownControls(card({ controls: [{ items: ["floors", "wlak" as never, { entity: "light.a" }] }] }))).toEqual(["wlak"]);
  });

  it("offers modes and looks, all or some", () => {
    expect([modesOf("modes"), modesOf("modes", "side"), modesOf({ modes: ["plan", "3d"] }), modesOf("floors")]).toEqual([["3d", "tilted", "plan"], ["3d", "tilted", "plan", "side"], ["plan", "3d"], null]);
    expect([looksOf("looks")?.length, looksOf({ looks: ["night"] }), looksOf({ level: "first", look: "night" })]).toEqual([5, ["night"], null]);
    expect(unknownControls(card({ controls: [{ items: [{ modes: ["3d", "4d" as never] }, { looks: ["dusk" as never] }, { level: "first", look: "night" }, { name: "Nothing" } as never] }] }))).toEqual(["4d", "dusk", '{"name":"Nothing"}']);
  });

  it("names a popup there isn't", () => {
    const c = card({ popups: { media: { cards: [] } }, controls: [{ items: [{ popup: "media" }, { popup: "cameras" }, { name: "TV", popup: { cards: [] } }] }] });
    expect(unknownControls(c)).toEqual(["popup: cameras"]);
  });

  it("counts a device's choice only while the card offers it", () => {
    const saved = { mode: "plan", look: "blueprint", energy: true } as const;
    const choices = (...items: NonNullable<HomesliceCardConfig["controls"]>[number]["items"]) => offeredChoices(card({ controls: [{ items }] }), saved);
    expect(choices("floors")).toEqual({});
    expect(choices("modes", { looks: ["day", "night"] })).toEqual({ mode: "plan" });
    expect(choices({ level: "first", look: "blueprint" })).toEqual({ look: "blueprint" });
    expect(choices("looks", { name: "Energy", energy: true })).toEqual({ look: "blueprint", energy: true });
  });

  it("takes the options an action names, not a mode or a look there isn't", () => {
    expect(shownOf({ room: "kitchen", level: "first", mode: "plan", look: "night", energy: false } as never)).toEqual({ mode: "plan", look: "night", energy: false });
    expect(shownOf({ mode: "4d", look: "dusk" } as never)).toEqual({});
  });

  it("turns a plan by quarters, one floor and all floors alike or each their own way", () => {
    expect([undefined, 90, 100, -90, 450, "180", null].map((t) => planTurn(t as never, "all"))).toEqual([0, 90, 90, 270, 90, 180, 0]);
    expect((["one", "all"] as const).map((f) => planTurn({ one: 90, all: 180 }, f))).toEqual([90, 180]);
    // (what isn't named stays as drawn)
    expect((["one", "all"] as const).map((f) => planTurn({ one: 90 }, f))).toEqual([90, 0]);
  });

  it("lays a room's button out as show lists it, the name after the icon or a lamp in front", () => {
    const parts = (show: unknown, lamp = true) => roomParts(show as never, lamp).join(" ");
    expect(parts(ROOM_USUAL)).toBe("icon name heating light");
    expect(parts(["light", "heating"])).toBe("light name heating");
    expect(parts(["light", "icon", "heating"])).toBe("light icon name heating");
    expect(parts(["icon", "light", "temperature"])).toBe("icon name light temperature");
    expect(parts(["temperature", "light"])).toBe("name temperature light");
    expect(parts([])).toBe("name");
    // without a lamp the icon shows anyway; what is written twice or isn't there counts once or not at all
    expect(parts(["light", "heating"], false)).toBe("icon name heating");
    expect(parts(["heating", "icon"], false)).toBe("heating icon name");
    expect(parts(["icon", "icon", "colour", "light"])).toBe("icon name light");
    // blinds where it has some
    expect([true, false].map((blinds) => roomParts(["icon", "cover", "light"], true, blinds).join(" "))).toEqual(["icon name cover light", "icon name light"]);
  });

  it("counts a grid's columns: as asked for, else a floor's rooms below the house and two in a corner", () => {
    const columns = (g: object) => columnsOf({ items: [], ...g }, 5);
    expect([columns({ position: "below" }), columns({ position: "below", columns: 3 }), columns({ position: "below", columns: 8 }), columns({}), columns({ columns: 4 }), columns({ columns: 8 }), columns({ columns: "x" })]).toEqual([5, 3, 8, 2, 4, 5, 2]);
    expect([layoutOf({ layout: "grid", items: ["floors"] }), isTiles({ layout: "grid", style: "tiles", items: [] })]).toEqual(["grid", true]);
  });

  it("takes buttons on a button: what is one isn't shown twice, and what they name counts like the rest", () => {
    expect([showOf(undefined, undefined), showOf(undefined, ["light"]), showOf(undefined, ["heating", "light"]), showOf(["light"], ["light"])].map((l) => l.join(" "))).toEqual(["icon heating light", "icon heating", "icon", "light"]);
    const config = (...items: unknown[]) => ({ type: "", controls: [{ items }] }) as never;
    const songs = [{ icon: "mdi:music", tap_action: { action: "none" } }, { entity: "switch.radio" }];
    expect(unknownControls(config({ name: "Music", buttons: songs }, { rooms: "all", buttons: ["heating", "cover", "light"] }))).toEqual([]);
    expect(unknownControls(config({ room: "living", buttons: ["windows", { popup: "songs" }, { name: "Nothing" }] }))).toEqual(["buttons: windows", "popup: songs", '{"name":"Nothing"}']);
    expect(roomsNamed(config({ name: "Rooms", buttons: [{ room: "kitchen" }, { room: "hall" }] }))).toEqual(["kitchen", "hall"]);
    expect(roomsNamed(config({ rooms: "all", exclude: ["driveway"] }, "rooms"))).toEqual(["driveway"]);
    expect(offeredChoices(config({ name: "Views", buttons: [{ icon: "mdi:floor-plan", mode: "plan" }] }), { mode: "plan", look: "night" })).toEqual({ mode: "plan" });
  });

  it("makes tiles of rows and columns, not of a list that opens; floors as tiles aren't the usual ones", () => {
    const tiles = (g: object) => isTiles({ items: ["floors"], ...g });
    expect([tiles({}), tiles({ style: "badges" }), tiles({ style: "tiles" }), tiles({ style: "tiles", layout: "dropdown" })]).toEqual([false, false, true, false]);
    expect(usualFloors({ items: ["floors"], style: "tiles" })).toBe(false);
  });

  it("puts a corner's groups on one line, one with a line of its own alone; bars for modes and looks", () => {
    const lines = (...own: boolean[]) => linesOf(own.map((own_line, id) => ({ id, group: { items: [], own_line } }))).map((l) => l.map((x) => x.id).join("")).join("|");
    expect([lines(false, false, false), lines(false, true, false, false), lines(true, true), lines()]).toEqual(["012", "0|1|23", "0|1", ""]);
    const joined = (joined?: boolean) => (["modes", "looks", "floors"] as const).map((of) => isJoined({ items: [], joined }, of));
    expect([joined(), joined(true), joined(false)]).toEqual([[true, true, false], [true, true, true], [false, false, false]]);
    expect(usualFloors({ items: ["floors"] })).toBe(true);
    expect(usualFloors({ items: ["floors"], joined: true })).toBe(false);
  });
});
