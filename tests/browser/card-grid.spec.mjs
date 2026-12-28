// the card's controls in a grid: one width, the same columns for every floor, fewer where they don't fit (#148)
import { test } from "@playwright/test";
import { assert, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const below = (more = {}) => ({ hide: ["light"], controls: [{ position: "below", layout: "grid", items: ["rooms"], ...more }] });
const start = async (config, width = 1200) => {
  const got = await open(fixture, config, { width, height: 1000 }, undefined, { icons: true });
  await got.page.waitForTimeout(400);
  return got;
};
/** The buttons of the grid: where each is, and whether anything of it sticks out. */
const cells = (page) =>
  page.locator("homeslice-card .grid :is(.pair, .line > button, .group.grid > button)").evaluateAll((l) =>
    l.map((x) => {
      const r = x.getBoundingClientRect();
      const out = [...x.querySelectorAll("*")].some((y) => y.getBoundingClientRect().right > r.right + 1);
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: r.width, out };
    }),
  );

test.describe.serial("controls in a grid", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("below the house: columns in line from floor to floor, over the whole card; fewer where they don't fit", async () => {
    // (the demo house: 3 rooms upstairs, 4 on the ground floor)
    for (const [name, more, width, columns] of [
      ["tiles", { style: "tiles" }, 1200, 4],
      ["tiles-2", { style: "tiles", columns: 2 }, 1200, 2],
      ["tiles-6", { style: "tiles", columns: 6 }, 1200, 6],
      ["badges", {}, 1200, 4],
      ["tiles-tablet", { style: "tiles" }, 600, 3],
      ["tiles-phone", { style: "tiles", columns: 4 }, 390, 2],
      ["badges-phone", {}, 390, 2],
    ]) {
      const { page, errors } = await start(below(more), width);
      const all = await cells(page);
      const say = `${name}: ${JSON.stringify(all)}`;
      const strip = await page.locator("homeslice-card .groups.below").evaluate((g) => (({ left, right, width }) => ({ left, right, width }))(g.getBoundingClientRect()));
      const lefts = [...new Set(all.map((c) => c.left))].sort((a, b) => a - b);
      assert(all.length === 7 && lefts.length === Math.min(columns, 4) && all.every((c) => Math.abs(c.width - (strip.width - (columns - 1) * 8) / columns) < 1.5 && !c.out), `${JSON.stringify(strip)} ${say}`);
      assert(lefts[0] - strip.left < 1.5 && (columns > 4 || strip.right - Math.max(...all.map((c) => c.right)) < 1.5), `the whole width, ${say}`);
      const names = await page.locator("homeslice-card .grid .line-name").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().bottom <= x.nextElementSibling.getBoundingClientRect().top));
      assert(names.length === 2 && names.every(Boolean), `the floors' names, ${say}`);
      await shot(page, `card-grid-${name}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("in a corner two columns, or as asked; on a phone on the card; a bar has a line", async () => {
    const items = ["all_off", "menu", "walk", { entity: "light.kitchen", name: "Kitchen" }];
    for (const [width, style, columns] of [[900, "badges", undefined], [900, "tiles", 3], [390, "tiles", undefined], [390, "badges", 4]]) {
      const { page, errors } = await start({ controls: [{ position: "bottom_right", layout: "grid", style, ...(columns ? { columns } : {}), items: [...items, { modes: ["3d", "plan"] }] }] }, width);
      const all = await cells(page);
      const say = `${width} ${style} ${columns}: ${JSON.stringify(all)}`;
      const wrap = await page.locator("homeslice-card .wrap").evaluate((g) => (({ left, right }) => ({ left, right }))(g.getBoundingClientRect()));
      assert(all.length === 4 && all.filter((c) => c.top === all[0].top).length === (columns ?? 2) && all.every((c) => Math.abs(c.width - all[0].width) < 1 && c.left >= wrap.left && c.right <= wrap.right && !c.out), `${JSON.stringify(wrap)} ${say}`);
      const bar = await page.locator("homeslice-card .grid .joined").boundingBox();
      assert(Math.abs(bar.width - (Math.max(...all.map((c) => c.right)) - Math.min(...all.map((c) => c.left)))) < 2 && bar.y > all[0].top, `the bar ${JSON.stringify(bar)}, ${say}`);
      await shot(page, `card-grid-corner-${width}-${style}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the card's editor", async () => {
    const { page, errors } = await start({});
    await page.evaluate(([f, c]) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: c }), [loadFixture(fixture), [{ position: "below", items: ["rooms"] }]]);
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const group = section.locator('[data-control-group="0"]');
    await group.locator("summary").click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    const columns = group.locator("[data-group-columns]");
    assert(!(await columns.count()), "columns without a grid");
    await group.locator('[data-group-field="layout"]').selectOption("grid");
    await columns.fill("4");
    await columns.blur();
    assert((await last()) === '[{"position":"below","items":["rooms"],"layout":"grid","columns":4}]', await last());
    await group.screenshot({ path: "test-results/card-grid-editor.png" });
    await group.locator('[data-group-field="layout"]').selectOption("auto");
    assert((await last()) === '[{"position":"below","items":["rooms"]}]', await last());
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
