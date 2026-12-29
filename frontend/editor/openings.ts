// The door & window library: presets of an opening's type, size and look, each with a small
// front view. Sizes the preset leaves out come from the house's defaults.

import { FINISHES } from "../model/modern";
import { colorOf, openingFront, openingOutline, shutters, type Look, type Part, type Role } from "../model/opening-design";
import type { OpeningInput, OpeningStyle, OpeningType } from "../model/types";

export interface OpeningPreset {
  id: string;
  type: OpeningType;
  style?: OpeningStyle;
  width: number;
  sill?: number;
  height?: number;
  design?: string;
  color?: string;
  head?: OpeningInput["head"];
  shutters?: string;
  /** Front view, SVG content in a 0 0 64 64 box (the wall is the background). */
  icon: string;
}

const frame = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="frame"/>`;
const glass = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="glass"/>`;
const leaf = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="leaf"/>`;
const knob = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.6" class="handle"/>`;
const floor = `<line x1="2" y1="60" x2="62" y2="60" class="floor"/>`;
const white = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="white"/>`;
const frosted = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="frosted"/>`;

const ROLE_COLOR: Record<Exclude<Role, "leaf" | "shade">, string> = { glass: "#9ad3f5", frosted: "#dbe5ec", paper: "#f6f0e0", metal: "#c39a45", steel: "#aeb4bb", dark: "#62666d" };

/** An opening's front view as SVG content in a 0 0 64 64 box, from the shapes the house is drawn from. */
export function frontIcon(o: Look, w: number, h: number): string {
  const front = openingFront(o, w, h);
  const paints = (color: string) => ({ ...ROLE_COLOR, leaf: FINISHES[color], shade: `color-mix(in srgb, ${FINISHES[color]} 68%, #000)` });
  const beside = o.shutters ? shutters(w, h) : [];
  const xs = [...(front.rail ?? []), ...beside.flatMap((s) => s.parts)].flatMap((p) => p.pts.map((q) => q[0])).concat(0, w);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const k = Math.min(56 / (x1 - x0), 52 / (h + (front.rail ? 0.2 : 0)), 48);
  // doors stand on the floor, windows are in the middle
  const [left, foot] = [32 - ((x0 + x1) / 2) * k, o.type === "window" ? 32 + (h * k) / 2 : 60];
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const path = (p: Part) => `M${p.pts.map(([x, y]) => `${n(left + x * k)} ${n(foot - y * k)}`).join("L")}Z`;
  // what is in front is drawn last; neighbours of one colour are one path
  const draw = (parts: Part[], color: string) => {
    const paint = paints(color);
    const out: [string, string][] = [];
    for (const p of [...parts].sort((a, b) => a.t / 2 + (a.z ?? 0) - b.t / 2 - (b.z ?? 0))) {
      if (out.at(-1)?.[0] === paint[p.role]) out.at(-1)![1] += path(p);
      else out.push([paint[p.role], path(p)]);
    }
    return out.map(([fill, d]) => `<path d="${d}" fill="${fill}"/>`).join("");
  };
  const color = colorOf(o);
  // (a line round it: a black door shows on a dark theme, a white one on a light)
  const edge = `<path d="${path({ role: "leaf", pts: openingOutline(o, w, h), t: 0 })}" class="edge"/>`;
  return `${o.type === "window" ? "" : floor}${beside.map((s) => draw(s.parts, o.shutters!)).join("")}${draw(front.fixed, color)}${front.sashes.map((s) => draw(s.parts, color)).join("")}${front.rail ? draw(front.rail, color) : ""}${edge}`;
}

/** A preset drawn from its look (sizes left out: those a house starts with). */
const drawn = (p: Omit<OpeningPreset, "icon">): OpeningPreset => {
  let icon = "";
  // (drawn when it is first shown)
  return {
    ...p,
    get icon() {
      return (icon ||= frontIcon({ ...p, style: p.style ?? "single" }, p.width, p.height ?? (p.type === "window" ? 1.3 : 2.1)));
    },
  };
};

export const OPENING_PRESETS: OpeningPreset[] = [
  { id: "window", type: "window", width: 1.0, icon: `${floor}${frame(21, 16, 22, 26)}${glass(24, 19, 16, 20)}${knob(37, 29)}` },
  { id: "window_double", type: "window", style: "double", width: 1.4, icon: `${floor}${frame(14, 16, 36, 26)}${glass(17, 19, 14, 20)}${glass(33, 19, 14, 20)}${knob(29, 29)}${knob(35, 29)}` },
  { id: "window_triple", type: "window", style: "triple", width: 2.1, icon: `${floor}${frame(6, 16, 52, 26)}${glass(9, 19, 14, 20)}${glass(25, 19, 14, 20)}${glass(41, 19, 14, 20)}${knob(20, 29)}${knob(36, 29)}${knob(44, 29)}` },
  { id: "window_fixed", type: "window", style: "fixed", width: 1.2, icon: `${floor}${frame(16, 16, 32, 26)}${glass(19, 19, 26, 20)}` },
  { id: "window_small", type: "window", width: 0.6, sill: 1.5, height: 0.6, icon: `${floor}${frame(24, 12, 16, 14)}${glass(27, 15, 10, 8)}` },
  { id: "window_split", type: "window", style: "split", width: 1.6, sill: 0, height: 2.2, icon: `${floor}${frame(10, 6, 44, 54)}${glass(13, 9, 18, 22)}${glass(33, 9, 18, 22)}${glass(13, 33, 38, 24)}${knob(29, 20)}${knob(35, 20)}` },
  { id: "window_split_single", type: "window", style: "split_single", width: 0.9, sill: 0, height: 2.2, icon: `${floor}${frame(18, 6, 28, 54)}${glass(21, 9, 22, 22)}${glass(21, 33, 22, 24)}${knob(38, 20)}` },
  { id: "window_triangle", type: "window", style: "triangle", width: 2.4, sill: 0.3, height: 1.4, icon: `${floor}<path d="M8 50L32 14L56 50Z" class="frame"/><path d="M14 47L32 20L50 47Z" class="glass"/>` },
  { id: "window_floor", type: "window", style: "fixed", width: 1.6, sill: 0, height: 2.2, icon: `${floor}${frame(14, 6, 36, 54)}${glass(17, 9, 30, 48)}` },
  { id: "window_hung", type: "window", style: "hung", width: 0.95, sill: 0.8, height: 1.4, icon: `${floor}${frame(21, 12, 22, 32)}${glass(24, 15, 16, 12)}${glass(24, 29, 16, 12)}<path d="M29 38h6" class="handle"/>` },
  { id: "window_slider", type: "window", style: "slider", width: 1.6, icon: `${floor}${frame(12, 16, 40, 26)}${glass(15, 19, 16, 20)}${glass(33, 19, 16, 20)}<path d="M20 29h8" class="handle"/>` },
  { id: "window_round", type: "window", style: "round", width: 0.8, sill: 1.2, height: 0.8, icon: `${floor}<circle cx="32" cy="28" r="14" class="frame"/><circle cx="32" cy="28" r="11" class="glass"/>` },
  { id: "door", type: "door", width: 0.9, icon: `${floor}${frame(22, 8, 20, 52)}${leaf(24, 10, 16, 50)}${knob(37, 36)}` },
  { id: "door_double", type: "door", style: "double", width: 1.6, icon: `${floor}${frame(12, 8, 40, 52)}${leaf(14, 10, 17.5, 50)}${leaf(32.5, 10, 17.5, 50)}${knob(29, 36)}${knob(35, 36)}` },
  { id: "door_glass", type: "door", style: "glass", width: 1.0, icon: `${floor}${frame(20, 6, 24, 54)}${glass(23, 9, 18, 48)}${knob(38, 34)}` },
  { id: "door_glass_double", type: "door", style: "glass_double", width: 1.6, icon: `${floor}${frame(12, 6, 40, 54)}${glass(15, 9, 16, 48)}${glass(33, 9, 16, 48)}${knob(29, 34)}${knob(35, 34)}` },
  { id: "door_entrance_strip", type: "door", style: "entrance_strip", width: 1.0, icon: `${floor}${frame(21, 6, 22, 54)}${white(23, 8, 18, 52)}${frosted(27, 14, 4, 40)}${knob(38, 34)}` },
  { id: "door_entrance_panes", type: "door", style: "entrance_panes", width: 1.0, icon: `${floor}${frame(21, 6, 22, 54)}${white(23, 8, 18, 52)}${[0, 1, 2, 3].map((i) => frosted(29.5, 12 + i * 8, 5, 5)).join("")}${knob(38, 38)}` },
  { id: "door_entrance_sidelight", type: "door", style: "entrance_sidelight", width: 1.4, icon: `${floor}${frame(14, 6, 36, 54)}${white(16, 8, 23, 52)}${frosted(41, 9, 7, 50)}${knob(35, 34)}` },
  { id: "door_sliding", type: "door", style: "sliding", width: 1.0, icon: `${floor}${frame(14, 8, 36, 52)}${leaf(26, 10, 22, 50)}<path d="M18 33h6" class="handle"/>` },
  { id: "door_sliding_glass", type: "door", style: "sliding_glass", width: 2.4, icon: `${floor}${frame(4, 6, 56, 54)}${glass(7, 9, 24, 48)}${glass(33, 9, 24, 48)}<path d="M14 33h10M50 33h-10" class="handle"/>` },
  { id: "garage_door", type: "garage_door", width: 2.5, icon: `${floor}${frame(4, 14, 56, 46)}${[0, 1, 2, 3, 4].map((i) => leaf(6, 16 + i * 8.8, 52, 7.6)).join("")}` },
  { id: "opening", type: "opening", width: 1.0, icon: `${floor}${frame(20, 10, 24, 50)}` },
  { id: "opening_arch", type: "opening", style: "arch", width: 1.2, icon: `${floor}<path d="M18 60V24a14 14 0 0 1 28 0v36" class="frame" fill="none"/>` },
  { id: "opening_round", type: "opening", style: "round", width: 2, sill: 0.05, height: 2, icon: `${floor}<circle cx="32" cy="35" r="23" class="frame"/>` },
  ...(
    [
      // modern
      { id: "window_panorama", type: "window", style: "fixed", design: "slim", width: 2.4, sill: 0, height: 2.4 },
      { id: "window_slim", type: "window", style: "slider", design: "slim", width: 2.6, sill: 0.3, height: 2 },
      { id: "window_steel", type: "window", style: "double", design: "bands", width: 1.4, sill: 0.4, height: 1.9 },
      { id: "window_ribbon", type: "window", style: "fixed", design: "slim", width: 2.4, sill: 1.6, height: 0.5 },
      { id: "window_reeded", type: "window", style: "single", design: "fluted", width: 0.8, sill: 1, height: 1.2 },
      // American
      { id: "window_colonial", type: "window", style: "hung", design: "grid", width: 0.95, sill: 0.8, height: 1.4 },
      { id: "window_farmhouse", type: "window", style: "double", design: "grid", color: "black", width: 1.6, sill: 0.7, height: 1.5 },
      { id: "window_craftsman", type: "window", style: "hung", design: "craftsman", width: 0.95, sill: 0.8, height: 1.4 },
      { id: "window_prairie", type: "window", style: "single", design: "prairie", color: "walnut", width: 0.9, sill: 0.7, height: 1.5 },
      // European
      { id: "window_bars", type: "window", style: "double", design: "cross", width: 1.2 },
      { id: "window_shutters", type: "window", style: "double", design: "cross", shutters: "green", width: 1.1 },
      { id: "window_french", type: "window", style: "double", design: "cross", head: "transom", shutters: "grey", width: 1.1, sill: 0.2, height: 2.2 },
      { id: "window_arched", type: "window", style: "double", design: "cross", head: "arch", width: 1.2, sill: 0.8, height: 1.7 },
      { id: "window_mediterranean", type: "window", style: "double", head: "arch", color: "blue", shutters: "blue", width: 1, height: 1.4 },
      { id: "window_leaded", type: "window", style: "double", design: "diamond", width: 1.2 },
      // Asian
      { id: "window_shoji", type: "window", style: "slider", design: "shoji", width: 1.6 },
      { id: "window_shoji_round", type: "window", style: "round", design: "shoji", width: 1.2, sill: 0.8, height: 1.2 },
      { id: "window_koshi", type: "window", style: "fixed", design: "koshi", width: 1.4 },
      { id: "window_hanok", type: "window", style: "double", design: "hanok", width: 1.3 },
      { id: "window_lattice", type: "window", style: "fixed", design: "lattice", width: 1.2, sill: 0.9, height: 1.2 },
      { id: "window_ice", type: "window", style: "fixed", design: "ice", width: 1.2, sill: 0.9, height: 1.2 },
      { id: "window_jali", type: "window", style: "fixed", design: "jali", head: "arch", width: 0.9, sill: 0.8, height: 1.5 },
      // modern
      { id: "door_flush", type: "door", style: "single", design: "flush", width: 0.9 },
      { id: "door_bar", type: "door", style: "single", design: "bar", width: 1.05, height: 2.2 },
      { id: "door_grooves", type: "door", style: "single", design: "grooves", color: "black", width: 1.05, height: 2.2 },
      { id: "door_slats", type: "door", style: "single", design: "slats", width: 1.05, height: 2.2 },
      { id: "door_pivot", type: "door", style: "pivot", design: "slats", color: "walnut", width: 1.4, height: 2.5 },
      { id: "door_steel", type: "door", style: "glass", design: "bands", width: 0.95 },
      { id: "door_loft", type: "door", style: "glass_double", design: "grid", color: "black", width: 1.6, height: 2.3 },
      { id: "door_reeded", type: "door", style: "sliding", design: "fluted", width: 1 },
      { id: "door_sliding_triple", type: "door", style: "sliding_triple", design: "fluted", width: 1.6, height: 2.3 },
      { id: "door_folding", type: "door", style: "folding", design: "slim", width: 3, height: 2.3 },
      { id: "door_genkan", type: "door", style: "sliding_glass", design: "koshi", color: "anthracite", width: 1.8, height: 2.2 },
      // American
      { id: "door_colonial", type: "door", style: "single", design: "panels_6", width: 0.9 },
      { id: "door_shaker", type: "door", style: "single", design: "shaker", width: 0.9 },
      { id: "door_craftsman", type: "door", style: "sidelights", design: "craftsman", width: 1.6 },
      { id: "door_farmhouse", type: "door", style: "single", design: "half_glass", color: "blue", width: 0.95 },
      { id: "door_midcentury", type: "door", style: "single", design: "lites", width: 1 },
      { id: "door_french", type: "door", style: "glass_double", design: "grid", width: 1.6 },
      { id: "door_barn", type: "door", style: "barn", design: "braced", width: 1 },
      { id: "door_dutch", type: "door", style: "dutch", design: "panels_4", color: "yellow", width: 0.9 },
      { id: "door_louvered", type: "door", style: "folding", design: "louvers", width: 1.4 },
      // European
      { id: "door_panelled", type: "door", style: "single", design: "panels_4", width: 0.9 },
      { id: "door_georgian", type: "door", style: "single", design: "panels_6", head: "fanlight", color: "black", width: 1.05, height: 2.6 },
      { id: "door_townhouse", type: "door", style: "double", design: "panels_4", head: "transom", color: "green", width: 1.5, height: 2.6 },
      { id: "door_cottage", type: "door", style: "single", design: "boards", head: "arch", width: 0.95, height: 2.2 },
      { id: "door_stable", type: "door", style: "dutch", design: "boards", color: "green", width: 1 },
      // Asian
      { id: "door_shoji", type: "door", style: "sliding_glass", design: "shoji", width: 1.8 },
      { id: "door_fusuma", type: "door", style: "sliding_glass", design: "fusuma", width: 1.8 },
      { id: "door_hanok", type: "door", style: "double", design: "hanok", width: 1.4 },
      { id: "door_lattice", type: "door", style: "folding", design: "lattice", width: 2.2, height: 2.3 },
      { id: "door_gate", type: "door", style: "double", design: "studded", width: 1.6 },
      { id: "door_carved", type: "door", style: "double", design: "carved", width: 1.3 },
      { id: "garage_raised", type: "garage_door", design: "raised", width: 2.5 },
      { id: "garage_carriage", type: "garage_door", design: "carriage", width: 2.5 },
      { id: "garage_glass", type: "garage_door", design: "glass", color: "anthracite", width: 2.5 },
      { id: "garage_slats", type: "garage_door", design: "slats", color: "silver", width: 2.5 },
      { id: "garage_boards", type: "garage_door", design: "boards", width: 2.5 },
    ] as Omit<OpeningPreset, "icon">[]
  ).map(drawn),
];

/** The preset an opening looks like (type and kind first, then its look, then the closest width and sill). */
export function presetOf(o: Pick<OpeningInput, "type" | "style" | "width" | "sill" | "height" | "design" | "color" | "head" | "shutters">): OpeningPreset | undefined {
  const kind = (p: OpeningPreset) => p.style ?? (p.type === "opening" ? "square" : "single");
  const type = o.type ?? "window";
  const style = o.style ?? (type === "opening" ? "square" : (type === "window" && o.width > 1.3) || (type === "door" && o.width > 1.4) ? "double" : "single");
  const same = OPENING_PRESETS.filter((p) => p.type === (o.type ?? "window") && kind(p) === style);
  // (one with another design is further off than one with none)
  const look = (p: OpeningPreset) => (p.design === o.design ? 0 : p.design ? 40 : 20) + (p.head === o.head ? 0 : 8) + (!p.shutters === !o.shutters ? 0 : 8) + (p.color === o.color ? 0 : 0.5);
  const score = (p: OpeningPreset) => look(p) + Math.abs(p.width - o.width) + Math.abs((p.sill ?? -1) - (o.sill ?? -1)) * 2;
  return same.sort((a, b) => score(a) - score(b))[0];
}

/** What choosing a preset changes on an opening (its own sill and height, or back to the defaults). */
export function applyPreset(p: OpeningPreset): Partial<OpeningInput> {
  return { type: p.type === "window" ? undefined : p.type, style: p.style, width: p.width, sill: p.sill, height: p.height, design: p.design, color: p.color, head: p.head, shutters: p.shutters };
}

/** An opening's kind, like the library's presets name it (e.g. "window_double"). */
export function kindOf(o: Pick<OpeningInput, "type" | "style" | "width">): string {
  const type = o.type ?? "window";
  const style = o.style ?? (type === "opening" ? "square" : (type === "window" && o.width > 1.3) || (type === "door" && o.width > 1.4) ? "double" : "single");
  if (type === "garage_door") return "garage_door";
  if (type === "opening") return style === "square" ? "opening" : `opening_${style}`;
  return style === "single" ? type : `${type}_${style}`;
}

/** The library's groups: the plain kinds, modern ones, those of a part of the world; openings (no door) and garage doors. */
export type OpeningGroup = "windows" | "windows_modern" | "windows_american" | "windows_european" | "windows_asian" | "doors" | "doors_modern" | "doors_american" | "doors_european" | "doors_asian" | "openings" | "other";
const IN: Partial<Record<OpeningGroup, string[]>> = {
  windows_modern: ["window_panorama", "window_slim", "window_steel", "window_ribbon", "window_reeded"],
  windows_american: ["window_colonial", "window_farmhouse", "window_craftsman", "window_prairie"],
  windows_european: ["window_bars", "window_shutters", "window_french", "window_arched", "window_mediterranean", "window_leaded"],
  windows_asian: ["window_shoji", "window_shoji_round", "window_koshi", "window_hanok", "window_lattice", "window_ice", "window_jali"],
  doors_modern: ["door_flush", "door_bar", "door_grooves", "door_slats", "door_pivot", "door_steel", "door_loft", "door_reeded", "door_sliding_triple", "door_folding", "door_genkan"],
  doors_american: ["door_colonial", "door_shaker", "door_craftsman", "door_farmhouse", "door_midcentury", "door_french", "door_barn", "door_dutch", "door_louvered"],
  doors_european: ["door_panelled", "door_georgian", "door_townhouse", "door_cottage", "door_stable"],
  doors_asian: ["door_shoji", "door_fusuma", "door_hanok", "door_lattice", "door_gate", "door_carved"],
};
const styled = new Set(Object.values(IN).flat());
const plain = (type: OpeningType) => OPENING_PRESETS.filter((p) => p.type === type && !styled.has(p.id));
const named = (id: OpeningGroup) => ({ id, presets: IN[id]!.map((x) => OPENING_PRESETS.find((p) => p.id === x)!) });
export const OPENING_GROUPS: { id: OpeningGroup; presets: OpeningPreset[] }[] = [
  { id: "windows", presets: plain("window") },
  ...(["windows_modern", "windows_american", "windows_european", "windows_asian"] as const).map(named),
  { id: "doors", presets: plain("door") },
  ...(["doors_modern", "doors_american", "doors_european", "doors_asian"] as const).map(named),
  { id: "openings", presets: plain("opening") },
  { id: "other", presets: plain("garage_door") },
];
