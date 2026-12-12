// What needs doing, on the plan: Home Assistant's own to-do items and calendar events
// (whatever made them: the HA app, an automation, an assistant) shown where they belong.
// An item belongs where its words name a place: a linked entity (sensor.washer_state), a
// piece's or door's name ("Main water shutoff"), a room's name. Homeslice keeps no lists of
// its own; ticking one off is HA's todo.update_item.
import { normal } from "../editor/start";
import type { InfoInput } from "../model/types";

/** Somewhere an item can be: a piece, a door/window or a room, with what names it. */
export interface Place {
  key: string;
  kind: "piece" | "opening" | "room";
  levelId: string;
  roomId: string;
  /** What it is called: a piece's or door's house-book name, a room's name. */
  names: string[];
  /** The entities linked to it (a piece's, a door's cover, lock and contact). */
  entities: string[];
  info?: InfoInput;
  /** What a panel calls it (a piece's type, a door's kind, a room's name). */
  title?: string;
}

/** A to-do item or a calendar event, as Home Assistant gives them. */
export interface Item {
  source: "todo" | "calendar";
  /** The to-do list or calendar it is on. */
  list: string;
  uid?: string;
  summary: string;
  description?: string;
  /** A to-do item's due day ("2026-12-07") or time. */
  due?: string;
  /** A calendar event's start and end (a day or a time). */
  start?: string;
  end?: string;
}

/** Where an item belongs: a linked entity it names, else the longest place name it contains (a piece before its room). */
export function placeOf(item: Item, places: Place[]): Place | null {
  const raw = `${item.summary}\n${item.description ?? ""}`;
  const byEntity = places.find((p) => p.entities.some((e) => new RegExp(`(^|[^\\w.])${e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w.])`).test(raw)));
  if (byEntity) return byEntity;
  const words = ` ${normal(raw)} `;
  let best: Place | null = null;
  let bestLength = 0;
  for (const p of places) {
    for (const name of p.names) {
      const n = normal(name);
      // whole words only; a piece or door beats a room of the same length
      const length = n.length + (p.kind === "room" ? 0 : 0.5);
      if (n && words.includes(` ${n} `) && length > bestLength) {
        best = p;
        bestLength = length;
      }
    }
  }
  return best;
}

/** How pressing an item is, `now` being today in the viewer's time: overdue, today, coming (with a date), or whenever. */
export function urgency(item: Item, today: string): "overdue" | "today" | "coming" | "whenever" {
  const day = (item.source === "todo" ? item.due : item.start)?.slice(0, 10);
  if (!day) return "whenever";
  if (day < today) return item.source === "todo" ? "overdue" : "today";
  return day === today ? "today" : "coming";
}
