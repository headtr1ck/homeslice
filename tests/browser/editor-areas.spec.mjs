// editor, pieces of their own shape: a pond drawn as an area (corners added, dragged, rounded),
// a rectangle again; a stream laid along a line
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, pieces of their own shape", () => {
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

  test("a pond drawn as its own shape: a corner added and dragged, rounded; a rectangle again", async () => {
    // a pond (still of type item, as older houses have it), selected
    const index = await page.evaluate(() => {
      const m = structuredClone(window.panel._model);
      const g = m.levels[0].rooms.find((r) => r.id === "garden");
      g.furniture = [...(g.furniture ?? []), { type: "item", model: "modern:pond", at: [3, 2], size: [2, 1.4] }];
      window.panel._model = m;
      window.panel._furn = { room: "garden", index: g.furniture.length - 1 };
      return g.furniture.length - 1;
    });
    // ponds are not laid along a line
    assert((await inspector().locator("[data-line-lay]").count()) === 0, "a pond offers a line");
    await inspector().locator("[data-area-draw]").click();
    let pond = (await garden()).furniture[index];
    assert(pond.type === "water" && JSON.stringify(pond.area) === JSON.stringify([[2, 1.3], [4, 1.3], [4, 2.7], [2, 2.7]]), `drawn: ${JSON.stringify(pond)}`);
    await inspector().locator("[data-area-add]").click();
    pond = (await garden()).furniture[index];
    assert(pond.area.length === 5, `a corner: ${JSON.stringify(pond.area)}`);
    // the new corner (the middle of the north side) dragged a metre north on the plan
    await page.evaluate(() => (window.panel._view = { ...window.panel._view, oy: window.panel._view.oy - 400 }));
    await page.evaluate(() => window.panel.updateComplete);
    const handle = page.locator('homeslice-panel circle[data-area-point="1"]');
    const box = await handle.boundingBox();
    const scale = await page.evaluate(() => window.panel._view.scale);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - scale * 0.5, { steps: 3 });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - scale, { steps: 3 });
    await page.mouse.up();
    pond = (await garden()).furniture[index];
    assert(Math.abs(pond.area[1][1] - 0.3) < 0.15, `dragged corner: ${JSON.stringify(pond.area)}`);
    // its handle stays in the middle of its shape
    assert(Math.abs(pond.at[1] - 1.5) < 0.1, `handle: ${JSON.stringify(pond.at)}`);
    await inspector().locator("[data-area-smooth]").check();
    assert((await garden()).furniture[index].smooth === true, "not rounded");
    // drawn on the plan as its outline
    assert((await page.locator("homeslice-panel .area-piece.type-water path.area").count()) >= 1, "no outline on the plan");
    await shot(page, "editor-pond-own-shape");
    // the house as the card builds it takes it
    const issues = await page.evaluate(() => window.panel.issues().filter((i) => i.severity === "error").map((i) => i.message));
    assert(issues.length === 0, issues.join(" | "));
    // a rectangle again: the box round it
    await inspector().locator("[data-area-rect]").click();
    pond = (await garden()).furniture[index];
    assert(!pond.area && Math.abs(pond.size[0] - 2) < 0.01 && Math.abs(pond.size[1] - 2.4) < 0.15, `rectangle: ${JSON.stringify(pond)}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a stream laid along a line, drawn on the plan as one band", async () => {
    const index = await page.evaluate(() => {
      const m = structuredClone(window.panel._model);
      const g = m.levels[0].rooms.find((r) => r.id === "garden");
      g.furniture = [...g.furniture, { type: "water", model: "modern:stream", at: [3, 4], size: [4, 0.8] }];
      window.panel._model = m;
      window.panel._furn = { room: "garden", index: g.furniture.length - 1 };
      return g.furniture.length - 1;
    });
    // a stream follows a line, it has no area of its own
    assert((await inspector().locator("[data-area-draw]").count()) === 0, "a stream offers an area");
    await inspector().locator("[data-line-lay]").click();
    await inspector().locator("[data-line-add]").click();
    await inspector().locator("[data-line-smooth]").check();
    const stream = (await garden()).furniture[index];
    assert(stream.line?.length === 3 && stream.smooth === true, `stream: ${JSON.stringify(stream)}`);
    assert((await page.locator("homeslice-panel .area-piece.type-water.selected path.area").count()) === 1, "the stream is not one band on the plan");
    await shot(page, "editor-stream-along-line");
    assert(errors.length === 0, errors.join(" | "));
  });
});
