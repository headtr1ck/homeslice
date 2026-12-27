// the card's controls: modes and looks as a bar each, groups of a corner beside each other; both the way they were (#137)
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const modes = { position: "bottom_left", items: [{ modes: ["3d", "tilted", "plan"] }] };
const looks = { position: "bottom_left", layout: "dropdown", items: ["looks"] };
const rects = (page, sel) => page.evaluate((sel) => [...window.card.shadowRoot.querySelectorAll(sel)].map((x) => x.getBoundingClientRect().toJSON()), sel);
/** The bars: what is in each. */
const bars = (page) => page.locator("homeslice-card .joined").evaluateAll((l) => l.map((b) => [...b.children].map((x) => x.dataset.control).join()).join(" | "));
const start = async (controls, size = { width: 900, height: 700 }) => {
  const got = await open(fixture, { level: "ground", controls }, size, undefined, { icons: true });
  await got.page.waitForTimeout(400);
  return got;
};

test.describe.serial("joined controls", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("modes and looks are bars, what does something is not; floors where asked for; none with joined: false", async () => {
    for (const [group, wanted] of [
      [{ items: ["all_off", { modes: ["3d", "plan"] }, { looks: ["day", "night"] }, "menu", "floors"] }, "mode:3d,mode:plan | look:day,look:night"],
      [{ joined: true, items: ["floors"] }, "first,ground,overview"],
      [{ joined: false, items: ["modes", "looks"] }, ""],
      [{ items: [{ modes: ["plan"] }] }, ""],
    ]) {
      const { page, errors } = await start([{ position: "top_right", ...group }]);
      assert((await bars(page)) === wanted, `${JSON.stringify(group)}: ${await bars(page)}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("a bar's choice works and is filled in", async () => {
    const { page, errors } = await start([modes]);
    const look = (id) => page.locator(`homeslice-card [data-control="mode:${id}"]`).evaluate((b) => getComputedStyle(b).backgroundColor);
    const [chosen, other] = [await look("3d"), await look("plan")];
    assert(chosen !== other, `the chosen one looks like the others: ${chosen}`);
    await page.locator('homeslice-card [data-control="mode:plan"]').click();
    await page.waitForFunction(() => window.card.config.mode === "plan" && !window.card.transitioning);
    await page.evaluate(() => window.card.updateComplete);
    assert((await look("plan")) === chosen && (await look("3d")) === other, "the bar doesn't follow");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("groups of a corner beside each other, stacked on a line of their own; on a phone the open list stays on the card", async () => {
    for (const [device, size] of [["tablet", { width: 900, height: 700 }], ["phone", { width: 390, height: 700 }]])
      for (const corner of ["bottom_left", "bottom_right", "top_right"])
        for (const own of [false, true]) {
          const { page, errors } = await start([{ ...modes, position: corner }, { ...looks, position: corner, ...(own ? { own_line: true } : {}) }], size);
          const [first, second] = await rects(page, ".group");
          const [wrap] = await rects(page, ".wrap");
          const say = `${device}, ${corner}, ${own ? "own line" : "beside"}: ${JSON.stringify([first, second])}`;
          const left = corner.endsWith("left");
          if (own) assert(corner.startsWith("top") ? second.top >= first.bottom : second.bottom <= first.top, say);
          else assert(Math.abs(first.top - second.top) < 1 && (left ? second.left >= first.right : second.right <= first.left), say);
          assert(left ? first.left - wrap.left < 20 : wrap.right - first.right < 20, `the first isn't at the edge, ${say}`);
          await page.locator("homeslice-card .group-open").click();
          await page.waitForTimeout(200);
          const [list] = await rects(page, ".list");
          assert(list.left >= wrap.left && list.right <= wrap.right, `the list off the card: ${JSON.stringify(list)}, ${say}`);
          await shot(page, `card-joined-${device}-${corner}-${own ? "own" : "beside"}`);
          assert(!errors.length, errors.join("\n"));
          await page.close();
        }
  });

  test("what doesn't fit beside goes to the next line, inside the card", async () => {
    const { page, errors } = await start([{ position: "bottom_left", items: ["modes"] }, { position: "bottom_left", items: ["looks"] }], { width: 390, height: 700 });
    const [wrap] = await rects(page, ".wrap");
    const [first, second] = await rects(page, ".group");
    assert(second.bottom <= first.top && [first, second].every((g) => g.left >= wrap.left && g.right <= wrap.right), JSON.stringify([first, second, wrap]));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's editor: both as switches", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate(([f, c]) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: c }), [loadFixture(fixture), [{ items: ["floors"] }, { position: "bottom_left", items: ["modes"] }, { position: "bottom_left", items: ["menu"] }]]);
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    const group = (i) => section.locator(`[data-control-group="${i}"]`);
    for (const i of [0, 1, 2]) await group(i).locator("summary").click();
    const box = (i, id) => group(i).locator(`input[data-id="${id}"]`);
    assert((await box(1, "joined").isChecked()) && !(await box(0, "joined").isChecked()) && !(await box(2, "joined").count()), "joined at first");
    assert(!(await box(0, "own_line").count()) && !(await box(1, "own_line").isChecked()), "a line of its own at first");
    await box(1, "joined").uncheck();
    await box(1, "own_line").check();
    await box(0, "joined").check();
    assert((await last()) === '[{"items":["floors"],"joined":true},{"position":"bottom_left","items":["modes"],"joined":false,"own_line":true},{"position":"bottom_left","items":["menu"]}]', await last());
    await box(1, "joined").check();
    await box(1, "own_line").uncheck();
    await box(0, "joined").uncheck();
    assert((await last()) === '[{"items":["floors"]},{"position":"bottom_left","items":["modes"]},{"position":"bottom_left","items":["menu"]}]', `the usual is written: ${await last()}`);
    await page.close();
  });
});
