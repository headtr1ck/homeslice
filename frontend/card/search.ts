// The card's search: rooms by name, and whatever the house book knows (a piece's, a
// door's or a room's name, notes, facts, tasks, links), so "water shutoff" or "plumber"
// finds the valve. Matching like the editor's command search: accents and case don't
// matter, words are found from their start, small typos still find.
import { normal, similarity } from "../editor/start";
import type { House, InfoInput } from "../model/types";
import { plainText } from "./markdown";

export interface Found {
  kind: "room" | "piece" | "opening";
  levelId: string;
  roomId: string;
  name: string;
  /** Where it is: its room (and floor, in a house with more than one). */
  where: string;
  /** The words that matched, if not in the name: a bit of the note, a fact, a task. */
  snippet: string;
  /** For pieces and doors/windows: their entry, entity and type (for the panel's title). */
  info?: InfoInput;
  entity?: string;
  type?: string;
}

export interface SearchNames {
  room: (levelId: string, roomId: string) => string;
  level: (levelId: string) => string;
  item: (info: InfoInput, type: string) => string;
}

/** An entry's words to search, each as plain text: its notes (private ones only for admins), facts, tasks and links. */
function texts(info: InfoInput, admin: boolean): string[] {
  return [
    info.note ?? "",
    ...(info.notes ?? []).filter((n) => !n.private || admin).flatMap((n) => [n.title ?? "", n.text]),
    ...Object.entries(info.facts ?? {}).map(([k, v]) => `${k}: ${v}`),
    ...(info.tasks ?? []).flatMap((t) => [t.task, t.steps ?? ""]),
    ...(info.links ?? []).map((l) => l.title ?? ""),
  ]
    .map((t) => plainText(t))
    .filter(Boolean);
}

/** How well the query's words match a name and texts: 0 when one of them isn't found at all. */
function score(q: string[], name: string, body: string[]): { score: number; hit: string } {
  const nameWords = normal(name).split(" ");
  const bodyWords = body.map((t) => normal(t).split(" "));
  let total = 0;
  let hit = "";
  for (const t of q) {
    if (nameWords.some((w) => w.startsWith(t))) {
      total += 3;
      continue;
    }
    const at = bodyWords.findIndex((ws) => ws.some((w) => w.startsWith(t)));
    if (at >= 0) {
      total += 2;
      hit ||= body[at];
      continue;
    }
    const inside = bodyWords.findIndex((ws) => t.length > 2 && ws.some((w) => w.includes(t)));
    if (inside >= 0) {
      total += 1;
      hit ||= body[inside];
      continue;
    }
    // a typo: the closest word of the name or the texts
    const near = Math.max(0, ...nameWords.map((w) => similarity(w, t)), ...bodyWords.flat().map((w) => similarity(w, t)));
    if (near < 0.55) return { score: 0, hit: "" };
    total += near;
  }
  return { score: total, hit };
}

/** A matching text shortened around its start, for under a result. */
const short = (t: string) => (t.length > 90 ? `${t.slice(0, 89)}…` : t);

/**
 * What matches `query`, best first: rooms, and the pieces, doors/windows and rooms with a
 * house-book entry (a private one only for admins). An empty query finds nothing.
 */
export function searchHouse(house: House, query: string, names: SearchNames, admin: boolean, max = 8): Found[] {
  const q = normal(query).split(" ").filter(Boolean);
  if (!q.length) return [];
  const seen = (info: InfoInput | undefined) => (info && (!info.private || admin) ? info : undefined);
  const many = house.levels.length > 1;
  const out: (Found & { score: number; order: number })[] = [];
  const add = (f: Found, body: string[]) => {
    const s = score(q, f.name, body);
    if (s.score > 0) out.push({ ...f, snippet: s.hit ? short(s.hit) : f.snippet, score: s.score, order: out.length });
  };
  for (const level of house.levels) {
    for (const room of level.rooms) {
      if (room.kind === "void") continue;
      const roomName = names.room(level.id, room.id);
      const where = many ? `${roomName} · ${names.level(level.id)}` : roomName;
      const own = seen(room.info);
      add({ kind: "room", levelId: level.id, roomId: room.id, name: roomName, where: many ? names.level(level.id) : "", snippet: "", ...(own ? { info: own } : {}) }, own ? texts(own, admin) : []);
      for (const f of room.furniture) {
        const info = seen(f.info);
        if (!info) continue;
        add({ kind: "piece", levelId: level.id, roomId: room.id, name: names.item(info, f.type), where, snippet: "", info, type: f.type, ...(f.entity ? { entity: f.entity } : {}) }, texts(info, admin));
      }
    }
    for (const o of level.openings) {
      const info = seen(o.info);
      if (!info) continue;
      const roomName = names.room(level.id, o.room);
      const entity = o.cover ?? o.lock ?? o.contact;
      add({ kind: "opening", levelId: level.id, roomId: o.room, name: names.item(info, o.type), where: many ? `${roomName} · ${names.level(level.id)}` : roomName, snippet: "", info, type: o.type, ...(entity ? { entity } : {}) }, texts(info, admin));
    }
  }
  out.sort((a, b) => b.score - a.score || a.order - b.order);
  return out.slice(0, max).map(({ score: _s, order: _o, ...f }) => f);
}

/** Whether the house book has anything to find (then the card offers a search button). */
export const hasEntries = (house: House) =>
  house.levels.some((l) => l.openings.some((o) => o.info) || l.rooms.some((r) => r.info || r.furniture.some((f) => f.info)));
