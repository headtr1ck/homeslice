// a view of one card (panel): HA takes corners and borders off every card in it; those on this one keep theirs (#145)
import { test } from "@playwright/test";
import { assert, open, setBrowser } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";

test.describe.serial("in a view of one card", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("the cards on it have the theme's corners and borders, there and elsewhere", async () => {
    // [what the view around it says, what a card on it gets]
    for (const [name, around, wanted] of [
      ["panel", { "--restore-card-border-radius": "20px", "--restore-card-border-width": "2px", "--restore-card-box-shadow": "none", "--ha-card-border-radius": "0px", "--ha-card-border-width": "0" }, ["20px", "2px"]],
      ["a theme's own", { "--ha-card-border-radius": "6px", "--ha-card-border-width": "0" }, ["6px", "0"]],
      ["nothing set", {}, ["12px", "1px"]],
    ]) {
      const { page, errors } = await open(fixture, { overlays: [{ card: { type: "tile", entity: "light.kitchen" } }], controls: [{ position: "below", style: "tiles", items: ["rooms"] }] }, { width: 1000, height: 900 });
      await page.evaluate((vars) => Object.entries(vars).forEach(([k, v]) => document.getElementById("root").style.setProperty(k, v)), { "--primary-background-color": "rgb(1, 2, 3)", "--card-background-color": "rgb(4, 5, 6)", ...around });
      await page.locator("homeslice-card .tiles button", { hasText: "Living Room" }).click();
      await page.waitForSelector("homeslice-card .popup .fake-card");
      const got = (sel) => page.locator(`homeslice-card ${sel}`).first().evaluate((x) => ["--ha-card-border-radius", "--ha-card-border-width"].map((v) => getComputedStyle(x).getPropertyValue(v).trim()));
      for (const sel of [".popup .fake-card", ".below-cards .fake-card"]) assert((await got(sel)).join() === wanted.join(), `${name}, ${sel}: ${await got(sel)}`);
      const colour = () => page.locator("homeslice-card .popup").evaluate((x) => getComputedStyle(x).backgroundColor);
      assert((await colour()) === "rgb(1, 2, 3)", `${name}, several cards on ${await colour()}`);
      await page.evaluate(() => document.getElementById("root").style.setProperty("--homeslice-popup-background", "rgb(7, 8, 9)"));
      assert((await colour()) === "rgb(7, 8, 9)", `${name}, the theme's: ${await colour()}`);
      // a single card is all of the popup: no border, the corners stay
      await page.evaluate(() => { window.card.closePopup(); window.card.openCards({ name: "One", cards: [{ type: "tile", entity: "light.kids" }] }); });
      await page.waitForSelector("homeslice-card .popup.one-card .fake-card");
      assert((await got(".popup .fake-card")).join() === [wanted[0], "0"].join(), `${name}, a single card: ${await got(".popup .fake-card")}`);
      assert((await colour()) === "rgb(4, 5, 6)", `${name}, a single card on ${await colour()}`);
      // (the lists of lights and covers don't change their colour with how many there are)
      await page.evaluate(() => { window.card.hass = { ...window.card.hass, states: Object.fromEntries(Object.entries(window.card.hass.states).filter(([id]) => !id.startsWith("light.") || id === "light.kitchen")) }; window.card.openMenu("light", "ground"); });
      await page.waitForSelector("homeslice-card .popup.with-menu.more-cards .fake-card");
      const tile = await page.locator("homeslice-card .tiles .pair").first().evaluate((x) => getComputedStyle(x).borderTopLeftRadius);
      assert(tile === wanted[0], `${name}, a tile: ${tile}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });
});
