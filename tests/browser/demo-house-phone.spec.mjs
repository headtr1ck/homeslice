// demo house, phone
import { test } from "@playwright/test";
import { join } from "node:path";
import { act, assert, browser, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, phone", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", {}, { width: 390, height: 800 }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("on a phone the popup is a bottom sheet that closes when swiped down", async () => {
    await shot(page, "phone-card");
    await page.locator("homeslice-card .label button.name", { hasText: "Kitchen" }).click();
    await page.waitForSelector("homeslice-card .popup .fake-card");
    await page.waitForTimeout(300);
    const box = await page.locator("homeslice-card .popup").boundingBox();
    assert(Math.abs(box.y + box.height - 800) < 2 && box.width === 390, `sheet at ${JSON.stringify(box)}`);
    await shot(page, "phone-sheet");
    const grab = await page.locator("homeslice-card .popup .grabber").boundingBox();
    await page.mouse.move(grab.x + 100, grab.y + 10);
    await page.mouse.down();
    await page.mouse.move(grab.x + 100, grab.y + 60, { steps: 4 });
    await page.mouse.up();
    assert(await page.locator("homeslice-card .popup").count(), "a small pull closed the sheet");
    await page.mouse.move(grab.x + 100, grab.y + 10);
    await page.mouse.down();
    await page.mouse.move(grab.x + 100, grab.y + 200, { steps: 6 });
    await page.mouse.up();
    assert(!(await page.locator("homeslice-card .popup").count()), "swiping down didn't close the sheet");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("room labels: a labels button, hidden at first on a phone, remembered on this device; or always hidden", async () => {
    const key = "homeslice-labels:home";
    await page.evaluate((k) => localStorage.removeItem(k), key);
    const setup = (patch) => act(page, () => page.evaluate((p) => window.card.setConfig({ ...window.card.baseConfig, ...p }), patch).then(() => page.evaluate(() => (window.card.hass = window.card.hass))));
    // the labels drawn, and the rooms with an alert (those keep theirs)
    const labels = () =>
      page.evaluate(() => ({ drawn: window.card.shadowRoot.querySelectorAll(".label").length, all: window.card._labels.length, alerts: window.card._labels.filter((l) => l.alerts.length).length }));
    let l = await labels();
    assert(l.drawn === l.all && l.all >= 4, `labels by default: ${JSON.stringify(l)}`);
    await setup({ room_labels: "toggle" });
    l = await labels();
    assert(l.drawn === l.alerts, `on a phone they start hidden: ${JSON.stringify(l)}`);
    await shot(page, "phone-labels-hidden");
    // a wider card: shown, until the viewer chooses
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".label").length === window.card._labels.length);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".label").length < window.card._labels.length);
    // (only the labels change: nothing is drawn again)
    await page.locator("homeslice-card button.labels-toggle").click();
    await page.evaluate(() => window.card.updateComplete);
    l = await labels();
    assert(l.drawn === l.all, `the button shows them: ${JSON.stringify(l)}`);
    // kept on this device: still shown after the card is set up again
    await setup({ room_labels: "toggle" });
    l = await labels();
    assert(l.drawn === l.all && (await page.evaluate((k) => localStorage.getItem(k), key)) === "1", `the choice was not kept: ${JSON.stringify(l)}`);
    // always hidden: no button
    await setup({ room_labels: "hide" });
    l = await labels();
    assert(l.drawn === l.alerts && !(await page.locator("homeslice-card button.labels-toggle").count()), `hide: ${JSON.stringify(l)}`);
    await setup({});
    await page.evaluate((k) => localStorage.removeItem(k), key);
    assert(errors.length === 0, errors.join(" | "));
  });
});
