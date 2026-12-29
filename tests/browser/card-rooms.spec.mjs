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

  test("one floor alone: all of its rooms, no way to the others", async () => {
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { rooms: ["first"], controls: [{ items: ["floors"] }] }, undefined, undefined, { icons: true });
    const names = (await labelNames(page)).sort().join();
    assert(names.includes("Bathroom") && names.includes("Bedroom") && !names.includes("Kitchen"), `labels: ${names}`);
    assert(!(await page.locator("homeslice-card nav.levels button").count()), "floor buttons for one floor");
    await shot(page, "card-one-floor");
    assert(!errors.length, errors.join("\n"));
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

  test("the card's editor: rooms are switched on and off, or one picked alone", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), loadFixture("dev/fixtures/demo-hass.json"));
    const rooms = page.locator('homeslice-card-editor details[data-section="rooms"]');
    await rooms.locator("summary").first().click();
    const row = (id) => rooms.locator(`[data-one-room="${id}"]`);
    const on = (id) => row(id).locator('[data-id="on"]');
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).rooms));
    await row("kitchen").locator("summary").click();
    await row("kids").locator("summary").click();
    await row("kitchen").locator("[data-only]").click();
    assert((await last()) === '["kitchen"]', await last());
    assert(await on("kitchen").isDisabled(), "the last room can be switched off");
    await on("kids").check();
    assert((await last()) === '["kids","kitchen"]', await last());
    assert(/Kids Room, Kitchen/.test(await rooms.locator("summary .chosen").first().textContent()), await rooms.locator("summary .chosen").first().textContent());
    await shot(page, "card-editor-rooms");
    await rooms.locator("[data-whole]").click();
    assert((await last()) === undefined, `the whole house: ${await last()}`);
    await on("kids").uncheck();
    assert(!JSON.parse(await last()).includes("kids") && JSON.parse(await last()).length === 6, await last());
    // a floor alone stays one entry while all of it shows, and keeps what its rooms' labels say
    await rooms.locator('[data-only-floor="first"]').click();
    assert((await last()) === '["first"]', await last());
    assert(/^First Floor$/.test((await rooms.locator("summary .chosen").first().textContent()).trim()), await rooms.locator("summary .chosen").first().textContent());
    assert(!(await rooms.locator('[data-only-floor="first"]').count()) && (await on("kids").isChecked()) && !(await on("kitchen").isChecked()), "the floor chosen");
    await shot(page, "card-editor-floor");
    await on("kitchen").check();
    assert((await last()) === '["first","kitchen"]', await last());
    await row("kids").locator('[data-chip="name"]').click();
    assert((await last()) === '["first",{"kids":{"name":false}},"kitchen"]', await last());
    await on("kids").uncheck();
    assert(!JSON.parse(await last()).includes("first") && JSON.parse(await last()).includes("kitchen"), await last());
    // an area id is its room; a room that is gone can be taken off
    await page.evaluate(() => window.cardEditor.setConfig({ type: "custom:homeslice-card", house: "demo", rooms: ["kids_room", { kitchen: { name: false } }, "cellar", "sauna"] }));
    await page.waitForFunction(() => window.cardEditor.shadowRoot.querySelector('[data-one-room="kids"] [data-id="on"]').checked);
    await rooms.locator('[data-id="lost:cellar"]').click();
    await rooms.locator('[data-id="lost:cellar"]').waitFor({ state: "detached" });
    await rooms.locator('[data-id="lost:sauna"]').click();
    assert((await last()) === '["kids",{"kitchen":{"name":false}}]', await last());
    await page.close();
  });
});
