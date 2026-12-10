import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/hass";
import type { HouseInput } from "../model/types";
import { applyAll, checklist } from "./checklist";

const model = (): HouseInput => ({
  schema: 2,
  id: "t",
  outline: { rect: [0, 0, 10, 8] },
  levels: [
    {
      id: "g",
      floor_id: "ground",
      rooms: [{ id: "living", area_id: "living", rect: [0, 0, 10, 8] }],
      openings: [
        { room: "living", side: "south", at: 1, width: 2 },
        { room: "living", side: "west", at: 2, width: 1 },
        { room: "living", side: "north", at: 4, width: 1, type: "door" },
      ],
    },
  ],
});

const state = (entity_id: string, device_class: string, friendly_name: string) => ({ entity_id, state: "open", attributes: { device_class, friendly_name } });
const hass = {
  areas: { living: { area_id: "living", name: "Living", floor_id: "ground" }, office: { area_id: "office", name: "Office", floor_id: "ground" } },
  entities: {
    "cover.living_west": { entity_id: "cover.living_west", area_id: "living" },
    "cover.living_south": { entity_id: "cover.living_south", area_id: "living" },
    "binary_sensor.front_door": { entity_id: "binary_sensor.front_door", area_id: "living" },
    "cover.loose": { entity_id: "cover.loose", area_id: null },
    "binary_sensor.fridge_door": { entity_id: "binary_sensor.fridge_door", area_id: "living" },
    "cover.living_east": { entity_id: "cover.living_east", area_id: "living" },
  },
  states: {
    "cover.living_west": state("cover.living_west", "blind", "Living West"),
    "cover.living_south": state("cover.living_south", "shutter", "Living Süd"),
    "binary_sensor.front_door": state("binary_sensor.front_door", "door", "Front door"),
    "cover.loose": state("cover.loose", "blind", "Somewhere"),
    "binary_sensor.fridge_door": state("binary_sensor.fridge_door", "door", "Fridge door"),
    "cover.living_east": state("cover.living_east", "blind", "Living East"),
  },
} as unknown as Hass;

describe("checklist", () => {
  const areas = () => [
    { area_id: "living", name: "Living" },
    { area_id: "office", name: "Office" },
  ];
  it("finds areas without a room and links blinds and contacts to the right windows", () => {
    const items = checklist(model(), hass, areas);
    expect(items.find((i) => i.kind === "area")).toMatchObject({ level: "g", area: "office" });
    const west = items.find((i) => i.kind === "cover" && i.entity === "cover.living_west");
    const south = items.find((i) => i.kind === "cover" && i.entity === "cover.living_south");
    const door = items.find((i) => i.kind === "contact");
    expect(west && "target" in west && west.target?.side).toBe("west");
    expect(south && "target" in south && south.target?.side).toBe("south");
    expect(door && "target" in door && door.target?.side).toBe("north");
    // appliances' doors aren't listed; a blind named for a side without a free window there gets no guess
    expect(items.some((i) => "entity" in i && i.entity === "binary_sensor.fridge_door")).toBe(false);
    expect(items.find((i) => "entity" in i && i.entity === "cover.living_east")).not.toHaveProperty("target");
    // a blind in no area: listed, but nothing to suggest
    expect(items.find((i) => i.kind === "cover" && i.entity === "cover.loose")).toMatchObject({ kind: "cover", entity: "cover.loose" });
    const fixed = applyAll(model(), items);
    expect(fixed.levels[0].openings!.map((o) => [o.cover, o.contact])).toEqual([
      ["cover.living_south", undefined],
      ["cover.living_west", undefined],
      [undefined, "binary_sensor.front_door"],
    ]);
    // once linked, they are off the list
    expect(checklist(fixed, hass, areas).filter((i) => i.kind === "cover" || i.kind === "contact").map((i) => "entity" in i && i.entity)).toEqual(["cover.loose", "cover.living_east"]);
  });
  it("counts inside blinds and roof windows as linked", () => {
    const m = model();
    m.levels[0].openings![0].blind = "cover.living_south";
    m.roof = { windows: [{ side: "south", at: 2, cover: "cover.living_west", contact: "binary_sensor.front_door" }] };
    const linked = checklist(m, hass, areas).filter((i) => "entity" in i).map((i) => "entity" in i && i.entity);
    expect(linked).toEqual(["cover.loose", "cover.living_east"]);
  });
  it("counts areas on no floor too (a Home Assistant without floors)", () => {
    const bare = {
      areas: {
        living: { area_id: "living", name: "Living Room", floor_id: null },
        bedroom: { area_id: "bedroom", name: "Bedroom", floor_id: null },
      },
      entities: {},
      states: {},
    } as unknown as Hass;
    const m: HouseInput = { schema: 2, id: "t", outline: "auto", levels: [{ id: "ground", rooms: [{ id: "living", area_id: "living", rect: [0, 0, 5, 4] }] }] };
    // the level has no floor: its areas are those on none
    expect(checklist(m, bare, () => []).filter((i) => i.kind === "area")).toEqual([{ kind: "area", level: "ground", area: "bedroom", name: "Bedroom" }]);
    m.levels[0].rooms.push({ id: "bedroom", area_id: "bedroom", rect: [5, 0, 4, 4] });
    expect(checklist(m, bare, () => []).filter((i) => i.kind === "area")).toEqual([]);
  });
  it("suggests a window's tilt sensor from its contact's device, not as a contact of its own", () => {
    const m = model();
    m.levels[0].openings![1].contact = "binary_sensor.west_window";
    const h = {
      ...hass,
      entities: {
        ...hass.entities,
        "binary_sensor.west_window": { entity_id: "binary_sensor.west_window", area_id: "living", device_id: "w1" },
        "binary_sensor.west_window_tilt": { entity_id: "binary_sensor.west_window_tilt", area_id: "living", device_id: "w1" },
      },
      states: {
        ...hass.states,
        "binary_sensor.west_window": state("binary_sensor.west_window", "window", "West window"),
        "binary_sensor.west_window_tilt": state("binary_sensor.west_window_tilt", "window", "West window tilted"),
      },
    } as unknown as Hass;
    const items = checklist(m, h, areas);
    const tilt = items.find((i) => i.kind === "tilt");
    expect(tilt && "target" in tilt && tilt.entity === "binary_sensor.west_window_tilt" && tilt.target?.side).toBe("west");
    expect(items.some((i) => i.kind === "contact" && i.entity === "binary_sensor.west_window_tilt")).toBe(false);
    expect(applyAll(m, items).levels[0].openings![1].tilt).toBe("binary_sensor.west_window_tilt");
    // linked: no more suggestion
    m.levels[0].openings![1].tilt = "binary_sensor.west_window_tilt";
    expect(checklist(m, h, areas).some((i) => i.kind === "tilt")).toBe(false);
  });

  it("a house with sections: the rooms none of them shows", () => {
    const m = model();
    m.levels[0].rooms = [
      { id: "living", area_id: "living", rect: [0, 0, 10, 4] },
      { id: "office", area_id: "office", rect: [0, 4, 10, 4] },
    ];
    expect(checklist(m, hass, () => []).filter((i) => i.kind === "section")).toEqual([]);
    m.sections = [{ id: "cut", line: [[-1, 2], [11, 2]], look: "north" }];
    expect(checklist(m, hass, () => []).filter((i) => i.kind === "section")).toEqual([{ kind: "section", level: "g", rooms: ["office"] }]);
  });
});
