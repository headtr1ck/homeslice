// editor, a garden's terrain: turned on, two corners lowered (typed, and dragged down on the
// plan), a point added and moved, a reach given; contour lines on the plan
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, a garden's terrain", () => {
  let page, errors;
  const garden = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "garden"));
  const inspector = () => page.locator("homeslice-panel .inspector");

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("terrain on: two corners lowered make a slope, contour lines across it", async () => {
    await page.evaluate(() => (window.panel._room = "garden"));
    await page.evaluate(() => (window.panel._view = { ...window.panel._view, oy: window.panel._view.oy - 400 }));
    await inspector().locator("[data-terrain]").check();
    let g = await garden();
    const n = g.rect ? 4 : g.polygon.length;
    assert(JSON.stringify(g.ground) === JSON.stringify({ corners: Array(n).fill(0) }), `on: ${JSON.stringify(g.ground)}`);
    // the third corner typed lower
    await inspector().locator('[data-terrain-input="corner-2"]').fill("-1");
    await inspector().locator('[data-terrain-input="corner-2"]').dispatchEvent("change");
    // the fourth one's height dragged down on the plan: a centimetre a pixel, in 5 cm steps
    const badge = page.locator('homeslice-panel [data-ground-height=\'{"corner":3}\']');
    const box = await badge.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 50, { steps: 4 });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 100, { steps: 4 });
    await page.mouse.up();
    g = await garden();
    assert(g.ground.corners[2] === -1 && Math.abs(g.ground.corners[3] + 1) < 0.051, `corners: ${JSON.stringify(g.ground.corners)}`);
    await page.evaluate(() => window.panel.updateComplete);
    const lines = await page.locator("homeslice-panel .contours line").count();
    assert(lines > 10, `contour lines: ${lines}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a point added in the middle, moved, given a reach: a mound; the house takes it all", async () => {
    await inspector().locator("[data-terrain-point-add]").click();
    let g = await garden();
    assert(g.ground.points?.length === 1, `point: ${JSON.stringify(g.ground)}`);
    // moved a metre east on the plan
    const point = page.locator('homeslice-panel circle[data-ground-point="0"]');
    const box = await point.boundingBox();
    const scale = await page.evaluate(() => window.panel._view.scale);
    const before = g.ground.points[0].at;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + scale * 0.5, box.y + box.height / 2, { steps: 3 });
    await page.mouse.move(box.x + box.width / 2 + scale, box.y + box.height / 2, { steps: 3 });
    await page.mouse.up();
    g = await garden();
    assert(Math.abs(g.ground.points[0].at[0] - before[0] - 1) < 0.1, `moved: ${JSON.stringify(before)} → ${JSON.stringify(g.ground.points[0].at)}`);
    await inspector().locator('[data-terrain-input="point-0-reach"]').fill("1.5");
    await inspector().locator('[data-terrain-input="point-0-reach"]').dispatchEvent("change");
    g = await garden();
    assert(g.ground.points[0].reach === 1.5, `reach: ${JSON.stringify(g.ground.points[0])}`);
    assert((await page.locator("homeslice-panel circle.ground-reach").count()) === 1, "no reach ring");
    const issues = await page.evaluate(() => window.panel.issues().filter((i) => i.severity === "error").map((i) => i.message));
    assert(issues.length === 0, issues.join(" | "));
    await shot(page, "editor-garden-terrain");
    // off again: flat
    await inspector().locator("[data-terrain]").uncheck();
    assert(!(await garden()).ground, "still terrain");
    assert(errors.length === 0, errors.join(" | "));
  });
});
