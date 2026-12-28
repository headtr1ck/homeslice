// the card's controls as tiles: larger, one width, a room's lights as a slider below its name (#148)
import { test } from "@playwright/test";
import { assert, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const icons = { hall: "door", living_room: "sofa", bathroom: "shower" };
const heated = (f) => {
  for (const [area, icon] of Object.entries(icons)) f.areas[area].icon = `mdi:${icon}`;
  f.states["climate.living_room"].attributes.hvac_action = "heating";
  return f;
};
const below = (more = {}) => ({ hide: ["light"], controls: [{ items: ["floors"] }, { position: "below", style: "tiles", items: ["rooms"], ...more }] });
const start = async (config, size = { width: 1000, height: 1000 }) => {
  const got = await open(fixture, config, size, heated, { icons: true });
  await got.page.waitForTimeout(400);
  return got;
};
/** Every tile: its name, where it is, and where its light and its name are in it. */
const tiles = (page) =>
  page.locator("homeslice-card .tiles :is(.pair, .line > button, .group.tiles > button)").evaluateAll((l) =>
    l.map((t) => {
      const box = (x) => x && (({ left, right, top, bottom, width, height }) => ({ left, right, top, bottom, width, height }))(x.getBoundingClientRect());
      return { name: t.querySelector(".text").textContent, ...box(t), light: box(t.querySelector(".lights")), text: box(t.querySelector(".text")) };
    }),
  );
const tile = (page, name) => page.locator("homeslice-card .tiles :is(.pair, .line > button, .group.tiles > button)", { hasText: name });

test.describe.serial("controls as tiles", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("rooms: one width, the light below the name, the floor's name above; two beside each other on a phone", async () => {
    for (const [width, across] of [[1000, 176], [390, null]]) {
      const { page, errors } = await start(below(), { width, height: 1000 });
      const all = await tiles(page);
      const say = `${width} px: ${JSON.stringify(all)}`;
      assert(all.length === 7 && all.every((t) => Math.abs(t.width - (across ?? all[0].width)) < 1 && t.left >= 0 && t.right <= width), say);
      assert(all.filter((t) => t.light).length === 5 && all.every((t) => !t.light || (t.light.top >= t.text.bottom && t.light.height >= 40 && t.light.width > 60)), say);
      const first = all.filter((t) => t.top === all[0].top);
      assert(first.length === (across ? 3 : 2) && first.every((t) => Math.abs(t.height - first[0].height) < 1), say);
      const names = await page.locator("homeslice-card .tiles .line-name").evaluateAll((l) => l.map((x) => [x.getBoundingClientRect().bottom, x.nextElementSibling.getBoundingClientRect().top]));
      assert(names.length === 2 && names.every(([a, b]) => a <= b), JSON.stringify(names));
      await shot(page, `card-tiles-${width}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the name opens the room; a tap on the light switches, a drag across dims, up or down doesn't", async () => {
    const { page, errors } = await start(below());
    await tile(page, "Kitchen").locator("button:not(.lights)").click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Kitchen", "the panel");
    await page.locator("homeslice-card .popup button.close").click();
    // (no long press here, however slow the machine)
    await page.evaluate(() => {
      const usual = window.setTimeout;
      window.setTimeout = (f, ms, ...rest) => usual(f, ms === 550 ? 600000 : ms, ...rest);
    });
    const light = tile(page, "Kids Room").locator(".lights");
    const b = await light.boundingBox();
    const drag = async (from, x, y) => {
      await page.mouse.move(b.x + from, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + from + x, b.y + b.height / 2 + y, { steps: 5 });
    };
    const bright = () => light.evaluate((l) => parseFloat(l.style.getPropertyValue("--bright")));
    const was = await bright();
    assert(was > 0 && was < 60, `the lamp is on: ${was}`);
    await drag(10, b.width * 0.4, 0);
    await page.evaluate(() => window.card.updateComplete);
    assert(Math.abs((await bright()) - (was + 40)) <= 2, `while dragging: ${was} → ${await bright()}`);
    await shot(page, "card-tiles-drag");
    await page.mouse.up();
    const dim = (await calls(page)).at(-1);
    assert(dim.service === "turn_on" && Math.abs(dim.data.brightness_pct - (was + 40)) <= 2, JSON.stringify(dim));
    await page.evaluate(() => window.card.updateComplete);
    const n = (await calls(page)).length;
    await drag(20, 0, -60);
    assert(!(await page.locator("homeslice-card .dim").count()), "up dims");
    await page.mouse.up();
    assert(!(await calls(page)).slice(n).some((c) => c.data?.brightness_pct), "up dimmed");
    await page.evaluate(() => window.card.updateComplete);
    const on = /\bon\b/.test(await light.getAttribute("class"));
    await light.click();
    assert((await calls(page)).at(-1).service === (on ? "turn_off" : "turn_on"), JSON.stringify((await calls(page)).at(-1)));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("what there is to read is in the first row, what there is to switch below it: blinds and lights, in the order of show", async () => {
    const { page, errors } = await start(below({ items: [{ rooms: ["living", "kitchen", "hall"], show: ["icon", "heating", "temperature", "cover", "light"] }] }));
    const has = (name) => tile(page, name).locator(".below-name > button").evaluateAll((l) => l.map((b) => b.classList[0]).join());
    assert((await has("Living Room")) === "blinds,lights" && (await has("Kitchen")) === "blinds,lights" && (await has("Hall")) === "lights", `${await has("Living Room")} | ${await has("Kitchen")} | ${await has("Hall")}`);
    await shot(page, "card-tiles-more");
    // to read, not to tap: they are part of the button that opens the room
    const top = tile(page, "Living Room").locator(":scope > button");
    assert((await top.count()) === 1 && /21[.,]4 °C/.test(await top.locator(".says small").textContent()) && (await top.locator(":scope > small.heating").getAttribute("title")) === "Heating", await top.innerHTML());
    await top.locator(":scope > small").click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Living Room", "the room's panel");
    await page.locator("homeslice-card .popup button.close").click();
    // the blinds: closed when one is open, then open again; never the awning
    const blinds = tile(page, "Living Room").locator(".blinds");
    const move = async () => {
      const was = /\bon\b/.test(await blinds.getAttribute("class"));
      await blinds.click();
      const last = (await calls(page)).at(-1);
      assert(last.domain === "cover" && last.service === (was ? "close_cover" : "open_cover") && !JSON.stringify(last.target).includes("awning"), JSON.stringify(last));
      return last.service;
    };
    const first = await move();
    await page.evaluate((s) => { window.card.hass = { ...window.card.hass, states: { ...window.card.hass.states, "cover.living_room": { ...window.card.hass.states["cover.living_room"], state: s, attributes: { current_position: s === "open" ? 100 : 0 } } } }; return window.card.updateComplete; }, first === "close_cover" ? "closed" : "open");
    assert((await move()) !== first, "the other way");
    // as badges: a button of its own beside the lamp
    await page.evaluate(() => { const c = window.card.baseConfig; window.card.setConfig({ ...c, controls: [{ ...c.controls[1], style: undefined }] }); window.card.hass = window.card.hass; return window.card.updateComplete; });
    const badge = page.locator("homeslice-card .groups.below .pair", { hasText: "Living Room" });
    assert((await badge.locator("button").evaluateAll((l) => l.map((b) => b.className.trim().split(" ")[0] || "name").join())) === "name,blinds,lights", "as a badge");
    await shot(page, "card-tiles-as-badges");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("other buttons too: in a corner and below, a long name on one line; bars and dropdowns stay", async () => {
    const own = [{ name: "Everybody goes to the cinema", icon: "mdi:movie", tap_action: { action: "none" } }, { entity: "light.kids", name: "Lamp" }, { entity: "sensor.living_room_temperature", name: "Warmth" }, "all_off", { room: "living" }, { modes: ["3d", "plan"] }];
    const { page, errors } = await start({ hide: ["light"], controls: [{ style: "tiles", items: ["floors"] }, { position: "bottom_right", style: "tiles", layout: "dropdown", items: ["looks"] }, { position: "below", style: "tiles", items: own }] });
    const all = await tiles(page);
    assert(all.every((t) => t.width === 176 && t.text.right <= t.right) && all.length >= 6, JSON.stringify(all));
    assert((await page.locator("homeslice-card .joined button").count()) === 2 && (await page.locator("homeslice-card .group.dropdown:not(.tiles)").count()) === 1, "a bar and a dropdown");
    const says = (name) => tile(page, name).locator("small").textContent();
    assert(/21[.,]4/.test(await says("Warmth")) && (await says("Lamp")).length > 1 && (await tile(page, "Everything off").count()) === 1, `states: ${await says("Warmth")}, ${await says("Lamp")}`);
    await tile(page, "Lamp").locator(".lights").click();
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && [last.target.entity_id].flat().join() === "light.kids", JSON.stringify(last));
    await shot(page, "card-tiles-own");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("buttons of one's own on a tile: two songs, entities; a tile that only holds them does nothing", async () => {
    const song = (name, icon) => ({ name, ...(icon ? { icon } : {}), tap_action: { action: "perform-action", perform_action: `script.${name.toLowerCase().replace(" ", "_")}` } });
    const items = [{ name: "Music", icon: "mdi:door", buttons: [song("Song A", "mdi:sofa"), song("Song B")] }, { entity: "light.kids", name: "Kids", buttons: [{ entity: "light.kitchen", name: "Kitchen lamp" }] }];
    const { page, errors } = await start({ hide: ["light"], controls: [{ position: "below", style: "tiles", items }] });
    await page.evaluate(() => { window.did = []; window.card.addEventListener("hass-action", (e) => window.did.push(e.detail.config.tap_action.perform_action)); });
    const music = tile(page, "Music");
    const buttons = music.locator(".below-name > button");
    assert((await buttons.count()) === 2 && (await buttons.nth(0).getAttribute("aria-label")) === "Song A" && !(await buttons.nth(0).locator(".text").count()) && (await buttons.nth(1).textContent()).trim() === "Song B", await music.innerHTML());
    await buttons.nth(0).click();
    await buttons.nth(1).click();
    assert(await music.locator(":scope > button").isDisabled(), "the name does something");
    await music.locator(":scope > button").click({ force: true });
    assert((await page.evaluate(() => window.did.join())) === "script.song_a,script.song_b", await page.evaluate(() => window.did.join()));
    await tile(page, "Kids").locator(".below-name .lights").click();
    const last = (await calls(page)).at(-1);
    assert([last.target.entity_id].flat().join() === "light.kitchen", JSON.stringify(last));
    await shot(page, "card-tiles-buttons");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a room's heating as a button opens the thermostat; the light only to read switches nothing; on badges too", async () => {
    for (const style of ["tiles", "badges"]) {
      const { page, errors } = await start(below({ style, items: [{ rooms: ["living", "hall"], show: ["icon", "temperature", "light"], buttons: ["heating", "cover"] }] }));
      const living = page.locator("homeslice-card .groups.below .pair", { hasText: "Living Room" });
      const heat = living.locator(".small.heating");
      assert(/^Living Room: Heating, \d+([.,]\d)?°$/.test(await heat.getAttribute("aria-label")), await heat.getAttribute("aria-label"));
      const info = page.evaluate(() => new Promise((r) => window.card.addEventListener("hass-more-info", (e) => r(e.detail.entityId), { once: true })));
      await heat.click();
      assert((await info) === "climate.living_room", `the thermostat: ${await info}`);
      assert(!(await page.locator("homeslice-card .groups.below .lights").count()) && (await living.locator(".blinds").count()) === 1, `${style}: the buttons`);
      const n = (await calls(page)).length;
      const sign = living.locator(".sign");
      assert(/^Lights: \d+ on$/.test(await sign.getAttribute("title")), await sign.getAttribute("title"));
      await sign.click();
      assert((await page.locator("homeslice-card .popup h2").textContent()) === "Living Room" && (await calls(page)).length === n, `${style}: the sign switched`);
      await page.locator("homeslice-card .popup button.close").click();
      // a room with neither has no second row
      assert(!(await page.locator("homeslice-card .groups.below .pair", { hasText: "Hall" }).count()), "the hall's buttons");
      await shot(page, `card-tiles-heat-${style}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the card's editor", async () => {
    const { page, errors } = await start({}, { width: 1000, height: 1400 });
    await page.evaluate(([f, c]) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: c }), [loadFixture(fixture), [{ position: "below", items: ["rooms"] }]]);
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const group = section.locator('[data-control-group="0"]');
    await group.locator("summary").click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    await group.locator('[data-group-field="style"]').selectOption("tiles");
    assert((await last()) === '[{"position":"below","items":["rooms"],"style":"tiles"}]', await last());
    await group.screenshot({ path: "test-results/card-tiles-editor.png" });
    // what there is to read, and the buttons below: one list while that says it, else two
    const chip = (id) => group.locator(`[data-chip="${id}"]`).click();
    await chip("buttons:cover");
    assert((await last()).includes('"items":[{"rooms":"all","show":["icon","heating","cover","light"]}]'), await last());
    await chip("buttons:heating");
    assert((await last()).includes('"items":[{"rooms":"all","show":["icon","heating"],"buttons":["heating","cover","light"]}]'), await last());
    await chip("shows:heating");
    assert((await last()).includes('"items":[{"rooms":"all","buttons":["heating","cover","light"]}]'), await last());
    await chip("buttons:light");
    await chip("shows:light");
    assert((await last()).includes('"items":[{"rooms":"all","show":["icon","light"],"buttons":["heating","cover"]}]'), await last());
    assert((await group.locator('[data-chip="rooms"]').getAttribute("aria-pressed")) === "true" && !(await group.locator(".chosen").first().textContent()).includes("—"), "the rooms aren't marked");
    await group.screenshot({ path: "test-results/card-tiles-editor-buttons.png" });
    for (const id of ["shows:light", "shows:heating", "buttons:heating", "buttons:cover", "buttons:light"]) await chip(id);
    assert((await last()) === '[{"position":"below","items":["rooms"],"style":"tiles"}]', `the usual is written: ${await last()}`);
    await group.locator('[data-group-field="style"]').selectOption("badges");
    assert((await last()) === '[{"position":"below","items":["rooms"]}]', await last());
    await group.locator('[data-group-field="layout"]').selectOption("dropdown");
    assert(!(await group.locator('[data-group-field="style"]').count()), "a dropdown has no style");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
