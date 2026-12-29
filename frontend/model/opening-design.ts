// How doors and windows look from the front: their sashes and leaves with glazing bars, panels,
// boards, lattices and studs, as flat shapes. The house in 3D (render/openings.ts) and the library's
// pictures (editor/openings.ts) are both drawn from these. Metres, from the opening's lower left corner.
import { clipHalfPlane } from "./geometry";
import type { OpeningStyle, OpeningType, Vec2 } from "./types";

/** How each kind of opening can open, or what shape it has. */
export const OPENING_STYLES: Record<OpeningType, OpeningStyle[]> = {
  window: ["single", "double", "triple", "fixed", "split", "split_single", "top_hung", "triangle", "hung", "slider", "round"],
  door: ["single", "double", "sliding", "sliding_glass", "lift_slide", "glass", "glass_double", "entrance_strip", "entrance_panes", "entrance_sidelight", "dutch", "barn", "folding", "sidelights", "sliding_triple", "pivot"],
  garage_door: ["single"],
  opening: ["square", "arch", "round"],
};
/** Designs by what they are for: a window's or a glass door's bars, a door's leaf, a garage door. */
export const OPENING_DESIGNS = {
  glass: ["slim", "bands", "fluted", "cross", "grid", "craftsman", "prairie", "diamond", "shoji", "koshi", "hanok", "lattice", "ice", "jali"],
  door: ["flush", "bar", "grooves", "lites", "slats", "slim", "bands", "fluted", "panels_6", "panels_4", "shaker", "craftsman", "half_glass", "boards", "braced", "louvers", "grid", "fusuma", "shoji", "hanok", "lattice", "studded", "carved"],
  garage: ["raised", "carriage", "glass", "slats", "boards"],
} as const;
export const ALL_DESIGNS: string[] = [...new Set(Object.values(OPENING_DESIGNS).flat())];
export type OpeningDesign = (typeof OPENING_DESIGNS)["glass" | "door" | "garage"][number];
export const OPENING_HEADS = ["arch", "fanlight", "transom"] as const;
export type OpeningHead = (typeof OPENING_HEADS)[number];
/** What frames, leaves and shutters are painted in (model/modern.ts FINISHES). */
export const OPENING_COLORS = ["white", "beige", "grey", "anthracite", "black", "silver", "oak", "pine", "walnut", "teak", "oak_dark", "brown", "red", "terracotta", "yellow", "green", "blue"];

/** The designs a kind of opening can have: a glass door's are a window's. */
export function designsFor(type: OpeningType, style: OpeningStyle): readonly OpeningDesign[] {
  if (type === "garage_door") return OPENING_DESIGNS.garage;
  if (type === "opening" || style === "triangle") return [];
  // (a leaf in two halves, the upper one glazed or of the same boards)
  if (style === "dutch") return ["panels_4", "shaker", "boards", "braced"];
  return type === "window" || ["glass", "glass_double"].includes(style) ? OPENING_DESIGNS.glass : ["sliding_glass", "lift_slide", "sliding_triple"].includes(style) ? [...OPENING_DESIGNS.glass, "fusuma"] : OPENING_DESIGNS.door;
}
/** The heads a kind can have: a round top, a glass fan or a pane over the leaf. */
export const headsFor = (type: OpeningType, style: OpeningStyle): readonly OpeningHead[] =>
  type === "garage_door" || type === "opening" || ["round", "triangle", "barn"].includes(style) ? [] : type === "window" ? ["arch", "transom"] : OPENING_HEADS;

/** What left or right means for a kind: which side its hinges are on, or which way it slides (none: it is the same both ways). */
export function sidedness(type: OpeningType, style: OpeningStyle): "hinge" | "slide" | undefined {
  if (type !== "window" && type !== "door") return;
  if (["sliding", "sliding_glass", "lift_slide", "slider", "sliding_triple", "barn"].includes(style)) return "slide";
  return ["double", "glass_double", "split", "fixed", "top_hung", "triangle", "hung", "round"].includes(style) ? undefined : "hinge";
}
/** Drawn with the moving leaf (or an entrance door's leaf) on the left: turned round for the right. */
const TURNED: OpeningStyle[] = ["sliding_glass", "lift_slide", "slider", "sliding_triple", "folding", "entrance_sidelight"];

/** The colour a design comes in when none is chosen. */
const OWN_COLOR: Partial<Record<OpeningDesign, string>> = { slim: "anthracite", bands: "black", fluted: "black", bar: "anthracite", grooves: "anthracite", lites: "terracotta", slats: "oak", diamond: "oak_dark", shoji: "pine", koshi: "oak_dark", hanok: "oak_dark", lattice: "oak_dark", ice: "oak_dark", jali: "beige", craftsman: "oak", boards: "oak", braced: "oak", fusuma: "black", studded: "red", carved: "teak" };
export const colorOf = (o: { design?: string; color?: string }) => o.color ?? OWN_COLOR[o.design as OpeningDesign] ?? "white";

export type Role = "leaf" | "shade" | "glass" | "frosted" | "paper" | "metal" | "steel" | "dark";
/** A flat shape `t` thick, `z` in front of the opening's middle. */
export interface Part {
  role: Role;
  pts: Vec2[];
  t: number;
  z?: number;
}
/** What moves as one: its place in the opening, and how it opens. */
export interface Sash {
  x: [number, number];
  y: [number, number];
  how: "swing" | "tilt" | "top" | "slide" | "lift" | "rise" | "fold" | "fixed";
  /** How far it slides, of its own width; for a folding leaf, the how manyth it is from the hinges. */
  reach?: number;
  parts: Part[];
}
export interface Front {
  fixed: Part[];
  sashes: Sash[];
  /** What lies on the wall beside it (a barn door's rail), on the side it opens to. */
  rail?: Part[];
  /** The wall round an arch or a circle, up to the opening's straight edges: convex pieces, their first side the curve's. */
  around?: Vec2[][];
}

const rect = (role: Role, x: number, y: number, w: number, h: number, t: number, z?: number): Part => ({ role, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], t, ...(z ? { z } : {}) });
const bar = (role: Role, a: Vec2, b: Vec2, w: number, t: number): Part => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [nx, ny] = [(-(b[1] - a[1]) / len) * (w / 2), ((b[0] - a[0]) / len) * (w / 2)];
  return { role, pts: [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], t };
};
const disc = (role: Role, x: number, y: number, r: number, t: number, n = 10): Part => ({ role, pts: Array.from({ length: n }, (_, i): Vec2 => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]), t });
/** A part cut to a convex outline (counter-clockwise). */
function within(p: Part, outline: Vec2[]): Part | null {
  let pts = p.pts;
  for (let i = 0; i < outline.length && pts.length; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % outline.length]];
    const n: Vec2 = [-(b[1] - a[1]), b[0] - a[0]];
    pts = clipHalfPlane(pts, n, -(n[0] * a[0] + n[1] * a[1]));
  }
  return pts.length >= 3 ? { ...p, pts } : null;
}
const many = (n: number, f: (i: number) => Part | Part[]): Part[] => Array.from({ length: Math.max(0, n) }, (_, i) => f(i)).flat();
const count = (len: number, each: number, least = 1) => Math.max(least, Math.round(len / each));

const T = 0.045; // a leaf's or a sash's thickness
const B = 0.022; // a glazing bar's width

type Box = [x: number, y: number, w: number, h: number];
/** The bars over a pane, each as (box) → parts. The pane itself is glass or paper (`slim`: nothing but the pane). */
const BARS: Partial<Record<OpeningDesign, (b: Box) => Part[]>> = {
  // a few bars across
  bands: ([x, y, w, h]) => many(count(h, 0.5, 2) - 1, (i) => rect("leaf", x, y + ((i + 1) * h) / count(h, 0.5, 2) - B / 2, w, B, 0.04)),
  // reeded glass: fine upright ribs one doesn't see through
  fluted: ([x, y, w, h]) => many(count(w, 0.032, 3), (i) => rect("frosted", x + ((i + 0.12) * w) / count(w, 0.032, 3), y, (w / count(w, 0.032, 3)) * 0.76, h, 0.026)),
  // one across in the upper third and one down the middle, as on old European windows
  cross: ([x, y, w, h]) => [...(w > 0.32 ? [rect("leaf", x + w / 2 - B / 2, y, B, h, 0.04)] : []), ...many(count(h, 0.5) - 1, (i) => rect("leaf", x, y + ((i + 1) * h) / count(h, 0.5) - B / 2, w, B, 0.04))],
  // small panes all over
  grid: ([x, y, w, h]) => {
    const [nx, ny] = [count(w, 0.28, 2), count(h, 0.34, 2)];
    return [...many(nx - 1, (i) => rect("leaf", x + ((i + 1) * w) / nx - B / 2, y, B, h, 0.04)), ...many(ny - 1, (i) => rect("leaf", x, y + ((i + 1) * h) / ny - B / 2, w, B, 0.04))];
  },
  // a row of small panes over a clear one
  craftsman: ([x, y, w, h]) => {
    const [n, top] = [count(w, 0.24, 2), Math.min(0.32, h * 0.35)];
    return [rect("leaf", x, y + h - top - B / 2, w, B, 0.04), ...many(n - 1, (i) => rect("leaf", x + ((i + 1) * w) / n - B / 2, y + h - top, B, top, 0.04))];
  },
  // lines along the edges, small squares in the corners
  prairie: ([x, y, w, h]) => {
    const e = Math.min(0.13, w * 0.24, h * 0.24);
    return [...[x + e, x + w - e].map((v) => rect("leaf", v - B / 2, y, B, h, 0.04)), ...[y + e, y + h - e].map((v) => rect("leaf", x, v - B / 2, w, B, 0.04))];
  },
  // leaded diamonds
  diamond: ([x, y, w, h]) => {
    const nx = count(w, 0.15, 2);
    const [dx, dy] = [w / nx, h / count(h, 0.22, 2)];
    const n = nx + Math.round(h / dy);
    const frame: Vec2[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    return many(n + 1, (i) => [bar("dark", [x + (i - Math.round(h / dy)) * dx, y], [x + i * dx, y + h], 0.009, 0.036), bar("dark", [x + i * dx, y], [x + (i - Math.round(h / dy)) * dx, y + h], 0.009, 0.036)]).flatMap((p) => within(p, frame) ?? []);
  },
  // Japanese paper on a light lattice
  shoji: ([x, y, w, h]) => {
    const [nx, ny] = [count(w, 0.21, 2), count(h, 0.27, 2)];
    return [...many(nx - 1, (i) => rect("leaf", x + ((i + 1) * w) / nx - 0.005, y, 0.01, h, 0.03)), ...many(ny - 1, (i) => rect("leaf", x, y + ((i + 1) * h) / ny - 0.005, w, 0.01, 0.03))];
  },
  // close upright bars, as on a Kyoto town house
  koshi: ([x, y, w, h]) => {
    const n = count(w, 0.065, 3);
    return [...many(n - 1, (i) => rect("leaf", x + ((i + 1) * w) / n - 0.013, y, 0.026, h, 0.05)), ...many(count(h, 0.6) - 1, (i) => rect("leaf", x, y + ((i + 1) * h) / count(h, 0.6) - 0.012, w, 0.024, 0.03))];
  },
  // Korean: close uprights, crossed by three bands of bars
  hanok: ([x, y, w, h]) => {
    const n = count(w, 0.06, 3);
    const each = Math.min(0.045, h / 22);
    return [...many(n - 1, (i) => rect("leaf", x + ((i + 1) * w) / n - 0.006, y, 0.012, h, 0.03)), ...[0.12, 0.5, 0.88].flatMap((at) => many(4, (i) => rect("leaf", x, y + h * at + (i - 1.5) * each - 0.006, w, 0.012, 0.03)))];
  },
  // Chinese: frames within frames, tied by short bars
  lattice: ([x, y, w, h]) => {
    const step = Math.max(0.055, Math.min(w, h) / 7);
    const n = Math.max(1, Math.floor(Math.min(w, h) / 2 / step - 0.35));
    const s = 0.016;
    const ringOf = (e: number) => [rect("leaf", x + e, y + e, w - 2 * e, s, 0.04), rect("leaf", x + e, y + h - e - s, w - 2 * e, s, 0.04), rect("leaf", x + e, y + e, s, h - 2 * e, 0.04), rect("leaf", x + w - e - s, y + e, s, h - 2 * e, 0.04)];
    const ties = (i: number) => {
      const e = i * step;
      const across = [0.25, 0.5, 0.75].filter((_, k) => (i % 2 ? k !== 1 : k === 1 || w > 0.5));
      return across.flatMap((k) => [
        ...[y + e, y + h - e - step].map((v) => rect("leaf", x + e + (w - 2 * e) * k - s / 2, v, s, step, 0.04)),
        ...[x + e, x + w - e - step].map((v) => rect("leaf", v, y + e + (h - 2 * e) * k - s / 2, step, s, 0.04)),
      ]);
    };
    return [...many(n, (i) => ringOf((i + 1) * step)), ...many(n, ties)];
  },
  // Chinese cracked ice: a pane broken again and again
  ice: ([x, y, w, h]) => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out: Part[] = [];
    const split = (poly: Vec2[], area: number) => {
      const size = Math.abs(poly.reduce((a, p, i) => a + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0)) / 2;
      if (size < area * (0.7 + rand() * 0.7)) return;
      // from the middle of its longest side to one across, a little off
      const lens = poly.map((p, i) => Math.hypot(poly[(i + 1) % poly.length][0] - p[0], poly[(i + 1) % poly.length][1] - p[1]));
      const i = lens.indexOf(Math.max(...lens));
      const on = (k: number, t: number): Vec2 => [poly[k][0] + (poly[(k + 1) % poly.length][0] - poly[k][0]) * t, poly[k][1] + (poly[(k + 1) % poly.length][1] - poly[k][1]) * t];
      const a = on(i, 0.35 + rand() * 0.3);
      const b = on((i + Math.floor(poly.length / 2)) % poly.length, 0.25 + rand() * 0.5);
      out.push(bar("leaf", a, b, 0.013, 0.04));
      const n: Vec2 = [-(b[1] - a[1]), b[0] - a[0]];
      const c = -(n[0] * a[0] + n[1] * a[1]);
      split(clipHalfPlane(poly, n, c), area);
      split(clipHalfPlane(poly, [-n[0], -n[1]], -c), area);
    };
    split([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Math.max(0.012, (w * h) / 34));
    return out;
  },
  // an Indian or Arabian screen: stars cut through a slab
  jali: ([x, y, w, h]) => {
    const nx = count(w, 0.13, 2);
    const s = w / nx;
    const ny = count(h, s);
    const frame: Vec2[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const sy = h / ny;
    return many(nx * ny, (k) => {
      const [cx, cy] = [x + ((k % nx) + 0.5) * s, y + (Math.floor(k / nx) + 0.5) * sy];
      return many(8, (i) => {
        const at = (j: number): Vec2 => [cx + Math.cos((j * Math.PI) / 4 + Math.PI / 8) * s * 0.36, cy + Math.sin((j * Math.PI) / 4 + Math.PI / 8) * sy * 0.36];
        const far: Vec2 = [cx + Math.cos((i * Math.PI) / 4 + Math.PI / 4) * s * 0.72, cy + Math.sin((i * Math.PI) / 4 + Math.PI / 4) * sy * 0.72];
        return [bar("leaf", at(i), at(i + 1), 0.018, 0.05), bar("leaf", at(i), far, 0.016, 0.05)];
      });
    }).flatMap((p) => within(p, frame) ?? []);
  },
};
const PAPER = new Set(["shoji", "hanok"]);

/** A pane with its bars in a frame `e` wide. */
function glazed(design: string | undefined, [x, y, w, h]: Box, e: number): Part[] {
  const inner: Box = [x + e, y + e, Math.max(0.02, w - 2 * e), Math.max(0.02, h - 2 * e)];
  const pane = rect(PAPER.has(design ?? "") ? "paper" : "glass", ...inner, design === "jali" ? 0.006 : 0.016);
  return [pane, ...frameOf([x, y, w, h], e, T), ...(BARS[design as OpeningDesign]?.(inner) ?? [])];
}
const frameOf = ([x, y, w, h]: Box, e: number, t: number, role: Role = "leaf"): Part[] => [rect(role, x, y, e, h, t), rect(role, x + w - e, y, e, h, t), rect(role, x + e, y, w - 2 * e, e, t), rect(role, x + e, y + h - e, w - 2 * e, e, t)];

/** A raised panel: a shaded groove round it. */
const panel = (x: number, y: number, w: number, h: number): Part[] => (w < 0.05 || h < 0.05 ? [] : [rect("shade", x, y, w, h, T + 0.004), rect("leaf", x + 0.018, y + 0.018, w - 0.036, h - 0.036, T + 0.009)]);
const slab = ([x, y, w, h]: Box, role: Role = "leaf") => rect(role, x, y, w, h, T - 0.004);
/** Upright boards with a dark gap between them. */
const boards = ([x, y, w, h]: Box, each = 0.13): Part[] => {
  const n = count(w, each, 2);
  return [slab([x, y, w, h], "shade"), ...many(n, (i) => rect("leaf", x + (i * w) / n + 0.003, y, w / n - 0.006, h, T))];
};

/** What a door's leaf looks like; `left`: its hinges are on the left (straps, braces and rings go by it). */
const LEAVES: Partial<Record<OpeningDesign, (b: Box, left: boolean) => Part[]>> = {
  flush: (b) => [slab(b)],
  // a slim strip of glass beside a bar handle as tall as a person
  bar: (b, left) => [slab(b), rect("frosted", left ? b[0] + b[2] * 0.62 : b[0] + b[2] * 0.26, b[1] + b[3] * 0.1, b[2] * 0.12, b[3] * 0.8, T + 0.004), ...pull(b, left)],
  // grooves across, set with thin steel
  grooves: (b, left) => [slab(b), ...[0.2, 0.4, 0.6, 0.8].map((k) => rect("steel", b[0], b[1] + b[3] * k - 0.004, b[2], 0.008, T + 0.002)), ...pull(b, left)],
  // mid-century: a column of wide panes
  lites: (b) => [slab(b), ...many(5, (i) => rect("frosted", b[0] + b[2] * 0.24, b[1] + b[3] * (0.12 + i * 0.165), b[2] * 0.52, b[3] * 0.105, T + 0.004))],
  // upright wooden slats from top to bottom
  slats: (b, left) => {
    const n = count(b[2], 0.05, 4);
    return [slab(b, "shade"), ...many(n, (i) => rect("leaf", b[0] + ((i + 0.16) * b[2]) / n, b[1], (b[2] / n) * 0.68, b[3], T + 0.018)), ...pull(b, left)];
  },
  panels_6: (b) => rows(b, [[0.1, 0.27, 2], [0.42, 0.3, 2], [0.78, 0.13, 2]]),
  panels_4: (b) => rows(b, [[0.1, 0.27, 2], [0.45, 0.47, 2]]),
  shaker: (b) => rows(b, [0, 1, 2, 3, 4].map((i): [number, number, number] => [0.075 + i * 0.178, 0.14, 1])),
  // three lights over a shelf, tall panels under it
  craftsman: ([x, y, w, h]) => {
    const e = Math.min(0.11, w * 0.13);
    const [g0, g1] = [y + h * 0.72, y + h - e];
    const n = 3;
    const gw = (w - 2 * e - (n - 1) * 0.03) / n;
    return [slab([x, y, w, h]), ...many(n, (i) => [rect("frosted", x + e + i * (gw + 0.03), g0, gw, g1 - g0, T + 0.004), ...panel(x + e + i * (gw + 0.03), y + 0.18, gw, h * 0.72 - 0.18 - 0.12)]), rect("leaf", x + e * 0.5, g0 - 0.055, w - e, 0.03, T + 0.05)];
  },
  // nine small panes over a panel
  half_glass: ([x, y, w, h]) => {
    const e = Math.min(0.11, w * 0.13);
    const box: Box = [x + e, y + h * 0.45, w - 2 * e, h * 0.55 - e];
    return [slab([x, y, w, h]), rect("frosted", ...box, T + 0.002), ...many(2, (i) => [rect("leaf", box[0] + ((i + 1) * box[2]) / 3 - 0.011, box[1], 0.022, box[3], T + 0.012), rect("leaf", box[0], box[1] + ((i + 1) * box[3]) / 3 - 0.011, box[2], 0.022, T + 0.012)]), ...panel(x + e, y + 0.16, w - 2 * e, h * 0.45 - 0.16 - 0.1)];
  },
  // a cottage door: boards on two iron straps
  boards: (b, left) => {
    const [x, y, w, h] = b;
    return [...boards(b), ...[0.16, 0.84].map((k) => rect("dark", left ? x : x + w * 0.3, y + h * k - 0.02, w * 0.7, 0.04, T + 0.012))];
  },
  // a barn door: boards in a frame, braced crosswise
  braced: (b) => {
    const [x, y, w, h] = b;
    const e = Math.min(0.1, w * 0.12);
    const t = T + 0.02;
    const mid = y + h * 0.5;
    const cross = (y0: number, y1: number): Part[] => [bar("leaf", [x + e, y0], [x + w - e, y1], e * 0.9, t - 0.002), bar("leaf", [x + e, y1], [x + w - e, y0], e * 0.9, t - 0.004)].flatMap((p) => within(p, [[x + e, y0], [x + w - e, y0], [x + w - e, y1], [x + e, y1]]) ?? []);
    return [...boards(b), ...frameOf(b, e, t), rect("leaf", x + e, mid - e / 2, w - 2 * e, e, t), ...cross(y + e, mid - e / 2), ...cross(mid + e / 2, y + h - e)];
  },
  louvers: (b) => {
    const [x, y, w, h] = b;
    const e = Math.min(0.07, w * 0.14);
    const mid = y + h * 0.48;
    const slats = (y0: number, y1: number) => many(count(y1 - y0, 0.045, 3), (i) => rect("leaf", x + e, y0 + (i * (y1 - y0)) / count(y1 - y0, 0.045, 3) + 0.006, w - 2 * e, (y1 - y0) / count(y1 - y0, 0.045, 3) - 0.012, T - 0.01));
    return [rect("shade", x + e, y + e, w - 2 * e, h - 2 * e, 0.012), ...frameOf(b, e, T), rect("leaf", x + e, mid - e / 2, w - 2 * e, e, T), ...slats(y + e, mid - e / 2), ...slats(mid + e / 2, y + h - e)];
  },
  // paper on both sides in a thin dark frame, a round pull
  fusuma: (b, left) => [rect("paper", b[0], b[1], b[2], b[3], 0.03), ...frameOf(b, 0.022, 0.036), disc("dark", left ? b[0] + b[2] - 0.09 : b[0] + 0.09, b[1] + b[3] * 0.47, 0.034, 0.04, 14), disc("metal", left ? b[0] + b[2] - 0.09 : b[0] + 0.09, b[1] + b[3] * 0.47, 0.024, 0.042, 14)],
  // the gate of a Chinese courtyard house: rows of gilded studs, a ring to knock with
  studded: (b, left) => {
    const [x, y, w, h] = b;
    const [nx, ny] = [count(w, 0.15, 3), count(h, 0.24, 4)];
    const rx = left ? x + w - 0.11 : x + 0.11;
    const ry = y + h * 0.5;
    return [
      slab(b),
      ...many(nx * ny, (k) => {
        const [cx, cy] = [x + (((k % nx) + 0.5) * w) / nx, y + ((Math.floor(k / nx) + 0.5) * h) / ny];
        return Math.hypot(cx - rx, cy - ry) < 0.12 ? [] : [disc("metal", cx, cy, 0.026, T + 0.03, 8), disc("metal", cx, cy, 0.015, T + 0.044, 8)];
      }),
      disc("metal", rx, ry, 0.065, T + 0.012, 16),
      disc("metal", rx, ry + 0.01, 0.03, T + 0.05, 10),
      ...many(12, (i) => bar("metal", [rx + Math.sin((i / 12) * Math.PI * 2) * 0.05, ry - 0.045 + Math.cos((i / 12) * Math.PI * 2) * 0.05], [rx + Math.sin(((i + 1) / 12) * Math.PI * 2) * 0.05, ry - 0.045 + Math.cos(((i + 1) / 12) * Math.PI * 2) * 0.05], 0.012, T + 0.06)),
    ];
  },
  // an Indian haveli's door: a grid of carved fields with brass bosses
  carved: (b) => {
    const [x, y, w, h] = b;
    const e = Math.min(0.06, w * 0.1);
    const [nx, ny] = [count(w - 2 * e, 0.2, 2), count(h - 2 * e, 0.24, 4)];
    const [cw, ch] = [(w - 2 * e) / nx, (h - 2 * e) / ny];
    return [
      slab(b, "shade"),
      ...frameOf(b, e, T + 0.012),
      ...many(nx * ny, (k) => {
        const [px, py] = [x + e + (k % nx) * cw, y + e + Math.floor(k / nx) * ch];
        const [cx, cy] = [px + cw / 2, py + ch / 2];
        return [...frameOf([px, py, cw, ch], 0.014, T + 0.02), { role: "leaf" as Role, pts: [[cx - cw * 0.3, cy], [cx, cy - ch * 0.3], [cx + cw * 0.3, cy], [cx, cy + ch * 0.3]] as Vec2[], t: T + 0.01 }, disc("metal", cx, cy, 0.02, T + 0.028, 8)];
      }),
    ];
  },
};
/** A long steel bar to pull, on the side away from the hinges. */
const pull = ([x, y, w, h]: Box, left: boolean): Part[] => {
  const hx = left ? x + w - 0.1 : x + 0.1;
  const [y0, y1] = [y + h * 0.22, y + h * 0.8];
  return [...[y0 + 0.12, y1 - 0.12].map((v) => rect("steel", hx - 0.01, v - 0.01, 0.02, 0.02, T + 0.09)), rect("steel", hx - 0.015, y0, 0.03, y1 - y0, 0.03, T / 2 + 0.05), rect("steel", hx - 0.015, y0, 0.03, y1 - y0, 0.03, -(T / 2 + 0.05))];
};
/** Rows of raised panels: from, how high (of the leaf), how many beside each other. */
function rows([x, y, w, h]: Box, list: [number, number, number][]): Part[] {
  const e = Math.min(0.11, w * 0.13);
  return [slab([x, y, w, h]), ...list.flatMap(([from, high, n]) => many(n, (i) => { const pw = (w - 2 * e - (n - 1) * e * 0.8) / n; return panel(x + e + i * (pw + e * 0.8), y + h * from, pw, h * high); }))];
}
/** A leaf that is half lattice, half panel (shoji and Asian lattices keep the feet off the paper). */
const footed = (design: string, [x, y, w, h]: Box): Part[] => {
  const foot = Math.min(h * (design === "lattice" ? 0.36 : 0.2), design === "lattice" ? 0.85 : 0.42);
  return [...glazed(design, [x, y + foot, w, h - foot], 0.035), slab([x, y, w, foot]), ...panel(x + 0.05, y + 0.06, w - 0.1, foot - 0.09)];
};

const GLASS_DOORS = ["glass", "glass_double", "sliding_glass", "lift_slide", "sliding_triple"];
/** Designs that make a glass door of any leaf. */
const PANES = ["slim", "bands", "fluted", "grid"];
/** Whether light gets through it closed. */
export const isGlazed = (o: { type: OpeningType; style: OpeningStyle; design?: string }) => o.type === "window" || (o.type === "door" && (GLASS_DOORS.includes(o.style) ? o.design !== "fusuma" : [...PANES, "shoji", "hanok", "lattice"].includes(o.design ?? "")));

/** One leaf of a door. */
function leafParts(o: Look, b: Box, left: boolean): Part[] {
  const design = o.design as OpeningDesign | undefined;
  if (design && ["shoji", "hanok", "lattice"].includes(design)) return footed(design, b);
  // (modern ones in slim frames)
  if (design && PANES.includes(design)) return glazed(design, b, design === "grid" ? 0.045 : 0.03);
  if (GLASS_DOORS.includes(o.style) && design !== "fusuma") return glazed(design, b, 0.06);
  const parts = design && LEAVES[design] ? LEAVES[design]!(b, left) : [slab(b)];
  if (!design || ["fusuma", "studded", "louvers", "bar", "grooves", "slats"].includes(design)) return parts;
  // a handle on the side away from the hinges
  const hx = left ? b[0] + b[2] - 0.07 : b[0] + 0.07;
  return [...parts, disc("metal", hx, Math.min(b[1] + 1, b[1] + b[3] * 0.6), 0.02, T + 0.09, 10)];
}

export interface Look {
  type: OpeningType;
  style: OpeningStyle;
  design?: string;
  color?: string;
  head?: string;
  shutters?: string;
  split?: number;
  hinge?: "left" | "right";
}

const ARC = 24;
/** How many leaves a folding door has: pairs, each leaf up to about a metre. */
export const foldingLeaves = (w: number) => 2 * count(w, 1.4);
/** The wall between a stretch of a curve and the opening's straight top (or bottom). */
const corner = (a: Vec2, b: Vec2, y: number): Vec2[] => [a, b, [b[0], y], [a[0], y]];
/** An opening's front: its frame, and the sashes or leaves in it. `left`: the hinges of a single one are on the left. */
export function openingFront(o: Look, w: number, h: number, left = o.hinge !== "right"): Front {
  if (!left && TURNED.includes(o.style)) {
    const turn = (parts: Part[]) => parts.map((p) => ({ ...p, pts: p.pts.map(([x, y]): Vec2 => [w - x, y]).reverse() }));
    const front = openingFront(o, w, h, true);
    return { ...front, fixed: turn(front.fixed), sashes: front.sashes.map((s) => ({ ...s, x: [w - s.x[1], w - s.x[0]], parts: turn(s.parts) })) };
  }
  if (o.type === "garage_door") return { fixed: garage(o.design, w, h), sashes: [] };
  if (o.type === "opening" && o.style === "arch") {
    const r = Math.min(w / 2, h);
    const at = (i: number): Vec2 => [w / 2 + Math.cos((i / ARC) * Math.PI) * (w / 2), h - r + Math.sin((i / ARC) * Math.PI) * r];
    return { fixed: [], sashes: [], around: Array.from({ length: ARC }, (_, i) => corner(at(i), at(i + 1), h)) };
  }
  if (o.style === "round") {
    // a round window (or a moon gate: only its ring)
    const [cx, cy] = [w / 2, h / 2];
    const at = (i: number, k = 1): Vec2 => [cx + Math.cos((i / 36) * Math.PI * 2) * (w / 2) * k, cy + Math.sin((i / 36) * Math.PI * 2) * (h / 2) * k];
    const e = o.type === "opening" ? 0.05 : 0.06;
    const ringed = many(36, (i): Part => ({ role: "leaf", pts: [at(i), at(i + 1), at(i + 1, 1 - (2 * e) / w), at(i, 1 - (2 * e) / w)], t: o.type === "opening" ? 0 : 0.08 }));
    const around = Array.from({ length: 36 }, (_, i) => corner(at(i), at(i + 1), i < 18 ? h : 0));
    if (o.type === "opening") return { fixed: ringed, sashes: [], around };
    const inside = Array.from({ length: 36 }, (_, i) => at(i, 1 - e / w));
    const all = [rect(PAPER.has(o.design ?? "") ? "paper" : "glass", 0, 0, w, h, 0.016), ...(BARS[o.design as OpeningDesign]?.([0, 0, w, h]) ?? [])];
    return { fixed: [...all.flatMap((p) => within(p, inside) ?? []), ...ringed], sashes: [], around };
  }
  const e = o.style === "barn" || o.style === "sliding" ? 0 : o.type === "window" ? 0.05 : 0.04;
  const fixed: Part[] = [];
  let top = h;
  let around: Front["around"];
  let outline: Vec2[] | undefined;
  if (o.head === "arch" || o.head === "fanlight") {
    const rise = Math.min(w / 2, h * 0.45);
    const spring = h - rise;
    const at = (i: number, by = 0): Vec2 => [w / 2 + Math.cos((i / ARC) * Math.PI) * (w / 2 - by), spring + Math.sin((i / ARC) * Math.PI) * (rise - by)];
    around = Array.from({ length: ARC }, (_, i) => corner(at(i), at(i + 1), h));
    fixed.push(rect("leaf", 0, 0, e, spring, 0.08), rect("leaf", w - e, 0, e, spring, 0.08), ...many(ARC, (i): Part => ({ role: "leaf", pts: [at(i), at(i + 1), at(i + 1, e), at(i, e)], t: 0.08 })));
    if (o.head === "fanlight") {
      // a bar over the leaf, rays of glass above it
      top = spring;
      const inner = [[w - e, spring], ...Array.from({ length: ARC + 1 }, (_, i) => at(i, e)), [e, spring]] as Vec2[];
      fixed.push({ role: "glass", pts: inner, t: 0.016 }, rect("leaf", 0, spring - 0.03, w, 0.06, 0.09));
      for (const i of [5, 10, 14, 19]) fixed.push(bar("leaf", [w / 2 + Math.cos((i / ARC) * Math.PI) * w * 0.12, spring + Math.sin((i / ARC) * Math.PI) * rise * 0.24], at(i, e), 0.018, 0.04));
      fixed.push(...many(ARC / 2, (i) => { const p = (k: number): Vec2 => [w / 2 + Math.cos((k / (ARC / 2)) * Math.PI) * w * 0.12, spring + Math.sin((k / (ARC / 2)) * Math.PI) * rise * 0.24]; return bar("leaf", p(i), p(i + 1), 0.018, 0.04); }));
    } else outline = [[e, 0], [w - e, 0], ...Array.from({ length: ARC + 1 }, (_, i) => at(i, e))];
  } else {
    if (e) fixed.push(rect("leaf", 0, 0, e, h, 0.08), rect("leaf", w - e, 0, e, h, 0.08), rect("leaf", 0, h - e, w, e, 0.08));
    if (o.head === "transom") {
      const high = Math.min(0.4, h * 0.22);
      top = h - high;
      fixed.push(rect("leaf", 0, top - 0.025, w, 0.05, 0.09), rect("glass", e, top, w - 2 * e, high - e, 0.016), ...many(count(w, 0.4) - 1, (i) => rect("leaf", ((i + 1) * w) / count(w, 0.4) - B / 2, top, B, high, 0.04)));
    }
  }
  const window = o.type === "window";
  const y0 = window ? e : 0;
  if (window) fixed.push(rect("leaf", 0, 0, w, e, 0.1));
  const x0 = e;
  const x1 = w - e;
  const y1 = top - (o.head === "arch" ? 0 : o.head ? 0.03 : e);
  const s = 0.045;
  const sashes: Sash[] = [];
  const add = (a: number, b: number, c: number, d: number, how: Sash["how"], parts: (box: Box) => Part[], z = 0, reach?: number) => {
    const list = parts([a, c, b - a, d - c]).flatMap((p) => (outline ? (within(p, outline) ?? []) : p));
    sashes.push({ x: [a, b], y: [c, d], how, ...(reach === undefined ? {} : { reach }), parts: z ? list.map((p) => ({ ...p, z: (p.z ?? 0) + z })) : list });
  };
  const pane = (b: Box) => glazed(o.design, b, o.design === "slim" || o.design === "bands" ? 0.025 : s);
  const door = (l: boolean) => (b: Box) => leafParts(o, b, l);
  const mid = w / 2;
  const third = (x1 - x0) / 3;
  switch (o.style) {
    case "hung": {
      // the lower sash slides up before the upper one
      const m = (y0 + y1) / 2;
      add(x0, x1, m - 0.02, y1, "fixed", pane, -0.018);
      // (the row of small panes belongs to the upper sash)
      add(x0, x1, y0, m + 0.02, "rise", (b) => glazed(o.design === "craftsman" ? undefined : o.design, b, s), 0.018);
      break;
    }
    case "slider":
      add(x0, mid + 0.02, y0, y1, "slide", pane, 0.018);
      add(mid - 0.02, x1, y0, y1, "fixed", pane, -0.018);
      break;
    case "triple":
      for (let i = 0; i < 3; i++) add(x0 + i * third, x0 + (i + 1) * third, y0, y1, "tilt", pane);
      break;
    case "split":
    case "split_single": {
      const at = Math.min(o.split ?? h / 2, y1 - 0.1);
      add(x0, x1, y0, at, "fixed", pane);
      if (o.style === "split_single") add(x0, x1, at, y1, "tilt", pane);
      else (add(x0, mid, at, y1, "tilt", pane), add(mid, x1, at, y1, "tilt", pane));
      break;
    }
    case "double":
      if (window) (add(x0, mid, y0, y1, "tilt", pane), add(mid, x1, y0, y1, "tilt", pane));
      else (add(x0, mid - 0.003, 0, y1, "swing", door(true)), add(mid + 0.003, x1, 0, y1, "swing", door(false)));
      break;
    case "glass_double":
      add(x0, mid - 0.003, 0, y1, "swing", door(true));
      add(mid + 0.003, x1, 0, y1, "swing", door(false));
      break;
    case "sliding_glass":
    case "lift_slide":
      add(x0, mid + 0.03, 0, y1, o.style === "lift_slide" ? "lift" : "slide", door(true), 0.02);
      add(mid - 0.03, x1, 0, y1, "fixed", door(false), -0.02);
      break;
    case "sliding_triple": {
      // three leaves on three tracks: the first two slide before the last one
      const each = (x1 - x0) / 3;
      for (let i = 0; i < 3; i++) add(x0 + i * each - (i ? 0.02 : 0), x0 + (i + 1) * each + (i < 2 ? 0.02 : 0), 0, y1, i < 2 ? "slide" : "fixed", door(true), (1 - i) * 0.035, i < 2 ? (2 - i) * 0.93 : undefined);
      break;
    }
    case "dutch": {
      const m = Math.min(1.1, y1 * 0.52);
      add(x0, x1, 0, m - 0.004, "swing", door(left));
      add(x0, x1, m + 0.004, y1, "swing", (b) => (o.design && !["boards", "braced"].includes(o.design) ? leafParts({ ...o, design: "half_glass" }, [b[0], b[1] - b[3] * 0.8, b[2], b[3] * 1.8], left).flatMap((p) => within(p, [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]]) ?? []) : leafParts(o, b, left)));
      break;
    }
    case "folding": {
      // pairs of leaves hinged to each other, folded together on the hinge side
      const n = foldingLeaves(w);
      const lw = (x1 - x0) / n;
      for (let i = 0; i < n; i++) add(x0 + i * lw + 0.003, x0 + (i + 1) * lw - 0.003, 0, y1, "fold", door(i % 2 === 0), 0, i);
      break;
    }
    case "sidelights": {
      const side = Math.min(0.35, (x1 - x0) * 0.22);
      for (const x of [x0, x1 - side]) fixed.push(...glazed("grid", [x, 0.45, side, y1 - 0.45], 0.03), slab([x, 0, side, 0.45]), ...panel(x + 0.04, 0.08, side - 0.08, 0.3));
      add(x0 + side + 0.03, x1 - side - 0.03, 0, y1, "swing", door(left));
      for (const x of [x0 + side, x1 - side - 0.03]) fixed.push(rect("leaf", x, 0, 0.03, y1, 0.09));
      break;
    }
    case "entrance_sidelight": {
      const at = x0 + (x1 - x0) * 0.72;
      fixed.push(...glazed(undefined, [at, 0, x1 - at, y1], 0.035));
      add(x0, at, 0, y1, "swing", door(left));
      break;
    }
    default:
      if (window) add(x0, x1, y0, y1, o.style === "fixed" ? "fixed" : o.style === "top_hung" ? "top" : "tilt", pane);
      else add(x0, x1, 0, y1, o.style === "sliding" || o.style === "barn" ? "slide" : "swing", door(left));
  }
  if (o.style !== "barn") return { fixed, sashes, around };
  // the leaf hangs before the wall, a little larger than its hole, from a rail it slides along
  const [from, to] = left ? [-0.06, 2 * w] : [-w, w + 0.06];
  const rollers = [0.18, 0.82].flatMap((k) => [rect("dark", w * k - 0.02, h - 0.12, 0.04, 0.27, 0.06), disc("dark", w * k, h + 0.17, 0.05, 0.05, 16)]);
  sashes[0] = { x: [-0.05, w + 0.05], y: [0.01, h + 0.05], how: "slide", reach: 0.95, parts: [...door(left)([-0.05, 0.01, w + 0.1, h + 0.04]), ...rollers] };
  const rail = [rect("dark", from, h + 0.13, to - from, 0.045, 0.02)];
  return { fixed: [], sashes, rail };
}

/** The line round an opening: its rectangle, with a round top, or a circle. */
export function openingOutline(o: Look, w: number, h: number): Vec2[] {
  const { around } = isDesigned(o) ? openingFront(o, w, h) : { around: undefined };
  if (!around) return [[0, 0], [w, 0], [w, h], [0, h]];
  const curve = [...around.map((p) => p[0]), around.at(-1)![1]];
  return o.style === "round" ? curve : [[0, 0], [w, 0], ...curve];
}

/** A garage door: sections or slats across, a carriage house's leaves. */
function garage(design: string | undefined, w: number, h: number): Part[] {
  const t = 0.05;
  const n = count(h, 0.53, 3);
  const nx = count(w, 0.62, 3);
  const seams = many(n - 1, (i) => rect("shade", 0, ((i + 1) * h) / n - 0.004, w, 0.008, t + 0.004));
  const field = (i: number, j: number, role: Role): Part[] => {
    const [cw, ch] = [w / nx, h / n];
    const [x, y] = [i * cw + 0.06, j * ch + 0.09];
    return role === "leaf" ? [rect("shade", x, y, cw - 0.12, ch - 0.18, t + 0.004), rect("leaf", x + 0.025, y + 0.025, cw - 0.17, ch - 0.23, t + 0.01)] : [rect(role, x, y, cw - 0.12, ch - 0.18, t + 0.004)];
  };
  switch (design) {
    case "raised":
      return [rect("leaf", 0, 0, w, h, t), ...seams, ...many(n * nx, (k) => field(k % nx, Math.floor(k / nx), Math.floor(k / nx) === n - 1 ? "frosted" : "leaf"))];
    case "glass":
      return [rect("leaf", 0, 0, w, h, t), ...many(n * nx, (k) => { const [cw, ch] = [w / nx, h / n]; return rect("frosted", (k % nx) * cw + 0.025, Math.floor(k / nx) * ch + 0.025, cw - 0.05, ch - 0.05, t + 0.004); })];
    case "slats":
      return [rect("shade", 0, 0, w, h, t), ...many(count(h, 0.09), (i) => rect("leaf", 0, (i * h) / count(h, 0.09) + 0.004, w, h / count(h, 0.09) - 0.008, t + 0.01))];
    case "boards":
      return [rect("shade", 0, 0, w, h, t), ...many(count(w, 0.12), (i) => rect("leaf", (i * w) / count(w, 0.12) + 0.003, 0, w / count(w, 0.12) - 0.006, h, t + 0.008)), rect("dark", w / 2 - 0.07, h * 0.42, 0.14, 0.03, t + 0.05)];
    case "carriage": {
      // looks like two swinging leaves: windows on top, braces below, iron straps
      const top = h * 0.72;
      return [
        rect("leaf", 0, 0, w, h, t),
        ...[0, 1].flatMap((i) => {
          const [x, lw, e] = [(i * w) / 2 + 0.02, w / 2 - 0.04, 0.1];
          const inner: Box = [x + e, e, lw - 2 * e, top - 1.5 * e];
          const frame: Vec2[] = [[inner[0], inner[1]], [inner[0] + inner[2], inner[1]], [inner[0] + inner[2], inner[1] + inner[3]], [inner[0], inner[1] + inner[3]]];
          return [
            ...many(count(inner[2], 0.13), (k) => rect("shade", inner[0] + (k * inner[2]) / count(inner[2], 0.13), inner[1], 0.006, inner[3], t + 0.004)),
            ...frameOf([x, 0.01, lw, h - 0.02], e, t + 0.018),
            rect("leaf", x + e, top - e / 2, lw - 2 * e, e, t + 0.018),
            ...[bar("leaf", frame[0], frame[2], e * 0.85, t + 0.016), bar("leaf", frame[1], frame[3], e * 0.85, t + 0.014)].flatMap((p) => within(p, frame) ?? []),
            ...many(4, (k) => rect("frosted", x + e + 0.02 + (k * (lw - 2 * e)) / 4, top + e / 2 + 0.02, (lw - 2 * e) / 4 - 0.04, h - top - 1.5 * e - 0.04, t + 0.006)),
            ...[0.16, 0.84].map((k) => rect("dark", i ? x + lw * 0.55 : x, h * k - 0.022, lw * 0.45, 0.044, t + 0.026)),
            rect("dark", i ? x + 0.03 : x + lw - 0.05, h * 0.42, 0.02, 0.22, t + 0.05),
          ];
        }),
      ];
    }
    default:
      return [rect("leaf", 0, 0, w, h, t), ...seams];
  }
}

/** Shutters folded open beside a window: louvred leaves, each half as wide as the window. */
export function shutters(w: number, h: number): { x: number; parts: Part[] }[] {
  const lw = Math.min(0.6, w / 2);
  return [-lw - 0.03, w + 0.03].map((x) => ({ x, parts: LEAVES.louvers!([x, 0, lw, h], true) }));
}

/** Whether it is drawn from its front here, or as it was before it had designs. */
export const isDesigned = (o: Look) =>
  (o.type === "opening" && o.style === "arch") || o.style !== "triangle" && (!!o.design || !!o.color || !!o.head || !!o.shutters || ["hung", "slider", "round", "dutch", "barn", "folding", "sidelights", "sliding_triple", "pivot"].includes(o.style));
