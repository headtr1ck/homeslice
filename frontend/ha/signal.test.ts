import { describe, expect, it } from "vitest";
import type { Hass } from "./hass";
import { accessPoints, apOnline, clientsOf, looksLikeSignal, meanQuality, quality, sameDevice, signals } from "./signal";

type E = { state: string; a?: Record<string, unknown>; device?: string; area?: string; platform?: string; tk?: string };
type D = { name?: string; area?: string; mac?: string; ble?: string };
const hass = (entities: Record<string, E>, devices: Record<string, D> = {}) =>
  ({
    states: Object.fromEntries(Object.entries(entities).map(([id, e]) => [id, { entity_id: id, state: e.state, attributes: e.a ?? {} }])),
    entities: Object.fromEntries(Object.entries(entities).map(([id, e]) => [id, { entity_id: id, device_id: e.device, area_id: e.area, platform: e.platform, translation_key: e.tk, entity_category: "diagnostic" }])),
    devices: Object.fromEntries(Object.entries(devices).map(([id, d]) => [id, { id, name: d.name, area_id: d.area, connections: [...(d.mac ? [["mac", d.mac]] : []), ...(d.ble ? [["bluetooth", d.ble]] : [])] }])),
  }) as unknown as Hass;
const dbm = { unit_of_measurement: "dBm", device_class: "signal_strength" };
const pct = { unit_of_measurement: "%" };

describe("signals", () => {
  it("one per device, the weakest first, the silent before all, with its area", () => {
    const h = hass(
      {
        "sensor.plug_rssi": { state: "-60", a: dbm, device: "plug", platform: "shelly" },
        "sensor.plug_wifi_signal_percent": { state: "80", a: pct, device: "plug", platform: "esphome" },
        "sensor.lamp_linkquality": { state: "51", a: { unit_of_measurement: "lqi" }, device: "lamp", platform: "mqtt" },
        "sensor.tv_rssi": { state: "unavailable", a: dbm, area: "living", platform: "androidtv" },
        "sensor.door_rssi": { state: "unknown", a: dbm, platform: "zwave_js" },
      },
      { plug: { area: "kitchen" }, lamp: { area: "hall" } },
    );
    expect(signals(h)).toEqual([
      { entity: "sensor.tv_rssi", areaId: "living", kind: "wifi", quality: null },
      { entity: "sensor.lamp_linkquality", device: "lamp", areaId: "hall", kind: "zigbee", quality: 20 },
      { entity: "sensor.plug_rssi", device: "plug", areaId: "kitchen", kind: "wifi", quality: 80 },
    ]);
  });

  it("leaves out Bluetooth, mobile networks, the noise on a Z-Wave channel and what only looks like it", () => {
    const h = hass(
      {
        "sensor.keys_rssi": { state: "-90", a: dbm, platform: "bermuda" },
        "sensor.thermometer_signal": { state: "-90", a: dbm, platform: "bthome" },
        "sensor.trv_rssi": { state: "-88", a: dbm, platform: "shelly", device: "trv" },
        "sensor.router_rsrp": { state: "-98", a: dbm, platform: "huawei_lte" },
        "sensor.stick_lte_rssi": { state: "-71", a: dbm, platform: "mqtt" },
        "sensor.stick_kanal_0": { state: "-101", a: dbm, platform: "zwave_js", tk: "avg_signal_noise" },
        "sensor.battery": { state: "50", a: pct },
        "sensor.heater_control_signal": { state: "20", a: pct, platform: "mill", tk: "control_signal" },
        "sensor.lock_ble_strength": { state: "-80", a: dbm, platform: "loqed" },
        "sensor.charger_cellular_rssi": { state: "-80", a: dbm, platform: "nrgkick" },
        "sensor.wlan_clients_ratio": { state: "50", a: pct },
        "sensor.broken_rssi": { state: "0", a: dbm },
      },
      { trv: { ble: "aa:aa" } },
    );
    expect(signals(h)).toEqual([]);
  });

  it("knows them whatever the home's language: by the integration's name or the id", () => {
    const h = hass({
      "sensor.handy_signalstarke": { state: "70", a: pct, platform: "netgear", tk: "signal_strength" },
      "sensor.zahler_wlan_starke": { state: "60", a: pct, platform: "homewizard", tk: "wifi_strength" },
      "sensor.prise_puissance_du_signal": { state: "-70", a: dbm, platform: "shelly" },
    });
    expect(signals(h).map((s) => s.quality)).toEqual([60, 60, 70]);
    const off = (entity_id: string, more = {}) => looksLikeSignal({ entity_id, ...more });
    expect(["sensor.plug_rssi", "sensor.lamp_linkquality", "sensor.cam_signal_strength", "sensor.esp_wifi_signal", "sensor.stecker_signalstarke", "sensor.esp_wlan_signal", "sensor.kamera_wlan_signalstarke"].map((id) => off(id))).toEqual(Array(7).fill(true));
    expect(off("sensor.x_1", { original_name: "Signalstärke" })).toBe(true);
    expect([off("sensor.router_rsrp"), off("sensor.power"), off("binary_sensor.x_rssi"), off("sensor.t_rssi", { platform: "bthome" }), off("sensor.kanal_0", { platform: "zwave_js", translation_key: "avg_signal_noise" }), off("sensor.p1_reseau_wi_fi"), off("sensor.p1_ssid_wi_fi")]).toEqual(Array(7).fill(false));
    // ordinary names of devices are no reason to leave them out
    expect(["sensor.steckdose_nr_2_rssi", "sensor.tv_hintergrundbeleuchtung_signalstarke", "sensor.background_light_rssi", "sensor.ble_proxy_wifi_signal"].map((id) => off(id))).toEqual(Array(4).fill(true));
    expect(signals(hass({ "sensor.steckdose_nr_2_rssi": { state: "-60", a: dbm }, "sensor.tv_hintergrundbeleuchtung_signalstarke": { state: "-70", a: dbm } }))).toHaveLength(2);
  });

  it("qualities: dBm, link quality and percent on one scale, Zigbee by its own", () => {
    expect([-40, -50, -67, -80, -100].map((v) => quality(v, "dbm"))).toEqual([100, 100, 66, 40, 0]);
    expect([-65, -85, -95].map((v) => quality(v, "dbm", "zigbee"))).toEqual([100, 43, 14]);
    expect([255, 128, 0].map((v) => quality(v, "lqi"))).toEqual([100, 50, 0]);
    expect(meanQuality([{ entity: "a", kind: "wifi", quality: 66 }, { entity: "b", kind: "wifi", quality: 41 }, { entity: "c", kind: "wifi", quality: null }])).toBe(53.5);
    expect(meanQuality([{ entity: "c", kind: "wifi", quality: null }])).toBeNull();
  });
});

describe("what routers tell", () => {
  // as Home Assistant has it: the plug and UniFi's entry for it are two devices with one MAC
  const unifi = (over: Record<string, E> = {}) =>
    hass(
      {
        "sensor.plug_rssi": { state: "-60", a: dbm, device: "plug", platform: "shelly" },
        "device_tracker.plug": { state: "home", a: { ap_mac: "AA:BB:CC:00:00:01", radio: "ng" }, device: "unifi_plug", platform: "unifi" },
        "device_tracker.phone": { state: "home", a: { ap_mac: "aa:bb:cc:00:00:01", radio: "na" }, platform: "unifi" },
        "device_tracker.away": { state: "not_home", a: { ap_mac: "aa:bb:cc:00:00:01" }, platform: "unifi" },
        "sensor.hall_ap_state": { state: "connected", device: "ap", platform: "unifi", tk: "device_state" },
        "button.hall_ap_restart": { state: "unknown", device: "ap", platform: "unifi" },
        ...over,
      },
      { unifi_plug: { name: "shellyplug-1", mac: "11:11:11:11:11:11" }, plug: { name: "Plug", area: "kitchen", mac: "11:11:11:11:11:11" }, ap: { name: "Hall AP", mac: "aa:bb:cc:00:00:01" } },
    );

  it("UniFi: the access point and band of a device it has under its own entry", () => {
    const h = unifi();
    expect(sameDevice(h, "unifi_plug")).toBe("plug");
    expect(signals(h)).toEqual([{ entity: "sensor.plug_rssi", device: "plug", areaId: "kitchen", kind: "wifi", quality: 80, ap: "ap", band: "2.4 GHz" }]);
    expect(accessPoints(h)).toEqual([{ key: "ap", name: "Hall AP", device: "ap", clients: 2 }]);
  });

  it("UniFi: its own count of clients where it is on, and an access point that is gone", () => {
    const h = unifi({ "sensor.hall_ap_clients": { state: "14", device: "ap", platform: "unifi", tk: "device_clients" } });
    expect(clientsOf(h, "ap")).toBe(14);
    expect(apOnline(h, "ap")).toBe(true);
    // (its entities stay available, its button stays unknown)
    expect(apOnline(unifi({ "sensor.hall_ap_state": { state: "disconnected", device: "ap", platform: "unifi", tk: "device_state" } }), "ap")).toBe(false);
  });

  it("FRITZ!Box: the repeater's name, one device though both report it; MikroTik: the signal on the tracker", () => {
    const h = hass(
      {
        "sensor.plug_rssi": { state: "-60", a: dbm, device: "plug", platform: "shelly" },
        "sensor.plug_signal": { state: "-64", a: dbm, device: "fritz_plug", platform: "fritz" },
        "device_tracker.plug": { state: "home", a: { connected_to: "Repeater", connection_type: "WLAN" }, device: "fritz_plug", platform: "fritz" },
        "device_tracker.nas": { state: "home", a: { connected_to: "Repeater", connection_type: "LAN" }, platform: "fritz" },
        "device_tracker.printer": { state: "home", a: { signal_strength: "-82" }, platform: "mikrotik" },
      },
      { plug: { area: "kitchen", mac: "11:11:11:11:11:11" }, fritz_plug: { mac: "11:11:11:11:11:11" } },
    );
    expect(accessPoints(h)).toEqual([{ key: "Repeater", name: "Repeater", clients: 1 }]);
    expect(signals(h)).toEqual([
      { entity: "device_tracker.printer", kind: "wifi", quality: 36 },
      { entity: "sensor.plug_rssi", device: "plug", areaId: "kitchen", kind: "wifi", quality: 80, ap: "Repeater" },
    ]);
  });

  it("Thread: no signal, but the routers of the mesh, and who lost it", () => {
    const role = (state: string, device: string): E => ({ state, device, platform: "matter", tk: "thread_routing_role" });
    const h = hass({
      "sensor.lock_role": role("sleepy_end_device", "lock"),
      "sensor.plug_role": role("leader", "plug"),
      "sensor.blind_role": role("unavailable", "blind"),
      "sensor.valve_role": role("detached", "valve"),
      "sensor.wifi_thing_role": role("unassigned", "thing"),
      "sensor.bulb_wi_fi_rssi": { state: "-55", a: dbm, device: "bulb", platform: "matter", tk: "wifi_rssi" },
    });
    expect(signals(h).map((s) => [s.device, s.kind, s.quality, s.role])).toEqual([
      ["blind", "thread", null, undefined],
      ["valve", "thread", null, undefined],
      ["bulb", "wifi", 90, undefined],
      ["plug", "thread", undefined, "router"],
      ["lock", "thread", undefined, "end"],
    ]);
  });

  it("one of two integrations down: the device still answers", () => {
    const h = hass({ "sensor.a_fritz_signal": { state: "unavailable", a: dbm, device: "fritz_plug", platform: "fritz" }, "sensor.plug_rssi": { state: "-60", a: dbm, device: "plug", platform: "shelly" } }, { plug: { mac: "11:11:11:11:11:11" }, fritz_plug: { mac: "11:11:11:11:11:11" }, x: { mac: "00:00:00:00:00:00" }, y: { mac: "00:00:00:00:00:00" } });
    expect(signals(h).map((s) => s.quality)).toEqual([80]);
    expect(sameDevice(h, "y")).toBe("y");
  });

  it("a reading that jumps about a little keeps what it shows", () => {
    const h = hass({ "sensor.plug_rssi": { state: "-60", a: dbm } });
    const at = (state: string) => signals({ ...h, states: { "sensor.plug_rssi": { ...h.states["sensor.plug_rssi"], state } } } as Hass)[0].quality;
    expect(["-60", "-62", "-58", "-63", "-61"].map(at)).toEqual([80, 80, 80, 74, 74]);
  });
});
