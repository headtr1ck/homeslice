// card: the signal map (heatmap: signal), its marks and its list
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

/** The demo home with signal sensors: [device, area, entity it is placed by, sensor, state, unit, platform]. */
const withSignals = (f) => {
  const list = [
    ["Kitchen plug", "kitchen", "light.kitchen", "sensor.kitchen_plug_rssi", "-58", "dBm", "shelly"],
    ["Living room lamp", "living_room", "light.living_room", "sensor.living_lamp_linkquality", "180", "lqi", "mqtt"],
    ["Reading lamp", "living_room", "light.reading_lamp", "sensor.reading_lamp_linkquality", "42", "lqi", "mqtt"],
    ["Hall lamp", "hall", "light.hall", "sensor.hall_lamp_rssi", "-71", "dBm", "esphome"],
    ["Bedroom lamp", "bedroom", "light.bedroom", "sensor.bedroom_lamp_rssi", "-84", "dBm", "shelly"],
    ["Kids lamp", "kids_room", "light.kids", "sensor.kids_lamp_rssi", "unavailable", "dBm", "shelly"],
    ["Tablet", "kids_room", null, "sensor.tablet_rssi", "-79", "dBm", "esphome"],
    ["Bath scale", "bathroom", null, "sensor.bath_scale_rssi", "-90", "dBm", "esphome"],
  ];
  list.forEach(([name, area, by, sensor, state, unit, platform], i) => {
    const id = `dev_signal_${i}`;
    f.devices[id] = { id, name, area_id: area };
    if (by) f.entities[by] = { ...f.entities[by], device_id: id };
    f.entities[sensor] = { entity_id: sensor, device_id: id, platform, entity_category: "diagnostic" };
    f.states[sensor] = { entity_id: sensor, state, attributes: { unit_of_measurement: unit, ...(unit === "dBm" ? { device_class: "signal_strength" } : {}), friendly_name: `${name} signal` } };
  });
  // a UniFi access point in the hall, linked to its piece; some clients on it
  f.devices.ap = { id: "ap", name: "Hall AP", connections: [["mac", "aa:bb:cc:00:00:01"]] };
  f.entities["sensor.hall_ap_state"] = { entity_id: "sensor.hall_ap_state", device_id: "ap", platform: "unifi", entity_category: "diagnostic" };
  f.states["sensor.hall_ap_state"] = { entity_id: "sensor.hall_ap_state", state: "connected", attributes: { friendly_name: "Hall AP State" } };
  for (const [i, radio] of [[0, "ng"], [3, "na"], [4, "ng"], [6, "na"]]) {
    const id = `device_tracker.client_${i}`;
    f.entities[id] = { entity_id: id, device_id: `dev_signal_${i}`, platform: "unifi" };
    f.states[id] = { entity_id: id, state: "home", attributes: { ap_mac: "aa:bb:cc:00:00:01", radio } };
  }
  const hall = f.model.levels[0].rooms.find((r) => r.id === "hall");
  (hall.furniture ??= []).push({ type: "item", model: "modern:access_point", mount: "ceiling", at: [1.2, 1.6], entity: "sensor.hall_ap_state" });
  f.disabledEntities = ["sensor.tv_rssi", "sensor.blind_linkquality", "sensor.old_power"];
  return f;
};

test.describe.serial("the signal map", () => {
  let page, errors;
  const chip = () => page.locator("homeslice-card .signal-chip");
  const tint = (k) => page.evaluate((k) => window.card.renderer.floors.get(k)?.material.userData.tint ?? null, k);
  const marks = () => page.locator("homeslice-card .piece-badge").allTextContents().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim()));
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal" }, undefined, withSignals, { icons: true }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("rooms by their devices' mean, weak and silent ones marked where they stand", async () => {
    assert((await tint("ground/kitchen")) === "#58b368", `kitchen (−58 dBm): ${await tint("ground/kitchen")}`);
    assert((await tint("first/bedroom")) === "#f0a33c", `bedroom (−84 dBm): ${await tint("first/bedroom")}`);
    const seen = await marks();
    for (const m of ["16 %", "32 %", "Not answering", "Devices: 4"]) assert(seen.includes(m), `no mark ${m}: ${seen}`);
    assert(/3 weak · 1 not answering/.test(await chip().textContent()), await chip().textContent());
    await shot(page, "card-signal");
  });

  test("the list: weakest first, the access point and band, one kind of radio", async () => {
    await chip().click();
    const rows = page.locator("homeslice-card .signals button");
    assert((await rows.count()) === 8, `${await rows.count()} devices`);
    assert(/Kids lamp/.test(await rows.nth(0).textContent()) && /Reading lamp/.test(await rows.nth(1).textContent()), "not the weakest first");
    assert(/−84\s*dBm · Hall AP · 2.4\s*GHz/.test(await page.locator('homeslice-card [data-signal="sensor.bedroom_lamp_rssi"]').textContent()), "no access point");
    await page.locator("homeslice-card .signal-hint", { hasText: "switched off in Home Assistant: 2" }).waitFor();
    await page.locator('homeslice-card [data-radio="zigbee"]').click();
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".signals button").length === 2);
    await page.keyboard.press("Escape");
    // the map follows: no Wi-Fi in the kitchen any more
    assert((await tint("ground/kitchen")) === null, "the kitchen's Wi-Fi still shows");
    await chip().click();
    await page.locator('homeslice-card [data-radio="all"]').click();
    await shot(page, "card-signal-list");
    await page.keyboard.press("Escape");
  });

  test("a room's panel lists its own devices; smooth colours lie round the devices", async () => {
    await page.locator("homeslice-card .label button.name", { hasText: "Living Room" }).click();
    await page.locator("homeslice-card .popup .signals button", { hasText: "Reading lamp" }).waitFor();
    assert((await page.locator("homeslice-card .popup .signals button").count()) === 2, "other rooms' devices");
    await page.keyboard.press("Escape");
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, heatmap_style: "smooth" })));
    assert((await page.evaluate(() => window.card.renderer.heatFieldLevels.length)) === 2, "no smooth map");
    assert(!errors.length, errors.join("\n"));
  });

  test("no readings: it says why, and how many sensors wait", async () => {
    const { page: bare } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal" }, undefined, (f) => ({ ...f, disabledEntities: ["sensor.plug_rssi"] }));
    await bare.locator("homeslice-card .signal-chip", { hasText: "No readings" }).click();
    await bare.locator("homeslice-card .signal-hint", { hasText: "None of your devices" }).waitFor();
    await bare.locator("homeslice-card .signal-hint", { hasText: "switched off in Home Assistant: 1" }).waitFor();
    await bare.close();
  });
});
