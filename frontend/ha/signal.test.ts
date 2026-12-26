import { describe, expect, it } from "vitest";
import type { Hass } from "./hass";
import { accessPoints, apOnline, looksLikeSignal, meanQuality, quality, signals } from "./signal";

type S = { state: string; unit?: string; dc?: string; device?: string; area?: string; platform?: string };
const hass = (list: Record<string, S>) =>
  ({
    states: Object.fromEntries(Object.entries(list).map(([id, s]) => [id, { entity_id: id, state: s.state, attributes: { ...(s.unit ? { unit_of_measurement: s.unit } : {}), ...(s.dc ? { device_class: s.dc } : {}) } }])),
    entities: Object.fromEntries(Object.entries(list).map(([id, s]) => [id, { entity_id: id, device_id: s.device, area_id: s.area, platform: s.platform, entity_category: "diagnostic" }])),
    devices: { plug: { id: "plug", area_id: "kitchen" }, lamp: { id: "lamp", area_id: "hall" } },
  }) as unknown as Hass;
const dbm = { unit: "dBm", dc: "signal_strength" };

describe("signals", () => {
  it("one per device, the weakest first, the silent before all, with its area", () => {
    const list = signals(
      hass({
        "sensor.plug_rssi": { state: "-60", ...dbm, device: "plug", platform: "shelly" },
        "sensor.plug_wifi_signal_percent": { state: "80", unit: "%", device: "plug", platform: "esphome" },
        "sensor.lamp_linkquality": { state: "51", unit: "lqi", device: "lamp", platform: "mqtt" },
        "sensor.tv_rssi": { state: "unavailable", ...dbm, area: "living", platform: "androidtv" },
        "sensor.door_rssi": { state: "unknown", ...dbm, platform: "zwave_js" },
      }),
    );
    expect(list).toEqual([
      { entity: "sensor.tv_rssi", areaId: "living", kind: "wifi", quality: null },
      { entity: "sensor.lamp_linkquality", device: "lamp", areaId: "hall", kind: "zigbee", quality: 20 },
      { entity: "sensor.plug_rssi", device: "plug", areaId: "kitchen", kind: "wifi", quality: 80 },
    ]);
  });

  it("leaves out Bluetooth beacons, mobile networks and what only looks like it", () => {
    expect(
      signals(
        hass({
          "sensor.keys_rssi": { state: "-90", ...dbm, platform: "bermuda" },
          "sensor.router_rsrp": { state: "-98", ...dbm, platform: "huawei_lte" },
          "sensor.stick_lte_rssi": { state: "-71", ...dbm, platform: "mqtt" },
          "sensor.battery": { state: "50", unit: "%" },
          "sensor.broken_rssi": { state: "0", ...dbm },
        }),
      ),
    ).toEqual([]);
  });

  it("qualities: dBm, link quality and percent on one scale; a room's mean in steps of five", () => {
    expect([-40, -50, -67, -80, -100].map((v) => quality(v, "dbm"))).toEqual([100, 100, 66, 40, 0]);
    expect([255, 128, 0].map((v) => quality(v, "lqi"))).toEqual([100, 50, 0]);
    expect(meanQuality([{ entity: "a", kind: "wifi", quality: 66 }, { entity: "b", kind: "wifi", quality: 41 }, { entity: "c", kind: "wifi", quality: null }])).toBe(55);
    expect(meanQuality([{ entity: "c", kind: "wifi", quality: null }])).toBeNull();
  });

  it("knows a switched-off signal sensor by its id", () => {
    expect(["sensor.plug_rssi", "sensor.lamp_linkquality", "sensor.cam_signal_strength", "sensor.esp_wifi_signal"].every(looksLikeSignal)).toBe(true);
    expect(["sensor.router_rsrp", "sensor.power", "binary_sensor.x_rssi"].some(looksLikeSignal)).toBe(false);
  });

  it("routers: which access point and band (UniFi), the repeater's name (FRITZ!Box), the signal (MikroTik)", () => {
    const h = {
      states: Object.fromEntries(
        [
          ["sensor.plug_rssi", "-60", { unit_of_measurement: "dBm", device_class: "signal_strength" }],
          ["device_tracker.plug", "home", { ap_mac: "AA:BB:CC:00:00:01", radio: "ng", essid: "home" }],
          ["device_tracker.phone", "home", { ap_mac: "aa:bb:cc:00:00:01", radio: "na" }],
          ["device_tracker.away", "not_home", { ap_mac: "aa:bb:cc:00:00:01" }],
          ["device_tracker.ap", "home", {}],
          ["device_tracker.tv", "home", { connected_to: "Repeater", connection_type: "WLAN" }],
          ["device_tracker.nas", "home", { connected_to: "Repeater", connection_type: "LAN" }],
          ["device_tracker.printer", "home", { "signal-strength": "-82" }],
        ].map(([id, state, attributes]) => [id, { entity_id: id, state, attributes }]),
      ),
      entities: Object.fromEntries(
        Object.entries({ "sensor.plug_rssi": "plug", "device_tracker.plug": "plug", "device_tracker.ap": "ap", "device_tracker.phone": null, "device_tracker.away": null, "device_tracker.tv": null, "device_tracker.nas": null, "device_tracker.printer": null }).map(([entity_id, device_id]) => [entity_id, { entity_id, device_id }]),
      ),
      devices: { plug: { id: "plug", name: "Plug", connections: [["mac", "11:11:11:11:11:11"]] }, ap: { id: "ap", name: "Hall AP", connections: [["mac", "aa:bb:cc:00:00:01"]] } },
    } as unknown as Hass;
    expect(accessPoints(h)).toEqual([
      { key: "ap", name: "Hall AP", device: "ap", clients: 2 },
      { key: "Repeater", name: "Repeater", clients: 1 },
    ]);
    expect(signals(h)).toEqual([
      { entity: "device_tracker.printer", kind: "wifi", quality: 36 },
      { entity: "sensor.plug_rssi", device: "plug", kind: "wifi", quality: 80, ap: "ap", band: "2.4\u00a0GHz" },
    ]);
    expect(apOnline(h, "ap")).toBe(true);
    expect(apOnline({ ...h, states: { ...h.states, "device_tracker.ap": { entity_id: "device_tracker.ap", state: "not_home", attributes: {} } } } as Hass, "ap")).toBe(false);
  });
});
