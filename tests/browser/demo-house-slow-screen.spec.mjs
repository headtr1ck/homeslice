// demo house on a slow screen (about two pictures a second): what repeats (a fan's blades, a
// speaker's beat, energy flows, a flashing light) still moves, and the right way
import { test } from "@playwright/test";
import { act, assert, open, setBrowser } from "./helpers.mjs";

test("fans, speakers, energy flows and flashing lights move on a slow screen", async ({ browser: b }) => {
  setBrowser(b);
  const { page, errors } = await open("dev/fixtures/demo-hass.json", { energy: true }, undefined, (f) => {
    f.model.levels[0].rooms.find((r) => r.id === "living").furniture = [
      { type: "item", model: "modern:ceiling_fan", at: [2, 2], entity: "fan.living_room" },
      { type: "item", model: "modern:speaker_floor", at: [3.2, 0.3], entity: "media_player.speaker" },
    ];
    f.model.energy = [{ kind: "solar" }, { kind: "grid", level: "ground", at: [2, 1] }];
    f.energy_prefs = { energy_sources: [{ type: "solar", stat_rate: "sensor.pv_power" }, { type: "grid", stat_rate: "sensor.grid_power" }], device_consumption: [] };
    const st = (id, state, attributes = {}) => (f.states[id] = { entity_id: id, state, attributes });
    st("sensor.pv_power", "2400", { unit_of_measurement: "W" });
    st("sensor.grid_power", "-2400", { unit_of_measurement: "W" });
    st("fan.living_room", "on", { percentage: 100 });
    st("media_player.speaker", "playing");
    return f;
  });
  await page.waitForFunction(() => window.card.renderer.deviceState("fan.living_room") && window.card.renderer.deviceState("media_player.speaker"));
  await act(page, () => page.evaluate(() => window.card.hass.setState("light.reading_lamp", "on", { rgb_color: [255, 255, 255], brightness: 255, effect: "Strobe" })));
  // (drawn in one go, so no frame of the card's own comes in between)
  const seen = await page.evaluate(() => {
    const r = window.card.renderer;
    const start = performance.now();
    return Array.from({ length: 12 }, (_, i) => {
      r.draw(start + i * 500);
      const flow = r.energyState().flows.find((f) => f.dots);
      return { fan: r.deviceState("fan.living_room").turn[0], beat: r.deviceState("media_player.speaker").pulse[0].toFixed(3), flow: flow.run * Math.sign(flow.watts), light: r.lampState("light.reading_lamp").glow };
    });
  });
  /** How far on it looks from one picture to the next: a part of its period, over a half is backwards. */
  const steps = (key, period) => seen.slice(2).map((s, i) => ((((s[key] - seen[i + 1][key]) / period) % 1) + 1) % 1);
  for (const [key, period] of [["fan", (Math.PI * 2) / 5], ["flow", 1.8]]) assert(steps(key, period).every((s) => s > 0.05 && s < 0.45), `${key}: ${steps(key, period)}`);
  for (const key of ["beat", "light"]) assert(new Set(seen.slice(2).map((s) => s[key])).size > 1, `${key} stands still: ${seen.map((s) => s[key])}`);
  assert(errors.length === 0, errors.join(" | "));
  await page.close();
});
