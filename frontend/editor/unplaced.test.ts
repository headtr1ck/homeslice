import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/hass";
import type { HouseInput, RoomInput } from "../model/types";
import { unplacedDevices } from "./unplaced";

const hass = (() => {
  const h = { states: {}, entities: {}, devices: {} } as unknown as Required<Pick<Hass, "states" | "entities" | "devices">>;
  const add = (id: string, name: string, entities: Record<string, Record<string, unknown>>, extra: object = {}) => {
    h.devices[id] = { id, name, area_id: "kitchen", ...extra };
    for (const [e, { category, ...attributes }] of Object.entries(entities)) {
      h.entities[e] = { entity_id: e, device_id: id, ...(category ? { entity_category: String(category) } : {}) };
      h.states[e] = { entity_id: e, state: "on", attributes };
    }
  };
  const mac = { connections: [["mac", "aa:bb:cc:dd:ee:01"]] };
  add("plug", "Dishwasher plug", { "sensor.plug_rssi": { category: "diagnostic" }, "sensor.plug_power": { device_class: "power" }, "switch.plug": {} }, mac);
  add("plug_unifi", "shelly-1234", { "device_tracker.shelly_1234": {} }, mac);
  add("relay", "Relay", { "switch.relay": {} });
  add("motion", "Motion", { "sensor.motion_temperature": { device_class: "temperature" }, "binary_sensor.motion": { device_class: "motion" } });
  add("lamp", "Lamp", { "light.lamp": {} });
  add("weather", "Weather", { "sensor.weather": {} }, { entry_type: "service" });
  add("elsewhere", "Elsewhere", { "switch.elsewhere": {} }, { area_id: "hall" });
  add("contact", "Window contact", { "binary_sensor.contact": { device_class: "window" } });
  return h as unknown as Hass;
})();
const house = (room: Partial<RoomInput> = {}, level: object = {}) => {
  const r = { id: "kitchen", area_id: "kitchen", rect: [0, 0, 4, 4], ...room } as RoomInput;
  return [{ version: 1, id: "h", name: "H", levels: [{ id: "g", rooms: [r], ...level }] } as unknown as HouseInput, r] as const;
};
const names = (room?: Partial<RoomInput>, level?: object) => unplacedDevices(hass, ...house(room, level)).map((d) => d.name);

describe("devices without a place on the plan", () => {
  it("lists each physical device of the area once, with the piece it is where that is clear", () => {
    expect(unplacedDevices(hass, ...house())).toEqual([
      { entity: "switch.plug", name: "Dishwasher plug", kind: "smart_plug" },
      { entity: "binary_sensor.motion", name: "Motion", kind: "motion_sensor" },
      { entity: "switch.relay", name: "Relay", kind: undefined },
      { entity: "binary_sensor.contact", name: "Window contact", kind: "contact_sensor" },
    ]);
  });
  it("leaves out those with a place, whichever of their entities is linked", () => {
    expect(names({ furniture: [{ type: "item", at: [1, 1], entity: "sensor.plug_power" }], devices: [{ entity: "switch.relay", at: [1, 1] }] })).toEqual(["Motion", "Window contact"]);
    expect(names({}, { openings: [{ room: "kitchen", side: "north", at: 1, contact: "binary_sensor.contact" }] })).not.toContain("Window contact");
    // a light left out of the house has none
    expect(names({ lights: [{ entity: "light.lamp", hidden: true }] })).toContain("Lamp");
  });
});
