// card: windows tilted or open (a tilt sensor, a motorised window), outside venetian blinds
// whose slats turn, and the window's controls for tilting
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("card, tilt", () => {
  let page, errors;
  const set = (id, state, attributes = {}) => act(page, () => page.evaluate(([id, state, attributes]) => window.card.hass.setState(id, state, attributes), [id, state, attributes]));
  // (a change that draws nothing new: no redraw to wait for)
  const quietly = (id, state) => page.evaluate(([id, state]) => window.card.hass.setState(id, state), [id, state]);
  const leaf = (id) => page.evaluate((id) => window.card.renderer.leafState(id)?.[0], id);
  const settled = (id, open, swung) =>
    page.waitForFunction(([id, open, swung]) => {
      const l = window.card.renderer.leafState(id)?.[0];
      return l && Math.abs(l.open - open) < 1e-6 && l.swung === swung;
    }, [id, open, swung], { timeout: 10000 });

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { feedback: false, rain: "binary_sensor.rain", view: { azimuth: 250, elevation: 30, cut_below: 10 } }, undefined, (f) => {
      const ground = f.model.levels[0].openings;
      // the living room's west window: a contact and a tilt sensor
      Object.assign(ground[4], { contact: "binary_sensor.living_window", tilt: "binary_sensor.living_window_tilt" });
      // the kids' room's south windows: outside venetian blinds
      for (const o of f.model.levels[1].openings.slice(1)) Object.assign(o, { cover_style: "venetian" });
      // the kitchen window: motorised (opens and tilts), its shutter as before
      Object.assign(ground[1], { contact: "cover.kitchen_window" });
      const s = (id, state, attributes) => ({ entity_id: id, state, attributes: { friendly_name: id, ...attributes } });
      return {
        ...f,
        states: {
          ...f.states,
          "binary_sensor.living_window": s("binary_sensor.living_window", "off", { device_class: "window" }),
          "binary_sensor.living_window_tilt": s("binary_sensor.living_window_tilt", "off", { device_class: "window" }),
          "binary_sensor.rain": s("binary_sensor.rain", "off", { device_class: "moisture" }),
          "cover.kids": { ...f.states["cover.kids"], state: "closed", attributes: { ...f.states["cover.kids"].attributes, current_position: 0, current_tilt_position: 30, supported_features: 255 } },
          "cover.kitchen_window": s("cover.kitchen_window", "closed", { device_class: "window", current_position: 0, current_tilt_position: 0, supported_features: 3 | 4 | 16 | 32 | 128 }),
        },
      };
    }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a window tilted in at the top while tilted, swung open while open", async () => {
    let l = await leaf("living_west_4");
    assert(l?.how === "tilt" && l.open === 0, `closed: ${JSON.stringify(l)}`);
    // tilted: many windows report their contact open too
    await set("binary_sensor.living_window", "on");
    await set("binary_sensor.living_window_tilt", "on");
    await settled("living_west_4", 1, false);
    assert((await page.evaluate(() => window.card.renderer.openingLook("living_west_4").glass)) === "#ffd98a", "tilted: the paler mark");
    await shot(page, "card-tilt-tilted");
    // fully open: swung like a door, through closed
    await set("binary_sensor.living_window_tilt", "off");
    await settled("living_west_4", 1, true);
    assert((await page.evaluate(() => window.card.renderer.openingLook("living_west_4").glass)) === "#ffb05c", "open: orange");
    await shot(page, "card-tilt-open");
    await set("binary_sensor.living_window", "off");
    await settled("living_west_4", 0, false);
    l = await leaf("living_west_4");
    assert(l.open === 0, `closed again: ${JSON.stringify(l)}`);
  });

  test("tilted, not open, in the rain", async () => {
    const alerts = () => page.evaluate(() => window.card.roomSensors(window.card.house.levels[0].rooms.find((r) => r.id === "living"), "ground").alerts);
    await quietly("binary_sensor.rain", "on");
    await set("binary_sensor.living_window", "on");
    await set("binary_sensor.living_window_tilt", "on");
    let a = await alerts();
    assert(a.includes("rain_tilted") && !a.includes("rain"), `tilted in the rain: ${a}`);
    await set("binary_sensor.living_window_tilt", "off");
    a = await alerts();
    assert(a.includes("rain") && !a.includes("rain_tilted"), `open in the rain: ${a}`);
    await set("binary_sensor.living_window", "off");
    await quietly("binary_sensor.rain", "off");
  });

  test("an outside venetian blind: slats let down as far as it is closed, turned by its tilt", async () => {
    const cover = () => page.evaluate(() => window.card.renderer.coverState("kids_south_1"));
    let c = await cover();
    assert(c.slats > 10 && Math.abs(c.tilt - 0.3) < 1e-6, `closed, slats at 30 %: ${JSON.stringify(c)}`);
    const all = c.slats;
    await set("cover.kids", "open", { current_position: 50, current_tilt_position: 100 });
    c = await cover();
    assert(c.slats > 0 && c.slats < all && c.tilt === 1, `half down, level: ${JSON.stringify(c)}`);
    // seen from the south, where it is
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, view: { ...window.card.config.view, azimuth: 160, elevation: 25 } })).then(() => page.evaluate(() => (window.card.hass = window.card.hass))));
    await shot(page, "card-tilt-venetian");
    await set("cover.kids", "open", { current_position: 100 });
    assert((await cover()).slats === 0, "drawn up into its box");
  });

  test("a motorised window opens as far as it is open, tilts when tilted", async () => {
    await set("cover.kitchen_window", "open", { current_position: 40, current_tilt_position: 0 });
    await settled("kitchen_north_1", 0.4, true);
    await set("cover.kitchen_window", "closed", { current_position: 0, current_tilt_position: 100 });
    await settled("kitchen_north_1", 1, false);
    await set("cover.kitchen_window", "closed", { current_position: 0, current_tilt_position: 0 });
    await settled("kitchen_north_1", 0, false);
  });

  test("a long press on a window to control: its shutter and its motor, with their tilt", async () => {
    await page.evaluate(() => window.card.hold("cover.kitchen_window"));
    await page.waitForFunction(() => window.card.shadowRoot.querySelector(".popup, [role=dialog]"), null, { timeout: 5000 }).catch(() => {});
    await shot(page, "card-tilt-popup");
    const cards = await page.evaluate(() => window.card._popup?.sections[0].cards);
    const motor = cards?.find((c) => c.entity === "cover.kitchen_window");
    assert(motor && JSON.stringify(motor.features) === JSON.stringify([{ type: "cover-open-close" }, { type: "cover-position" }, { type: "cover-tilt-position" }]), `motor: ${JSON.stringify(cards)}`);
    assert(cards.some((c) => c.entity === "cover.kitchen"), `its shutter too: ${JSON.stringify(cards)}`);
    await page.evaluate(() => (window.card._popup = null));
    // a window with only a plain shutter keeps HA's own details
    const plain = await page.evaluate(() => window.card.openingPopup("cover.bedroom"));
    assert(plain === false, "a plain shutter: no popup of its own");
    assert(errors.length === 0, errors.join(" | "));
  });
});
