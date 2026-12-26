// editor: a room's devices without a place on the plan, dragged there as a piece or as a hidden point;
// the card's signal map marks them there
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const withDevices = (f) => {
  const add = (id, name, entity, attributes = {}) => {
    f.devices[id] = { id, name, area_id: "kitchen" };
    f.entities[entity] = { entity_id: entity, device_id: id };
    f.states[entity] = { entity_id: entity, state: "on", attributes };
    f.entities[`sensor.${id}_rssi`] = { entity_id: `sensor.${id}_rssi`, device_id: id, platform: "shelly", entity_category: "diagnostic" };
    f.states[`sensor.${id}_rssi`] = { entity_id: `sensor.${id}_rssi`, state: "-88", attributes: { unit_of_measurement: "dBm", device_class: "signal_strength" } };
  };
  add("plug", "Dishwasher plug", "switch.plug", { device_class: "outlet" });
  add("relay", "Hood relay", "switch.relay");
  return f;
};

test.describe.serial("editor, devices nobody sees", () => {
  let page, errors, model;
  const kitchen = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "kitchen"));
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), withDevices(loadFixture("dev/fixtures/demo-hass.json")));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("the kitchen lists them; one becomes a smart plug, one a hidden point where it is dropped", async () => {
    const room = page.locator('homeslice-panel svg.plan [data-room="kitchen"]').first();
    await room.click({ position: { x: 20, y: 20 } });
    const list = page.locator("homeslice-panel .inspector details.unplaced");
    await list.locator("summary", { hasText: "2" }).click();
    await shot(page, "editor-devices-list");
    // its lamp has a place by itself
    assert((await list.locator("li").allTextContents()).every((t) => !/light/i.test(t)), `${await list.locator("li").allTextContents()}`);
    await list.locator('[data-unplaced="switch.plug"] .place-piece').click();
    let k = await kitchen();
    const plug = k.furniture.find((f) => f.entity === "switch.plug");
    assert(plug?.model === "modern:smart_plug" && plug.mount === "wall", `plug: ${JSON.stringify(k.furniture)}`);
    await page.keyboard.press("Escape");
    await room.click({ position: { x: 20, y: 20 } });
    if (!(await list.getAttribute("open").then((x) => x !== null))) await list.locator("summary", { hasText: "1" }).click();
    await list.locator('[data-unplaced="switch.relay"] .place-point').dragTo(room, { targetPosition: { x: 60, y: 50 } });
    k = await kitchen();
    assert(k.devices?.length === 1 && k.devices[0].entity === "switch.relay", `point: ${JSON.stringify(k.devices)}`);
    assert((await list.count()) === 0, "still listed as not on the plan");
  });

  test("the point is dragged, undone, and taken away again", async () => {
    const dot = page.locator("homeslice-panel svg.plan [data-device]");
    const before = (await kitchen()).devices[0].at;
    const b = await dot.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 + 30, { steps: 5 });
    await page.mouse.up();
    const after = (await kitchen()).devices[0].at;
    assert(after[0] > before[0] + 0.2 && after[1] > before[1] + 0.2, `not dragged: ${before} → ${after}`);
    await shot(page, "editor-devices");
    model = await page.evaluate(() => structuredClone(window.panel._model));
    await page.locator("homeslice-panel .inspector li", { hasText: "Hidden point" }).locator("button", { hasText: "Remove" }).click();
    assert(!(await kitchen()).devices, "the point is still there");
    await page.locator("homeslice-panel .inspector details.unplaced").waitFor();
    assert(errors.length === 0, errors.join(" | "));
  });

  test("the signal map marks both by name where they are", async () => {
    const { page: card } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal", level: "ground" }, undefined, (f) => ({ ...withDevices(f), model }), { icons: true });
    for (const name of ["Dishwasher plug", "Hood relay"]) await card.locator("homeslice-card .signal-mark", { hasText: `${name} · 24 %` }).waitFor();
    await shot(card, "card-signal-devices");
    await card.close();
  });
});
