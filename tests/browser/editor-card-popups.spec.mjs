// the card's editor: rooms' panels and popups of one's own, their cards in Home Assistant's own editor (a stand-in here) (#149)
import { test } from "@playwright/test";
import { assert, loadFixture, open, setBrowser } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const start = async (config = {}, stack = true) => {
  const { page, errors } = await open(fixture, {}, { width: 1000, height: 1400 }, undefined, { icons: true });
  await page.evaluate(
    async ([f, c, stack]) => {
      window.stacks = [];
      // what HA's vertical stack brings: its editor, made once the card is loaded
      if (stack) {
        customElements.define("fake-stack-editor", class extends HTMLElement {
          constructor() { super(); this.sets = []; window.stacks.push(this); }
          setConfig(config) { this.sets.push(config); this.textContent = config.cards.map((x) => x.type).join(", ") || "pick a card"; }
          say(cards) { this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: { type: "vertical-stack", cards } }, bubbles: true, composed: true })); }
        });
        customElements.define("hui-vertical-stack-card", class extends HTMLElement { static async getConfigElement() { return document.createElement("fake-stack-editor"); } });
      } else window.loadCardHelpers = undefined;
      await window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", ...c });
      window.cardEditor.lovelace = { config: "the dashboard" };
    },
    [loadFixture(fixture), config, stack],
  );
  const section = page.locator('homeslice-card-editor details[data-section="popups"]');
  await section.locator("summary").first().click();
  return { page, errors, section, last: () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).popups)) };
};

test.describe.serial("popups in the card's editor", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a room's panel: added, its cards from HA's editor, laid out, taken away", async () => {
    const { page, errors, section, last } = await start();
    const rooms = section.locator('[data-add-popup="room"]');
    await rooms.selectOption({ label: "Kitchen" });
    assert((await last()) === '{"kitchen":{"cards":[]}}', await last());
    const kitchen = section.locator('[data-popup="kitchen"]');
    // (what was just added is open)
    await kitchen.locator("fake-stack-editor").waitFor();
    assert(!(await rooms.locator("option", { hasText: "Kitchen" }).count()), "the kitchen can be added twice");
    assert(await page.evaluate(() => window.stacks[0].hass === window.cardEditor._hass && window.stacks[0].lovelace.config === "the dashboard" && window.stacks[0].sets.length === 1), "what the editor is given");
    // its changes are the popup's cards, not another card's config; it isn't told what it said itself
    await page.evaluate(() => { window.before = window.editorConfigs.length; window.stacks[0].say([{ type: "tile", entity: "light.kitchen" }]); });
    assert((await last()) === '{"kitchen":{"cards":[{"type":"tile","entity":"light.kitchen"}]}}', await last());
    assert(await page.evaluate(() => window.editorConfigs.length === window.before + 1 && window.stacks[0].sets.length === 1), "told twice, or set back");
    await kitchen.locator('[data-popup-field="mode"]').selectOption("replace");
    await kitchen.locator('[data-popup-field="columns"]').fill("2");
    await kitchen.locator('[data-popup-field="columns"]').blur();
    await kitchen.locator('[data-id="temperature"]').uncheck();
    assert((await last()) === '{"kitchen":{"cards":[{"type":"tile","entity":"light.kitchen"}],"mode":"replace","columns":2,"temperature":false}}', await last());
    await section.screenshot({ path: "test-results/editor-card-popups.png" });
    // changed elsewhere (in YAML, undone): the editor shows it
    await page.evaluate(() => window.cardEditor.setConfig({ ...window.editorConfigs.at(-1), popups: { kitchen: { cards: [{ type: "gauge" }] } } }));
    await page.waitForFunction(() => window.stacks[0].textContent === "gauge");
    await kitchen.locator("[data-remove-popup]").click();
    assert((await last()) === undefined, `left over: ${await last()}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("popups of one's own: named, each with its cards, a button chosen for one", async () => {
    const { page, errors, section, last } = await start({ popups: { living_room: { cards: [{ type: "thermostat" }] } }, controls: [{ position: "bottom_right", items: ["menu"] }] });
    // (an entry by its area is the room's)
    assert((await section.locator('[data-popup="living_room"] summary').textContent()).startsWith("Living Room"), "the living room's");
    for (const name of ["TV & Musik für alle", "Kitchen", "Kitchen"]) {
      await section.locator('[data-add-popup="own"]').fill(name);
      await section.locator('[data-add-popup="own"]').press("Enter");
    }
    assert((await last()) === '{"living_room":{"cards":[{"type":"thermostat"}]},"tv_musik_fur_alle":{"name":"TV & Musik für alle","cards":[]},"kitchen_2":{"name":"Kitchen","cards":[]},"kitchen_3":{"name":"Kitchen","cards":[]}}', await last());
    await section.locator('[data-popup="tv_musik_fur_alle"] summary').click();
    await section.locator('[data-popup="tv_musik_fur_alle"] fake-stack-editor').evaluate((x) => x.say([{ type: "media-control" }]));
    assert((await last()).includes('"tv_musik_fur_alle":{"name":"TV & Musik für alle","cards":[{"type":"media-control"}]}'), await last());
    // a button that opens it
    const controls = page.locator('homeslice-card-editor details[data-section="controls"]');
    await controls.locator("summary").first().click();
    await controls.locator('[data-control-group="0"] > summary').click();
    const chip = controls.locator("[data-chip]", { hasText: "TV & Musik" });
    assert((await chip.getAttribute("aria-pressed")) === "false", "chosen already");
    await chip.click();
    const items = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls[0].items));
    assert((await items()) === '["menu",{"popup":"tv_musik_fur_alle"}]' && (await chip.count()) === 1 && (await chip.getAttribute("aria-pressed")) === "true", await items());
    await chip.click();
    assert((await items()) === '["menu"]', await items());
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card beside the editor shows the popup that is open: as wide as it will be but smaller, and the keyboard stays here", async () => {
    const popups = { tv: { name: "TV", width: 900, cards: [{ type: "tile", entity: "light.kitchen" }, { type: "tile", entity: "light.kids" }] }, living_room: { cards: [{ type: "gauge" }] } };
    const { page, errors, section } = await start({ popups });
    // (as HA's dialog does: the card gets each change, now and then as a new one)
    await page.evaluate((popups) => {
      document.getElementById("root").style.width = "560px";
      window.card.setConfig({ ...window.card.baseConfig, popups });
      window.card.hass = window.card.hass;
      window.cardEditor.addEventListener("config-changed", (e) => { window.card.setConfig(e.detail.config); window.card.hass = window.card.hass; });
    }, popups);
    const shown = page.locator("homeslice-card .backdrop.previewed .popup");
    const title = (name) => page.waitForFunction((name) => (window.card.shadowRoot.querySelector(".previewed .popup h2")?.textContent ?? null) === name, name, { timeout: 5000 });
    assert(!(await shown.count()), "a popup before one is open");
    await section.locator('[data-popup="tv"] > summary').click();
    await title("TV");
    await shown.locator(".fake-card").nth(1).waitFor();
    const [box, card, inner] = [await shown.boundingBox(), await page.locator("homeslice-card").boundingBox(), await shown.evaluate((p) => p.offsetWidth)];
    assert(box.x >= card.x && box.x + box.width <= card.x + card.width + 1 && Math.abs(inner - 900) < 3 && box.width < 560, JSON.stringify([box, card, inner]));
    // a change shows, and what is typed next goes where it was
    const name = section.locator('[data-popup="tv"] [data-popup-field="name"]');
    await name.fill("Cinema");
    await name.press("Tab");
    await title("Cinema");
    assert((await page.evaluate(() => window.cardEditor.shadowRoot.activeElement?.dataset.popupField)) === "columns", "the preview took the keyboard");
    await section.screenshot({ path: "test-results/editor-card-popups-preview.png" });
    // a room's: its panel; closed, the house again
    await section.locator('[data-popup="living_room"] > summary').click();
    await title("Living Room");
    await section.locator("summary").first().click();
    await title(null);
    // on the dashboard nothing of this: it takes the whole screen and the keyboard
    await page.evaluate(() => window.card.openCards("tv"));
    await page.waitForFunction(() => window.card.shadowRoot.activeElement?.closest(".popup") && !window.card.shadowRoot.querySelector(".previewed"));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("without HA's editor it says so; the rest works", async () => {
    const { page, section, last } = await start({}, false);
    await section.locator('[data-add-popup="room"]').selectOption({ label: "Hall" });
    await section.locator('[data-popup="hall"] .hint', { hasText: "YAML" }).waitFor();
    await section.locator('[data-popup="hall"] [data-popup-field="width"]').fill("600");
    await section.locator('[data-popup="hall"] [data-popup-field="width"]').blur();
    assert((await last()) === '{"hall":{"cards":[],"width":600}}', await last());
    await page.close();
  });
});
