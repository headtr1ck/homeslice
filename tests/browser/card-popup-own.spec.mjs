// popups of one's own: any cards, opened by a button, another card, a linked piece or homeslice.show
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 1200, height: 800 };
const tile = (entity) => ({ type: "tile", entity });
const media = { columns: 2, cards: [tile("light.living_room"), tile("light.kitchen"), tile("light.hall")] };
const popups = { cameras: { name: "Cameras", width: 600, cards: [tile("light.kids")] }, kitchen: { cards: [tile("light.bedroom")] } };
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
/** The popup shown: its title, headings and cards. */
const shown = (page) =>
  page.evaluate(() => {
    const p = window.card.shadowRoot.querySelector(".popup");
    return p ? [p.querySelector("h2").textContent, p.offsetWidth, ...[...p.querySelectorAll("h3, .cards > *")].map((x) => x.textContent.trim().split(" ").slice(0, 2).join(" "))].join("|") : "-";
  });
const is = async (page, expected, what) => {
  await settled(page);
  // (Home Assistant's cards are loaded once the popup is open)
  for (let i = 0; i < 25 && (await shown(page)) !== expected; i++) await page.waitForTimeout(200);
  assert((await shown(page)) === expected, `${what}: ${await shown(page)}`);
};
const close = async (page) => {
  await page.locator("homeslice-card .popup button.close").click();
  await is(page, "-", "closed");
};

test.describe.serial("popups of one's own", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a button with its own popup, one from popups:, and one there isn't", async () => {
    const controls = [{ items: ["floors"] }, { position: "bottom_right", items: [{ name: "Media", icon: "mdi:speaker", popup: media }, { popup: "cameras" }, { popup: "kitchen" }, { popup: "graphs" }] }];
    const { page, errors } = await open(fixture, { popups, controls }, size);
    const buttons = page.locator("homeslice-card .group button[data-control^='popup:']");
    assert((await buttons.evaluateAll((l) => l.map((b) => b.dataset.control).join())) === "popup:Media,popup:Cameras,popup:kitchen", await buttons.evaluateAll((l) => l.map((b) => b.dataset.control).join()));
    await page.locator("homeslice-card .issues", { hasText: "popup: graphs" }).waitFor();
    await buttons.nth(0).click();
    await is(page, "Media|1100|tile light.living_room|tile light.kitchen|tile light.hall", "media");
    assert((await page.evaluate(() => getComputedStyle(window.card.shadowRoot.querySelector(".popup .cards")).gridTemplateColumns.split(" ").length)) === 2, "not in two columns");
    await shot(page, "card-popup-own");
    await close(page);
    await buttons.nth(1).click();
    await is(page, "Cameras|600|tile light.kids", "cameras");
    await close(page);
    // a room's entry: that room's panel, with its own cards too
    await buttons.nth(2).click();
    await page.locator("homeslice-card .popup .cards > *").first().waitFor();
    assert(/^Kitchen\|1100\|Lights\|tile light.kitchen.*tile light.bedroom$/.test(await shown(page)), await shown(page));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("another card, a linked lamp and homeslice.show open it, without the rooms' panels too", async () => {
    const action = (homeslice) => ({ action: "fire-dom-event", homeslice });
    const config = {
      popups,
      room_panel: false,
      overlays: [{ card: tile("light.kitchen"), top: "10px", right: "10px" }],
      actions: { "light.kitchen": { tap_action: action({ popup: "cameras" }) } },
      controls: [{ position: "bottom_right", items: [{ name: "Lamps", tap_action: action({ popup: { name: "Lamps", cards: [tile("light.hall")] } }) }] }],
    };
    const { page, errors } = await open(fixture, config, size);
    const tap = (homeslice) => page.evaluate((h) => window.card.shadowRoot.querySelector(".card-overlay .fake-card, .popup .fake-card").dispatchEvent(new CustomEvent("ll-custom", { detail: { action: "fire-dom-event", homeslice: h }, bubbles: true, composed: true })), homeslice);
    await page.waitForSelector("homeslice-card .card-overlay .fake-card");
    await tap({ popup: "cameras" });
    await is(page, "Cameras|600|tile light.kids", "from a card");
    // from one popup to the next; one there isn't changes nothing
    await tap({ popup: { name: "Media", ...media, width: 500 } });
    await is(page, "Media|500|tile light.living_room|tile light.kitchen|tile light.hall", "the next");
    await tap({ popup: "graphs" });
    await is(page, "Media|500|tile light.living_room|tile light.kitchen|tile light.hall", "none of that name");
    await close(page);
    await page.locator("homeslice-card .group button", { hasText: "Lamps" }).click();
    await is(page, "Lamps|1100|tile light.hall", "a button's action");
    await close(page);
    assert(await page.evaluate(() => window.card.ownAction("light.kitchen", "tap")), "the lamp has no action");
    await is(page, "Cameras|600|tile light.kids", "a linked piece");
    await close(page);

    const show = (data) => page.evaluate((d) => window.card.hass.show(d), data);
    const over = () => page.evaluate(() => { window.card.lastTouch = 0; return window.card.endEvent(); });
    const level = () => page.evaluate(() => window.card._level);
    await show({ popup: "cameras", seconds: 600 });
    await is(page, "Cameras|600|tile light.kids", "homeslice.show");
    assert((await level()) === null, "the house turned");
    await over();
    await is(page, "-", "over");
    await show({ popup: "cameras", area_id: "kids_room", seconds: 600 });
    await is(page, "Cameras|600|tile light.kids", "with a place");
    assert((await level()) === "first", "not at the place");
    await over();
    await is(page, "-", "over there");
    assert((await level()) === null, "not back");
    await show({ popup: "graphs", seconds: 600 });
    await is(page, "-", "a popup this card doesn't have");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });
});
