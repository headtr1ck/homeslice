// a room in several parts (part_of): one name, button and popup on the card; merged and separated in the editor
import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { parse } from "yaml";
import { act, assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const house = () => parse(readFileSync("examples/houses/terraced.yaml", "utf8"));
const room = (m, level, id) => m.levels.find((l) => l.id === level).rooms.find((r) => r.id === id);

/** The terraced house (its patio is part of the garden) with the stairs as one room over two floors; the landing has an area of its own. */
const withParts = (f) => {
  f.model = house();
  Object.assign(room(f.model, "first", "landing"), { part_of: "ground/hall", area_id: "landing" });
  f.areas.landing = { area_id: "landing", name: "Landing", floor_id: "first_floor" };
  for (const [id, state, attributes] of [["light.landing", "on", { friendly_name: "Landing", brightness: 200 }], ["sensor.landing", "19.5", { friendly_name: "Landing", device_class: "temperature", unit_of_measurement: "°C" }]]) {
    f.states[id] = { entity_id: id, state, attributes };
    f.entities[id] = { entity_id: id, area_id: "landing" };
  }
  return f;
};
const names = (page) => page.locator("homeslice-card .label button.name").allInnerTexts();
const count = async (page, name) => (await names(page)).filter((n) => n.trim().startsWith(name)).length;

test.describe.serial("rooms in several parts", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("the card shows one room: one name, one button, one popup with everything in it", async () => {
    const { page, errors } = await open(fixture, { controls: [{ items: ["floors"] }, { position: "below", items: ["rooms"] }] }, { width: 1000, height: 1100 }, withParts, { icons: true });
    assert((await count(page, "Garden")) === 1 && (await count(page, "Hall")) === 1 && (await count(page, "Landing")) === 0, `labels: ${await names(page)}`);
    const buttons = (await page.locator("homeslice-card button", { hasText: /^\s*(Garden|Hall|Landing)\s*$/ }).allInnerTexts()).map((x) => x.trim()).sort();
    assert(buttons.filter((x) => x === "Garden").length <= 2 && !buttons.includes("Landing"), `buttons: ${buttons}`);
    const choices = await page.evaluate(() => window.card.roomChoices().map((c) => c.name));
    assert(choices.filter((c) => c === "Garden").length === 1 && choices.filter((c) => c === "Hall").length === 1, `choices: ${choices}`);
    await shot(page, "room-parts-house");
    // on its floor the part has the room's name, and what the part measures
    await act(page, () => page.evaluate(() => window.card.selectLevel("first")));
    assert((await count(page, "Hall")) === 1, `labels upstairs: ${await names(page)}`);
    // a tap on either part opens the same popup, with the lights of both floors
    const lights = [];
    for (const key of ["ground/hall", "first/landing"]) {
      await page.evaluate((key) => window.card.openPopup(key), key);
      lights.push(await page.evaluate(() => [window.card._popup.key, window.card._popup.name, JSON.stringify(window.card._popup.sections.flatMap((s) => s.cards.map((c) => c.entity)))]));
      await page.evaluate(() => window.card.closePopup());
    }
    assert(lights[0].join() === lights[1].join() && lights[0][0] === "ground/hall" && lights[0][2].includes("light.landing") && lights[0][2].includes("light.hall"), JSON.stringify(lights));
    // the lights go together, each part's glow is its own
    const both = await page.evaluate(() => [window.card.roomLights("first/landing"), window.card.partLights(window.card.rooms.find((r) => r.key === "first/landing"))]);
    assert(both[0].includes("light.hall") && both[0].includes("light.landing") && both[1].join() === "light.landing", JSON.stringify(both));
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("showing the room frames its parts on the floor; a card of the room has them all", async () => {
    const { page } = await open(fixture, {}, { width: 1000, height: 900 }, withParts);
    await act(page, () => page.evaluate(() => window.card.showAsked({ area_id: "garden", seconds: 600 })));
    const box = await page.evaluate(() => { const { min, max } = window.card.renderer.box; return [max.x - min.x, max.z - min.z]; });
    assert(Math.abs(box[0] - 5.5) < 0.1 && Math.abs(box[1] - 10) < 0.1, `patio and lawn together: ${box}`);
    await page.close();
    const only = await open(fixture, { rooms: ["hall"] }, { width: 900, height: 900 }, withParts, { icons: true });
    const shown = await only.page.evaluate(() => window.card.rooms.map((r) => r.key));
    assert(shown.join() === "ground/hall,first/landing", `a card of the hall: ${shown}`);
    await shot(only.page, "room-parts-only");
    await only.page.close();
  });

  test("a part standing apart has the name too, unless the card says otherwise", async () => {
    // the front yard as part of the garden behind the house (its patio touches the lawn)
    const yards = (f) => { withParts(f); const front = room(f.model, "ground", "front"); delete front.area_id; front.part_of = "garden"; return f; };
    const { page } = await open(fixture, {}, { width: 1000, height: 920 }, yards, { icons: true });
    const labels = () => page.evaluate(() => window.card._labels.filter((l) => l.name === "Garden").map((l) => [l.key, l.hasLights]));
    assert(JSON.stringify(await labels()) === '[["ground/garden",true],["ground/front",false]]', `labels: ${JSON.stringify(await labels())}`);
    assert((await count(page, "Hall")) === 1, "a staircase over floors still has one name");
    await shot(page, "room-parts-yards");
    await act(page, () => page.evaluate(() => window.card.selectLevel("ground")));
    assert((await count(page, "Garden")) === 2, `labels on the floor: ${await names(page)}`);
    await page.locator("homeslice-card .label button.name", { hasText: "Garden" }).first().click();
    assert((await page.evaluate(() => window.card._popup?.key)) === "ground/garden", "its name opens the room's popup");
    await page.close();
    // a strip of 3 m² out there goes without
    const strip = await open(fixture, {}, { width: 1000, height: 920 }, (f) => { yards(f); const front = room(f.model, "ground", "front"); front.rect = [front.rect[0], front.rect[1] + front.rect[3] - 0.6, 5, 0.6]; delete front.furniture; return f; });
    assert((await count(strip.page, "Garden")) === 1, "a tiny part has no name of its own");
    await strip.page.close();
    const quiet = await open(fixture, { rooms: { front: { name: false } } }, { width: 1000, height: 920 }, yards);
    assert((await count(quiet.page, "Garden")) === 1, "hidden for that part");
    await quiet.page.close();
  });

  test("the editor: merge with a room on another floor, separate it again", async () => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), { ...loadFixture(fixture), model: house() });
    await page.waitForTimeout(600);
    const model = () => page.evaluate(() => window.panel._model);
    const click = (id) => page.evaluate((id) => {
      const p = window.panel.shadowRoot.querySelector(`svg.plan [data-room="${id}"] polygon`).getBoundingClientRect();
      return [p.x + p.width / 2, p.y + p.height * 0.3];
    }, id).then(([x, y]) => page.mouse.click(x, y));
    const at = (level, id) => page.evaluate(([level, id]) => { window.panel._level = level; window.panel._room = id; return window.panel.updateComplete; }, [level, id]);
    // the garden's two parts, each a click away
    await at("ground", "patio");
    assert((await page.locator("homeslice-panel [data-part]").count()) === 2, "the garden's parts");
    assert((await page.locator("homeslice-panel .room.same").count()) === 1, "the other part is marked on the plan");
    // the landing into the hall, a floor down
    await at("first", "landing");
    await page.locator("homeslice-panel [data-merge]").click();
    assert(/landing/.test(await page.locator("homeslice-panel .hint-bar").innerText()), "says what to click");
    await shot(page, "editor-merge-pick");
    await page.locator("homeslice-panel").getByText("Ground Floor", { exact: true }).first().click();
    await click("hall");
    assert(room(await model(), "first", "landing").part_of === "ground/hall", `merged: ${JSON.stringify(room(await model(), "first", "landing"))}`);
    assert(await page.locator("homeslice-panel h2").first().innerText() === "Hall", "the part has the room's name");
    await page.locator('homeslice-panel [data-part="first/landing"]').click();
    await shot(page, "editor-merged");
    // the landing as the main part, by one click, and the hall again
    await page.locator("homeslice-panel [data-make-main]").click();
    const swapped = await model();
    assert(room(swapped, "ground", "hall").part_of === "first/landing" && !room(swapped, "first", "landing").part_of, "the landing is the main part");
    await page.locator('homeslice-panel [data-part="ground/hall"]').click();
    await page.locator("homeslice-panel [data-make-main]").click();
    await page.locator('homeslice-panel [data-part="first/landing"]').click();
    await page.locator("homeslice-panel [data-separate]").click();
    assert(!room(await model(), "first", "landing").part_of, "separate again");
    // Escape: nothing is merged
    await page.locator("homeslice-panel [data-merge]").click();
    await page.keyboard.press("Escape");
    assert(!(await page.evaluate(() => window.panel._merging)), "cancelled");
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });
});
