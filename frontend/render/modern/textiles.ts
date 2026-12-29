// Rugs and curtains. A rug's pattern is drawn on a canvas in the rug's own proportions and laid
// over it once (modern.ts laidOver), so its border runs along its edge at any size.
import * as THREE from "three";
import { FINISHES } from "../../model/modern";
import { laidOver, mat, matrix, random, v } from "../modern";
import type { Build, Builder } from "../modern";

type Pattern = "border" | "plain" | "stripes" | "check" | "diamonds" | "arches" | "rings" | "persian" | "berber" | "shaggy" | "tatami" | "road";

/** The colours a pattern is woven in: the rug's own, lighter and darker. */
interface Yarn {
  base: string;
  light: string;
  dark: string;
  deep: string;
}

const yarn = (color: string): Yarn => {
  const c = new THREE.Color(FINISHES[color] ?? FINISHES.beige);
  const to = (other: string, k: number) => c.clone().lerp(new THREE.Color(other), k).getStyle();
  return { base: c.getStyle(), light: to("#fffaf0", 0.5), dark: to("#2a1c14", 0.28), deep: to("#1a1210", 0.55) };
};

/** Draws a pattern on a canvas of `w` × `h` pixels, `m` pixels to the metre. */
const PATTERNS: Record<Pattern, (c: CanvasRenderingContext2D, w: number, h: number, m: number, y: Yarn) => void> = {
  plain: (c, w, h, m, y) => frame(c, w, h, 0.02 * m, 0.012 * m, y.dark),
  border: (c, w, h, m, y) => {
    frame(c, w, h, 0.1 * m, 0.05 * m, y.light);
    frame(c, w, h, 0.18 * m, 0.014 * m, y.dark);
  },
  stripes: (c, w, h, m, y) => {
    // across the rug's length: broad and narrow ones in turn, the same from both ends
    const long = w > h;
    const len = long ? w : h;
    const n = Math.max(2, Math.round(len / (0.5 * m)));
    const band = (at: number, t: number, col: string) => {
      c.fillStyle = col;
      if (long) c.fillRect(at - t / 2, 0, t, h);
      else c.fillRect(0, at - t / 2, w, t);
    };
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) * len) / n;
      band(at, (len / n) * 0.34, y.light);
      band(at, (len / n) * 0.1, y.dark);
      for (const s of [-1, 1]) band(at + (s * len * 0.3) / n, (len / n) * 0.04, y.dark);
    }
  },
  check: (c, w, h, m, y) => {
    const n = [Math.max(2, Math.round(w / (0.28 * m))), Math.max(2, Math.round(h / (0.28 * m)))];
    const [a, b] = [w / n[0], h / n[1]];
    for (let i = 0; i < n[0]; i++)
      for (let j = 0; j < n[1]; j++) {
        if ((i + j) % 2) continue;
        c.fillStyle = y.light;
        c.fillRect(i * a, j * b, a, b);
      }
  },
  diamonds: (c, w, h, m, y) => lattice(c, w, h, 0.42 * m, 0.022 * m, y.deep),
  arches: (c, w, h, m, y) => {
    // rainbows of arches, row over row
    const cell = w / Math.max(2, Math.round(w / (0.5 * m)));
    const rows = Math.ceil(h / (cell / 2)) + 1;
    for (let j = 0; j < rows; j++)
      for (let i = -1; i <= w / cell; i++) {
        const [x, yy] = [(i + (j % 2 ? 1 : 0.5)) * cell, (j * cell) / 2 + cell * 0.25];
        for (const [r, col] of [[0.5, y.base], [0.44, y.dark], [0.34, y.light], [0.23, y.base], [0.12, y.deep]] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.arc(x, yy, cell * r, 0, Math.PI * 2);
          c.fill();
        }
      }
  },
  // straw mats laid side by side, their edges bound in cloth
  tatami: (c, w, h, m, y) => {
    const long = w > h;
    const n = Math.max(1, Math.round((long ? w : h) / (0.9 * m)));
    c.globalAlpha = 0.16;
    for (let i = 0; i < (long ? h : w); i += 0.012 * m) {
      c.fillStyle = y.dark;
      if (long) c.fillRect(0, i, w, 0.004 * m);
      else c.fillRect(i, 0, 0.004 * m, h);
    }
    c.globalAlpha = 1;
    c.fillStyle = y.deep;
    for (let i = 0; i <= n; i++) {
      const at = (i * (long ? w : h)) / n - 0.025 * m;
      if (long) c.fillRect(at, 0, 0.05 * m, h);
      else c.fillRect(0, at, w, 0.05 * m);
    }
  },
  // a town to play on: grass, streets with a dashed line, a crossing, houses, a pond
  road: (c, w, h, m) => {
    c.fillStyle = "#8fbf6a";
    c.fillRect(0, 0, w, h);
    const street = 0.17 * m;
    const xs = [0.12, 0.5, 0.88].map((t) => t * w);
    const ys = [0.16, 0.84].map((t) => t * h);
    c.fillStyle = "#6d7278";
    for (const x of xs) c.fillRect(x - street / 2, ys[0], street, ys[1] - ys[0]);
    for (const yy of ys) c.fillRect(xs[0] - street / 2, yy - street / 2, xs[2] - xs[0] + street, street);
    c.strokeStyle = "#f4f2ea";
    c.lineWidth = 0.012 * m;
    c.setLineDash([0.06 * m, 0.05 * m]);
    c.beginPath();
    for (const x of xs) (c.moveTo(x, ys[0]), c.lineTo(x, ys[1]));
    for (const yy of ys) (c.moveTo(xs[0], yy), c.lineTo(xs[2], yy));
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = "#f4f2ea";
    for (let i = 0; i < 5; i++) c.fillRect(xs[1] - street * 0.42 + i * street * 0.19, h * 0.5, street * 0.1, 0.1 * m);
    const roofs = ["#c8553d", "#3f78b5", "#e0b23a", "#8a5a9a"];
    for (const [i, [x, yy]] of [[0.31, 0.36], [0.31, 0.64], [0.69, 0.36], [0.24, 0.5]].entries()) {
      c.fillStyle = roofs[i];
      c.fillRect(x * w - 0.08 * m, yy * h - 0.06 * m, 0.16 * m, 0.12 * m);
      c.fillStyle = "rgba(0,0,0,0.2)";
      c.fillRect(x * w - 0.08 * m, yy * h, 0.16 * m, 0.06 * m);
    }
    c.fillStyle = "#6fb0d8";
    c.beginPath();
    c.ellipse(0.7 * w, 0.62 * h, 0.13 * m, 0.09 * m, 0, 0, Math.PI * 2);
    c.fill();
  },
  rings: (c, w, h, _m, y) => {
    for (const [r, t, col] of [[0.46, 0.024, y.light], [0.37, 0.012, y.dark], [0.235, 0.02, y.light], [0.1, 0.2, y.dark]] as const) {
      c.lineWidth = t * w;
      c.strokeStyle = col;
      c.beginPath();
      c.ellipse(w / 2, h / 2, r * w, r * h, 0, 0, Math.PI * 2);
      if (r === 0.1) c.lineWidth = 0.012 * w;
      c.stroke();
    }
  },
  berber: (c, w, h, m, y) => {
    // a hand-drawn lattice, a small mark in every diamond
    lattice(c, w, h, 0.36 * m, 0.02 * m, y.deep, random(11), (x, yy) => {
      c.fillStyle = y.dark;
      c.fillRect(x - 0.02 * m, yy - 0.006 * m, 0.04 * m, 0.012 * m);
      c.fillRect(x - 0.006 * m, yy - 0.02 * m, 0.012 * m, 0.04 * m);
    });
  },
  persian: (c, w, h, _m, y) => {
    const u = Math.min(w, h);
    // the field, darker at its edge; a broad main border between two guard stripes
    c.fillStyle = y.deep;
    c.fillRect(0, 0, w, h);
    const inset = (k: number, col: string) => {
      c.fillStyle = col;
      c.fillRect(k * u, k * u, w - 2 * k * u, h - 2 * k * u);
    };
    inset(0.018, y.light);
    inset(0.032, y.deep);
    inset(0.13, y.light);
    inset(0.143, y.base);
    // rosettes all along the border
    const flower = (x: number, yy: number, r: number, petals: string, heart: string) => {
      c.fillStyle = petals;
      for (let k = 0; k < 8; k++) {
        c.beginPath();
        c.ellipse(x + Math.cos((k * Math.PI) / 4) * r * 0.6, yy + Math.sin((k * Math.PI) / 4) * r * 0.6, r * 0.42, r * 0.2, (k * Math.PI) / 4, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = heart;
      c.beginPath();
      c.arc(x, yy, r * 0.3, 0, Math.PI * 2);
      c.fill();
    };
    const mid = 0.081 * u;
    const along = (len: number, put: (t: number, k: number) => void) => {
      const n = Math.max(3, Math.round(len / (0.11 * u)));
      for (let k = 0; k <= n; k++) put(mid + ((len - 2 * mid) * k) / n, k);
    };
    along(w, (t, k) => [mid, h - mid].forEach((yy) => flower(t, yy, (k % 2 ? 0.026 : 0.038) * u, k % 2 ? y.base : y.light, y.dark)));
    along(h, (t, k) => [mid, w - mid].forEach((x) => flower(x, t, (k % 2 ? 0.026 : 0.038) * u, k % 2 ? y.base : y.light, y.dark)));
    // sprigs over the field, mirrored in all four quarters
    const rand = random(23);
    for (let k = 0; k < 26; k++) {
      const [px, py] = [0.18 * u + rand() * (w / 2 - 0.2 * u), 0.18 * u + rand() * (h / 2 - 0.2 * u)];
      const r = (0.012 + rand() * 0.016) * u;
      for (const x of [px, w - px]) for (const yy of [py, h - py]) flower(x, yy, r, k % 3 ? y.light : y.dark, k % 3 ? y.deep : y.light);
    }
    // corner pieces echo the medallion, which stands in the middle in nested lobes
    const lobed = (x: number, yy: number, rx: number, ry: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      for (let k = 0; k <= 96; k++) {
        const a = (k / 96) * Math.PI * 2;
        const r = 1 + 0.09 * Math.cos(12 * a);
        c.lineTo(x + Math.cos(a) * rx * r, yy + Math.sin(a) * ry * r);
      }
      c.fill();
    };
    c.save();
    c.beginPath();
    c.rect(0.143 * u, 0.143 * u, w - 0.286 * u, h - 0.286 * u);
    c.clip();
    for (const x of [0.143 * u, w - 0.143 * u]) for (const yy of [0.143 * u, h - 0.143 * u]) for (const [k, col] of [[0.17, y.light], [0.158, y.deep], [0.1, y.dark]] as const) lobed(x, yy, k * u, k * u, col);
    c.restore();
    const long = Math.min(1.5, Math.max(w, h) / u);
    const [ax, ay] = w > h ? [long, 1] : [1, long];
    for (const [k, col] of [[0.235, y.light], [0.222, y.deep], [0.165, y.base], [0.155, y.light], [0.105, y.dark], [0.055, y.light]] as const) lobed(w / 2, h / 2, k * u * ax, k * u * ay, col);
    flower(w / 2, h / 2, 0.05 * u, y.base, y.deep);
    for (const s of [-1, 1]) flower(w / 2 + (w > h ? s * 0.29 * u * ax : 0), h / 2 + (w > h ? 0 : s * 0.29 * u * ay), 0.03 * u, y.light, y.deep);
  },
  shaggy: (c, w, h, m, y) => {
    // long pile lying every way: strands lighter and darker than the rug
    const rand = random(7);
    c.lineWidth = Math.max(1, 0.006 * m);
    for (let i = 0; i < ((w * h) / (m * m)) * 5200; i++) {
      const [x, yy, a, l] = [rand() * w, rand() * h, rand() * Math.PI * 2, (0.02 + rand() * 0.03) * m];
      c.strokeStyle = [y.light, y.base, y.dark][Math.floor(rand() * 3)];
      c.globalAlpha = 0.35;
      c.beginPath();
      c.moveTo(x, yy);
      c.lineTo(x + Math.cos(a) * l, yy + Math.sin(a) * l);
      c.stroke();
    }
    c.globalAlpha = 1;
  },
};

/** A line running round, `inset` from the edge. */
function frame(c: CanvasRenderingContext2D, w: number, h: number, inset: number, t: number, col: string) {
  c.strokeStyle = col;
  c.lineWidth = t;
  c.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
}

/** Crossing diagonals: whole diamonds from edge to edge, their lines a little unsteady with `rand`; `mark` draws in each. */
function lattice(c: CanvasRenderingContext2D, w: number, h: number, cell: number, t: number, col: string, rand?: () => number, mark?: (x: number, y: number) => void) {
  const [nx, ny] = [Math.max(2, Math.round(w / cell)), Math.max(2, Math.round(h / (cell * 1.3)))];
  const [a, b] = [w / nx, h / ny];
  const off = () => (rand ? (rand() - 0.5) * t * 1.2 : 0);
  c.strokeStyle = col;
  c.lineWidth = t;
  c.lineJoin = "round";
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const [x, y] = [(i + 0.5) * a, (j + 0.5) * b];
      c.beginPath();
      c.moveTo(x + off(), y - b / 2);
      c.lineTo(x + a / 2, y + off());
      c.lineTo(x + off(), y + b / 2);
      c.lineTo(x - a / 2, y + off());
      c.closePath();
      c.stroke();
      mark?.(x, y);
    }
}

const materials = new Map<string, THREE.Material>();
/** A rug's material: its pattern in its proportions, with the weave showing. Without a browser: its plain colour. */
function woven(pattern: Pattern, color: string, w: number, d: number): THREE.Material {
  const plain = mat(FINISHES[color] ?? FINISHES.beige, { roughness: 1 });
  if (typeof document === "undefined") return plain;
  // (proportions to a tenth: rugs stretched a little share one)
  const ratio = Math.round((w / d) * 10) / 10 || 0.1;
  const size = Math.round(Math.max(w, d) * 2) / 2 || 0.5;
  const key = `${pattern}/${color}/${ratio}/${size}`;
  let m = materials.get(key);
  if (m) return m;
  const px = 640;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(32, Math.round(ratio >= 1 ? px : px * ratio));
  canvas.height = Math.max(32, Math.round(ratio >= 1 ? px / ratio : px));
  const c = canvas.getContext("2d")!;
  const y = yarn(color);
  c.fillStyle = y.base;
  c.fillRect(0, 0, canvas.width, canvas.height);
  PATTERNS[pattern](c, canvas.width, canvas.height, px / size, y);
  if (pattern !== "shaggy") {
    // the weave: faint rows, darker and lighter in turn
    c.globalAlpha = 0.05;
    for (let i = 0; i < canvas.height; i += 4) {
      c.fillStyle = i % 8 ? "#000" : "#fff";
      c.fillRect(0, i, canvas.width, 2);
    }
    c.globalAlpha = 1;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  m = new THREE.MeshStandardMaterial({ map, roughness: 1 });
  m.userData.laid = true;
  materials.set(key, m);
  return m;
}

/** Tassels at both short ends, `fl` long, standing a little unevenly. */
function fringe(b: Builder, w: number, d: number, fl: number, h: number) {
  const m = mat("#eee6d4", { roughness: 1 });
  const n = Math.max(4, Math.round(d / 0.035));
  for (const sx of [-1, 1])
    for (let i = 0; i < n; i++) {
      const z = -d / 2 + (d * (i + 0.5)) / n;
      b.batch(new THREE.BoxGeometry(fl, Math.max(0.003, h * 0.4), 0.012), m, matrix(sx * (w / 2 - fl / 2), Math.max(0.0015, h * 0.2), z, 0, sx * (((i * 7) % 5) - 2) * 0.05, 0));
    }
}

const chosen = (b: Builder, first: Pattern) => (b.options.pattern as Pattern | undefined) ?? first;
/** A texture from outside over a rug, in metres from its corner: a photo of a rug, as wide as the rug, shows once. */
const covered = (b: Builder, geo: THREE.BufferGeometry, w: number, d: number, h: number, f: THREE.Material) => {
  // (a plain geometry: a box would get its coordinates anew)
  const laid = new THREE.BufferGeometry().copy(laidOver(geo));
  const uv = laid.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  b.add(laid, f, 0, h / 2, 0);
};
const flat = (first: Pattern): Build => (b, w, d, h, f, color) => {
  if (b.textured) covered(b, new THREE.BoxGeometry(w, h, d), w, d, h, f);
  else b.box(w, h, d, 0, 0, 0, woven(chosen(b, first), color, w, d));
};

/** A rug with a pile or a fringe of its own: under a texture from outside, a plain one. */
const piled = (draw: Build): Build => (b, ...rest) => (b.textured ? flat("plain") : draw)(b, ...rest);

/** A hanging cloth, pleated at its head and falling in wider folds, its inner edge at x = 0 and `dir` the way it goes. */
function hanging(width: number, height: number, dir: number, depth: number, folds: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, folds * 8, 6);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / height; // 0 at the head … 1 at the hem
    const x = p.getX(i) / width + 0.5;
    p.setZ(i, Math.sin(x * Math.PI * 2 * folds) * depth * (0.45 + 0.55 * t) + Math.sin(x * Math.PI * 5 + 1) * depth * 0.35 * t);
  }
  // (a texture in metres)
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height);
  geo.translate(dir * (width / 2), 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export const BUILDERS: Record<string, Build> = {
  rug: flat("border"),
  rug_runner: flat("stripes"),
  outdoor_rug: flat("stripes"),
  rug_round: (b, w, d, h, f, color) => {
    const disc = new THREE.CylinderGeometry(0.5, 0.5, h, 56).scale(w, 1, d);
    if (b.textured) covered(b, disc, w, d, h, f);
    else b.add(disc, woven(chosen(b, "rings"), color, w, d), 0, h / 2, 0);
  },
  rug_persian: piled((b, w, d, h, _f, color) => {
    const fl = Math.min(0.07, w * 0.04);
    b.box(w - 2 * fl, h, d, 0, 0, 0, woven("persian", color, w - 2 * fl, d));
    fringe(b, w, d, fl, h);
  }),
  rug_berber: piled((b, w, d, h, _f, color) => {
    const fl = Math.min(0.06, w * 0.04);
    b.box(w - 2 * fl, h, d, 0, 0, 0, woven("berber", color, w - 2 * fl, d), Math.min(0.006, h / 2));
    fringe(b, w, d, fl, Math.min(h, 0.01));
  }),
  rug_shaggy: piled((b, w, d, h, _f, color) => {
    // a thick pile: strands painted over it, tufts standing up all over and hanging out round its edge
    const m = woven("shaggy", color, w, d);
    b.box(w - 0.03, h * 0.7, d - 0.03, 0, 0, 0, m, Math.min(0.02, h * 0.3));
    const rand = random(41);
    const y = yarn(color);
    const tones = [y.base, y.light, y.base].map((c) => mat(c, { roughness: 1 }));
    const tuft = (x: number, z: number, lean: number, turn: number) => b.batch(new THREE.ConeGeometry(0.014, h * 0.75, 4).translate(0, h * 0.3, 0), tones[Math.floor(rand() * 3)], matrix(x, h * 0.3, z, lean, turn, 0));
    const n = Math.min(900, Math.round(w * d * 260));
    for (let i = 0; i < n; i++) tuft((rand() - 0.5) * (w - 0.06), (rand() - 0.5) * (d - 0.06), (rand() - 0.5) * 1.1, rand() * Math.PI * 2);
    const round = Math.round((2 * (w + d)) / 0.022);
    for (let i = 0; i < round; i++) {
      let t = (i / round) * 2 * (w + d);
      const [iw, id] = [w - 0.04, d - 0.04];
      if (t < w) tuft(-iw / 2 + (t / w) * iw, id / 2, 1.2, 0);
      else if ((t -= w) < d) tuft(iw / 2, id / 2 - (t / d) * id, 1.2, Math.PI / 2);
      else if ((t -= d) < w) tuft(iw / 2 - (t / w) * iw, -id / 2, 1.2, Math.PI);
      else tuft(-iw / 2, -id / 2 + ((t - w) / d) * id, 1.2, -Math.PI / 2);
    }
  }),
  curtains: (b, w, _d, h, f, color, a) => {
    // a rod with knobs and rings, the panels hanging from it (options.fabric: drapes, sheers or both;
    // options.side: a pair, or one panel to the left or right)
    const fabric = b.options.fabric ?? "drapes";
    const side = b.options.side ?? "both";
    const y = h - 0.05;
    const top = y - 0.02;
    b.rod(v(-w / 2 - 0.05, y, 0), v(w / 2 + 0.05, y, 0), 0.012, a, 10);
    for (const sx of [-1, 1]) {
      b.sphere(0.024, sx * (w / 2 + 0.06), y, 0, a, 1, 1, 1, 12);
      b.box(0.02, 0.05, 0.05, sx * (w / 2 - 0.02), y - 0.025, -0.03, a, 0.004);
    }
    const cloth = b.textured ? f.clone() : mat(FINISHES[color] ?? FINISHES.beige, { side: THREE.DoubleSide, roughness: 1 });
    cloth.side = THREE.DoubleSide;
    const sheer = mat("#f7f4ec", { side: THREE.DoubleSide, roughness: 1, transparent: true, opacity: 0.5, depthWrite: false });
    const ends = side === "both" ? [-1, 1] : side === "left" ? [-1] : [1];
    // pinned at the outer end, so a linked cover draws it closed by widening it
    const panel = (sx: number, width: number, m: THREE.Material, z: number, depth: number, closed: number) => {
      const folds = Math.max(3, Math.round(width / 0.09));
      const mesh = b.add(hanging(width, top - 0.01, -sx, depth, folds), m, sx * (w / 2), (top - 0.01) / 2 + 0.01, z);
      mesh.userData.curtain = closed / width;
    };
    const reach = w / ends.length;
    if (fabric === "both") b.add(hanging(w, top - 0.02, 1, 0.012, Math.max(4, Math.round(w / 0.16))), sheer, -w / 2, (top - 0.02) / 2 + 0.02, -0.035);
    for (const sx of ends) {
      const width = Math.min(reach, w * (ends.length === 2 ? 0.26 : 0.34));
      panel(sx, fabric === "sheer" ? reach * 0.72 : width, fabric === "sheer" ? sheer : cloth, 0, fabric === "sheer" ? 0.018 : 0.032, reach + 0.01);
      for (let i = 0; i < 7; i++) b.batch(new THREE.TorusGeometry(0.02, 0.003, 4, 12).rotateY(Math.PI / 2), a, matrix(sx * (w / 2 - 0.02 - ((width - 0.04) * i) / 6), y, 0));
    }
  },
};
