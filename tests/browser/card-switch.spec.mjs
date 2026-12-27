// switching the view on the dashboard: `modes`, `looks` and buttons of one's own in the card's `controls:`
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 900, height: 700 };
const press = async (page, id) => {
  await page.locator(`homeslice-card [data-control="${id}"]`).click();
  await settled(page);
};
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
const shown = (page) =>
  page.evaluate(() => {
    const { mode, look, energy, heatmap } = window.card.config;
    return JSON.stringify({ mode: mode ?? "3d", look: look ?? "day", level: window.card._level, ...(energy ? { energy } : {}), ...(heatmap ? { heatmap } : {}) });
  });
const active = (page) => page.locator("homeslice-card .group button.active").evaluateAll((l) => l.map((b) => b.dataset.control).join());
const is = async (page, expected, what) => assert((await shown(page)) === JSON.stringify(expected), `${what}: ${await shown(page)}`);
/** The card set up again, as after a reload: only what the device keeps is still there. */
const again = async (page, config) => {
  await page.evaluate((c) => {
    const { type, house } = window.card.baseConfig;
    window.card.remove();
    window.card = undefined;
    const card = document.createElement("homeslice-card");
    card.setConfig({ type, ...(house ? { house } : {}), ...c });
    card.hass = window.lastHass;
    document.body.append(card);
    window.card = card;
  }, config);
  await page.waitForFunction(() => window.card.house, null, { timeout: 30000 });
  await settled(page);
};

test.describe.serial("modes and looks on the dashboard", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("modes and looks: switched, marked, kept on the device; the card's own when no longer offered", async () => {
    const config = { remember: true, heatmap: "temperature", controls: [{ position: "top_right", items: ["modes"] }, { position: "bottom_right", items: [{ looks: ["day", "night", "auto"] }] }, { items: ["floors"] }] };
    const { page, errors } = await open(fixture, config, size);
    await page.evaluate(() => (window.lastHass = window.card.hass));
    assert((await active(page)) === "mode:3d,look:day", `at first: ${await active(page)}`);
    await press(page, "mode:plan");
    await is(page, { mode: "plan", look: "day", level: "ground", heatmap: "temperature" }, "a plan");
    await press(page, "look:night");
    await is(page, { mode: "plan", look: "night", level: "ground", heatmap: "temperature" }, "at night");
    assert((await active(page)) === "mode:plan,look:night", `marked: ${await active(page)}`);
    await shot(page, "card-switch-plan-night");
    // set up again: still so
    await again(page, config);
    await is(page, { mode: "plan", look: "night", level: "ground", heatmap: "temperature" }, "after a reload");
    // back in 3D: the whole house, as before the plan took a floor by itself
    await press(page, "mode:tilted");
    await press(page, "mode:3d");
    await is(page, { mode: "3d", look: "night", level: null, heatmap: "temperature" }, "back in 3D");
    // a floor of the viewer's own stays
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await settled(page);
    await press(page, "mode:tilted");
    await press(page, "mode:3d");
    await is(page, { mode: "3d", look: "night", level: "first", heatmap: "temperature" }, "a floor picked");
    // no looks offered any more: the card's own; another start of the card: from there
    await again(page, { ...config, controls: [{ items: ["modes"] }] });
    await is(page, { mode: "3d", look: "day", level: null, heatmap: "temperature" }, "looks not offered");
    await again(page, { ...config, look: "blueprint" });
    await is(page, { mode: "3d", look: "blueprint", level: null, heatmap: "temperature" }, "a new start");
    assert(!errors.length, errors.join("\n"));
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("not remembered: as the card says after a reload, and back at the start view of a wall tablet", async () => {
    const config = { look: "night", controls: [{ position: "top_right", items: ["modes", "looks"] }] };
    const { page, errors } = await open(fixture, config, size);
    await page.evaluate(() => (window.lastHass = window.card.hass));
    const start = { mode: "3d", look: "night", level: null };
    await press(page, "mode:plan");
    await press(page, "look:white");
    await is(page, { mode: "plan", look: "white", level: "ground" }, "chosen");
    // (another change of the card, a layer's or the roof's, doesn't lose it)
    await page.evaluate(() => { window.card.setConfig(window.card.baseConfig); window.card.hass = window.card.hass; });
    await settled(page);
    await is(page, { mode: "plan", look: "white", level: "ground" }, "still chosen");
    await page.evaluate(() => window.card.returnHome());
    await settled(page);
    await is(page, start, "back at the start");
    await press(page, "look:white");
    await again(page, config);
    await is(page, start, "after a reload");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("another look doesn't build the house again", async () => {
    const { page } = await open(fixture, { controls: [{ items: ["looks"] }] }, size);
    await page.evaluate(() => {
      const r = window.card.renderer;
      const usual = r.setModel.bind(r);
      window.__built = 0;
      r.setModel = (...a) => (window.__built++, usual(...a));
    });
    await press(page, "look:blueprint");
    // (Home Assistant's next update doesn't either)
    await page.evaluate(() => (window.card.hass = { ...window.card.hass }));
    await settled(page);
    assert((await page.evaluate(() => window.__built)) === 0 && (await active(page)) === "look:blueprint", `built ${await page.evaluate(() => window.__built)} times`);
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("a button of one's own: a floor, a look and a mode at once; tapped again, as the card says", async () => {
    const items = [{ name: "Blueprint upstairs", icon: "mdi:pencil-ruler", level: "first", look: "blueprint" }, { level: "ground", mode: "tilted" }, { name: "Energy", energy: true }, { name: "House", level: "overview", mode: "3d", look: "day" }, { name: "Cellar", level: "cellar" }];
    const { page, errors } = await open(fixture, { level: "ground", controls: [{ position: "top_right", layout: "column", items }] }, size);
    const button = (name) => page.locator("homeslice-card .group button", { hasText: name });
    assert((await page.locator("homeslice-card .group button").allTextContents()).map((x) => x.trim()).join() === "Blueprint upstairs,Ground Floor · Tilted,Energy,House", "a floor that isn't there, or a wrong name");
    await button("Blueprint").click();
    await settled(page);
    await is(page, { mode: "3d", look: "blueprint", level: "first" }, "blueprint upstairs");
    assert(/active/.test(await button("Blueprint").getAttribute("class")), "not marked");
    await shot(page, "card-switch-own");
    await button("Tilted").click();
    await settled(page);
    // (it says nothing about the look)
    await is(page, { mode: "tilted", look: "blueprint", level: "ground" }, "tilted");
    await button("House").click();
    await settled(page);
    await is(page, { mode: "3d", look: "day", level: null }, "the whole house, over the card's level");
    await button("Energy").click();
    await settled(page);
    await is(page, { mode: "3d", look: "day", level: null, energy: true }, "energy");
    await button("Energy").click();
    await settled(page);
    await is(page, { mode: "3d", look: "day", level: null }, "energy off again");
    assert(!errors.length, errors.join("\n"));
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("the layers and a button of one's own: the last choice counts", async () => {
    const { page } = await open(fixture, { layers: ["energy"], controls: [{ position: "bottom_left", items: ["layers", { name: "Energy", energy: true }] }] }, size);
    const box = page.locator("homeslice-card .layers input");
    await press(page, "layers");
    await box.check();
    await settled(page);
    await box.uncheck();
    await settled(page);
    await page.locator("homeslice-card .group button", { hasText: "Energy" }).click();
    await settled(page);
    assert(/"energy":true/.test(await shown(page)) && (await box.isChecked()), `the button after the layers: ${await shown(page)}`);
    await box.uncheck();
    await settled(page);
    assert(!/energy/.test(await shown(page)), `the layers after the button: ${await shown(page)}`);
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("the card's editor: modes and looks in a group; a button of one's own can be taken out", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: [{ items: [{ looks: ["day", "night"] }, { name: "Upstairs", level: "first" }] }] }), loadFixture(fixture));
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    await section.locator('[data-control-group="0"] summary').click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    const chip = (id) => section.locator(`[data-chip='${id}']`);
    assert((await chip("looks").getAttribute("aria-pressed")) === "true", "some looks");
    await chip("modes").click();
    assert((await last()) === '[{"items":[{"looks":["day","night"]},{"name":"Upstairs","level":"first"},"modes"]}]', await last());
    await section.locator("[data-remember]").check();
    assert(await page.evaluate(() => window.editorConfigs.at(-1).remember === true), "remember");
    await section.locator("[data-remember]").uncheck();
    assert(await page.evaluate(() => !("remember" in window.editorConfigs.at(-1))), "the usual written down");
    await section.locator("button[data-chip]", { hasText: "Upstairs" }).click();
    await chip("looks").click();
    assert((await last()) === '[{"items":["modes"]}]', await last());
    await page.close();
  });
});
