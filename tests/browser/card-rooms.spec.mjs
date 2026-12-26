// card: only some rooms of the house (rooms:)
import { test } from "@playwright/test";
import { act, assert, base, calls, labelNames, loadFixture, open, setBrowser, shot, state, triangles } from "./helpers.mjs";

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
