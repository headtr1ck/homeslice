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
    ["Kitchen blind", "kitchen", "cover.kitchen", "sensor.kitchen_blind_rssi", "-72", "dBm", "zwave_js"],
    ["Bedroom blind", "bedroom", "cover.bedroom", "sensor.bedroom_blind_role", "router", "", "matter", "thread_routing_role"],
    ["Kids blind", "kids_room", "cover.kids", "sensor.kids_blind_role", "sleepy_end_device", "", "matter", "thread_routing_role"],
  ];
  const mac = (i) => ["mac", `11:11:11:11:11:${String(i).padStart(2, "0")}`];
  list.forEach(([name, area, by, sensor, state, unit, platform, translation_key], i) => {
    const id = `dev_signal_${i}`;
    f.devices[id] = { id, name, area_id: area, connections: [mac(i)] };
    if (by) f.entities[by] = { ...f.entities[by], entity_id: by, device_id: id };
    f.entities[sensor] = { entity_id: sensor, device_id: id, platform, translation_key, entity_category: "diagnostic" };
    f.states[sensor] = { entity_id: sensor, state, attributes: { ...(unit ? { unit_of_measurement: unit } : {}), ...(unit === "dBm" ? { device_class: "signal_strength" } : {}), friendly_name: `${name} signal` } };
  });
  // UniFi: an access point in the hall, linked to its piece, and its own entries for the devices on it
  f.devices.ap = { id: "ap", name: "Hall AP", connections: [["mac", "aa:bb:cc:00:00:01"]] };
  f.entities["sensor.hall_ap_state"] = { entity_id: "sensor.hall_ap_state", device_id: "ap", platform: "unifi", translation_key: "device_state", entity_category: "diagnostic" };
  f.states["sensor.hall_ap_state"] = { entity_id: "sensor.hall_ap_state", state: "connected", attributes: { friendly_name: "Hall AP State" } };
  for (const [i, radio] of [[0, "ng"], [3, "na"], [4, "ng"], [6, "na"]]) {
    const id = `device_tracker.client_${i}`;
    f.devices[`unifi_${i}`] = { id: `unifi_${i}`, name: `host-${i}`, connections: [mac(i)] };
    f.entities[id] = { entity_id: id, device_id: `unifi_${i}`, platform: "unifi" };
    f.states[id] = { entity_id: id, state: "home", attributes: { ap_mac: "aa:bb:cc:00:00:01", radio } };
  }
  const hall = f.model.levels[0].rooms.find((r) => r.id === "hall");
  (hall.furniture ??= []).push({ type: "item", model: "modern:access_point", mount: "ceiling", at: [1.2, 1.6], entity: "sensor.hall_ap_state" });
  f.disabledEntities = ["sensor.tv_rssi", "sensor.jalousie_signalstarke", "sensor.old_power"];
  f.user = { is_admin: true };
  return f;
};

test.describe.serial("the signal map", () => {
  let page, errors;
  const chip = () => page.locator("homeslice-card .signal-chip");
  const tint = (k) => page.evaluate((k) => window.card.renderer.floors.get(k)?.material.userData.tint ?? null, k);
  const marks = () => page.locator("homeslice-card .piece-badge").allTextContents().then((l) => l.map((t) => t.replace(/\s+/g, " ").trim()));
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal", heatmap_style: "rooms", layers: ["heatmap"] }, undefined, withSignals, { icons: true }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("rooms by their devices' mean, weak and silent ones marked where they stand", async () => {
    assert((await tint("ground/kitchen")) === "#58b368", `kitchen (−58 dBm): ${await tint("ground/kitchen")}`);
    assert((await tint("first/bedroom")) === "#f0a33c", `bedroom (−84 dBm): ${await tint("first/bedroom")}`);
    const seen = await marks();
    for (const m of ["Reading lamp · 16 %", "Bedroom lamp · 32 %", "Kids lamp · Not answering", "Devices: 4"]) assert(seen.includes(m), `no mark ${m}: ${seen}`);
    assert(/3 weak · 1 not answering/.test(await chip().textContent()), await chip().textContent());
    await shot(page, "card-signal");
  });

  test("the list: weakest first, the access point and band, one kind of radio", async () => {
    await chip().click();
    const rows = page.locator("homeslice-card .signals button");
    assert((await rows.count()) === 11, `${await rows.count()} devices`);
    assert(/Kids lamp/.test(await rows.nth(0).textContent()) && /Reading lamp/.test(await rows.nth(1).textContent()), "not the weakest first");
    assert(/−84\s*dBm · Hall AP · 2.4\s*GHz/.test(await page.locator('homeslice-card [data-signal="sensor.bedroom_lamp_rssi"]').textContent()), "no access point");
    await page.locator("homeslice-card .signal-hint", { hasText: "switched off in Home Assistant: 2" }).waitFor();
    await page.locator('homeslice-card [data-radio="zigbee"]').click();
    await page.waitForFunction(() => window.card.shadowRoot.querySelectorAll(".signals button").length === 2);
    await page.keyboard.press("Escape");
    // a Zigbee map now, and it says so: no Wi-Fi in the kitchen any more
    assert((await tint("ground/kitchen")) === null, "the kitchen's Wi-Fi still shows");
    assert(/Signal · Zigbee/.test(await chip().textContent()), await chip().textContent());
    // Thread: no signal, but the mesh
    await page.locator("homeslice-card .layers-open").click();
    await page.locator("homeslice-card [data-radio-layer]").selectOption("thread");
    await page.locator("homeslice-card .piece-badge", { hasText: "Bedroom blind · Router" }).waitFor();
    await shot(page, "card-signal-thread");
    await page.locator("homeslice-card [data-radio-layer]").selectOption("");
    await page.locator("homeslice-card .layers-open").click();
    await chip().click();
    await page.locator("homeslice-card h3", { hasText: "Thread mesh (2)" }).waitFor();
    await shot(page, "card-signal-list");
    await page.keyboard.press("Escape");
  });

  test("a room's panel lists its own devices; smooth colours lie round the devices", async () => {
    await page.locator("homeslice-card .label button.name", { hasText: "Living Room" }).click();
    await page.locator("homeslice-card .popup .signals button", { hasText: "Reading lamp" }).waitFor();
    assert((await page.locator("homeslice-card .popup .signals button").count()) === 2, "other rooms' devices");
    await page.keyboard.press("Escape");
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, heatmap_style: undefined })));
    assert((await page.evaluate(() => window.card.renderer.heatFieldLevels.length)) === 2, "no smooth map");
    // Zigbee: only the living room has a device, the kitchen next to it isn't guessed
    const coloured = () => page.evaluate(() => window.card.renderer.heatFields.get("ground").meshes.filter((m) => m.visible).map((m) => m.parent.userData.room).join());
    assert((await coloured()).split(",").length === 3, `coloured: ${await coloured()}`);
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, signal: "zigbee" })));
    assert((await coloured()) === "ground/living", `coloured: ${await coloured()}`);
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, signal: undefined })));
    assert(!errors.length, errors.join("\n"));
  });

  test("an access point that is gone says so, though its entities are there", async () => {
    await act(page, () =>
      page.evaluate(() => {
        const h = window.card.hass;
        window.card.hass = new Proxy(h, { get: (t, k) => (k === "states" ? { ...t.states, "sensor.hall_ap_state": { ...t.states["sensor.hall_ap_state"], state: "disconnected" } } : t[k]) });
      }),
    );
    await page.locator('homeslice-card .piece-badge.urgent[title*="Hall AP"]', { hasText: "Not answering" }).waitFor();
  });

  test("many weak devices in one room: one mark, a tap opens the room with its list", async () => {
    const crowd = (f) => {
      withSignals(f);
      const living = f.model.levels[0].rooms.find((r) => r.id === "living");
      for (let i = 0; i < 6; i++) {
        f.devices[`weak_${i}`] = { id: `weak_${i}`, name: `Weak ${i}`, area_id: "living_room" };
        f.entities[`switch.weak_${i}`] = { entity_id: `switch.weak_${i}`, device_id: `weak_${i}` };
        f.states[`switch.weak_${i}`] = { entity_id: `switch.weak_${i}`, state: "on", attributes: {} };
        f.entities[`sensor.weak_${i}_rssi`] = { entity_id: `sensor.weak_${i}_rssi`, device_id: `weak_${i}`, platform: "shelly" };
        f.states[`sensor.weak_${i}_rssi`] = { entity_id: `sensor.weak_${i}_rssi`, state: "-88", attributes: { unit_of_measurement: "dBm", device_class: "signal_strength" } };
        (living.furniture ??= []).push({ type: "item", at: [1 + i * 0.4, 2], entity: `switch.weak_${i}` });
      }
      return f;
    };
    const { page: full } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal" }, undefined, crowd, { icons: true });
    const mark = full.locator("homeslice-card .signal-mark", { hasText: "7 weak" });
    await mark.waitFor();
    await shot(full, "card-signal-crowd");
    await mark.click();
    await full.locator("homeslice-card .popup .signals button", { hasText: "Weak 5" }).waitFor();
    await full.close();
  });

  test("weak devices without a place on the plan are counted in their room", async () => {
    const { page: loose } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal", level: "ground" }, undefined, (f) => {
      withSignals(f);
      for (const [i, state] of ["-88", "-90", "-50"].entries()) {
        f.devices[`loose_${i}`] = { id: `loose_${i}`, name: `Loose ${i}`, area_id: "kitchen" };
        f.entities[`sensor.loose_${i}_rssi`] = { entity_id: `sensor.loose_${i}_rssi`, device_id: `loose_${i}`, platform: "shelly" };
        f.states[`sensor.loose_${i}_rssi`] = { entity_id: `sensor.loose_${i}_rssi`, state, attributes: { unit_of_measurement: "dBm", device_class: "signal_strength" } };
      }
      return f;
    }, { icons: true });
    const mark = loose.locator("homeslice-card .signal-mark", { hasText: "2 weak" });
    await mark.waitFor();
    // the lamp with a place keeps its own mark
    await loose.locator("homeslice-card .signal-mark", { hasText: "Reading lamp" }).waitFor();
    await shot(loose, "card-signal-loose");
    await mark.click();
    await loose.locator("homeslice-card .popup .signals button", { hasText: "Loose 1" }).waitFor();
    await loose.close();
  });

  test("no readings: it says why, and how many sensors wait", async () => {
    const { page: bare } = await open("dev/fixtures/demo-hass.json", { heatmap: "signal" }, undefined, (f) => ({ ...f, disabledEntities: ["sensor.plug_rssi"], user: { is_admin: true } }));
    await bare.locator("homeslice-card .signal-chip", { hasText: "No readings" }).click();
    await bare.locator("homeslice-card .signal-hint", { hasText: "None of your devices" }).waitFor();
    await bare.locator("homeslice-card .signal-hint", { hasText: "switched off in Home Assistant: 1" }).waitFor();
    await bare.close();
  });
});
