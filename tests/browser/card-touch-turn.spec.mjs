// card: which way a finger turns the house (reverse_touch:)
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser } from "./helpers.mjs";

/** Drags with one pointer (or two, moving together) and tells how far the house turned and tilted, in degrees. */
const drag = (page, type, dx, dy, fingers = 1) =>
  page.evaluate(
    ([type, dx, dy, fingers]) => {
      const canvas = window.card.shadowRoot.querySelector("canvas");
      const box = canvas.getBoundingClientRect();
      const send = (name, i, x, y) =>
        canvas.dispatchEvent(new PointerEvent(name, { pointerId: i + 1, pointerType: type, isPrimary: i === 0, clientX: box.x + 300 + 80 * i + x, clientY: box.y + 300 + y, bubbles: true, composed: true }));
      // (a pointer made up here can't be captured)
      Element.prototype.setPointerCapture = () => {};
      const before = { ...window.card.renderer.orientation };
      const ids = [...Array(fingers).keys()];
      for (const i of ids) send("pointerdown", i, 0, 0);
      for (const i of ids) send("pointermove", i, dx, dy);
      const after = window.card.renderer.orientation;
      for (const i of ids) send("pointerup", i, dx, dy);
      return { turned: ((after.azimuth - before.azimuth + 540) % 360) - 180, tilted: after.elevation - before.elevation };
    },
    [type, dx, dy, fingers],
  );
const near = (a, b) => Math.abs(a - b) < 0.01;

test.describe.serial("turning by touch", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("reverse_touch: one finger turns the other way round, tilting as before; the mouse and two fingers don't change", async () => {
    const plain = await open("dev/fixtures/demo-hass.json", { interactive: true });
    const finger = await drag(plain.page, "touch", 40, 20);
    const mouse = await drag(plain.page, "mouse", 40, 20);
    assert(finger.turned < -5 && finger.tilted > 2, `a finger: ${JSON.stringify(finger)}`);
    assert(near(finger.turned, mouse.turned), "finger and mouse should turn alike without the option");
    await plain.page.close();

    const { page, errors } = await open("dev/fixtures/demo-hass.json", { interactive: true, reverse_touch: true });
    const reversed = await drag(page, "touch", 40, 20);
    assert(near(reversed.turned, -finger.turned) && near(reversed.tilted, finger.tilted), `reversed: ${JSON.stringify(reversed)}, before ${JSON.stringify(finger)}`);
    const still = await drag(page, "mouse", 40, 20);
    assert(near(still.turned, mouse.turned), `the mouse turned ${still.turned}, before ${mouse.turned}`);
    const two = await drag(page, "touch", 40, 20, 2);
    assert(near(two.turned, 0) && near(two.tilted, 0), `two fingers turned the house: ${JSON.stringify(two)}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's editor offers it once turning is allowed", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const config = { type: "custom:homeslice-card", house: "demo" };
    await page.evaluate(([f, c]) => window.setupCardEditor(f, c), [loadFixture("dev/fixtures/demo-hass.json"), config]);
    const box = page.locator("homeslice-card-editor input[data-reverse-touch]");
    await box.waitFor({ state: "attached" });
    assert(await box.evaluate((b) => b.closest("label").hidden), "offered though the view is locked");
    await page.evaluate((c) => window.cardEditor.setConfig({ ...c, interactive: true }), config);
    await page.waitForFunction(() => !window.cardEditor.shadowRoot.querySelector("input[data-reverse-touch]").closest("label").hidden);
    await box.evaluate((b) => b.click());
    assert((await page.evaluate(() => window.editorConfigs.at(-1).reverse_touch)) === true, "not in the config");
    await box.evaluate((b) => b.click());
    assert((await page.evaluate(() => "reverse_touch" in window.editorConfigs.at(-1))) === false, "the default stayed in the config");
    await page.close();
  });
});
