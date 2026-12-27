// the house names its weather and snow sensor (house settings), a card switches them on (`weather: true`, `snow_depth: true`)
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const states = {
  "weather.home": { entity_id: "weather.home", state: "snowy", attributes: { temperature: -3, temperature_unit: "°C", friendly_name: "Home" } },
  "weather.away": { entity_id: "weather.away", state: "sunny", attributes: { temperature: 21, temperature_unit: "°C", friendly_name: "Away" } },
  "sensor.snow_depth": { entity_id: "sensor.snow_depth", state: "30", attributes: { unit_of_measurement: "cm", friendly_name: "Snow depth" } },
};
const linked = (f) => ({ ...f, states: { ...f.states, ...states }, model: { ...f.model, weather: "weather.home", snow_depth: "sensor.snow_depth" } });
const unlinked = (f) => ({ ...f, states: { ...f.states, ...states } });

test.describe.serial("the house's weather and snow sensor", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a card shows what the house names, or an entity of its own; without either nothing", async () => {
    for (const [name, edit, config, temperature, depth] of [
      ["the house's", linked, { weather: true, snow_depth: true }, "-3 °C", 0.3],
      ["its own", linked, { weather: "weather.away" }, "21 °C", 0],
      ["off", linked, {}, null, 0],
      ["nothing named", unlinked, { weather: true, snow_depth: true }, null, 0],
    ]) {
      const { page, errors } = await open(fixture, config, { width: 900, height: 700 }, edit);
      await page.waitForTimeout(500);
      const badge = page.locator("homeslice-card button.weather");
      const text = (await badge.count()) ? (await page.locator("homeslice-card button.weather > span").textContent()).replace("−", "-") : null;
      const snow = await page.evaluate(() => window.card.renderer.snowDepth);
      assert(text === temperature && Math.abs((snow ?? 0) - depth) < 0.01, `${name}: ${text}, snow ${snow}`);
      if (name === "the house's") await shot(page, "card-house-weather");
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the card's editor: switches, greyed out with a hint until the house names them", async () => {
    const { page, errors } = await open(fixture, {}, { width: 1100, height: 900 });
    const editor = page.locator("homeslice-card-editor");
    const box = (id) => editor.locator(`input[data-id="${id}"]`);
    const hints = editor.locator('[data-section="weather"] small');
    const last = () => page.evaluate(() => JSON.stringify([window.editorConfigs.at(-1).weather, window.editorConfigs.at(-1).snow_depth]));
    const start = async (f, config = {}) => {
      await page.evaluate(([f, c]) => { window.cardEditor?.remove(); return window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", ...c }); }, [f, config]);
      await page.waitForFunction(() => window.cardEditor._floors.length);
      await editor.locator('details[data-section="weather"] > summary').click();
    };
    await start(unlinked(loadFixture(fixture)));
    assert((await box("weather").isDisabled()) && (await box("snow_depth").isDisabled()) && (await box("weather_effects").isDisabled()), "offered without a sensor");
    assert((await hints.count()) === 2 && (await hints.first().textContent()).includes("House settings"), "no hint where to choose them");
    await shot(page, "card-editor-weather-missing");
    // a card that names an entity itself can still be switched off
    await start(unlinked(loadFixture(fixture)), { weather: "weather.away" });
    await box("weather").uncheck();
    assert((await last()) === "[null,null]", await last());
    await start(linked(loadFixture(fixture)));
    assert((await hints.count()) === 0, "a hint though the house names them");
    await box("weather").check();
    await box("snow_depth").check();
    assert((await last()) === "[true,true]", await last());
    assert(await box("weather_effects").isEnabled(), "the effects stay greyed out");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the house settings: the weather and the sensor, and where to get one", async () => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), unlinked(loadFixture(fixture)));
    await page.locator("homeslice-panel header button[aria-label='House settings']").click();
    const inspector = page.locator("homeslice-panel .inspector");
    const model = () => page.evaluate(() => JSON.stringify([window.panel._model.weather, window.panel._model.snow_depth]));
    assert((await inspector.locator("[data-snow-hint]").textContent()).includes("Open-Meteo"), "no hint at Open-Meteo");
    assert((await inspector.locator("[data-snow-hint] a").getAttribute("href")).endsWith("docs/card.md#snow"), "the hint doesn't link to the guide");
    await inspector.locator("label", { hasText: "Weather entity" }).locator("select").selectOption("weather.home");
    await inspector.locator("label", { hasText: "Snow depth sensor" }).locator("select").selectOption("sensor.snow_depth");
    assert((await model()) === '["weather.home","sensor.snow_depth"]', await model());
    assert(!(await inspector.locator("[data-snow-hint]").count()), "the hint stays");
    await shot(page, "editor-house-weather");
    await inspector.locator("label", { hasText: "Weather entity" }).locator("select").selectOption("");
    assert((await model()) === '[null,"sensor.snow_depth"]', await model());
    await page.close();
  });
});
