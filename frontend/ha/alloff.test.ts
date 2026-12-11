import { describe, expect, it } from "vitest";
import { allOff } from "./alloff";
import type { Hass } from "./hass";

const hass = (states: Record<string, { state: string; attributes?: Record<string, unknown> }>) =>
  ({ states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, { entity_id: id, attributes: {}, ...s }])) }) as unknown as Hass;

describe("everything off", () => {
  const h = hass({
    "light.warm": { state: "on", attributes: { color_mode: "color_temp", brightness: 120, color_temp_kelvin: 2700, rgb_color: [255, 200, 150] } },
    "light.party": { state: "on", attributes: { color_mode: "hs", brightness: 255, rgb_color: [255, 0, 120] } },
    "light.relay": { state: "on", attributes: { color_mode: "onoff" } },
    "light.off": { state: "off" },
    "switch.lamp": { state: "on" },
    "fan.ceiling": { state: "on", attributes: { percentage: 66 } },
    "media_player.tv": { state: "playing", attributes: { supported_features: 256 | 1 } },
    "media_player.radio": { state: "playing", attributes: { supported_features: 1 } },
    "media_player.idle_cast": { state: "idle", attributes: { supported_features: 1 } },
    "climate.hall": { state: "heat" },
  });

  it("switches off what is on, a call per domain, nothing else", () => {
    const plan = allOff(h, ["light.warm", "light.party", "light.relay", "light.off", "switch.lamp", "fan.ceiling", "media_player.tv", "media_player.radio", "media_player.idle_cast", "climate.hall", "light.warm"]);
    expect(plan.entities).toEqual(["light.warm", "light.party", "light.relay", "switch.lamp", "fan.ceiling", "media_player.tv", "media_player.radio"]);
    expect(plan.off).toEqual([
      { domain: "light", service: "turn_off", data: {}, entity_id: ["light.warm", "light.party", "light.relay"] },
      { domain: "switch", service: "turn_off", data: {}, entity_id: ["switch.lamp"] },
      { domain: "fan", service: "turn_off", data: {}, entity_id: ["fan.ceiling"] },
      { domain: "media_player", service: "turn_off", data: {}, entity_id: ["media_player.tv"] },
      // a player that can't be switched off is paused; an idle one is left alone
      { domain: "media_player", service: "media_pause", data: {}, entity_id: ["media_player.radio"] },
    ]);
  });

  it("brings each back as it was", () => {
    const { undo } = allOff(h, ["light.warm", "light.party", "light.relay", "fan.ceiling", "media_player.tv", "media_player.radio"]);
    expect(undo).toEqual([
      { domain: "light", service: "turn_on", data: { brightness: 120, color_temp_kelvin: 2700 }, entity_id: ["light.warm"] },
      { domain: "light", service: "turn_on", data: { brightness: 255, rgb_color: [255, 0, 120] }, entity_id: ["light.party"] },
      { domain: "light", service: "turn_on", data: {}, entity_id: ["light.relay"] },
      { domain: "fan", service: "turn_on", data: { percentage: 66 }, entity_id: ["fan.ceiling"] },
      { domain: "media_player", service: "turn_on", data: {}, entity_id: ["media_player.tv"] },
      { domain: "media_player", service: "media_play", data: {}, entity_id: ["media_player.tv"] },
      { domain: "media_player", service: "media_play", data: {}, entity_id: ["media_player.radio"] },
    ]);
  });

  it("nothing on: nothing to do", () => {
    expect(allOff(h, ["light.off", "climate.hall", "light.missing"])).toEqual({ entities: [], off: [], undo: [] });
  });
});
