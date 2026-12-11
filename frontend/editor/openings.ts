// The door & window library: presets of an opening's type and size, each with a small
// front view. Sizes the preset leaves out come from the house's defaults.

import type { OpeningInput, OpeningStyle, OpeningType } from "../model/types";

export interface OpeningPreset {
  id: string;
  type: OpeningType;
  style?: OpeningStyle;
  width: number;
  sill?: number;
  height?: number;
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
];

/** The preset an opening looks like (type and kind first, then the closest width and sill). */
export function presetOf(o: Pick<OpeningInput, "type" | "style" | "width" | "sill" | "height">): OpeningPreset | undefined {
  const kind = (p: OpeningPreset) => p.style ?? (p.type === "opening" ? "square" : "single");
  const type = o.type ?? "window";
  const style = o.style ?? (type === "opening" ? "square" : (type === "window" && o.width > 1.3) || (type === "door" && o.width > 1.4) ? "double" : "single");
  const same = OPENING_PRESETS.filter((p) => p.type === (o.type ?? "window") && kind(p) === style);
  const score = (p: OpeningPreset) => Math.abs(p.width - o.width) + Math.abs((p.sill ?? -1) - (o.sill ?? -1)) * 2;
  return same.sort((a, b) => score(a) - score(b))[0];
}

/** What choosing a preset changes on an opening (its own sill and height, or back to the defaults). */
export function applyPreset(p: OpeningPreset): Partial<OpeningInput> {
  return { type: p.type === "window" ? undefined : p.type, style: p.style, width: p.width, sill: p.sill, height: p.height };
}

/** An opening's kind, like the library's presets name it (e.g. "window_double"). */
export function kindOf(o: Pick<OpeningInput, "type" | "style" | "width">): string {
  const type = o.type ?? "window";
  const style = o.style ?? (type === "opening" ? "square" : (type === "window" && o.width > 1.3) || (type === "door" && o.width > 1.4) ? "double" : "single");
  if (type === "garage_door") return "garage_door";
  if (type === "opening") return style === "arch" ? "opening_arch" : "opening";
  return style === "single" ? type : `${type}_${style}`;
}

/** The library's groups: windows, doors, openings (no door), and other (garage doors). */
export const OPENING_GROUPS: { id: "windows" | "doors" | "openings" | "other"; presets: OpeningPreset[] }[] = [
  { id: "windows", presets: OPENING_PRESETS.filter((p) => p.type === "window") },
  { id: "doors", presets: OPENING_PRESETS.filter((p) => p.type === "door") },
  { id: "openings", presets: OPENING_PRESETS.filter((p) => p.type === "opening") },
  { id: "other", presets: OPENING_PRESETS.filter((p) => p.type === "garage_door") },
];
