// a room's panel laid out by the card's `popups:`: its width, its columns, cards over several of them, no temperature
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const card = (entity, columns) => ({ type: "tile", entity, ...(columns ? { grid_options: { columns } } : {}) });
const cards = [card("light.living_room", "full"), card("cover.kitchen"), card("light.kitchen", 24), card("light.kids", 6), card("light.hall", 36), card("light.bedroom")];
/** The panel opened: its width, and its cards as rows of [column, columns]. */
const layout = async (page, room = "ground/living") => {
  await page.evaluate((room) => window.card.openPopup(room), room);
  await page.locator("homeslice-card .popup .cards > *").first().waitFor();
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const root = window.card.shadowRoot;
    const popup = root.querySelector(".popup");
    const rows = [...root.querySelectorAll(".popup .cards")].map((grid) => {
      const track = parseFloat(getComputedStyle(grid).gridTemplateColumns);
      const at = grid.getBoundingClientRect();
      const out = [];
      let top = null;
      for (const el of grid.children) {
        const b = el.getBoundingClientRect();
        if (top === null || b.top > top + 2) out.push([]);
        top = b.top;
        out.at(-1).push([Math.round((b.left - at.left) / (track + 8)), Math.round((b.width + 8) / (track + 8))]);
      }
      return JSON.stringify(out);
    });
    return { width: popup.offsetWidth, rows, wide: popup.scrollWidth > popup.clientWidth, temperature: !!popup.querySelector(".temp"), columns: getComputedStyle(root.querySelector(".popup .cards")).gridTemplateColumns.split(" ").length };
  });
};

test.describe.serial("a room's panel in columns", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("as many columns as fit, at most as many as set; cards over several of them, all in their order", async () => {
    const popups = (more) => ({ popups: { living: { mode: "replace", cards, ...more } } });
    for (const [size, more, width, rows] of [
      // three columns: the whole row, 1 + 2, 1 and then a row of three
      [1400, {}, 1100, "[[[0,3]],[[0,1],[1,2]],[[0,1]],[[0,3]],[[0,1]]]"],
      [1400, { columns: 2, width: 900 }, 900, "[[[0,2]],[[0,1]],[[0,2]],[[0,1]],[[0,2]],[[0,1]]]"],
      [1600, { columns: 4, width: 1400 }, 1400, "[[[0,4]],[[0,1],[1,2],[3,1]],[[0,3],[3,1]]]"],
      // a tablet upright: two columns; a small one and a phone: one
      [768, { columns: 3 }, 720, "[[[0,2]],[[0,1]],[[0,2]],[[0,1]],[[0,2]],[[0,1]]]"],
      [390, { columns: 3, width: 900 }, 390, "[[[0,1]],[[0,1]],[[0,1]],[[0,1]],[[0,1]],[[0,1]]]"],
    ]) {
      const { page, errors } = await open(fixture, popups(more), { width: size, height: 900 });
      const l = await layout(page);
      const what = `${size}px, ${JSON.stringify(more)}: ${JSON.stringify(l)}`;
      assert(l.width === width && l.rows.join() === rows && !l.wide && l.temperature, what);
      await shot(page, `card-popup-columns-${size}-${more.columns ?? "fit"}`);
      // around the sizes where a column more fits: never wider than the panel
      if (size === 1400 && more.columns)
        for (const w of [610, 640, 646, 700, 905, 912, 1000]) {
          await page.setViewportSize({ width: w, height: 900 });
          assert(!(await layout(page)).wide, `too wide at ${w}px`);
        }
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the panel's own cards laid out, without the temperature; other rooms as before", async () => {
    const { page, errors } = await open(fixture, { popups: { living_room: { columns: 1, width: 500, temperature: false } } }, { width: 1400, height: 900 });
    const living = await layout(page);
    assert(living.width === 500 && living.columns === 1 && living.rows.length > 1 && !living.temperature, JSON.stringify(living));
    const bedroom = await layout(page, "first/bedroom");
    assert(bedroom.width === 1100 && bedroom.columns === 3 && bedroom.temperature, JSON.stringify(bedroom));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
