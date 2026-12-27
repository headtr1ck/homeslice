// a floor's short name on its button (display_name in the house), and buttons as wide as the longest name
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
/** The demo house with these floor names on cards, and one for the whole house. */
const named = (names, all) => (f) => {
  if (all) f.model.display_name = all;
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
    const mixedAligns = await page.locator("homeslice-card nav.levels button:not(.section)").evaluateAll((els) => els.map((b) => getComputedStyle(b).textAlign));
    assert(mixedAligns.every((a) => a === "left"), `mixed column should stay left-aligned: ${JSON.stringify(mixedAligns)}`);
    await page.locator('homeslice-card nav.levels button[title="Ground Floor"]').click();
    await page.waitForFunction(() => window.card._level === "ground");
    assert(!errors.length, errors.join("\n"));
    await shot(page, "card-floor-names");
    await page.close();
  });

  test("the button for the whole house: a text of its own, and it still shows every floor", async () => {
    const { page } = await open(fixture, {}, undefined, named({ ground: "G", first: "1" }, "All"));
    const l = await buttons(page);
    assert(l.map((b) => b.text).join() === "1,G,All" && l[2].title === "All floors" && l[2].label === "All floors", JSON.stringify(l));
    assert(new Set(l.map((b) => b.width)).size === 1 && l[0].width < 60, `as wide as "All": ${JSON.stringify(l)}`);
    const shortAligns = await page.locator("homeslice-card nav.levels button:not(.section)").evaluateAll((els) => els.map((b) => getComputedStyle(b).textAlign));
    assert(shortAligns.every((a) => a === "center"), `short labels should be centred: ${JSON.stringify(shortAligns)}`);
    await page.locator('homeslice-card nav.levels button[title="Ground Floor"]').click();
    await page.waitForFunction(() => window.card._level === "ground");
    await page.locator('homeslice-card nav.levels button[title="All floors"]').click();
    await page.waitForFunction(() => window.card._level === null);
    await page.close();
  });

  test("icons instead of names: on the buttons and a room's label, the full names kept for the tooltip and screen readers", async () => {
    const { page } = await open(fixture, {}, undefined, (f) => {
      f.model.levels[0].rooms.find((r) => r.id === "kitchen").display_name = "mdi:stove";
      return named({ ground: "mdi:home-floor-g", first: "EG: 1" }, "mdi:home")(f);
    });
    const icons = await page.locator("homeslice-card nav.levels button").evaluateAll((l) => l.map((b) => `${b.querySelector("ha-icon")?.getAttribute("icon") ?? b.textContent.trim()}|${b.getAttribute("aria-label")}`));
    assert(icons.join() === "EG: 1|First Floor,mdi:home-floor-g|Ground Floor,mdi:home|All floors", `buttons: ${icons}`);
    const iconAligns = await page.locator("homeslice-card nav.levels button:not(.section)").evaluateAll((els) => els.map((b) => getComputedStyle(b).textAlign));
    assert(iconAligns.join() === "left,center,center", `icon buttons should be centred: ${JSON.stringify(iconAligns)}`);
    await page.locator('homeslice-card .label button.name[aria-label="Kitchen"] ha-icon[icon="mdi:stove"]').waitFor();
    await page.close();
  });

  test("a card without the button for the whole house: as narrow as a finger needs", async () => {
    const { page } = await open(fixture, { mode: "tilted" }, undefined, named({ ground: "G", first: "1" }));
    const l = await buttons(page);
    assert(l.map((b) => b.text).join() === "1,G" && l.every((b) => b.width === 44), JSON.stringify(l));
    await page.close();
  });

  test("the house editor: a floor's name on cards, and the whole house's", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture(fixture));
    await page.evaluate(() => (window.panel._level = "ground"));
    const saved = () => page.evaluate(() => JSON.stringify(window.panel._model.levels.map((l) => l.display_name ?? null)));
    const name = page.locator("homeslice-panel input[data-name-field='floor']");
    assert((await name.getAttribute("placeholder")) === "Ground Floor", "the full name isn't the hint");
    await name.fill("G");
    await name.press("Tab");
    assert((await saved()) === '["G",null]', await saved());
    await name.fill("");
    await name.press("Tab");
    assert((await saved()) === "[null,null]", await saved());
    // an icon's name shows the icon in the field, already while typing
    const icon = page.locator("homeslice-panel label.named ha-icon");
    const drawn = () => icon.getAttribute("icon");
    assert((await drawn()) === "", "an icon in an empty field");
    await name.pressSequentially("mdi:stairs");
    assert((await drawn()) === "mdi:stairs" && (await saved()) === "[null,null]", `while typing: ${await drawn()}`);
    const [field, sign] = [await name.boundingBox(), await icon.boundingBox()];
    assert(sign.x > field.x + field.width / 2 && sign.x + sign.width <= field.x + field.width && sign.y >= field.y && sign.y + sign.height <= field.y + field.height, `not in the field: ${JSON.stringify([field, sign])}`);
    await name.press("Tab");
    assert((await saved()) === '["mdi:stairs",null]' && (await drawn()) === "mdi:stairs", await saved());
    await name.fill("G");
    assert((await drawn()) === "", "the icon stays for a text");
    await name.press("Tab");
    // the one for the whole house: in the house's settings
    await page.evaluate(() => (window.panel._settings = {}));
    const all = page.locator("homeslice-panel input[data-name-field='house']");
    const house = () => page.evaluate(() => window.panel._model.display_name ?? null);
    assert((await all.getAttribute("placeholder")) === "All floors", "the usual text isn't the hint");
    await all.fill("All");
    await all.press("Tab");
    assert((await house()) === "All", await house());
    await all.fill("");
    await all.press("Tab");
    assert((await house()) === null, await house());
    await page.close();
  });
});
