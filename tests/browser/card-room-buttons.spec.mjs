// a button per room, below the house or in a corner, and buttons with an action of one's own: the card's `controls:`
import { test } from "@playwright/test";
import { assert, base, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const rooms = { hide: ["light"], controls: [{ items: ["floors"] }, { position: "below", items: ["rooms"] }] };
/** Icons for areas, and thermostats: one heating, one idle, one gone. */
const heated = (f) => {
  f.areas.kitchen.icon = "mdi:stove";
  f.areas.garden.icon = "mdi:flower";
  f.states["climate.living_room"].attributes.hvac_action = "heating";
  for (const [id, state, attributes] of [["bedroom", "heat", { hvac_action: "idle" }], ["bathroom", "unavailable", {}]]) {
    f.states[`climate.${id}`] = { entity_id: `climate.${id}`, state, attributes };
    f.entities[`climate.${id}`] = { entity_id: `climate.${id}`, area_id: id };
  }
  return f;
};
/** The lines below the house: the floor's name (* the one shown) and its buttons. */
const lines = (page) =>
  page.evaluate(() =>
    [...window.card.shadowRoot.querySelectorAll(".line")].map((l) => {
      const name = l.previousElementSibling;
      return `${name.textContent || "-"}${name.classList.contains("shown") ? "*" : ""}: ${[...l.querySelectorAll("button:not(.lights)")].map((b) => [...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join("")).join(", ")}`;
    }),
  );
const room = (page, name) => page.locator("homeslice-card :is(.groups.below, .group.column) :is(.pair, .line > button, .group > button)", { hasText: name });
const opens = (page, name) => page.locator("homeslice-card .groups.below button:not(.lights)", { hasText: name });
const box = (page, sel) => page.evaluate((sel) => window.card.shadowRoot.querySelector(sel).getBoundingClientRect().toJSON(), sel);

test.describe.serial("room buttons", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a button per room, a line per floor below the house; what the room has and nothing else", async () => {
    const { page, errors } = await open(fixture, rooms, { width: 900, height: 900 }, heated);
    assert((await lines(page)).join(" | ") === "First Floor: Bedroom, Bathroom, Kids Room | Ground Floor: Hall, Kitchen, Living Room, Garden", `floors: ${(await lines(page)).join(" | ")}`);
    const house = await box(page, ".wrap");
    const grid = await box(page, ".groups.below");
    // (as low as the light badges: two lines of 36 px)
    assert(grid.top >= house.bottom - 1 && grid.height <= 80, `below the house: ${JSON.stringify([house, grid])}`);
    const says = (name) => room(page, name).locator("small").evaluateAll((l) => l.map((x) => `${x.className}|${x.title}|${x.textContent}`).join());
    assert((await says("Living Room")) === "heating|Heating|", await says("Living Room"));
    assert((await says("Bedroom")) === "idle|Idle|", await says("Bedroom"));
    assert((await says("Bathroom")) === "unavailable|Unavailable|", await says("Bathroom"));
    assert((await says("Garden")) === "" && !(await room(page, "Garden").locator(".lights").count()), "the garden has neither");
    // the area's icon where no lamp is in its place
    assert((await room(page, "Garden").locator('ha-icon[icon="mdi:flower"]').count()) === 1 && !(await room(page, "Kitchen").locator('ha-icon[icon="mdi:stove"]').count()), "icons");
    await shot(page, "card-room-buttons");
    // the floor shown stands out
    await page.locator("homeslice-card nav.levels button", { hasText: "Ground Floor" }).click();
    await page.waitForFunction(() => window.card._level === "ground" && !window.card.transitioning);
    assert((await lines(page))[1].startsWith("Ground Floor*") && !(await lines(page))[0].includes("*"), (await lines(page)).join(" | "));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the name opens the room and never switches; the light beside it switches, dims, and opens the room when held", async () => {
    const { page, errors } = await open(fixture, rooms, { width: 900, height: 900 }, heated);
    const popup = page.locator("homeslice-card .popup");
    const before = (await calls(page)).length;
    await opens(page, "Kitchen").click();
    assert((await popup.locator("h2").textContent()) === "Kitchen" && (await calls(page)).length === before, "the name");
    await popup.locator("button.close").click();
    const light = room(page, "Kitchen").locator(".lights");
    const was = /\bon\b/.test(await light.getAttribute("class"));
    await light.click();
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && last.service === (was ? "turn_off" : "turn_on") && [last.target.entity_id].flat().join() === "light.kitchen", JSON.stringify(last));
    await page.waitForFunction((was) => [...window.card.shadowRoot.querySelectorAll(".pair")].find((t) => t.textContent.includes("Kitchen")).querySelector(".lights").classList.contains("on") !== was, was);
    // a drag up dims (no long press here, however slow the machine)
    await page.evaluate(() => {
      const usual = (window.usualTimeout = window.setTimeout);
      window.setTimeout = (f, ms, ...rest) => usual(f, ms === 550 ? 600000 : ms, ...rest);
    });
    const b = await room(page, "Living Room").locator(".lights").boundingBox();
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
    assert((await lines(page)).join(" | ") === "Ground Floor: Living Room, Kitchen, Entrance | First Floor: Bedroom | -: Clean", (await lines(page)).join(" | "));
    assert(!(await page.locator("homeslice-card small ha-icon").count()) && /19[.,]2 °C/.test(await room(page, "Bedroom").textContent()), "the temperature instead of the heating");
    // (rooms of one floor need no name in front)
    await page.evaluate((own) => {
      window.card.setConfig({ ...window.card.baseConfig, controls: [{ position: "below", items: [{ room: "hall", name: "Entrance", icon: "mdi:door" }, { rooms: ["kitchen"] }, own] }] });
      window.card.hass = window.card.hass;
    }, own);
    await page.waitForFunction(() => !window.card.shadowRoot.querySelector(".line-name"));
    assert((await page.locator("homeslice-card .groups.below .group > *").count()) === 3, "one line for one floor");
    await opens(page, "Entrance").click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Hall", "the room renamed");
    await page.locator("homeslice-card .popup button.close").click();
    await page.evaluate(() => window.addEventListener("hass-action", (e) => (window.__action = e.detail)));
    await opens(page, "Clean").click();
    const action = await page.evaluate(() => window.__action);
    assert(action.action === "tap" && action.config.tap_action.perform_action === "script.clean", JSON.stringify(action));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a phone: inside the card, the floor's name above its line; rooms in a corner, as a column and a dropdown", async () => {
    const { page } = await open(fixture, { hide: ["light"], controls: [{ position: "bottom_right", layout: "column", items: [{ rooms: ["living", "garden"] }] }, { layout: "dropdown", name: "Rooms", items: ["rooms"] }, { position: "below", items: ["rooms"] }] }, { width: 390, height: 1100 }, heated);
    const boxes = await page.locator("homeslice-card .line > *").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().toJSON()));
    assert(boxes.length === 7 && boxes.every((b) => b.left >= 0 && b.right <= 390 && b.height === 36), `on a phone: ${JSON.stringify(boxes)}`);
    const above = await page.evaluate(() => [...window.card.shadowRoot.querySelectorAll(".line-name")].every((n) => n.getBoundingClientRect().bottom <= n.nextElementSibling.getBoundingClientRect().top));
    assert(above, "the floor's name beside its line");
    assert((await page.locator("homeslice-card .group.column .pair .lights").count()) === 1, "a room's lights in a corner");
    await page.locator("homeslice-card .group-open").click();
    await page.locator("homeslice-card .list button", { hasText: "Bedroom" }).click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Bedroom", "from the dropdown");
    await page.close();
  });

  test("the area's icon beside the lamp, where asked for; one's own always (#136)", async () => {
    const icons = async (items) => {
      const { page, errors } = await open(fixture, { controls: [{ position: "below", items }] }, { width: 900, height: 900 }, heated);
      const all = await page.locator("homeslice-card .groups.below button:not(.lights)").evaluateAll((l) => l.map((b) => `${b.querySelector(":scope > ha-icon")?.getAttribute("icon") ?? "-"}${b.previousElementSibling?.matches(".lights") ? "+lamp" : ""}`));
      await shot(page, `card-room-icons-${items[0].show?.length ?? 0}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
      return all.join();
    };
    // the kitchen has lights and an icon, the garden only an icon, the hall lights and no icon
    const rooms = ["kitchen", "garden", "hall"];
    assert((await icons([{ rooms }])) === "-+lamp,mdi:flower,-+lamp", await icons([{ rooms }]));
    assert((await icons([{ rooms, show: ["icon", "light"] }])) === "mdi:stove+lamp,mdi:flower,-+lamp", await icons([{ rooms, show: ["icon", "light"] }]));
    assert((await icons([{ room: "hall", icon: "mdi:door" }, { room: "kitchen" }])) === "mdi:door+lamp,-+lamp", "one's own");
  });

  test("a room that isn't there is told", async () => {
    const { page } = await open(fixture, { controls: [{ position: "below", items: [{ rooms: ["sauna", "hall"] }] }] }, { width: 900, height: 900 });
    await page.locator("homeslice-card .issues", { hasText: 'no room "sauna"' }).waitFor({ timeout: 5000 });
    assert((await page.locator("homeslice-card .groups.below button:not(.lights)").allTextContents()).map((x) => x.trim()).join() === "Hall", "the other room");
    await page.close();
  });

  test("the card's editor: rooms below the house, and what their buttons show", async ({ browser }) => {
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
    await group.locator('[data-group-field="position"]').selectOption("below");
    await group.locator('[data-chip="rooms"]').click();
    assert((await last()) === '[{"items":["floors"]},{"position":"below","items":["rooms"]}]', await last());
    await group.locator('[data-chip="shows:heating"]').click();
    assert((await last()).includes('{"rooms":"all","show":["light"]}'), await last());
    await group.locator('[data-chip="shows:heating"]').click();
    assert((await last()).endsWith('"items":["rooms"]}]'), await last());
    await group.locator('[data-chip="shows:icon"]').click();
    assert((await last()).includes('{"rooms":"all","show":["icon","light","heating"]}'), await last());
    await page.close();
  });
});
