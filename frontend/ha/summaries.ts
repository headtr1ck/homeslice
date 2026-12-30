// Summaries: entities gathered into badges in the style of Home Assistant's own (a pill
// with the icon in its state colour, a small name above the state), placed on the card
// where the house leaves room. The card draws them and handles taps; this file decides
// what they say.
import { areaEntities, coverOpen, entityName, type Hass, type HassEntityState, type AreaIds } from "./hass";

/** One group of badges on the card (`summaries:` in the card's config). */
export interface SummaryConfig {
  /** An entity type (domain), e.g. `light`: the house's entities of that type. */
  type?: string;
  /** Own entities instead of (or narrowing) the type's. */
  entities?: string[];
  /** `rooms`: a badge per room (default for lights); `entities`: a badge per entity (default otherwise); `count`: one badge, "3 on". */
  show?: "rooms" | "entities" | "count";
  /** `badges`: icon, name and state (default); `icons`: the icon only, the rest on hover. */
  style?: "badges" | "icons";
  /** `row` (default) or `column`. */
  direction?: "row" | "column";
  /** Over the house, from the card's edges (CSS lengths or percentages). Without any: in a strip below the house. */
  top?: string;
  left?: string;
  right?: string;
  bottom?: string;
  /** Only on these floors (level ids; `overview` for the whole house). */
  levels?: string[];
  /** Which rooms it counts: `floor` (default): those of the floor shown, or the whole house in the overview;
   *  `house`: always the whole house (the rooms the card shows), so its badges stay while the camera changes floors. */
  scope?: "floor" | "house";
  /** The count badge's name (default: the type's, "Lights"). */
  name?: string;
  /** The count badge's icon (default: the type's). */
  icon?: string;
}

/** A room as the summaries see it: its lights (placed lamps too) and its area. */
export interface SummaryRoom {
  key: string;
  name: string;
  areaId?: AreaIds;
  lights: string[];
}

export interface SummaryBadge {
  key: string;
  icon: string;
  name: string;
  /** The state in words, for the tooltip and screen readers. */
  state: string;
  /** Whether the badge shows the state too: only when it says more than the icon (a count, a reading), not on or off. */
  showState: boolean;
  /** The icon's colour: the type's colour while active (on, open, unlocked), grey otherwise. */
  color: string;
  active: boolean;
  /** What a tap works on. */
  entities: string[];
  /** The room a per-room badge stands for (its key). */
  room?: string;
}

/** The texts a summary needs, in the user's language. */
export interface SummaryTexts {
  on: string;
  off: string;
  /** `{count} on` and friends, by the word that fits the type. */
  count(word: Word, count: number): string;
  /** "All off", "All closed", "All locked". */
  none(word: Word): string;
  /** The type's name for a count badge ("Lights"); undefined for types without one. */
  typeName(domain: string): string | undefined;
  /** HA's own way of showing a state ("On", "21.5 °C"), where it has one. */
  formatState(state: HassEntityState): string;
}

export type Word = "on" | "open" | "unlocked";

const INACTIVE = "var(--state-inactive-color, var(--disabled-text-color, #9e9e9e))";
// Home Assistant's own state colours, with its palette as the fallback
const ACTIVE: Record<string, string> = {
  light: "var(--state-light-active-color, var(--amber-color, #ffc107))",
  switch: "var(--state-switch-active-color, var(--amber-color, #ffc107))",
  input_boolean: "var(--state-input_boolean-active-color, var(--amber-color, #ffc107))",
  fan: "var(--state-fan-active-color, var(--cyan-color, #00bcd4))",
  cover: "var(--state-cover-active-color, var(--purple-color, #926bc7))",
  binary_sensor: "var(--state-binary_sensor-active-color, var(--amber-color, #ffc107))",
  media_player: "var(--state-media_player-active-color, var(--light-blue-color, #03a9f4))",
  lock: "var(--state-lock-unlocked-color, var(--red-color, #f44336))",
};
const LOCKED = "var(--state-lock-locked-color, var(--green-color, #4caf50))";
// a reading has no on or off: HA draws its icon in the plain icon colour
const READING = "var(--state-icon-color, #44739e)";
// a thermostat by what it does, as Home Assistant colours it
const CLIMATE: Record<string, string> = {
  heat: "var(--state-climate-heat-color, var(--orange-color, #ff9800))",
  cool: "var(--state-climate-cool-color, var(--blue-color, #2196f3))",
  heat_cool: "var(--state-climate-heat_cool-color, var(--amber-color, #ffc107))",
  auto: "var(--state-climate-auto-color, var(--green-color, #4caf50))",
  dry: "var(--state-climate-dry-color, var(--orange-color, #ff9800))",
  fan_only: "var(--state-climate-fan_only-color, var(--cyan-color, #00bcd4))",
};
/** Types that report a reading rather than a state that is on or off. */
const READINGS = new Set(["sensor", "number", "input_number", "weather", "counter"]);
const OPENINGS = new Set(["door", "window", "opening", "garage_door"]);
const MISSING = new Set(["unavailable", "unknown"]);

const domainOf = (entity: string) => entity.slice(0, entity.indexOf("."));
/** Types whose icon already says their state (on or off, open or closed, locked or not). */
const TWO_STATE = new Set(["light", "switch", "fan", "input_boolean", "cover", "lock", "binary_sensor", "media_player"]);

/** Whether an entity counts as active: on, open, unlocked, playing. */
export function isActive(hass: Hass, entity: string): boolean {
  const s = hass.states[entity];
  if (!s || MISSING.has(s.state)) return false;
  switch (domainOf(entity)) {
    case "cover":
      return (coverOpen(hass, entity) ?? 0) > 0;
    case "lock":
      return s.state !== "locked";
    case "media_player":
      return s.state === "playing" || s.state === "on";
    case "light":
    case "switch":
    case "fan":
    case "input_boolean":
    case "binary_sensor":
      return s.state === "on";
    case "climate":
      return s.state !== "off";
    default:
      if (READINGS.has(domainOf(entity))) return false;
      return !["off", "closed", "locked", "idle", "standby", "docked"].includes(s.state);
  }
}

/** The word for "active" that fits these entities: door contacts are open, locks unlocked. */
export function wordFor(hass: Hass, entities: string[]): Word {
  const domains = new Set(entities.map(domainOf));
  if (domains.size === 1 && domains.has("lock")) return "unlocked";
  const opening = (e: string) => domainOf(e) === "cover" || (domainOf(e) === "binary_sensor" && OPENINGS.has(String(hass.states[e]?.attributes.device_class)));
  return entities.length && entities.every(opening) ? "open" : "on";
}

/** The icon Home Assistant would show for an entity in this state (its own icon if set). */
export function stateIcon(hass: Hass, entity: string, active = isActive(hass, entity)): string {
  const s = hass.states[entity];
  const own = s?.attributes.icon as string | undefined;
  if (own) return own;
  const dc = String(s?.attributes.device_class ?? "");
  switch (domainOf(entity)) {
    case "light":
      return active ? "mdi:lightbulb" : "mdi:lightbulb-outline";
    case "switch":
    case "input_boolean":
      return active ? "mdi:toggle-switch-variant" : "mdi:toggle-switch-variant-off";
    case "fan":
      return active ? "mdi:fan" : "mdi:fan-off";
    case "lock":
      return s?.state === "jammed" ? "mdi:lock-alert" : active ? "mdi:lock-open-variant" : "mdi:lock";
    case "cover":
      if (dc === "garage") return active ? "mdi:garage-open" : "mdi:garage";
      if (dc === "curtain") return active ? "mdi:curtains" : "mdi:curtains-closed";
      if (dc === "blind") return active ? "mdi:blinds-horizontal" : "mdi:blinds-horizontal-closed";
      return active ? "mdi:window-shutter-open" : "mdi:window-shutter";
    case "binary_sensor":
      if (dc === "door") return active ? "mdi:door-open" : "mdi:door-closed";
      if (dc === "window") return active ? "mdi:window-open-variant" : "mdi:window-closed-variant";
      if (dc === "garage_door") return active ? "mdi:garage-open" : "mdi:garage";
      if (dc === "motion" || dc === "occupancy" || dc === "presence") return active ? "mdi:motion-sensor" : "mdi:motion-sensor-off";
      if (dc === "moisture") return active ? "mdi:water-alert" : "mdi:water-off";
      return active ? "mdi:checkbox-marked-circle" : "mdi:radiobox-blank";
    case "media_player":
      return dc === "tv" ? (active ? "mdi:television-play" : "mdi:television") : active ? "mdi:speaker-play" : "mdi:speaker";
    case "climate":
      return "mdi:thermostat";
    case "sensor":
      return dc === "temperature" ? "mdi:thermometer" : dc === "humidity" ? "mdi:water-percent" : "mdi:eye";
    default:
      return "mdi:circle-outline";
  }
}

/** The icon's colour for an entity, or for several (active if any is). */
export function stateColor(hass: Hass, entities: string[]): string {
  const active = entities.filter((e) => isActive(hass, e));
  if (active.length) {
    const first = active[0];
    if (domainOf(first) === "climate") return CLIMATE[hass.states[first].state] ?? CLIMATE.heat_cool;
    return ACTIVE[domainOf(first)] ?? "var(--state-active-color, var(--amber-color, #ffc107))";
  }
  if (entities.length && entities.every((e) => READINGS.has(domainOf(e)))) return READING;
  // a locked lock is green in Home Assistant, not grey
  if (entities.length && entities.every((e) => domainOf(e) === "lock" && hass.states[e]?.state === "locked")) return LOCKED;
  return INACTIVE;
}

/** The brightest light's brightness in percent, or null if none is on. */
function brightness(hass: Hass, lights: string[]): number | null {
  const on = lights.map((l) => hass.states[l]).filter((s) => s?.state === "on");
  if (!on.length) return null;
  return Math.max(...on.map((s) => Math.round((((s.attributes.brightness as number | undefined) ?? 255) / 255) * 100)));
}

/** A group's state in words: "60 %" or "Off" for lights, else "2 open", "All locked". */
function groupState(hass: Hass, entities: string[], texts: SummaryTexts): string {
  if (entities.every((e) => domainOf(e) === "light")) {
    const pct = brightness(hass, entities);
    return pct === null ? texts.off : `${pct} %`;
  }
  const word = wordFor(hass, entities);
  const n = entities.filter((e) => isActive(hass, e)).length;
  return n ? texts.count(word, n) : texts.none(word);
}

/** The entities a summary is about in a room: its lights, or its area's entities of the type. */
function roomEntities(hass: Hass, cfg: SummaryConfig, room: SummaryRoom): string[] {
  const own = cfg.entities?.length ? new Set(cfg.entities) : null;
  const type = cfg.type ?? (cfg.entities?.length ? domainOf(cfg.entities[0]) : "light");
  const list = type === "light" ? room.lights : room.areaId ? areaEntities(hass, room.areaId, type) : [];
  return own ? list.filter((e) => own.has(e)) : list;
}

/** The badges of one summary, for the rooms on show (the focused floor's, or all). */
export function summaryBadges(hass: Hass, cfg: SummaryConfig, rooms: SummaryRoom[], texts: SummaryTexts): SummaryBadge[] {
  const type = cfg.type ?? (cfg.entities?.length ? domainOf(cfg.entities[0]) : "light");
  const show = cfg.show ?? (type === "light" ? "rooms" : "entities");
  if (show === "rooms") {
    return rooms.flatMap((room) => {
      const entities = roomEntities(hass, cfg, room);
      if (!entities.length) return [];
      const active = entities.some((e) => isActive(hass, e));
      // a room's lights, or its one lock or contact: the icon says it; several sensors: how many
      const showState = !entities.every((e) => domainOf(e) === "light") && entities.length > 1;
      return [{ key: room.key, icon: stateIcon(hass, entities[0], active), name: room.name, state: groupState(hass, entities, texts), showState, color: stateColor(hass, entities), active, entities, room: room.key }];
    });
  }
  // own entities stand as they are; a type gathers the rooms' (each once, in room order)
  const entities = cfg.entities?.length && !cfg.type ? cfg.entities.filter((e) => hass.states[e]) : [...new Set(rooms.flatMap((room) => roomEntities(hass, cfg, room)))];
  if (show === "count") {
    if (!entities.length) return [];
    const active = entities.some((e) => isActive(hass, e));
    return [{ key: `count:${type}`, icon: cfg.icon ?? stateIcon(hass, entities[0], active), name: cfg.name ?? texts.typeName(type) ?? type, state: groupState(hass, entities, texts), showState: true, color: stateColor(hass, entities), active, entities }];
  }
  return entities.map((e) => {
    const s = hass.states[e];
    const active = isActive(hass, e);
    return { key: e, icon: stateIcon(hass, e, active), name: entityName(hass, s) ?? e, state: s ? texts.formatState(s) : "", showState: !TWO_STATE.has(domainOf(e)), color: stateColor(hass, [e]), active, entities: [e] };
  });
}

/** Whether a summary is shown on this floor (`overview` for the whole house). */
export const summaryShown = (cfg: SummaryConfig, level: string | null) => !cfg.levels?.length || cfg.levels.includes(level ?? "overview");

/** Whether a summary sits over the house (any edge given) rather than in the strip below it. */
export const summaryOver = (cfg: SummaryConfig) => [cfg.top, cfg.left, cfg.right, cfg.bottom].some((v) => v !== undefined);
