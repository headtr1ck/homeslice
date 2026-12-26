// "Everything off": the lights, fans and media of the house (or a floor) that are on, switched
// off in one go, and what puts each back as it was, for the undo that follows. The same for
// the blinds: all opened or closed, and back.
import { coverOpen, type Hass } from "./hass";

export interface ServiceCall {
  domain: string;
  service: string;
  data: Record<string, unknown>;
  entity_id: string[];
}

export interface AllOff {
  /** The entities switched off. */
  entities: string[];
  /** The calls that switch them off, one per domain and service. */
  off: ServiceCall[];
  /** The calls that bring each back: its brightness and colour, its fan speed, its music. */
  undo: ServiceCall[];
}

/** Colour modes whose colour comes back as RGB (HA turns it into the light's own). */
const COLOURED = ["rgb", "rgbw", "rgbww", "hs", "xy"];
/** Media players that are on in some way: switched off, or paused if they can't be. */
const MEDIA_ON = ["on", "playing", "paused", "idle", "buffering"];

/**
 * What switching these entities off means: lights, fans and switches (lamps on a relay) that
 * are on, media players that play or stand on. A media player that can't be switched off
 * (MediaPlayerEntityFeature.TURN_OFF 256) is paused instead. Anything else is left alone, so
 * a fridge's plug never goes off by this.
 */
export function allOff(hass: Hass, entities: string[]): AllOff {
  const off = new Map<string, ServiceCall>();
  const undo: ServiceCall[] = [];
  const done: string[] = [];
  const call = (domain: string, service: string, entity: string) => {
    const key = `${domain}.${service}`;
    const c = off.get(key) ?? { domain, service, data: {}, entity_id: [] };
    c.entity_id.push(entity);
    off.set(key, c);
  };
  for (const entity of new Set(entities)) {
    const s = hass.states[entity];
    if (!s) continue;
    const domain = entity.split(".")[0];
    const a = s.attributes;
    if (domain === "light" && s.state === "on") {
      call("light", "turn_off", entity);
      // as it was: brightness, and its colour or white
      const mode = String(a.color_mode ?? "");
      const data: Record<string, unknown> = {};
      if (mode !== "onoff" && typeof a.brightness === "number") data.brightness = a.brightness;
      if (mode === "color_temp" && typeof a.color_temp_kelvin === "number") data.color_temp_kelvin = a.color_temp_kelvin;
      else if (COLOURED.includes(mode) && Array.isArray(a.rgb_color)) data.rgb_color = a.rgb_color;
      undo.push({ domain: "light", service: "turn_on", data, entity_id: [entity] });
    } else if (domain === "fan" && s.state === "on") {
      call("fan", "turn_off", entity);
      undo.push({ domain: "fan", service: "turn_on", data: typeof a.percentage === "number" && a.percentage > 0 ? { percentage: a.percentage } : {}, entity_id: [entity] });
    } else if ((domain === "switch" || domain === "input_boolean") && s.state === "on") {
      call(domain, "turn_off", entity);
      undo.push({ domain, service: "turn_on", data: {}, entity_id: [entity] });
    } else if (domain === "media_player" && MEDIA_ON.includes(s.state)) {
      const turnsOff = (Number(a.supported_features ?? 0) & 256) === 256;
      if (turnsOff) {
        call("media_player", "turn_off", entity);
        undo.push({ domain: "media_player", service: "turn_on", data: {}, entity_id: [entity] });
        if (s.state === "playing") undo.push({ domain: "media_player", service: "media_play", data: {}, entity_id: [entity] });
      } else if (s.state === "playing") {
        call("media_player", "media_pause", entity);
        undo.push({ domain: "media_player", service: "media_play", data: {}, entity_id: [entity] });
      } else continue;
    } else continue;
    done.push(entity);
  }
  return { entities: done, off: [...off.values()], undo };
}

/** Covers that aren't blinds: opening "all blinds" never opens the garage, a gate or a motorised window, nor runs out an awning. */
const NOT_BLINDS = ["garage", "gate", "door", "window", "awning", "damper"];

/** Whether a cover is a blind, a shutter or a curtain: what "open all" and "close all" move. */
export const isBlind = (hass: Hass, entity: string) => entity.startsWith("cover.") && !NOT_BLINDS.includes(String(hass.states[entity]?.attributes.device_class ?? ""));

/**
 * Opening or closing these blinds: the ones not there already, and what puts each back where it
 * was (CoverEntityFeature.SET_POSITION 4, else open or closed). `inverted`: covers that report
 * (and take) open and closed the other way round.
 */
export function moveBlinds(hass: Hass, entities: string[], open: boolean, inverted: string[] = []): AllOff {
  const plan: AllOff = { entities: [], off: [], undo: [] };
  for (const entity of new Set(entities)) {
    const flip = inverted.includes(entity);
    const now = isBlind(hass, entity) ? coverOpen(hass, entity, flip) : null;
    if (now === null || now === (open ? 1 : 0)) continue;
    const service = (up: boolean) => (up !== flip ? "open_cover" : "close_cover");
    const call = plan.off.find((c) => c.service === service(open));
    if (call) call.entity_id.push(entity);
    else plan.off.push({ domain: "cover", service: service(open), data: {}, entity_id: [entity] });
    const { current_position: position, supported_features: features } = hass.states[entity].attributes;
    plan.undo.push(
      typeof position === "number" && (Number(features ?? 0) & 4) === 4
        ? { domain: "cover", service: "set_cover_position", data: { position }, entity_id: [entity] }
        : { domain: "cover", service: service(!open), data: {}, entity_id: [entity] },
    );
    plan.entities.push(entity);
  }
  return plan;
}
