// The house rules exist twice: here (expand.ts, for the editor and cards) and in the
// integration (validate.py, for the API and AI assistants). This test writes what
// expand.ts says about many broken houses to tests/validation_cases.json; the Python
// tests check validate.py gives the same errors. Regenerate after changing a rule:
//   UPDATE_CASES=1 npx vitest run frontend/model/validation.test.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { catalog } from "./catalog";
import { expandHouse } from "./expand";

const demo = parse(readFileSync("examples/demo.yaml", "utf8"));

/** A house with a bit of everything: grid, façade windows, stairs, walls, energy, robots. */
const full = {
  schema: 2,
  id: "full",
  grid: { x: { a: 0, b: 4, c: 8 }, y: { top: 0, mid: 5, bottom: 10 } },
  outline: { rect: ["a", "top", 8, 10] },
  facade_openings: [{ id: "col", side: "west", at: 1, width: 1.2, levels: ["g", "f"] }],
  vertical: [{ id: "st", rect: [5, 1, 3, 1.2], from: "g", to: "f", shape: "u_turn" }],
  levels: [
    {
      id: "g",
      rooms: [
        { id: "a", rect: ["a", "top", 4, 5], lights: [{ entity: "light.a", at: [1, 1] }], furniture: [{ type: "sofa", at: [2, 2], model: "modern:sofa", finish: "grey", accent: "oak" }, { type: "kitchen", at: [1, 1], model: "modern:kitchen_base", options: { handle: "knob" } }] },
        { id: "b", polygon: [["b", "top"], ["c", "top"], ["c", "mid"], ["b", "mid"]] },
        { id: "c", rect: [0, 5, 8, 5], floor: "oak_herringbone", wall: "paint_sage", wall_sides: { north: "acoustic_oak" } },
      ],
      openings: [{ room: "a", side: "north", at: 1, width: 1, type: "door", style: "glass" }],
      walls: [{ between: ["a", "b"] }, { between: ["a", "c"], type: "wall", thickness: 0.2 }, { line: [[1, 7], [3, 7]] }],
    },
    { id: "f", rooms: [{ id: "x", rect: [0, 0, 8, 10] }] },
  ],
  roof: { ridge: "east_west", pitch: 30 },
  energy: [
    { kind: "solar", roof: "south" },
    { kind: "battery", level: "g", at: [1, 1] },
    { kind: "device", name: "Washer", level: "g", at: [2, 2], power: "sensor.washer_power", to: "battery" },
  ],
  robots: [{ entity: "vacuum.robo", level: "g", dock: [1, 1] }],
  inverted_covers: ["cover.awning"],
  north: 20,
  facade: "brick_red",
};

type House = Record<string, any>;
const clone = (h: House): House => JSON.parse(JSON.stringify(h));
const L = (h: House, i = 0) => h.levels[i];

/** Each case breaks one rule (or a few). */
const MUTATIONS: [string, (h: House) => unknown][] = [
  ["not a mapping", () => "just text"],
  ["empty", () => null],
  ["wrong schema", (h) => ((h.schema = 3), h)],
  ["schema as text", (h) => ((h.schema = "2"), h)],
  ["no levels", (h) => ((h.levels = []), h)],
  ["levels not a list", (h) => ((h.levels = { g: {} }), h)],
  ["level without id", (h) => (delete L(h).id, h)],
  ["duplicate level", (h) => ((L(h, 1).id = "g"), h)],
  ["room without id", (h) => (delete L(h).rooms[0].id, h)],
  ["duplicate room", (h) => ((L(h).rooms[1].id = "a"), h)],
  ["room without shape", (h) => (delete L(h).rooms[2].rect, h)],
  ["rect with zero width", (h) => ((L(h).rooms[2].rect = [0, 5, 0, 5]), h)],
  ["rect with text size", (h) => ((L(h).rooms[2].rect = [0, 5, "wide", 5]), h)],
  ["unknown grid name", (h) => ((L(h).rooms[0].rect = ["z", "top", 4, 5]), h)],
  ["grid name without grid", (h) => (delete h.grid, h)],
  ["polygon too short", (h) => ((L(h).rooms[1].polygon = [[0, 0], [1, 1]]), h)],
  ["polygon on a line", (h) => ((L(h).rooms[1].polygon = [[0, 0], [1, 1], [2, 2]]), h)],
  ["rect and polygon (only a warning)", (h) => ((L(h).rooms[1].rect = [4, 0, 4, 5]), h)],
  ["unknown floor", (h) => ((L(h).rooms[2].floor = "lava"), h)],
  ["floor a number", (h) => ((L(h).rooms[2].floor = 3), h)],
  ["valid: floor texture", (h) => ((L(h).rooms[2].floor = "polyhaven:wood_floor"), h)],
  ["wall finish on a floor", (h) => ((L(h).rooms[2].floor = "paint_sage"), h)],
  ["unknown wall", (h) => ((L(h).rooms[2].wall = "glitter"), h)],
  ["wall_sides a list", (h) => ((L(h).rooms[2].wall_sides = ["north"]), h)],
  ["wall_sides bad side", (h) => ((L(h).rooms[2].wall_sides = { up: "paint_white" }), h)],
  ["wall_sides bad finish", (h) => ((L(h).rooms[2].wall_sides = { north: "oak_herringbone" }), h)],
  ["bad facade", (h) => ((h.facade = "gold"), h)],
  ["light not a light", (h) => ((L(h).rooms[0].lights = [{ entity: "switch.a" }]), h)],
  ["light without entity", (h) => ((L(h).rooms[0].lights = [{}]), h)],
  ["light at wrong", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", at: [1] }]), h)],
  ["camera not a camera", (h) => ((L(h).rooms[0].cameras = [{ entity: "light.a", at: [1, 1] }]), h)],
  ["camera without at", (h) => ((L(h).rooms[0].cameras = [{ entity: "camera.a" }]), h)],
  ["camera fov wrong", (h) => ((L(h).rooms[0].cameras = [{ entity: "camera.a", at: [1, 1], fov: 2 }]), h)],
  ["camera motion wrong", (h) => ((L(h).rooms[0].cameras = [{ entity: "camera.a", at: [1, 1], motion: 3 }]), h)],
  ["valid: a camera", (h) => ((L(h).rooms[0].cameras = [{ entity: "camera.a", at: [0.2, 0.2], direction: 135, fov: 100, range: 6, height: 2.5, motion: "binary_sensor.a" }]), h)],
  ["light type unknown", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", type: "laser" }]), h)],
  ["light spots wrong", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", type: "spot", spots: [[1, 1], [2]] }]), h)],
  ["light to wrong", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", at: [1, 1], to: "east" }]), h)],
  ["light height wrong", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", height: 9 }]), h)],
  ["strip without to", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", type: "strip", at: [1, 1] }]), h)],
  ["valid: spots and a strip", (h) => ((L(h).rooms[0].lights = [{ entity: "light.a", type: "spot", at: [1, 1], spots: [[2, 1]] }, { entity: "light.b", type: "strip", at: [0.2, 0.2], to: [3, 0.2], height: 2.4 }, { entity: "light.c", type: "indirect" }]), h)],
  ["furniture unknown type", (h) => ((L(h).rooms[0].furniture = [{ type: "throne", at: [1, 1] }]), h)],
  ["furniture without at", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa" }]), h)],
  ["furniture bad size", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], size: [0, 1] }]), h)],
  ["furniture bad mount", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], mount: "roof" }]), h)],
  ["furniture bad height", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], height: -1 }]), h)],
  ["furniture bad elevation", (h) => ((L(h).rooms[0].furniture = [{ type: "item", at: [1, 1], elevation: -0.5 }]), h)],
  ["furniture bad model", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], model: "ikea:klippan" }]), h)],
  ["furniture model number", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], model: 3 }]), h)],
  ["furniture bad accent", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], accent: ["black"] }]), h)],
  ["furniture bad options", (h) => ((L(h).rooms[0].furniture = [{ type: "kitchen", at: [1, 1], options: { handle: 3 } }]), h)],
  ["furniture options a list", (h) => ((L(h).rooms[0].furniture = [{ type: "kitchen", at: [1, 1], options: ["knob"] }]), h)],
  ["furniture bad finish", (h) => ((L(h).rooms[0].furniture = [{ type: "sofa", at: [1, 1], finish: 7 }]), h)],
  ["opening unknown room", (h) => ((L(h).openings[0].room = "zz"), h)],
  ["opening bad side", (h) => ((L(h).openings[0].side = "up"), h)],
  ["opening without side", (h) => (delete L(h).openings[0].side, h)],
  ["opening bad type", (h) => ((L(h).openings[0].type = "hatch"), h)],
  ["opening without width", (h) => (delete L(h).openings[0].width, h)],
  ["opening zero width", (h) => ((L(h).openings[0].width = 0), h)],
  ["wall between unknown", (h) => ((L(h).walls[0].between = ["a", "q"]), h)],
  ["wall between three", (h) => ((L(h).walls[0].between = ["a", "b", "c"]), h)],
  ["wall bad side", (h) => ((L(h).walls[0].side = "up"), h)],
  ["wall bad thickness", (h) => ((L(h).walls[1].thickness = 5), h)],
  ["wall line too short", (h) => ((L(h).walls[2].line = [[1, 7], [1.01, 7]]), h)],
  ["wall with nothing", (h) => ((L(h).walls[2] = { type: "wall" }), h)],
  ["no outline", (h) => (delete h.outline, h)],
  ["valid: outline auto, the outside walls following the rooms", (h) => ((h.outline = "auto"), h)],
  ["valid: one level's outline auto", (h) => ((L(h, 1).outline = "auto"), h)],
  ["outline auto with no rooms anywhere", (h) => ((h.outline = "auto"), h.levels.forEach((l: { rooms: unknown[] }) => (l.rooms = [])), h)],
  ["level outline bad", (h) => ((L(h, 1).outline = { rect: [0, 0, -1, 2] }), h)],
  ["include_floors not a list", (h) => ((L(h).include_floors = "outside"), h)],
  ["include_floors numbers", (h) => ((L(h).include_floors = [1]), h)],
  ["facade bad side", (h) => ((h.facade_openings[0].side = "top"), h)],
  ["facade no width", (h) => ((h.facade_openings[0].width = 0), h)],
  ["facade bad type", (h) => ((h.facade_openings[0].type = "porthole"), h)],
  ["facade unknown level", (h) => ((h.facade_openings[0].levels = ["g", "attic"]), h)],
  ["stairs unknown from", (h) => ((h.vertical[0].from = "cellar"), h)],
  ["stairs unknown to", (h) => ((h.vertical[0].to = "roof"), h)],
  ["stairs down", (h) => ((h.vertical[0].from = "f"), (h.vertical[0].to = "g"), h)],
  ["stairs bad up", (h) => ((h.vertical[0].up = "down"), h)],
  ["stairs bad start", (h) => ((h.vertical[0].start = "east"), h)],
  ["stairs bad entry", (h) => ((h.vertical[0].entry = 2.9), h)],
  ["stairs entry text", (h) => ((h.vertical[0].entry = "1"), h)],
  ["stairs without shape", (h) => (delete h.vertical[0].rect, h)],
  ["roof bad ridge", (h) => ((h.roof.ridge = "diagonal"), h)],
  ["roof steep", (h) => ((h.roof.pitch = 80), h)],
  ["roof flat", (h) => ((h.roof.pitch = 0), h)],
  ["energy bad kind", (h) => ((h.energy[0].kind = "wind"), h)],
  ["energy null", (h) => ((h.energy[0] = null), h)],
  ["energy without level", (h) => (delete h.energy[1].level, h)],
  ["energy unknown level", (h) => ((h.energy[1].level = "loft"), h)],
  ["energy without at", (h) => (delete h.energy[1].at, h)],
  ["device without power", (h) => (delete h.energy[2].power, h)],
  ["energy bad roof", (h) => ((h.energy[0].roof = "up"), h)],
  ["energy duplicate id", (h) => ((h.energy[1].id = "x"), (h.energy[2].id = "x"), h)],
  ["energy to unknown", (h) => ((h.energy[2].to = "grid"), h)],
  ["energy to itself", (h) => ((h.energy[2].id = "w"), (h.energy[2].to = "w"), h)],
  ["energy same names", (h) => ((h.energy[1].name = "Washer"), (h.energy[1].to = "washer_2"), h)],
  ["inverted_covers not a list", (h) => ((h.inverted_covers = "cover.awning"), h)],
  ["robot not a robot", (h) => ((h.robots[0].entity = "light.robo"), h)],
  ["robot unknown level", (h) => ((h.robots[0].level = "attic"), h)],
  ["robot without dock", (h) => (delete h.robots[0].dock, h)],
  ["stairs of an unknown shape", (h) => ((h.vertical[0].shape = "helix"), h)],
  ["stairs with a railing of paper", (h) => ((h.vertical[0].railing = "paper"), h)],
  ["wall along a point", (h) => (L(h).walls.push({ between: [L(h).rooms[0].id, L(h).rooms[1].id], along: [[1, 2]] }), h)],
  ["valid: one wall of the boundary open", (h) => (L(h).walls.push({ between: [L(h).rooms[0].id, L(h).rooms[1].id], along: [[1, 2], [3, 2]] }), h)],
  ["stairs on stilts", (h) => ((h.vertical[0].stringers = "stilts"), h)],
  ["valid: stairs on a central stringer", (h) => ((h.vertical[0].stringers = "centre"), h)],
  ["stairs turning five times", (h) => ((h.vertical[0].turns = 5), h)],
  ["a spiral stair with turns", (h) => (Object.assign(h.vertical[0], { shape: "spiral", turns: 2 }), h)],
  ["valid: stairs round a well, winders", (h) => (Object.assign(h.vertical[0], { turns: 3, turn: "winders" }), h)],
  ["stairs turning by a ramp", (h) => ((h.vertical[0].turn = "ramp"), h)],
  ["valid: a curved stair, an L with winders", (h) => (Object.assign(h.vertical[0], { shape: "curved" }), h.vertical.push({ ...h.vertical[0], id: "st2", shape: "l_turn", turn: "winders" }), h)],
  ["stairs with treads of foam", (h) => ((h.vertical[0].treads = "foam"), h)],
  ["stairs finished in straw", (h) => ((h.vertical[0].finish = "straw"), h)],
  ["valid: solid concrete stairs", (h) => (Object.assign(h.vertical[0], { treads: "solid", finish: "concrete" }), h)],
  ["robot map without its picture", (h) => ((h.robots[0].map = { size: [100, 80], origin: [0, 0], scale: 0.0125 }), h)],
  ["north as text", (h) => ((h.north = "NNE"), h)],
  ["underfloor not an entity", (h) => ((L(h).rooms[0].underfloor = "warm"), h)],
  ["dormer without side", (h) => ((h.roof = { dormers: [{ at: 2 }] }), h)],
  ["dormer too wide", (h) => ((h.roof = { dormers: [{ side: "south", at: 2, width: 9 }] }), h)],
  ["railing odd", (h) => ((L(h).rooms[0].railing = "rope"), h)],
  ["building a list", (h) => ((L(h).rooms[0].building = ["gable"]), h)],
  ["building roof odd", (h) => ((L(h).rooms[0].building = { roof: "dome" }), h)],
  ["building pitch steep", (h) => ((L(h).rooms[0].building = { roof: "gable", pitch: 80 }), h)],
  ["building roof finish odd", (h) => ((L(h).rooms[0].building = { roof_finish: "straw" }), h)],
  ["building walls thick", (h) => ((L(h).rooms[0].building = { thickness: 2 }), h)],
  ["building facade odd", (h) => ((L(h).rooms[0].building = { facade: "straw" }), h)],
  ["building open odd", (h) => ((L(h).rooms[0].building = { open: "yes" }), h)],
  ["valid: a carport and a timber shed with a gable roof", (h) => (L(h).rooms.push({ id: "carport", rect: [30, 0, 3, 5], building: { open: true, roof: "flat" } }, { id: "shed", rect: [30, 10, 3, 2], building: { roof: "gable", pitch: 25, roof_finish: "roof_metal", thickness: 0.12, facade: "wood_cladding" } }), h)],
  ["roof level not on top", (h) => (h.levels.unshift({ id: "attic", kind: "roof", rooms: [] }), h)],
  ["roof level odd kind", (h) => (h.levels.push({ id: "attic", kind: "cellar", rooms: [] }), h)],
  ["roofs on a floor", (h) => ((L(h).roofs = [{ rect: [0, 0, 4, 4] }]), h)],
  ["roof part without shape", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ id: "main" }] }), h)],
  ["roof part odd ridge", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ rect: [0, 0, 4, 4], ridge: "diagonal" }] }), h)],
  ["roof part odd offset", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ rect: [0, 0, 4, 4], offset: -20 }] }), h)],
  ["roof part odd finish", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ rect: [0, 0, 4, 4], finish: "straw" }] }), h)],
  ["roof piece odd type", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ rect: [0, 0, 4, 4], furniture: [{ type: "spaceship", at: [1, 1] }] }] }), h)],
  ["valid: a roof level with an angled part, panels and a window", (h) => (h.levels.push({ id: "attic", kind: "roof", rooms: [], roofs: [{ rect: [0, 0, 4, 4], ridge: 30, offset: -2.5, furniture: [{ type: "item", model: "modern:solar_panel", at: [2, 3] }], windows: [{ side: "north", at: 1 }] }] }), h)],
  ["roof odd shape", (h) => ((h.roof = { shape: "dome" }), h)],
  ["roof odd finish", (h) => ((h.roof = { finish: "straw" }), h)],
  ["roof window without at", (h) => ((h.roof = { windows: [{ side: "south" }] }), h)],
  ["roof window too big", (h) => ((h.roof = { windows: [{ side: "south", at: 2, width: 5 }] }), h)],
  ["roof window cover not a cover", (h) => ((h.roof = { windows: [{ side: "south", at: 2, cover: "light.x" }] }), h)],
  ["door lock not a lock", (h) => ((h.levels[0].openings[0].lock = "switch.x"), h)],
  ["valid: a roof terrace (an outdoor room inside the top floor)", (h) => (h.levels[1].rooms.push({ id: "terrace", kind: "outdoor", railing: "glass", rect: [6, 8, 2, 2] }), h)],
  ["roof window in a room without at", (h) => ((h.levels[1].rooms[0].roof_windows = [{ width: 1 }]), h)],
  ["roof window in a room too wide", (h) => ((h.levels[1].rooms[0].roof_windows = [{ at: [2, 2], width: 5 }]), h)],
  ["valid: a roof window over a room", (h) => ((h.levels[1].rooms[0].roof_windows = [{ at: [2, 2], cover: "cover.skylight", contact: "binary_sensor.skylight" }]), h)],
  ["curve on no edge", (h) => ((h.outline.curves = [{ edge: 7, bulge: 1 }]), h)],
  ["curve bulging too far", (h) => ((h.outline.curves = [{ edge: 2, bulge: 9 }]), h)],
  ["valid: a curved south front", (h) => ((h.outline.curves = [{ edge: 2, bulge: 1.2 }]), (h.levels[0].rooms[2].curves = [{ edge: 2, bulge: 1.2 }]), (h.levels[1].rooms[0].curves = [{ edge: 2, bulge: 1.2 }]), h)],
  ["piece without parts", (h) => ((h.pieces = [{ id: "unit", size: [1, 0.4, 0.5], parts: [] }]), h)],
  ["piece part odd shape", (h) => ((h.pieces = [{ id: "unit", size: [1, 0.4, 0.5], parts: [{ shape: "star", size: [1, 1, 1] }] }]), h)],
  ["piece part odd size", (h) => ((h.pieces = [{ id: "unit", size: [1, 0.4, 0.5], parts: [{ shape: "box", size: [1, 0] }] }]), h)],
  ["piece bad id", (h) => ((h.pieces = [{ id: "my unit", size: [1, 0.4, 0.5], parts: [{ shape: "box", size: [1, 0.4, 0.5] }] }]), h)],
  ["furniture names a missing piece", (h) => ((h.levels[0].rooms[0].furniture[0].model = "piece:nothing"), h)],
  ["valid: a house piece in use", (h) => ((h.pieces = [{ id: "unit", size: [1.8, 0.4, 0.5], parts: [{ shape: "box", size: [1.8, 0.4, 0.45], finish: "oak" }, { shape: "cylinder", size: [0.05, 0.05, 0.05], at: [-0.8, 0.15, 0], finish: "#222222" }] }]), (h.levels[0].rooms[0].furniture[0].model = "piece:unit"), h)],
  ["lamp group not lights", (h) => ((h.levels[0].rooms[0].lights[0].with = ["switch.x"]), h)],
  ["valid: a lamp group", (h) => ((h.levels[0].rooms[0].lights[0].with = ["light.b", "light.c"]), h)],
  ["level odd elevation", (h) => ((h.levels[1].elevation = "high"), h)],
  ["valid: a split level", (h) => ((h.levels[1].elevation = 1.4), h)],
  ["railing line odd style", (h) => (h.levels[0].walls.push({ line: [[1, 7], [3, 7]], type: "railing", railing: "rope" }), h)],
  ["valid: a gallery railing", (h) => (h.levels[0].walls.push({ line: [[1, 7], [3, 7]], type: "railing", railing: "glass" }), h)],
  ["piece visible_when not an entity", (h) => ((h.levels[0].rooms[0].furniture[0].visible_when = "christmas"), h)],
  ["valid: a piece only shown while a helper is on", (h) => ((h.levels[0].rooms[0].furniture[0].visible_when = "input_boolean.christmas"), h)],
  ["piece visible_during unknown season", (h) => ((h.levels[0].rooms[0].furniture[0].visible_during = "xmas"), h)],
  ["piece visible_during impossible day", (h) => ((h.levels[0].rooms[0].furniture[0].visible_during = "02-30/03-05"), h)],
  ["valid: a piece shown at Christmas", (h) => ((h.levels[0].rooms[0].furniture[0].visible_during = "christmas"), h)],
  ["piece picture not a picture file", (h) => ((h.levels[0].rooms[0].furniture[0].picture = "../secret.txt"), h)],
  ["valid: a picture frame's own picture", (h) => ((h.levels[0].rooms[0].furniture[0].picture = "holiday-0000000000000001.jpg"), h)],
  ["valid: a piece shown on days of the year while a helper is on", (h) => (Object.assign(h.levels[0].rooms[0].furniture[0], { visible_during: "12-20/01-06", visible_when: "input_boolean.guests" }), h)],
  // the house book's info on pieces, rooms and doors/windows
  ["piece info not a mapping", (h) => ((h.levels[0].rooms[0].furniture[0].info = "the valve"), h)],
  ["piece info name not text", (h) => ((h.levels[0].rooms[0].furniture[0].info = { name: 3 }), h)],
  ["piece info note not text", (h) => ((h.levels[0].rooms[0].furniture[0].info = { note: ["behind", "the boiler"] }), h)],
  ["piece info notes not a list", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: "for the plumber" }), h)],
  ["piece info note without text", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: [{ title: "For the plumber" }] }), h)],
  ["piece info note title not text", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: [{ text: "22 mm pipe", title: ["Plumber"] }] }), h)],
  ["piece info note when not an entity", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: [{ text: "Close the valve", when: "leak" }] }), h)],
  ["piece info note during unknown season", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: [{ text: "Drain the spigot", during: "frost" }] }), h)],
  ["piece info note private not true or false", (h) => ((h.levels[0].rooms[0].furniture[0].info = { notes: [{ text: "Code 1234", private: "yes" }] }), h)],
  ["piece info photo with a folder", (h) => ((h.levels[0].rooms[0].furniture[0].info = { photos: ["../secrets.jpg"] }), h)],
  ["piece info photo not a picture", (h) => ((h.levels[0].rooms[0].furniture[0].info = { photos: ["manual.pdf"] }), h)],
  ["piece info links not a list", (h) => ((h.levels[0].rooms[0].furniture[0].info = { links: "https://example.com" }), h)],
  ["piece info link without url", (h) => ((h.levels[0].rooms[0].furniture[0].info = { links: [{ title: "Manual" }] }), h)],
  ["piece info link not on the web", (h) => ((h.levels[0].rooms[0].furniture[0].info = { links: [{ url: "javascript:alert(1)" }] }), h)],
  ["piece info facts not text or numbers", (h) => ((h.levels[0].rooms[0].furniture[0].info = { facts: { model: { name: "X200" } } }), h)],
  ["piece info tasks not a list", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: "every year" }), h)],
  ["piece info task without what", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ every: "1y" }] }), h)],
  ["piece info task steps not text", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Winterize", steps: 3, every: "1y" }] }), h)],
  ["piece info task without when", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Winterize" }] }), h)],
  ["piece info task every and date", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Winterize", every: "1y", date: "2027-11-01" }] }), h)],
  ["piece info task every in words", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Winterize", every: "yearly" }] }), h)],
  ["piece info task every on an impossible day", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Winterize", every: "02-30" }] }), h)],
  ["piece info task date not a leap year", (h) => ((h.levels[0].rooms[0].furniture[0].info = { tasks: [{ task: "Warranty ends", date: "2027-02-29" }] }), h)],
  ["piece info private not true or false", (h) => ((h.levels[0].rooms[0].furniture[0].info = { private: "yes" }), h)],
  ["room info broken", (h) => ((L(h).rooms[0].info = { tasks: [{ task: "Paint", every: "5 years" }] }), h)],
  ["door info broken", (h) => ((L(h).openings[0].info = { links: [{ url: "ftp://example.com/manual" }] }), h)],
  ["façade window info broken", (h) => ((h.facade_openings[0].info = { private: 1 }), h)],
  [
    "valid: info on a piece, a room, a door and a façade window",
    (h) => (
      Object.assign(h.levels[0].rooms[0].furniture[0], {
        info: {
          name: "Main water shutoff",
          note: "Behind the boiler. Turn the yellow handles across the pipe to close.",
          notes: [
            { text: "**Leak!** Close the valve now.", when: "binary_sensor.basement_leak" },
            { title: "Before the frost", text: "Drain the spigot.", during: "10-15/11-15" },
            { title: "Winter", text: "Check the heating.", during: "winter" },
            { title: "For the plumber", text: "22 mm pipe" },
            { text: "Code 1234", private: true },
          ],
          photos: ["valve-basement.jpg"],
          links: [{ title: "Manual", url: "https://example.com/valve.pdf" }],
          facts: { model: "X200", installed: "2019-04", warranty_years: 5, checked: true },
          tasks: [
            { task: "Winterize the spigots", steps: "Close the valve, then open the spigot to drain.", every: "11-01" },
            { task: "Check for drips", every: "6mo" },
            { task: "Warranty ends", date: "2028-02-29" },
          ],
        },
      }),
      (L(h).rooms[0].info = { note: "Paint: Farrow & Ball No. 2005", facts: { floor: "oak" } }),
      (L(h).openings[0].info = { name: "Front door", note: "Spare key with the neighbours", private: true }),
      (h.facade_openings[0].info = { tasks: [{ task: "Clean the frames", every: "1y" }] }),
      h
    ),
  ],
  ["window blind not a cover", (h) => ((h.levels[0].openings[0].blind = "light.x"), h)],
  ["window blind odd style", (h) => ((h.levels[0].openings[0].blind_style = "pleated"), h)],
  ["valid: a window with a shutter and a venetian blind", (h) => (Object.assign(h.levels[0].openings[0], { cover: "cover.out", blind: "cover.in", blind_style: "venetian" }), h)],
  ["window tilt not an entity", (h) => ((h.levels[0].openings[0].tilt = "tilted"), h)],
  ["window cover odd style", (h) => ((h.levels[0].openings[0].cover_style = "louvre"), h)],
  ["valid: a tilting window with an outside venetian blind", (h) => (Object.assign(h.levels[0].openings[0], { cover: "cover.raffstore", cover_style: "venetian", contact: "binary_sensor.window", tilt: "binary_sensor.window_tilt" }), h)],
  ["valid: a door with a lock", (h) => ((h.levels[0].openings[0].lock = "lock.front"), h)],
  ["dormer odd shape", (h) => ((h.roof = { dormers: [{ side: "south", at: 2, shape: "round" }] }), h)],
  ["energy details not entities", (h) => ((h.energy[2].details = ["cop"]), h)],
  ["furniture readings not entities", (h) => ((L(h).rooms[0].furniture = [{ type: "car", at: [1, 1], readings: ["range"] }]), h)],
  ["section without a line", (h) => ((h.sections = [{ id: "cut", look: "north" }]), h)],
  ["section looking up", (h) => ((h.sections = [{ id: "cut", line: [[0, 4], [8, 4]], look: "up" }]), h)],
  ["section along the view", (h) => ((h.sections = [{ id: "cut", line: [[2, 0], [2, 8]], look: "north" }]), h)],
  ["valid: a section through the stairs", (h) => ((h.sections = [{ id: "cut", name: "Through the stairs", line: [[0, 4], [8, 4]], look: "north" }]), h)],
  ["section stepping back across", (h) => ((h.sections = [{ id: "cut", line: [[0, 4], [5, 4], [3, 6], [8, 6]], look: "north" }]), h)],
  ["section looking no depth", (h) => ((h.sections = [{ id: "cut", line: [[0, 4], [8, 4]], look: "north", depth: 0 }]), h)],
  ["section with a depth in words", (h) => ((h.sections = [{ id: "cut", line: [[0, 4], [8, 4]], look: "north", depth: "far" }]), h)],
  ["valid: a stepped section with a depth", (h) => ((h.sections = [{ id: "cut", line: [[0, 4], [4, 4], [4, 6], [8, 6]], look: "north", depth: 3 }]), h)],
  ["errors hide later checks", (h) => ((h.north = "NNE"), (h.roof.pitch = 90), h)],
  ["several errors at once", (h) => ((L(h).openings[0].room = "zz"), (L(h).rooms[0].furniture[0].type = "x"), (h.energy[0].kind = "?"), h)],
];

function cases() {
  const out: { name: string; house: unknown; errors: { path: string; message: string }[] }[] = [];
  const add = (name: string, house: unknown) => out.push({ name, house, errors: expandHouse(house).issues.filter((i) => i.severity === "error").map(({ path, message }) => ({ path, message })) });
  add("demo", demo);
  add("full", full);
  for (const [name, mutate] of MUTATIONS) add(name, mutate(clone(full)));
  return out;
}

const FILE = "tests/validation_cases.json";
const CATALOG = "custom_components/homeslice/catalog.json";

describe("the integration's copy of the rules", () => {
  it("the valid houses are valid and every broken one says why", () => {
    const c = cases();
    expect(c[0].errors).toEqual([]);
    expect(c[1].errors).toEqual([]);
    for (const x of c.slice(2)) if (!x.name.includes("only a warning") && !x.name.startsWith("valid")) expect(x.errors.length, x.name).toBeGreaterThan(0);
  });

  it("tests/validation_cases.json is up to date (UPDATE_CASES=1 to rewrite)", () => {
    const text = JSON.stringify(cases(), null, 1) + "\n";
    if (process.env.UPDATE_CASES) writeFileSync(FILE, text);
    expect(existsSync(FILE) && readFileSync(FILE, "utf8") === text, `${FILE} is out of date: UPDATE_CASES=1 npx vitest run frontend/model/validation.test.ts`).toBe(true);
  });

  it("catalog.json is up to date (node scripts/catalog.mjs)", () => {
    expect(JSON.parse(readFileSync(CATALOG, "utf8")), `${CATALOG} is out of date: node scripts/catalog.mjs`).toEqual(JSON.parse(JSON.stringify(catalog())));
  });
});
