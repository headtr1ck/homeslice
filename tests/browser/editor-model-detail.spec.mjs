// editor, a model on its way in: how much detail it keeps, chosen by comparing it as it came
// with it as it would be kept
import { test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assert, base, browser, librarySource, loadFixture, root, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, a model's detail", () => {
  let page, errors;
  const dialog = () => page.locator("homeslice-panel .model-import");
  const kept = () => dialog().locator("[data-import-kept]");
  const upload = (name) =>
    page.locator("homeslice-panel .inspector label.upload-model input").setInputFiles({ name, mimeType: "model/gltf-binary", buffer: readFileSync(join(root, "dev/fixtures/chair.glb")) });
  const fake = () => page.evaluate(() => ({ previews: window.panel.hass.imports.previews, models: window.panel._customModels }));

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    // every model Home Assistant serves (as it came, each detail) is the test chair
    await page.route("**/homeslice_assets/**", (route) => route.fulfill({ contentType: "model/gltf-binary", body: readFileSync(join(root, "dev/fixtures/chair.glb")) }));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
    await librarySource(page, "custom");
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("an upload: as it came beside the suggested detail, with triangles and size", async () => {
    await upload("Big chair.glb");
    await dialog().waitFor();
    assert((await dialog().locator("h2").textContent()).includes("Big chair"), "title");
    // all of it, and the details below what it has (30,000): 20,000, 10,000 (suggested), 5,000
    const choices = await dialog().locator("button[data-detail]").evaluateAll((els) => els.map((e) => e.dataset.detail));
    assert(JSON.stringify(choices) === '["0","20000","10000","5000"]', `choices: ${choices}`);
    assert((await dialog().locator('button[data-detail="10000"]').getAttribute("aria-checked")) === "true", "suggested not picked");
    assert((await dialog().locator(".import-side small").first().textContent()).includes("30,000 triangles"), "original size");
    await page.waitForFunction(() => window.panel.shadowRoot.querySelector("[data-import-kept]")?.textContent.includes("9,950"));
    // drawn: both sides on one canvas
    await page.waitForFunction(() => window.panel.compare?.models?.every(Boolean));
    assert(errors.length === 0, errors.join(" | "));
  });

  test("another detail: made once by Home Assistant, the triangles' edges shown", async () => {
    await dialog().locator('button[data-detail="5000"]').click();
    await page.waitForFunction(() => window.panel.shadowRoot.querySelector("[data-import-kept]")?.textContent.includes("4,950"));
    await dialog().locator("input[data-import-edges]").check();
    await shot(page, "editor-model-detail");
    await dialog().locator('button[data-detail="10000"]').click();
    assert((await kept().textContent()).includes("9,950"), "back to 10,000 at once");
    const { previews } = await fake();
    assert(JSON.stringify(previews) === "[10000,5000]", `asked for: ${JSON.stringify(previews)}`);
    // the plan behind keeps its keys to itself meanwhile
    const rooms = await page.evaluate(() => window.panel._model.levels[0].rooms.length);
    await page.keyboard.press("Delete");
    assert((await page.evaluate(() => window.panel._model.levels[0].rooms.length)) === rooms, "a key went to the plan");
  });

  test("kept with the detail chosen: in the library with its triangles", async () => {
    await dialog().locator('button[data-detail="5000"]').click();
    await page.waitForFunction(() => !window.panel.shadowRoot.querySelector(".model-import button[data-import-keep]")?.disabled);
    await dialog().locator("button[data-import-keep]").click();
    await dialog().waitFor({ state: "detached" });
    const { models } = await fake();
    const m = models.find((x) => x.name === "Big chair");
    assert(m && m.detail === 5000 && m.triangles === 4950 && m.original_triangles === 30000, `kept: ${JSON.stringify(m)}`);
    await page.locator(`homeslice-panel .inspector .library button[data-key="custom:${m.id}"]`).waitFor();
    assert(!(await page.evaluate(() => window.panel.compare)), "the comparison stays");
  });

  test("cancelled (Escape): nothing kept, the draft thrown away", async () => {
    const before = (await fake()).models.length;
    await upload("Maybe.glb");
    await dialog().waitFor();
    await page.keyboard.press("Escape");
    await dialog().waitFor({ state: "detached" });
    await page.waitForFunction(() => window.panel.hass.imports.discarded === 1);
    assert((await fake()).models.length === before, "kept anyway");
    assert(errors.length === 0, errors.join(" | "));
  });
});
