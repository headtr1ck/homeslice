// The parts of Home Assistant's frontend `hass` object Homeslice relies on, and helpers
// built on HA's own registries. Keep every dependency on HA internals in this file.
import { formatNumber } from "../i18n/localize";

/** An icon by its name (mdi:sofa, or an icon set's own), not a text. */
export const isIcon = (name: string) => /^[a-z0-9-]+:[a-z0-9_-]+$/.test(name);

export interface HassEntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_updated?: string;
  last_changed?: string;
}

export interface Hass {
  /** The theme in use: dark or light. */
  themes?: { darkMode?: boolean };
  locale?: { language: string; number_format?: string };
  states: Record<string, HassEntityState>;
  areas?: Record<string, { area_id: string; name: string; icon?: string | null; floor_id?: string | null; temperature_entity_id?: string | null; humidity_entity_id?: string | null }>;
  floors?: Record<string, { floor_id: string; name: string; level?: number | null }>;
  devices?: Record<string, { id: string; area_id?: string | null; name?: string | null; name_by_user?: string | null; connections?: [string, string][]; entry_type?: string | null }>;
  entities?: Record<string, { entity_id: string; area_id?: string | null; device_id?: string | null; hidden?: boolean; entity_category?: string | null; platform?: string; translation_key?: string | null }>;
  /** Where the home is (for the sun's path). */
  config?: { latitude?: number; longitude?: number; unit_system?: { temperature?: string }; location_name?: string };
  /** HA's own fetch with the user's token (uploads). */
  fetchWithAuth?(path: string, init?: RequestInit): Promise<Response>;
  /** The services Home Assistant offers, by domain. */
  services?: Record<string, Record<string, unknown>>;
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
  connection?: {
    subscribeMessage<T>(callback: (msg: T) => void, msg: Record<string, unknown>): Promise<() => Promise<void> | void>;
  };
  /** With `returnResponse`, resolves to `{ response }` (services that answer). */
  callService(domain: string, service: string, data?: Record<string, unknown>, target?: Record<string, unknown>, notifyOnError?: boolean, returnResponse?: boolean): Promise<unknown>;
  /** HA's REST API with the user's token (calendars' events, as HA's calendar card reads them). */
  callApi?<T>(method: "GET" | "POST", path: string, data?: Record<string, unknown>): Promise<T>;
  /** Who is looking: private parts of the house book are for admins only. */
  user?: { is_admin?: boolean };
  /** HA's own display name of an entity (its device's name and its own, 2025.11 on). */
  formatEntityName?(stateObj: HassEntityState): string;
}

/**
 * An entity's name as Home Assistant shows it: HA's own formatter where there is one (the
 * `friendly_name` attribute is on its way out), else that attribute; undefined if neither.
 */
export function entityName(hass: Pick<Hass, "formatEntityName"> | undefined, s: HassEntityState | undefined): string | undefined {
  if (!s) return undefined;
  if (hass?.formatEntityName) {
    try {
      const name = hass.formatEntityName(s);
      if (name) return name;
    } catch {
      // an older or partial hass: the attribute below
    }
  }
  const friendly = s.attributes.friendly_name;
  return typeof friendly === "string" && friendly ? friendly : undefined;
}

const cache = new WeakMap<object, Map<string, string[]>>();

/** An area, or those of a room whose parts have areas of their own. */
export type AreaIds = string | readonly string[];

/**
 * Entities of a domain that HA assigns to an area (directly or through their device),
 * skipping hidden entities and config/diagnostic ones, like HA's own area views do.
 */
export function areaEntities(hass: Hass, areaId: AreaIds, domain: string): string[] {
  if (typeof areaId !== "string") return [...new Set(areaId.flatMap((a) => areaEntities(hass, a, domain)))];
  const registry = hass.entities;
  if (!registry) return [];
  let byKey = cache.get(registry);
  if (!byKey) cache.set(registry, (byKey = new Map()));
  const key = `${areaId}/${domain}`;
  let ids = byKey.get(key);
  if (!ids) {
    ids = Object.values(registry)
      .filter((e) => e.entity_id.startsWith(`${domain}.`) && !e.hidden && !e.entity_category)
      .filter((e) => (e.area_id ?? (e.device_id ? hass.devices?.[e.device_id]?.area_id : null)) === areaId)
      .map((e) => e.entity_id);
    byKey.set(key, ids);
  }
  return ids;
}

export interface RoomLight {
  rgb: [number, number, number];
  /** 0..1 */
  brightness: number;
  /** What an effect the light runs looks like (see lightEffect); none while it shines steadily. */
  effect?: LightEffect;
}

/** How a light effect is drawn: its colours running round, breathing, flickering like a flame, or flashing. */
export type LightEffect = "rainbow" | "pulse" | "flicker" | "strobe";

// Effect names differ with every make (WLED's "Breathe", Hue's "candle", ZHA's "colorloop",
// Yeelight's "Candle Flicker"): matched by what they say. Unknown ones shine steadily.
const EFFECTS: [RegExp, LightEffect][] = [
  [/strobe|blink|flash|police|alarm|lightning/i, "strobe"],
  [/candle|fire|flame|flicker|sparkle|glisten|twinkle|fireplace/i, "flicker"],
  [/breath|pulse|fade|heartbeat|wave|sunrise|sunset|glow/i, "pulse"],
  [/rainbow|colou?r ?loop|prism|disco|party|cycle|palette|aurora|chase|theater|firework|random|multi|rgb/i, "rainbow"],
];

/** How a light's effect (HA's `effect` attribute) is drawn; undefined for none, a solid colour or one not known. */
export function lightEffect(name: unknown): LightEffect | undefined {
  if (typeof name !== "string" || /^(none|off|solid|static|stop|no effect)$/i.test(name.trim())) return undefined;
  return EFFECTS.find(([re]) => re.test(name))?.[1];
}

/** Combined state of an area's lights: null when all are off. */
export function areaLight(hass: Hass, areaId: string): RoomLight | null {
  return lightsLook(hass, areaEntities(hass, areaId, "light"));
}

/** Combined state of some lights (one or more): null when all are off. */
export function lightsLook(hass: Hass, entities: string[]): RoomLight | null {
  const on = entities
    .map((id) => hass.states[id])
    .filter((s) => s?.state === "on");
  if (!on.length) return null;
  const rgb: [number, number, number] = [0, 0, 0];
  let brightness = 0;
  for (const s of on) {
    const c = (s.attributes.rgb_color as [number, number, number] | undefined) ?? [255, 196, 128];
    for (let i = 0; i < 3; i++) rgb[i] += c[i] / on.length;
    brightness = Math.max(brightness, ((s.attributes.brightness as number | undefined) ?? 255) / 255);
  }
  // several lights: the first one running an effect shows it
  const effect = on.map((s) => lightEffect(s.attributes.effect)).find((e) => e);
  return effect ? { rgb, brightness, effect } : { rgb, brightness };
}

/** How far a cover is open, 0..1; null when unknown or unavailable. */
export function coverOpen(hass: Hass, entityId: string, inverted = false): number | null {
  const s = hass.states[entityId];
  if (!s || s.state === "unavailable" || s.state === "unknown") return null;
  const position = s.attributes.current_position;
  const open = typeof position === "number" ? Math.min(1, Math.max(0, position / 100)) : s.state === "closed" ? 0 : 1;
  // a cover that reports the other way round
  return inverted ? 1 - open : open;
}

/** States of a contact that mean open (a binary sensor's on, a sensor's or a motorised window's own words). */
const OPEN_STATES = ["on", "open", "opening", "closing", "tilted", "tilt"];

/** Whether a door/window contact reports open (or tilted): a binary sensor, a sensor with states, a motorised window's cover. */
export function contactOpen(hass: Hass, entityId: string): boolean {
  const s = hass.states[entityId];
  if (!s) return false;
  if (entityId.startsWith("cover.")) return (coverOpen(hass, entityId) ?? 0) > 0 || tiltOf(s) > 0;
  return OPEN_STATES.includes(String(s.state).toLowerCase());
}

/** A cover's tilt, 0..1 (0 when it has none). */
const tiltOf = (s: HassEntityState) => (typeof s.attributes.current_tilt_position === "number" ? Math.max(0, Math.min(1, s.attributes.current_tilt_position / 100)) : 0);

/** How a window is open: closed, tilted (in at the top) or open (swung open). */
export type WindowState = "closed" | "tilted" | "open";

/**
 * A window's state from its contact and tilt sensor: `known` when tilted can be told from
 * open (a tilt sensor, a sensor saying `tilted`, a motorised window reporting its tilt), else
 * an open contact is just open. `amount`: how far a motorised window is open (0..1).
 */
export function windowState(hass: Hass, contact?: string, tilt?: string): { state: WindowState; known: boolean; amount?: number } {
  const c = contact ? hass.states[contact] : undefined;
  const tilted = tilt ? OPEN_STATES.includes(String(hass.states[tilt]?.state ?? "").toLowerCase()) : false;
  if (contact?.startsWith("cover.") && c) {
    // a motorised window: open as far as its position says, tilted while only its tilt is
    const open = coverOpen(hass, contact) ?? 0;
    const t = tiltOf(c);
    const hasTilt = typeof c.attributes.current_tilt_position === "number";
    if (t > 0 && (open === 0 || c.attributes.current_position === undefined)) return { state: "tilted", known: true, amount: t };
    if (tilted && open === 0) return { state: "tilted", known: true };
    return open > 0 ? { state: "open", known: hasTilt || !!tilt, amount: open } : { state: "closed", known: hasTilt || !!tilt };
  }
  const word = String(c?.state ?? "").toLowerCase();
  // a sensor that says it itself (open, tilted, closed)
  if (word === "tilted" || word === "tilt") return { state: "tilted", known: true };
  const said = !!c && ["open", "closed"].includes(word) && c.entity_id.startsWith("sensor.");
  const open = contact ? contactOpen(hass, contact) : false;
  // tilted wins: many windows report their contact open while tilted
  if (tilted) return { state: "tilted", known: true };
  return { state: open ? "open" : "closed", known: !!tilt || said };
}

/** A room as far as its readings go: its area, and the sensors the house names for it (null: nothing measures that). */
export interface Measured {
  areaId?: string;
  sensors?: Partial<Record<string, string | null>>;
}

/** The sensor for a reading when the house names none: the one chosen in the area's settings in HA, else the area's first. */
export function areaSensor(hass: Hass, areaId: string | undefined, kind: string): string | undefined {
  if (!areaId) return undefined;
  const area = hass.areas?.[areaId];
  const chosen = kind === "temperature" ? area?.temperature_entity_id : kind === "humidity" ? area?.humidity_entity_id : undefined;
  return chosen ?? areaEntities(hass, areaId, "sensor").find((e) => hass.states[e]?.attributes.device_class === kind);
}

/** Whether something measures this in the room, also while it has no value. */
export const measures = (hass: Hass, room: Measured, kind: string) =>
  room.sensors?.[kind] !== null && (!!room.sensors?.[kind] || !!areaSensor(hass, room.areaId, kind) || (!!room.areaId && climateMeasure(hass, room.areaId, kind) !== null));

/** Without a sensor: what a thermostat or AC of the area measures (temperature, humidity). */
function climateMeasure(hass: Hass, areaId: string, deviceClass: string): number | null {
  const attribute = deviceClass === "temperature" ? "current_temperature" : deviceClass === "humidity" ? "current_humidity" : null;
  if (!attribute) return null;
  for (const id of areaEntities(hass, areaId, "climate")) {
    const v = hass.states[id]?.attributes[attribute];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

/** What a room measures of a kind (temperature, humidity, carbon_dioxide…) and its unit, or null. */
function measure(hass: Hass, room: Measured, kind: string): { value: number; unit: string } | null {
  const named = room.sensors?.[kind];
  if (named === null) return null;
  const s = hass.states[named ?? areaSensor(hass, room.areaId, kind) ?? ""];
  if (s && Number.isFinite(Number(s.state))) return { value: Number(s.state), unit: (s.attributes.unit_of_measurement as string | undefined) ?? "" };
  const value = named || !room.areaId ? null : climateMeasure(hass, room.areaId, kind);
  return value === null ? null : { value, unit: kind === "humidity" ? "%" : (hass.config?.unit_system?.temperature ?? "°C") };
}

/** A room's reading of a sensor kind, or null. */
export const roomReading = (hass: Hass, room: Measured, kind: string): number | null => measure(hass, room, kind)?.value ?? null;

/** Grams of water in a cubic metre of air at this temperature (°C) and relative humidity (%). */
export function absoluteHumidity(t: number, rh: number) {
  return (6.112 * Math.exp((17.67 * t) / (t + 243.5)) * rh * 2.1674) / (273.15 + t);
}

/**
 * A room's climate hint: `mould` from 70 % humidity on, `air` from 60 % when airing helps
 * (the outside air holds less water; unknown outside: always), else null.
 */
export function climateHint(hass: Hass, room: Measured, outside: { temperature: number; humidity: number } | null): "mould" | "air" | null {
  const rh = roomReading(hass, room, "humidity");
  if (rh === null || rh < 60) return null;
  if (rh >= 70) return "mould";
  const t = roomReading(hass, room, "temperature") ?? 20;
  if (outside && absoluteHumidity(outside.temperature, outside.humidity) > absoluteHumidity(t, rh) * 0.9) return null;
  return "air";
}

/** Readings a room's label can show, with their decimals. */
export const VALUE_KINDS: Record<string, number> = { temperature: 1, humidity: 0, carbon_dioxide: 0, pm25: 0, volatile_organic_compounds: 0 };

export type Steps = { value: number; color: string | null }[];

export interface AreaValue {
  kind: string;
  text: string;
  /** Its step colour (null: comfortable). */
  color: string | null;
  icon?: string;
}

/** A room's readings of these kinds, written with their units and coloured by the steps. */
export function roomValues(hass: Hass, room: Measured, kinds: string[], steps: Record<string, Steps> = HEATMAP_STEPS): AreaValue[] {
  return kinds.flatMap((kind) => {
    const m = measure(hass, room, kind);
    if (!m) return [];
    const text = `${formatNumber(hass.locale, m.value, VALUE_KINDS[kind] ?? 0)}${m.unit === "%" ? "" : " "}${m.unit}`.trim();
    return [{ kind, text, color: steps[kind] ? stepColor(m.value, steps[kind]) : null }];
  });
}

/** What a room's thermostats do now (null: it has none); one heating is enough. */
export function roomHeating(hass: Hass, areaId: AreaIds | undefined): "heating" | "cooling" | "idle" | "unavailable" | null {
  const all = areaId ? areaEntities(hass, areaId, "climate").flatMap((e) => hass.states[e] ?? []) : [];
  if (!all.length) return null;
  const there = all.filter((s) => s.state !== "unavailable" && s.state !== "unknown");
  if (!there.length) return "unavailable";
  const does = there.map((s) => {
    const { hvac_action: action, current_temperature: now, temperature: target } = s.attributes;
    if (typeof action === "string") return action === "preheating" ? "heating" : action;
    // (one that doesn't say: set to heat, and it isn't as warm yet)
    return s.state === "heat" && typeof now === "number" && typeof target === "number" && now < target ? "heating" : "idle";
  });
  return does.includes("heating") ? "heating" : does.includes("cooling") ? "cooling" : "idle";
}

/** What rooms can be coloured by ("": nothing). */
export const HEATMAPS = ["", "temperature", "humidity", "carbon_dioxide", "pm25", "signal"] as const;

/** Colour steps per reading: below the first value its colour, from each value on the next. */
export const HEATMAP_STEPS: Record<string, Steps> = {
  temperature: [
    { value: -Infinity, color: "#3d7be0" },
    { value: 18, color: "#6fb7e8" },
    { value: 20, color: null },
    { value: 24, color: "#f0a33c" },
    { value: 27, color: "#e8483c" },
  ],
  humidity: [
    { value: -Infinity, color: "#e0b13d" },
    { value: 35, color: null },
    { value: 60, color: "#3d9be0" },
    { value: 70, color: "#3d5be0" },
  ],
  carbon_dioxide: [
    { value: -Infinity, color: null },
    { value: 1000, color: "#f0a33c" },
    { value: 1500, color: "#e8483c" },
  ],
  // how well devices are received, 0–100 (see ha/signal.ts); good is green, no tint: nothing known
  signal: [
    { value: -Infinity, color: "#e8483c" },
    { value: 25, color: "#f0a33c" },
    { value: 40, color: "#e3cf4a" },
    { value: 60, color: "#58b368" },
  ],
  // µg/m³, around the WHO's daily guideline
  pm25: [
    { value: -Infinity, color: null },
    { value: 25, color: "#f0a33c" },
    { value: 50, color: "#e8483c" },
  ],
};

/** The colour of a reading in steps (null: comfortable, no tint). */
export function stepColor(value: number, steps: Steps): string | null {
  let color: string | null = null;
  for (const s of steps) if (value >= s.value) color = s.color;
  return color;
}

const hexRgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/**
 * A step colour that shades into the next around each step (over a third of the gap to
 * its neighbours), as [r, g, b, alpha 0…1]; comfortable (null) is see-through.
 */
export function stepBlend(value: number, steps: Steps): [number, number, number, number] {
  const rgba = (c: string | null): [number, number, number, number] => (c ? [...(hexRgb(c) as [number, number, number]), 1] : [0, 0, 0, 0]);
  for (let k = 1; k < steps.length; k++) {
    const at = steps[k].value;
    const gaps = [at - steps[k - 1].value, (steps[k + 1]?.value ?? Infinity) - at].filter(Number.isFinite);
    const half = gaps.length ? Math.min(...gaps) / 3 : 1;
    if (value < at - half || value > at + half) continue;
    const t = (value - (at - half)) / (2 * half);
    const [a, b] = [rgba(steps[k - 1].color), rgba(steps[k].color)];
    // into or out of see-through: keep the colour, fade only its strength
    const from = a[3] ? a : ([b[0], b[1], b[2], 0] as const);
    const to = b[3] ? b : ([a[0], a[1], a[2], 0] as const);
    return [0, 1, 2, 3].map((i) => from[i] + (to[i] - from[i]) * t) as [number, number, number, number];
  }
  return rgba(stepColor(value, steps));
}

/**
 * How bright a room looks from its lux reading, 0 (dark) … 1 (daylight, 300 lx and
 * more), on a log scale as eyes see it.
 */
export function daylight(lux: number): number {
  return Math.max(0, Math.min(1, Math.log10(Math.max(0, lux) + 1) / Math.log10(301)));
}

export interface PopupSection {
  title: "lights" | "covers" | "climate" | "media" | "cameras" | "scenes" | "devices" | "sensors";
  cards: Record<string, unknown>[];
}

/**
 * Standard HA cards for everything in an area, grouped like HA's own area views.
 * `extra` adds entities placed in the room that may not belong to its area, such as the
 * blinds and contacts of its windows or an awning.
 */
/** Sensors worth a tile in a room's popup. */
const SENSOR_CLASSES = ["temperature", "humidity", "carbon_dioxide", "pm25", "volatile_organic_compounds", "illuminance", "power"];
const BINARY_CLASSES = ["door", "window", "garage_door", "opening", "motion", "occupancy", "presence", "moisture", "smoke", "gas", "carbon_monoxide"];

/**
 * The controls of a cover's tile: open and close, and its tilt where it has one (a slider
 * when it can be set, else buttons), from what the cover says it supports.
 */
export function coverFeatures(hass: Hass, entityId: string): Record<string, unknown>[] {
  const f = Number(hass.states[entityId]?.attributes.supported_features ?? 0);
  // HA's CoverEntityFeature: OPEN_TILT 16, CLOSE_TILT 32, SET_TILT_POSITION 128
  const tilt = f & 128 ? [{ type: "cover-tilt-position" }] : f & (16 | 32) ? [{ type: "cover-tilt" }] : [];
  // a motorised window: how far it opens (SET_POSITION 4)
  const position = f & 4 && hass.states[entityId]?.attributes.device_class === "window" ? [{ type: "cover-position" }] : [];
  return [{ type: "cover-open-close" }, ...position, ...tilt];
}

/**
 * The controls of a lock's tile: lock and unlock, and opening the door (unlatching it, with
 * Home Assistant's own "really open?" step) where the lock can (LockEntityFeature.OPEN 1).
 */
export function lockFeatures(hass: Hass, entityId: string): Record<string, unknown>[] {
  return [{ type: "lock-commands" }, ...(lockOpens(hass, entityId) ? [{ type: "lock-open-door" }] : [])];
}

/** Whether a lock can open the door as well as unlock it (a Nuki's or a Bosch's latch). */
export function lockOpens(hass: Hass, entityId: string): boolean {
  return entityId.startsWith("lock.") && (Number(hass.states[entityId]?.attributes.supported_features ?? 0) & 1) === 1;
}

export function areaPopup(hass: Hass, areaId: AreaIds | undefined, extra: string[] = []): PopupSection[] {
  const ids = (domain: string) => {
    const own = areaId ? areaEntities(hass, areaId, domain) : [];
    const more = extra.filter((e) => e.startsWith(`${domain}.`) && !own.includes(e) && hass.states[e]);
    return [...own, ...new Set(more)];
  };
  const deviceClass = (id: string) => hass.states[id]?.attributes.device_class as string | undefined;
  const tile = (entity: string, features?: Record<string, unknown>[]) => ({ type: "tile", entity, ...(features ? { features } : {}) });
  const sections: PopupSection[] = [
    { title: "lights", cards: ids("light").map((e) => tile(e, [{ type: "light-brightness" }])) },
    { title: "covers", cards: ids("cover").map((e) => tile(e, coverFeatures(hass, e))) },
    { title: "climate", cards: ids("climate").map((entity) => ({ type: "thermostat", entity })) },
    { title: "media", cards: ids("media_player").map((entity) => ({ type: "media-control", entity })) },
    { title: "cameras", cards: ids("camera").map((entity) => ({ type: "picture-entity", entity, camera_view: "auto", show_name: false, show_state: false })) },
    { title: "scenes", cards: ["scene", "script"].flatMap(ids).map((e) => tile(e)) },
    { title: "devices", cards: ["switch", "fan", "humidifier", "water_heater", "valve", "vacuum", "lawn_mower", "lock"].flatMap(ids).map((e) => tile(e, e.startsWith("lock.") ? lockFeatures(hass, e) : undefined)) },
    {
      title: "sensors",
      cards: [
        ...ids("sensor").filter((e) => SENSOR_CLASSES.includes(deviceClass(e) ?? "")),
        ...ids("binary_sensor").filter((e) => BINARY_CLASSES.includes(deviceClass(e) ?? "")),
      ].map((e) => tile(e)),
    },
  ];
  return sections.filter((s) => s.cards.length);
}

/** Binary sensors that mean someone is in a room. */
const PRESENCE = ["motion", "occupancy", "presence"];
/** Binary sensors that call for attention, with their icons. */
const ALERTS: Record<string, string> = { alarm: "mdi:alarm-light", rain_tilted: "mdi:weather-pouring", air: "mdi:window-open-variant", mould: "mdi:water-percent-alert", rain: "mdi:weather-pouring", moisture: "mdi:water-alert", smoke: "mdi:smoke-detector-alert", gas: "mdi:gas-cylinder", carbon_monoxide: "mdi:molecule-co" };

export interface AreaSensors {
  /** A motion, occupancy or presence sensor of the area is on. */
  presence: boolean;
  /** Leak, smoke, gas or CO sensors of the area that are on: their device classes. */
  alerts: string[];
}

/** What the area's motion, presence and alarm sensors say. */
export function areaSensors(hass: Hass, areaId: string): AreaSensors {
  let presence = false;
  const alerts: string[] = [];
  for (const id of areaEntities(hass, areaId, "binary_sensor")) {
    const s = hass.states[id];
    if (s?.state !== "on") continue;
    const dc = String(s.attributes.device_class ?? "");
    if (PRESENCE.includes(dc)) presence = true;
    else if (dc in ALERTS && !alerts.includes(dc)) alerts.push(dc);
  }
  return { presence, alerts };
}

/** Alerts that are notes (a hint, an open window in the rain): no red room, no flying to them. */
export const SOFT_ALERTS = ["rain", "rain_tilted", "air", "mould"];
export const hardAlerts = (alerts: string[]) => alerts.filter((a) => !SOFT_ALERTS.includes(a));

/** Some alarm panel is going off. */
export const alarmTriggered = (hass: Hass) => Object.values(hass.states).some((s) => s.entity_id.startsWith("alarm_control_panel.") && s.state === "triggered");

/** The icon for an alert's device class. */
export const alertIcon = (deviceClass: string) => ALERTS[deviceClass] ?? "mdi:alert";
