// card: single rooms' own settings (room_options:): the name on the label, no room temperature
import { test } from "@playwright/test";
import { act, assert, base, labelNames, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const card = "homeslice-card";
const configure = (page, config) => act(page, () => page.evaluate((c) => window.card.setConfig({ type: "custom:homeslice-card", ...c }) ?? (window.card.hass = window.card.hass), config));

test.describe.serial("a room's own settings", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("another name on the label, or none: readings and the lights button stay, the panel keeps the full name", async () => {
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { room_options: { kitchen: { name: "Cooking" }, "ground/living": { name: false }, garden: { name: false } } });
    const shown = await labelNames(page);
    assert(shown.includes("Cooking") && shown.includes("Bedroom") && !shown.some((n) => ["Kitchen", "Living Room", "Garden"].includes(n)), `labels: ${shown}`);
    const living = page.locator(`${card} .label button.name[aria-label="Living Room"]`);
    assert(/21[.,]4/.test(await living.textContent()), `the reading is gone: ${await living.textContent()}`);
    assert((await page.locator(`${card} .label button.lamp[aria-label$="Living Room"]`).count()) === 1, "no lights button");
    // nothing to say about the garden: no empty label left
    assert(!(await page.evaluate(() => [...window.card.shadowRoot.querySelectorAll(".label")].some((l) => !l.children.length || [...l.querySelectorAll("button.name")].some((b) => !b.textContent.trim())))), "an empty label");
    await shot(page, "card-room-names");
    await living.click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Living Room", "the panel's name");
    await page.locator(`${card} .popup button.close`).click();
    await page.locator(`${card} .label button.name`, { hasText: "Cooking" }).click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Kitchen", "the renamed room's panel");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("temperature: false: none on the label, in the panel's title and in both heatmaps; other rooms keep theirs", async () => {
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { heatmap: "temperature", values: ["temperature", "humidity"] });
    const bedroom = page.locator(`${card} .label button.name`, { hasText: "Bedroom" });
    const tint = () => page.evaluate(() => window.card.renderer.floors.get("first/bedroom")?.material.userData.tint ?? null);
    const samples = () => page.evaluate(() => (window.card.heatSamples(window.card.hass, "temperature", window.card.rooms.map((r) => window.card.reading(r, "temperature"))).first ?? []).length);
    assert(/19[.,]2/.test(await bedroom.textContent()) && (await tint()), "the bedroom should have its reading at first");
    const before = await samples();
    const room_options = { bedroom: { temperature: false } };
    await configure(page, { heatmap: "temperature", values: ["temperature", "humidity"], room_options });
    assert(!/19[.,]2/.test(await bedroom.textContent()), `still on the label: ${await bedroom.textContent()}`);
    assert((await tint()) === null, `still in the heatmap: ${await tint()}`);
    assert((await samples()) < before, "still in the smooth heatmap");
    assert(/21[.,]4/.test(await page.locator(`${card} .label button.name`, { hasText: "Living Room" }).textContent()), "the living room lost its reading");
    await bedroom.click();
    await page.locator(`${card} .popup h2`, { hasText: "Bedroom" }).waitFor();
    assert(!(await page.locator(`${card} .popup header .temp`).count()), "still in the panel's title");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's editor: pick a room, then its name and temperature", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture("dev/fixtures/demo-hass.json"));
    const last = () => page.evaluate(() => window.editorConfigs.at(-1).room_options);
    const section = page.locator('homeslice-card-editor details[data-section="labels"]');
    await section.locator("summary").click();
    await section.locator("[data-one-room]").selectOption({ label: "Kids Room" });
    await section.locator("[data-room-name]").fill("Kids");
    await section.locator("[data-room-name]").press("Tab");
    assert(JSON.stringify(await last()) === '{"kids":{"name":"Kids"}}', JSON.stringify(await last()));
    await section.locator("[data-room-no-temperature]").check();
    await section.locator("[data-room-no-name]").check();
    assert(JSON.stringify(await last()) === '{"kids":{"name":false,"temperature":false}}', JSON.stringify(await last()));
    assert(await section.locator("[data-room-name]").isHidden(), "a name to give though it shows none");
    await section.locator('[data-one-room] option:checked', { hasText: "•" }).waitFor({ state: "attached" });
    await section.scrollIntoViewIfNeeded();
    await shot(page, "card-editor-room-options");
    await section.locator("[data-room-no-temperature]").uncheck();
    await section.locator("[data-room-no-name]").uncheck();
    assert((await page.evaluate(() => "room_options" in window.editorConfigs.at(-1))) === false, "empty settings stayed");
    // one written by hand with its floor is found, and changed where it is
    await page.evaluate(() => window.cardEditor.setConfig({ type: "custom:homeslice-card", house: "demo", room_options: { "first/kids": { name: false } } }));
    await page.waitForFunction(() => window.cardEditor.shadowRoot.querySelector("[data-room-no-name]").checked);
    await section.locator("[data-room-no-name]").uncheck();
    assert((await page.evaluate(() => "room_options" in window.editorConfigs.at(-1))) === false, "the hand-written settings stayed");
    await page.close();
  });
});
