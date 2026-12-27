// demo house, roof
import { test } from "@playwright/test";
import { join } from "node:path";
import { assert, base, browser, loadFixture, setBrowser, shot, triangles } from "./helpers.mjs";

test.describe.serial("demo house, narrow card", () => {
  let page, errors, last;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 700, height: 900 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    // a to-do list and a calendar in Home Assistant, to offer for the plan
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.states["todo.chores"] = { entity_id: "todo.chores", state: "2", attributes: { friendly_name: "Chores" } };
    fixture.states["calendar.house"] = { entity_id: "calendar.house", state: "off", attributes: { friendly_name: "House" } };
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), fixture);
    last = () => page.evaluate(() => window.editorConfigs.at(-1));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("card editor: the options are in groups, the view and what is on the card open at first", async () => {
    const groups = page.locator("homeslice-card-editor details.section");
    assert((await groups.count()) === 10, `groups: ${await groups.count()}`);
    const slider = page.locator('homeslice-card-editor input[data-brightness="sun_brightness"]');
    assert(!(await slider.isVisible()), "a group is open at first");
    const open = await groups.evaluateAll((all) => all.filter((d) => d.open).map((d) => d.dataset.section));
    assert(open.join() === "view,cards", `open at first: ${open}`);
    await shot(page, "card-editor-groups");
    const closed = await groups.evaluateAll((all) => all.filter((d) => !d.open).map((d) => d.dataset.section));
    for (const id of closed) await page.locator(`homeslice-card-editor details[data-section="${id}"] > summary`).click();
    assert(await slider.isVisible(), "the group didn't open");
    // back up to the preview for the next tests
    await page.evaluate(() => scrollTo(0, 0));
  });

  test("card editor: turning the preview sets the angle; look options", async () => {
    const box = await page.locator("homeslice-card-editor canvas").boundingBox();
    await page.waitForFunction(() => window.cardEditor.renderer?.renderer.info.render.triangles > 100, null, { timeout: 30000 });
    await page.mouse.move(box.x + 200, box.y + 130);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 170, { steps: 5 });
    await page.mouse.up();
    const c = await last();
    assert(c?.view?.azimuth === 215 && c.view.elevation === 48, `angle: ${JSON.stringify(c)}`);
    await page.locator("homeslice-card-editor label.check", { hasText: "roof" }).locator("input").check();
    assert((await last()).view.roof === true, "roof not set");
    await page.locator("homeslice-card-editor label.check", { hasText: "turning and zooming" }).locator("input").check();
    assert((await last()).interactive === true, "interactive not set");
    await page.locator("homeslice-card-editor label", { hasText: "Projection" }).locator("select").selectOption("perspective");
    assert((await last()).view.projection === "perspective", "projection not set");
    await shot(page, "card-editor");
    // a floor plan has no camera angle or roof to set
    await page.locator("homeslice-card-editor label", { hasText: "Look" }).locator("select").selectOption("plan");
    assert((await last()).mode === "plan", "plan mode not set");
    assert(!(await page.locator("homeslice-card-editor .three-d").isVisible()), "3D settings still shown for a plan");
    await page.locator("homeslice-card-editor label", { hasText: "Look" }).locator("select").selectOption("3d");
    assert((await last()).mode === undefined, "3D is the default and not written");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("card editor: snow on the house, and where to get a snow depth without a sensor", async () => {
    const hint = page.locator("homeslice-card-editor [data-snow-hint]");
    assert((await hint.textContent()).includes("Open-Meteo"), "no hint at Open-Meteo");
    assert((await hint.locator("a").getAttribute("href")).endsWith("docs/card.md#snow"), "the hint doesn't link to the guide");
    assert(await page.locator("homeslice-card-editor select[data-snow-depth]").count(), "no snow depth choice");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("card editor: hiding the icons of a type, and showing them again", async () => {
    const chip = (domain) => page.locator(`homeslice-card-editor .pick [data-chip="${domain}"]`);
    const shown = (domain) => chip(domain).getAttribute("aria-pressed");
    assert((await shown("light")) === "true", "lights aren't shown at first");
    await chip("light").click();
    await chip("vacuum").click();
    assert((await shown("light")) === "false" && (await shown("lock")) === "true", "the chips don't say what shows");
    assert(JSON.stringify((await last()).hide) === '["light","vacuum"]', `hide: ${JSON.stringify((await last()).hide)}`);
    await chip("light").click();
    await chip("vacuum").click();
    assert((await last()).hide === undefined, "nothing hidden is not written");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("card editor: Home Assistant's to-do lists and calendars to show on the plan", async () => {
    await page.locator('homeslice-card-editor [data-chip="todo.chores"]').click();
    await page.locator('homeslice-card-editor [data-chip="calendar.house"]').click();
    let c = await last();
    assert(JSON.stringify(c.todo) === '["todo.chores"]' && JSON.stringify(c.calendar) === '["calendar.house"]', `lists: ${JSON.stringify([c.todo, c.calendar])}`);
    await page.locator('homeslice-card-editor [data-chip="todo.chores"]').click();
    await page.locator('homeslice-card-editor [data-chip="calendar.house"]').click();
    c = await last();
    assert(c.todo === undefined && c.calendar === undefined, "unticked lists are written");
  });

  test("card editor: how strong lamps and daylight are", async () => {
    const slider = (key) => page.locator(`homeslice-card-editor input[data-brightness="${key}"]`);
    await slider("sun_brightness").fill("0.7");
    await slider("lamp_brightness").fill("1.5");
    const beside = await page.locator("homeslice-card-editor .slide output").evaluateAll((all) => all.map((o) => o.value));
    assert(beside.join() === "150 %,70 %", `beside the sliders: ${beside}`);
    let c = await last();
    assert(c.sun_brightness === 0.7 && c.lamp_brightness === 1.5, `strengths: ${JSON.stringify(c)}`);
    await slider("sun_brightness").fill("1");
    await slider("lamp_brightness").fill("1");
    c = await last();
    assert(!("sun_brightness" in c) && !("lamp_brightness" in c), "the defaults are written");
  });

  test("card editor: the search button can be turned off", async () => {
    const box = page.locator("homeslice-card-editor input[data-search]");
    assert(await box.isChecked(), "the search button isn't on by default");
    await box.uncheck();
    assert((await last()).search === false, "search: false not written");
    await box.check();
    assert((await last()).search === undefined, "the default is written");
  });

  test("card editor: summaries and cards, placed by dragging them over the preview or below it", async () => {
    const editor = page.locator("homeslice-card-editor");
    // the preview and the box below it both on screen, then measured
    const box = async (selector) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      return editor.locator(selector).boundingBox();
    };
    const drag = async (from, to) => {
      await page.evaluate(() => window.scrollTo(0, 0));
      const a = await from.boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
    };
    await editor.locator("button.add-summary").click();
    assert(JSON.stringify((await last()).summaries) === '[{"type":"light"}]', `summaries: ${JSON.stringify((await last()).summaries)}`);
    const placeholder = editor.locator('.place[data-place="summaries:0"]');
    assert((await placeholder.textContent()).includes("Lights · per room"), `placeholder says ${await placeholder.textContent()}`);
    assert((await editor.locator('.tray .place[data-place="summaries:0"]').count()) === 1, "a new summary isn't below the house");
    // onto the preview, near its top right corner: placed from those edges, in percent
    const preview = await box(".preview");
    await drag(placeholder, { x: preview.x + preview.width - 70, y: preview.y + 30 });
    let s = (await last()).summaries[0];
    assert(s.type === "light" && /^\d+%$/.test(s.right) && /^\d+%$/.test(s.top) && s.left === undefined && s.bottom === undefined, `placed: ${JSON.stringify(s)}`);
    assert((await editor.locator('.preview .place[data-place="summaries:0"]').count()) === 1, "the placeholder isn't on the preview");
    await shot(page, "card-editor-placing");
    // back into the box: below the house again
    await drag(editor.locator('.preview .place[data-place="summaries:0"]'), await box(".tray").then((t) => ({ x: t.x + t.width - 20, y: t.y + t.height / 2 })));
    s = (await last()).summaries[0];
    assert(JSON.stringify(s) === '{"type":"light"}', `below: ${JSON.stringify(s)}`);
    // what and how it shows
    await editor.locator('[data-summary-row="0"] select').nth(0).selectOption("cover");
    await editor.locator('[data-summary-row="0"] select').nth(1).selectOption("count");
    assert(JSON.stringify((await last()).summaries) === '[{"type":"cover","show":"count"}]', `summaries: ${JSON.stringify((await last()).summaries)}`);
    // a tile card for an entity, dragged to the bottom left
    await editor.locator(".add-card input").fill("light.kitchen");
    await editor.locator(".add-card button").click();
    assert(JSON.stringify((await last()).overlays) === '[{"card":{"type":"tile","entity":"light.kitchen"}}]', `overlays: ${JSON.stringify((await last()).overlays)}`);
    await drag(editor.locator('.place[data-place="overlays:0"]'), { x: preview.x + 80, y: preview.y + preview.height - 30 });
    const o = (await last()).overlays[0];
    assert(/^\d+%$/.test(o.left) && /^\d+%$/.test(o.bottom) && o.card.entity === "light.kitchen", `card placed: ${JSON.stringify(o)}`);
    // removing both leaves nothing behind
    await editor.locator('[data-card-row="0"] button.remove').click();
    await editor.locator('[data-summary-row="0"] button.remove').click();
    const c = await last();
    assert(c.summaries === undefined && c.overlays === undefined, `left: ${JSON.stringify([c.summaries, c.overlays])}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a setting's title is beside its field, on a phone above it", async () => {
    const where = () =>
      page.evaluate(() => {
        const labels = [...window.cardEditor.shadowRoot.querySelectorAll("label")].filter((l) => l.checkVisibility() && l.querySelector(":scope > select"));
        return labels.map((l) => ({ left: l.querySelector("select").getBoundingClientRect().left - l.getBoundingClientRect().left, wide: l.querySelector("select").offsetWidth / l.offsetWidth }));
      });
    await page.setViewportSize({ width: 1000, height: 900 });
    const beside = await where();
    assert(beside.length > 5 && beside.every((x) => x.left > 100 && x.wide < 0.65), JSON.stringify(beside));
    await page.setViewportSize({ width: 400, height: 900 });
    const above = await where();
    assert(above.every((x) => x.left < 2 && x.wide > 0.98), JSON.stringify(above));
  });
});
