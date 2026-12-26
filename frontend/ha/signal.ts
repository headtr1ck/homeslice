// How well devices are received: their own signal strength (RSSI) or link quality sensors, as
// one quality from 0 to 100, for the signal map and its list of weak and silent devices.
import type { Hass, HassEntityState } from "./hass";

export type SignalKind = "wifi" | "zigbee" | "zwave";

/** One device's reception. */
export interface Signal {
  /** The sensor that says it. */
  entity: string;
  device?: string;
  areaId?: string;
  kind: SignalKind;
  /** 0 (nothing arrives) to 100; null: the device doesn't answer (its sensor is unavailable). */
  quality: number | null;
  /** Wi-Fi, where the router tells: the access point it is on (its key) and the band (`5 GHz`). */
  ap?: string;
  band?: string;
}

/** An access point or router, as the devices on it tell. */
export interface AccessPoint {
  /** Its device in Home Assistant, else its MAC or name. */
  key: string;
  name: string;
  device?: string;
  clients: number;
}

/** Below this a device is weak: it drops out now and then (Wi-Fi: from about −80 dBm). */
export const WEAK = 40;

// other radios report in dBm too: Bluetooth beacons (heard by several receivers, moving about)
// and mobile networks (−100 dBm is fine there)
const OTHER_RADIO = /bermuda|bluetooth|ibeacon|cellular|(^|_)(ble|lte)(_|$)/i;
const MOBILE = /_(rsr[pq]|rscp|sinr|snr|ecio|lte|nr|5g|gsm|cell)(_|$)/i;
const LINK = /(^|_)(linkquality|link_quality|lqi)$/;
const PERCENT = /(wi_?fi|wlan|rssi|signal)(_signal)?(_strength|_quality|_level)?(_percent(age)?)?$/;

/** A sensor's way of telling reception (`dbm`, link quality, percent), or null: it tells something else. */
function scale(s: HassEntityState, platform = ""): "dbm" | "percent" | "lqi" | null {
  const id = s.entity_id;
  if (!id.startsWith("sensor.") || OTHER_RADIO.test(platform) || MOBILE.test(id)) return null;
  const unit = String(s.attributes.unit_of_measurement ?? "").toLowerCase();
  if (unit === "dbm" && s.attributes.device_class === "signal_strength") return "dbm";
  if (unit === "lqi" || (LINK.test(id) && (unit === "" || unit === "%"))) return unit === "%" ? "percent" : "lqi";
  return unit === "%" && PERCENT.test(id) ? "percent" : null;
}

/** A reading as 0…100 (−50 dBm and better: 100, −100 dBm: 0; link quality of 255), null when it is none. */
export function quality(value: number, unit: "dbm" | "percent" | "lqi"): number | null {
  if (!Number.isFinite(value) || (unit === "dbm" && (value >= 0 || value < -130)) || value > 255) return null;
  const q = unit === "dbm" ? 2 * (value + 100) : unit === "lqi" ? (value / 255) * 100 : value;
  return Math.round(Math.max(0, Math.min(100, q)));
}

const kindOf = (platform: string | undefined, how: string): SignalKind => (platform === "zwave_js" ? "zwave" : how === "lqi" || platform === "zha" || platform === "deconz" ? "zigbee" : "wifi");

const ORDER = ["dbm", "percent", "lqi"];
const found = new WeakMap<object, { at: number; list: { id: string; how: "dbm" | "percent" | "lqi"; platform?: string }[] }>();

/** The sensors that tell reception: looked for once a minute (a home has thousands of entities, and states come all the time). */
function sensors(hass: Hass) {
  const registry = hass.entities;
  if (!registry) return [];
  const known = found.get(registry);
  if (known && Date.now() - known.at < 60000) return known.list;
  const list = Object.values(hass.states).flatMap((s) => {
    const platform = registry[s.entity_id]?.platform;
    const how = scale(s, platform);
    return how && !registry[s.entity_id]?.hidden ? [{ id: s.entity_id, how, platform }] : [];
  });
  list.sort((a, b) => ORDER.indexOf(a.how) - ORDER.indexOf(b.how) || (a.id < b.id ? -1 : 1));
  found.set(registry, { at: Date.now(), list });
  return list;
}

/** The bands as UniFi names its radios. */
const BANDS: Record<string, string> = { ng: "2.4\u00a0GHz", na: "5\u00a0GHz", "6e": "6\u00a0GHz" };

interface Network {
  /** By a client's device: where it is connected, and the signal its router reports. */
  clients: Map<string, { ap?: string; band?: string; entity: string; dbm?: number }>;
  aps: Map<string, AccessPoint>;
}

/**
 * What routers tell about the devices on them, in their device trackers: UniFi the access point's
 * MAC and radio, FRITZ!Box the name of the repeater, MikroTik the signal. (UniFi reports no
 * signal of its clients to Home Assistant: that has to come from the devices.)
 */
function network(hass: Hass): Network {
  const clients: Network["clients"] = new Map();
  const aps: Network["aps"] = new Map();
  let byMac: Map<string, string> | undefined;
  const find = (at: string): AccessPoint => {
    // (looked up only in homes whose router tells: every device's MAC, once)
    byMac ??= new Map(Object.values(hass.devices ?? {}).flatMap((d) => [...(d.connections ?? []).filter(([k]) => k === "mac").map(([, mac]) => [mac.toLowerCase(), d.id] as const), ...(d.name ? [[d.name.toLowerCase(), d.id] as const] : [])]));
    const device = byMac.get(at.toLowerCase());
    const d = device ? hass.devices?.[device] : undefined;
    return { key: device ?? at, name: d?.name_by_user || d?.name || at, ...(device ? { device } : {}), clients: 0 };
  };
  const known = new Map<string, AccessPoint>();
  for (const [id, entry] of Object.entries(hass.entities ?? {})) {
    if (!id.startsWith("device_tracker.") || OTHER_RADIO.test(entry.platform ?? "")) continue;
    const s = hass.states[id];
    if (s?.state !== "home") continue;
    const a = s.attributes;
    const at = a.ap_mac ?? (a.connection_type === "LAN" ? undefined : a.connected_to);
    const dbm = parseFloat(String(a["signal-strength"] ?? a.rssi ?? ""));
    if (typeof at !== "string" && !(dbm < 0)) continue;
    let ap: AccessPoint | undefined;
    if (typeof at === "string" && at) {
      ap = known.get(at) ?? find(at);
      known.set(at, ap);
      ap = aps.get(ap.key) ?? ap;
      ap.clients++;
      aps.set(ap.key, ap);
    }
    const band = BANDS[String(a.radio ?? "")];
    clients.set(entry.device_id ?? id, { entity: id, ...(ap ? { ap: ap.key } : {}), ...(band ? { band } : {}), ...(dbm < 0 ? { dbm } : {}) });
  }
  return { clients, aps };
}

const memo = new WeakMap<object, { list: Signal[]; aps: AccessPoint[] }>();

function read(hass: Hass) {
  // (asked for by every room's label: worked out once per change of the states)
  const done = memo.get(hass.states);
  if (done) return done;
  const net = network(hass);
  const out = new Map<string, Signal>();
  const add = (id: string, kind: SignalKind, q: number | null) => {
    const entry = hass.entities?.[id];
    const device = entry?.device_id ?? undefined;
    if (out.has(device ?? id)) return;
    const areaId = entry?.area_id ?? (device ? hass.devices?.[device]?.area_id : null) ?? undefined;
    const on = kind === "wifi" ? net.clients.get(device ?? id) : undefined;
    out.set(device ?? id, { entity: id, ...(device ? { device } : {}), ...(areaId ? { areaId } : {}), kind, quality: q, ...(on?.ap ? { ap: on.ap } : {}), ...(on?.band ? { band: on.band } : {}) });
  };
  for (const { id, how, platform } of sensors(hass)) {
    const s = hass.states[id];
    if (!s) continue;
    // (unknown: not heard since a restart, as battery devices often are; it may be fine)
    const q = s.state === "unavailable" ? null : quality(Number(s.state), how);
    if (q !== null || s.state === "unavailable") add(id, kindOf(platform, how), q);
  }
  // devices that don't tell it themselves, where their router does
  for (const c of net.clients.values()) if (c.dbm !== undefined) add(c.entity, "wifi", quality(c.dbm, "dbm"));
  const result = {
    list: [...out.values()].sort((a, b) => (a.quality ?? -1) - (b.quality ?? -1)),
    aps: [...net.aps.values()].sort((a, b) => b.clients - a.clients || (a.name < b.name ? -1 : 1)),
  };
  memo.set(hass.states, result);
  return result;
}

/** Every device that tells how well it is received, once each, the weakest first (those that don't answer before all). */
export const signals = (hass: Hass): Signal[] => read(hass).list;

/** The access points and routers with how many devices are on each, where the router's integration tells (UniFi, FRITZ!Box). */
export const accessPoints = (hass: Hass): AccessPoint[] => read(hass).aps;

const owned = new WeakMap<object, Map<string, string[]>>();

/** A device's entities (sorted out once per registry). */
function entitiesOf(hass: Hass, device: string): string[] {
  const registry = hass.entities;
  if (!registry) return [];
  let by = owned.get(registry);
  if (!by) {
    owned.set(registry, (by = new Map()));
    for (const e of Object.values(registry)) if (e.device_id) by.set(e.device_id, [...(by.get(e.device_id) ?? []), e.entity_id]);
  }
  return by.get(device) ?? [];
}

/** Whether an access point answers: none of its trackers is away, and something of it is available. */
export function apOnline(hass: Hass, device: string): boolean {
  const own = entitiesOf(hass, device).flatMap((id) => hass.states[id] ?? []);
  return !own.some((s) => s.entity_id.startsWith("device_tracker.") && s.state === "not_home") && (!own.length || own.some((s) => s.state !== "unavailable"));
}

/** The mean quality of these devices, in steps of five (readings jump about all the time), or null without one. */
export function meanQuality(list: Signal[]): number | null {
  const known = list.flatMap((s) => (s.quality === null ? [] : [s.quality]));
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length / 5) * 5 : null;
}

/** Whether an entity of HA's registry looks like a signal sensor (for those switched off, which have no state). */
export const looksLikeSignal = (id: string) => id.startsWith("sensor.") && !MOBILE.test(id) && (LINK.test(id) || /(^|_)(rssi|signal_strength|wi_?fi_signal)(_dbm|_percent(age)?)?$/.test(id));

/** The icon for a quality: fuller the better, crossed out when nothing comes. */
export const signalIcon = (q: number | null) => (q === null ? "mdi:signal-off" : q >= 60 ? "mdi:signal-cellular-3" : q >= WEAK ? "mdi:signal-cellular-2" : q >= 25 ? "mdi:signal-cellular-1" : "mdi:signal-cellular-outline");
