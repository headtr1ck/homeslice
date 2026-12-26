import { describe, expect, it } from "vitest";
import { effectAt, effectSeed, visibleStep } from "./effects";
import { lightEffect, lightsLook, type Hass } from "../ha/hass";

describe("light effects", () => {
  it("knows effects by what their names say, whatever the make", () => {
    expect(lightEffect("colorloop")).toBe("rainbow");
    expect(lightEffect("Rainbow")).toBe("rainbow");
    expect(lightEffect("Breathe")).toBe("pulse");
    expect(lightEffect("candle")).toBe("flicker");
    expect(lightEffect("Fire 2012")).toBe("flicker");
    expect(lightEffect("Candle Flicker")).toBe("flicker");
    expect(lightEffect("Strobe")).toBe("strobe");
    expect(lightEffect("Police")).toBe("strobe");
    // none, a solid colour or a name not known: a steady light
    for (const name of ["None", "Solid", "off", "Opal", undefined, 3]) expect(lightEffect(name)).toBeUndefined();
  });

  it("a light's look carries its effect", () => {
    const hass = { states: { "light.a": { entity_id: "light.a", state: "on", attributes: { rgb_color: [255, 0, 0], effect: "colorloop" } }, "light.b": { entity_id: "light.b", state: "on", attributes: {} } } } as unknown as Hass;
    expect(lightsLook(hass, ["light.a"])?.effect).toBe("rainbow");
    expect(lightsLook(hass, ["light.b"])).not.toHaveProperty("effect");
    expect(lightsLook(hass, ["light.b", "light.a"])?.effect).toBe("rainbow");
  });

  it("draws each effect over time", () => {
    const look = { rgb: [255, 180, 110] as [number, number, number], brightness: 1 };
    // a rainbow turns round the hues at the light's own brightness
    const hues = [0, 2, 4, 6].map((t) => effectAt({ ...look, effect: "rainbow" }, t).rgb.join());
    expect(new Set(hues).size).toBe(4);
    expect(Math.max(...effectAt({ ...look, effect: "rainbow" }, 1).rgb)).toBeCloseTo(255);
    // a pulse breathes, never quite out
    const pulse = Array.from({ length: 50 }, (_, i) => effectAt({ ...look, effect: "pulse" }, i * 0.05).brightness);
    expect(Math.min(...pulse)).toBeGreaterThan(0.2);
    expect(Math.max(...pulse)).toBeGreaterThan(0.95);
    // a flicker wanders a little, never far
    const flicker = Array.from({ length: 50 }, (_, i) => effectAt({ ...look, effect: "flicker" }, i * 0.07, 0.3).brightness);
    expect(Math.min(...flicker)).toBeGreaterThan(0.5);
    expect(Math.max(...flicker) - Math.min(...flicker)).toBeGreaterThan(0.1);
    // a strobe flashes
    expect(effectAt({ ...look, effect: "strobe" }, 0).brightness).toBe(1);
    expect(effectAt({ ...look, effect: "strobe" }, 0.25).brightness).toBeLessThan(0.1);
    // no effect: as it is
    expect(effectAt(look, 3)).toBe(look);
  });

  it("gives lamps their own phase", () => {
    expect(effectSeed("light.a")).not.toBe(effectSeed("light.b"));
    expect(effectSeed("light.a")).toBeGreaterThanOrEqual(0);
    expect(effectSeed("light.a")).toBeLessThan(1);
  });
});

describe("movements that repeat", () => {
  it("go as fast as they should, but never so far in one frame that they seem to stand still or turn back", () => {
    expect(visibleStep(0.1, 1)).toBe(0.1);
    // (a whole period would look like no movement, more than half of one like the other way)
    for (const step of [0.5, 0.9, 1, 7]) expect(visibleStep(step, 1)).toBe(0.4);
  });
});
