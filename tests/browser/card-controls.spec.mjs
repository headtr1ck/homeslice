// the card's `controls:`: its buttons in groups, each in a corner, as a row, a column or a dropdown
import { test } from "@playwright/test";
import { assert, base, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const named = (f) => {
  f.model.display_name = "All";
  for (const l of f.model.levels) l.display_name = { ground: "mdi:home-floor-g", first: "1" }[l.id];
  return f;
};
const setup = async (page, config) => {
  await page.evaluate((c) => {
    window.card.setConfig({ type: "custom:homeslice-card", house: "demo", ...c });
    window.card.hass = window.card.hass;
  }, config);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.card.updateComplete);
};
const rects = (page, sel) => page.evaluate((sel) => [...window.card.shadowRoot.querySelectorAll(sel)].map((x) => ({ ...x.getBoundingClientRect().toJSON(), what: x.className })), sel);
const apart = (a, b) => !b.width || !a.width || a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
const said = (page, sel) => page.locator(`homeslice-card ${sel} button`).evaluateAll((l) => l.map((b) => b.dataset.control).join());
const others = ".weather, .clock, .search-open, .wrap > .summary, .summaries-below";
/** What else the corners can hold. */
const full = { interactive: true, clock: true, weather: "weather.home", hide: ["light"], summaries: [{ type: "light" }, { type: "cover", show: "count", left: "12px", top: "12px" }] };

test.describe.serial("the card's controls", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  for (const [device, size] of [["tablet", { width: 900, height: 700 }], ["phone", { width: 390, height: 760 }]])
    test(`groups in every corner and layout on a ${device}: in the card, clear of each other and what else is there`, async () => {
      const { page, errors } = await open(fixture, full, size, named);
      for (const corner of ["top_left", "top_right", "bottom_left", "bottom_right"])
        for (const layout of ["column", "row", "dropdown"]) {
          await setup(page, { ...full, controls: [{ position: corner, layout, items: ["floors"] }, { position: corner, items: ["all_off", "menu", "layers"] }, { position: corner.replace(/left|right/, (x) => (x === "left" ? "right" : "left")), items: [{ entity: "light.hall" }] }] });
          const [wrap] = await rects(page, ".wrap");
          const groups = await rects(page, ".group");
          const what = `${corner} ${layout}: ${JSON.stringify(groups)}`;
          assert(groups.length === 3, `groups, ${what}`);
          for (const [i, g] of groups.entries()) {
            assert(g.left >= wrap.left && g.right <= wrap.right && g.top >= wrap.top && g.bottom <= wrap.bottom, `outside ${JSON.stringify(wrap)}, ${what}`);
            for (const o of [...groups.slice(i + 1), ...(await rects(page, others))]) assert(apart(g, o), `${g.what} over ${o.what} ${JSON.stringify(o)}, ${what}`);
          }
          const floors = (await rects(page, '.group:has([data-control="ground"]), .group.dropdown'))[0];
          assert(corner.endsWith("left") ? floors.left - wrap.left < 20 : wrap.right - floors.right < 20, `not at the side, ${what}`);
          assert(corner.startsWith("top") ? floors.top - wrap.top < wrap.height / 2 : wrap.bottom - floors.bottom < wrap.height / 2, `not at the edge, ${what}`);
          if (layout !== "dropdown") {
            assert(layout === "row" ? floors.width > floors.height : floors.height > floors.width, `direction, ${what}`);
            continue;
          }
          await page.locator("homeslice-card .group-open").click();
          const [list] = await rects(page, ".list");
          assert(list.left >= wrap.left && list.right <= wrap.right && list.top >= wrap.top - 1 && list.bottom <= wrap.bottom + 1, `the list outside ${JSON.stringify([wrap, list])}, ${what}`);
          assert(corner.startsWith("top") ? list.top >= floors.bottom : list.bottom <= floors.top, `the list over its button: ${JSON.stringify(list)}, ${what}`);
          await page.keyboard.press("Escape");
          await page.locator("homeslice-card .list").waitFor({ state: "detached" });
        }
      assert(!errors.length, errors.join("\n"));
      await page.close();
    });

  test("a dropdown of floors: the one shown on its button, full names in the list, closed by a choice or a touch beside it", async () => {
    const { page, errors } = await open(fixture, { controls: [{ layout: "dropdown", items: ["floors"] }] }, { width: 900, height: 700 }, named);
    const button = page.locator("homeslice-card .group-open");
    const list = page.locator("homeslice-card .list");
    assert((await button.textContent()).trim() === "All" && (await button.getAttribute("aria-label")) === "All floors" && (await button.getAttribute("aria-expanded")) === "false" && !(await list.count()), "closed at first");
    await button.click();
    assert((await list.locator("button").evaluateAll((l) => l.map((b) => `${b.querySelector("ha-icon")?.getAttribute("icon") ?? ""}|${b.textContent.trim()}`))).join() === "|First Floor,mdi:home-floor-g|Ground Floor,|All floors", `the list: ${await list.innerText()}`);
    await shot(page, "card-controls-dropdown");
    await list.locator("button", { hasText: "Ground Floor" }).click();
    await page.waitForFunction(() => window.card._level === "ground" && !window.card.transitioning);
    assert(!(await list.count()) && (await button.locator('ha-icon[icon="mdi:home-floor-g"]').count()) === 1 && (await button.getAttribute("aria-label")) === "Ground Floor", "the button doesn't follow");
    assert(await page.evaluate(() => window.card.shadowRoot.activeElement?.classList.contains("group-open")), "the keyboard lost its place");
    // the floor shown picked again: it stays
    await button.click();
    await list.locator("button", { hasText: "Ground Floor" }).click();
    await page.waitForTimeout(300);
    assert((await page.evaluate(() => window.card._level)) === "ground" && !(await list.count()), "picked again");
    // a touch on the house
    await button.click();
    await list.waitFor();
    await page.mouse.move(870, 400);
    await page.mouse.down();
    await list.waitFor({ state: "detached" });
    await page.mouse.up();
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("only what is listed, mixed as listed; tools and entities do what their buttons do", async () => {
    // (walk: true and buttons: of before have no say any more)
    const { page, errors } = await open(fixture, { interactive: true, walk: true, buttons: [{ entity: "light.kitchen" }], controls: [{ position: "top_right", layout: "column", items: [{ floors: ["ground", "overview"] }, "roof", "labels", { entity: "light.hall", name: "Hall" }] }, { position: "bottom_left", items: ["turn"] }, { position: "bottom_right", layout: "dropdown", name: "More", items: ["menu", "layers"] }] }, { width: 900, height: 700 });
    assert((await said(page, ".groups.top-right")) === "ground,overview,roof,labels,light.hall", await said(page, ".groups.top-right"));
    assert((await said(page, ".groups.bottom-left")) === "turn:left,turn:top,turn:tilt,turn:right,turn:save", await said(page, ".groups.bottom-left"));
    assert(!(await page.locator("homeslice-card :is(nav.levels, .shortcuts, .walk-open)").count()), "the usual ones are there too");
    const control = (id) => page.locator(`homeslice-card [data-control="${id}"]`);
    assert((await control("roof").getAttribute("aria-pressed")) === "false", "a roof at first");
    await control("roof").click();
    await page.waitForFunction(() => window.card.view.roof === true && window.card.shadowRoot.querySelector('[data-control="roof"]').getAttribute("aria-pressed") === "true");
    await control("labels").click();
    await page.waitForFunction(() => window.card.labelsHidden);
    await control("light.hall").click();
    const last = (await calls(page)).at(-1);
    assert(last.service === "toggle" && last.target.entity_id === "light.hall", JSON.stringify(last));
    // a dropdown of tools has the card's name for it, and opens them
    const more = page.locator("homeslice-card .group-open");
    assert((await more.textContent()).trim() === "More", await more.textContent());
    await more.click();
    await control("layers").click();
    await page.locator("homeslice-card .group .layers").waitFor();
    await more.click();
    await control("menu").click();
    await page.locator("homeslice-card .popup").waitFor();
    assert(!errors.length, errors.join("\n"));
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test("an entity held: its details, not a tap", async () => {
    const { page } = await open(fixture, { controls: [{ position: "bottom_right", items: [{ entity: "light.hall" }] }] }, { width: 900, height: 700 });
    await page.evaluate(() => window.addEventListener("hass-more-info", (e) => (window.__info = e.detail.entityId)));
    const before = (await calls(page)).length;
    const b = await page.locator('homeslice-card [data-control="light.hall"]').boundingBox();
    await page.mouse.move(b.x + 10, b.y + 10);
    await page.mouse.down();
    await page.waitForFunction(() => window.__info === "light.hall");
    await page.mouse.up();
    assert((await calls(page)).length === before, "the light was switched as well");
    await page.close();
  });

  test("floors alone in the top left stay where they are without controls; an empty list has no buttons; a wrong name is told", async () => {
    const { page } = await open(fixture, {}, { width: 390, height: 760 });
    const usual = JSON.stringify(await rects(page, "nav.levels, nav.levels button"));
    await setup(page, { controls: [{ items: ["floors"] }, { position: "bottom_left", items: ["menu"] }] });
    assert(JSON.stringify(await rects(page, "nav.levels, nav.levels button")) === usual, "the floors moved");
    await setup(page, { controls: [] });
    assert(!(await page.locator("homeslice-card :is(nav.levels, .controls)").count()), "buttons without controls");
    await setup(page, { controls: [{ items: ["floors", "wlak"] }] });
    await page.locator("homeslice-card .issues", { hasText: 'no control "wlak"' }).waitFor({ timeout: 5000 });
    await page.close();
  });

  test("the card's editor: from the usual controls to groups and back", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1400 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", interactive: true, menu: true, buttons: [{ entity: "light.hall" }] }), loadFixture(fixture));
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    await section.locator("[data-arrange]").click();
    assert((await last()) === '[{"items":["floors"]},{"position":"bottom_left","layout":"row","items":["turn"]},{"position":"bottom_left","layout":"row","items":["menu"]},{"position":"bottom_right","items":[{"entity":"light.hall"}]}]', await last());
    assert(await page.evaluate(() => { const c = window.editorConfigs.at(-1); return !("menu" in c) && !("buttons" in c); }), "the old options stayed");
    const group = (i) => section.locator(`[data-control-group="${i}"]`);
    await group(0).locator("summary").click();
    await group(0).locator('[data-group-field="layout"]').selectOption("dropdown");
    await group(0).locator('[data-group-field="position"]').selectOption("top_right");
    await group(0).locator('[data-chip="roof"]').click();
    assert((await last()).startsWith('[{"items":["floors","roof"],"layout":"dropdown","position":"top_right"}'), await last());
    await group(0).locator('[data-chip="floors"]').click();
    await group(0).locator("[data-group-entity]").fill("light.kitchen");
    await group(0).locator("[data-group-entity]").press("Tab");
    assert((await last()).startsWith('[{"items":["roof",{"entity":"light.kitchen"}]'), await last());
    await group(0).locator("[data-remove-group]").click();
    await section.locator("[data-add-group]").click();
    assert((await last()).endsWith('{"position":"top_right","items":[]}]') && JSON.parse(await last()).length === 4, await last());
    await section.locator("[data-usual]").click();
    assert(await page.evaluate(() => !("controls" in window.editorConfigs.at(-1))), "controls stayed");
    await page.close();
  });
});
