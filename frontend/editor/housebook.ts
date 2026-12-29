// The printable house book (#77): what the house book knows, for a house-sitter, a buyer or
// the drawer. Per floor the card's 2D plan (drawn by the editor, see FloorPlan) with every
// entry numbered where it is, then each entry with
// what was chosen of it: notes (with when they apply), photos, facts, tasks, links. Drawn
// with lit templates (texts escaped, notes as the card shows them) and written into a page
// of its own, so plain HTML and SVG only: Home Assistant's elements aren't there.
import { html, nothing, svg, type TemplateResult } from "lit";
import { markdownCss, renderMarkdown } from "../card/markdown";
import { bbox, labelPoint } from "../model/geometry";
import { photoSrc } from "../ha/photos";
import { taskWhen } from "../model/info";
import type { House, InfoInput, NoteInput, TaskInput, Vec2 } from "../model/types";

export interface BookOptions {
  notes: boolean;
  tasks: boolean;
  facts: boolean;
  photos: boolean;
  links: boolean;
  plans: boolean;
  /** Private entries and notes too (an admin's own copy). */
  private: boolean;
}

export const BOOK_DEFAULTS: BookOptions = { notes: true, tasks: true, facts: true, photos: true, links: true, plans: true, private: false };

/** What the book needs said in the user's language. */
export interface BookWords {
  title: string;
  made: string;
  print: string;
  empty: string;
  level: (levelId: string) => string;
  room: (levelId: string, roomId: string) => string;
  /** A piece's or door's name when its entry has none ("Water filter", "Door"). */
  kind: (kind: string, model?: string) => string;
  /** How often a task is, in words. */
  when: (task: TaskInput) => string;
  /** When a note applies, in words: "While Kitchen motion is on", "During winter". */
  noteWhen: (note: NoteInput) => string;
  facts: string;
  tasks: string;
  links: string;
}

export interface Entry {
  name: string;
  room: string;
  /** Where it is on the plan (metres). */
  at: Vec2;
  info: InfoInput;
}

/** A floor's plan as the card draws it (mode: plan), as a picture, and where each of its entries is on it (pixels). */
export interface FloorPlan {
  src: string;
  width: number;
  height: number;
  points: ([number, number] | null)[];
  /** The rooms' names where the card shows them (its labels aren't part of the drawing). */
  rooms?: { name: string; x: number; y: number }[];
}

/** An entry as the book shows it: without what is private unless asked for. */
function shown(info: InfoInput | undefined, o: BookOptions): InfoInput | undefined {
  if (!info || (info.private && !o.private)) return undefined;
  return { ...info, ...(info.notes ? { notes: info.notes.filter((n) => !n.private || o.private) } : {}) };
}

/** Each floor's entries, in the house's order: rooms, their pieces, the doors and windows (a façade one once); floors without any left out. */
export function bookFloors(house: House, o: BookOptions, w: BookWords): { levelId: string; list: Entry[] }[] {
  const facadeSeen = new Set<number>();
  return house.levels.map((level) => {
    const list: Entry[] = [];
    for (const room of level.rooms) {
      const roomName = w.room(level.id, room.id);
      const own = shown(room.info, o);
      if (own) list.push({ name: roomName, room: "", at: labelPoint(room.polygon), info: own });
      for (const f of room.furniture) {
        const info = shown(f.info, o);
        if (info) list.push({ name: info.name ?? w.kind(f.type, f.model), room: roomName, at: f.at, info });
      }
    }
    for (const op of level.openings) {
      const info = shown(op.info, o);
      if (!info) continue;
      if (op.source.kind === "facade") {
        if (facadeSeen.has(op.source.index)) continue;
        facadeSeen.add(op.source.index);
      }
      const room = level.rooms.find((r) => r.id === op.room);
      if (!room) continue;
      // on its wall: along the room's side, from its west or north end
      const b = bbox(room.polygon);
      const mid = op.at + op.width / 2;
      const at: Vec2 = op.side === "north" ? [b.min[0] + mid, b.min[1]] : op.side === "south" ? [b.min[0] + mid, b.max[1]] : op.side === "west" ? [b.min[0], b.min[1] + mid] : [b.max[0], b.min[1] + mid];
      list.push({ name: info.name ?? w.kind(op.type), room: w.room(level.id, op.room), at, info });
    }
    return { levelId: level.id, list };
  }).filter((f) => f.list.length);
}

/** The card's plan of a floor with the entries numbered on it. */
function picture(p: FloorPlan, first: number, w: BookWords, levelId: string): TemplateResult {
  return html`<div class="plan-picture">
    <img src=${p.src} width=${p.width} height=${p.height} alt=${w.level(levelId)} />
    <svg viewBox="0 0 ${p.width} ${p.height}" aria-hidden="true">
      ${(p.rooms ?? []).map((r) => svg`<text class="room" x=${r.x} y=${r.y}>${r.name}</text>`)}
      ${p.points.map((pt, i) => (pt ? svg`<g class="marker"><circle cx=${pt[0]} cy=${pt[1]} r="13"></circle><text x=${pt[0]} y=${pt[1] + 5}>${first + i}</text></g>` : nothing))}
    </svg>
  </div>`;
}

/** A floor's plan without the card's drawing (no WebGL): its rooms with their names, every entry a numbered dot. */
function plan(house: House, levelId: string, list: Entry[], first: number, w: BookWords): TemplateResult {
  const level = house.levels.find((l) => l.id === levelId)!;
  const b = bbox(level.rooms.flatMap((r) => r.polygon).concat(list.map((e) => e.at)));
  const pad = 0.6;
  const [x0, y0] = [b.min[0] - pad, b.min[1] - pad];
  const [width, height] = [b.max[0] - b.min[0] + 2 * pad, b.max[1] - b.min[1] + 2 * pad];
  return html`<svg class="plan" viewBox="${x0} ${y0} ${width} ${height}" role="img" aria-label=${w.level(levelId)}>
    ${level.rooms.map((r) => {
      const [lx, ly] = labelPoint(r.polygon);
      return svg`<polygon class=${r.kind} points=${r.polygon.map((p) => p.join(",")).join(" ")}></polygon>
        <text class="room" x=${lx} y=${ly + 0.45}>${w.room(levelId, r.id)}</text>`;
    })}
    ${list.map((e, i) => svg`<g class="marker"><circle cx=${e.at[0]} cy=${e.at[1]} r="0.28"></circle><text x=${e.at[0]} y=${e.at[1] + 0.1}>${first + i}</text></g>`)}
  </svg>`;
}

function entry(e: Entry, n: number, o: BookOptions, w: BookWords): TemplateResult {
  const i = e.info;
  const facts = Object.entries(i.facts ?? {});
  return html`<li class="entry" value=${n}>
    <h3><span class="num">${n}</span>${e.name}</h3>
    ${e.room ? html`<p class="where">${e.room}</p>` : nothing}
    ${o.notes && i.note ? renderMarkdown(i.note) : nothing}
    ${o.notes
      ? (i.notes ?? []).map((note) => {
          const when = w.noteWhen(note);
          return html`<div class="note">
            ${note.title || when ? html`<h4>${note.title ?? ""}${note.title && when ? " · " : ""}${when ? html`<span class="when">${when}</span>` : nothing}</h4>` : nothing}
            ${renderMarkdown(note.text)}
          </div>`;
        })
      : nothing}
    ${o.photos && i.photos?.length ? html`<div class="photos">${i.photos.map((f) => html`<img src=${photoSrc(f)} alt="" />`)}</div>` : nothing}
    ${o.facts && facts.length ? html`<h4>${w.facts}</h4><dl>${facts.map(([k, v]) => html`<dt>${k}</dt><dd>${String(v)}</dd>`)}</dl>` : nothing}
    ${o.tasks && i.tasks?.length
      ? html`<h4>${w.tasks}</h4>
          <ul class="tasks">
            ${i.tasks.map((t) => html`<li><strong>${t.task}</strong> <span class="when">${w.when(t)}</span>${t.steps ? renderMarkdown(t.steps) : nothing}</li>`)}
          </ul>`
      : nothing}
    ${o.links && i.links?.length
      ? html`<h4>${w.links}</h4>
          <ul class="links">
            ${i.links.map((l) => html`<li>${l.title ? html`${l.title}: ` : nothing}<a href=${l.url}>${l.url}</a></li>`)}
          </ul>`
      : nothing}
  </li>`;
}

/** The whole book, with the floors' plans as the card draws them where there are (`plans`); `count` says how many entries it has. */
export function houseBook(house: House, o: BookOptions, w: BookWords, plans: Map<string, FloorPlan> = new Map()): { book: TemplateResult; count: number } {
  const floors = bookFloors(house, o, w);
  let n = 1;
  const parts = floors.map((f) => {
    const first = n;
    n += f.list.length;
    const drawn = plans.get(f.levelId);
    return html`<section class="floor">
      <h2>${w.level(f.levelId)}</h2>
      ${o.plans ? (drawn ? picture(drawn, first, w, f.levelId) : plan(house, f.levelId, f.list, first, w)) : nothing}
      <ol class="entries" start=${first}>${f.list.map((e, i) => entry(e, first + i, o, w))}</ol>
    </section>`;
  });
  return {
    count: n - 1,
    book: html`<header>
        <div><h1>${w.title}</h1><p class="made">${w.made}</p></div>
        <button class="print" onclick="print()">${w.print}</button>
      </header>
      ${parts.length ? parts : html`<p>${w.empty}</p>`}`,
  };
}

/** The book's page: readable on screen, tidy on paper (A4 or Letter: a floor starts a page, an entry isn't split). */
export const BOOK_CSS = `
  body { font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1d1f22; margin: 0 auto; max-width: 820px; padding: 24px; }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; border-bottom: 2px solid #1d1f22; margin-bottom: 16px; }
  h1 { margin: 0; font-size: 28px; }
  .made { margin: 2px 0 12px; color: #666; }
  button.print { font: inherit; padding: 6px 16px; border-radius: 18px; border: 1px solid #999; background: #fff; cursor: pointer; }
  h2 { font-size: 22px; margin: 24px 0 8px; }
  .plan-picture { position: relative; margin: 4px 0 12px; }
  .plan-picture img { display: block; width: 100%; height: auto; border-radius: 6px; }
  .plan-picture svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .plan-picture text.room { font-size: 15px; fill: #fff; text-anchor: middle; paint-order: stroke; stroke: rgba(0, 0, 0, 0.55); stroke-width: 4px; stroke-linejoin: round; }
  .plan-picture .marker circle { fill: #c0392b; stroke: #fff; stroke-width: 3; }
  .plan-picture .marker text { font-size: 15px; font-weight: 700; fill: #fff; text-anchor: middle; }
  svg.plan { width: 100%; max-height: 520px; margin: 4px 0 12px; }
  svg.plan polygon { fill: #f4f2ee; stroke: #444; stroke-width: 0.06; }
  svg.plan polygon.outdoor { fill: #eef4ea; stroke-dasharray: 0.2 0.15; }
  svg.plan polygon.void { fill: none; stroke: #bbb; }
  svg.plan text.room { font-size: 0.42px; fill: #666; text-anchor: middle; }
  svg.plan .marker circle { fill: #c0392b; }
  svg.plan .marker text { font-size: 0.3px; font-weight: 700; fill: #fff; text-anchor: middle; }
  ol.entries { list-style: none; padding: 0; margin: 0; }
  .entry { padding: 12px 0; border-top: 1px solid #ddd; break-inside: avoid; }
  .entry h3 { display: flex; align-items: center; gap: 10px; margin: 0; font-size: 18px; }
  .num { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; border-radius: 13px; background: #c0392b; color: #fff; font-size: 14px; }
  .where { margin: 0 0 6px 36px; color: #666; font-size: 13px; }
  .entry > :not(h3):not(.where) { margin-left: 36px; }
  h4 { margin: 10px 0 4px; font-size: 14px; color: #444; }
  .when { color: #666; font-weight: normal; font-size: 13px; }
  .note { margin-top: 8px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin: 0; }
  dt { color: #666; }
  dd { margin: 0; }
  ul.tasks, ul.links { margin: 0; padding-left: 18px; }
  ul.links a { color: inherit; overflow-wrap: anywhere; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; }
  .photos img { height: 150px; max-width: 100%; object-fit: cover; border-radius: 6px; }
  ${markdownCss}
  .markdown figure img { max-height: 240px; }
  @media print {
    body { padding: 0; max-width: none; }
    button.print { display: none; }
    section.floor + section.floor { break-before: page; }
    a { text-decoration: none; }
  }
`;

/** How often a task is, in words, from the card's texts ("every year on 1 November"). */
export function taskWords(task: TaskInput, t: (key: string, vars?: Record<string, string | number>) => string, lang: string | undefined): string {
  const when = taskWhen(task);
  const day = (y: number, m: number, d: number, year: boolean) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  if (!when) return "";
  if ("every" in when) return when.every === 1 ? t(`card.task_every_1${when.unit}`) : t(`card.task_every_${when.unit}`, { n: when.every });
  if ("yearly" in when) return t("card.task_yearly", { date: day(2000, when.yearly[0], when.yearly[1], false) });
  return t("card.task_once", { date: day(...when.once, true) });
}
