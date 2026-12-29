// the editor's choices for a piece: a rug's patterns with their pictures, saved with the piece; a choice with a size of its own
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
      // a high table, made a quarter wider
      { type: "table", model: "modern:bar_table", at: [5, 3], size: [0.875, 0.7], height: 1.06 },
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
    assert(pictures.length === 11 && pictures.every((w) => w > 0), `pictures: ${pictures}`);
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

  test("a choice brings its own size, as much wider as the piece was made; the library finds a piece by its choices", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "living", index: 2 }));
    const choices = page.locator('homeslice-panel .inspector [data-option="style"]');
    await choices.waitFor({ timeout: 30000 });
    const table = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[2]);
    await choices.locator('button[data-value="frame"]').click();
    let t = await table();
    assert(t.options.style === "frame" && t.size.join() === "1.75,0.7" && t.height === 1.06, `the long one: ${JSON.stringify(t)}`);
    await page.waitForTimeout(500);
    await shot(page, "editor-choice-size");
    await choices.locator('button[data-value="pedestal"]').click();
    t = await table();
    assert(!t.options && t.size.join() === "0.875,0.7", `the round one again: ${JSON.stringify(t)}`);
    await page.evaluate(() => (window.panel._furn = null));
    await page.locator('homeslice-panel aside.tools button[data-tool="furniture"]').click();
    await page.locator("homeslice-panel .inspector input.library-search").fill("cargo bike");
    await page.locator('homeslice-panel .inspector img[src*="bicycle"]').first().waitFor({ timeout: 10000 });
    // marked as a piece with options; one without isn't
    assert((await page.locator('homeslice-panel .inspector button[data-key="modern:bicycle"] .has-options').count()) === 1, "no mark on the bicycle");
    await page.locator("homeslice-panel .inspector input.library-search").fill("yoga mat");
    await page.locator('homeslice-panel .inspector button[data-key="modern:yoga_mat"]').waitFor({ timeout: 10000 });
    assert(!(await page.locator('homeslice-panel .inspector button[data-key="modern:yoga_mat"] .has-options').count()), "a mark on the yoga mat");
    await shot(page, "editor-choice-search");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("woods show their grain in the finish's dots; the one picked is saved", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "living", index: 1 }));
    const dots = page.locator("homeslice-panel .inspector [data-finish]");
    await dots.first().waitFor({ timeout: 30000 });
    const names = await dots.evaluateAll((all) => all.map((x) => x.dataset.finish));
    for (const wood of ["oak", "walnut", "birch", "pine", "beech", "cherry", "teak", "oak_dark"]) assert(names.includes(wood), `no ${wood}: ${names}`);
    const look = (name) => page.locator(`homeslice-panel .inspector [data-finish="${name}"]`).evaluate((x) => getComputedStyle(x).backgroundImage);
    const [teak, pine, white] = [await look("teak"), await look("pine"), await look("white")];
    assert(teak.startsWith("url(") && pine.startsWith("url(") && teak !== pine && white === "none", `dots: ${teak.slice(0, 40)} ${pine.slice(0, 40)} ${white}`);
    await page.locator('homeslice-panel .inspector [data-finish="teak"]').click();
    const desk = await page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[1]);
    assert(desk.finish === "teak", JSON.stringify(desk));
    await page.waitForTimeout(500);
    await shot(page, "editor-woods");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a path offers what its surface is made of; a boardwalk's teak doesn't stay on gravel", async () => {
    await page.evaluate(() => {
      const model = structuredClone(window.panel._model);
      model.levels[0].rooms.find((r) => r.id === "living").furniture[1] = { type: "garden_path", model: "modern:path_paving", at: [6.4, 5.5], options: { surface: "boardwalk" }, finish: "teak" };
      window.panel.commit(model);
      window.panel._furn = { room: "living", index: 1 };
    });
    const dots = () => page.locator("homeslice-panel .inspector .finishes [data-finish]").evaluateAll((all) => all.map((x) => x.dataset.finish));
    const surface = page.locator('homeslice-panel .inspector [data-option="surface"]');
    await surface.waitFor({ timeout: 30000 });
    assert((await dots()).includes("teak"), `boardwalk: ${await dots()}`);
    await surface.locator('[data-value="gravel"]').click();
    const path = await page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[1]);
    assert(path.options.surface === "gravel" && path.finish === undefined, JSON.stringify(path));
    assert(!(await dots()).some((x) => ["oak", "teak", "walnut"].includes(x)), `gravel: ${await dots()}`);
    assert(errors.length === 0, errors.join(" | "));
  });
});
