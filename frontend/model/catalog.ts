// What a house file may name: furniture types and models, opening kinds, floors, sides.
// The integration gets the same lists as custom_components/homeslice/catalog.json
// (written by scripts/catalog.mjs; a test checks it is up to date), so its validator
// and the AI guide never drift from the editor.

import { FLOOR_FINISHES, ROOF_FINISHES, WALL_FINISHES } from "./finishes";
import { FURNITURE } from "./furniture";
import { FINISHES, FOLDED, MODERN_GROUPS, kindTags } from "./modern";
import { SEASONS } from "./seasons";
import en from "../i18n/en.json";

export const OPENING_STYLES = {
  window: ["single", "double", "triple", "fixed", "split", "split_single", "top_hung", "triangle"],
  door: ["single", "double", "sliding", "sliding_glass", "lift_slide", "glass", "glass_double", "entrance_strip", "entrance_panes", "entrance_sidelight"],
  garage_door: ["single"],
  opening: ["square", "arch"],
};

export function catalog() {
  const name = (key: string) => (en as Record<string, string>)[key];
  return {
    sides: ["north", "south", "east", "west"],
    room_kinds: ["room", "outdoor", "void"],
    floor_finishes: FLOOR_FINISHES,
    wall_finishes: WALL_FINISHES,
    roof_finishes: ROOF_FINISHES,
    opening_types: Object.keys(OPENING_STYLES),
    opening_styles: OPENING_STYLES,
    furniture_types: Object.fromEntries(
      Object.entries(FURNITURE).map(([t, d]) => [t, { name: name(`furniture.${t}`), size: d.size, height: d.height, ...(d.mount ? { mount: d.mount } : {}), ...(d.elevation !== undefined ? { elevation: d.elevation } : {}) }]),
    ),
    modern: MODERN_GROUPS.flatMap((g) =>
      g.kinds.map((k) => ({ model: `modern:${k.id}`, name: name(`modern.${k.id}`), group: g.id, type: k.type, size: k.size, finishes: k.finishes, ...(kindTags(k.id, k.type).length ? { tags: kindTags(k.id, k.type) } : {}), ...(k.accents ? { accents: k.accents } : {}), ...(k.widths ? { widths: k.widths } : {}), ...(k.heights ? { heights: k.heights } : {}), ...(k.options ? { options: k.options } : {}), ...(k.sizeBy ? { sizes: k.sizeBy.sizes } : {}), ...(k.measures ? { measures: k.measures } : {}), ...(k.mount ? { mount: k.mount } : {}), ...(k.elevation !== undefined ? { elevation: k.elevation } : {}), ...(k.season ? { season: k.season } : {}) })),
    ),
    // pieces that became a choice of another (tree_birch: a broadleaf tree, species birch): the
    // integration names houses' pieces as they are now when it loads or stores them
    folded: FOLDED,
    finishes: Object.keys(FINISHES),
    energy_kinds: ["solar", "battery", "grid", "inverter", "device"],
    seasons: [...SEASONS],
  };
}
