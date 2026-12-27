// rooms as tiles below the house, and buttons with an action of one's own: the card's `controls:`
import { test } from "@playwright/test";
import { assert, base, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const tiles = { hide: ["light"], controls: [{ items: ["floors"] }, { position: "below", items: ["rooms"] }] };
/** Icons for areas, and thermostats: one heating, one idle, one gone. */
const heated = (f) => {
  f.areas.kitchen.icon = "mdi:stove";
  f.areas.living_room.icon = "mdi:sofa";
  f.states["climate.living_room"].attributes.hvac_action = "heating";
  for (const [id, state, attributes] of [["bedroom", "heat", { hvac_action: "idle" }], ["bathroom", "unavailable", {}]]) {
    f.states[`climate.${id}`] = { entity_id: `climate.${id}`, state, attributes };
    f.entities[`climate.${id}`] = { entity_id: `climate.${id}`, area_id: id };
  }
  return f;
};
const floors = (page) =>
  page.locator("homeslice-card .floor").evaluateAll((l) => l.map((f) => `${f.querySelector("h4")?.textContent ?? "-"}${f.classList.contains("shown") ? "*" : ""}: ${[...f.querySelectorAll(".tile b")].map((b) => b.textContent).join(", ")}`));
const tile = (page, name) => page.locator("homeslice-card .tile", { has: page.locator("b", { hasText: new RegExp(`^${name}$`) }) });
/** The floors right below each other, and no name cut off. */
const neat = async (page) => {
  const { gaps, cut } = await page.evaluate(() => {
    const all = (s) => [...window.card.shadowRoot.querySelectorAll(s)];
    const boxes = all(".floor").map((f) => f.getBoundingClientRect());
    return { gaps: boxes.slice(1).map((b, i) => Math.round(b.top - boxes[i].bottom)), cut: all(".tile b").filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent) };
  });
  assert(gaps.every((g) => g === 10) && !cut.length, `gaps ${gaps}, cut off: ${cut}`);
};
const box = (page, sel) => page.evaluate((sel) => window.card.shadowRoot.querySelector(sel).getBoundingClientRect().toJSON(), sel);

test.describe.serial("room tiles", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a tile per room, floor by floor, below the house; what the room has and nothing else", async () => {
    const { page, errors } = await open(fixture, tiles, { width: 900, height: 900 }, heated);
    assert((await floors(page)).join(" | ") === "First Floor: Bedroom, Bathroom, Kids Room | Ground Floor: Hall, Kitchen, Living Room, Garden", `floors: ${(await floors(page)).join(" | ")}`);
    const house = await box(page, ".wrap");
    const grid = await box(page, ".groups.below");
    assert(grid.top >= house.bottom - 1 && grid.width > 800, `below the house: ${JSON.stringify([house, grid])}`);
    const says = (name) => tile(page, name).locator("small").evaluateAll((l) => l.map((x) => `${x.className}|${x.title}|${x.textContent}`).join());
    assert(/^heating\|Heating\|21[.,]4 °C$/.test(await says("Living Room")), await says("Living Room"));
    assert(/^idle\|Idle\|19[.,]2 °C$/.test(await says("Bedroom")), await says("Bedroom"));
    assert((await says("Bathroom")) === "unavailable|Unavailable|Unavailable", await says("Bathroom"));
    assert((await says("Garden")) === "" && !(await tile(page, "Garden").locator(".tile-lights").count()), "the garden has neither");
    assert((await tile(page, "Kitchen").locator('button:first-child > ha-icon[icon="mdi:stove"]').count()) === 1, "the area's icon");
    await neat(page);
    await shot(page, "card-tiles");
    // the floor shown stands out
    await page.locator("homeslice-card nav.levels button", { hasText: "Ground Floor" }).click();
    await page.waitForFunction(() => window.card._level === "ground" && !window.card.transitioning);
    assert((await floors(page))[1].startsWith("Ground Floor*") && !(await floors(page))[0].includes("*"), (await floors(page)).join(" | "));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the name opens the room and never switches; the light beside it switches, dims, and opens the room when held", async () => {
    const { page, errors } = await open(fixture, tiles, { width: 900, height: 900 }, heated);
    const popup = page.locator("homeslice-card .popup");
    const before = (await calls(page)).length;
    await tile(page, "Kitchen").locator("button").first().click();
    assert((await popup.locator("h2").textContent()) === "Kitchen" && (await calls(page)).length === before, "the name");
    await popup.locator("button.close").click();
    const light = tile(page, "Kitchen").locator(".tile-lights");
    const was = /\bon\b/.test(await light.getAttribute("class"));
    await light.click();
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && last.service === (was ? "turn_off" : "turn_on") && [last.target.entity_id].flat().join() === "light.kitchen", JSON.stringify(last));
    await page.waitForFunction((was) => [...window.card.shadowRoot.querySelectorAll(".tile")].find((t) => t.querySelector("b").textContent === "Kitchen").querySelector(".tile-lights").classList.contains("on") !== was, was);
    // a drag up dims (no long press here, however slow the machine)
    await page.evaluate(() => {
      const usual = (window.usualTimeout = window.setTimeout);
      window.setTimeout = (f, ms, ...rest) => usual(f, ms === 550 ? 600000 : ms, ...rest);
    });
    const b = await tile(page, "Living Room").locator(".tile-lights").boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 60, { steps: 5 });
    await page.mouse.up();
    await page.evaluate(() => (window.setTimeout = window.usualTimeout));
    const dim = (await calls(page)).at(-1);
    assert(dim.service === "turn_on" && dim.data.brightness_pct > 0, JSON.stringify(dim));
    const n = (await calls(page)).length;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await popup.waitFor();
    await page.mouse.up();
    assert((await popup.locator("h2").textContent()) === "Living Room" && (await calls(page)).length === n, "held");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("only some rooms in an order of one's own, without the heating; own names, icons and actions", async () => {
    const own = { name: "Clean", icon: "mdi:broom", tap_action: { action: "perform-action", perform_action: "script.clean" } };
    const items = [{ rooms: ["living", "bedroom", "ground/kitchen"], show: ["light", "temperature"] }, { room: "hall", name: "Entrance", icon: "mdi:door" }, own];
    const { page, errors } = await open(fixture, { controls: [{ position: "below", items }] }, { width: 900, height: 900 }, heated);
    assert((await floors(page)).join(" | ") === "Ground Floor: Living Room, Kitchen, Entrance | First Floor: Bedroom | -: Clean", (await floors(page)).join(" | "));
    assert(!(await page.locator("homeslice-card .tile small ha-icon").count()), "heating shows");
    await tile(page, "Entrance").locator("button").first().click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Hall", "the room renamed");
    await page.locator("homeslice-card .popup button.close").click();
    await page.evaluate(() => window.addEventListener("hass-action", (e) => (window.__action = e.detail)));
    await tile(page, "Clean").locator("button").click();
    const action = await page.evaluate(() => window.__action);
    assert(action.action === "tap" && action.config.tap_action.perform_action === "script.clean", JSON.stringify(action));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a phone: two tiles side by side, inside the card; rooms in a corner's dropdown; tiles of other things", async () => {
    const { page } = await open(fixture, { ...tiles, controls: [{ layout: "dropdown", name: "Rooms", items: ["rooms"] }, { position: "below", layout: "tiles", items: ["looks", { entity: "light.hall" }, "rooms"] }] }, { width: 390, height: 1100 }, heated);
    const boxes = await page.locator("homeslice-card .tile").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().toJSON()));
    assert(boxes.length === 13 && boxes.every((b) => b.left >= 0 && b.right <= 390 && b.width > 150 && b.width < 200), `on a phone: ${JSON.stringify(boxes)}`);
    assert((await floors(page))[0] === "-: Day, Night, Auto, White model, Blueprint, Hall light", (await floors(page))[0]);
    await neat(page);
    await page.locator("homeslice-card .group-open").click();
    await page.locator("homeslice-card .list button", { hasText: "Bedroom" }).click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Bedroom", "from the dropdown");
    await page.close();
  });

  test("a room that isn't there is told", async () => {
    const { page } = await open(fixture, { controls: [{ position: "below", items: [{ rooms: ["sauna", "hall"] }] }] }, { width: 900, height: 900 });
    await page.locator("homeslice-card .issues", { hasText: 'no room "sauna"' }).waitFor({ timeout: 5000 });
    assert((await floors(page)).join() === "-: Hall", (await floors(page)).join());
    await page.close();
  });

  test("the card's editor: rooms below the house, and what their tiles show", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: [{ items: ["floors"] }] }), loadFixture(fixture));
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    await section.locator("[data-add-group]").click();
    const group = section.locator('[data-control-group="1"]');
    await group.locator("summary").click();
    assert(!(await group.locator('[data-group-field="layout"] option[value="tiles"]').count()), "tiles in a corner");
    await group.locator('[data-group-field="position"]').selectOption("below");
    await group.locator('[data-chip="rooms"]').click();
    assert((await last()) === '[{"items":["floors"]},{"position":"below","items":["rooms"]}]', await last());
    await group.locator('[data-chip="tile:heating"]').click();
    assert((await last()).includes('{"rooms":"all","show":["light","temperature"]}'), await last());
    await group.locator('[data-chip="tile:heating"]').click();
    assert((await last()).endsWith('"items":["rooms"]}]'), await last());
    await page.close();
  });
});
