// a floor's short name on its button (display_name in the house), and buttons as wide as the longest name
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
/** The demo house with these floor names on cards. */
const named = (names) => (f) => {
  for (const l of f.model.levels) if (names[l.id]) l.display_name = names[l.id];
  return f;
};
const buttons = (page) =>
  page.locator("homeslice-card nav.levels button").evaluateAll((l) => l.map((b) => ({ text: b.textContent.trim(), title: b.title, label: b.getAttribute("aria-label"), width: Math.round(b.getBoundingClientRect().width) })));

test.describe.serial("floor names on cards", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("the buttons: the short name, the full one in the tooltip, all as wide as the longest", async () => {
    const plain = await open(fixture);
    const before = await buttons(plain.page);
    assert(before.map((b) => b.text).join() === "First Floor,Ground Floor,All floors" && before.every((b) => !b.title && !b.label), `the usual buttons: ${JSON.stringify(before)}`);
    assert(new Set(before.map((b) => b.width)).size === 1, `not the same width: ${JSON.stringify(before)}`);
    await plain.page.close();

    const { page, errors } = await open(fixture, {}, undefined, named({ ground: "G" }));
    const one = await buttons(page);
    assert(JSON.stringify(one.map(({ width: _, ...b }) => b)) === JSON.stringify([{ text: "First Floor", title: "", label: null }, { text: "G", title: "Ground Floor", label: "Ground Floor" }, { text: "All floors", title: "", label: null }]), `one short name: ${JSON.stringify(one)}`);
    assert(new Set(one.map((b) => b.width)).size === 1 && one[0].width < before[0].width, `as wide as the longest: ${JSON.stringify(one)}, before ${before[0].width}`);
    await page.locator('homeslice-card nav.levels button[title="Ground Floor"]').click();
    await page.waitForFunction(() => window.card._level === "ground");
    assert(!errors.length, errors.join("\n"));
    await shot(page, "card-floor-names");
    await page.close();
  });

  test("a card without the button for the whole house: as narrow as a finger needs", async () => {
    const { page } = await open(fixture, { mode: "tilted" }, undefined, named({ ground: "G", first: "1" }));
    const l = await buttons(page);
    assert(l.map((b) => b.text).join() === "1,G" && l.every((b) => b.width === 44), JSON.stringify(l));
    await page.close();
  });

  test("the house editor: a floor's name on cards", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture(fixture));
    await page.evaluate(() => (window.panel._level = "ground"));
    const saved = () => page.evaluate(() => JSON.stringify(window.panel._model.levels.map((l) => l.display_name ?? null)));
    const name = page.locator("homeslice-panel input[data-display-name]");
    assert((await name.getAttribute("placeholder")) === "Ground Floor", "the full name isn't the hint");
    await name.fill("G");
    await name.press("Tab");
    assert((await saved()) === '["G",null]', await saved());
    await name.fill("");
    await name.press("Tab");
    assert((await saved()) === "[null,null]", await saved());
    await page.close();
  });
});
