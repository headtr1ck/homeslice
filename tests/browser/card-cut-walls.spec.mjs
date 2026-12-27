// which walls are cut down so one can look in (`view.cut_walls`): in front, none, or all
import { test } from "@playwright/test";
import { assert, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
/** How many of the walls' upper parts show, and what hangs on an inner wall. */
const look = (page) =>
  page.evaluate(() => {
    const r = window.card.renderer;
    const seen = r.cuttables.filter((c) => c.mesh.visible).length;
    return { seen, all: r.cuttables.length, hanging: r.hanging.length };
  });

test.describe.serial("the walls cut away", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("in front as before, none, or all with the inner ones, from any angle; a plan stays as it is", async () => {
    // (a TV on the wall between the hall and the kitchen)
    const furnish = (f) => {
      f.model.levels[0].rooms.find((r) => r.id === "kitchen").furniture = [{ type: "tv", model: "modern:tv_wall", at: [0.12, 2], rotation: 270, size: [1.2, 0.08], height: 0.7, elevation: 1, mount: "wall" }];
      return f;
    };
    const at = {};
    for (const [name, config] of [
      ["default", {}],
      ["front", { view: { cut_walls: "front" } }],
      ["none", { view: { cut_walls: "none" } }],
      ["all", { view: { cut_walls: "all" } }],
      ["steep", { view: { cut_walls: "all", elevation: 80 } }],
      ["plan", { mode: "plan", view: { cut_walls: "all" } }],
    ]) {
      const { page, errors } = await open(fixture, config, { width: 900, height: 700 }, furnish);
      await page.waitForTimeout(800);
      at[name] = await look(page);
      await shot(page, `card-cut-walls-${name}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
    const say = JSON.stringify(at);
    assert(JSON.stringify(at.default) === JSON.stringify(at.front) && at.front.seen > 0 && at.front.seen < at.front.all, `front: ${say}`);
    assert(at.none.seen === at.none.all, `none: ${say}`);
    assert(at.all.seen === 0 && at.steep.seen === 0 && at.all.all > at.front.all && at.all.hanging === at.front.hanging + 1, `all: ${say}`);
    assert(at.plan.seen === at.plan.all, `plan: ${say}`);
  });

  test("in the card's editor, not for a plan", async () => {
    const { page, errors } = await open(fixture, {}, { width: 1100, height: 900 });
    const start = async (config) => {
      await page.evaluate(([f, c]) => { window.cardEditor?.remove(); return window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", ...c }); }, [loadFixture(fixture), config]);
      await page.locator('homeslice-card-editor details[data-section="house"] > summary').click();
    };
    const walls = page.locator("homeslice-card-editor [data-cut-walls]");
    const last = () => page.evaluate(() => window.editorConfigs.at(-1).view?.cut_walls);
    await start({});
    await walls.selectOption("all");
    assert((await last()) === "all", `all: ${await last()}`);
    await walls.selectOption("front");
    assert((await last()) === undefined, `the default is written: ${await last()}`);
    await start({ mode: "plan" });
    assert(!(await walls.isVisible()), "offered for a plan");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
