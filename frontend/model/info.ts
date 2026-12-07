// The house book: what there is to know about a piece, a room or a door/window (see
// InfoInput). Its rules live here for expand.ts; validate.py has the same, in the same
// order with the same messages.
import type { InfoInput, NoteInput, TaskInput } from "./types";
import { inSeason, isSeasonSpec, SEASONS } from "./seasons";

/** Days per month, February with its leap day (a day of the year comes round every year). */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** An uploaded picture's file name: no folders, an image type. */
export const PHOTO = /^[A-Za-z0-9][A-Za-z0-9_.-]*\.(jpe?g|png|webp)$/i;
/** Where Home Assistant serves the house book's photos (uploaded in the editor). */
export const PHOTOS_URL = "/homeslice_assets/photos";
/** A photo's address, from its file name. */
export const photoUrl = (file: string) => `${PHOTOS_URL}/${encodeURIComponent(file)}`;

/** Links open in the browser: only web addresses. */
const LINK = /^https?:\/\/\S+$/;

/** A day of the year, "MM-DD" (11-01: 1 November). */
export function isYearDay(v: unknown): v is string {
  const m = typeof v === "string" ? /^(\d\d)-(\d\d)$/.exec(v) : null;
  if (!m) return false;
  const [mo, da] = [Number(m[1]), Number(m[2])];
  return mo >= 1 && mo <= 12 && da >= 1 && da <= DAYS[mo - 1];
}

/** How often: a number of days, weeks, months or years (10d, 2w, 6mo, 1y), or a day of the year. */
export function isEvery(v: unknown): v is string {
  return (typeof v === "string" && /^[1-9]\d*(d|w|mo|y)$/.test(v)) || isYearDay(v);
}

/** A calendar day, "YYYY-MM-DD". */
export function isDate(v: unknown): v is string {
  const m = typeof v === "string" ? /^(\d{4})-(\d\d)-(\d\d)$/.exec(v) : null;
  if (!m) return false;
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return mo >= 1 && mo <= 12 && da >= 1 && da <= (mo === 2 && !leap ? 28 : DAYS[mo - 1]);
}

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * A piece's, room's or door's info, checked: `info` as given without its empty parts, or
 * the first thing wrong with it (`path` is the owner's path; the error's is inside it).
 */
export function checkInfo(raw: unknown, path: string): { info?: InfoInput; error?: { path: string; message: string } } {
  if (raw === undefined) return {};
  const p = `${path}.info`;
  const fail = (at: string, message: string) => ({ error: { path: at, message } });
  if (!isMap(raw)) return fail(p, "info must be a mapping: name, note, photos, links, facts, tasks, private.");
  const i = raw as InfoInput;
  if (i.name !== undefined && typeof i.name !== "string") return fail(`${p}.name`, "name must be text.");
  if (i.note !== undefined && typeof i.note !== "string") return fail(`${p}.note`, "note must be text.");
  if (i.notes !== undefined) {
    if (!Array.isArray(i.notes)) return fail(`${p}.notes`, "notes must be a list of {title, text, when, during, private}.");
    for (const [k, n] of (i.notes as unknown[]).entries()) {
      const np = `${p}.notes[${k}]`;
      if (!(isMap(n) && typeof n.text === "string" && n.text.trim())) return fail(np, "A note needs text.");
      const note = n as unknown as NoteInput;
      if (note.title !== undefined && typeof note.title !== "string") return fail(`${np}.title`, "title must be text.");
      if (note.when !== undefined && !(typeof note.when === "string" && note.when.includes("."))) return fail(`${np}.when`, "when must be an entity id, e.g. binary_sensor.basement_leak.");
      if (note.during !== undefined && !isSeasonSpec(note.during)) return fail(`${np}.during`, `during must be a season (${SEASONS.join(", ")}) or days of the year like "12-01/01-06".`);
      if (note.private !== undefined && typeof note.private !== "boolean") return fail(`${np}.private`, "private must be true or false.");
    }
  }
  if (i.photos !== undefined && !(Array.isArray(i.photos) && i.photos.every((f) => typeof f === "string" && PHOTO.test(f))))
    return fail(`${p}.photos`, "photos must be a list of picture file names, e.g. [valve.jpg].");
  if (i.links !== undefined) {
    if (!Array.isArray(i.links)) return fail(`${p}.links`, "links must be a list of {title, url}.");
    for (const [k, l] of i.links.entries())
      if (!(isMap(l) && typeof l.url === "string" && LINK.test(l.url) && (l.title === undefined || typeof l.title === "string")))
        return fail(`${p}.links[${k}]`, "A link needs url: https://… and may have a title.");
  }
  if (i.facts !== undefined && !(isMap(i.facts) && Object.values(i.facts).every((v) => ["string", "number", "boolean"].includes(typeof v))))
    return fail(`${p}.facts`, "facts must give a text or number for each name, e.g. {model: X200, installed: 2019-04}.");
  if (i.tasks !== undefined) {
    if (!Array.isArray(i.tasks)) return fail(`${p}.tasks`, "tasks must be a list of {task, steps, every or date}.");
    for (const [k, t] of (i.tasks as unknown[]).entries()) {
      const tp = `${p}.tasks[${k}]`;
      if (!(isMap(t) && typeof t.task === "string" && t.task.trim())) return fail(tp, "A task needs task: what to do.");
      const task = t as unknown as TaskInput;
      if (task.steps !== undefined && typeof task.steps !== "string") return fail(`${tp}.steps`, "steps must be text.");
      if ((task.every === undefined) === (task.date === undefined)) return fail(tp, "A task needs either every (how often) or date (once).");
      if (task.every !== undefined && !isEvery(task.every)) return fail(`${tp}.every`, "every must be 1y, 6mo, 2w, 10d or a day of the year like 11-01.");
      if (task.date !== undefined && !isDate(task.date)) return fail(`${tp}.date`, "date must be a day like 2027-05-01.");
    }
  }
  if (i.private !== undefined && typeof i.private !== "boolean") return fail(`${p}.private`, "private must be true or false.");
  // as given, without what is empty
  const info: InfoInput = {
    ...(i.name?.trim() ? { name: i.name } : {}),
    ...(i.note?.trim() ? { note: i.note } : {}),
    ...(i.notes?.length ? { notes: i.notes } : {}),
    ...(i.photos?.length ? { photos: i.photos } : {}),
    ...(i.links?.length ? { links: i.links } : {}),
    ...(i.facts && Object.keys(i.facts).length ? { facts: i.facts } : {}),
    ...(i.tasks?.length ? { tasks: i.tasks } : {}),
    ...(i.private ? { private: true } : {}),
  };
  return Object.keys(info).length ? { info } : {};
}

/** States in which an entity counts as on for a note's `when` (as for a piece's `visible_when`). */
export const ON_STATES = ["on", "home", "open", "playing", "active"];

/** A note to show now: its title and text, and whether it is there because something happens (`when`). */
export interface NoteNow {
  title?: string;
  text: string;
  live: boolean;
}

/**
 * The notes to show now, the most pressing first: those whose entity is on (a leak), then
 * those of the season, then the plain note and the others. Private ones only for admins.
 */
export function notesNow(info: InfoInput | undefined, at: { isOn: (entity: string) => boolean; now: Date; south: boolean; admin: boolean }): NoteNow[] {
  if (!info || (info.private && !at.admin)) return [];
  const shown = (info.notes ?? []).filter((n) => (!n.private || at.admin) && (!n.when || at.isOn(n.when)) && (!n.during || inSeason(n.during, at.now, at.south)));
  const now = (n: NoteInput): NoteNow => ({ ...(n.title ? { title: n.title } : {}), text: n.text, live: !!n.when });
  return [
    ...shown.filter((n) => n.when).map(now),
    ...shown.filter((n) => !n.when && n.during).map(now),
    ...(info.note ? [{ text: info.note, live: false }] : []),
    ...shown.filter((n) => !n.when && !n.during).map(now),
  ];
}

/** How often or when a task is, to put into words: every n days/weeks/months/years, every year on a day, or once. */
export type TaskWhen = { every: number; unit: "d" | "w" | "mo" | "y" } | { yearly: [month: number, day: number] } | { once: [year: number, month: number, day: number] };

export function taskWhen(task: TaskInput): TaskWhen | null {
  if (task.date !== undefined && isDate(task.date)) {
    const [y, m, d] = task.date.split("-").map(Number);
    return { once: [y, m, d] };
  }
  if (task.every === undefined) return null;
  if (isYearDay(task.every)) {
    const [m, d] = task.every.split("-").map(Number);
    return { yearly: [m, d] };
  }
  const m = /^([1-9]\d*)(d|w|mo|y)$/.exec(task.every);
  return m ? { every: Number(m[1]), unit: m[2] as "d" | "w" | "mo" | "y" } : null;
}

/**
 * When a task is due next, from `now` (days at noon UTC, so no time zone moves them): a day
 * of the year's next coming (29 February: the 28th in other years), a date itself. An
 * interval counts from when it was last done, which reminders will know (#75): null.
 */
export function nextDue(task: TaskInput, now: Date): Date | null {
  const when = taskWhen(task);
  if (!when || "every" in when) return null;
  if ("once" in when) return new Date(Date.UTC(when.once[0], when.once[1] - 1, when.once[2], 12));
  const [m, d] = when.yearly;
  const on = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return new Date(Date.UTC(y, m - 1, m === 2 && d === 29 && !leap ? 28 : d, 12));
  };
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12);
  const year = now.getUTCFullYear();
  return on(year).getTime() >= today ? on(year) : on(year + 1);
}

