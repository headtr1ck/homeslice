// a room's name on cards and the sensors that measure it (the house), and what its label shows of them (the card)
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

  test("the house's name for a room on the label; the card leaves the name or readings out, the rest stays", async () => {
    const config = { rooms: { living: { name: false }, "ground/garden": { name: false }, bedroom: { values: [] }, sauna: { name: false } } };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", config, undefined, withRooms({ kitchen: { display_name: "Cooking" } }));
    const shown = await labelNames(page);
    // (a map: every room is on the card)
    assert(["Cooking", "Bedroom", "Hall"].every((n) => shown.includes(n)) && !shown.some((n) => ["Kitchen", "Living Room", "Garden"].includes(n)), `labels: ${shown}`);
    const living = page.locator(`${card} .label button.name[aria-label="Living Room"]`);
    assert(/21[.,]4/.test(await living.textContent()), `the reading is gone: ${await living.textContent()}`);
    assert((await page.locator(`${card} .label button.lamp[aria-label$="Living Room"]`).count()) === 1, "no lights button");
    assert(!/\d/.test(await page.locator(`${card} .label button.name`, { hasText: "Bedroom" }).textContent()), "the bedroom's reading shows");
    // nothing to say about the garden: no empty label left
    assert(!(await page.evaluate(() => [...window.card.shadowRoot.querySelectorAll(".label")].some((l) => !l.children.length || [...l.querySelectorAll("button.name")].some((b) => !b.textContent.trim())))), "an empty label");
    await page.locator(`${card} .issues`, { hasText: 'no room "sauna"' }).waitFor();
    await shot(page, "card-room-names");
    await living.click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Living Room", "the panel's name");
    await page.locator(`${card} .popup button.close`).click();
    await page.locator(`${card} .label button.name`, { hasText: "Cooking" }).click();
    assert((await page.locator(`${card} .popup h2`).textContent()) === "Kitchen", "the renamed room's panel");
    // changed on the card: at once
    await page.locator(`${card} .popup button.close`).click();
    await page.evaluate(() => window.card.setConfig({ type: "custom:homeslice-card", rooms: { living: { values: ["humidity"] } } }));
    await page.evaluate(() => (window.card.hass = window.card.hass));
    await page.waitForFunction(() => [...window.card.shadowRoot.querySelectorAll(".label button.name")].some((b) => /Living Room[^]*\d+\s?%/.test(b.textContent) && !/°/.test(b.textContent)));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a sensor of the room's own instead of its area's, also without an area", async () => {
    const rooms = { bedroom: { temperature: "sensor.living_room_temperature" }, hall: { area_id: undefined, humidity: "sensor.living_room_humidity" } };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { values: ["temperature", "humidity"] }, undefined, withRooms(rooms));
    const text = (name) => page.locator(`${card} .label button.name`, { hasText: name }).textContent();
    assert(/21[.,]4/.test(await text("Bedroom")), `bedroom: ${await text("Bedroom")}`);
    assert(/\d+\s?%/.test(await text("hall")), `hall: ${await text("hall")}`);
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

  test("the house editor: the room's name on cards, and a sensor per reading", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
    await page.evaluate(() => (window.panel._room = "living"));
    const room = (id) => page.evaluate((id) => { const { display_name, temperature, humidity } = window.panel._model.levels[0].rooms.find((x) => x.id === id); return JSON.stringify({ display_name, temperature, humidity }); }, id);
    const is = async (id, expected) => assert((await room(id)) === JSON.stringify(expected), `${id}: ${await room(id)}`);
    const name = page.locator("homeslice-panel input[data-name-field='room']");
    await name.fill("Lounge");
    await name.press("Tab");
    await is("living", { display_name: "Lounge" });
    const sensor = (k) => page.locator(`homeslice-panel select[data-sensor="${k}"]`);
    assert((await page.locator("homeslice-panel select[data-sensor]").evaluateAll((l) => l.map((x) => x.dataset.sensor).join())) === "temperature,humidity,carbon_dioxide", "the readings listed");
    assert(/Automatic: Living room temperature/.test(await sensor("temperature").locator("option:checked").textContent()), "automatic doesn't name its sensor");
    await sensor("temperature").selectOption("sensor.bedroom_temperature");
    await sensor("humidity").selectOption("none");
    await is("living", { display_name: "Lounge", temperature: "sensor.bedroom_temperature", humidity: "none" });
    await page.locator("homeslice-panel label.set-row", { hasText: /19[.,]2/ }).waitFor();
    await shot(page, "editor-room-sensors");
    await sensor("temperature").selectOption("");
    await sensor("humidity").selectOption("");
    await is("living", { display_name: "Lounge" });
    // nothing measures the kitchen: a reading can be added, of the kinds Home Assistant has a sensor for
    await page.evaluate(() => (window.panel._room = "kitchen"));
    const add = page.locator("homeslice-panel [data-add]");
    await page.waitForFunction(() => window.panel.shadowRoot.querySelectorAll("[data-add]").length === 3);
    assert((await add.evaluateAll((l) => l.map((x) => x.dataset.add).join())) === "temperature,humidity,carbon_dioxide", "kinds to add");
    await add.first().click();
    await sensor("temperature").selectOption("sensor.living_room_temperature");
    await is("kitchen", { temperature: "sensor.living_room_temperature" });
    await page.close();
  });

  test("the card's editor: a room's label, with only the readings its sensors give", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const fixture = withRooms({ living: { display_name: "Lounge", humidity: "none" } })(loadFixture("dev/fixtures/demo-hass.json"));
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo" }), fixture);
    const rooms = page.locator('homeslice-card-editor details[data-section="rooms"]');
    await rooms.locator("summary").first().click();
    const row = (id) => rooms.locator(`[data-one-room="${id}"]`);
    const chips = (id) => row(id).locator("[data-chip]").evaluateAll((l) => l.map((x) => `${x.dataset.chip}${x.getAttribute("aria-pressed") === "true" ? "+" : "-"}`).join(" "));
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).rooms));
    await row("living").locator("summary").click();
    // (the house says nothing measures its humidity)
    assert((await chips("living")) === "name+ temperature+ carbon_dioxide-", await chips("living"));
    assert(/Lounge/.test(await row("living").locator('[data-chip="name"]').textContent()), "the name the label has");
    await row("living").locator('[data-chip="carbon_dioxide"]').click();
    await row("living").locator('[data-chip="name"]').click();
    assert((await last()) === '{"living":{"values":["temperature","carbon_dioxide"],"name":false}}', await last());
    await shot(page, "card-editor-room-label");
    await row("hall").locator("summary").click();
    assert((await chips("hall")) === "name+", `the hall has no sensor: ${await chips("hall")}`);
    await row("living").locator("[data-same]").click();
    assert((await last()) === undefined, `the usual written down: ${await last()}`);
    // every label at once: of what some room measures (nothing measures the humidity now); a room of its own way stays
    const every = rooms.locator(".options > .chips [data-chip]");
    assert((await every.evaluateAll((l) => l.map((x) => x.dataset.chip).join())) === "temperature,carbon_dioxide", "readings for every label");
    await row("living").locator('[data-chip="temperature"]').click();
    await every.last().click();
    assert((await page.evaluate(() => window.editorConfigs.at(-1).values.join())) === "temperature,carbon_dioxide", "every label's readings");
    assert((await last()) === '{"living":{"values":[]}}' && (await chips("living")) === "name+ temperature- carbon_dioxide-", `${await last()} ${await chips("living")}`);
    await every.last().click();
    assert((await page.evaluate(() => "values" in window.editorConfigs.at(-1))) === false, "the usual readings written down");
    await page.close();
  });
});
