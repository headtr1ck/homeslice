// card: only some rooms of the house (rooms:), and the list of every light and cover (menu:)
import { test } from "@playwright/test";
import { act, assert, base, calls, labelNames, loadFixture, open, setBrowser, shot, state, triangles } from "./helpers.mjs";

const menuButton = (page) => page.locator("homeslice-card .menu-open");
const tiles = (page) => page.locator("homeslice-card .popup .fake-card").allTextContents();
/** Home Assistant's tile is there from the start (else the card waits for it). */
const withTiles = (page) => page.evaluate(() => customElements.define("hui-tile-card", class extends HTMLElement {}));

test.describe.serial("a card's rooms", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("one room: only it is drawn, labelled and switched; its lamps have their buttons at once", async () => {
    const whole = await open("dev/fixtures/demo-hass.json");
    const all = await triangles(whole.page);
    await whole.page.close();
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { rooms: ["living"], all_off: true, roof: "toggle" });
    assert((await labelNames(page)).join() === "Living Room", `labels: ${await labelNames(page)}`);
    assert((await triangles(page)) < all / 2, `${await triangles(page)} of ${all} triangles`);
    assert(!(await page.locator("homeslice-card nav.levels").count()), "floor buttons for one floor");
    assert(!(await page.locator("homeslice-card .roof-toggle").count()), "a roof button without a roof");
    assert((await page.locator("homeslice-card button.lamp.single").count()) === 2, "no button per lamp");
    await shot(page, "card-one-room");
    // the kids' room is lit too, but not this card's
    assert((await state(page, "light.kids")) === "on", "the kids' light should be on");
    await page.locator("homeslice-card .all-off").click();
    const off = (await calls(page)).filter((c) => c.service === "turn_off").flatMap((c) => c.target.entity_id);
    assert(off.join() === "light.living_room", `switched off ${off}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("rooms on two floors keep their floor buttons; a plan starts on a floor that has one", async () => {
    const { page } = await open("dev/fixtures/demo-hass.json", { rooms: ["living", "bedroom"] });
    assert((await page.locator("homeslice-card nav.levels button").count()) === 3, "floor buttons");
    await act(page, () => page.evaluate(() => window.card.setConfig({ type: "custom:homeslice-card", rooms: ["bedroom"], mode: "plan" }) ?? (window.card.hass = window.card.hass)));
    await page.waitForFunction(() => window.card.shadowRoot.querySelector(".label span.name")?.textContent === "Bedroom");
    await page.close();
  });

  test("every floor side by side, with nothing shown on the first one", async () => {
    // (one room, written without brackets)
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { rooms: "kids", mode: "plan", floors: "all" });
    assert((await labelNames(page)).join() === "Kids Room", `labels: ${await labelNames(page)}`);
    assert((await triangles(page)) > 50, "nothing drawn");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("no such room: the card says so; one of several: it shows the rest", async ({ browser }) => {
    const page = await browser.newPage();
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => void window.setup(f, { rooms: ["sauna"] }), loadFixture("dev/fixtures/demo-hass.json"));
    await page.locator("homeslice-card .overlay.error", { hasText: "sauna" }).waitFor();
    await page.evaluate(() => (window.card ?? document.querySelector("homeslice-card")).setConfig({ type: "custom:homeslice-card", rooms: ["sauna", "bath"] }));
    await page.evaluate(() => {
      const card = document.querySelector("homeslice-card");
      card.hass = card.hass;
    });
    await page.locator("homeslice-card .label span.name", { hasText: "Bathroom" }).waitFor();
    await page.locator("homeslice-card .issues", { hasText: 'no room "sauna"' }).waitFor();
    await page.close();
  });

  test("the card's editor: rooms are ticked by floor", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture("dev/fixtures/demo-hass.json"));
    const rooms = page.locator('homeslice-card-editor details[data-section="rooms"]');
    await rooms.locator("summary").click();
    await rooms.locator('input[data-room="kitchen"]').check();
    await rooms.locator('input[data-room="kids"]').check();
    assert((await page.evaluate(() => window.editorConfigs.at(-1).rooms.join())) === "kitchen,kids", "rooms not in the config");
    assert(/Kids Room, Kitchen/.test(await rooms.locator(".chosen").textContent()), await rooms.locator(".chosen").textContent());
    await shot(page, "card-editor-rooms");
    // an area id ticks its room; a room that is gone can be taken off
    await page.evaluate(() => window.cardEditor.setConfig({ type: "custom:homeslice-card", house: "demo", rooms: ["kids_room", "kitchen", "cellar", "sauna"] }));
    await page.waitForFunction(() => window.cardEditor.shadowRoot.querySelector('input[data-room="kids"]').checked);
    await rooms.locator('input[data-room="cellar"]').click();
    await page.waitForFunction(() => window.cardEditor.shadowRoot.querySelector('input[data-room="sauna"]').checked);
    await rooms.locator('input[data-room="sauna"]').click();
    assert((await page.evaluate(() => window.editorConfigs.at(-1).rooms.sort().join())) === "kids,kitchen", "the lost room stayed");
    await rooms.locator('input[data-room="kitchen"]').uncheck();
    await rooms.locator('input[data-room="kids"]').uncheck();
    assert((await page.evaluate(() => "rooms" in window.editorConfigs.at(-1))) === false, "an empty list stayed");
    await page.close();
  });
});

test.describe.serial("the list of lights and covers", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { menu: true, summaries: [{ type: "cover", show: "count", top: "16px", right: "16px" }] }, undefined, undefined, { icons: true }));
    await withTiles(page);
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("every light by room, all off and back again", async () => {
    await menuButton(page).click();
    await page.locator("homeslice-card .popup .fake-card", { hasText: "light.reading_lamp" }).waitFor();
    assert((await tiles(page)).length === 6, `tiles: ${await tiles(page)}`);
    assert(/2 on/.test(await page.locator('homeslice-card [data-menu="light"]').textContent()), "the count of lights on");
    await page.locator('homeslice-card [data-all="off"]').click();
    await page.waitForFunction(() => window.card.hass.states["light.kids"].state === "off");
    await page.locator('homeslice-card [data-menu="light"]', { hasText: "All off" }).waitFor();
    await page.locator("homeslice-card .menu .done button").click();
    await page.waitForFunction(() => window.card.hass.states["light.kids"].state === "on");
  });

  test("the keyboard: into the list, round in it, and back to the button", async () => {
    const inside = () => page.evaluate(() => !!window.card.shadowRoot.activeElement?.closest(".popup"));
    await page.keyboard.press("Escape");
    await menuButton(page).focus();
    await page.keyboard.press("Enter");
    await page.locator("homeslice-card .popup .fake-card").first().waitFor();
    for (let i = 0; i < 12; i++) {
      assert(await inside(), `the focus left the list after ${i} tabs`);
      await page.keyboard.press("Tab");
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.card.shadowRoot.activeElement?.classList.contains("menu-open"));
    await menuButton(page).click();
    await page.locator("homeslice-card .popup .fake-card").first().waitFor();
  });

  test("one floor only", async () => {
    await page.locator("homeslice-card .menu select").selectOption("first");
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".popup .fake-card").length === 2);
    await page.locator("homeslice-card .menu select").selectOption("");
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".popup .fake-card").length === 6);
  });

  test("covers: closed at once, but not the awning", async () => {
    await page.locator('homeslice-card [data-menu="cover"]').click();
    await page.locator("homeslice-card .popup .fake-card", { hasText: "cover.awning" }).waitFor();
    await shot(page, "card-menu-covers");
    await page.locator('homeslice-card [data-all="close"]').click();
    const last = (await calls(page)).at(-1);
    assert(last.service === "close_cover" && !last.target.entity_id.includes("cover.awning") && last.target.entity_id.length === 3, JSON.stringify(last));
    // the awning is still out: said on its own
    await page.locator('homeslice-card [data-menu="cover"]', { hasText: "All closed · 1 other open" }).waitFor();
    await page.locator("homeslice-card .popup .close").click();
  });

  test("a phone on its side: the whole panel scrolls, down to the last room", async () => {
    await page.setViewportSize({ width: 667, height: 375 });
    await menuButton(page).click();
    await page.locator("homeslice-card .popup .fake-card", { hasText: "light.reading_lamp" }).waitFor();
    const scrolls = await page.evaluate(() => {
      const popup = window.card.shadowRoot.querySelector(".popup");
      popup.scrollTop = 9999;
      return popup.scrollTop;
    });
    assert(scrolls > 100, `scrolled ${scrolls} px`);
    // Shift+Tab from its start stays in it
    await page.evaluate(() => window.card.shadowRoot.querySelector(".popup").focus());
    await page.keyboard.press("Shift+Tab");
    assert(await page.evaluate(() => !!window.card.shadowRoot.activeElement?.closest(".popup")), "the focus left the list backwards");
    await page.keyboard.press("Escape");
  });

  test("undo on a phone: nothing lies over it", async () => {
    await page.setViewportSize({ width: 390, height: 760 });
    await page.evaluate(() => (window.card.setConfig({ ...window.card.config, all_off: true }), (window.card.hass = window.card.hass)));
    await page.waitForTimeout(800);
    await page.locator("homeslice-card .all-off").click();
    const undo = page.locator("homeslice-card .toast.undo button");
    await undo.waitFor();
    await page.waitForTimeout(300);
    const covered = await undo.evaluate((b) => {
      const r = b.getBoundingClientRect();
      const at = (x, y) => window.card.shadowRoot.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      return [0.15, 0.5, 0.85].flatMap((x) => [0.2, 0.5, 0.8].map((y) => at(x, y))).filter((e) => e !== b).map((e) => e?.className);
    });
    assert(!covered.length, `over Undo: ${covered}`);
    await undo.click();
    await page.setViewportSize({ width: 1632, height: 1000 });
  });

  test("a tap on the count of covers opens the list", async () => {
    await page.locator('homeslice-card .badge[data-badge="count:cover"]').click();
    await page.locator('homeslice-card [data-menu="cover"][aria-pressed="true"]').waitFor();
    await page.keyboard.press("Escape");
    assert(!errors.length, errors.join("\n"));
  });
});
