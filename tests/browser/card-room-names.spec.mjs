// a room's display_name, and readings set to none, on the card and in the editor
import { test } from "@playwright/test";
import { assert, base, labelNames, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const card = "homeslice-card";
/** The demo house with these settings on its rooms. */
const withRooms = (rooms) => (f) => {
  for (const l of f.model.levels) for (const r of l.rooms) Object.assign(r, rooms[r.id]);
  return f;
};

test.describe.serial("a room's name and temperature", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("another name on the label, or none: readings and the lights button stay, the panel keeps the full name", async () => {
    const rooms = { kitchen: { display_name: "Cooking" }, living: { display_name: "none" }, garden: { display_name: "none" } };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", {}, undefined, withRooms(rooms));
    const shown = await labelNames(page);
    assert(shown.includes("Cooking") && shown.includes("Bedroom") && !shown.some((n) => ["Kitchen", "Living Room", "Garden", "none"].includes(n)), `labels: ${shown}`);
    const living = page.locator(`${card} .label button.name[aria-label="Living Room"]`);
    assert(/21[.,]4/.test(await living.textContent()), `the reading is gone: ${await living.textContent()}`);
    assert((await page.locator(`${card} .label button.lamp[aria-label$="Living Room"]`).count()) === 1, "no lights button");
    // nothing to say about the garden: no empty label left
    assert(!(await page.evaluate(() => [...window.card.shadowRoot.querySelectorAll(".label")].some((l) => !l.children.length || [...l.querySelectorAll("button.name")].some((b) => !b.textContent.trim())))), "an empty label");
    await shot(page, "card-room-names");
    await living.click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Living Room", "the panel's name");
    await page.locator(`${card} .popup button.close`).click();
    await page.locator(`${card} .label button.name`, { hasText: "Cooking" }).click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Kitchen", "the renamed room's panel");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("temperature: none: not on the label, in the panel's title or in either heatmap; other rooms keep theirs", async () => {
    const look = async (rooms) => {
      const { page, errors } = await open("dev/fixtures/demo-hass.json", { heatmap: "temperature" }, undefined, withRooms(rooms));
      const label = (name) => page.locator(`${card} .label button.name`, { hasText: name });
      const seen = {
        bedroom: /19[.,]2/.test(await label("Bedroom").textContent()),
        living: /21[.,]4/.test(await label("Living Room").textContent()),
        tint: await page.evaluate(() => window.card.renderer.floors.get("first/bedroom")?.material.userData.tint ?? null),
      };
      await label("Bedroom").click();
      await page.locator(`${card} .popup h2`, { hasText: "Bedroom" }).waitFor();
      seen.title = (await page.locator(`${card} .popup header .temp`).count()) > 0;
      assert(!errors.length, errors.join("\n"));
      await page.close();
      const smooth = await open("dev/fixtures/demo-hass.json", { heatmap: "temperature", heatmap_style: "smooth" }, undefined, withRooms(rooms));
      seen.smooth = await smooth.page.evaluate(() => window.card.renderer.heatFieldLevels.includes("first"));
      await smooth.page.close();
      return seen;
    };
    const before = await look({});
    assert(before.bedroom && before.living && before.tint && before.title && before.smooth, `at first: ${JSON.stringify(before)}`);
    const after = await look({ bedroom: { temperature: "none" } });
    assert(!after.bedroom && after.living && after.tint === null && !after.title && !after.smooth, `without: ${JSON.stringify(after)}`);
  });

  test("any other reading can be none too: label, heatmap, brightness and the hint to air the room", async () => {
    const values = { humidity: ["64", "%"], carbon_dioxide: ["1400", "ppm"], pm25: ["80", "µg/m³"], volatile_organic_compounds: ["900", "µg/m³"], illuminance: ["12", "lx"] };
    const measured = (rooms) => (f) => {
      for (const [kind, [state, unit]] of Object.entries(values)) {
        const id = `sensor.appliance_${kind}`;
        f.entities[id] = { entity_id: id, area_id: "bedroom" };
        f.states[id] = { entity_id: id, state, attributes: { device_class: kind, unit_of_measurement: unit } };
      }
      return withRooms(rooms)(f);
    };
    const config = { values: Object.keys(values).slice(0, 4), lux: true, climate_hints: true, heatmap: "carbon_dioxide", rain: "none" };
    const look = async (rooms) => {
      const { page, errors } = await open("dev/fixtures/demo-hass.json", config, undefined, measured(rooms));
      const label = page.locator(`${card} .label button.name`, { hasText: "Bedroom" });
      const seen = { text: (await label.textContent()).replace(/\s+/g, " "), hint: await label.locator(".alert-icon").count(), tint: await page.evaluate(() => window.card.renderer.floors.get("first/bedroom")?.material.userData.tint ?? null) };
      assert(!errors.length, errors.join("\n"));
      await page.close();
      return seen;
    };
    const before = await look({});
    assert([/64\s?%/, /ppm/, /80 µg/, /900 µg/, /12 lx/].every((x) => x.test(before.text)), `at first: ${before.text}`);
    assert(before.hint === 1 && before.tint, `at first: ${JSON.stringify(before)}`);
    const after = await look({ bedroom: Object.fromEntries(Object.keys(values).map((k) => [k, "none"])) });
    assert(!/\d/.test(after.text) && after.hint === 0 && after.tint === null, `without: ${JSON.stringify(after)}`);
    // one of them: the others stay
    const one = await look({ bedroom: { humidity: "none" } });
    assert(!one.text.includes("64") && /ppm/.test(one.text) && /12 lx/.test(one.text) && one.hint === 0 && one.tint, `without humidity: ${JSON.stringify(one)}`);
  });

  test("the editor sets them on the room, for what its area measures", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
    await page.evaluate(() => (window.panel._room = "living"));
    const living = () => page.evaluate(() => { const r = window.panel._model.levels[0].rooms.find((x) => x.id === "living"); return `${r.display_name} ${r.temperature}`; });
    const name = page.locator("homeslice-panel input[data-display-name]");
    await name.fill("Lounge");
    await name.press("Tab");
    assert((await living()) === "Lounge undefined", await living());
    const listed = await page.locator("homeslice-panel input[data-without]").evaluateAll((l) => l.map((x) => x.dataset.without).join());
    assert(listed === "temperature,humidity,carbon_dioxide", `listed: ${listed}`);
    const without = page.locator('homeslice-panel input[data-without="temperature"]');
    await without.check();
    await shot(page, "editor-room-name");
    await page.locator("homeslice-panel input[data-no-name]").check();
    assert((await living()) === "none none", await living());
    assert(!(await name.count()), "a name to give though it shows none");
    await page.locator("homeslice-panel input[data-no-name]").uncheck();
    await without.uncheck();
    assert((await living()) === "undefined undefined", await living());
    await page.close();
  });
});
