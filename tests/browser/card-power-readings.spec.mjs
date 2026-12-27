// power and energy readings above pieces: with the energy overlay where the card lets one switch it, else always
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const state = (id, value, attributes) => ({ [id]: { entity_id: id, state: value, attributes: { friendly_name: id, ...attributes } } });
/** A washer with its power and its time left, a fridge with its power only. */
const furnish = (f) => {
  f.model.levels[0].rooms.find((r) => r.id === "kitchen").furniture = [
    { type: "washer", at: [1, 1], readings: ["sensor.washer_power", "sensor.washer_left"] },
    { type: "fridge", at: [4, 1], readings: ["sensor.fridge_energy"] },
  ];
  Object.assign(f.states, state("sensor.washer_power", "1200", { unit_of_measurement: "W", device_class: "power" }), state("sensor.washer_left", "42", { unit_of_measurement: "min", device_class: "duration" }), state("sensor.fridge_energy", "3.1", { unit_of_measurement: "kWh" }));
  return f;
};
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
const notes = (page) => page.evaluate(() => window.card._badges.map((b) => b.text).sort().join(" | "));

test.describe.serial("power readings above pieces", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("they go on and off with the overlay the card lets one switch; other readings stay", async () => {
    for (const [name, config, press] of [
      ["the layer", { layers: ["energy"] }, async (page) => {
        if (!(await page.locator("homeslice-card .layers").count())) await page.locator("homeslice-card .layers-open").click();
        await page.locator("homeslice-card .layers label", { hasText: "Energy" }).locator("input").click();
      }],
      ["a button", { controls: [{ items: [{ name: "Power", energy: true }] }] }, (page) => page.locator("homeslice-card .group button", { hasText: "Power" }).click()],
    ]) {
      const { page, errors } = await open(fixture, { level: "ground", ...config }, { width: 1000, height: 700 }, furnish);
      await settled(page);
      const off = await notes(page);
      assert(off.includes("42 min") && !off.includes("W"), `${name}, off: ${off}`);
      await shot(page, "card-power-readings-off");
      await press(page);
      await settled(page);
      const on = await notes(page);
      assert(on.includes("1200 W") && on.includes("42 min") && on.includes("3.1 kWh"), `${name}, on: ${on}`);
      await press(page);
      await settled(page);
      assert((await notes(page)) === off, `${name}, off again: ${await notes(page)}`);
      assert(!errors.length, errors.join("\n"));
      await page.evaluate(() => localStorage.clear());
      await page.close();
    }
  });

  test("a card without that switch shows them always", async () => {
    for (const config of [{}, { energy: false }, { layers: ["values"] }, { energy: true }]) {
      const { page, errors } = await open(fixture, { level: "ground", ...config }, { width: 1000, height: 700 }, furnish);
      await settled(page);
      const text = await notes(page);
      assert(text.includes("W") && text.includes("3.1 kWh"), `${JSON.stringify(config)}: ${text}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });
});
