// the floor plan turned by quarter turns (`plan_turn`): one floor, all side by side, and switching from the 3D house
import { test } from "@playwright/test";
import { act, assert, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 1100, height: 700 };
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
/** Where a room's name is on the screen. */
const at = async (page, name) => {
  const b = await page.locator("homeslice-card .label button.name", { hasText: name }).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2, b];
};
const seen = (page) => page.evaluate(() => ({ azimuth: window.card.renderer.orientation.azimuth, elevation: window.card.renderer.orientation.elevation, level: window.card._level }));
/** From the kitchen to the living room, on the screen. */
const way = async (page) => {
  const [a, b] = [await at(page, "Kitchen"), await at(page, "Living Room")];
  return [b[0] - a[0], b[1] - a[1]];
};

test.describe.serial("the plan turned", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("one floor: rooms go round clockwise, names stay upright, taps follow", async () => {
    const ways = {};
    for (const turn of [0, 90, 180, 270]) {
      const { page, errors } = await open(fixture, { mode: "plan", plan_turn: turn }, size);
      await settled(page);
      ways[turn] = await way(page);
      const name = (await at(page, "Living Room"))[2];
      assert(name.width > name.height * 2, `the name isn't upright: ${JSON.stringify(name)}`);
      await shot(page, `card-plan-turn-${turn}`);
      // a tap on the room's floor, beside its name, opens that room
      const spot = await page.evaluate(() => {
        const c = window.card;
        const r = c.rooms.find((x) => x.key === "ground/living");
        const p = c.renderer.project("ground", [r.room.polygon[0][0] + 0.4, r.room.polygon[0][1] + 0.4]);
        const box = c.shadowRoot.querySelector("canvas").getBoundingClientRect();
        return [box.x + p.x, box.y + p.y];
      });
      await page.mouse.click(...spot);
      await page.waitForFunction(() => window.card._popup, null, { timeout: 5000 });
      assert((await page.evaluate(() => window.card._popup.key)) === "ground/living", `turned by ${turn}, a tap opens ${await page.evaluate(() => window.card._popup.key)}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
    // clockwise on a screen (y down): (x, y) becomes (-y, x)
    const [x, y] = ways[0];
    const like = (a, b) => Math.sign(Math.round(a / 20)) === Math.sign(Math.round(b / 20));
    assert(like(ways[90][0], -y) && like(ways[90][1], x) && like(ways[180][0], -x) && like(ways[180][1], -y) && like(ways[270][0], y) && like(ways[270][1], -x), JSON.stringify(ways));
  });

  test("all floors: still side by side, the ground floor on the left, none over another", async () => {
    for (const turn of [90, 180, 270]) {
      const { page, errors } = await open(fixture, { mode: "plan", floors: "all", plan_turn: turn }, size);
      await settled(page);
      const floors = await page.evaluate(() => {
        const c = window.card;
        return c.house.levels.map((l) => {
          const xs = l.outer.map((p) => c.renderer.project(l.id, p));
          return { left: Math.min(...xs.map((p) => p.x)), right: Math.max(...xs.map((p) => p.x)), middle: xs.reduce((s, p) => s + p.y, 0) / xs.length };
        });
      });
      assert(floors[0].left > 0 && floors[0].right < floors[1].left && floors[1].right < size.width && Math.abs(floors[0].middle - floors[1].middle) < 60, `turned by ${turn}: ${JSON.stringify(floors)}`);
      await shot(page, `card-plan-turn-all-${turn}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("one floor and all floors each their own way; what lies beside a floor isn't under the next", async () => {
    const drive = (f) => {
      f.model.levels[0].rooms.push({ id: "drive", kind: "outdoor", rect: [0, -6, 8, 6] });
      return f;
    };
    const { page, errors } = await open(fixture, { mode: "plan", plan_turn: { one: 90, all: 0 } }, size, drive);
    await settled(page);
    assert((await seen(page)).azimuth === 90, `one floor: ${JSON.stringify(await seen(page))}`);
    await page.locator("homeslice-card nav.levels button", { hasText: "All floors" }).click();
    await settled(page);
    assert((await seen(page)).azimuth === 180, `all floors: ${JSON.stringify(await seen(page))}`);
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await settled(page);
    assert(JSON.stringify(await seen(page)) === '{"azimuth":90,"elevation":90,"level":"first"}', `a floor again: ${JSON.stringify(await seen(page))}`);
    // turned, the driveway in front lies to the right of the ground floor: the first floor starts after it
    await page.evaluate(() => { window.card.setConfig({ ...window.card.baseConfig, floors: "all", plan_turn: 90 }); window.card.hass = window.card.hass; });
    await settled(page);
    const [drives, first] = await page.evaluate(() => {
      const c = window.card;
      const xs = (id, poly) => poly.map((p) => c.renderer.project(id, p).x);
      return [Math.max(...xs("ground", c.house.levels[0].rooms.find((r) => r.id === "drive").polygon)), Math.min(...xs("first", c.house.levels[1].outer))];
    });
    await shot(page, "card-plan-turn-driveway");
    assert(drives < first, `the driveway ends at ${drives}, the first floor starts at ${first}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the house in 3D and the tilted plan keep their angle; the plan is turned whenever it shows", async () => {
    const { page, errors } = await open(fixture, { plan_turn: 90, view: { azimuth: 220 }, controls: [{ position: "top_right", items: ["modes"] }, { items: ["floors"] }] }, size);
    const press = async (id) => {
      await page.locator(`homeslice-card [data-control="mode:${id}"]`).click();
      await settled(page);
    };
    assert((await seen(page)).azimuth === 220, JSON.stringify(await seen(page)));
    await press("plan");
    assert(JSON.stringify(await seen(page)) === '{"azimuth":90,"elevation":90,"level":"ground"}', `plan: ${JSON.stringify(await seen(page))}`);
    await act(page, () => page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click());
    assert(JSON.stringify(await seen(page)) === '{"azimuth":90,"elevation":90,"level":"first"}', `upstairs: ${JSON.stringify(await seen(page))}`);
    await press("tilted");
    assert((await seen(page)).azimuth === 180, `tilted: ${JSON.stringify(await seen(page))}`);
    await press("3d");
    await act(page, () => page.locator("homeslice-card nav.levels button", { hasText: "All floors" }).click());
    assert((await seen(page)).azimuth === 220, `3D again: ${JSON.stringify(await seen(page))}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("in the card's editor: where the card is a plan or has a button for one", async () => {
    const { page, errors } = await open(fixture, {}, size);
    const editor = async (config) => {
      await page.evaluate(([f, c]) => { window.cardEditor?.remove(); return window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", ...c }); }, [loadFixture(fixture), config]);
      await page.waitForFunction(() => window.cardEditor.shadowRoot.querySelector("[data-plan-turn]"));
    };
    const turn = page.locator("homeslice-card-editor [data-plan-turn]");
    await editor({});
    assert(!(await turn.isVisible()), "offered on a card without a plan");
    await editor({ controls: [{ items: ["modes"] }] });
    assert(await turn.isVisible(), "not offered with a button for the plan");
    await editor({ mode: "plan" });
    const last = () => page.evaluate(() => window.editorConfigs.at(-1).plan_turn);
    await turn.selectOption("270");
    assert((await last()) === 270, `turned: ${await last()}`);
    await turn.selectOption("0");
    assert((await last()) === undefined, `as drawn: ${await last()}`);
    // all floors their own way, and like one floor again
    const all = page.locator("homeslice-card-editor [data-plan-turn-all]");
    await turn.selectOption("90");
    await all.selectOption("0");
    assert(JSON.stringify(await last()) === '{"one":90,"all":0}', JSON.stringify(await last()));
    await turn.selectOption("270");
    assert(JSON.stringify(await last()) === '{"one":270,"all":0}', JSON.stringify(await last()));
    await all.selectOption("");
    assert((await last()) === 270, JSON.stringify(await last()));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
