// the editor's choices for a piece: a rug's patterns with their pictures, saved with the piece
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, a piece's choices", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.model.levels[0].rooms.find((r) => r.id === "living").furniture = [
      { type: "rug", model: "modern:rug", at: [2.4, 4], size: [2.4, 1.7] },
      { type: "desk", model: "modern:desk", at: [6.4, 5.5], rotation: 180 },
    ];
    await page.evaluate((f) => window.setupPanel(f), fixture);
    await page.waitForTimeout(600);
    await page.locator("homeslice-panel .hint-bar .close").click().catch(() => {});
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a rug's pattern is picked by its picture", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "living", index: 0 }));
    const choices = page.locator('homeslice-panel .inspector [data-option="pattern"]');
    await choices.waitFor({ timeout: 30000 });
    const pictures = await choices.locator("img").evaluateAll((all) => Promise.all(all.map((i) => (i.loading = "eager", i.decode().then(() => i.naturalWidth, () => 0)))));
    assert(pictures.length === 6 && pictures.every((w) => w > 0), `pictures: ${pictures}`);
    await choices.locator('button[data-value="check"]').click();
    const rug = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[0]);
    assert((await rug()).options?.pattern === "check", `rug: ${JSON.stringify(await rug())}`);
    await page.waitForTimeout(500);
    await shot(page, "editor-rug-pattern");
    // back to the first, which isn't written
    await choices.locator('button[data-value="border"]').click();
    assert(!(await rug()).options?.pattern, `the default is written: ${JSON.stringify(await rug())}`);
    assert(errors.length === 0, errors.join(" | "));
  });
});
