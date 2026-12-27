import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stepBlend, absoluteHumidity, roomHeating, roomReading, climateHint, hardAlerts, areaEntities, areaLight, areaPopup, roomValues, measures, areaSensors, contactOpen, coverFeatures, coverOpen, daylight, HEATMAP_STEPS, stepColor, windowState, type Hass } from "./hass";

const fixture = JSON.parse(readFileSync("dev/fixtures/demo-hass.json", "utf8"));
const hass = (): Hass => ({ ...fixture, callWS: async () => null, callService: async () => null });

describe("HA helpers", () => {
  it("finds area entities directly and through devices, skipping hidden and diagnostic ones", () => {
    const h = hass();
    expect(areaEntities(h, "kitchen", "light")).toEqual(["light.kitchen"]);
    expect(areaEntities(h, "living_room", "light")).toEqual(["light.living_room", "light.reading_lamp"]);
    expect(areaEntities(h, "bedroom", "sensor")).toEqual(["sensor.bedroom_temperature"]);
  });

  it("combines an area's lights", () => {
    const h = hass();
    expect(areaLight(h, "kitchen")).toBeNull();
    expect(areaLight(h, "living_room")).toEqual({ rgb: [255, 180, 110], brightness: 200 / 255 });
  });

  it("tells a tilted window from an open one", () => {
    const state = (states: Record<string, { state: string; attributes?: Record<string, unknown> }>) =>
      ({ ...hass(), states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, { entity_id: id, attributes: {}, ...s }])) }) as Hass;
    // a contact alone: open, but whether tilted isn't known
    expect(windowState(state({ "binary_sensor.w": { state: "on" } }), "binary_sensor.w")).toEqual({ state: "open", known: false });
    // with a tilt sensor: tilted wins (many report the contact open while tilted), else open or closed
    const h = state({ "binary_sensor.w": { state: "on" }, "binary_sensor.t": { state: "on" }, "binary_sensor.c": { state: "off" }, "binary_sensor.n": { state: "off" } });
    expect(windowState(h, "binary_sensor.w", "binary_sensor.t")).toEqual({ state: "tilted", known: true });
    expect(windowState(h, "binary_sensor.w", "binary_sensor.n")).toEqual({ state: "open", known: true });
    expect(windowState(h, "binary_sensor.c", "binary_sensor.n")).toEqual({ state: "closed", known: true });
    // a sensor with its own words
    const words = state({ "sensor.w": { state: "tilted" }, "sensor.v": { state: "open" }, "sensor.x": { state: "closed" } });
    expect(windowState(words, "sensor.w").state).toBe("tilted");
    expect(windowState(words, "sensor.v")).toEqual({ state: "open", known: true });
    expect(contactOpen(words, "sensor.w") && contactOpen(words, "sensor.v") && !contactOpen(words, "sensor.x")).toBe(true);
    // a motorised window: its position and its tilt
    const motor = state({
      "cover.a": { state: "open", attributes: { device_class: "window", current_position: 40, current_tilt_position: 0 } },
      "cover.b": { state: "closed", attributes: { device_class: "window", current_position: 0, current_tilt_position: 100 } },
      "cover.c": { state: "closed", attributes: { device_class: "window", current_position: 0 } },
    });
    expect(windowState(motor, "cover.a")).toEqual({ state: "open", known: true, amount: 0.4 });
    expect(windowState(motor, "cover.b")).toEqual({ state: "tilted", known: true, amount: 1 });
    expect(windowState(motor, "cover.c").state).toBe("closed");
    expect(contactOpen(motor, "cover.b")).toBe(true);
  });

  it("offers a cover's tilt where it has one", () => {
    const h = hass();
    const with_ = (f: number) => ({ ...h, states: { ...h.states, "cover.x": { entity_id: "cover.x", state: "open", attributes: { supported_features: f } } } }) as Hass;
    expect(coverFeatures(with_(15), "cover.x")).toEqual([{ type: "cover-open-close" }]);
    expect(coverFeatures(with_(15 | 16 | 32), "cover.x")).toEqual([{ type: "cover-open-close" }, { type: "cover-tilt" }]);
    expect(coverFeatures(with_(255), "cover.x")).toEqual([{ type: "cover-open-close" }, { type: "cover-tilt-position" }]);
  });

  it("reads cover positions", () => {
    const h = hass();
    expect(coverOpen(h, "cover.kitchen")).toBe(0.5);
    expect(coverOpen(h, "cover.bedroom")).toBe(0);
    expect(coverOpen(h, "cover.missing")).toBeNull();
  });

  it("uses the area's temperature sensor, else the first one in the area", () => {
    const h = hass();
    expect(roomValues(h, { areaId: "living_room" }, ["temperature"])[0].text).toBe("21.4 °C");
    expect(roomValues(h, { areaId: "bedroom" }, ["temperature"])[0].text).toBe("19.2 °C");
    expect(roomValues(h, { areaId: "hall" }, ["temperature"])).toEqual([]);
  });

  it("reads presence and alarms of an area", () => {
    const h = hass();
    expect(areaSensors(h, "kitchen")).toEqual({ presence: true, alerts: [] });
    expect(areaSensors(h, "kids_room")).toEqual({ presence: false, alerts: [] });
    h.states = { ...h.states, "binary_sensor.kids_room_leak": { ...h.states["binary_sensor.kids_room_leak"], state: "on" } };
    expect(areaSensors(h, "kids_room")).toEqual({ presence: false, alerts: ["moisture"] });
  });

  it("groups popup cards like HA's area views", () => {
    const sections = areaPopup(hass(), "living_room");
    expect(sections.map((s) => s.title)).toEqual(["lights", "covers", "climate", "media", "sensors"]);
    expect(sections[0].cards).toEqual([
      { type: "tile", entity: "light.living_room", features: [{ type: "light-brightness" }] },
      { type: "tile", entity: "light.reading_lamp", features: [{ type: "light-brightness" }] },
    ]);
  });
});

describe("room popup", () => {
  it("adds cameras, scenes and air quality, also for entities placed in the room but in no area", () => {
    const h = hass();
    h.states = {
      ...h.states,
      "camera.terrace": { entity_id: "camera.terrace", state: "idle", attributes: {} },
      "scene.movie": { entity_id: "scene.movie", state: "unknown", attributes: {} },
      "sensor.pm": { entity_id: "sensor.pm", state: "8", attributes: { device_class: "pm25" } },
      "sensor.energy": { entity_id: "sensor.energy", state: "8", attributes: { device_class: "energy" } },
    } as Hass["states"];
    const sections = areaPopup(h, undefined, ["camera.terrace", "scene.movie", "sensor.pm", "sensor.energy"]);
    expect(sections.map((s) => s.title)).toEqual(["cameras", "scenes", "sensors"]);
    expect(sections[0].cards[0]).toMatchObject({ type: "picture-entity", entity: "camera.terrace" });
    expect(sections[2].cards).toEqual([{ type: "tile", entity: "sensor.pm" }]);
  });
});

describe("room values", () => {
  it("writes readings with their units and colours the ones outside the comfortable range", () => {
    expect(roomValues(hass(), { areaId: "living_room" }, ["temperature", "humidity", "carbon_dioxide", "pm25"])).toEqual([
      { kind: "temperature", text: "21.4 °C", color: null },
      { kind: "humidity", text: "48%", color: null },
      { kind: "carbon_dioxide", text: "1240 ppm", color: "#f0a33c" },
    ]);
  });

  it("takes the card's own steps", () => {
    const [co2] = roomValues(hass(), { areaId: "living_room" }, ["carbon_dioxide"], { carbon_dioxide: [{ value: 1200, color: "red" }] });
    expect(co2.color).toBe("red");
  });
});

describe("inverted covers", () => {
  const hass = { states: { "cover.a": { entity_id: "cover.a", state: "open", attributes: { current_position: 70 } } } } as unknown as Hass;
  it("reads the position the other way round", () => {
    expect(coverOpen(hass, "cover.a")).toBeCloseTo(0.7);
    expect(coverOpen(hass, "cover.a", true)).toBeCloseTo(0.3);
  });
});

describe("daylight from lux", () => {
  it("is 0 in the dark, 1 from 300 lx, on a log scale", () => {
    expect(daylight(0)).toBe(0);
    expect(daylight(300)).toBeCloseTo(1);
    expect(daylight(5000)).toBe(1);
    expect(daylight(17)).toBeCloseTo(0.5, 1);
  });
});

describe("heatmap steps", () => {
  it("colours cold, comfortable and hot rooms", () => {
    expect(stepColor(15, HEATMAP_STEPS.temperature)).toBe("#3d7be0");
    expect(stepColor(21, HEATMAP_STEPS.temperature)).toBeNull();
    expect(stepColor(25, HEATMAP_STEPS.temperature)).toBe("#f0a33c");
    expect(stepColor(1600, HEATMAP_STEPS.carbon_dioxide)).toBe("#e8483c");
  });

  it("reads a thermostat's own measurement when the area has no sensor", () => {
    const h = hass();
    const states = { ...h.states };
    delete states["sensor.living_room_temperature"];
    const areas = { ...h.areas, living_room: { ...h.areas!.living_room, temperature_entity_id: null } };
    const without = { ...h, states, areas };
    expect(roomReading(without, { areaId: "living_room" }, "temperature")).toBe(21.4);
    expect(roomValues(without, { areaId: "living_room" }, ["temperature"])[0].text).toBe("21.4 °C");
  });

  it("a room's own sensor counts instead of its area's, `none` for nothing, and says what is measured", () => {
    const h = hass();
    const own = { areaId: "living_room", sensors: { temperature: "sensor.bedroom_temperature", humidity: null } };
    expect(roomReading(h, own, "temperature")).toBe(19.2);
    expect(roomReading(h, own, "humidity")).toBeNull();
    // without an area too; a sensor that is gone reads nothing, not the thermostat's value
    expect(roomReading(h, { sensors: { temperature: "sensor.bedroom_temperature" } }, "temperature")).toBe(19.2);
    expect(roomReading(h, { areaId: "living_room", sensors: { temperature: "sensor.gone" } }, "temperature")).toBeNull();
    expect(["temperature", "humidity", "carbon_dioxide", "pm25"].filter((k) => measures(h, own, k))).toEqual(["temperature", "carbon_dioxide"]);
    expect(measures(h, {}, "temperature")).toBe(false);
  });

  it("hints to air a humid room when the air outside is drier, and warns of mould", () => {
    const h = hass();
    const humid = (rh: string) => ({ ...h, states: { ...h.states, "sensor.living_room_humidity": { ...h.states["sensor.living_room_humidity"], state: rh } } });
    expect(climateHint(humid("48"), { areaId: "living_room" }, null)).toBeNull();
    expect(climateHint(humid("64"), { areaId: "living_room" }, null)).toBe("air");
    // a cold winter day holds little water: airing helps
    expect(climateHint(humid("64"), { areaId: "living_room" }, { temperature: 2, humidity: 90 })).toBe("air");
    // a muggy summer day holds more than the room: airing doesn't
    expect(climateHint(humid("64"), { areaId: "living_room" }, { temperature: 28, humidity: 70 })).toBeNull();
    // outside at 17 °C it is damper than in here at 20 °C (assumed), drier than at the 21.4 °C measured
    expect(climateHint(humid("60"), { areaId: "living_room" }, { temperature: 17, humidity: 67 })).toBe("air");
    expect(climateHint(humid("60"), { areaId: "living_room", sensors: { temperature: null } }, { temperature: 17, humidity: 67 })).toBeNull();
    expect(climateHint(humid("74"), { areaId: "living_room" }, { temperature: 28, humidity: 70 })).toBe("mould");
    expect(absoluteHumidity(20, 50)).toBeCloseTo(8.6, 1);
    expect(hardAlerts(["rain", "air", "smoke", "mould"])).toEqual(["smoke"]);
  });

  it("shades step colours into each other for a smooth heatmap", () => {
    const t = HEATMAP_STEPS.temperature;
    // well inside a step: its colour; comfortable: see-through
    expect(stepBlend(19, t)).toEqual([0x6f, 0xb7, 0xe8, 1]);
    expect(stepBlend(22, t)[3]).toBe(0);
    // at the 20 °C step: half-way faded out of the cool blue
    const edge = stepBlend(20, t);
    expect(edge.slice(0, 3)).toEqual([0x6f, 0xb7, 0xe8]);
    expect(edge[3]).toBeCloseTo(0.5);
  });
});

describe("a room's heating", () => {
  const heat = (...climates: [string, Record<string, unknown>?][]) => {
    const ids = climates.map((_, i) => `climate.t${i}`);
    return roomHeating(
      {
        states: Object.fromEntries(climates.map(([state, attributes = {}], i) => [ids[i], { entity_id: ids[i], state, attributes }])),
        entities: Object.fromEntries(ids.map((entity_id) => [entity_id, { entity_id, area_id: "bath" }])),
      } as unknown as Hass,
      "bath",
    );
  };
  it("is what the thermostats do, one heating is enough", () => {
    expect(heat()).toBeNull();
    expect(heat(["heat", { hvac_action: "idle" }], ["heat", { hvac_action: "heating" }])).toBe("heating");
    expect(heat(["heat", { hvac_action: "preheating" }])).toBe("heating");
    expect(heat(["cool", { hvac_action: "cooling" }])).toBe("cooling");
    expect(heat(["off"], ["heat", { hvac_action: "idle" }])).toBe("idle");
  });
  it("goes by the temperatures of one that doesn't say, and tells when none answers", () => {
    expect(heat(["heat", { current_temperature: 19, temperature: 21 }])).toBe("heating");
    expect(heat(["heat", { current_temperature: 22, temperature: 21 }])).toBe("idle");
    expect(heat(["unavailable"], ["unknown"])).toBe("unavailable");
    expect(heat(["unavailable"], ["off"])).toBe("idle");
  });
});
