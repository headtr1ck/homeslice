// actions for this card: a tap in another card on it (`fire-dom-event` with `homeslice:`), and homeslice.show with a mode and a look
import { test } from "@playwright/test";
import { assert, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 900, height: 700 };
const overlays = [{ card: { type: "tile", entity: "light.kitchen" }, top: "10px", right: "10px", width: "200px" }];
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
/** What HA's cards do with `tap_action: { action: fire-dom-event, homeslice: … }`; whether anything outside the card heard of it. */
const tap = async (page, homeslice, from = ".card-overlay .fake-card") => {
  const heard = await page.evaluate(
    ([homeslice, from]) => {
      let heard = false;
      window.addEventListener("ll-custom", () => (heard = true), { once: true });
      const node = window.card.shadowRoot.querySelector(from);
      node.dispatchEvent(new CustomEvent("ll-custom", { detail: { action: "fire-dom-event", homeslice }, bubbles: true, composed: true }));
      return heard;
    },
    [homeslice, from],
  );
  await settled(page);
  return heard;
};
const shown = (page) =>
  page.evaluate(() => {
    const { mode, look, energy } = window.card.config;
    return [mode ?? "3d", look ?? "day", window.card._level ?? "all", ...(energy ? ["energy"] : []), window.card._popup?.key ?? "-"].join(" ");
  });
const is = async (page, expected, what) => assert((await shown(page)) === expected, `${what}: ${await shown(page)}`);
const camera = (page) => page.evaluate(() => JSON.stringify(window.card.renderer.camera.matrixWorld.elements.map((x) => +x.toFixed(4))));
const show = async (page, data) => {
  await page.evaluate((d) => window.card.hass.show(d), data);
  await settled(page);
};
const over = async (page) => {
  await page.evaluate(() => { window.card.lastTouch = 0; return window.card.endEvent(); });
  await settled(page);
};

test.describe.serial("actions for the card", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a card on the house opens a room's panel, on this card only; the camera stays", async () => {
    const { page, errors } = await open(fixture, { overlays }, size);
    await page.waitForSelector("homeslice-card .card-overlay .fake-card");
    const before = await camera(page);
    assert(!(await tap(page, { room: "ground/kitchen" })), "the action left the card");
    await is(page, "3d day all ground/kitchen", "the kitchen");
    await shot(page, "card-actions-room");
    assert((await camera(page)) === before, "the camera moved");
    // from there to another, by its id; one there isn't changes nothing
    await tap(page, { room: "living" });
    await is(page, "3d day all ground/living", "the living room");
    await tap(page, { room: "attic" });
    await is(page, "3d day all ground/living", "no such room");
    await page.evaluate(() => window.card.closePopup());
    // another card's own event is none of ours
    const other = await page.evaluate(() => {
      let heard = 0;
      window.addEventListener("ll-custom", () => heard++, { once: true });
      window.card.shadowRoot.querySelector(".fake-card").dispatchEvent(new CustomEvent("ll-custom", { detail: { action: "fire-dom-event", browser_mod: {} }, bubbles: true, composed: true }));
      return heard;
    });
    assert(other === 1, "an event for someone else was kept");
    // no panels on this card
    await page.evaluate(() => { window.card.setConfig({ ...window.card.baseConfig, room_panel: false }); window.card.hass = window.card.hass; });
    await settled(page);
    await tap(page, { room: "kitchen" });
    await is(page, "3d day all -", "room_panel: false");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("it shows a floor, a mode and a look, until something else is chosen or the start view", async () => {
    const { page, errors } = await open(fixture, { overlays, remember: true, controls: [{ position: "bottom_right", items: ["looks"] }, { items: ["floors"] }] }, size);
    await page.waitForSelector("homeslice-card .card-overlay .fake-card");
    await tap(page, { level: "first", look: "blueprint" });
    await is(page, "3d blueprint first -", "blueprint upstairs");
    assert((await page.locator("homeslice-card .group button.active").evaluateAll((l) => l.map((b) => b.dataset.control).join())) === "look:blueprint", "the card's own button isn't marked");
    await tap(page, { mode: "plan" });
    await is(page, "plan blueprint first -", "as a plan");
    await tap(page, { mode: "upside-down", level: "cellar" });
    await is(page, "plan blueprint first -", "neither there");
    // the card's own button counts from now on
    await page.locator('homeslice-card [data-control="look:night"]').click();
    await settled(page);
    await is(page, "plan night first -", "night picked");
    await page.evaluate(() => window.card.returnHome());
    await settled(page);
    await is(page, "3d night all -", "the start view, the look remembered");
    await tap(page, { energy: true, level: "overview" });
    await is(page, "3d night all energy -", "the energy");
    await tap(page, { energy: false });
    await is(page, "3d night all -", "no energy");
    assert(!errors.length, errors.join("\n"));
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("what the card can do itself: the search, the start view", async () => {
    const book = (f) => { f.model.levels[0].rooms[0].info = { note: "Painted in May" }; return f; };
    const { page, errors } = await open(fixture, { overlays, search: false }, size, book);
    await page.waitForSelector("homeslice-card .card-overlay .fake-card");
    await tap(page, { room: "kitchen" });
    assert(!(await page.locator("homeslice-card .search-open").count()), "search: false has its button");
    await tap(page, { do: "search" });
    await is(page, "3d day all -", "the panel closed");
    assert(await page.locator("homeslice-card .search input").isVisible(), "the search");
    await tap(page, { level: "first", mode: "plan" });
    await is(page, "plan day first -", "a plan upstairs");
    await tap(page, { do: "home" });
    await is(page, "3d day all -", "the start view");
    assert(!(await page.locator("homeslice-card .search input").count()), "the search is still open");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a card beside the house steers it too: every house on the page, and it counts as using them (#148)", async () => {
    const { page, errors } = await open(fixture, { overlays, idle_return: 60 }, size);
    await page.waitForSelector("homeslice-card .card-overlay .fake-card");
    // a second house, and a card of the dashboard's own
    await page.evaluate(async () => {
      const other = document.createElement("homeslice-card");
      other.setConfig({ type: "custom:homeslice-card" });
      const rendered = new Promise((r) => other.addEventListener("homeslice-rendered", r, { once: true }));
      const tile = document.createElement("div");
      tile.id = "tile";
      document.getElementById("root").append(other, tile);
      other.hass = window.card.hass;
      window.other = other;
      await rendered;
    });
    const beside = (homeslice) =>
      page.evaluate((homeslice) => {
        document.getElementById("tile").dispatchEvent(new CustomEvent("ll-custom", { detail: { action: "fire-dom-event", homeslice }, bubbles: true, composed: true }));
      }, homeslice);
    const other = () => page.evaluate(() => window.other._popup?.key ?? "-");
    // nobody has touched the card for long: the tap beside it is the first
    await page.evaluate(() => (window.card.idleSince = Date.now() - 600000));
    await beside({ room: "kitchen" });
    await page.evaluate(() => window.card.kioskTick());
    await settled(page);
    await is(page, "3d day all ground/kitchen", "from beside the house");
    assert((await other()) === "ground/kitchen", `the other house: ${await other()}`);
    await page.evaluate(() => { window.card.closePopup(); window.other.closePopup(); });
    // left alone, it goes back to the start view
    await beside({ level: "first", look: "night" });
    await settled(page);
    await is(page, "3d night first -", "upstairs at night");
    await page.evaluate(() => { window.card.idleSince = Date.now() - 600000; window.card.kioskTick(); });
    await settled(page);
    await is(page, "3d day all -", "idle");
    // from a card on the one house: that one only
    await tap(page, { room: "living" });
    await is(page, "3d day all ground/living", "from on the house");
    assert((await other()) === "-", `the other house followed: ${await other()}`);
    // gone from the page: it listens no more
    await page.evaluate(() => window.other.remove());
    await beside({ room: "kitchen" });
    assert((await other()) === "-", "a house that is gone followed");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("homeslice.show with the room's panel, closed when it is over; homeslice.home", async () => {
    const { page, errors } = await open(fixture, {}, size);
    await show(page, { area_id: "kids_room", panel: true, mode: "plan", seconds: 600 });
    await is(page, "plan day first first/kids", "the panel");
    await over(page);
    await is(page, "3d day all -", "over");
    // someone is using it: the panel stays
    await show(page, { area_id: "kitchen", panel: true, seconds: 600 });
    await page.evaluate(() => { window.card.lastTouch = Date.now(); return window.card.endEvent(); });
    await settled(page);
    await is(page, "3d day ground ground/kitchen", "in use");
    await show(page, { area_id: "kids_room", panel: true, look: "night", seconds: 600 });
    await is(page, "3d night first first/kids", "another room");
    await show(page, { home: true });
    await is(page, "3d day all -", "home");
    assert(!(await page.locator("homeslice-card .event").count()), "the banner is still there");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's own buttons and entities can do it too", async () => {
    const action = (homeslice) => ({ action: "fire-dom-event", homeslice });
    const { page, errors } = await open(
      fixture,
      { controls: [{ position: "bottom_right", items: [{ name: "Upstairs", tap_action: action({ level: "first" }), hold_action: action({ room: "kitchen" }) }, { entity: "light.kitchen", tap_action: action({ room: "kitchen" }) }] }] },
      size,
    );
    await page.locator("homeslice-card .group button", { hasText: "Upstairs" }).click();
    await settled(page);
    await is(page, "3d day first -", "upstairs");
    await page.locator("homeslice-card .group button").last().click();
    await settled(page);
    await is(page, "3d day first ground/kitchen", "the entity's button");
    assert(!(await calls(page)).length, `calls: ${JSON.stringify(await calls(page))}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("an action for one card leaves the others", async () => {
    const { page, errors } = await open(fixture, { name: "hall_tablet" }, size, undefined, { icons: true });
    await show(page, { area_id: "kitchen", panel: true, card: ["bedroom"] });
    await show(page, { message: "Dinner", card: ["bedroom"] });
    await is(page, "3d day all -", "for another card");
    assert(!(await page.locator("homeslice-card .event").count()), "another card's message");
    await show(page, { area_id: "kitchen", panel: true, card: ["bedroom", "hall_tablet"] });
    await is(page, "3d day ground ground/kitchen", "for this one");
    await show(page, { home: true, card: ["bedroom"] });
    await is(page, "3d day ground ground/kitchen", "another card goes home");
    await show(page, { home: true });
    await is(page, "3d day all -", "every card goes home");
    // the name, in the card's editor
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture(fixture));
    const field = page.locator("homeslice-card-editor [data-name]");
    await page.locator('homeslice-card-editor details[data-section="kiosk"] > summary').click();
    const last = () => page.evaluate(() => window.editorConfigs.at(-1)?.name);
    await field.fill(" hall_tablet ");
    await field.blur();
    assert((await last()) === "hall_tablet", `the name: ${await last()}`);
    await page.locator('homeslice-card-editor details[data-section="kiosk"]').screenshot({ path: "test-results/card-actions-name.png" });
    await field.fill("");
    await field.blur();
    assert((await last()) === undefined, `no name: ${await last()}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("homeslice.show goes close to the room, then back; its floor button shows all of the floor", async () => {
    /** How much of the card's width or height a room fills (its larger share), and whether all of it is on the card. */
    const room = (page, level, id) =>
      page.evaluate(([level, id]) => {
        const c = window.card;
        const at = c.rooms.find((x) => x.key === `${level}/${id}`).room.polygon.map((p) => c.renderer.project(level, p));
        const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
        const { width, height } = c.renderer.size;
        const share = Math.max((Math.max(...xs) - Math.min(...xs)) / width, (Math.max(...ys) - Math.min(...ys)) / height);
        return { share, all: Math.min(...xs) >= 0 && Math.min(...ys) >= 0 && Math.max(...xs) <= width && Math.max(...ys) <= height };
      }, [level, id]);
    const close = async (page, id, what, level = "ground") => {
      const r = await room(page, level, id);
      assert(r.all && r.share > 0.5, `${what}: ${JSON.stringify(r)}`);
    };
    const { page, errors } = await open(fixture, {}, size, undefined, { icons: true });
    const floorButton = async (text) => {
      await page.locator("homeslice-card nav.levels button", { hasText: text }).click();
      await settled(page);
    };
    await floorButton("Ground Floor");
    const floor = await camera(page);
    // (measured now: the models that loaded since the start count, too)
    await floorButton("All floors");
    const house = await camera(page);

    await show(page, { area_id: "kitchen", seconds: 600 });
    await is(page, "3d day ground -", "the kitchen");
    await close(page, "kitchen", "the kitchen");
    await shot(page, "card-actions-close");
    // the house built again (an edit, a layer): still there
    const there = await camera(page);
    await page.evaluate(() => { const c = window.card; c.loadedFor = undefined; c.hass = c.hass; });
    await settled(page);
    assert((await camera(page)) === there, "built again, the camera left the kitchen");
    // another room of the floor, then the first ends: back to the whole house
    await show(page, { area_id: "living_room", seconds: 600 });
    await close(page, "living", "the living room");
    await over(page);
    await is(page, "3d day all -", "over");
    assert((await camera(page)) === house, "not back at the house");

    // its floor's button: all of the floor, and only then the whole house
    await show(page, { area_id: "kitchen", seconds: 600 });
    await floorButton("Ground Floor");
    await is(page, "3d day ground -", "the floor's button");
    assert((await camera(page)) === floor, "not all of the floor");
    // from the floor itself: back to it
    await show(page, { area_id: "kitchen", seconds: 600 });
    await close(page, "kitchen", "from its floor");
    await show(page, { home: true });
    await floorButton("Ground Floor");
    await show(page, { area_id: "kitchen", seconds: 600 });
    await over(page);
    await is(page, "3d day ground -", "back to the floor");
    assert((await camera(page)) === floor, "not back at all of the floor");
    // a floor: all of it
    await show(page, { area_id: "kitchen", seconds: 600 });
    await show(page, { floor_id: "ground_floor", seconds: 600 });
    assert((await camera(page)) === floor, "asked for the floor");
    await show(page, { home: true });

    // on the plan, and in the night look
    await show(page, { area_id: "kids_room", mode: "plan", look: "night", seconds: 600 });
    await close(page, "kids", "on the plan", "first");
    await show(page, { area_id: "kitchen", look: "night", seconds: 600 });
    await close(page, "kitchen", "at night");
    await over(page);
    assert((await camera(page)) === house, "not back from the night");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("homeslice.show in a mode and a look, for a while", async () => {
    const { page, errors } = await open(fixture, {}, size);
    await show(page, { area_id: "kids_room", mode: "plan", look: "night", seconds: 600 });
    await is(page, "plan night first -", "the kids' room on the plan");
    assert((await page.locator("homeslice-card .event").textContent()).includes("Kids Room"), "its name");
    await over(page);
    await is(page, "3d day all -", "back again");
    // without a place: where the card is, nothing written on it; the next one replaces it
    await show(page, { look: "blueprint", seconds: 600 });
    await is(page, "3d blueprint all -", "only a look");
    assert(!(await page.locator("homeslice-card .event").count()), "a banner without a text");
    await show(page, { area_id: "kitchen", seconds: 600 });
    await is(page, "3d day ground -", "the kitchen as the card is");
    await over(page);
    await is(page, "3d day all -", "back from the kitchen");
    // a place this card doesn't have
    await show(page, { area_id: "attic", look: "night" });
    await is(page, "3d day all -", "not on this card");
    // someone uses the card meanwhile: they keep the floor, the mode goes
    await show(page, { mode: "tilted", area_id: "kids_room", seconds: 600 });
    await page.evaluate(() => { window.card.lastTouch = Date.now(); return window.card.endEvent(); });
    await settled(page);
    await is(page, "3d day first -", "in use");
    // another dashboard tab and back: over as well
    await show(page, { look: "night", seconds: 600 });
    await is(page, "3d night first -", "at night");
    await page.evaluate(() => { const { card } = window; const at = card.parentElement; card.remove(); at.append(card); card.hass = card.hass; });
    await settled(page);
    await is(page, "3d day first -", "after another tab");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
