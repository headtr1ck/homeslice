// How well devices are received: their own signal strength (RSSI) or link quality sensors, as
// one quality from 0 to 100, for the signal map and its list of weak and silent devices; and
// which access point each is on, where the router's integration tells.
import type { Hass, HassEntityState } from "./hass";

export type SignalKind = "wifi" | "zigbee" | "zwave" | "thread" | "other";
export const RADIOS = ["wifi", "zigbee", "zwave", "thread", "other"] as const;

/** One device's reception. */
export interface Signal {
  /** The sensor that says it. */
  entity: string;
  /** The physical device (see `sameDevice`). */
  device?: string;
  areaId?: string;
  kind: SignalKind;
  /** 0 (nothing arrives) to 100; null: the device doesn't answer; undefined: it does, but nothing says how well (Thread). */
  quality?: number | null;
  /** Thread: whether it carries others' messages (a router of the mesh) or only its own. */
  role?: "router" | "end";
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

type Scale = "dbm" | "percent" | "lqi";
type Entry = NonNullable<Hass["entities"]>[string];

// What a signal sensor is called: by its integration (`translation_key`, the same in every
// language) or in its id, which Home Assistant writes in the home's language.
const WORD = "signal|strength|st(a|ae|ar)rke|quality|qualit(a|ae)t|level|percent(age)?|prozent|sterkte|kwaliteit|puissance|force|intensite|qualite|fuerza|intensidad|calidad|forza|intensita|potenza|qualita|sila|moc|jakosc";
const SIGNAL = "rssi|signal\\w{0,2}|segnale|senal|sygnalu?|signal(st(a|ae)rke|sterkte|qualit(a|ae)t)";
// (a bare "Wi-Fi" is a network's name or a switch, not how strong it is)
const NAMED = new RegExp(`(^|_)((${SIGNAL})(_(${WORD}|du|de|del|della|di|la|wi_?fi|wlan|dbm))*|(wi_?fi|wlan)(_(${WORD}|${SIGNAL}|dbm))+)$`);
const LINK = /(^|_)(linkquality|link_?quality|lqi)$/;
// other things in dBm or percent: mobile networks (−100 is fine there), Bluetooth, how hard a heater is driven
const NOT_RECEPTION = /(^|_)(rsr[pq]|rscp|sinr|snr|ecio|lte|gsm|cellular)(_|$)|(^|_)ble_(rssi|signal|strength)|(rssi|signal|strength)_ble(_|$)|control_signal|steuersignal|stellsignal/;
// Bluetooth beacons are heard by several receivers and move about; 433 MHz senders only pass by
const OTHER_RADIO =
  /bluetooth|ibeacon|bermuda|cellular|(^|_)(ble|lte)(_|$)|^(bthome|switchbot|inkbird|sensorpush|thermopro|thermobeacon|oralb|aranet|mopeka|qingping|moat|kegtron|bluemaestro|leaone|sensorpro|private_ble_device|rfxtrx|teltonika)$/i;
const OWN_RADIO = /^(homematic|hahomematic|enocean|lutron|insteon)/;

/** What says what a sensor is: its integration's own name for it, and its id. */
const names = (id: string, entry?: Partial<Entry> & { unique_id?: unknown; original_name?: unknown }) => [id.slice(id.indexOf(".") + 1), entry?.translation_key, entry?.unique_id, entry?.original_name].filter((x): x is string => typeof x === "string").map((x) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "_"));

/** A sensor's way of telling reception, or null: it tells something else. */
function scale(s: HassEntityState, entry?: Entry): Scale | null {
  const called = names(s.entity_id, entry);
  // (Z-Wave JS also tells the noise on its channels, the less the better)
  if (called.some((n) => NOT_RECEPTION.test(n)) || /noise/.test(entry?.translation_key ?? "")) return null;
  const unit = String(s.attributes.unit_of_measurement ?? "").toLowerCase();
  if (unit === "dbm" && s.attributes.device_class === "signal_strength") return "dbm";
  if (unit === "lqi" || (called.some((n) => LINK.test(n)) && (unit === "" || unit === "%"))) return unit === "%" ? "percent" : "lqi";
  return unit === "%" && called.some((n) => NAMED.test(n)) ? "percent" : null;
}

/**
 * A reading as 0…100, null when it is none. Wi-Fi: −50 dBm and better is 100, −100 dBm 0. Zigbee,
 * Z-Wave and the like get through on less: −65 dBm is 100 there. Link quality is out of 255.
 */
export function quality(value: number, unit: Scale, kind: SignalKind = "wifi"): number | null {
  if (!Number.isFinite(value) || (unit === "dbm" && (value >= 0 || value < -130)) || value > 255) return null;
  const q = unit === "dbm" ? (value + 100) * (kind === "wifi" ? 2 : 100 / 35) : unit === "lqi" ? (value / 255) * 100 : value;
  return Math.round(Math.max(0, Math.min(100, q)));
}

const kindOf = (platform: string | undefined, how: Scale): SignalKind =>
  platform === "zwave_js" ? "zwave" : how === "lqi" || platform === "zha" || platform === "deconz" ? "zigbee" : OWN_RADIO.test(platform ?? "") ? "other" : "wifi";

// ----- devices: one physical device may be several in Home Assistant -----

interface Grouped {
  /** Each device's group: the id of the one that stands for it. */
  of: Map<string, string>;
  members: Map<string, string[]>;
  byName: Map<string, string>;
  byMac: Map<string, string>;
}
const groups = new WeakMap<object, Grouped>();

/**
 * A plug and the router's entry for it are two devices in Home Assistant (each integration has
 * its own): one here, by the network address they share. The one with an area stands for both.
 */
function grouped(hass: Hass): Grouped {
  const devices = hass.devices ?? {};
  const done = groups.get(devices);
  if (done) return done;
  const macs = (id: string) => (devices[id].connections ?? []).filter(([k, mac]) => k === "mac" && !/^(00:){5}00$|^(ff:){5}ff$/i.test(mac)).map(([, mac]) => mac.toLowerCase());
  const byMac = new Map<string, string>();
  const of = new Map<string, string>();
  const root = (id: string): string => (of.get(id) === id || !of.has(id) ? id : root(of.get(id)!));
  for (const id of Object.keys(devices).sort((a, b) => Number(!!devices[b].area_id) - Number(!!devices[a].area_id))) {
    of.set(id, id);
    for (const mac of macs(id)) {
      const other = byMac.get(mac);
      if (other) of.set(root(id), root(other));
      else byMac.set(mac, id);
    }
  }
  const members = new Map<string, string[]>();
  for (const id of of.keys()) {
    of.set(id, root(id));
    members.set(root(id), [...(members.get(root(id)) ?? []), id]);
  }
  for (const [mac, id] of byMac) byMac.set(mac, root(id));
  const byName = new Map(Object.values(devices).flatMap((d) => (d.name ? [[d.name.toLowerCase(), root(d.id)] as const] : [])));
  const result = { of, members, byName, byMac };
  groups.set(devices, result);
  return result;
}

/** The id that stands for a device and what else in Home Assistant is the same one. */
export const sameDevice = (hass: Hass, device: string): string => grouped(hass).of.get(device) ?? device;

const owned = new WeakMap<object, Map<string, string[]>>();

/** Every entity of a physical device (sorted out once per registry). */
function entitiesOf(hass: Hass, device: string): string[] {
  const registry = hass.entities;
  if (!registry) return [];
  let by = owned.get(registry);
  if (!by) {
    owned.set(registry, (by = new Map()));
    for (const e of Object.values(registry)) if (e.device_id) by.set(e.device_id, [...(by.get(e.device_id) ?? []), e.entity_id]);
  }
  return (grouped(hass).members.get(sameDevice(hass, device)) ?? [device]).flatMap((d) => by.get(d) ?? []);
}

// ----- the sensors -----

const found = new WeakMap<object, { at: number; list: { id: string; how: Scale; kind: SignalKind }[] }>();

/** Known by Bluetooth only: a beacon or a thermometer, whatever integration brings it. */
const bluetoothOnly = (hass: Hass, device: string | null | undefined) => {
  const c = (device && hass.devices?.[device]?.connections) || [];
  return c.some(([k]) => k === "bluetooth") && !c.some(([k]) => k === "mac");
};

/** The sensors that tell reception: looked for once a minute (a home has thousands of entities, and states come all the time). */
function sensors(hass: Hass) {
  const registry = hass.entities;
  if (!registry) return [];
  const known = found.get(registry);
  if (known && Date.now() - known.at < 60000) return known.list;
  const list = Object.values(hass.states).flatMap((s) => {
    if (!s.entity_id.startsWith("sensor.")) return [];
    const entry = registry[s.entity_id];
    if (entry?.hidden || OTHER_RADIO.test(entry?.platform ?? "") || bluetoothOnly(hass, entry?.device_id)) return [];
    const how = scale(s, entry);
    return how ? [{ id: s.entity_id, how, kind: kindOf(entry?.platform, how) }] : [];
  });
  // one per device: Zigbee by its link quality, the others by their dBm
  const order = (x: (typeof list)[number]) => (x.kind === "zigbee" ? ["lqi", "percent", "dbm"] : ["dbm", "percent", "lqi"]).indexOf(x.how);
  list.sort((a, b) => order(a) - order(b) || (a.id < b.id ? -1 : 1));
  found.set(registry, { at: Date.now(), list });
  return list;
}

// ----- what routers tell -----

/** The bands as UniFi names its radios. */
const BANDS: Record<string, string> = { ng: "2.4 GHz", na: "5 GHz", "6e": "6 GHz" };

/**
 * What routers tell about the devices on them, in their device trackers: UniFi the access point's
 * MAC and radio, FRITZ!Box the name of the repeater, MikroTik the signal. (UniFi reports no
 * signal of its clients to Home Assistant: that has to come from the devices.)
 */
function network(hass: Hass) {
  const clients = new Map<string, { ap?: string; band?: string; entity: string; dbm?: number }>();
  const aps = new Map<string, AccessPoint>();
  const { byMac, byName } = grouped(hass);
  for (const [id, entry] of Object.entries(hass.entities ?? {})) {
    if (!id.startsWith("device_tracker.") || OTHER_RADIO.test(entry.platform ?? "")) continue;
    const s = hass.states[id];
    if (s?.state !== "home") continue;
    const a = s.attributes;
    const at = a.ap_mac ?? (a.connection_type === "LAN" ? undefined : a.connected_to);
    const dbm = parseFloat(String(a.signal_strength ?? a.rssi ?? ""));
    if (typeof at !== "string" && !(dbm < 0)) continue;
    let key: string | undefined;
    if (typeof at === "string" && at) {
      const device = byMac.get(at.toLowerCase()) ?? byName.get(at.toLowerCase());
      key = device ?? at;
      const d = device ? hass.devices?.[device] : undefined;
      const ap = aps.get(key) ?? { key, name: d?.name_by_user || d?.name || at, ...(device ? { device } : {}), clients: 0 };
      ap.clients++;
      aps.set(key, ap);
    }
    const band = BANDS[String(a.radio ?? "")];
    clients.set(entry.device_id ? sameDevice(hass, entry.device_id) : id, { entity: id, ...(key ? { ap: key } : {}), ...(band ? { band } : {}), ...(dbm < 0 ? { dbm } : {}) });
  }
  // UniFi's own count, where its sensor is on: its trackers are switched off at first, so few are counted
  for (const ap of aps.values()) ap.clients = Math.max(ap.clients, ap.device ? (clientSensor(hass, ap.device) ?? 0) : 0);
  return { clients, aps };
}

/** An access point's own "Clients" sensor (UniFi). */
function clientSensor(hass: Hass, device: string): number | null {
  const id = entitiesOf(hass, device).find((e) => hass.entities?.[e]?.translation_key === "device_clients");
  const n = id ? parseInt(hass.states[id]?.state ?? "", 10) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** How many devices are on an access point, or null when nothing tells. */
export function clientsOf(hass: Hass, device: string): number | null {
  const key = sameDevice(hass, device);
  return accessPoints(hass).find((a) => a.key === key)?.clients ?? clientSensor(hass, key);
}

/** UniFi's words for an access point that is gone (its entities stay available). */
const DOWN = new Set(["disconnected", "heartbeat_missed", "adoption_failed", "inform_error"]);

/** Whether an access point answers: not reported down or away, and something of it available. */
export function apOnline(hass: Hass, device: string): boolean {
  const own = entitiesOf(hass, device).flatMap((id) => hass.states[id] ?? []);
  // (UniFi's own word first: another integration may just not see it)
  const said = own.find((s) => hass.entities?.[s.entity_id]?.translation_key === "device_state" && s.state !== "unavailable" && s.state !== "unknown");
  if (said) return !DOWN.has(said.state);
  if (own.some((s) => s.entity_id.startsWith("device_tracker.") && s.state === "not_home")) return false;
  return !own.length || own.some((s) => s.state !== "unavailable");
}

// ----- Thread -----

/** What a device is in a Thread mesh, as Matter's and HomeKit's sensors say it; null: it lost its network. (Matter's `unassigned`: not on Thread at all, a device on Wi-Fi.) */
const ROLES: Record<string, "router" | "end" | null> = { router: "router", leader: "router", border_router: "router", reed: "end", child: "end", end_device: "end", sleepy_end_device: "end", detached: null };

/** Home Assistant knows no signal of Thread devices, only their part in the mesh and whether they answer. */
function thread(hass: Hass): { id: string; role: "router" | "end" | null }[] {
  return Object.values(hass.entities ?? {}).flatMap((e) => {
    if (e.translation_key !== "thread_routing_role" && e.translation_key !== "thread_status") return [];
    const state = hass.states[e.entity_id]?.state;
    if (state === "unavailable") return [{ id: e.entity_id, role: null }];
    const role = state === undefined ? undefined : ROLES[state];
    return role === undefined ? [] : [{ id: e.entity_id, role }];
  });
}

// ----- the whole -----

const shown = new WeakMap<object, Map<string, number>>();

/**
 * Readings jump about by a few dBm all the time: a device keeps the quality it shows until it
 * changed by five, so the house is drawn again only when something did.
 */
function settled(hass: Hass, id: string, q: number): number {
  const registry = hass.entities ?? hass;
  let last = shown.get(registry);
  if (!last) shown.set(registry, (last = new Map()));
  const was = last.get(id);
  if (was !== undefined && Math.abs(q - was) < 5) return was;
  last.set(id, q);
  return q;
}

const memo = new WeakMap<object, { list: Signal[]; aps: AccessPoint[] }>();

function read(hass: Hass) {
  // (asked for by every room's label: worked out once per change of the states)
  const done = memo.get(hass.states);
  if (done) return done;
  const net = network(hass);
  const out = new Map<string, Signal>();
  const add = (id: string, kind: SignalKind, q: number | null | undefined, role?: "router" | "end") => {
    const entry = hass.entities?.[id];
    const device = entry?.device_id ? sameDevice(hass, entry.device_id) : undefined;
    if (out.has(device ?? id)) return;
    const areaId = entry?.area_id ?? (entry?.device_id ? (hass.devices?.[entry.device_id]?.area_id ?? hass.devices?.[device!]?.area_id) : null) ?? undefined;
    const on = kind === "wifi" ? net.clients.get(device ?? id) : undefined;
    out.set(device ?? id, { entity: id, ...(device ? { device } : {}), ...(areaId ? { areaId } : {}), kind, ...(q === undefined ? {} : { quality: q }), ...(role ? { role } : {}), ...(on?.ap ? { ap: on.ap } : {}), ...(on?.band ? { band: on.band } : {}) });
  };
  const silent: { id: string; kind: SignalKind }[] = [];
  for (const { id, how, kind } of sensors(hass)) {
    const s = hass.states[id];
    if (!s) continue;
    if (s.state === "unavailable") silent.push({ id, kind });
    // (unknown: not heard since a restart, as battery devices often are; it may be fine)
    const q = quality(Number(s.state), how, kind);
    if (q !== null && s.state !== "") add(id, kind, settled(hass, id, q));
  }
  // devices that don't tell it themselves, where their router does
  for (const c of net.clients.values()) if (c.dbm !== undefined) add(c.entity, "wifi", settled(hass, c.entity, quality(c.dbm, "dbm") ?? 0));
  const mesh = thread(hass);
  for (const { id, role } of mesh) if (role) add(id, "thread", undefined, role);
  // silent only when nothing else of the device tells (one of two integrations may be down)
  for (const { id, kind } of [...silent, ...mesh.filter((m) => !m.role).map(({ id }) => ({ id, kind: "thread" as const }))]) add(id, kind, null);
  // the silent, the weak, the good, then those nothing is known of (routers of the mesh first)
  const rank = (s: Signal) => (s.quality === null ? -1 : (s.quality ?? (s.role === "router" ? 101 : 102)));
  const result = {
    list: [...out.values()].sort((a, b) => rank(a) - rank(b)),
    aps: [...net.aps.values()].sort((a, b) => b.clients - a.clients || (a.name < b.name ? -1 : 1)),
  };
  memo.set(hass.states, result);
  return result;
}

/** Every device that tells how well it is received, once each, the weakest first (those that don't answer before all). */
export const signals = (hass: Hass): Signal[] => read(hass).list;

/** The access points and routers with how many devices are on each, where the router's integration tells (UniFi, FRITZ!Box). */
export const accessPoints = (hass: Hass): AccessPoint[] => read(hass).aps;

/** The mean quality of these devices, or null without one. */
export function meanQuality(list: Signal[]): number | null {
  const known = list.flatMap((s) => (typeof s.quality === "number" ? [s.quality] : []));
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

/** Weak or silent: a device to look after. */
export const inTrouble = (s: Signal) => s.quality === null || (s.quality !== undefined && s.quality < WEAK);

/** Whether an entry of HA's full registry is a signal sensor (for those switched off, which have no state). */
export function looksLikeSignal(e: { entity_id: string; platform?: string; translation_key?: string | null; unique_id?: unknown; original_name?: unknown }): boolean {
  if (!e.entity_id.startsWith("sensor.") || OTHER_RADIO.test(e.platform ?? "")) return false;
  // (all a Thread device tells is its part in the mesh)
  if (e.translation_key === "thread_routing_role" || e.translation_key === "thread_status") return true;
  const called = names(e.entity_id, e as Partial<Entry>);
  return !called.some((n) => NOT_RECEPTION.test(n)) && !/noise/.test(e.translation_key ?? "") && called.some((n) => LINK.test(n) || NAMED.test(n));
}

/** The icon for a quality: fuller the better, crossed out when nothing comes. */
export const signalIcon = (q: number | null | undefined) => (q === undefined ? "mdi:signal" : q === null ? "mdi:signal-off" : q >= 60 ? "mdi:signal-cellular-3" : q >= WEAK ? "mdi:signal-cellular-2" : q >= 25 ? "mdi:signal-cellular-1" : "mdi:signal-cellular-outline");
