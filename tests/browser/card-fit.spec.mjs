// the house keeps clear of the card's buttons: moved aside or a little smaller, on its own
import { test } from "@playwright/test";
import { assert, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const settled = async (page) => {
  await page.waitForTimeout(500);
  // (drawn at the size the card has now: a slow machine takes a moment)
  await page.waitForFunction(() => {
    const c = window.card;
    const size = c.renderer?.size;
    return !c.transitioning && !c._loading && size?.width === c.shadowRoot.querySelector(".wrap")?.clientWidth;
  }, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
/** The corners of the floors (or the one shown) under a button, and off the card; how the picture is moved. */
const look = (page) =>
  page.evaluate(() => {
    const c = window.card;
    const r = c.renderer;
    const at = c.shadowRoot.querySelector("canvas").getBoundingClientRect();
    const buttons = [...c.shadowRoot.querySelectorAll("nav.levels, .controls[data-corner], .clock")].map((b) => b.getBoundingClientRect());
    const levels = c.house.levels.filter((l) => !c._level || l.id === c._level);
    const under = [];
    const off = [];
    for (const l of levels)
      for (const room of l.rooms.filter((x) => x.kind !== "void"))
        room.polygon.forEach((p, i) => {
          // along the wall, too
          const q = room.polygon[(i + 1) % room.polygon.length];
          for (const t of [0, 0.25, 0.5, 0.75]) {
            const s = r.project(l.id, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
            const [x, y] = [at.x + s.x, at.y + s.y];
            if (room.kind === "room" && buttons.some((b) => x > b.left && x < b.right && y > b.top && y < b.bottom)) under.push(room.id);
            if (s.x < 0 || s.y < 0 || s.x > at.width || s.y > at.height) off.push(room.id);
          }
        });
    return { under: [...new Set(under)], off: [...new Set(off)], fit: r.fit, zoom: r.zoom, pan: r.pan };
  });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** A tap in the middle of a room's lamp-free corner opens that room. */
const tap = async (page, level, id) => {
  const spot = await page.evaluate(([level, id]) => {
    const c = window.card;
    const room = c.rooms.find((x) => x.key === `${level}/${id}`).room;
    const p = c.renderer.project(level, [room.polygon[0][0] + 0.4, room.polygon[0][1] + 0.4]);
    const at = c.shadowRoot.querySelector("canvas").getBoundingClientRect();
    return [at.x + p.x, at.y + p.y];
  }, [level, id]);
  await page.mouse.click(...spot);
  await page.waitForFunction(() => window.card._popup, null, { timeout: 5000 });
  const key = await page.evaluate(() => window.card._popup.key);
  await page.evaluate(() => window.card.closePopup());
  return key;
};

test.describe.serial("the house between the buttons", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("nothing covered: as it always was; else beside the buttons, all of it on the card", async () => {
    const bar = { clock: true, controls: [{ items: ["floors"] }, { position: "top_right", items: ["modes", "looks"] }] };
    for (const [name, config, size, moves] of [
      ["overview", {}, [1100, 700], false],
      ["plan", { mode: "plan" }, [1100, 700], false],
      ["turned", { mode: "plan", plan_turn: 90 }, [1100, 700], true],
      ["upright", {}, [760, 1000], true],
      ["floors", { mode: "plan", floors: "all" }, [760, 1000], true],
      ["bar", { mode: "plan", plan_turn: 90, ...bar }, [1100, 700], true],
      ["phone", {}, [390, 800], false],
    ]) {
      const { page, errors } = await open(fixture, config, { width: size[0], height: size[1] });
      await settled(page);
      const l = await look(page);
      const moved = !same(l.fit, { s: 1, x: 0, y: 0 });
      assert(moved === moves && !l.under.length && !l.off.length && l.fit.s >= 0.75, `${name}: ${JSON.stringify(l)}`);
      await shot(page, `card-fit-${name}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("a floor's garden stays on the card with it (#127)", async () => {
    const bar = { clock: true, controls: [{ items: ["floors"] }, { position: "top_right", items: ["modes", "looks"] }] };
    // (its outline may start with corners in one line)
    const corners = (f) => {
      const garden = f.model.levels[0].rooms.find((r) => r.id === "garden");
      delete garden.rect;
      delete garden.awning;
      garden.furniture = [];
      garden.polygon = [[0, 10], [4, 10], [8, 10], [8, 18], [0, 18]];
      return f;
    };
    for (const [name, edit, config] of [["garden", undefined, bar], ["garden-corners", corners, {}]]) {
      const { page, errors } = await open(fixture, { level: "ground", ...config }, { width: 700, height: 560 }, edit, { icons: true });
      await settled(page);
      const l = await look(page);
      assert(!l.under.length && !l.off.length, `${name}: ${JSON.stringify(l)}`);
      await shot(page, `card-fit-${name}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("taps meet what is drawn; another floor, another size; the viewer's zoom and what opens leave it", async () => {
    const config = { mode: "plan", plan_turn: 90, interactive: true, controls: [{ items: ["floors"] }, { position: "top_right", layout: "dropdown", items: ["looks"] }] };
    const { page, errors } = await open(fixture, config, { width: 1100, height: 700 });
    await settled(page);
    assert((await tap(page, "ground", "living")) === "ground/living", "a tap beside the room");
    const label = await page.locator("homeslice-card .label button.name", { hasText: "Kitchen" }).boundingBox();
    const point = await page.evaluate(() => {
      const c = window.card;
      const poly = c.rooms.find((x) => x.key === "ground/kitchen").room.polygon.map((p) => c.renderer.project("ground", p));
      const at = c.shadowRoot.querySelector("canvas").getBoundingClientRect();
      return { left: at.x + Math.min(...poly.map((p) => p.x)), right: at.x + Math.max(...poly.map((p) => p.x)) };
    });
    assert(label.x > point.left && label.x + label.width < point.right, `the kitchen's name at ${JSON.stringify(label)}, the kitchen ${JSON.stringify(point)}`);
    // a list that opens over the house doesn't push it away
    const before = await look(page);
    await page.locator("homeslice-card .group.dropdown > button, homeslice-card .group button[aria-expanded]").first().click();
    await page.evaluate(() => window.card.scheduleDraw());
    await settled(page);
    assert(same((await look(page)).fit, before.fit), "an open list moved the house");
    await page.keyboard.press("Escape");
    // zoomed and moved by the viewer: an ordinary redraw keeps it
    await page.evaluate(() => { window.card.renderer.zoomBy(1.6); window.card.renderer.panBy(60, 20); });
    const mine = await look(page);
    await page.evaluate(() => { window.card.hass = window.card.hass; window.card.scheduleDraw(); });
    await settled(page);
    const still = await look(page);
    assert(still.zoom === mine.zoom && same(still.pan, mine.pan) && same(still.fit, mine.fit), `redrawn: ${JSON.stringify([mine, still])}`);
    // the tablet turned upright, then the other floor
    // back to the start view: the house is where it was, also when a model that loaded since made it larger
    await page.evaluate(() => window.card.renderer.resetView());
    const reset = (await look(page)).fit;
    assert(same(reset, before.fit), `reset: ${JSON.stringify([before.fit, reset])}`);
    await page.setViewportSize({ width: 760, height: 1000 });
    await settled(page);
    let l = await look(page);
    assert(!l.under.length && !l.off.length, `upright: ${JSON.stringify(l)}`);
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await settled(page);
    l = await look(page);
    assert(!l.under.length && !l.off.length, `upstairs: ${JSON.stringify(l)}`);
    assert((await tap(page, "first", "bedroom")) === "first/bedroom", "a tap beside the bedroom");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("an offset of one's own instead, in the card's editor too", async () => {
    const { page, errors } = await open(fixture, { mode: "plan", plan_turn: 90, view: { offset: [10, -5] } }, { width: 1100, height: 700 });
    await settled(page);
    const size = await page.evaluate(() => window.card.renderer.size);
    const at = (await look(page)).fit;
    assert(at.s === 1 && Math.abs(at.x - size.width / 10) < 1 && Math.abs(at.y + size.height / 20) < 1, JSON.stringify([at, size]));
    // in the middle, whatever covers it; and by itself again
    for (const offset of [[0, 0], 0, "auto"]) {
      await page.evaluate((offset) => { window.card.setConfig({ ...window.card.baseConfig, view: { offset } }); window.card.hass = window.card.hass; }, offset);
      await settled(page);
      assert(same((await look(page)).fit, { s: 1, x: 0, y: 0 }) === (offset !== "auto"), `${JSON.stringify(offset)}: ${JSON.stringify(await look(page))}`);
    }

    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture(fixture));
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1)?.view?.offset));
    const editor = page.locator("homeslice-card-editor");
    await editor.locator('details[data-section="house"] > summary').click();
    await editor.locator("[data-offset]").selectOption("own");
    await editor.locator('[data-offset-by="0"]').fill("12");
    await editor.locator('[data-offset-by="0"]').blur();
    await editor.locator('[data-offset-by="1"]').fill("-4");
    await editor.locator('[data-offset-by="1"]').blur();
    assert((await last()) === "[12,-4]", await last());
    await editor.locator("[data-offset]").selectOption("auto");
    assert((await last()) === undefined, await last());
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
