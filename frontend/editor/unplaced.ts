// The devices of a room's area that have no place on the plan yet, and the piece each could be.
import { areaEntities, entityName, type Hass } from "../ha/hass";
import { sameDevice } from "../ha/signal";
import type { HouseInput, RoomInput } from "../model/types";

export interface Unplaced {
  /** The entity that stands for it. */
  entity: string;
  name: string;
  /** The Modern piece it looks like (`smart_plug`), if that is clear. */
  kind?: string;
}

/** What a device is known by, the most telling first. */
const DOMAINS = ["switch", "climate", "media_player", "cover", "lock", "fan", "valve", "binary_sensor", "sensor"];
const rank = (id: string) => (DOMAINS.indexOf(id.split(".")[0]) + DOMAINS.length + 1) % (DOMAINS.length + 1);

/** Pieces by what an entity measures or switches (`device_class`). */
const KINDS: Record<string, string> = {
  outlet: "smart_plug",
  motion: "motion_sensor",
  occupancy: "motion_sensor",
  presence: "motion_sensor",
  door: "contact_sensor",
  window: "contact_sensor",
  opening: "contact_sensor",
  smoke: "smoke_detector",
  carbon_monoxide: "co_detector",
  moisture: "leak_sensor",
  temperature: "climate_sensor",
  humidity: "climate_sensor",
};

function kindOf(hass: Hass, entities: string[], name: string): string | undefined {
  if (entities.some((e) => e.startsWith("climate."))) return "thermostat";
  const classes = entities.map((e) => String(hass.states[e]?.attributes.device_class ?? ""));
  if (entities.some((e) => e.startsWith("switch."))) return classes.includes("outlet") || /plug|socket|outlet|steckdose/i.test(name) ? "smart_plug" : undefined;
  // (a motion sensor often tells the temperature too: the order above decides)
  return Object.entries(KINDS).find(([c]) => c !== "outlet" && classes.includes(c))?.[1];
}

/** Everything of the house with a place on the plan: pieces, lamps, cameras, hidden points, doors, windows and robots. */
function placed(model: HouseInput): string[] {
  const openings = model.levels.flatMap((l) => [...(l.openings ?? []), ...l.rooms.flatMap((r) => r.roof_windows ?? [])]);
  return [
    ...model.levels.flatMap((l) => l.rooms.flatMap((r) => [...(r.furniture ?? []), ...(r.lights ?? []).filter((x) => !x.hidden), ...(r.cameras ?? []), ...(r.devices ?? [])].map((x) => x.entity))),
    ...openings.flatMap((o) => Object.values(o)),
    ...(model.robots ?? []).map((r) => r.entity),
  ].filter((x): x is string => typeof x === "string" && x.includes("."));
}

/** The devices of a room's area without a place on the plan, by name. Its lights have one by themselves. */
export function unplacedDevices(hass: Hass, model: HouseInput, room: RoomInput): Unplaced[] {
  if (!room.area_id) return [];
  const deviceOf = (entity: string) => {
    const id = hass.entities?.[entity]?.device_id;
    return id ? sameDevice(hass, id) : undefined;
  };
  const hidden = new Set((room.lights ?? []).filter((l) => l.hidden).map((l) => l.entity));
  const done = new Set([...placed(model), ...areaEntities(hass, room.area_id, "light").filter((l) => !hidden.has(l))].map(deviceOf));
  const found = new Map<string, string[]>();
  for (const e of Object.values(hass.entities ?? {})) {
    const own = e.device_id ? hass.devices?.[e.device_id] : undefined;
    if (!own || e.hidden || own.entry_type === "service" || (e.area_id ?? own.area_id) !== room.area_id) continue;
    const device = sameDevice(hass, own.id);
    if (!done.has(device)) found.set(device, [...(found.get(device) ?? []), e.entity_id]);
  }
  return [...found]
    .map(([device, all]) => {
      const main = all.filter((id) => !hass.entities![id].entity_category);
      const entity = [...(main.length ? main : all)].sort((a, b) => rank(a) - rank(b))[0];
      const d = hass.devices?.[device];
      const name = d?.name_by_user ?? d?.name ?? entityName(hass, hass.states[entity]) ?? entity;
      return { entity, name, kind: kindOf(hass, main, name) };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
