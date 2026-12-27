// the floor buttons and the controls: icons and letters in the middle of their button, whatever the font
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

/** How far the middle of what is painted of an element is from its button's (px, down and right). */
const off = async (page, button, part) => {
  const [b, box] = [await button.boundingBox(), await button.locator(part).first().boundingBox()];
  const png = (await page.screenshot({ clip: { x: box.x - 1, y: b.y, width: box.width + 2, height: b.height } })).toString("base64");
  const ink = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    const px = x.getImageData(0, 0, c.width, c.height).data;
    const [xs, ys] = [[], []];
    for (let i = 0; i < px.length; i += 4) {
      const y = Math.floor(i / 4 / c.width);
      if (px[i] > 130 && y > 6 && y < c.height - 7) xs.push((i / 4) % c.width), ys.push(y);
    }
    return { x: (Math.min(...xs) + Math.max(...xs) + 1) / 2, y: (Math.min(...ys) + Math.max(...ys) + 1) / 2 };
  }, png);
  return { x: box.x - 1 + ink.x - (b.x + b.width / 2), y: ink.y - b.height / 2 };
};

test.describe.serial("the middle of the buttons", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("icons and letters stand in it, on the floor buttons and the controls", async () => {
    for (const font of ["sans-serif", "serif"]) {
      const { page, errors } = await open(
        "dev/fixtures/demo-hass.json",
        { controls: [{ items: ["floors"] }, { position: "top_right", layout: "column", items: [{ name: "HE", icon: "mdi:floor-plan", level: "first" }, { name: "EH", level: "first" }] }] },
        { width: 900, height: 640 },
        (f) => {
          f.model.levels[0].display_name = "H";
          f.model.levels[1].display_name = "mdi:home";
          f.model.sections = [{ id: "stairs", name: "HE", line: [[-1, 5], [9, 5]], look: "north" }];
          f.model.display_name = "EH";
          return f;
        },
        { icons: true },
      );
      await page.evaluate((font) => (window.card.shadowRoot.querySelector("ha-card").style.fontFamily = font), font);
      await page.waitForTimeout(300);
      const floor = (text) => page.locator("homeslice-card nav.levels button:not(.section)", { hasText: text });
      const own = (text) => page.locator("homeslice-card .group button", { hasText: text });
      const icon = page.locator("homeslice-card nav.levels button:has(> ha-icon):not(.section)");
      const at = {
        icon: await off(page, icon, "ha-icon"),
        letter: await off(page, floor(/^\s*H\s*$/), ".text"),
        letters: await off(page, floor("EH"), ".text"),
        section: await off(page, page.locator("homeslice-card nav.levels button.section"), ".text"),
        "beside an icon": await off(page, own("HE"), ".text"),
        control: await off(page, own("EH"), ".text"),
      };
      for (const [name, d] of Object.entries(at)) assert(Math.abs(d.y) <= 1, `${font}, ${name} not in the middle: ${JSON.stringify(at)}`);
      for (const name of ["icon", "letter", "letters", "control"]) assert(Math.abs(at[name].x) <= 1, `${font}, ${name} not in the middle across: ${JSON.stringify(at)}`);
      await shot(page, `card-button-middle-${font}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });
});
