// short captions on the floor buttons (level_labels), with the full name kept in the tooltip and the accessible label
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const card = "homeslice-card";

test.describe.serial("floor button captions", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("short captions by level id; the name in the tooltip; floors without one keep theirs", async () => {
    const plain = await open("dev/fixtures/demo-hass.json", {});
    const names = await plain.page.locator(`${card} nav.levels button:not(.section)`).evaluateAll((l) => l.map((b) => b.textContent.trim()));
    assert(names.length > 2 && names.every((n) => n.length > 1), `the usual buttons: ${names}`);
    assert((await plain.page.locator(`${card} nav.levels button[title]`).count()) === 0, "a tooltip without a caption");
    await plain.page.close();

    const { page, errors } = await open("dev/fixtures/demo-hass.json", { level_labels: { ground: "G", overview: "All" } });
    const buttons = page.locator(`${card} nav.levels button:not(.section)`);
    const caption = await buttons.evaluateAll((l) => l.map((b) => `${b.textContent.trim()}|${b.title}|${b.getAttribute("aria-label")}`));
    assert(caption.some((c) => c.startsWith("G|") && c.split("|")[1].length > 1 && c.split("|")[1] === c.split("|")[2]), `ground: ${caption}`);
    assert(caption.some((c) => c.startsWith("All|") && c.split("|")[1].length > 1), `overview: ${caption}`);
    // a floor without a caption: as before
    assert(caption.some((c) => /^[^|]{2,}\|\|null$/.test(c)), `another floor keeps its name: ${caption}`);
    await shot(page, "card-level-labels");
    // it still picks the floor
    await page.locator(`${card} nav.levels button`, { hasText: "G" }).filter({ hasNotText: "First" }).first().click();
    await page.waitForFunction(() => window.card._level === "ground");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's editor: a caption per floor and for the whole house", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture("dev/fixtures/demo-hass.json"));
    await page.locator('homeslice-card-editor details[data-section="rooms"] summary').first().click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).level_labels));
    const ground = page.locator('homeslice-card-editor input[data-level-label="ground"]');
    await ground.fill("G");
    await ground.press("Tab");
    assert((await last()) === '{"ground":"G"}', await last());
    await page.locator('homeslice-card-editor input[data-level-label="overview"]').fill("All");
    await page.keyboard.press("Tab");
    assert((await last()) === '{"ground":"G","overview":"All"}', await last());
    await ground.fill("");
    await ground.press("Tab");
    await page.locator('homeslice-card-editor input[data-level-label="overview"]').fill("");
    await page.keyboard.press("Tab");
    assert((await page.evaluate(() => "level_labels" in window.editorConfigs.at(-1))) === false, "the option stays when empty");
    await page.close();
  });
});
