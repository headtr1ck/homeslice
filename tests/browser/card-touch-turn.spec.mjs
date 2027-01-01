// card: which way the mouse and a finger turn the house (reverse_drag:)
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

/** How far to the right a point of the house on the viewer's side moves on the screen. */
const nearSide = (page, type, dx) =>
  page.evaluate(() => {
    const { camera } = window.card.renderer;
    const V = camera.position.constructor;
    const towards = camera.getWorldDirection(new V()).setY(0).normalize().multiplyScalar(-3);
    window.nearSide = (from) => window.card.renderer.boxFor(null).getCenter(new V()).add(from ?? towards).project(camera).x;
    window.towards = towards;
    return window.nearSide();
  }).then(async (before) => {
    await drag(page, type, dx, 0);
    return (await page.evaluate(() => (window.card.renderer.camera.updateMatrixWorld(), window.nearSide(window.towards)))) - before;
  });

test.describe.serial("turning by dragging", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("the house goes along with the hand; reverse_drag: the other way round with the mouse, by touch or both", async () => {
    const turned = {};
    for (const reverse_drag of [undefined, "none", "mouse", "touch", "both"]) {
      // (the older option says nothing any more)
      const { page, errors } = await open("dev/fixtures/demo-hass.json", { interactive: true, reverse_drag, ...(reverse_drag ? {} : { reverse_touch: true }) });
      if (!reverse_drag) for (const type of ["mouse", "touch"]) assert((await nearSide(page, type, 40)) > 0.01, `${type}: the near side should go to the right with it`);
      const mouse = await drag(page, "mouse", 40, 10);
      const finger = await drag(page, "touch", 40, 10);
      assert(mouse.tilted > 1 && near(mouse.tilted, finger.tilted), `${reverse_drag}: tilting stays: ${JSON.stringify([mouse, finger])}`);
      assert(near(Math.abs(mouse.turned), 14) && near(Math.abs(finger.turned), 14), `${reverse_drag}: as far: ${JSON.stringify([mouse, finger])}`);
      turned[reverse_drag] = [mouse, finger].map((d) => (d.turned > 0 ? "with" : "against")).join();
      const two = await drag(page, "touch", 40, 20, 2);
      assert(near(two.turned, 0) && near(two.tilted, 0), `two fingers turned the house: ${JSON.stringify(two)}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
    assert(JSON.stringify(turned) === JSON.stringify({ undefined: "with,with", none: "with,with", mouse: "against,with", touch: "with,against", both: "against,against" }), JSON.stringify(turned));
  });

  test("the card's editor offers it once turning is allowed", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const config = { type: "custom:homeslice-card", house: "demo" };
    await page.evaluate(([f, c]) => window.setupCardEditor(f, c), [loadFixture("dev/fixtures/demo-hass.json"), config]);
    const box = page.locator("homeslice-card-editor select[data-reverse-drag]");
    await box.waitFor({ state: "attached" });
    assert(await box.evaluate((b) => b.closest("label").hidden), "offered though the view is locked");
    await page.evaluate((c) => window.cardEditor.setConfig({ ...c, interactive: true }), config);
    await page.waitForFunction(() => !window.cardEditor.shadowRoot.querySelector("select[data-reverse-drag]").closest("label").hidden);
    const choose = (value) => box.evaluate((b, v) => ((b.value = v), b.dispatchEvent(new Event("change"))), value);
    await choose("mouse");
    assert((await page.evaluate(() => window.editorConfigs.at(-1).reverse_drag)) === "mouse", "not in the config");
    await choose("none");
    assert((await page.evaluate(() => "reverse_drag" in window.editorConfigs.at(-1))) === false, "the default stayed in the config");
    await page.close();
  });

  test("the editor's 3D preview goes along with the hand, too", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
    await page.waitForFunction(() => window.panel.renderer?.orientation);
    const azimuth = () => page.evaluate(() => window.panel.renderer.orientation.azimuth);
    const before = await azimuth();
    const box = await page.locator("homeslice-panel canvas.preview").boundingBox();
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + 100, { steps: 4 });
    await page.mouse.up();
    const turned = (((await azimuth()) - before + 540) % 360) - 180;
    assert(near(turned, 14), `turned ${turned}`);
    await page.close();
  });
});
