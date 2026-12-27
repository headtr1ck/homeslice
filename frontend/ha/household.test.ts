import { describe, expect, it } from "vitest";
import type { Hass } from "./hass";
import { pieceBadge, readsPower } from "./household";

const hass = (states: Record<string, { state: string; attributes?: Record<string, unknown> }>) =>
  ({ states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, { entity_id: id, attributes: {}, ...s }])) }) as unknown as Hass;

describe("piece notes", () => {
  it("bins: pickup today (urgent) and tomorrow, nothing later", () => {
    const h = hass({
      "sensor.bio": { state: "0", attributes: { unit_of_measurement: "d", device_class: "duration" } },
      "sensor.paper": { state: "1", attributes: { unit_of_measurement: "d" } },
      "sensor.rest": { state: "Rest", attributes: { daysTo: 6 } },
    });
    expect(pieceBadge(h, "sensor.bio")).toMatchObject({ key: "pickup_today", urgent: true });
    expect(pieceBadge(h, "sensor.paper")).toMatchObject({ key: "pickup_tomorrow", urgent: false });
    expect(pieceBadge(h, "sensor.rest")).toBeNull();
  });

  it("plants: what is off, thirsty is urgent", () => {
    const h = hass({
      "plant.a": { state: "problem", attributes: { moisture_status: "Low", temperature_status: "ok" } },
      "plant.b": { state: "problem", attributes: { moisture_status: "High" } },
      "plant.c": { state: "ok", attributes: { moisture_status: "ok" } },
    });
    expect(pieceBadge(h, "plant.a")).toMatchObject({ icon: "mdi:water-alert", vars: { what: "moisture low" }, urgent: true });
    expect(pieceBadge(h, "plant.b")).toMatchObject({ vars: { what: "moisture high" }, urgent: false });
    expect(pieceBadge(h, "plant.c")).toBeNull();
  });

  it("appliances: time left; mailboxes: post", () => {
    const h = hass({
      "sensor.washer_left": { state: "75", attributes: { unit_of_measurement: "min", device_class: "duration" } },
      "sensor.dryer_left": { state: "0", attributes: { unit_of_measurement: "min", device_class: "duration" } },
      "binary_sensor.mailbox": { state: "on" },
      "binary_sensor.door": { state: "on" },
    });
    expect(pieceBadge(h, "sensor.washer_left")).toMatchObject({ key: "time_left", vars: { time: "1 h 15 min" } });
    expect(pieceBadge(h, "sensor.dryer_left")).toBeNull();
    expect(pieceBadge(h, "binary_sensor.mailbox", ["mailbox"])).toMatchObject({ key: "post" });
    expect(pieceBadge(h, "binary_sensor.door", [])).toBeNull();
  });

  it("appliances that say when they are done: the time until then", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    const h = hass({
      "sensor.dishwasher_done": { state: "2026-12-11T12:42:20+00:00", attributes: { device_class: "timestamp" } },
      "sensor.oven_done": { state: "2026-12-11T14:05:00+00:00", attributes: { device_class: "timestamp" } },
      "sensor.washer_done": { state: "2026-12-11T11:30:00+00:00", attributes: { device_class: "timestamp" } },
      "sensor.next_service": { state: "2027-03-01T00:00:00+00:00", attributes: { device_class: "timestamp" } },
    });
    expect(pieceBadge(h, "sensor.dishwasher_done", [], now)).toMatchObject({ key: "time_left", vars: { time: "42 min" } });
    expect(pieceBadge(h, "sensor.oven_done", [], now)).toMatchObject({ vars: { time: "2 h 5 min" } });
    // done already, or a date far off (not a programme): nothing
    expect(pieceBadge(h, "sensor.washer_done", [], now)).toBeNull();
    expect(pieceBadge(h, "sensor.next_service", [], now)).toBeNull();
  });

  it("tells power and energy from other readings, by class or unit", () => {
    const h = hass({
      "sensor.plug": { state: "12", attributes: { unit_of_measurement: "W" } },
      "sensor.meter": { state: "3", attributes: { unit_of_measurement: "kWh" } },
      "sensor.classed": { state: "3", attributes: { device_class: "power", unit_of_measurement: "BTU/h" } },
      "sensor.battery": { state: "80", attributes: { device_class: "battery", unit_of_measurement: "%" } },
      "sensor.light": { state: "8", attributes: { unit_of_measurement: "W/m²" } },
      "sensor.left": { state: "2", attributes: { unit_of_measurement: "h" } },
    });
    expect(Object.keys(h.states).filter((id) => readsPower(h, id))).toEqual(["sensor.plug", "sensor.meter", "sensor.classed"]);
    expect(readsPower(h, "sensor.gone")).toBe(false);
  });
});
