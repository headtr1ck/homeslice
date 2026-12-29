// More built-in pieces for the rooms of a home, and light on walls. LOOKS adds choices to pieces
// drawn elsewhere, whose first choice stays as it is. Same frame as ../modern.ts.
import * as THREE from "three";
import { back, Builder, C, glowing, ledMat, mat, part, random, screenMat } from "../modern";
import type { Build } from "../modern";
import { ball, box, clear, cyl, dark, drawn, flatRing, lit, looks, pale, pipe, plate, ring, rod, rubber, soft, steel, turned, wheelRing, xcyl, zcyl } from "./shapes";
import { laundryUnit } from "./climate-utility";
import { tileLayout, tileSize, tilesOf } from "../../model/tiles";
import type { Vec2 } from "../../model/types";

type M = THREE.Material;
type P = [number, number];
const wood = () => mat("#c9a47c", { roughness: 0.7 });
const cloth = (color: string) => mat(color, { roughness: 1 });
const CUSHION = ["#d8c9ae", "#7d9a86", "#c98a6b", "#e9e4da", "#5f7a94"];

/** A cushion standing against something behind it. */
const cushion = (b: Builder, s: number, x: number, y: number, z: number, color: string, turn = 0) => soft(b, s, s, s * 0.3, x, y, z, cloth(color), s * 0.13, -0.28, turn);

// ----- living -----

/** A wall unit round a television: slats behind it, a low board, open shelves at both ends. */
const mediaWall: Build = (b, w, d, h, f) => {
  const zb = back(d);
  const side = Math.min(0.5, w * 0.17);
  const mid = w - 2 * side;
  const t = 0.022;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - side / 2);
    for (const sx of [-1, 1]) box(b, t, h, d * 0.8, x + sx * (side / 2 - t / 2), 0, zb + d * 0.4, f);
    box(b, side, h, 0.012, x, 0, zb + 0.006, f);
    const n = Math.max(3, Math.round(h / 0.4));
    for (let i = 0; i <= n; i++) box(b, side - 2 * t, t, d * 0.78, x, (i * (h - t)) / n, zb + d * 0.4, f);
    // books, vases and boxes
    const rand = random(s > 0 ? 31 : 17);
    for (let i = 0; i < n; i++) {
      const y = (i * (h - t)) / n + t;
      const room = h / n - 0.06;
      if (i % 3 === 0) for (let k = 0; k < 6; k++) box(b, 0.026, room * (0.6 + rand() * 0.3), 0.16, x - side * 0.3 + k * 0.03, y, zb + d * 0.42, cloth(C.clothes[Math.floor(rand() * C.clothes.length)]));
      else if (i % 3 === 1) turned(b, [[0, 0], [0.05, 0], [0.07, room * 0.3], [0.03, room * 0.6], [0.04, room * 0.75], [0, room * 0.75]], x, y, zb + d * 0.42, pale(), 18);
      else soft(b, side * 0.6, room * 0.6, d * 0.5, x, y, zb + d * 0.42, cloth("#b7a68a"), 0.01);
    }
  }
  box(b, mid, h, 0.02, 0, 0, zb + 0.01, dark());
  const n = Math.round(mid / 0.05);
  for (let i = 0; i < n; i++) box(b, (mid / n) * 0.62, h, 0.02, -mid / 2 + ((i + 0.5) * mid) / n, 0, zb + 0.03, f);
  // the low board hangs in front of the slats, light under it
  const low = h * 0.13;
  box(b, mid, h * 0.15, d - 0.04, 0, low, zb + 0.04 + (d - 0.04) / 2, f);
  for (const s of [-1, 1]) box(b, 0.004, h * 0.15 - 0.02, 0.004, (s * mid) / 6, low + 0.01, zb + d + 0.001, dark());
  box(b, mid - 0.1, 0.008, 0.02, 0, low - 0.009, zb + d * 0.5, lit("#ffe6bf"));
  // the television
  const tw = Math.min(mid * 0.88, (h * 0.46 * 16) / 9);
  const th = (tw * 9) / 16;
  soft(b, tw, th, 0.045, 0, h * 0.4, zb + 0.065, dark(), 0.008);
  box(b, tw - 0.02, th - 0.02, 0.003, 0, h * 0.4 + 0.01, zb + 0.09, screenMat());
};

/** A seat built in under a window: panelled drawers, a long cushion, pillows at both ends. */
const windowSeat: Build = (b, w, d, h, f) => {
  const seat = h * 0.82;
  box(b, w - 0.02, 0.06, d - 0.05, 0, 0, -0.02, dark());
  box(b, w, seat - 0.06, d - 0.02, 0, 0.06, -0.01, f);
  const n = Math.max(2, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    soft(b, w / n - 0.03, seat - 0.11, 0.018, x, 0.08, d / 2 - 0.012, f, 0.004);
    xcyl(b, 0.006, 0.12, x, seat - 0.09, d / 2 + 0.012, steel(), 10);
  }
  soft(b, w - 0.01, h - seat, d - 0.01, 0, seat, 0, cloth("#ddd5c4"), 0.025);
  for (const [i, s] of [-1, 1].entries()) {
    cushion(b, Math.min(0.42, d * 0.8), s * (w / 2 - 0.28), h, back(d) + 0.1, CUSHION[i + 1], -s * 0.35);
    cushion(b, Math.min(0.34, d * 0.65), s * (w / 2 - 0.55), h, back(d) + 0.13, CUSHION[i * 2], -s * 0.2);
  }
};

/** A woven basket: rings of cane one over the other, a handle at each side; what lies in it. */
const basket =
  (fill: (b: Builder, R: number, h: number) => void): Build =>
  (b, w, d, h, f) => {
    const R = Math.min(w, d) / 2 - 0.012;
    const wall = h * 0.72;
    const at = (t: number) => R * (0.82 + 0.18 * Math.sin(t * Math.PI * 0.62));
    turned(b, [[0, 0.004], [at(0) - 0.004, 0.004], ...[0.25, 0.5, 0.75, 1].map((t): P => [at(t) - 0.004, wall * t]), ...[1, 0.75, 0.5, 0.25].map((t): P => [at(t) - 0.016, wall * t]), [at(0) - 0.016, 0.02], [0, 0.02]], 0, 0, 0, f, 26);
    const n = Math.round(wall / 0.024);
    for (let i = 0; i <= n; i++) flatRing(b, at(i / n), 0.011, 0, 0.011 + (i * (wall - 0.012)) / n, 0, f, 26);
    for (const s of [-1, 1]) pipe(b, [[s * at(1), wall - 0.03, -0.06], [s * (at(1) + 0.004), wall + 0.05, -0.035], [s * (at(1) + 0.004), wall + 0.05, 0.035], [s * at(1), wall - 0.03, 0.06]], 0.008, f, 14);
    fill(b, R * 0.9, h);
  };
const BASKETS: Record<string, Build> = {
  blankets: basket((b, R, h) => {
    for (const [i, c] of ["#e6dfd2", "#a9b7a4", "#c9a28a"].entries()) xcyl(b, R * 0.3, R * 1.35, 0, h * (0.64 + i * 0.03), (i - 1) * R * 0.5, cloth(c), 18);
    // one hangs over the rim
    soft(b, R * 0.9, h * 0.4, 0.03, 0, h * 0.4, R + 0.035, cloth("#e6dfd2"), 0.012);
    soft(b, R * 0.9, 0.03, R * 0.7, 0, h * 0.78, R * 0.72, cloth("#e6dfd2"), 0.012);
  }),
  cushions: basket((b, R, h) => {
    for (const [i, x] of [-0.3, 0.32, 0].entries()) soft(b, R * 1.15, R * 1.15, R * 0.36, x * R, h * 0.42, (i - 1) * R * 0.45, cloth(CUSHION[i]), R * 0.15, 0, x * 0.5, x * 0.4);
  }),
  firewood: basket((b, R, h) => {
    const rand = random(12);
    for (let i = 0; i < 9; i++) {
      const [a, r] = [i * 2.4, R * 0.62 * Math.sqrt(i / 9)];
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const len = h * (0.75 + rand() * 0.2);
      cyl(b, 0.034, 0.036, len, x, 0.03, z, cloth("#6b4f38"), 9);
      cyl(b, 0.03, 0.03, 0.004, x, 0.03 + len, z, wood(), 9);
    }
  }),
  toys: basket((b, R, h) => {
    const colors = ["#d9534f", "#4a90d9", "#e8b93c", "#5fae6a", "#b06fc4"];
    for (const [i, c] of colors.entries()) {
      const a = i * 1.26;
      if (i % 2) soft(b, 0.1, 0.1, 0.1, Math.cos(a) * R * 0.5, h * 0.66, Math.sin(a) * R * 0.5, mat(c, { roughness: 0.6 }), 0.01, 0.3, a);
      else ball(b, 0.068, Math.cos(a) * R * 0.5, h * 0.74, Math.sin(a) * R * 0.5, mat(c, { roughness: 0.5 }));
    }
    ball(b, 0.07, 0, h * 0.82, 0, cloth("#b98d62"));
    ball(b, 0.05, 0, h * 0.94, 0.01, cloth("#b98d62"));
    for (const s of [-1, 1]) ball(b, 0.018, s * 0.036, h * 0.94 + 0.04, 0, cloth("#b98d62"));
  }),
  empty: basket(() => {}),
};

// ----- kitchen -----

const HOODS: Record<string, Build> = {
  box: (b, w, d, h, f) => {
    const t = Math.min(0.1, h * 0.2);
    soft(b, w, t, d, 0, 0, 0, f, 0.004);
    box(b, w * 0.32, h - t, d * 0.5, 0, t, 0, f);
    hoodUnder(b, w * 0.8, d * 0.7);
  },
  cylinder: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    cyl(b, r, r, h, 0, 0, 0, f, 40);
    hoodUnder(b, r * 1.1, r * 1.1);
  },
  glass: (b, w, d, h, f) => {
    const t = Math.min(0.07, h * 0.15);
    soft(b, w, 0.01, d, 0, t * 0.5, 0, clear(), 0.004);
    soft(b, w * 0.66, t, d * 0.6, 0, 0, 0, f, 0.004);
    box(b, w * 0.3, h - t, d * 0.42, 0, t, 0, f);
    hoodUnder(b, w * 0.5, d * 0.45);
  },
};
/** Under a hood: its filters, a lamp at each corner. */
function hoodUnder(b: Builder, w: number, d: number) {
  for (const s of [-1, 1]) box(b, w / 2 - 0.01, 0.003, d, (s * w) / 4, -0.003, 0, mat("#9ba1a7", { metalness: 0.7, roughness: 0.35 }));
  const lamp = part(mat("#fff3d6", { emissive: "#ffe8b8", emissiveIntensity: 0.8 }), "cook");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(b, 0.022, 0.022, 0.003, sx * w * 0.42, -0.006, sz * d * 0.4, lamp, 14);
}

const FRIDGES: Record<string, Build> = {
  // an upright freezer: one tall door, a frost line, its temperature
  freezer: (b, w, d, h, f) => {
    box(b, w - 0.02, 0.04, d - 0.08, 0, 0, -0.02, dark());
    soft(b, w, h - 0.04, d - 0.06, 0, 0.04, -0.03, f, 0.01);
    soft(b, w - 0.004, h - 0.05, 0.05, 0, 0.045, d / 2 - 0.026, f, 0.01);
    rod(b, [-w / 2 + 0.06, h * 0.42, d / 2 + 0.025], [-w / 2 + 0.06, h * 0.78, d / 2 + 0.025], 0.009, steel());
    for (const y of [0.43, 0.77]) rod(b, [-w / 2 + 0.06, h * y, d / 2 - 0.005], [-w / 2 + 0.06, h * y, d / 2 + 0.025], 0.007, steel());
    box(b, 0.12, 0.035, 0.003, w * 0.2, h - 0.13, d / 2, mat(C.screen, { roughness: 0.2 }));
    box(b, 0.03, 0.012, 0.004, w * 0.2 - 0.03, h - 0.118, d / 2 + 0.001, ledMat("#6fc4ff"));
    // a snowflake
    for (let i = 0; i < 3; i++) box(b, 0.05, 0.005, 0.003, w * 0.2, h - 0.2, d / 2, mat("#8fb8d0"), 0, 0, (i * Math.PI) / 3);
  },
  // a drinks fridge: a glass door, lit shelves full of bottles and cans
  drinks: (b, w, d, h, f) => {
    const t = 0.035;
    const [y0, y1] = [0.1, h - 0.14];
    box(b, w, y0, d - 0.03, 0, 0, -0.015, f);
    box(b, w, h - y1, d - 0.03, 0, y1, -0.015, f);
    for (const s of [-1, 1]) box(b, t, y1 - y0, d - 0.03, s * (w / 2 - t / 2), y0, -0.015, f);
    box(b, w - 2 * t, y1 - y0, 0.02, 0, y0, back(d) + 0.01, pale());
    const n = Math.max(2, Math.round((y1 - y0) / 0.33));
    const rand = random(8);
    for (let i = 0; i < n; i++) {
      const y = y0 + (i * (y1 - y0)) / n;
      box(b, w - 2 * t, 0.008, d - 0.12, 0, y, -0.02, steel());
      const across = Math.max(3, Math.floor((w - 2 * t) / 0.085));
      const color = ["#4f7a45", "#b5362e", "#d9a33a", "#7a4a2a", "#4a90d9"];
      for (let k = 0; k < across; k++) {
        const x = -w / 2 + t + ((k + 0.5) * (w - 2 * t)) / across;
        const m = mat(color[(i + Math.floor(rand() * 2)) % color.length], { roughness: 0.25 });
        if (i % 2) cyl(b, 0.033, 0.033, 0.12, x, y + 0.008, d * 0.22, m, 12);
        else turned(b, [[0, 0], [0.034, 0], [0.034, 0.14], [0.013, 0.2], [0.013, 0.25], [0, 0.25]], x, y + 0.008, d * 0.22, m, 12);
      }
    }
    box(b, w - 2 * t - 0.04, 0.01, 0.02, 0, y1 - 0.012, d * 0.32, ledMat("#e8f4ff"));
    // the door: a frame and its pane
    const z = d / 2 - 0.015;
    for (const s of [-1, 1]) box(b, 0.04, y1 - y0, 0.03, s * (w / 2 - 0.02), y0, z, dark());
    for (const y of [y0, y1 - 0.04]) box(b, w, 0.04, 0.03, 0, y, z, dark());
    box(b, w - 0.08, y1 - y0 - 0.08, 0.006, 0, y0 + 0.04, z, clear());
    rod(b, [-w / 2 + 0.02, h * 0.4, d / 2 + 0.025], [-w / 2 + 0.02, h * 0.62, d / 2 + 0.025], 0.008, steel());
  },
};

/** A kitchen in one piece for a small flat: a sink, two plates, a fridge under the top. */
const kitchenette: Build = (b, w, d, h, f, _c, a) => {
  const zb = back(d);
  const zf = d / 2 - 0.02;
  box(b, w - 0.02, 0.1, d - 0.08, 0, 0, -0.04, dark());
  box(b, w, h - 0.14, d - 0.03, 0, 0.1, zb + (d - 0.03) / 2, f);
  soft(b, w, 0.04, d, 0, h - 0.04, 0, a, 0.004);
  // a cupboard under the sink, the small fridge beside it
  const fw = Math.min(0.55, w * 0.46);
  const cw = w - fw;
  soft(b, cw - 0.006, h - 0.16, 0.018, -fw / 2, 0.11, zf + 0.004, f, 0.003);
  xcyl(b, 0.006, 0.16, -fw / 2, h - 0.12, zf + 0.026, steel(), 10);
  soft(b, fw - 0.006, h - 0.16, 0.02, cw / 2, 0.11, zf + 0.005, pale(), 0.006);
  rod(b, [cw / 2 - fw / 2 + 0.05, h * 0.5, zf + 0.03], [cw / 2 - fw / 2 + 0.05, h * 0.78, zf + 0.03], 0.007, steel());
  box(b, 0.012, 0.012, 0.003, w / 2 - 0.05, h - 0.09, zf + 0.016, ledMat("#6fc4ff"));
  // the sink and its tap
  const [sx, sw, sd] = [-w * 0.24, Math.min(0.42, w * 0.36), d * 0.6];
  soft(b, sw, 0.006, sd, sx, h - 0.001, 0, steel(), 0.003);
  box(b, sw - 0.05, 0.003, sd - 0.06, sx, h + 0.0045, 0.01, mat("#6f757a", { metalness: 0.4, roughness: 0.5 }));
  pipe(b, [[sx, h, zb + 0.08], [sx, h + 0.2, zb + 0.08], [sx, h + 0.27, zb + 0.14], [sx, h + 0.2, zb + 0.2]], 0.011, steel(), 20);
  // two plates
  const hx = w * 0.24;
  soft(b, 0.3, 0.008, d * 0.78, hx, h, 0, mat(C.screen, { roughness: 0.1 }), 0.003);
  const hot = part(mat("#6a3a34", { emissive: "#d8402a", emissiveIntensity: 0.15 }), "cook");
  for (const [s, r] of [[-1, 0.075], [1, 0.095]] as const) flatRing(b, r, 0.003, hx, h + 0.009, s * d * 0.19, hot, 30);
};

/** A washing machine or a dryer in a run of units: the machine as it is, under the worktop. */
export function laundryBase(b: Builder, w: number, d: number, h: number, f: M, a: M, kind: "washer" | "dryer") {
  const top = 0.04;
  const mw = Math.min(0.6, w);
  laundryUnit(b, mw - 0.006, d - 0.03, h - top - 0.012, pale(), mat("#7e8389", { metalness: 0.5, roughness: 0.4 }), kind);
  // (a wider unit: the rest is closed at both sides)
  if (w - mw > 0.02) for (const s of [-1, 1]) box(b, (w - mw) / 2, h - top, d - 0.03, s * (mw / 2 + (w - mw) / 4), 0, -0.015, f);
  soft(b, w, top, d, 0, h - top, 0, a, 0.003);
}

const WASHER_CABINETS: Record<string, Build> = {
  // round the machine up to over one's head: doors above it, a shelf for towels
  tall: (b, w, d, h, f) => {
    const t = 0.02;
    const mh = Math.min(0.86, h * 0.45);
    for (const s of [-1, 1]) box(b, t, h, d - 0.04, s * (w / 2 - t / 2), 0, -0.02, f);
    box(b, w - 2 * t, h, 0.01, 0, 0, back(d) + 0.005, f);
    const over = mh + 0.03;
    for (const y of [over, over + 0.32, h - t]) box(b, w - 2 * t, t, d - 0.05, 0, y, -0.02, f);
    laundryUnit(b, Math.min(0.6, w - 2 * t - 0.01), Math.min(0.6, d - 0.04), mh, pale(), mat("#7e8389", { metalness: 0.5, roughness: 0.4 }), "washer");
    for (const [i, c] of ["#e9e4da", "#9fb4b8", "#c9b8a4"].entries()) soft(b, 0.16, 0.13, d * 0.55, (i - 1) * 0.19 * (w / 0.7), over + t, -0.02, cloth(c), 0.03);
    const y0 = over + 0.32 + t;
    for (const s of [-1, 1]) {
      soft(b, w / 2 - 0.004, h - y0 - 0.006, 0.018, (s * w) / 4, y0, d / 2 - 0.03, f, 0.003);
      rod(b, [s * 0.03, y0 + 0.05, d / 2 - 0.004], [s * 0.03, y0 + 0.2, d / 2 - 0.004], 0.005, steel());
    }
  },
  // beside a cupboard, a basin on the top over both
  basin: (b, w, d, h, f) => {
    const mw = Math.min(0.6, w * 0.6);
    const top = 0.05;
    const x0 = -w / 2 + mw / 2 + 0.01;
    const machine = new Builder(b.options);
    laundryUnit(machine, mw - 0.01, d - 0.03, h - top - 0.012, pale(), mat("#7e8389", { metalness: 0.5, roughness: 0.4 }), "washer");
    const g = machine.done();
    g.position.x = x0;
    b.g.add(g);
    const cw = w - mw - 0.02;
    box(b, cw, h - top - 0.08, d - 0.05, w / 2 - cw / 2, 0.08, -0.025, f);
    soft(b, cw - 0.006, h - top - 0.09, 0.018, w / 2 - cw / 2, 0.085, d / 2 - 0.038, f, 0.003);
    xcyl(b, 0.005, 0.12, w / 2 - cw / 2, h - top - 0.06, d / 2 - 0.016, steel(), 10);
    soft(b, w, top, d, 0, h - top, 0, f, 0.004);
    const r = Math.min(0.2, d * 0.32);
    turned(b, [[0, 0], [r * 0.6, 0], [r, 0.11], [r - 0.012, 0.115], [r * 0.55, 0.015], [0, 0.012]], w * 0.12, h, 0.02, pale(), 32);
    const zt = back(d) + 0.07;
    pipe(b, [[w * 0.12, h, zt], [w * 0.12, h + 0.24, zt], [w * 0.12, h + 0.28, zt + 0.06], [w * 0.12, h + 0.24, zt + 0.13]], 0.01, steel(), 18);
  },
};

// ----- kids -----

const HIGH_CHAIRS: Record<string, Build> = {
  // a wooden chair that grows along: two slanting sides, a seat and a footrest between them
  wood: drawn([0.46, 0.5, 0.8], (s, f, a) => {
    for (const sx of [-1, 1]) {
      box(s, 0.028, 0.03, 0.5, sx * 0.2, 0, 0, f);
      rod(s, [sx * 0.2, 0.02, 0.2], [sx * 0.2, 0.8, -0.2], 0.02, f, 4);
    }
    soft(s, 0.38, 0.02, 0.3, 0, 0.5, 0.02, f, 0.006);
    soft(s, 0.36, 0.025, 0.28, 0, 0.52, 0.02, a, 0.01);
    soft(s, 0.38, 0.02, 0.26, 0, 0.24, 0.13, f, 0.006);
    for (const y of [0.62, 0.72]) soft(s, 0.38, 0.06, 0.018, 0, y, -0.13 - (y - 0.62) * 0.5, f, 0.006, -0.46);
    pipe(s, [[-0.2, 0.66, -0.12], [-0.19, 0.67, 0.08], [0, 0.67, 0.15], [0.19, 0.67, 0.08], [0.2, 0.66, -0.12]], 0.012, f, 26);
  }),
  // a plastic one on four slanting legs, a tray in front
  plastic: drawn([0.58, 0.62, 0.9], (s, f, a) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      rod(s, [sx * 0.15, 0.52, sz * 0.12], [sx * 0.27, 0.01, sz * 0.29], 0.013, a);
      ball(s, 0.018, sx * 0.27, 0.018, sz * 0.29, rubber(), 1, 1, 1, 8);
    }
    soft(s, 0.36, 0.06, 0.32, 0, 0.5, 0, f, 0.025);
    soft(s, 0.36, 0.36, 0.05, 0, 0.53, -0.16, f, 0.024, -0.14);
    for (const sx of [-1, 1]) soft(s, 0.045, 0.15, 0.3, sx * 0.17, 0.52, 0, f, 0.02);
    soft(s, 0.5, 0.022, 0.32, 0, 0.67, 0.17, f, 0.01);
    soft(s, 0.44, 0.006, 0.26, 0, 0.69, 0.17, pale(), 0.003);
    turned(s, [[0, 0], [0.05, 0], [0.07, 0.04], [0.064, 0.04], [0.045, 0.008], [0, 0.008]], -0.07, 0.696, 0.17, mat("#7fb6c9", { roughness: 0.5 }), 18);
  }),
};

/** A shelf that shows its picture books from the front. */
const coverShelf: Build = (b, w, d, h, f) => {
  const t = 0.018;
  for (const s of [-1, 1]) plate(b, [[-d / 2, 0], [d / 2, 0], [d / 2, h * 0.22], [-d / 2 + 0.06, h], [-d / 2, h]], t, s * (w / 2 - t / 2), 0, 0, f, -Math.PI / 2);
  const rows = Math.max(3, Math.round(h / 0.28));
  const color = ["#d9534f", "#4a90d9", "#e8b93c", "#5fae6a", "#b06fc4", "#ee8a3c", "#59b8b0", "#e88bb0"];
  for (let i = 0; i < rows; i++) {
    const y = 0.06 + (i * (h - 0.22)) / rows;
    const z = d / 2 - 0.05 - ((d - 0.1) * i) / rows;
    box(b, w - 2 * t, t, 0.07, 0, y, z - 0.02, f);
    box(b, w - 2 * t, 0.05, 0.01, 0, y, z + 0.012, f);
    box(b, w - 2 * t, h / rows - 0.02, 0.008, 0, y, z - 0.065, f, -0.12);
    const n = Math.max(2, Math.floor((w - 2 * t) / 0.23));
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + ((k + 0.5) * w) / n;
      const m = mat(color[(i * 3 + k) % color.length], { roughness: 0.6 });
      const bh = Math.min(0.23, h / rows - 0.03);
      box(b, 0.17, bh, 0.012, x, y + t, z - 0.028, m, -0.14);
      ball(b, 0.035, x, y + t + bh * 0.6, z - 0.03, pale(), 1, 1, 0.25, 12);
    }
  }
};

/** A corner to read in: a canopy hung from its ring, a round mat, cushions and books. */
const canopy: Build = (b, w, d, h, f) => {
  const R = Math.min(w, d) / 2;
  const color = `#${(f as THREE.MeshStandardMaterial).color.getHexString()}`;
  const veil = mat(color, { side: THREE.DoubleSide, roughness: 1 });
  const top = h - 0.12;
  rod(b, [0, h - 0.06, 0], [0, h, 0], 0.004, steel(), 5);
  // the cloth falls round the back, open in front
  const open = 1.75;
  const seg = 44;
  const pos: number[] = [];
  const idx: number[] = [];
  const levels = [[0.02, h - 0.05], [R * 0.34, top - 0.05], [R * 0.5, top * 0.6], [R * 0.86, 0.03]];
  for (const [r, y] of levels)
    for (let i = 0; i <= seg; i++) {
      const a = Math.PI / 2 + open / 2 + (i / seg) * (Math.PI * 2 - open);
      const rr = r * (1 + (r > 0.05 ? 0.05 : 0) * Math.sin(i * 1.9));
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
    }
  for (let l = 0; l < levels.length - 1; l++) for (let i = 0; i < seg; i++) {
    const p = l * (seg + 1) + i;
    idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  b.batch(geo, veil);
  flatRing(b, R * 0.34, 0.008, 0, top - 0.05, 0, wood(), 32);
  cyl(b, R * 0.95, R * 0.95, 0.05, 0, 0, 0.02, cloth("#e6dfd2"), 36);
  for (const [i, x] of [-0.32, 0.05, 0.38].entries()) cushion(b, 0.32, x * R * 1.2, 0.05, -R * 0.42 + Math.abs(x) * 0.1, CUSHION[i], -x * 0.8);
  for (const [i, c] of ["#d9534f", "#4a90d9", "#e8b93c"].entries()) box(b, 0.2, 0.02, 0.15, R * 0.42, 0.05 + i * 0.02, R * 0.4, mat(c), 0, 0.3 + i * 0.25);
};

// ----- office -----

/** The outline of a meeting table's top. */
const TOPS: Record<string, (w: number, d: number) => P[]> = {
  boat: (w, d) => [-1, 1].flatMap((s) => Array.from({ length: 13 }, (_, i): P => [s * (w / 2) * (-1 + i / 6), -s * d * (0.36 + 0.14 * Math.cos(((i - 6) / 6) * (Math.PI / 2)))])),
  round: (w, d) => Array.from({ length: 48 }, (_, i): P => [(Math.cos((i / 48) * Math.PI * 2) * w) / 2, (Math.sin((i / 48) * Math.PI * 2) * d) / 2]),
  rect: (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]],
};
const meeting =
  (shape: string): Build =>
  (b, w, d, h, f, _c, a) => {
    const t = 0.03;
    plate(b, TOPS[shape](w, d), t, 0, h - t / 2, 0, f, 0, -Math.PI / 2);
    if (shape === "round") {
      cyl(b, 0.05, 0.05, h - t, 0, 0, 0, a, 20);
      cyl(b, Math.min(w, d) * 0.28, Math.min(w, d) * 0.3, 0.02, 0, 0, 0, a, 36);
    } else
      for (const s of [-1, 1]) {
        // frames shaped like an A, a beam between them
        const x = s * w * 0.34;
        for (const sz of [-1, 1]) rod(b, [x, h - t, sz * d * 0.12], [x, 0.02, sz * d * 0.34], 0.024, a, 4);
        box(b, 0.05, 0.02, d * 0.72, x, 0, 0, a);
        box(b, 0.05, 0.03, d * 0.5, x, h - t - 0.03, 0, a);
      }
    if (shape !== "round") box(b, w * 0.68, 0.04, 0.05, 0, h - t - 0.05, 0, a);
    // sockets in the middle, a conference phone
    soft(b, 0.26, 0.006, 0.1, w * 0.12, h - 0.001, 0, dark(), 0.003);
    for (const s of [-1, 1]) cyl(b, 0.02, 0.02, 0.002, w * 0.12 + s * 0.06, h + 0.005, 0, mat("#5a5d61"), 14);
    turned(b, [[0, 0], [0.09, 0], [0.07, 0.03], [0.02, 0.045], [0, 0.045]], -w * 0.1, h, 0, dark(), 3);
    ball(b, 0.006, -w * 0.1, h + 0.046, 0, ledMat("#3fd27a"), 1, 1, 1, 8);
  };

/** A whiteboard on wheels, some notes on it. */
const mobileBoard: Build = (b, w, d, h, f, _c, a) => {
  const y0 = h * 0.42;
  const bh = h - y0 - 0.03;
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.04);
    rod(b, [x, 0.08, 0], [x, h - 0.02, 0], 0.014, a);
    rod(b, [x, 0.08, back(d) + 0.04], [x, 0.08, d / 2 - 0.04], 0.014, a);
    for (const sz of [-1, 1]) wheelRing(b, 0.024, 0.012, x, 0.036, sz * (d / 2 - 0.05), rubber(), 16);
  }
  rod(b, [-w / 2 + 0.04, 0.22, 0], [w / 2 - 0.04, 0.22, 0], 0.01, a);
  soft(b, w - 0.12, bh, 0.02, 0, y0, 0, f, 0.004);
  for (const s of [-1, 1]) {
    box(b, 0.014, bh, 0.028, s * (w / 2 - 0.065), y0, 0, a);
    box(b, w - 0.12, 0.014, 0.028, 0, s < 0 ? y0 : y0 + bh - 0.014, 0, a);
  }
  box(b, w * 0.4, 0.01, 0.06, 0, y0 - 0.01, 0.04, a);
  for (const [i, c] of ["#d9534f", "#4a90d9", "#2b2c2e"].entries()) xcyl(b, 0.008, 0.11, -0.13 + i * 0.13, y0 + 0.008, 0.045, mat(c), 10);
  const z = 0.0115;
  const note = (c: string, x: number, y: number) => box(b, 0.09, 0.09, 0.002, x, y0 + y * bh, z, mat(c, { roughness: 0.9 }));
  for (const [i, c] of ["#f2d64b", "#f29ab0", "#8fd0a0", "#f2d64b"].entries()) note(c, w * 0.18 + (i % 2) * 0.12, 0.3 + (i >> 1) * 0.28);
  for (let i = 0; i < 4; i++) box(b, w * (0.34 - i * 0.05), 0.007, 0.002, -w * 0.4 + (w * (0.34 - i * 0.05)) / 2, y0 + bh * (0.78 - i * 0.15), z, mat(["#2f4d8f", "#2f4d8f", "#b5362e", "#2f4d8f"][i]));
};

/** A docking station: a flat bar with its sockets, a cable to the computer. */
const dock: Build = (b, w, d, h, f) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.006);
  for (let i = 0; i < 5; i++) box(b, i < 3 ? 0.013 : 0.009, 0.005, 0.002, -w * 0.32 + i * w * 0.13, h * 0.42, d / 2, dark());
  cyl(b, 0.0045, 0.0045, 0.002, w * 0.34, h, d * 0.2, ledMat("#e8f4ff"), 12);
  pipe(b, [[w / 2 - 0.004, h * 0.4, 0], [w / 2 + 0.03, h * 0.3, 0.01], [w / 2 + 0.05, 0.004, 0.05], [w / 2 + 0.02, 0.004, 0.1]], 0.0025, dark(), 20);
};

// ----- workshop -----

/** Rows of small clear drawers on the wall, screws and plugs in them. */
const partsCabinet: Build = (b, w, d, h, f) => {
  box(b, w, h, 0.012, 0, 0, back(d) + 0.006, f);
  for (const s of [-1, 1]) {
    box(b, 0.012, h, d - 0.02, s * (w / 2 - 0.006), 0, -0.01, f);
    box(b, w, 0.012, d - 0.02, 0, s < 0 ? 0 : h - 0.012, -0.01, f);
  }
  // small ones above, larger ones in the lowest two rows
  const rows = Math.max(4, Math.round(h / 0.07));
  const rh = (h - 0.03) / (rows + 1.2);
  const rand = random(19);
  let y = 0.015;
  for (let r = 0; r < rows; r++) {
    const big = r < 2;
    const n = Math.max(2, Math.round(w / (big ? 0.12 : 0.06)));
    const hh = big ? rh * 1.6 : rh;
    for (let i = 0; i < n; i++) {
      const [x, cw] = [-w / 2 + 0.014 + ((i + 0.5) * (w - 0.028)) / n, (w - 0.028) / n - 0.004];
      box(b, cw, hh * (0.25 + rand() * 0.3), d * 0.5, x, y + 0.004, 0.01, mat(["#b5955a", "#8d9299", "#4d6a88", "#a8322d"][Math.floor(rand() * 4)], { roughness: 0.6 }));
      box(b, cw, hh - 0.005, 0.004, x, y, d / 2 - 0.008, clear());
      box(b, cw * 0.5, 0.006, 0.01, x, y + hh * 0.55, d / 2 - 0.002, clear());
    }
    y += hh;
  }
};

/** A board for cordless tools: they hang below, their batteries charge above. */
const toolCharger: Build = (b, w, d, h, f) => {
  const shelf = h * 0.5;
  box(b, w, h, 0.016, 0, 0, back(d) + 0.008, f);
  soft(b, w, 0.02, d, 0, shelf, 0, f, 0.004);
  const n = Math.max(2, Math.round(w / 0.2));
  const teal = mat("#1f6f6b", { roughness: 0.6 });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    // a charger with its battery on, green when full
    soft(b, 0.12, 0.06, 0.13, x, shelf + 0.02, 0.01, dark(), 0.012);
    soft(b, 0.075, 0.06, 0.11, x, shelf + 0.08, 0.01, teal, 0.012);
    box(b, 0.05, 0.012, 0.114, x, shelf + 0.1, 0.01, dark());
    box(b, 0.012, 0.007, 0.003, x + 0.035, shelf + 0.046, 0.076, ledMat(i % 3 === 1 ? "#ff9a3c" : "#3fd27a"));
    // a drill hung by its body, the grip down
    const y = shelf - 0.06;
    zcyl(b, 0.032, 0.13, x, y, 0, teal, 16);
    zcyl(b, 0.022, 0.05, x, y, 0.088, dark(), 14, 0.013);
    soft(b, 0.036, 0.11, 0.045, x, y - 0.13, -0.02, dark(), 0.012, -0.15);
    soft(b, 0.065, 0.04, 0.09, x, y - 0.165, -0.015, teal, 0.01);
    for (const s of [-1, 1]) box(b, 0.008, 0.06, d * 0.5, x + s * 0.045, shelf - 0.06, -0.01, steel());
  }
};

/** A charger for a bicycle's battery on the wall, its cable coiled on a hook. */
const bikeCharger: Build = (b, w, d, h, f) => {
  const bh = h * 0.42;
  soft(b, w, bh, d, 0, h - bh, 0, f, 0.014);
  for (let i = 0; i < 5; i++) box(b, w * 0.6, 0.004, 0.003, 0, h - bh * 0.42 + i * 0.012, d / 2, dark());
  for (let i = 0; i < 4; i++) box(b, 0.014, 0.008, 0.003, -0.036 + i * 0.024, h - bh * 0.78, d / 2 + 0.001, ledMat());
  const y = h * 0.3;
  zcyl(b, 0.012, d * 0.6, 0, h - bh - 0.01, -d * 0.2, steel(), 10);
  for (let i = 0; i < 3; i++) ring(b, h * 0.19 + i * 0.008, 0.0045, 0, y, back(d) + 0.018 + i * 0.01, rubber(), 34);
  pipe(b, [[w * 0.3, h - bh, 0], [w * 0.42, h * 0.45, 0], [w * 0.36, y, back(d) + 0.03]], 0.0045, rubber(), 18);
  soft(b, 0.026, 0.06, 0.026, -w * 0.3, h * 0.05, back(d) + 0.03, dark(), 0.006);
};

/** A low bar the wheels stop at, striped. */
const wheelStop: Build = (b, w, d, h, f, color) => {
  const sec: P[] = [[-d / 2, 0], [d / 2, 0], [d * 0.26, h], [-d * 0.26, h]];
  const n = Math.max(3, Math.round(w / 0.11));
  const other = mat(color === "yellow" ? "#26282b" : "#e2c33a", { roughness: 0.9 });
  for (let i = 0; i < n; i++) plate(b, sec, w / n - 0.0005, -w / 2 + ((i + 0.5) * w) / n, 0, 0, i % 2 ? other : f, Math.PI / 2);
};

// ----- light on the wall -----

/** Tiles of light fitted together: each a little apart, glowing in the lamp's colour, which shines on the wall round them. */
const HUES = ["#ff3f86", "#ff7a1f", "#ffb81f", "#2fc45f", "#1f8fff", "#7a4dff"];
const glowTile = (i: number) => glowing(mat("#c2c0bd", { emissive: HUES[i % HUES.length], emissiveIntensity: 0.75, roughness: 0.6 }));
const lightTiles: Build = (b, w, d, h, f) => {
  const { shape, turned, tiles } = tilesOf(b.options, b.shape.tiles);
  const layout = tileLayout(shape, tiles, turned);
  const [lw, lh] = tileSize(layout);
  const k = Math.min(w / Math.max(lw, 0.01), h / Math.max(lh, 0.01));
  const at = ([x, y]: Vec2): P => [(x - (layout.min[0] + layout.max[0]) / 2) * k, (y - (layout.min[1] + layout.max[1]) / 2) * k + h / 2];
  const glow = HUES.map((_, i) => glowTile(i));
  const joints = new Map<string, P>();
  for (const [i, { corners }] of layout.cells.entries()) {
    const m = glow[(i * 2 + (i >> 2)) % glow.length];
    const pts = corners.map(at);
    if (shape === "lines") {
      const [[px, py], [qx, qy]] = pts;
      box(b, Math.hypot(qx - px, qy - py) - 0.05, 0.018, d * 0.7, (px + qx) / 2, (py + qy) / 2 - 0.009, back(d) + d * 0.6, m, 0, 0, Math.atan2(qy - py, qx - px));
      for (const p of pts) joints.set(p.map((n) => n.toFixed(3)).join(), p);
      continue;
    }
    const mid = pts.reduce((s, p): P => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0] as P);
    const within = (s: number) => pts.map(([x, y]): P => [(x - mid[0]) * s, (y - mid[1]) * s]);
    plate(b, within(0.97), d * 0.5, ...mid, back(d) + d * 0.25, f);
    plate(b, within(0.93), d * 0.5, ...mid, back(d) + d * 0.75, m);
  }
  for (const [x, y] of joints.values()) zcyl(b, 0.027, d, x, y, 0, f, 6);
  b.shine(0, h / 2, back(d) + 0.002, w + 0.9, h + 0.9);
};

/** A sign of bent light tubes on a clear plate, glowing in its finish until a lamp gives the colour. */
const SIGNS: Record<string, P[][]> = {
  heart: [Array.from({ length: 41 }, (_, i): P => { const t = (i / 40) * Math.PI * 2; return [0.03 * 16 * Math.sin(t) ** 3, 0.03 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.07]; })],
  bolt: [[[0.12, 0.48], [-0.24, -0.04], [0, -0.04], [-0.12, -0.48], [0.24, 0.08], [0, 0.08], [0.12, 0.48]]],
  star: [Array.from({ length: 11 }, (_, i): P => { const [a, r] = [Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? 0.2 : 0.48]; return [Math.cos(a) * r, Math.sin(a) * r]; })],
  cactus: [[[-0.1, -0.45], [-0.1, 0.3], [-0.06, 0.43], [0, 0.47], [0.06, 0.43], [0.1, 0.3], [0.1, -0.45]], [[-0.1, -0.12], [-0.3, -0.12], [-0.32, 0.16]], [[0.1, 0], [0.3, 0], [0.32, 0.28]], [[-0.3, -0.47], [0.3, -0.47]]],
};

/** Words of one's own as light tubes: drawn by the browser, so in any script; white on nothing, with a soft glow. */
const FONT = '500 160px "Segoe Script", "Snell Roundhand", "Dancing Script", "Comic Neue", cursive';
const words = new Map<string, { map: THREE.Texture; aspect: number }>();
export function neonWords(text: string): { map: THREE.Texture; aspect: number } | null {
  if (typeof document === "undefined") return null;
  let made = words.get(text);
  if (made) return made;
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d")!;
  c.font = FONT;
  const width = Math.ceil(c.measureText(text).width);
  [canvas.width, canvas.height] = [Math.min(2048, width + 100), 280];
  c.font = FONT;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = c.shadowColor = "#fff";
  for (const blur of [36, 10, 0]) {
    c.shadowBlur = blur;
    c.fillText(text, canvas.width / 2, 146, canvas.width - 80);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  words.set(text, (made = { map, aspect: canvas.width / canvas.height }));
  return made;
}
const neon =
  (sign: string): Build =>
  (b, w, d, h, f, color) => {
    const hue = color === "white" ? "#fff1dc" : new THREE.Color((f as THREE.MeshStandardMaterial).color).offsetHSL(0, 0.6, 0).getStyle();
    soft(b, w, h, 0.006, 0, 0, back(d) + 0.006, clear(), 0.003);
    for (const sx of [-1, 1]) for (const sy of [0.04, h - 0.04]) zcyl(b, 0.007, d * 0.8, sx * (w / 2 - 0.04), sy, 0, steel(), 10);
    b.shine(0, h / 2, back(d) + 0.002, w + 0.8, h + 0.8);
    if (sign === "text") {
      const made = neonWords(b.shape.text ?? "hello");
      if (!made) return;
      const m = glowing(new THREE.MeshStandardMaterial({ color: "#9d9a99", map: made.map, emissive: hue, emissiveMap: made.map, emissiveIntensity: 1, transparent: true, depthWrite: false }));
      const tall = Math.min(h, w / made.aspect);
      b.add(new THREE.PlaneGeometry(tall * made.aspect, tall), m, 0, h / 2, d * 0.12);
      return;
    }
    const all = SIGNS[sign].flat();
    const span = (k: 0 | 1) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k]));
    const s = Math.min((w - 0.08) / span(0), (h - 0.08) / span(1));
    const tube = glowing(mat("#9d9a99", { emissive: hue, emissiveIntensity: 1, roughness: 0.4 }));
    const sharp = sign === "bolt" || sign === "star";
    for (const line of SIGNS[sign]) {
      const pts = line.map(([x, y]): [number, number, number] => [x * s, h / 2 + y * s, d * 0.12]);
      if (sharp) pts.slice(1).forEach((p, i) => (rod(b, pts[i], p, 0.008, tube, 8), ball(b, 0.008, ...p, tube, 1, 1, 1, 8)));
      else {
        // (a line that ends where it began is one loop)
        const loop = Math.hypot(pts[0][0] - pts.at(-1)![0], pts[0][1] - pts.at(-1)![1]) < 1e-6;
        pipe(b, loop ? pts.slice(1) : pts, 0.008, tube, line.length * 4, loop);
      }
    }
  };

// ----- a pool's machines -----

/** The pump: a motor behind its housing, the clear lid of the strainer in front. */
const poolPump = drawn([0.65, 0.3, 0.38], (s, f, a) => {
  soft(s, 0.6, 0.03, 0.24, 0, 0, 0, dark(), 0.008);
  xcyl(s, 0.09, 0.26, 0.16, 0.17, 0, f, 26);
  for (let i = 0; i < 9; i++) wheelRing(s, 0.091, 0.004, 0.06 + i * 0.024, 0.17, 0, f, 26);
  xcyl(s, 0.095, 0.04, 0.305, 0.17, 0, dark(), 26);
  soft(s, 0.12, 0.06, 0.1, 0.16, 0.25, 0, dark(), 0.01);
  box(s, 0.014, 0.01, 0.004, 0.13, 0.275, 0.05, ledMat());
  xcyl(s, 0.115, 0.08, -0.01, 0.17, 0, a, 28);
  cyl(s, 0.1, 0.09, 0.24, -0.17, 0.03, 0, a, 28);
  cyl(s, 0.105, 0.105, 0.025, -0.17, 0.27, 0, dark(), 28);
  cyl(s, 0.075, 0.085, 0.03, -0.17, 0.295, 0, clear(), 24);
  for (const sz of [-1, 1]) box(s, 0.03, 0.02, 0.03, -0.17, 0.32, sz * 0.05, dark());
  xcyl(s, 0.032, 0.1, -0.28, 0.17, 0, pale(), 18);
  cyl(s, 0.032, 0.032, 0.12, -0.01, 0.26, 0, pale(), 18);
});

/** The sand filter: a round tank, its valve with a lever and a gauge on top. */
const poolFilter = drawn([0.55, 0.6, 1.0], (s, f) => {
  cyl(s, 0.2, 0.23, 0.08, 0, 0, 0, dark(), 28);
  turned(s, [[0, 0.06], [0.16, 0.08], [0.25, 0.2], [0.265, 0.36], [0.25, 0.54], [0.16, 0.67], [0.07, 0.71], [0, 0.71]], 0, 0, 0, f, 36);
  flatRing(s, 0.265, 0.008, 0, 0.37, 0, f, 36);
  cyl(s, 0.08, 0.09, 0.05, 0, 0.69, 0, dark(), 24);
  cyl(s, 0.085, 0.075, 0.12, 0, 0.74, 0, pale(), 24);
  cyl(s, 0.09, 0.09, 0.02, 0, 0.86, 0, dark(), 24);
  soft(s, 0.03, 0.025, 0.2, 0, 0.885, 0.04, dark(), 0.01, -0.12);
  for (const sx of [-1, 1]) xcyl(s, 0.026, 0.14, sx * 0.14, 0.8, 0, pale(), 16);
  pipe(s, [[0.21, 0.8, 0], [0.245, 0.77, 0], [0.25, 0.6, 0], [0.262, 0.1, -0.02]], 0.026, pale(), 24);
  zcyl(s, 0.03, 0.02, 0, 0.79, 0.09, steel(), 20);
  zcyl(s, 0.025, 0.004, 0, 0.79, 0.102, pale(), 20);
  box(s, 0.003, 0.018, 0.002, 0.004, 0.79, 0.105, mat("#a8322d"), 0, 0, -0.5);
});

/** The dosing unit on the wall over its two canisters. */
const poolDoser = drawn([0.5, 0.32, 1.3], (s, f, a) => {
  const zb = -0.16;
  soft(s, 0.44, 0.34, 0.12, 0, 0.96, zb + 0.06, f, 0.012);
  box(s, 0.2, 0.09, 0.003, 0, 1.17, zb + 0.121, screenMat());
  for (const [i, c] of ["#4a90d9", "#e8b93c"].entries()) {
    const x = i ? 0.11 : -0.11;
    zcyl(s, 0.05, 0.02, x, 1.06, zb + 0.13, dark(), 24);
    for (let k = 0; k < 3; k++) box(s, 0.07, 0.012, 0.006, x, 1.054, zb + 0.142, mat(c), 0, 0, (k * Math.PI) / 3);
    box(s, 0.012, 0.012, 0.004, x, 1.13, zb + 0.121, ledMat());
    soft(s, 0.19, 0.3, 0.24, x, 0, 0.01, a, 0.025);
    cyl(s, 0.03, 0.03, 0.03, x, 0.3, 0.01, mat(c), 18);
    box(s, 0.12, 0.08, 0.002, x, 0.12, 0.131, mat(c, { roughness: 0.8 }));
    pipe(s, [[x, 0.33, 0.01], [x * 1.1, 0.6, -0.04], [x, 0.96, zb + 0.08]], 0.005, clear(), 20);
  }
});

// ----- a classic bus -----

/**
 * The rounded bus of the fifties and sixties: a loaf of a body in two colours with a V running
 * down its face, a split windscreen, round lamps, chrome hub caps; its roof closed, popped up
 * to camp, or with boards on a rack.
 */
const classicBus =
  (roof: string): Build =>
  (b, w, d, h, f, _c, a) => {
    const s = new Builder(b.options);
    const L = 4.28;
    const W = 1.72;
    const H = 1.94;
    const chrome = () => mat(C.chrome, { metalness: 0.85, roughness: 0.2 });
    const paint = mat(`#${(f as THREE.MeshStandardMaterial).color.getHexString()}`, { roughness: 0.3, metalness: 0.15 });
    const upper = mat(`#${(a as THREE.MeshStandardMaterial).color.getHexString()}`, { roughness: 0.3, metalness: 0.1 });
    const pane = mat("#33444f", { roughness: 0.08, metalness: 0.5 });
    const [y0, belt, top] = [0.3, 1.08, H];
    // round in plan: a ring at each height, its corners well rounded, narrower towards the roof
    const ringAt = (hw: number, hl: number, r: number, y: number) => {
      const out: number[][] = [];
      for (const [cx, cz, from] of [[hw - r, hl - r, 0], [-(hw - r), hl - r, 1], [-(hw - r), -(hl - r), 2], [hw - r, -(hl - r), 3]])
        for (let i = 0; i <= 7; i++) {
          const t = ((from + i / 7) * Math.PI) / 2;
          out.push([cx + Math.cos(t) * r, y, cz + Math.sin(t) * r]);
        }
      return out;
    };
    const skin = (rings: number[][][], m: M, cap = false) => {
      const n = rings[0].length;
      const pos = rings.flat(2);
      const idx: number[] = [];
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
        const [p, q] = [j * n + i, j * n + ((i + 1) % n)];
        idx.push(p, p + n, q, q, p + n, q + n);
      }
      if (cap) for (const [j, turn] of [[0, 1], [rings.length - 1, 0]]) for (let i = 1; i < n - 1; i++) idx.push(j * n, j * n + (turn ? i : i + 1), j * n + (turn ? i + 1 : i));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const flat = geo.toNonIndexed();
      flat.computeVertexNormals();
      s.batch(cap ? flat : (geo.computeVertexNormals(), geo), m);
    };
    const [hw, hl] = [W / 2, L / 2 - 0.05];
    skin([ringAt(hw - 0.05, hl - 0.06, 0.3, y0), ringAt(hw - 0.01, hl - 0.01, 0.34, y0 + 0.12), ringAt(hw, hl, 0.36, 0.75), ringAt(hw - 0.005, hl - 0.01, 0.37, belt)], paint);
    skin([ringAt(hw - 0.05, hl - 0.06, 0.3, y0 - 0.001), ringAt(hw - 0.05, hl - 0.06, 0.3, y0)], dark(), true);
    skin([ringAt(hw - 0.005, hl - 0.01, 0.37, belt), ringAt(hw - 0.05, hl - 0.09, 0.4, belt + 0.45), ringAt(hw - 0.09, hl - 0.16, 0.42, top - 0.2), ringAt(hw - 0.2, hl - 0.3, 0.44, top - 0.07), ringAt(hw - 0.42, hl - 0.55, 0.42, top - 0.01), ringAt(0.002, 0.002, 0.001, top)], upper);
    // the belt line in chrome
    skin([ringAt(hw + 0.006, hl + 0.002, 0.37, belt - 0.014), ringAt(hw + 0.008, hl + 0.004, 0.372, belt), ringAt(hw + 0.004, hl, 0.37, belt + 0.014)], chrome());
    // windows: a leaning band's place on the side, on the front and at the back
    const lean = Math.atan2(0.045, 0.45);
    const [wy, wh] = [belt + 0.1, 0.36];
    for (const sx of [-1, 1])
      for (const [z, len] of [[1.32, 0.62], [0.58, 0.66], [-0.16, 0.66], [-0.9, 0.66]]) {
        const x = sx * (hw - 0.036);
        soft(s, 0.03, wh + 0.05, len + 0.05, x, wy - 0.025, z, chrome(), 0.012, 0, 0, sx * lean);
        soft(s, 0.036, wh, len, x, wy, z, pane, 0.012, 0, 0, sx * lean);
      }
    for (const sx of [-1, 1]) {
      const turn = sx * 0.07;
      soft(s, 0.58, wh + 0.05, 0.03, sx * 0.305, wy - 0.02, hl - 0.052, chrome(), 0.012, -0.16, turn);
      soft(s, 0.53, wh, 0.036, sx * 0.305, wy + 0.005, hl - 0.051, pane, 0.012, -0.16, turn);
      rod(s, [sx * 0.12, wy, hl], [sx * 0.42, wy + 0.17, hl - 0.03], 0.006, dark(), 5);
    }
    soft(s, 0.95, wh - 0.02, 0.036, 0, wy, -hl + 0.066, chrome(), 0.012, 0.16);
    soft(s, 0.9, wh - 0.07, 0.042, 0, wy + 0.025, -hl + 0.065, pane, 0.012, 0.16);
    // the face: the upper colour runs down in a V, a round badge on it
    plate(s, [[-0.62, belt], [-0.3, 0.72], [0, 0.45], [0.3, 0.72], [0.62, belt]].reverse() as P[], 0.012, 0, 0, hl + 0.001, upper);
    for (const sx of [-1, 1]) for (const [p, q] of [[[0.62, belt], [0.3, 0.72]], [[0.3, 0.72], [0, 0.45]]]) rod(s, [sx * p[0], p[1], hl + 0.008], [sx * q[0], q[1], hl + 0.008], 0.009, chrome(), 6);
    ring(s, 0.13, 0.012, 0, 0.88, hl + 0.014, chrome(), 32);
    for (const sx of [-1, 1]) {
      // round lamps in chrome rings, small indicators over them
      zcyl(s, 0.115, 0.06, sx * 0.56, 0.72, hl - 0.012, chrome(), 28);
      zcyl(s, 0.096, 0.03, sx * 0.56, 0.72, hl + 0.018, mat("#f6f1e2", { emissive: "#fff1cf", emissiveIntensity: 0.35, roughness: 0.2 }), 28);
      ball(s, 0.035, sx * 0.56, 0.94, hl - 0.004, mat("#d98a1e", { emissive: "#8a4a00", emissiveIntensity: 0.3 }), 1, 1, 0.6, 12);
      ball(s, 0.05, sx * 0.64, 0.8, -hl + 0.02, mat("#b3261e", { emissive: "#7a120d", emissiveIntensity: 0.45 }), 1, 1.3, 0.5, 14);
      // a mirror on its arm
      rod(s, [sx * (hw - 0.03), belt + 0.04, 1.5], [sx * (hw + 0.13), belt + 0.16, 1.58], 0.008, chrome(), 6);
      zcyl(s, 0.07, 0.02, sx * (hw + 0.14), belt + 0.18, 1.58, chrome(), 20);
      // the seams of the doors, their handles
      for (const z of [1.02, 0.22, -0.55]) box(s, 0.006, 0.6, 0.008, sx * (hw - 0.001), belt - 0.64, z, dark());
      for (const z of [1.12, -0.42]) soft(s, 0.02, 0.022, 0.12, sx * (hw + 0.006), belt - 0.12, z, chrome(), 0.008);
    }
    // bumpers
    for (const sz of [-1, 1]) {
      soft(s, W - 0.12, 0.12, 0.06, 0, 0.32, sz * (hl + 0.05), upper, 0.028);
      for (const sx of [-1, 1]) soft(s, 0.05, 0.17, 0.05, sx * 0.4, 0.3, sz * (hl + 0.075), chrome(), 0.02);
      box(s, 0.44, 0.1, 0.012, 0, sz > 0 ? 0.33 : 0.52, sz * (hl + (sz > 0 ? 0.086 : 0.012)), pale());
      box(s, 0.32, 0.045, 0.003, 0, sz > 0 ? 0.358 : 0.548, sz * (hl + (sz > 0 ? 0.094 : 0.02)), dark());
    }
    // wheels under an arch, chrome hub caps
    for (const z of [1.27, -1.13]) for (const sx of [-1, 1]) {
      const x = sx * (hw - 0.1);
      xcyl(s, 0.36, 0.2, sx * (hw - 0.096), 0.34, z, dark(), 30);
      xcyl(s, 0.32, 0.21, x, 0.32, z, rubber(), 30);
      xcyl(s, 0.21, 0.02, sx * hw, 0.32, z, upper, 26);
      ball(s, 0.11, sx * (hw + 0.006), 0.32, z, chrome(), 0.28, 1, 1, 20);
    }
    const put = (part: Builder, above = false) => {
      const g = part.done();
      g.scale.set(w / (W + 0.32), h / H, d / (L + 0.12));
      g.userData.above = above;
      b.g.add(g);
    };
    put(s);
    if (roof === "closed") return;
    const r = new Builder(b.options);
    if (roof === "pop_up") {
      // a lid lifted on one side, striped canvas under it
      const [len, up] = [2.0, 0.55];
      for (const [i, c] of ["#c9563f", "#efe7d6", "#c9563f", "#efe7d6", "#c9563f"].entries()) {
        const z = -0.25 - len / 2 + ((i + 0.5) * len) / 5;
        plate(r, [[-0.5, H - 0.03], [0.5, H - 0.03], [0.5, H + up]], len / 5, 0, 0, z, cloth(c));
      }
      soft(r, 1.24, 0.06, len + 0.08, 0, H + up / 2 + 0.01, -0.25, upper, 0.025, 0, 0, Math.atan2(up + 0.02, 1));
    } else {
      for (const z of [-1, -0.1, 0.8]) {
        xcyl(r, 0.014, 1.24, 0, H + 0.09, z, chrome(), 10);
        for (const sx of [-1, 1]) rod(r, [sx * 0.6, H - 0.12, z], [sx * 0.6, H + 0.09, z], 0.012, chrome());
      }
      for (const sx of [-1, 1]) rod(r, [sx * 0.6, H + 0.09, -1.05], [sx * 0.6, H + 0.09, 0.85], 0.012, chrome());
      const board: P[] = Array.from({ length: 28 }, (_, i): P => { const t = (i / 28) * Math.PI * 2; return [Math.cos(t) * 0.25 * (1 - 0.18 * Math.sin(t)), Math.sin(t) * 1.15]; });
      for (const [x, c, stripe] of [[-0.29, "#59b8b0", "#f4efe2"], [0.29, "#f2d27a", "#c9563f"]] as const) {
        plate(r, board, 0.05, x, H + 0.13, -0.1, mat(c, { roughness: 0.35 }), 0, Math.PI / 2);
        box(r, 0.03, 0.052, 2.1, x, H + 0.104, -0.1, mat(stripe, { roughness: 0.4 }));
      }
    }
    put(r, true);
  };

export const LOOKS: Record<string, [option: string, looks: Record<string, Build>]> = {
  storage_bench: ["style", { window: windowSeat }],
  fridge_freestanding: ["style", FRIDGES],
  toy_shelf: ["holds", { covers: coverShelf }],
  teepee: ["style", { canopy }],
};

export const BUILDERS: Record<string, Build> = {
  media_wall: mediaWall,
  basket: looks("holds", BASKETS),
  hood_island: looks("style", HOODS),
  kitchenette,
  washer_cabinet: looks("style", WASHER_CABINETS),
  high_chair: looks("style", HIGH_CHAIRS),
  meeting_table: looks("shape", { boat: meeting("boat"), rect: meeting("rect"), round: meeting("round") }),
  whiteboard_mobile: mobileBoard,
  docking_station: dock,
  parts_cabinet: partsCabinet,
  tool_charger: toolCharger,
  bike_charger: bikeCharger,
  wheel_stop: wheelStop,
  light_tiles: lightTiles,
  neon_sign: looks("sign", Object.fromEntries([...Object.keys(SIGNS), "text"].map((s) => [s, neon(s)]))),
  pool_pump: poolPump,
  pool_filter: poolFilter,
  pool_doser: poolDoser,
  car_bus_classic: looks("roof", { closed: classicBus("closed"), pop_up: classicBus("pop_up"), boards: classicBus("boards") }),
};
