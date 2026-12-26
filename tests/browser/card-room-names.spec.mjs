// a room's display_name and temperature: none, on the card and in the editor
import { test } from "@playwright/test";
import { assert, base, labelNames, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const card = "homeslice-card";
/** The demo house with these settings on its rooms. */
const withRooms = (rooms) => (f) => {
  for (const l of f.model.levels) for (const r of l.rooms) Object.assign(r, rooms[r.id]);
  return f;
};

test.describe.serial("a room's name and temperature", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("another name on the label, or none: readings and the lights button stay, the panel keeps the full name", async () => {
    const rooms = { kitchen: { display_name: "Cooking" }, living: { display_name: "none" }, garden: { display_name: "none" } };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", {}, undefined, withRooms(rooms));
    const shown = await labelNames(page);
    assert(shown.includes("Cooking") && shown.includes("Bedroom") && !shown.some((n) => ["Kitchen", "Living Room", "Garden", "none"].includes(n)), `labels: ${shown}`);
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

  test("temperature: none: not on the label, in the panel's title or in either heatmap; other rooms keep theirs", async () => {
    const look = async (rooms) => {
      const { page, errors } = await open("dev/fixtures/demo-hass.json", { heatmap: "temperature" }, undefined, withRooms(rooms));
      const label = (name) => page.locator(`${card} .label button.name`, { hasText: name });
      const seen = {
        bedroom: /19[.,]2/.test(await label("Bedroom").textContent()),
        living: /21[.,]4/.test(await label("Living Room").textContent()),
        tint: await page.evaluate(() => window.card.renderer.floors.get("first/bedroom")?.material.userData.tint ?? null),
      };
      await label("Bedroom").click();
      await page.locator(`${card} .popup h2`, { hasText: "Bedroom" }).waitFor();
      seen.title = (await page.locator(`${card} .popup header .temp`).count()) > 0;
      assert(!errors.length, errors.join("\n"));
      await page.close();
      const smooth = await open("dev/fixtures/demo-hass.json", { heatmap: "temperature", heatmap_style: "smooth" }, undefined, withRooms(rooms));
      seen.smooth = await smooth.page.evaluate(() => window.card.renderer.heatFieldLevels.includes("first"));
      await smooth.page.close();
      return seen;
    };
    const before = await look({});
    assert(before.bedroom && before.living && before.tint && before.title && before.smooth, `at first: ${JSON.stringify(before)}`);
    const after = await look({ bedroom: { temperature: "none" } });
    assert(!after.bedroom && after.living && after.tint === null && !after.title && !after.smooth, `without: ${JSON.stringify(after)}`);
  });

  test("the editor sets both on the room", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
    await page.evaluate(() => (window.panel._room = "kitchen"));
    const kitchen = () => page.evaluate(() => { const r = window.panel._model.levels[0].rooms.find((x) => x.id === "kitchen"); return `${r.display_name} ${r.temperature}`; });
    const name = page.locator("homeslice-panel input[data-display-name]");
    await name.fill("Cooking");
    await name.press("Tab");
    assert((await kitchen()) === "Cooking undefined", await kitchen());
    await page.locator("homeslice-panel input[data-no-temperature]").check();
    await shot(page, "editor-room-name");
    await page.locator("homeslice-panel input[data-no-name]").check();
    assert((await kitchen()) === "none none", await kitchen());
    assert(await name.isHidden(), "a name to give though it shows none");
    await page.locator("homeslice-panel input[data-no-name]").uncheck();
    await page.locator("homeslice-panel input[data-no-temperature]").uncheck();
    assert((await kitchen()) === "undefined undefined", await kitchen());
    await page.close();
  });
});
