// editor, pieces along a line: a path laid along points, a hedge planted beside it, an LED strip along it
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, pieces along a line", () => {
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

  test("a path laid along a line: a corner added and dragged, rounded; straight again", async () => {
    // a path across the garden, selected
    const index = await page.evaluate(() => {
      const m = structuredClone(window.panel._model);
      const g = m.levels[0].rooms.find((r) => r.id === "garden");
      g.furniture = [...(g.furniture ?? []), { type: "garden_path", at: [3, 2], size: [4, 1] }];
      window.panel._model = m;
      window.panel._furn = { room: "garden", index: g.furniture.length - 1 };
      return g.furniture.length - 1;
    });
    await inspector().locator("[data-line-lay]").click();
    let path = (await garden()).furniture[index];
    assert(JSON.stringify(path.line) === JSON.stringify([[1, 2], [5, 2]]), `laid along ${JSON.stringify(path.line)}`);
    await inspector().locator("[data-line-add]").click();
    path = (await garden()).furniture[index];
    assert(path.line.length === 3, `a corner: ${JSON.stringify(path.line)}`);
    // the new corner dragged a metre south on the plan (the view moved up to show the garden)
    await page.evaluate(() => (window.panel._view = { ...window.panel._view, oy: window.panel._view.oy - 400 }));
    await page.evaluate(() => window.panel.updateComplete);
    const handle = page.locator('homeslice-panel circle[data-line-point="1"]');
    const box = await handle.boundingBox();
    const scale = await page.evaluate(() => window.panel._view.scale);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + scale * 0.5, { steps: 3 });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + scale, { steps: 3 });
    await page.mouse.up();
    path = (await garden()).furniture[index];
    assert(Math.abs(path.line[1][1] - 3) < 0.15, `dragged corner: ${JSON.stringify(path.line)}`);
    // its handle follows the line's middle
    assert(Math.abs(path.at[1] - 2.5) < 0.1, `handle: ${JSON.stringify(path.at)}`);
    await inspector().locator("[data-line-smooth]").check();
    assert((await garden()).furniture[index].smooth === true, "not rounded");
    await shot(page, "editor-path-along-line");
    // straight again, and back along its line for what follows
    await inspector().locator("[data-line-straight]").click();
    path = (await garden()).furniture[index];
    assert(!path.line && Math.abs(path.size[0] - 4) < 0.01, `straight: ${JSON.stringify(path)}`);
    await inspector().locator("[data-line-lay]").click();
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a hedge planted beside the path and an LED strip along it, both on lines of their own", async () => {
    const before = (await garden()).furniture.length;
    const path = (await garden()).furniture.at(-1);
    await inspector().locator('[data-plant-hedge="1"]').click();
    let g = await garden();
    const hedge = g.furniture[before];
    assert(hedge?.type === "hedge" && hedge.line?.length === path.line.length, `hedge: ${JSON.stringify(hedge)}`);
    // beside the path, clear of it (the path runs east: its left is north)
    assert(hedge.line[0][1] < path.line[0][1] - 0.7, `hedge beside: ${JSON.stringify(hedge.line)} / ${JSON.stringify(path.line)}`);
    // back to the path: an LED strip along it from a light of the house
    await page.evaluate((i) => (window.panel._furn = { room: "garden", index: i }), before - 1);
    await inspector().locator("[data-strip-along]").selectOption("light.hall");
    g = await garden();
    const strip = g.lights.find((l) => l.entity === "light.hall");
    assert(strip?.type === "strip" && strip.line?.length === path.line.length && strip.height === 0.05, `strip: ${JSON.stringify(strip)}`);
    // the house as the card builds it takes it all
    const issues = await page.evaluate(() => window.panel.issues().filter((i) => i.severity === "error").map((i) => i.message));
    assert(issues.length === 0, issues.join(" | "));
    await shot(page, "editor-hedge-and-strip-along-path");
    assert(errors.length === 0, errors.join(" | "));
  });
});
