import { describe, expect, it } from "vitest";
import de from "../i18n/de.json";
import en from "../i18n/en.json";
import type { FurnitureType } from "../model/types";
import { builtinGroups, filterGroups, kindWords, modernGroups, polyhavenGroups, polyhavenType, searchScore, type PolyhavenAsset } from "./library";

const t = en as Record<string, string>;
const typeName = (type: FurnitureType) => t[`furniture.${type}`] ?? type;
// the library as the editor shows it in English: names, aliases and the group's name to search
const groups = builtinGroups().map((g) => ({
  ...g,
  items: g.items.map((i) => (i.nameKey ? { ...i, name: t[i.nameKey], tags: [...(i.tags ?? []), kindWords(i.key.slice(7), t), t[`furniture.group_${g.id}`] ?? ""] } : i)),
}));
const first = (q: string) => {
  const hit = filterGroups(groups, q, typeName)[0]?.items[0];
  return hit ? `${hit.name ?? typeName(hit.type)} (${hit.type})` : "";
};

describe("the library's groups", () => {
  it("no group of a single simple shape where a drawn piece stands for its type (a small tree is a broadleaf tree)", () => {
    const keys = builtinGroups().flatMap((g) => g.items.map((i) => i.key));
    expect(keys).not.toContain("builtin:tree_small");
    expect(builtinGroups().find((g) => g.id === "outside")).toBeUndefined();
    expect(keys).toContain("modern:tree_deciduous");
  });
});

describe("searching the library", () => {
  it("puts a piece named for the search above one only mentioning it", () => {
    expect(first("fridge")).toMatch(/\(fridge\)$/);
    expect(first("Fridge")).toBe(first("fridge"));
    const fridges = filterGroups(groups, "fridge", typeName).flatMap((g) => g.items.map((i) => i.key));
    expect(fridges.indexOf("modern:fridge_freestanding")).toBeLessThan(fridges.indexOf("modern:kitchen_tall"));
    expect(fridges.indexOf("modern:fridge_double")).toBeLessThan(fridges.indexOf("modern:kitchen_tall"));
  });

  it("gives common searches a sensible first hit", () => {
    const want: Record<string, FurnitureType[]> = {
      sofa: ["sofa", "sofa_corner"],
      bed: ["bed", "bed_single"],
      lamp: ["floor_lamp", "table_lamp", "wall_lamp", "ceiling_lamp"],
      tv: ["tv"],
      shower: ["shower"],
      tree: ["tree", "tree_small", "pine"],
      car: ["car"],
    };
    for (const [q, types] of Object.entries(want)) expect([q, first(q)]).toEqual([q, expect.stringMatching(new RegExp(`\\((${types.join("|")})\\)$`))]);
  });

  it("finds a piece by what its choices are called", () => {
    const found = (q: string, words = t) => filterGroups(modernGroups().map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, name: words[i.nameKey!], tags: [kindWords(i.key.slice(7), words)] })) })), q, typeName)[0]?.items[0].key;
    expect(found("quadrant")).toBe("modern:shower_glass");
    // and by the names people know them by
    for (const [q, key] of [["billy", "bookshelf"], ["kallax", "cube_shelf"], ["poäng", "armchair_bentwood"], ["ivar", "shelving_wood"], ["trofast", "toy_shelf"]]) expect([q, found(q)]).toEqual([q, `modern:${key}`]);
    expect(found("cargo bike")).toBe("modern:bicycle");
    expect(found("ultrawide")).toBe("modern:monitor");
    expect(found("Lastenrad", de as Record<string, string>)).toBe("modern:bicycle");
  });

  it("scores its own name, then aliases, then words only somewhere", () => {
    const item = { key: "x", type: "kitchen" as FurnitureType, model: "x", thumb: "", name: "Tall unit", tags: ["pantry, integrated fridge"] };
    expect(searchScore(item, "tall", typeName)).toBeGreaterThan(searchScore(item, "pantry", typeName));
    expect(searchScore(item, "pantry", typeName)).toBeGreaterThan(searchScore(item, "counter", typeName));
    expect(searchScore(item, "counter", typeName)).toBeGreaterThan(searchScore(item, "fridge", typeName));
    // its type is what was searched for: above the same match of another type
    expect(searchScore({ ...item, name: "Unit" }, "kitchen counter", typeName)).toBeGreaterThan(searchScore({ ...item, type: "item", name: "Unit", tags: ["kitchen counter"] }, "kitchen counter", typeName));
    expect(searchScore(item, "sofa", typeName)).toBe(0);
    // every word somewhere
    expect(searchScore(item, "tall fridge", typeName)).toBeGreaterThan(0);
  });
});

describe("search: the plain thing first", () => {
  const items = modernGroups().flatMap((g) => g.items).map((i) => ({ ...i, name: (en as Record<string, string>)[i.nameKey!], tags: [...(i.tags ?? []), kindWords(i.key.slice(7), en as Record<string, string>)] }));
  const first = (q: string) => [...items].map((i) => [searchScore(i, q, (t) => (en as Record<string, string>)[`furniture.${t}`] ?? t), i.name] as const).sort((a, b) => b[0] - a[0])[0][1];
  it.each([["table", "Dining table"], ["bed", "Double bed"], ["fridge", "Fridge, free-standing"], ["sofa", "Sofa"]])("%s → %s", (q, name) => expect(first(q)).toBe(name));
});

describe("the library's groups", () => {
  const groupOf = (kind: string) => modernGroups().find((g) => g.items.some((i) => i.key === `modern:${kind}`))?.id;

  it("keeps kitchen things in the kitchen, TV and sound, pets and the garden apart", () => {
    for (const k of ["kitchen_base", "fridge_freestanding"]) expect(groupOf(k), k).toBe("kitchen");
    for (const k of ["stand_mixer", "air_fryer", "knife_block", "dish_rack", "kettle", "microwave"]) expect(groupOf(k), k).toBe("worktop");
    for (const k of ["tv_wall", "soundbar", "projector_screen", "game_console"]) expect(groupOf(k), k).toBe("media");
    for (const k of ["cat_tree", "aquarium", "dog_house"]) expect(groupOf(k), k).toBe("pets");
    for (const k of ["bbq_gas", "pizza_oven", "sun_lounger"]) expect(groupOf(k), k).toBe("patio");
    for (const k of ["hedge_trimmed", "tree_deciduous", "tree_conifer"]) expect(groupOf(k), k).toBe("landscape");
    for (const k of ["path_paving", "fence_slats", "pergola"]) expect(groupOf(k), k).toBe("grounds");
    for (const k of ["robot_mower", "robot_mower_dock", "wheelbarrow"]) expect(groupOf(k), k).toBe("garden");
    for (const k of ["pool", "trampoline"]) expect(groupOf(k), k).toBe("play");
    // no group so long that one has to search in it
    for (const g of modernGroups()) expect(g.items.length, g.id).toBeLessThan(30);
    expect(groupOf("floor_lamp_arc")).toBe("lamps");
    expect(groupOf("rug")).toBe("decor");
    expect(groupOf("ceiling_fan")).toBe("climate");
  });

  it("names every group in English", () => {
    for (const g of builtinGroups()) expect(t[`furniture.group_${g.id}`], g.id).toBeTruthy();
  });

  it("offers wall cabinets one unit wide", () => {
    const upper = modernGroups().flatMap((g) => g.items).find((i) => i.key === "modern:kitchen_upper");
    expect(upper?.size?.[0]).toBe(0.6);
  });
});

describe("Poly Haven's models in groups", () => {
  const ph = (id: string, categories: string[], tags: string[] = []): PolyhavenAsset => ({ id, name: id.replace(/_/g, " "), categories, tags, dimensions: null, thumbnail: "x" });
  const catalog = [
    ph("ArmChair_01", ["furniture", "seating"], ["couch", "chair"]),
    ph("WoodenTable_01", ["furniture"]),
    ph("vintage_microwave", ["appliances", "electronics"]),
    ph("brass_pan_01", ["props", "containers", "decorative", "dishes"]),
    ph("Barrel_01", ["industrial", "containers"]),
    ph("bleach_bottle", ["props", "containers"]),
    ph("pipe_wrench", ["industrial", "tools"]),
    ph("ceramic_vase_01", ["vases", "containers", "decorative"]),
    ph("mantel_clock_01", ["decorative", "appliances"], ["shelf"]),
    ph("chess_set", ["decorative", "props"]),
    ph("gamepad", ["props"], ["tv", "console"]),
    ph("garden_hose_wall_mounted_01", ["wall decoration", "plants"], ["planter"]),
    ph("root_cluster_01", ["nature", "plants", "ground cover"]),
    ph("potted_plant_01", ["decorative", "plants", "potted plants"]),
    ph("antique_katana_01", ["props"]),
    ph("lightbulb_01", ["lighting"]),
    ph("Television_01", ["props", "electronics"]),
  ];
  const groups = polyhavenGroups(catalog);
  const where = (id: string) => groups.find((g) => g.items.some((i) => i.key === `polyhaven:${id}`))?.id;

  it("goes by a model's name before its tags", () => {
    expect(polyhavenType(catalog[0])).toBe("armchair");
    expect(polyhavenType(catalog[1])).toBe("table");
    expect(polyhavenType(catalog[10])).toBe("item");
    expect(polyhavenType(catalog[16])).toBe("tv");
  });

  it("puts kitchen things in the kitchen and the rest where they belong", () => {
    expect(where("vintage_microwave")).toBe("kitchen");
    expect(where("brass_pan_01")).toBe("kitchen");
    expect(where("Barrel_01")).toBe("storage");
    expect(where("bleach_bottle")).toBe("utility");
    expect(where("pipe_wrench")).toBe("utility");
    expect(where("ceramic_vase_01")).toBe("decoration");
    expect(where("mantel_clock_01")).toBe("decoration");
    expect(where("chess_set")).toBe("hobby");
    expect(where("gamepad")).toBe("hobby");
    expect(where("garden_hose_wall_mounted_01")).toBe("outside");
    expect(where("root_cluster_01")).toBe("outside");
    expect(where("potted_plant_01")).toBe("plants");
    expect(where("antique_katana_01")).toBe("other");
    expect(where("lightbulb_01")).toBe("lighting");
    expect(where("Television_01")).toBe("appliances");
    for (const g of groups) expect(t[`furniture.group_${g.id}`], g.id).toBeTruthy();
  });
});
