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

  test("the controls: in the corner and the direction the card asks for, past what else is there", async () => {
    const setup = (patch) => act(page, () => page.evaluate((p) => window.card.setConfig({ ...window.card.baseConfig, ...p }), patch).then(() => page.evaluate(() => (window.card.hass = window.card.hass))));
    const base = { interactive: true, walk: true, layers: ["values"], roof: "toggle", room_labels: "toggle", weather: "weather.home", buttons: [{ entity: "light.hall" }] };
    const rect = (sel) => page.evaluate((sel) => window.card.shadowRoot.querySelector(sel)?.getBoundingClientRect().toJSON() ?? null, sel);
    const apart = (a, b) => !b || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    for (const corner of ["bottom_left", "bottom_right", "top_left", "top_right"])
      for (const direction of ["horizontal", "vertical"]) {
        await setup({ ...base, controls_corner: corner, controls_direction: direction });
        const [box, card, views, tools] = [await rect(".controls"), await rect(".wrap"), await rect(".controls .views"), await rect(".controls .tools")];
        const what = `${corner} ${direction}: ${JSON.stringify(box)}`;
        // inside the card, in its corner
        assert(box.left >= card.left && box.right <= card.right && box.top >= card.top && box.bottom <= card.bottom, `outside the card, ${what}`);
        assert(corner.endsWith("left") ? box.left - card.left < 20 : card.right - box.right < 20, `not at the side, ${what}`);
        assert(corner.startsWith("top") ? box.top - card.top < card.height / 2 : card.bottom - box.bottom < card.height / 2, `not at the edge, ${what}`);
        // rows or columns
        assert(direction === "horizontal" ? views.width > views.height && tools.width > tools.height : views.height > views.width && tools.height > tools.width, `direction, ${what}`);
        // clear of the floors, the weather and the buttons
        for (const other of ["nav.levels", ".weather", ".shortcuts", ".search-open"]) assert(apart(box, await rect(other)), `over ${other}, ${what}`);
        if (corner === "top_right" && direction === "vertical") await shot(page, "phone-controls-top-right");
      }
    // the layers open into the card
    await page.locator("homeslice-card button.layers-open").click();
    await page.evaluate(() => window.card.updateComplete);
    const [layers, card] = [await rect(".layers"), await rect(".wrap")];
    assert(layers && layers.top >= card.top && layers.right <= card.right + 1, `layers: ${JSON.stringify(layers)}`);
    await page.locator("homeslice-card button.layers-open").click();
    // lamp icons hidden, a summary of the lights over the house in the controls' corner instead,
    // the labels off: the controls go above the summary, the summary stays
    await setup({ ...base, controls_corner: "bottom_left", controls_direction: "horizontal", hide: ["light"], summaries: [{ type: "light", left: "12px", bottom: "12px" }] });
    await page.locator("homeslice-card button.labels-toggle").click();
    await page.evaluate(() => window.card.updateComplete);
    const [box, summary] = [await rect(".controls"), await rect(".wrap > .summary")];
    assert(summary && summary.height > 0 && apart(box, summary) && box.bottom <= summary.top, `controls ${JSON.stringify(box)}, summary ${JSON.stringify(summary)}`);
    const shown = await page.evaluate(() => ({ labels: window.card.shadowRoot.querySelectorAll(".label").length, lamps: window.card.shadowRoot.querySelectorAll(".label .lamp").length, badges: window.card.shadowRoot.querySelectorAll(".wrap > .summary > *").length }));
    assert(shown.lamps === 0 && shown.badges > 0, `with the labels toggled: ${JSON.stringify(shown)}`);
    await shot(page, "phone-controls-summary");
    // a plan, of one floor or all, has no turning buttons
    for (const plan of [{ mode: "plan" }, { mode: "plan", floors: "all" }, { mode: "tilted" }]) {
      await setup({ ...base, ...plan });
      assert(!(await page.locator("homeslice-card .controls .views").count()), `turning buttons on ${JSON.stringify(plan)}`);
    }
    await setup({});
    await page.evaluate(() => localStorage.removeItem("homeslice-labels:home"));
    assert(errors.length === 0, errors.join(" | "));
  });
});
