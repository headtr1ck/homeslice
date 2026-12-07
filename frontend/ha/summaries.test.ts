import { describe, expect, it } from "vitest";
import type { Hass } from "./hass";
import { isActive, stateColor, stateIcon, summaryBadges, summaryOver, summaryShown, wordFor, type SummaryRoom, type SummaryTexts } from "./summaries";

const s = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({ entity_id, state, attributes });
const hass = {
  states: Object.fromEntries(
    [
      s("light.kitchen", "on", { brightness: 153, friendly_name: "Kitchen" }),
      s("light.counter", "off", { friendly_name: "Counter" }),
      s("light.hall", "off", { friendly_name: "Hall" }),
      s("lock.front", "unlocked", { friendly_name: "Front door" }),
      s("lock.back", "locked", { friendly_name: "Back door" }),
      s("cover.kitchen", "open", { current_position: 40, friendly_name: "Kitchen blind", device_class: "blind" }),
      s("binary_sensor.kitchen_window", "on", { device_class: "window", friendly_name: "Kitchen window" }),
      s("binary_sensor.hall_motion", "off", { device_class: "motion" }),
      s("switch.gone", "unavailable"),
    ].map((x) => [x.entity_id, x]),
  ),
  entities: {
    "lock.front": { entity_id: "lock.front", area_id: "hall" },
    "lock.back": { entity_id: "lock.back", area_id: "kitchen" },
    "cover.kitchen": { entity_id: "cover.kitchen", area_id: "kitchen" },
    "binary_sensor.kitchen_window": { entity_id: "binary_sensor.kitchen_window", area_id: "kitchen" },
  },
} as unknown as Hass;

const texts: SummaryTexts = {
  on: "On",
  off: "Off",
  count: (word, n) => `${n} ${word}`,
  none: (word) => ({ on: "All off", open: "All closed", unlocked: "All locked" })[word],
  typeName: (d) => ({ light: "Lights", lock: "Locks" })[d],
  formatState: (x) => x.state,
};

const rooms: SummaryRoom[] = [
  { key: "g/kitchen", name: "Kitchen", areaId: "kitchen", lights: ["light.kitchen", "light.counter"] },
  { key: "g/hall", name: "Hall", areaId: "hall", lights: ["light.hall"] },
  { key: "g/store", name: "Store", areaId: "store", lights: [] },
];

describe("summaries", () => {
  it("lights: a badge per room with lights, its brightest light's brightness or off", () => {
    const badges = summaryBadges(hass, { type: "light" }, rooms, texts);
    expect(badges.map((b) => [b.name, b.state, b.active, b.icon])).toEqual([
      ["Kitchen", "60 %", true, "mdi:lightbulb"],
      ["Hall", "Off", false, "mdi:lightbulb-outline"],
    ]);
    expect(badges[0].entities).toEqual(["light.kitchen", "light.counter"]);
    // the bulb says on or off: the badge shows just the room's name
    expect(badges.every((b) => !b.showState)).toBe(true);
    expect(badges[0].room).toBe("g/kitchen");
    expect(badges[0].color).toContain("--state-light-active-color");
    expect(badges[1].color).toContain("--state-inactive-color");
  });

  it("lights are the default type, per room by default", () => {
    expect(summaryBadges(hass, {}, rooms, texts).map((b) => b.name)).toEqual(["Kitchen", "Hall"]);
  });

  it("a type's entities come from the rooms' areas; each entity once, as HA shows it", () => {
    const badges = summaryBadges(hass, { type: "lock" }, rooms, texts);
    expect(badges.map((b) => [b.key, b.name, b.state, b.active])).toEqual([
      ["lock.back", "Back door", "locked", false],
      ["lock.front", "Front door", "unlocked", true],
    ]);
    expect(badges.every((b) => !b.showState)).toBe(true);
    // a locked lock is green, like Home Assistant shows it
    expect(badges[0].color).toContain("--state-lock-locked-color");
    expect(badges[1].color).toContain("--state-lock-unlocked-color");
  });

  it("count: one badge with how many are active, in the word that fits", () => {
    expect(summaryBadges(hass, { type: "light", show: "count" }, rooms, texts)).toMatchObject([{ name: "Lights", state: "60 %", active: true }]);
    expect(summaryBadges(hass, { type: "lock", show: "count" }, rooms, texts)).toMatchObject([{ name: "Locks", state: "1 unlocked", icon: "mdi:lock-open-variant" }]);
    expect(summaryBadges(hass, { type: "cover", show: "count", name: "Blinds" }, rooms, texts)).toMatchObject([{ name: "Blinds", state: "1 open" }]);
    expect(summaryBadges(hass, { type: "lock", show: "count" }, rooms, texts)[0].showState).toBe(true);
    // a reading says more than its icon
    expect(summaryBadges({ ...hass, states: { ...hass.states, "sensor.t": s("sensor.t", "21.5") } } as unknown as Hass, { entities: ["sensor.t"] }, rooms, texts)[0].showState).toBe(true);
    // nothing of the type: no badge
    expect(summaryBadges(hass, { type: "fan", show: "count" }, rooms, texts)).toEqual([]);
  });

  it("own entities: as listed, or narrowing a type's", () => {
    expect(summaryBadges(hass, { entities: ["lock.front", "switch.missing"] }, rooms, texts).map((b) => b.key)).toEqual(["lock.front"]);
    expect(summaryBadges(hass, { type: "light", entities: ["light.counter"] }, rooms, texts).map((b) => [b.name, b.entities])).toEqual([["Kitchen", ["light.counter"]]]);
  });

  it("rooms with other types count their area's entities", () => {
    const badges = summaryBadges(hass, { type: "binary_sensor", show: "rooms" }, rooms, texts);
    expect(badges.map((b) => [b.name, b.state, b.icon])).toEqual([["Kitchen", "1 open", "mdi:window-open-variant"]]);
  });

  it("what counts as active, and its word", () => {
    expect(isActive(hass, "cover.kitchen")).toBe(true);
    expect(isActive(hass, "lock.back")).toBe(false);
    expect(isActive(hass, "switch.gone")).toBe(false);
    expect(wordFor(hass, ["lock.front", "lock.back"])).toBe("unlocked");
    expect(wordFor(hass, ["cover.kitchen", "binary_sensor.kitchen_window"])).toBe("open");
    expect(wordFor(hass, ["binary_sensor.kitchen_window", "binary_sensor.hall_motion"])).toBe("on");
  });

  it("icons and colours follow the state; an own icon wins", () => {
    expect(stateIcon(hass, "binary_sensor.hall_motion")).toBe("mdi:motion-sensor-off");
    expect(stateIcon(hass, "cover.kitchen")).toBe("mdi:blinds-horizontal");
    expect(stateIcon({ states: { "light.x": s("light.x", "on", { icon: "mdi:ceiling-light" }) } } as unknown as Hass, "light.x")).toBe("mdi:ceiling-light");
    expect(stateColor(hass, ["light.hall", "light.kitchen"])).toContain("--state-light-active-color");
    // a reading is never "on"; a thermostat is coloured by what it does
    const more = { ...hass, states: { ...hass.states, "sensor.t": s("sensor.t", "21.5", { device_class: "temperature" }), "climate.c": s("climate.c", "cool") } } as unknown as Hass;
    expect(isActive(more, "sensor.t")).toBe(false);
    expect(stateColor(more, ["sensor.t"])).toContain("--state-icon-color");
    expect(stateColor(more, ["climate.c"])).toContain("--state-climate-cool-color");
  });

  it("where a summary shows: its floors, over the house or below it", () => {
    expect(summaryShown({}, null)).toBe(true);
    expect(summaryShown({ levels: ["overview"] }, null)).toBe(true);
    expect(summaryShown({ levels: ["overview"] }, "ground")).toBe(false);
    expect(summaryShown({ levels: ["ground"] }, "ground")).toBe(true);
    expect(summaryOver({})).toBe(false);
    expect(summaryOver({ bottom: "3%" })).toBe(true);
  });
});
