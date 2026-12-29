// The editor's furniture library and its sources: Homeslice's own pieces (drawn in code),
// Poly Haven's models (downloaded into Home Assistant when placed) and models uploaded
// to Home Assistant. Every item is placed as a furniture type (its plan symbol,
// lights and defaults) with the model that shows it.

import { FURNITURE, FURNITURE_GROUPS } from "../model/furniture";
import { MODERN, MODERN_GROUPS, defaultKind, picturedAlready, resolveKind } from "../model/modern";
import type { FurnitureMount, FurnitureType, PieceInput } from "../model/types";

export type LibrarySource = "builtin" | "polyhaven" | "sketchfab" | "custom";
export const LIBRARY_SOURCES: LibrarySource[] = ["builtin", "polyhaven", "sketchfab", "custom"];

/** A model found on Sketchfab (what this account may download). */
export interface SketchfabHit {
  uid: string;
  name: string;
  author: string | null;
  licence: Licence;
  faces: number | null;
  bytes: number | null;
  thumbnail: string | null;
  url: string | null;
}

/** A model's licence: its slug (by, by-nc, cc0…, or store for one bought), label and link. */
export interface Licence {
  slug: string;
  label: string;
  url: string | null;
}

export interface LibraryItem {
  /** Unique within the library, e.g. `modern:sofa`. */
  key: string;
  type: FurnitureType;
  /** FurnitureInput.model */
  model: string;
  /** The item's own name (models), else the type's. */
  name?: string;
  /** A translated name instead (Modern pieces: `modern.<kind>`). */
  nameKey?: string;
  /** Where it hangs, if not where its type does. */
  mount?: FurnitureMount;
  elevation?: number;
  /** Seasonal decoration: placed shown only in this season (visible_during). */
  season?: string;
  thumb: string;
  /** Its own size (models), else the type's. */
  size?: [number, number];
  /** Author and licence (models from Sketchfab). */
  credit?: string;
  height?: number;
  /** What it is in Home Assistant (a device placed from a room's list). */
  entity?: string;
  /** Whether it has choices to make once it is placed (its looks, its handles): marked in the library. */
  options?: boolean;
  /** Words to search for besides the name. */
  tags?: string[];
}

export interface LibraryGroup {
  /** `furniture.group_<id>` names it. */
  id: string;
  items: LibraryItem[];
}

/** Poly Haven's catalogue entry, as the integration sends it. */
export interface PolyhavenAsset {
  id: string;
  name: string;
  categories: string[];
  tags: string[];
  /** Metres: width, depth, height. */
  dimensions: [number, number, number] | null;
  thumbnail: string | null;
}

/** A Poly Haven texture for floors and walls, as the integration sends it. */
export interface PolyhavenTexture {
  id: string;
  name: string;
  categories: string[];
  tags: string[];
  /** Metres one copy of it covers. */
  size: [number, number];
  /** Where it can go. */
  on: ("floor" | "wall")[];
  thumbnail: string | null;
}

/** An uploaded model, as the integration sends it. */
export interface CustomAsset {
  id: string;
  name: string;
  url: string;
  bytes: number;
  /** Where it came from (Sketchfab), its author and licence; uploads have none. */
  source?: "sketchfab";
  author?: string | null;
  author_url?: string | null;
  /** Its page on Sketchfab. */
  page?: string | null;
  licence?: Licence;
  /** May be passed on (as its licence says); bought ones are for this home only. */
  shareable?: boolean;
  /** Sketchfab's picture of it. */
  thumbnail?: string | null;
  /** Its Sketchfab id. */
  uid?: string;
  /** How many triangles it keeps of how many it came with, and the most it was asked to keep (0: all). */
  triangles?: number;
  original_triangles?: number;
  detail?: number;
  /** How large it came, when it was made smaller. */
  original_bytes?: number;
}

/** A model on its way in (uploaded or downloaded), not kept yet: its detail is chosen first. */
export interface ModelImport {
  draft: string;
  name: string;
  /** Where Home Assistant serves it as it came. */
  url: string;
  bytes: number;
  triangles: number;
  /** The detail to start from (0: all of it, for a light model). */
  suggested: number;
}

/** The import at one detail: how it would be kept. */
export interface ImportPreview {
  url: string;
  bytes: number;
  triangles: number;
  detail: number;
}

/** The details offered (most triangles kept); fewer than a model has, and all of it (0). */
export const DETAILS = [50000, 20000, 10000, 5000];
export const detailsFor = (triangles: number): number[] => [0, ...DETAILS.filter((n) => n < triangles)];

/** A model's credit line: "Ann · CC Attribution", or nothing for the user's own uploads. */
export const credit = (m: CustomAsset | undefined) => (m?.source ? [m.author, m.licence?.label].filter(Boolean).join(" · ") : "");

/** A file next to the bundle (Home Assistant serves the whole folder). */
// with the bundle's version (homeslice-panel.js imports it as …?v=…): after an update the
// browser fetches the new pictures (a new tree's), not the ones it kept from before
const version = new URL(import.meta.url).search;
const asset = (path: string) => new URL(/* @vite-ignore */ path, import.meta.url).href + version;

/** "loungeDesignSofa" → "Lounge design sofa", "tree_pineRoundC" → "Tree pine round c". */
export function humanize(name: string): string {
  const words = name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z0-9])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Homeslice's own pieces: the ones drawn to size (Modern), and the simple shape of every
 * furniture type no drawn piece covers yet, in its group.
 */
export function builtinGroups(): LibraryGroup[] {
  const groups = modernGroups();
  // (and types whose own piece is a drawn one of another type: a small tree is a broadleaf tree)
  const covered = new Set([...groups.flatMap((g) => g.items.map((i) => i.type)), ...FURNITURE_GROUPS.flatMap((g) => g.types).filter((t) => defaultKind(t))]);
  for (const g of FURNITURE_GROUPS) {
    const missing = g.types.filter((t) => !covered.has(t));
    if (!missing.length) continue;
    let group = groups.find((x) => x.id === g.id);
    if (!group) groups.push((group = { id: g.id, items: [] }));
    group.items.push(...missing.map((type) => ({ key: `builtin:${type}`, type, model: "builtin", thumb: asset(`thumbs/builtin/${type}.webp`) })));
  }
  return groups;
}

export function modernGroups(): LibraryGroup[] {
  return MODERN_GROUPS.map((g) => ({
    id: g.id,
    items: g.kinds.map((k) => ({
      key: `modern:${k.id}`,
      type: k.type,
      model: `modern:${k.id}`,
      nameKey: `modern.${k.id}`,
      thumb: asset(`thumbs/modern/${k.id}.webp`),
      size: [k.size[0], k.size[1]] as [number, number],
      height: k.size[2],
      tags: [k.id.replace(/_/g, " ")],
      ...(k.mount ? { mount: k.mount } : {}),
      ...(k.elevation !== undefined ? { elevation: k.elevation } : {}),
      ...(k.season ? { season: k.season } : {}),
      ...(k.options ? { options: true } : {}),
    })),
  }));
}

// Poly Haven's tags are generous (an armchair is tagged "couch", a gamepad "tv"), so what a
// model is goes by its name first and by its tags only where the name says nothing.
const named = (a: PolyhavenAsset, re: RegExp) => re.test(`${a.id} ${a.name}`.toLowerCase().replace(/_/g, " "));
const has = (a: PolyhavenAsset, re: RegExp) => named(a, re) || re.test(a.tags.join(" ").toLowerCase());

/** The furniture type a Poly Haven model is (from its categories, name and tags). */
export function polyhavenType(a: PolyhavenAsset): FurnitureType {
  const c = new Set(a.categories);
  if (c.has("lighting")) {
    if (has(a, /street|security|searchlight|torch|flashlight|bulb|socket|candle|lantern|fluorescent|flood/)) return "item";
    if (named(a, /oil lamp/)) return "table_lamp";
    if (has(a, /chandelier|ceiling|hanging|pendant/)) return "ceiling_lamp";
    if (has(a, /wall|sconce/)) return "wall_lamp";
    if (has(a, /desk|table/)) return "table_lamp";
    return "floor_lamp";
  }
  if (c.has("bed")) return "bed";
  if (c.has("seating")) {
    if (named(a, /arm.?chair|lounge|rocking/)) return "armchair";
    if (named(a, /sofa|couch|day.?bed/)) return "sofa";
    if (has(a, /bench|picnic/)) return "bench";
    if (has(a, /stool|ottoman/)) return "stool";
    if (has(a, /sofa|couch/)) return "sofa";
    return "chair";
  }
  if (c.has("table")) {
    if (has(a, /coffee|tea table/)) return "coffee_table";
    if (has(a, /nightstand|night stand/)) return "nightstand";
    if (has(a, /desk/)) return "desk";
    if (has(a, /side|console|drawer|cabinet|cart/)) return "side_table";
    return "table";
  }
  if (c.has("shelves") || (c.has("furniture") && named(a, /cabinet|commode|shelf|shelves|bookcase|bookshelf|drawer/))) return "shelf";
  // furniture Poly Haven files under nothing more
  if (c.has("furniture") && named(a, /desk/)) return "desk";
  if (c.has("furniture") && named(a, /table/)) return "table";
  if (c.has("trees")) return has(a, /pine|fir/) ? "pine" : has(a, /sapling|small/) ? "tree_small" : "tree";
  if (named(a, /hose|watering|sprinkler/)) return "item";
  if (c.has("potted plants") || named(a, /potted|planter/)) return "plant";
  if (c.has("flowers")) return "flower_bed";
  if (c.has("plants")) return has(a, /shrub|bush/) ? "bush" : "plant";
  if (named(a, /ceiling.?fan/)) return "ceiling_fan";
  if (named(a, /television|\btv\b/)) return "tv";
  return "item";
}

/** Things for the garden and its care, whatever Poly Haven files them under. */
const GARDEN = /garden|gnome|spade|trowel|rake|hose|watering|compost|seeding|sprinkler|wheelbarrow|lawn|fire pit|street|security light|flood/;
/** Cleaning and the toolshed's odds and ends. */
const UTILITY = /clean|bleach|broom|dustpan|plunger|drain|trash|bucket|wet ?floor|spray|lubricant|oil can|oil tin|ladder|tool ?box|tool chest|extinguisher|fire alarm|jerry ?can|medical|mousetrap|\baxe\b|hatchet|flashlight|torch|generator/;
/** For cooking and eating, whatever Poly Haven files it under (a kettle is an appliance there). */
const KITCHEN = /cheese|thermos|wine bottle|jug\b|cutting board|knife|microwave|kettle|stove|coffee|toaster/;
/** Small things of one's own that lie about: decoration more than tools. */
const PERSONAL = /clock|watch|cigarette|lighter|spectacles|suitcase|binocular|magnifying|compass|spinning wheel/;
/** Games, sport and music. */
const HOBBY = /ball\b|baseball|football|\bbat\b|chess|dart|gamepad|sungka|ukulele|guitar|violin|drum/;
/** Props from far outside a home: weapons, ships, laboratories, the army. */
const OTHER = /barrel stove|cannon|crane|buoy|sea marker|payphone|gas mask|ammo|military|spacecraft|welding|chemistry|bunsen|microscope|covered car|shield|dagger|mace|war hammer|estoc|saber|machete|katana(?! stand)|life ?jacket|lifebuoy|wheelchair|crutches|lpg|propane tank|cement/;

/** The library group of a Poly Haven model: by type, then by what Poly Haven files it under, then by name. */
function polyhavenGroup(type: FurnitureType, a: PolyhavenAsset): string {
  const c = new Set(a.categories);
  if (["sofa", "sofa_corner", "armchair", "stool", "chair", "bench"].includes(type)) return type === "bench" ? "outside" : "seating";
  if (["table", "coffee_table", "side_table", "desk", "nightstand"].includes(type)) return "tables";
  if (type === "bed") return "bedroom";
  if (type === "shelf") return "storage";
  if (["floor_lamp", "table_lamp", "wall_lamp", "ceiling_lamp", "ceiling_fan"].includes(type)) return "lighting";
  // indoor plants; wild ones (roots, branches, wild flowers) grow outside
  if (type === "plant") return c.has("potted plants") || c.has("containers") || c.has("decorative") || !c.has("nature") ? "plants" : "outside";
  if (["tree", "tree_small", "pine", "bush", "flower_bed"].includes(type)) return "outside";
  if (c.has("weapons") || c.has("firearms") || named(a, OTHER)) return "other";
  if (["rocks", "ground cover", "grass"].some((x) => c.has(x)) || (c.has("nature") && !c.has("food") && !c.has("decorative"))) return "outside";
  if (named(a, GARDEN)) return "outside";
  if (c.has("vases")) return "decoration";
  if (c.has("food") || c.has("dishes") || named(a, KITCHEN)) return "kitchen";
  if (named(a, PERSONAL)) return "decoration";
  // bulbs and work lights with the lamps; candles and lanterns are decoration
  if (c.has("lighting") && !named(a, UTILITY)) return named(a, /candle|lantern|diya/) ? "decoration" : "lighting";
  if (named(a, UTILITY)) return "utility";
  if (named(a, HOBBY)) return "hobby";
  if (c.has("office") && !c.has("industrial") && !c.has("electronics") && !c.has("appliances")) return "office";
  if (c.has("tools") && (c.has("industrial") || !c.has("appliances"))) return "utility";
  if (c.has("appliances") || c.has("electronics")) return "appliances";
  if (c.has("decorative") || c.has("wall decoration") || c.has("books")) return "decoration";
  if (c.has("containers")) return "storage";
  if (c.has("industrial")) return "utility";
  return "decoration";
}

const POLYHAVEN_GROUPS = ["seating", "tables", "storage", "bedroom", "lighting", "plants", "decoration", "kitchen", "appliances", "office", "hobby", "utility", "outside", "other"];

export function polyhavenGroups(catalog: PolyhavenAsset[]): LibraryGroup[] {
  const groups = new Map<string, LibraryItem[]>(POLYHAVEN_GROUPS.map((g) => [g, []]));
  for (const a of catalog) {
    const type = polyhavenType(a);
    const d = a.dimensions;
    // Poly Haven's thumbnails come in any size; small ones for the library
    const thumb = (a.thumbnail ?? `https://cdn.polyhaven.com/asset_img/thumbs/${a.id}.png?format=webp`).replace(/width=\d+/, "width=128").replace(/height=\d+/, "height=128");
    groups.get(polyhavenGroup(type, a))!.push({
      key: `polyhaven:${a.id}`,
      type,
      model: `polyhaven:${a.id}`,
      name: a.name,
      thumb,
      tags: [...a.tags, ...a.categories],
      ...(d && d[0] > 0 && d[1] > 0 && d[2] > 0 ? { size: [d[0], d[1]] as [number, number], height: d[2] } : {}),
    });
  }
  return [...groups].filter(([, items]) => items.length).map(([id, items]) => ({ id, items }));
}

export function customGroups(models: CustomAsset[], pieces: PieceInput[] = []): LibraryGroup[] {
  return [
    // the house's own pieces (built from shapes), at their own size
    ...(pieces.length ? [{ id: "house_pieces", items: pieces.map((p) => ({ key: `piece:${p.id}`, type: "item" as const, model: `piece:${p.id}`, name: p.name ?? p.id, thumb: "", size: [p.size[0], p.size[1]] as [number, number], height: p.size[2] })) }] : []),
    ...(models.length ? [{ id: "uploaded", items: models.map((m) => ({ key: `custom:${m.id}`, type: "item" as const, model: `custom:${m.id}`, name: m.name, thumb: m.thumbnail ?? "", ...(m.source ? { credit: credit(m) } : {}) })) }] : []),
  ];
}

/** Other words for a built-in piece in a language: its aliases, and what its pictured choices are called (a bicycle is found as "cargo bike"). */
export function kindWords(kind: string, t: Record<string, string>): string {
  const by = MODERN[kind]?.pictures;
  return [t[`alias.${kind}`], ...((by && MODERN[kind].options?.[by]) || []).map((v) => t[`option.${by}_${v}`]?.replace(/,/g, ""))].filter(Boolean).join(", ");
}

/** Lower case, letters and digits only, one space between words. */
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * How well an item fits a search (0: not at all): its own name first ("Fridge,
 * free-standing" for "fridge"), then a name of its own (an alias: "refrigerator"), then its
 * type's name, and last a word only somewhere in its words (a tall unit's "integrated fridge");
 * each a little more when its type is what was searched for.
 */
export function searchScore(i: LibraryItem, query: string, typeName: (t: FurnitureType) => string): number {
  const q = plain(query);
  if (!q) return 1;
  const name = plain(i.name ?? typeName(i.type));
  // the tags split into their phrases ("fridge, refrigerator, smeg")
  const phrases = (i.tags ?? []).flatMap((t) => t.split(",")).map(plain).filter(Boolean);
  const type = plain(typeName(i.type));
  const all = [name, type, i.type.replace(/_/g, " "), ...phrases].join(" ");
  // every word somewhere: "black lamp", "dusche glas"
  if (!q.split(" ").every((w) => all.includes(w))) return 0;
  const word = (text: string) => ` ${text} `.includes(` ${q} `);
  const starts = (text: string) => text === q || text.startsWith(`${q} `);
  // what it is counts on top: a tree called "Deciduous tree" before a "Tree stump" (an item)
  const kind = type === q ? 2.5 : word(type) ? 1 : 0;
  // among equals the plainer name first: "Dining table" before "Table tennis table"
  // (what follows a comma only says which: "Fridge, free-standing" is a plain fridge)
  const plainer = -0.01 * plain((i.name ?? typeName(i.type)).split(",")[0]).split(" ").length;
  // the word that names the thing, at either end ("Double bed", "Table lamp")
  if (starts(name) || name.endsWith(` ${q}`)) return 6 + kind + plainer;
  if (word(name) || phrases.some((p) => p === q)) return 5 + kind;
  if (` ${name}`.includes(` ${q}`)) return 4 + kind; // the start of one of its name's words ("fri")
  if (kind || phrases.some(starts)) return 3 + kind;
  return word(all) ? 2 : 1;
}

/** Items matching a search (name, type, tags), best first: in each group, and the groups by their best. */
export function filterGroups(groups: LibraryGroup[], query: string, typeName: (t: FurnitureType) => string): LibraryGroup[] {
  if (!query.trim()) return groups;
  const ranked = groups
    .map((g) => {
      const items = g.items.map((item, at) => ({ item, at, score: searchScore(item, query, typeName) })).filter((x) => x.score > 0);
      items.sort((a, b) => b.score - a.score || a.at - b.at);
      return { g, at: 0, best: items[0]?.score ?? 0, items: items.map((x) => x.item) };
    })
    .filter((x) => x.items.length);
  ranked.forEach((x, at) => (x.at = at));
  ranked.sort((a, b) => b.best - a.best || a.at - b.at);
  return ranked.map((x) => ({ ...x.g, items: x.items }));
}

/** The inspector's small picture of one of a built-in piece's choices (a tree's species). */
export const choicePicture = (id: string, value: string) => asset(`thumbs/modern/${id}${picturedAlready(MODERN[id], value) ? "" : `-${value}`}.webp`);

/** A placed piece seen from straight above (assets/plan): its own piece's, else its type's. */
export function planPicture(f: { type: FurnitureType; model?: string; mount?: FurnitureMount; options?: Record<string, string | number> }): string {
  if (f.model === "builtin") return asset(`plan/builtin/${f.type}.webp`);
  if (f.model?.startsWith("modern:")) {
    const { id, options } = resolveKind(f.model.slice(7), f.options);
    // a piece that looks different from above per choice (a sink or a hob in a base unit)
    const by = MODERN[id]?.planBy;
    const value = by && options[by];
    return asset(`plan/modern/${id}${value && MODERN[id].options?.[by!]?.includes(value) && value !== MODERN[id].options![by!][0] ? `-${value}` : ""}.webp`);
  }
  // no model or a Kenney one (no longer bundled): the type's own piece
  const kind = !f.model || f.model.startsWith("kenney:") ? defaultKind(f.type, f.mount) : undefined;
  if (kind) return asset(`plan/modern/${kind}.webp`);
  return asset(`plan/${FURNITURE[f.type] ? f.type : "item"}.webp`);
}
