// The textures of the surface finishes (model/finishes.ts), drawn once in code at their
// real size: planks about 18 cm wide, tiles 60 cm, bricks 21.5 × 6.5 cm, acoustic slats
// 2.7 cm. Texture coordinates are metres (floors: the plan; walls: along and up), so a
// pattern runs on across rooms and wall pieces.

import * as THREE from "three";
import { photoUrl } from "../ha/photos";
import { FINISHES_BY_ID, TEXTURE_COLOR, isTexture, photoFinish } from "../model/finishes";
import { seam } from "./seam";

const SIZE = 512;

/** Metres one texture covers, by finish (default 2). */
const SPAN: Record<string, number> = {
  acoustic_oak: 1,
  veneer_birch: 1,
  veneer_pine: 1,
  veneer_beech: 1,
  veneer_cherry: 1,
  veneer_teak: 1,
  veneer_oak_dark: 1,
  cork: 1,
  bamboo: 1,
  granite: 1,
  marble_black: 2,
  acoustic_walnut: 1,
  acoustic_black: 1,
  tile_subway: 1,
  tile_zellige: 1,
  tile_hex: 1,
  tile_cement: 1.2,
  brick_red: 2,
  brick_white: 2,
  brick_grey: 2,
  beadboard: 1,
  wallpaper_stripes: 1,
  wallpaper_leaves: 1,
  tile_checker: 1.2,
  terrazzo: 1,
  oak_herringbone: 1.2,
  oak_chevron: 1.2,
  parquet_squares: 1.2,
  sisal: 0.5,
  carpet: 1,
  carpet_grey: 1,
  gravel: 1,
  lawn: 1.5,
  bark: 0.6,
  bark_birch: 1,
  cobbles: 1,
};

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
type Painter = (c: Ctx, px: (m: number) => number, base: THREE.Color, rnd: () => number) => void;

/** The base colour lighter (k > 0) or darker (k < 0). */
const tone = (base: THREE.Color, k: number) => base.clone().lerp(new THREE.Color(k > 0 ? "#ffffff" : "#000000"), Math.min(1, Math.abs(k))).getStyle();

function speckle(c: Ctx, base: THREE.Color, rnd: () => number, count: number, spread: number, size = 2) {
  // (thousands of them: in the copies around the texture only those that reach into it)
  const { e, f } = c.getTransform();
  for (let i = 0; i < count; i++) {
    const [k, x, y, w, h] = [(rnd() - 0.5) * spread, rnd() * SIZE, rnd() * SIZE, size * (0.5 + rnd()), size * (0.5 + rnd())];
    if (x + e > SIZE || y + f > SIZE || x + e + w < 0 || y + f + h < 0) continue;
    c.fillStyle = tone(base, k);
    c.fillRect(x, y, w, h);
  }
}

function grainLines(c: Ctx, base: THREE.Color, rnd: () => number, x: number, y: number, w: number, h: number, horizontal: boolean) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let i = 0; i < (horizontal ? h : w) / 2.2; i++) {
    c.strokeStyle = tone(base, (rnd() - 0.6) * 0.25);
    c.lineWidth = 0.6 + rnd();
    c.beginPath();
    const off = rnd() * (horizontal ? h : w);
    const wave = rnd() * 3;
    for (let t = 0; t <= 1.001; t += 0.1) {
      const along = (horizontal ? x : y) + t * (horizontal ? w : h);
      const across = (horizontal ? y : x) + off + Math.sin(t * Math.PI * 2 + i) * wave;
      if (horizontal) c.lineTo(along, across);
      else c.lineTo(across, along);
    }
    c.stroke();
  }
  c.restore();
}

/** Lengths that fill a row and meet themselves where the texture repeats: [start, length]. */
function row(px: (m: number) => number, rnd: () => number, min: number, more: number): [number, number][] {
  const start = -rnd() * px(min + more / 2);
  const out: [number, number][] = [];
  for (let x = start; x < start + SIZE - 1; x += out.at(-1)![1]) {
    const [len, left] = [px(min + rnd() * more), start + SIZE - x];
    out.push([x, left - len < px(min / 2) ? left : len]);
  }
  return out;
}

/** A line wandering from one edge to the other, ending where it began: [across, along]. */
function wander(rnd: () => number, from: number, sway: number, step: number, more: number): [number, number][] {
  const at: [number, number][] = [[from, 0]];
  for (let [x, y] = at[0]; y < SIZE; at.push([x, y])) {
    const next = y + step + rnd() * more;
    // (the last one never so short that it turns into a kink)
    const to = next > SIZE - step ? SIZE : next;
    x += (rnd() - 0.5) * sway;
    y = to;
  }
  const drift = at.at(-1)![0] - from;
  return at.map(([x, y]) => [x - (drift * y) / SIZE, y]);
}

/**
 * A wood's figure along x: growth rings as long lines, bent round knots and rising to
 * points (cathedrals) here and there.
 */
interface Figure {
  /** How many lines cross the texture, how strong they are (0-1) and how much they wander (px). */
  lines: number;
  contrast: number;
  wave: number;
  /** Pointed figures down the middle of a board, and knots. */
  cathedrals?: number;
  knots?: number;
  /** Short dashes: beech's flecks, an open grain's pores (dark ones). */
  flecks?: number;
  pores?: number;
}
function figure(c: Ctx, b: THREE.Color, rnd: () => number, { lines, contrast, wave, cathedrals = 0, knots = 0, flecks = 0, pores = 0 }: Figure) {
  c.fillStyle = b.getStyle();
  c.fillRect(0, 0, SIZE, SIZE);
  const TAU = Math.PI * 2;
  // softly lighter and darker across the grain first
  const [q1, q2, q3] = [rnd() * TAU, rnd() * TAU, rnd() * TAU];
  for (let y = 0; y < SIZE; y += 2) {
    const t = (y / SIZE) * TAU;
    // (brighter in the wood's own colour: towards white it turns chalky)
    c.fillStyle = b.clone().multiplyScalar(1 + contrast * 0.17 * (Math.sin(t * 2 + q1) + 0.8 * Math.sin(t * 5 + q2) + 0.6 * Math.sin(t * 11 + q3))).getStyle();
    c.fillRect(0, y, SIZE, 2);
  }
  // knots and pointed figures spread over the sheet, not where chance puts them
  const spread = (i: number, a: number) => ((i * 0.618 + a) % 1) * SIZE;
  const [a1, a2, a3, a4] = [rnd(), rnd(), rnd(), rnd()];
  const around = (d: number) => ((((d + SIZE / 2) % SIZE) + SIZE) % SIZE) - SIZE / 2;
  const knot = Array.from({ length: knots }, (_, i) => ({ x: spread(i, a1), y: spread(i * 1.27, a2), r: 5 + rnd() * 7 }));
  const point = Array.from({ length: cathedrals }, (_, i) => ({ x: spread(i, a3), y: spread(i * 1.27, a4), w: 26 + rnd() * 30, l: 90 + rnd() * 90 }));
  const [p1, p2, k2] = [rnd() * TAU, rnd() * TAU, 2 + Math.floor(rnd() * 2)];
  for (let i = 0; i < lines; i++) {
    const y0 = ((i + rnd() * 0.7) * SIZE) / lines;
    const own = rnd() * TAU;
    c.strokeStyle = tone(b, -contrast * (0.25 + rnd() * 0.75));
    c.lineWidth = 0.5 + rnd() * 1.1;
    c.beginPath();
    for (let x = 0; x <= SIZE; x += 8) {
      let y = y0 + Math.sin((x / SIZE) * TAU + p1 + y0 * 0.02) * wave + Math.sin((x / SIZE) * TAU * k2 + p2) * wave * 0.4 + Math.sin((x / SIZE) * TAU * 3 + own) * 0.8;
      for (const n of knot) {
        const [dx, dy] = [around(x - n.x), around(y0 - n.y)];
        y += Math.sign(dy || 1) * n.r * 1.5 * Math.exp(-((dx / (n.r * 3)) ** 2)) * Math.exp(-Math.abs(dy) / (n.r * 2.4));
      }
      c.lineTo(x, y);
    }
    c.stroke();
  }
  for (const q of point)
    for (let r = 1; r <= 7; r++) {
      c.strokeStyle = tone(b, -contrast * (0.45 + rnd() * 0.4));
      c.lineWidth = 0.7 + rnd() * 0.8;
      const [half, len] = [(q.w * r) / 7, (q.l * r) / 7];
      c.beginPath();
      c.moveTo(q.x + len * 1.6, q.y - half);
      c.quadraticCurveTo(q.x - len * 0.9, q.y, q.x + len * 1.6, q.y + half);
      c.stroke();
    }
  for (const n of knot)
    for (const [k, t] of [[1, -0.42], [0.72, -0.28], [0.45, -0.55]]) {
      c.fillStyle = tone(b, t);
      c.beginPath();
      c.ellipse(n.x, n.y, n.r * k * 1.25, n.r * k * 0.85, 0, 0, TAU);
      c.fill();
    }
  const dashes = (count: number, k: number, long: number) => {
    for (let i = 0; i < count; i++) {
      c.fillStyle = tone(b, k * (0.6 + rnd() * 0.4));
      c.fillRect(rnd() * SIZE, rnd() * SIZE, long * (0.5 + rnd()), 1);
    }
  };
  dashes(flecks, -contrast * 0.9, 5);
  dashes(pores, -0.35, 12);
}

/** Planks along x: rows of boards of random lengths, each a little different. */
function planks(c: Ctx, px: (m: number) => number, base: THREE.Color, rnd: () => number, width = 0.18, gap = 1.2) {
  const rows = Math.round(SIZE / px(width));
  const rh = SIZE / rows;
  for (let r = 0; r < rows; r++) {
    for (const [x, len] of row(px, rnd, 0.8, 1.2)) {
      const t = base.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.12);
      c.fillStyle = t.getStyle();
      c.fillRect(x, r * rh, len, rh);
      grainLines(c, t, rnd, x, r * rh, len, rh, true);
      c.fillStyle = tone(base, -0.45);
      c.fillRect(x, r * rh, gap, rh);
      c.fillStyle = tone(base, -0.4);
      c.fillRect(x, r * rh, len, gap);
    }
  }
}

/** A grid of tiles with grout, each tile a little different. */
function tiles(c: Ctx, px: (m: number) => number, base: THREE.Color, rnd: () => number, w: number, h: number, grout: string, bond = 0, vary = 0.06, inner?: (x: number, y: number, tw: number, th: number) => void) {
  const cols = Math.max(1, Math.round(SIZE / px(w)));
  // (rows in a bond take turns: an even number of them)
  const rows = bond ? 2 * Math.round(SIZE / px(h) / 2) : Math.max(1, Math.round(SIZE / px(h)));
  const tw = SIZE / cols;
  const th = SIZE / rows;
  c.fillStyle = grout;
  c.fillRect(0, 0, SIZE, SIZE);
  const g = Math.max(1.2, px(0.004));
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < cols; i++) {
      const x = i * tw + (r % 2 ? bond * tw : 0);
      const y = r * th;
      c.fillStyle = tone(base, (rnd() - 0.5) * vary * 2);
      c.fillRect(x + g / 2, y + g / 2, tw - g, th - g);
      inner?.(x + g / 2, y + g / 2, tw - g, th - g);
    }
}

/**
 * Roof coverings, drawn with rows along the eave (x) and the slope going up (y up the
 * canvas = up the roof): each row's lower edge casts a little shadow on the row below.
 */
function roofRows(c: Ctx, px: (m: number) => number, b: THREE.Color, rnd: () => number, w: number, h: number, kind: "pantile" | "flat" | "slate" | "shingle") {
  const cols = Math.max(1, Math.round(SIZE / px(w)));
  const rows = Math.max(1, Math.round(SIZE / px(h)));
  const tw = SIZE / cols;
  const th = SIZE / rows;
  c.fillStyle = tone(b, -0.45);
  c.fillRect(0, 0, SIZE, SIZE);
  for (let r = 0; r < rows; r++) {
    const shift = kind === "pantile" ? 0 : (r % 2) * tw * 0.5;
    for (let i = 0; i < cols; i++) {
      const x = i * tw + shift;
      const y = r * th;
      const v = (rnd() - 0.5) * (kind === "slate" ? 0.14 : 0.1);
      const g = c.createLinearGradient(0, y, 0, y + th);
      // lit at the top, darker at the overlapping lower edge
      g.addColorStop(0, tone(b, 0.12 + v));
      g.addColorStop(0.75, tone(b, v));
      g.addColorStop(1, tone(b, -0.3 + v));
      c.fillStyle = g;
      if (kind === "pantile") {
        // a wave across each tile
        c.beginPath();
        c.moveTo(x, y + th);
        c.lineTo(x, y + th * 0.1);
        c.quadraticCurveTo(x + tw * 0.5, y - th * 0.05, x + tw, y + th * 0.1);
        c.lineTo(x + tw, y + th);
        c.fill();
        c.fillStyle = tone(b, -0.18 + v);
        c.fillRect(x + tw * 0.62, y + th * 0.12, tw * 0.3, th * 0.88);
      } else {
        const gap = kind === "flat" ? 1 : 1.5;
        c.fillRect(x + gap / 2, y, tw - gap, th - (kind === "shingle" ? 0 : 1));
        if (kind === "slate") speckle2(c, b, rnd, x, y, tw, th);
      }
    }
  }
}

const veneer: Painter = (c, _px, b, rnd) => {
  c.fillStyle = b.getStyle();
  c.fillRect(0, 0, SIZE, SIZE);
  grainLines(c, b, rnd, 0, 0, SIZE, SIZE, true);
  grainLines(c, b, rnd, 0, 0, SIZE, SIZE, true);
};
const carpet: Painter = (c, _px, b, rnd) => {
  c.fillStyle = b.getStyle();
  c.fillRect(0, 0, SIZE, SIZE);
  speckle(c, b, rnd, 14000, 0.2, 1.2);
};
const render: Painter = (c, _px, b, rnd) => {
  c.fillStyle = b.getStyle();
  c.fillRect(0, 0, SIZE, SIZE);
  speckle(c, b, rnd, 9000, 0.08, 1.2);
};
const CONCRETE: Painter[] = [
  (c, px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = tone(b, (rnd() - 0.5) * 0.12);
      c.globalAlpha = 0.25;
      c.beginPath();
      c.arc(rnd() * SIZE, rnd() * SIZE, px(0.1 + rnd() * 0.3), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  (c, _px, b, rnd) => speckle(c, b, rnd, 4000, 0.25, 1.5),
];

/** How each finish is painted; in layers where fine things lie on large soft ones. */
const PAINTERS: Record<string, Painter | Painter[]> = {
  roof_clay: (c, px, b, rnd) => roofRows(c, px, b, rnd, 0.22, 0.32, "pantile"),
  roof_clay_dark: (c, px, b, rnd) => roofRows(c, px, b, rnd, 0.22, 0.32, "pantile"),
  roof_concrete: (c, px, b, rnd) => roofRows(c, px, b, rnd, 0.3, 0.33, "flat"),
  roof_slate: (c, px, b, rnd) => roofRows(c, px, b, rnd, 0.3, 0.2, "slate"),
  roof_shingles: (c, px, b, rnd) => roofRows(c, px, b, rnd, 0.33, 0.14, "shingle"),
  roof_metal: (c, px, b) => {
    // standing seams up the slope every half metre
    c.fillStyle = tone(b, 0.05);
    c.fillRect(0, 0, SIZE, SIZE);
    const step = px(0.5);
    for (let x = 0; x < SIZE; x += step) {
      c.fillStyle = tone(b, 0.35);
      c.fillRect(x, 0, 2, SIZE);
      c.fillStyle = tone(b, -0.3);
      c.fillRect(x + 2, 0, 2, SIZE);
    }
  },
  roof_green: (c, px, b, rnd) => {
    // sedum: small clumps in greens, reds and yellows
    c.fillStyle = tone(b, -0.15);
    c.fillRect(0, 0, SIZE, SIZE);
    const hues = ["#6a8a4c", "#86a35a", "#5a7a3e", "#a4704e", "#b9a64c"];
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = hues[Math.floor(rnd() * hues.length)];
      c.globalAlpha = 0.5 + rnd() * 0.5;
      c.beginPath();
      c.arc(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * px(0.02), 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  wood: (c, px, b, rnd) => planks(c, px, b, rnd),
  oak_light: (c, px, b, rnd) => planks(c, px, b, rnd, 0.2),
  walnut: (c, px, b, rnd) => planks(c, px, b, rnd, 0.16),
  oak_grey: (c, px, b, rnd) => planks(c, px, b, rnd, 0.22),
  oak_herringbone: (c, px, b, rnd) => blocks(c, px, b, rnd, true),
  oak_chevron: (c, px, b, rnd) => blocks(c, px, b, rnd, false),
  parquet_squares: (c, px, b, rnd) => {
    // basket weave: squares of three strips, turned every other square
    const n = Math.round(SIZE / px(0.3));
    const s = SIZE / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        for (let k = 0; k < 3; k++) {
          const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.12);
          c.fillStyle = t.getStyle();
          const horizontal = (i + j) % 2 === 0;
          const [x, y, w, h] = horizontal ? [i * s, j * s + (k * s) / 3, s, s / 3] : [i * s + (k * s) / 3, j * s, s / 3, s];
          c.fillRect(x, y, w, h);
          grainLines(c, t, rnd, x, y, w, h, horizontal);
          c.strokeStyle = tone(b, -0.4);
          c.lineWidth = 1;
          c.strokeRect(x, y, w, h);
        }
  },
  tile: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.6, 0.6, tone(b, -0.25)),
  tile_white: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.6, 0.6, tone(b, -0.15), 0, 0.03),
  tile_black: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.6, 0.6, tone(b, 0.15), 0, 0.05),
  tile_subway: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.15, 0.075, tone(b, -0.2), 0.5, 0.03),
  tile_zellige: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.1, 0.1, tone(b, 0.45), 0, 0.22, (x, y, w, h) => {
    // glaze pooling at the edges
    c.fillStyle = tone(b, 0.2);
    c.globalAlpha = 0.35;
    c.fillRect(x + w * 0.2, y + h * 0.15, w * 0.4, h * 0.3);
    c.globalAlpha = 1;
  }),
  tile_checker: (c, px, b, rnd) => {
    const n = Math.round(SIZE / px(0.3));
    const s = SIZE / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = (i + j) % 2 ? tone(new THREE.Color("#2b2c2e"), (rnd() - 0.5) * 0.1) : tone(new THREE.Color("#ecebe6"), (rnd() - 0.5) * 0.05);
        c.fillRect(i * s, j * s, s, s);
      }
    c.strokeStyle = "#8d8b86";
    c.lineWidth = 1;
    for (let i = 0; i <= n; i++) {
      c.beginPath();
      c.moveTo(i * s, 0);
      c.lineTo(i * s, SIZE);
      c.moveTo(0, i * s);
      c.lineTo(SIZE, i * s);
      c.stroke();
    }
    void b;
  },
  tile_hex: (c, px, b, rnd) => {
    c.fillStyle = tone(b, -0.25);
    c.fillRect(0, 0, SIZE, SIZE);
    const r = px(0.1);
    const h = Math.sqrt(3) * r;
    const cols = Math.round(SIZE / (r * 3));
    const rr = SIZE / (cols * 3);
    const hh = Math.sqrt(3) * rr;
    const rows = Math.round(SIZE / hh);
    for (let i = 0; i < cols * 2; i++)
      for (let j = 0; j < rows; j++) {
        const cx = i * rr * 1.5;
        const cy = j * (SIZE / rows) + (i % 2 ? SIZE / rows / 2 : 0);
        c.fillStyle = tone(b, (rnd() - 0.5) * 0.1);
        c.beginPath();
        for (let k = 0; k < 6; k++) c.lineTo(cx + Math.cos((k * Math.PI) / 3) * (rr - 1.2), cy + Math.sin((k * Math.PI) / 3) * (rr - 1.2));
        c.fill();
      }
    void h;
  },
  tile_cement: (c, px, b, rnd) =>
    tiles(c, px, b, rnd, 0.2, 0.2, tone(b, -0.2), 0, 0.02, (x, y, w, h) => {
      // an encaustic motif: a diamond with a ring, quarter circles in the corners
      c.fillStyle = "#3f5a6a";
      c.beginPath();
      c.moveTo(x + w / 2, y + h * 0.15);
      c.lineTo(x + w * 0.85, y + h / 2);
      c.lineTo(x + w / 2, y + h * 0.85);
      c.lineTo(x + w * 0.15, y + h / 2);
      c.fill();
      c.fillStyle = tone(b, 0.1);
      c.beginPath();
      c.arc(x + w / 2, y + h / 2, w * 0.14, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#b5683f";
      for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
        c.beginPath();
        c.arc(cx, cy, w * 0.18, 0, Math.PI * 2);
        c.fill();
      }
    }),
  // (a layer per colour: chips that overlap do so the same way on both sides of the edge)
  terrazzo: [
    (c, _px, b) => {
      c.fillStyle = b.getStyle();
      c.fillRect(0, 0, SIZE, SIZE);
    },
    ...["#8d8f92", "#b5683f", "#5d7a60", "#2b2c2e", "#f4f2ec", "#c9a47c"].map((chip): Painter => (c, px, _b, rnd) => {
      c.fillStyle = chip;
      for (let i = 0; i < 150; i++) {
        c.beginPath();
        const x = rnd() * SIZE;
        const y = rnd() * SIZE;
        const s = px(0.004 + rnd() * 0.014);
        for (let k = 0; k < 5; k++) c.lineTo(x + Math.cos(k * 1.3 + rnd()) * s, y + Math.sin(k * 1.3 + rnd()) * s);
        c.fill();
      }
    }),
  ],
  concrete: CONCRETE,
  concrete_polished: [
    ...CONCRETE,
    (c, _px, b) => {
      c.strokeStyle = tone(b, -0.2);
      c.lineWidth = 1;
      c.strokeRect(0, 0, SIZE, SIZE);
    },
  ],
  marble: (c, _px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 14; i++) {
      c.strokeStyle = tone(b, -(0.15 + rnd() * 0.25));
      c.lineWidth = 0.6 + rnd() * 2;
      c.lineCap = "round";
      c.beginPath();
      for (const p of wander(rnd, ((i * 0.618 + rnd() * 0.05) % 1) * SIZE, 50, 15, 40)) c.lineTo(...p);
      c.stroke();
    }
  },
  slate: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.4, 0.4, tone(b, -0.35), 0, 0.12, (x, y, w, h) => speckle2(c, b, rnd, x, y, w, h)),
  travertine: (c, px, b, rnd) =>
    tiles(c, px, b, rnd, 0.6, 0.4, tone(b, -0.12), 0.5, 0.06, (x, y, w, h) => {
      for (let i = 0; i < 18; i++) {
        c.fillStyle = tone(b, -0.15 - rnd() * 0.1);
        c.fillRect(x + rnd() * w, y + rnd() * h, 2 + rnd() * 10, 1.2);
      }
    }),
  stone_flags: (c, px, b, rnd) => {
    // random-sized flags in rows
    c.fillStyle = tone(b, -0.35);
    c.fillRect(0, 0, SIZE, SIZE);
    let y = 0;
    while (y < SIZE) {
      const rh = px(0.25 + rnd() * 0.25);
      for (const [x, w] of row(px, rnd, 0.3, 0.5)) {
        c.fillStyle = tone(b, (rnd() - 0.5) * 0.25);
        c.fillRect(x + 2, y + 2, w - 4, Math.min(rh, SIZE - y) - 4);
      }
      y += rh;
    }
  },
  carpet,
  carpet_grey: carpet,
  sisal: (c, _px, b, rnd) => {
    const n = 32;
    const s = SIZE / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = tone(b, ((i + j) % 2 ? 0.08 : -0.1) + (rnd() - 0.5) * 0.05);
        c.fillRect(i * s, j * s, s, s);
      }
  },
  limewash: (c, px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = tone(b, (rnd() - 0.5) * 0.16);
      c.globalAlpha = 0.18;
      c.beginPath();
      c.ellipse(rnd() * SIZE, rnd() * SIZE, px(0.05 + rnd() * 0.25), px(0.03 + rnd() * 0.12), rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  wallpaper_stripes: (c, px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    const n = Math.round(SIZE / px(0.1));
    for (let i = 0; i < n; i += 2) {
      c.fillStyle = tone(b, -0.12);
      c.fillRect((i * SIZE) / n, 0, SIZE / n / 2, SIZE);
    }
    void rnd;
  },
  wallpaper_leaves: (c, px, b, rnd) => {
    c.fillStyle = tone(b, 0.35);
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * SIZE;
      const y = rnd() * SIZE;
      const s = px(0.05 + rnd() * 0.06);
      c.save();
      c.translate(x, y);
      c.rotate(rnd() * Math.PI * 2);
      c.fillStyle = tone(b, (rnd() - 0.6) * 0.5);
      c.beginPath();
      c.ellipse(0, 0, s, s * 0.38, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = tone(b, 0.3);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(s, 0);
      c.stroke();
      c.restore();
    }
  },
  acoustic_oak: (c, px, b, rnd) => slats(c, px, b, rnd, "#1d1d1f"),
  acoustic_walnut: (c, px, b, rnd) => slats(c, px, b, rnd, "#1d1d1f"),
  acoustic_black: (c, px, b, rnd) => slats(c, px, b, rnd, "#47494d"),
  // veneer: a fine continuous grain (also the furniture's oak and walnut)
  veneer_oak: veneer,
  veneer_walnut: veneer,
  veneer_birch: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 44, contrast: 0.2, wave: 13, cathedrals: 4 }),
  veneer_pine: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 50, contrast: 0.32, wave: 8, cathedrals: 4, knots: 5 }),
  veneer_beech: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 40, contrast: 0.16, wave: 5, flecks: 5200 }),
  veneer_cherry: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 58, contrast: 0.28, wave: 14, cathedrals: 5, flecks: 300 }),
  veneer_teak: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 90, contrast: 0.42, wave: 6, cathedrals: 3, pores: 700 }),
  veneer_oak_dark: (c, _px, b, rnd) => figure(c, b, rnd, { lines: 70, contrast: 0.42, wave: 7, cathedrals: 5, pores: 1600 }),
  // floors in boards of the same woods
  pine: (c, px, b, rnd) => boards(c, px, b, rnd, 0.2, "veneer_pine"),
  oak_dark: (c, px, b, rnd) => boards(c, px, b, rnd, 0.18, "veneer_oak_dark"),
  oak_white: (c, px, b, rnd) => planks(c, px, b, rnd, 0.22),
  teak: (c, px, b, rnd) => boards(c, px, b, rnd, 0.12, "veneer_teak"),
  bamboo: (c, px, b, rnd) => {
    // narrow strips with the darker bars of their joints
    const n = Math.round(SIZE / px(0.025));
    const s = SIZE / n;
    for (let i = 0; i < n; i++) {
      const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.1);
      c.fillStyle = t.getStyle();
      c.fillRect(0, i * s, SIZE, s);
      c.fillStyle = tone(b, -0.2);
      c.fillRect(0, i * s, SIZE, 0.7);
      for (let x = rnd() * px(0.3); x < SIZE; x += px(0.22 + rnd() * 0.14)) {
        c.fillStyle = tone(b, -0.3);
        c.fillRect(x, i * s, 1.6, s);
        c.fillStyle = tone(b, 0.25);
        c.fillRect(x + 1.6, i * s, 1.6, s);
      }
    }
  },
  cork: (c, px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = tone(b, (rnd() - 0.55) * 0.5);
      c.globalAlpha = 0.6;
      c.beginPath();
      c.ellipse(rnd() * SIZE, rnd() * SIZE, px(0.003 + rnd() * 0.007), px(0.002 + rnd() * 0.004), rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  },
  pine_boards: (c, px, b, rnd) => {
    // tongue and groove, upright
    c.save();
    c.translate(SIZE, 0);
    c.rotate(Math.PI / 2);
    boards(c, px, b, rnd, 0.12, "veneer_pine", true);
    c.restore();
  },
  marble_black: (c, _px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    speckle(c, b, rnd, 1500, 0.12, 3);
    // white veins, a few thick ones branching
    const vein = (x: number, y: number, dir: number, w: number, len: number) => {
      c.strokeStyle = tone(b, 0.45 + rnd() * 0.35);
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 0; i < len; i++) {
        dir += (rnd() - 0.5) * 0.5;
        x += Math.cos(dir) * 16;
        y += Math.sin(dir) * 16;
        c.lineTo(x, y);
        if (w > 0.8 && rnd() < 0.08) {
          c.stroke();
          vein(x, y, dir + (rnd() - 0.5) * 1.6, w * 0.45, 9);
          c.strokeStyle = tone(b, 0.5);
          c.lineWidth = w;
          c.beginPath();
          c.moveTo(x, y);
        }
      }
      c.stroke();
    };
    for (let i = 0; i < 5; i++) vein(((i * 0.618) % 1) * SIZE, ((i * 0.38) % 1) * SIZE, 0.7 + rnd() * 0.5, 0.7 + rnd() * 1.3, 24);
  },
  granite: (c, px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    const grains = ["#c9c7c3", "#8a8b8d", "#4a4b4e", "#26272a", "#a59b92"];
    for (let i = 0; i < 15000; i++) {
      c.fillStyle = grains[Math.floor(rnd() * grains.length)];
      c.globalAlpha = 0.75;
      const s = px(0.0015 + rnd() * 0.0035);
      c.fillRect(rnd() * SIZE, rnd() * SIZE, s * (0.7 + rnd()), s);
    }
    c.globalAlpha = 1;
  },
  stone_wall: (c, px, b, rnd) => {
    // rough stones in uneven rows, their edges knocked off, deep joints
    c.fillStyle = tone(b, -0.45);
    c.fillRect(0, 0, SIZE, SIZE);
    const heights = [0.14, 0.2, 0.11, 0.17, 0.22, 0.16];
    const total = heights.reduce((a, h) => a + h, 0);
    let y = 0;
    for (const share of heights) {
      const rh = (share / total) * SIZE;
      const widths = Array.from({ length: Math.round(SIZE / px(0.28)) }, () => 0.6 + rnd());
      const sum = widths.reduce((a, w) => a + w, 0);
      let x = rnd() * px(0.3);
      for (const w0 of widths) {
        const w = (w0 / sum) * SIZE;
        const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#c9b89c" : "#5f6468"), rnd() * 0.45);
        const jag = Array.from({ length: 12 }, () => (rnd() - 0.5) * 7);
        const [l, r, top, bot] = [x + 3, x + w - 3, y + 3, y + rh - 3];
        const at: [number, number][] = [[l + 6, top], [l + w / 3, top + jag[0]], [l + w / 1.7, top + jag[1]], [r - 6, top], [r, top + 6], [r + jag[2] * 0.4, top + rh / 2], [r, bot - 6], [r - 6, bot], [l + w / 1.8, bot + jag[3]], [l + w / 3, bot + jag[4]], [l + 6, bot], [l, bot - 6], [l + jag[5] * 0.4, top + rh / 2], [l, top + 6]];
        c.fillStyle = t.getStyle();
        c.beginPath();
        for (const p of at) c.lineTo(...p);
        c.fill();
        c.save();
        c.clip();
        for (let i = 0; i < (w * rh) / 55; i++) {
          c.fillStyle = tone(t, (rnd() - 0.55) * 0.35);
          c.fillRect(l + rnd() * w, top + rnd() * rh, 1 + rnd() * 5, 1 + rnd() * 2.5);
        }
        c.fillStyle = tone(t, 0.18);
        c.fillRect(l, top, w, 2);
        c.restore();
        x += w;
      }
      y += rh;
    }
  },
  beadboard: (c, px, b, rnd) => {
    const n = Math.round(SIZE / px(0.1));
    for (let i = 0; i < n; i++) {
      c.fillStyle = tone(b, (rnd() - 0.5) * 0.03);
      c.fillRect((i * SIZE) / n, 0, SIZE / n, SIZE);
      c.fillStyle = tone(b, -0.25);
      c.fillRect((i * SIZE) / n, 0, 1.5, SIZE);
    }
  },
  wood_cladding: (c, px, b, rnd) => {
    // horizontal boards, each throwing a shadow on the next
    const n = Math.round(SIZE / px(0.15));
    for (let i = 0; i < n; i++) {
      const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.12);
      c.fillStyle = t.getStyle();
      c.fillRect(0, (i * SIZE) / n, SIZE, SIZE / n);
      grainLines(c, t, rnd, 0, (i * SIZE) / n, SIZE, SIZE / n, true);
      c.fillStyle = tone(b, -0.45);
      c.fillRect(0, ((i + 1) * SIZE) / n - 3, SIZE, 3);
    }
  },
  brick_red: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.225, 0.075, "#cfc8bc", 0.5, 0.14),
  brick_white: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.225, 0.075, "#bdb8ae", 0.5, 0.05),
  brick_grey: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.225, 0.075, "#a9a49c", 0.5, 0.12),
  lawn: [(c, px, b, rnd) => {
    // a mown lawn: soft lighter and darker patches, faint mowing stripes, dense blades
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 70; i++) {
      c.fillStyle = tone(b, (rnd() - 0.5) * 0.22);
      c.globalAlpha = 0.35;
      c.beginPath();
      c.ellipse(rnd() * SIZE, rnd() * SIZE, px(0.1 + rnd() * 0.35), px(0.08 + rnd() * 0.25), rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
    const stripe = SIZE / 4;
    for (let k = 0; k < 4; k += 2) {
      c.fillStyle = tone(b, 0.08);
      c.globalAlpha = 0.25;
      c.fillRect(k * stripe, 0, stripe, SIZE);
    }
    c.globalAlpha = 1;
  }, (c, _px, b, rnd) => {
    const blades = [tone(b, -0.28), tone(b, -0.12), tone(b, 0.1), tone(b, 0.25), "#9aa85a"];
    for (let i = 0; i < 22000; i++) {
      const x = rnd() * SIZE;
      const y = rnd() * SIZE;
      const len = 2 + rnd() * 5;
      const lean = (rnd() - 0.5) * 2.5;
      c.strokeStyle = blades[Math.floor(rnd() * (i % 40 === 0 ? 5 : 4))];
      c.lineWidth = 0.8 + rnd() * 0.6;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + lean * 0.4, y - len * 0.6, x + lean, y - len);
      c.stroke();
    }
    // a few clover leaves and specks of soil
    for (let i = 0; i < 60; i++) {
      c.fillStyle = rnd() > 0.3 ? tone(b, 0.18) : "#5a4632";
      c.beginPath();
      c.arc(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 1.5, 0, Math.PI * 2);
      c.fill();
    }
  }],
  paving: (c, px, b, rnd) => tiles(c, px, b, rnd, 0.4, 0.4, tone(b, -0.3), 0, 0.1, (x, y, w, h) => speckle2(c, b, rnd, x, y, w, h)),
  gravel: (c, px, b, rnd) => {
    c.fillStyle = tone(b, -0.3);
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 3000; i++) {
      c.fillStyle = tone(b, (rnd() - 0.4) * 0.5);
      c.beginPath();
      c.ellipse(rnd() * SIZE, rnd() * SIZE, px(0.006 + rnd() * 0.01), px(0.005 + rnd() * 0.008), rnd() * 3, 0, Math.PI * 2);
      c.fill();
    }
  },
  decking: (c, px, b, rnd) => {
    planks(c, px, b, rnd, 0.14, 4);
  },
  cobbles: (c, px, b, rnd) => {
    c.fillStyle = tone(b, -0.4);
    c.fillRect(0, 0, SIZE, SIZE);
    const n = Math.round(SIZE / px(0.1));
    const s = SIZE / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = tone(b, (rnd() - 0.5) * 0.3);
        c.beginPath();
        c.ellipse(j * s + (i % 2 ? s / 2 : 0) + s / 2, i * s + s / 2, s * 0.44, s * 0.42, 0, 0, Math.PI * 2);
        c.fill();
      }
  },
  render_white: render,
  render_grey: render,
  bark: (c, _px, b, rnd) => {
    // furrows running up the trunk (v), ridges between them
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * SIZE;
      c.strokeStyle = tone(b, rnd() > 0.5 ? -0.4 : 0.12);
      c.lineWidth = 2 + rnd() * 5;
      c.lineCap = "round";
      c.beginPath();
      for (const p of wander(rnd, x, 10, 12, 20)) c.lineTo(...p);
      c.stroke();
    }
  },
  bark_birch: (c, _px, b, rnd) => {
    c.fillStyle = b.getStyle();
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = tone(new THREE.Color("#2b2b2b"), rnd() * 0.3);
      c.fillRect(rnd() * SIZE, rnd() * SIZE, 10 + rnd() * 50, 2 + rnd() * 6);
    }
    speckle(c, b, rnd, 2000, 0.1, 1.5);
  },
};

function speckle2(c: Ctx, b: THREE.Color, rnd: () => number, x: number, y: number, w: number, h: number) {
  for (let i = 0; i < (w * h) / 60; i++) {
    c.fillStyle = tone(b, (rnd() - 0.5) * 0.18);
    c.fillRect(x + rnd() * w, y + rnd() * h, 1.5, 1.5);
  }
}

/** Boards along x cut from one of the furniture's woods, each from another place in it. */
function boards(c: Ctx, px: (m: number) => number, b: THREE.Color, rnd: () => number, width: number, wood: string, endless = false) {
  const sheet = finishLook(wood).map!.image as HTMLCanvasElement;
  const rows = Math.round(SIZE / px(width));
  const rh = SIZE / rows;
  for (let r = 0; r < rows; r++) {
    const ends = endless ? [0, SIZE] : [0, 0.4 + rnd() * 0.25, 1].map((t) => t * SIZE);
    const start = endless ? 0 : rnd() * SIZE;
    for (let i = 0; i + 1 < ends.length; i++) {
      const [x, len, from, shade] = [start + ends[i], ends[i + 1] - ends[i], rnd() * (SIZE - rh), (rnd() - 0.5) * 0.3];
      c.drawImage(sheet, 0, from, len, rh, x, r * rh, len, rh);
      c.fillStyle = shade > 0 ? `rgba(255,232,200,${shade * 0.5})` : `rgba(0,0,0,${-shade})`;
      c.fillRect(x, r * rh, len, rh);
      c.fillStyle = tone(b, -0.5);
      if (!endless) c.fillRect(x, r * rh, 1.2, rh);
      c.fillStyle = tone(b, -0.45);
      c.fillRect(x, r * rh, len, 1.3);
    }
  }
}

/** Herringbone (two halves offset) or chevron (halves meeting in a point). */
function blocks(c: Ctx, px: (m: number) => number, b: THREE.Color, rnd: () => number, herringbone: boolean) {
  const cols = Math.round(SIZE / px(0.3));
  const cw = SIZE / cols;
  const rh = px(0.08);
  const rows = Math.round(SIZE / rh);
  const rise = cw / 2;
  c.fillStyle = tone(b, -0.4);
  c.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      for (const half of [0, 1]) {
        const x0 = i * cw + half * (cw / 2);
        const x1 = x0 + cw / 2;
        const y = j * rh + (herringbone && half ? rh / 2 : 0);
        // left half rises to the middle, right half falls from it
        const [ya, yb] = half ? [y - rise, y] : [y, y - rise];
        const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.14);
        c.fillStyle = t.getStyle();
        c.beginPath();
        c.moveTo(x0 + 0.7, ya + 0.7);
        c.lineTo(x1 - 0.7, yb + 0.7);
        c.lineTo(x1 - 0.7, yb + rh - 0.7);
        c.lineTo(x0 + 0.7, ya + rh - 0.7);
        c.fill();
      }
}

/** Acoustic panels: wooden slats on felt. */
function slats(c: Ctx, px: (m: number) => number, b: THREE.Color, rnd: () => number, felt: string) {
  c.fillStyle = felt;
  c.fillRect(0, 0, SIZE, SIZE);
  const n = Math.round(SIZE / px(0.04));
  const s = SIZE / n;
  for (let i = 0; i < n; i++) {
    const t = b.clone().lerp(new THREE.Color(rnd() > 0.5 ? "#ffffff" : "#000000"), rnd() * 0.1);
    c.fillStyle = t.getStyle();
    c.fillRect(i * s, 0, s * 0.68, SIZE);
    grainLines(c, t, rnd, i * s, 0, s * 0.68, SIZE, false);
    c.fillStyle = tone(t, 0.12);
    c.fillRect(i * s, 0, 1, SIZE);
  }
}

const materials = new Map<string, { map: THREE.Texture | null; color: string }>();

/** Poly Haven's textures, downloaded into Home Assistant (see assets.py). */
const TEXTURES = "/homeslice_assets/textures";
const loaded = new Set<() => void>();
/** Called whenever a downloaded texture has arrived (cards redraw then). */
export function onFinishLoaded(callback: () => void): () => void {
  loaded.add(callback);
  return () => loaded.delete(callback);
}

/** Where a texture's picture is, and the metres one copy covers (its height may follow from the picture's shape). */
async function pictureOf(ref: string): Promise<{ url: string; width: number; height?: number }> {
  const photo = photoFinish(ref);
  if (photo) {
    const url = await photoUrl(photo.file);
    if (!url) throw new Error("not signed");
    return { url, width: photo.width };
  }
  const id = ref.slice("polyhaven:".length);
  const r = await fetch(`${TEXTURES}/${id}/info.json`);
  if (!r.ok) throw new Error(`${r.status}`);
  const [width, height] = ((await r.json()) as { size?: [number, number] }).size ?? [];
  return { url: `${TEXTURES}/${id}/${id}_diff_1k.jpg`, width: width || 2, height: height || 2 };
}

/** Whether a picture's opposite edges meet, so copies of it can lie side by side (a photo's mostly don't). */
function repeats(img: HTMLImageElement): boolean {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, 256, 256);
  const { data } = g.getImageData(0, 0, 256, 256);
  return (["x", "y"] as const).every((along) => {
    const { edge, most } = seam(data, 256, along);
    return edge <= 1.5 * most + 4;
  });
}

/** A texture from outside (Poly Haven's, an uploaded picture): plain at first, its picture at its real size once loaded. */
function pictureLook(ref: string): { map: THREE.Texture | null; color: string } {
  if (typeof document === "undefined") return { map: null, color: TEXTURE_COLOR };
  const placeholder = document.createElement("canvas");
  placeholder.width = placeholder.height = 2;
  const pc = placeholder.getContext("2d")!;
  pc.fillStyle = TEXTURE_COLOR;
  pc.fillRect(0, 0, 2, 2);
  const map = new THREE.Texture<HTMLCanvasElement | HTMLImageElement>(placeholder);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.repeat.set(0.5, 0.5);
  map.needsUpdate = true;
  void (async () => {
    const { url, width, height } = await pictureOf(ref);
    const img = new Image();
    img.src = url;
    await img.decode();
    // (another size than the placeholder's: the graphics card needs a new one)
    map.dispose();
    map.image = img;
    // a photo whose edges don't meet is mirrored from copy to copy: no seam
    if (ref.startsWith("photo:") && !repeats(img)) map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    map.repeat.set(1 / width, 1 / (height ?? (width * img.naturalHeight) / img.naturalWidth));
    map.needsUpdate = true;
    for (const cb of loaded) cb();
  })().catch(() => {
    // not there (yet): it stays plain
  });
  return { map, color: "#ffffff" };
}

/**
 * How a finish looks: a texture in metres (null for plain paint or without a canvas) and
 * the colour to draw it with (white under a texture, the paint's colour without one).
 */
export function finishLook(id: string): { map: THREE.Texture | null; color: string } {
  let look = materials.get(id);
  if (look) return look;
  if (isTexture(id)) {
    look = pictureLook(id);
    materials.set(id, look);
    return look;
  }
  const finish = FINISHES_BY_ID[id];
  const color = finish?.color ?? "#eeeae3";
  const paint = PAINTERS[id];
  if (!paint || typeof document === "undefined") look = { map: null, color };
  else {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const c = canvas.getContext("2d")!;
    const span = SPAN[id] ?? 2;
    // each layer, then the same eight times around it: what sticks out on one side comes in
    // on the other, so the texture repeats without a seam
    const seed = id.length * 7919 + id.charCodeAt(0);
    for (const [i, layer] of [paint].flat().entries())
      for (const [x, y] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        c.save();
        c.translate(x * SIZE, y * SIZE);
        layer(c, (m) => (m / span) * SIZE, new THREE.Color(color), random(seed + i * 104729));
        c.restore();
      }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    // texture coordinates are metres
    map.repeat.set(1 / span, 1 / span);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    look = { map, color: "#ffffff" };
  }
  materials.set(id, look);
  return look;
}

const previews = new Map<string, string | null>();
/** A small picture of a finish for the editor (null for plain paint or without a canvas). */
export function finishPreview(id: string): string | null {
  if (id.startsWith("polyhaven:")) return `https://cdn.polyhaven.com/asset_img/thumbs/${id.slice(10)}.png?width=64&height=64`;
  if (previews.has(id)) return previews.get(id)!;
  const look = finishLook(id);
  let url: string | null = null;
  const image = look.map?.image as HTMLCanvasElement | undefined;
  if (image?.getContext) {
    // about a metre square of it, at its real size
    const span = SPAN[id] ?? 2;
    const crop = Math.min(SIZE, SIZE / span);
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    c.getContext("2d")!.drawImage(image, 0, 0, crop, crop, 0, 0, 64, 64);
    url = c.toDataURL("image/png");
  }
  previews.set(id, url);
  return url;
}

const fabrics = new Map<string, THREE.Texture | null>();
/** A woven fabric in a colour (upholstery): fine threads both ways, a little slub. */
export function fabricTexture(color: string): THREE.Texture | null {
  if (fabrics.has(color)) return fabrics.get(color)!;
  let map: THREE.Texture | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const base = new THREE.Color(color);
    ctx.fillStyle = base.getStyle();
    ctx.fillRect(0, 0, 128, 128);
    const rnd = random(color.length * 131 + color.charCodeAt(1));
    for (let i = 0; i < 128; i += 2) {
      ctx.fillStyle = tone(base, (rnd() - 0.5) * 0.14);
      ctx.fillRect(0, i, 128, 1);
      ctx.fillStyle = tone(base, (rnd() - 0.5) * 0.14);
      ctx.fillRect(i, 0, 1, 128);
    }
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = tone(base, (rnd() - 0.5) * 0.25);
      ctx.fillRect(rnd() * 128, rnd() * 128, 2 + rnd() * 5, 1);
    }
    map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(4, 4);
    map.colorSpace = THREE.SRGBColorSpace;
  }
  fabrics.set(color, map);
  return map;
}
