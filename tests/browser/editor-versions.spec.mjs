// editor, named versions: the house kept under a name, changed, compared with it (its rooms
// dashed over the plan, what changed listed), brought back and undone, and deleted
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, named versions", () => {
  let page, errors;
  const panel = (sel) => page.locator(`homeslice-panel ${sel}`);
  const openSettings = async () => {
    if (!(await page.evaluate(() => !!window.panel._settings))) await panel("header button[aria-label='House settings']").click();
  };

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("keep the house under a name", async () => {
    await openSettings();
    await panel("[data-version-name]").fill("Before the renovation");
    await panel("[data-version-keep]").click();
    await panel("[data-version]").first().waitFor();
    assert((await panel(".versions .version-name").first().textContent()).startsWith("Before the renovation"), "the version isn't listed");
  });

  test("compare: the old rooms dashed over the plan, what changed listed", async () => {
    // the first room grows by a metre, the second goes
    const [grown, gone] = await page.evaluate(() => {
      const m = structuredClone(window.panel._model);
      const rooms = m.levels[0].rooms;
      const room = rooms[0];
      if (room.rect) room.rect = [room.rect[0], room.rect[1], room.rect[2] + 1, room.rect[3]];
      else room.polygon = room.polygon.map(([x, y]) => [x * 1.2, y]);
      const removed = rooms.splice(1, 1)[0];
      window.panel.commit(m);
      return [room.id, removed.id];
    });
    await openSettings();
    await panel("[data-version] [data-version-compare]").first().click();
    const bar = panel("[data-compare]");
    await bar.waitFor();
    const text = await bar.textContent();
    assert(text.includes("Before the renovation"), `bar: ${text}`);
    assert(/→/.test(text) && text.includes("m²"), `no room grown: ${text}`);
    assert(text.includes("taken away"), `no room taken away: ${text}`);
    assert((await panel(`.compare-then polygon[data-then="${gone}"]`).count()) === 1, "the room taken away isn't drawn");
    assert((await panel(`.compare-then polygon[data-then="${grown}"]`).count()) === 1, "the old room isn't drawn");
    await shot(page, "editor-versions-compare");
    await bar.locator("[data-compare-stop]").click();
    assert((await panel("[data-compare]").count()) === 0 && (await panel(".compare-then").count()) === 0, "still comparing");
  });

  test("restore: the version back in the editor, undone with Ctrl+Z", async () => {
    const changed = await page.evaluate(() => window.panel._model.levels[0].rooms.length);
    await openSettings();
    await panel("[data-version] [data-version-restore]").first().click();
    const back = await page.evaluate(() => window.panel._model.levels[0].rooms.length);
    assert(back === changed + 1, `rooms after restoring: ${back} (were ${changed})`);
    await page.keyboard.press("Control+z");
    assert((await page.evaluate(() => window.panel._model.levels[0].rooms.length)) === changed, "undo didn't take it back");
  });

  test("delete it", async () => {
    await openSettings();
    await panel("[data-version] [data-version-delete]").first().click();
    await page.waitForFunction(() => !document.querySelector("homeslice-panel").shadowRoot.querySelector("[data-version]"));
    assert(errors.length === 0, errors.join("\n"));
  });
});
