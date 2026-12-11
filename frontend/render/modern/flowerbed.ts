// A flower bed planted with one kind of flower (or a mixed border), through the year as the
// date says: shoots in spring, flowers in their weeks, leaves after, autumn colours, bare soil
// (or dry stalks, or a lavender's grey mounds) in winter. The flowers are drawn as flowers
// (flowers.ts), the leaves as blades (a tulip's) or leaf cards (a peony's).
import * as THREE from "three";
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import { insideRing } from "../../model/lines";
import { ccw, offsetRing, slab, spaced } from "../outline";
import { C, leafMat, mat, random, v } from "../modern";
import type { Build, Builder } from "../modern";
import { bbox, limb } from "./outside";
import { blade } from "./bushes";
import { drawHeads, type Head } from "./flowers";
import { Cards, leafCards, leafFraction, type LeafShape } from "./leafcards";
import { variantOf } from "./trees";

/** The bed's finish: the colour its flowers come in, where they come in several (its first, terracotta, their own). */
type Tone = "pink" | "white" | "blue";

/** What makes a flower look like itself. */
export interface Flower {
  /** How tall it grows (metres): the editor sets the bed's height to it. */
  height: number;
  /** How far apart they are planted (metres). */
  spacing: number;
  /** Its flowers: their kind, width, how many to a plant, colours (by the bed's finish), how far they face sideways. */
  head?: { kind: Head; size: number; per: number; colors: string[]; tones?: Partial<Record<Tone, string[]>>; nod?: number; bells?: number };
  /** Long leaves from the ground (a tulip's, an iris's): how many, how wide, how far they bow, how high they reach (a share of the flower's height). */
  blades?: { count: number; width: number; arch: number; fold: number; tall: number };
  /** Leaves on leaf cards round its stems (a peony's): their shape, real size, how high and wide they reach (shares of its height and spacing), how many cards. */
  leaves?: { shape: LeafShape; leaf: number; tall: number; spread: number; count: number };
  /** Spikes of tiny flowers (a lavender's): their colours, length (a share of its height) and how many to a plant. */
  spike?: { colors: string[]; length: number; count: number };
  green: string[];
  autumn?: string[];
  /** Keeps its leaves in winter (a lavender's grey mounds). */
  evergreen?: boolean;
  /** Its dead stalks and seed heads stand through the winter (a coneflower's, a sunflower's). */
  stalks?: boolean;
}

const BULB_GREEN = ["#6a8a5a", "#5e7e50", "#76946a"];

/** The flowers (options.species of modern:flower_bed), the first the default. */
export const FLOWERS: Record<string, Flower> = {
  // a border of several, tall at the back (drawn from the others)
  mixed: { height: 0.8, spacing: 0.3, green: ["#3e6a30"] },
  // cups on straight stems over broad grey-green leaves, in April
  tulip: {
    height: 0.4,
    spacing: 0.12,
    head: {
      kind: "tulip",
      size: 0.06,
      per: 1,
      colors: ["#d8202a", "#f0a020", "#e8c828"],
      tones: { pink: ["#e86a98", "#f4a0c0", "#d84878"], white: ["#f6f2ea", "#f2ecd0", "#fbf8f4"], blue: ["#7a3a9a", "#9a5ab8", "#5a2a7a"] },
    },
    blades: { count: 3, width: 0.04, arch: 0.3, fold: 0.2, tall: 0.55 },
    green: BULB_GREEN,
  },
  // yellow trumpets in March
  daffodil: {
    height: 0.35,
    spacing: 0.1,
    head: { kind: "daffodil", size: 0.07, per: 1, colors: ["#f6dc3a"], tones: { white: ["#f8f4e4"] }, nod: 0.75 },
    blades: { count: 4, width: 0.014, arch: 0.25, fold: 0.15, tall: 0.85 },
    green: ["#5a8048", "#4e7440", "#668c52"],
  },
  // little goblets close to the ground in February, purple, white or yellow
  crocus: {
    height: 0.12,
    spacing: 0.06,
    head: { kind: "crocus", size: 0.035, per: 1, colors: ["#8a5ac8", "#a07ad8", "#f4f0f8", "#f2c830"], tones: { white: ["#f4f0f8", "#ece6f4"], pink: ["#c88ad8", "#b070c8"] } },
    blades: { count: 4, width: 0.005, arch: 0.2, fold: 0.1, tall: 0.9 },
    green: ["#4a7040", "#567c48"],
  },
  // swords of leaves, purple flowers with a yellow beard in May
  iris: {
    height: 0.7,
    spacing: 0.25,
    head: { kind: "iris", size: 0.11, per: 2, colors: ["#5a3aa8", "#4a2a90", "#6a4ab8"], tones: { white: ["#f4f2f8"], pink: ["#c86aa0"] } },
    blades: { count: 7, width: 0.03, arch: 0.12, fold: 0.3, tall: 0.75 },
    green: ["#5a7a5a", "#4e7050", "#668466"],
  },
  // purple balls on tall bare stems in May
  allium: {
    height: 0.9,
    spacing: 0.22,
    head: { kind: "allium", size: 0.12, per: 1, colors: ["#8a5ab8", "#9a6ac8", "#7a4aa8"], tones: { white: ["#f0eef0", "#e6e8e0"] } },
    blades: { count: 4, width: 0.025, arch: 0.6, fold: 0.15, tall: 0.3 },
    green: BULB_GREEN,
  },
  // a bush of big, ruffled pink balls in late May
  peony: {
    height: 0.8,
    spacing: 0.55,
    head: { kind: "peony", size: 0.14, per: 9, colors: ["#e888b0", "#f0a0c0", "#d86a98"], tones: { white: ["#faf2f0", "#f6e8e4"], blue: ["#c03a6a"] }, nod: 0.3 },
    leaves: { shape: "pinnate", leaf: 0.12, tall: 0.8, spread: 0.45, count: 70 },
    green: ["#2e5a28", "#3a6a30", "#467838"],
    autumn: ["#8a4a2a", "#a0602e", "#7a3a24"],
  },
  // red poppies swaying on thin hairy stems in June
  poppy: {
    height: 0.6,
    spacing: 0.2,
    head: { kind: "poppy", size: 0.09, per: 2, colors: ["#e0201c", "#d01818"], tones: { pink: ["#f0889a", "#e86a80"], white: ["#f6f2ec"], blue: ["#8a3a6a"] }, nod: 0.25 },
    leaves: { shape: "oak", leaf: 0.08, tall: 0.3, spread: 0.4, count: 12 },
    green: ["#5a7a48", "#4e6e40", "#668650"],
    autumn: ["#9a8a5a", "#8a7a4a"],
  },
  // spires of spotted bells in June
  foxglove: {
    height: 1.2,
    spacing: 0.35,
    head: { kind: "bell", size: 0.06, per: 1, colors: ["#b8408c", "#c8509c", "#a83a80"], tones: { white: ["#f4f0f0"], blue: ["#9a6ac0"] }, bells: 18 },
    leaves: { shape: "lance", leaf: 0.2, tall: 0.22, spread: 0.5, count: 12 },
    green: ["#4e7a40", "#5a8848", "#446e38"],
    autumn: ["#7a7a3a", "#8a8240"],
    stalks: true,
  },
  // grey-green mounds and purple spikes, scented all summer
  lavender: {
    height: 0.5,
    spacing: 0.4,
    spike: { colors: ["#7d62b0", "#8a6ec0", "#6a54a0"], length: 0.3, count: 40 },
    leaves: { shape: "needles", leaf: 0.04, tall: 0.5, spread: 0.5, count: 60 },
    green: ["#7d8f78", "#93a28c", "#8a9a84"],
    evergreen: true,
  },
  // pink daisies round an orange cone, July to September; their seed heads stand in winter
  coneflower: {
    height: 0.8,
    spacing: 0.3,
    head: { kind: "coneflower", size: 0.1, per: 4, colors: ["#d870a8", "#e080b4", "#c86098"], tones: { white: ["#f4f2ea"], blue: ["#a070c0"] }, nod: 0.35 },
    leaves: { shape: "lance", leaf: 0.1, tall: 0.5, spread: 0.4, count: 26 },
    green: ["#3e6a30", "#4a7838", "#345e2a"],
    autumn: ["#6a5a2a", "#7a6a34"],
    stalks: true,
  },
  // sunflowers taller than people, their big heads turned to the sun
  sunflower: {
    height: 1.8,
    spacing: 0.32,
    head: { kind: "sunflower", size: 0.26, per: 1, colors: ["#f4c020"], tones: { pink: ["#c0402a"] }, nod: 0.6 },
    leaves: { shape: "heart", leaf: 0.22, tall: 0.75, spread: 0.3, count: 9 },
    green: ["#3e6e2c", "#4a7c34", "#365e28"],
    autumn: ["#7a6a30", "#6a5a28"],
    stalks: true,
  },
  // dahlias: neat pompons in every colour, August to the first frost
  dahlia: {
    height: 1,
    spacing: 0.4,
    head: { kind: "dahlia", size: 0.12, per: 6, colors: ["#e8501c", "#d8302a", "#f08a20"], tones: { pink: ["#e870a0", "#f090b8", "#d05088"], white: ["#f6f2ea", "#f4ecd8"], blue: ["#8a3a9a", "#a050b0"] }, nod: 0.4 },
    leaves: { shape: "pinnate", leaf: 0.12, tall: 0.75, spread: 0.45, count: 50 },
    green: ["#2e5a28", "#3a6a30", "#28502a"],
    autumn: ["#5a4a2a", "#4a3a24"],
  },
};

/** A mixed border: tall ones at the back, low in front. */
const BACK = ["foxglove", "allium", "dahlia"];
const FRONT = ["lavender", "coneflower", "poppy", "peony", "iris"];

/** What a bed gathers from its plants, drawn at the end: each flower's heads and leaf cards as one mesh. */
interface Gather {
  heads: Map<string, { p: THREE.Vector3; out: THREE.Vector3 }[]>;
  cards: Map<string, { cards: Cards; m: THREE.Material | null; fallback: string }>;
}

/** One plant of the flower at `at`, `tall` high at its stage: its leaves, stems, flowers. */
function plant(b: Builder, rand: () => number, name: string, f: Flower, at: THREE.Vector3, tall: number, room: number, stage: TreeStage, all: Gather) {
  const winter = stage === "winter" && !f.evergreen;
  const flowering = stage === "blossom";
  const turned = (stage === "autumn" || stage === "falling") && !f.evergreen;
  const young = stage === "budding";
  const greens = turned ? (f.autumn ?? ["#9a8a4a", "#8a7a40"]) : young ? ["#7aa64e", "#8ab45a", "#6e9a46"] : f.green;
  const H = tall * (young ? 0.55 : turned ? 0.9 : 1);
  // winter: bare soil over bulbs; dry stalks with their seed heads where they stand
  if (winter) {
    if (!f.stalks || !f.head) return;
    const brown = mat("#5a4632", { roughness: 1 });
    for (let k = 0; k < Math.max(1, Math.round(f.head.per * 0.6)); k++) {
      const top = at.clone().add(v((rand() - 0.5) * room * 0.3, H * (0.8 + rand() * 0.2), (rand() - 0.5) * room * 0.3));
      limb(b, at, top, f.head.size * 0.05, f.head.size * 0.03, brown, 3);
      b.batch(new THREE.SphereGeometry(f.head.size * (f.head.kind === "sunflower" ? 0.3 : 0.15), 6, 4).scale(1, 0.6, 1), mat("#2e2218", { roughness: 1 }), new THREE.Matrix4().makeTranslation(top.x, top.y, top.z));
    }
    return;
  }
  // long leaves from the ground
  if (f.blades) {
    const bl = f.blades;
    const mats = greens.map((c) => leafMat(c));
    for (let k = 0; k < bl.count; k++) {
      const a = rand() * Math.PI * 2;
      const lean = 0.3 + rand() * 0.7;
      b.batch(blade(at.clone(), a, H * bl.tall * (0.65 + rand() * 0.35), room * 0.4 * lean, bl.arch * lean, bl.width * (0.8 + rand() * 0.4), bl.fold, lean), mats[k % mats.length]);
    }
  }
  // leaves on cards round the stems: a bush of leaves up to its flowers
  if (f.leaves) {
    const lv = f.leaves;
    const key = `${name}|${greens.join(",")}`;
    let g = all.cards.get(key);
    if (!g) all.cards.set(key, (g = { cards: new Cards(0.6), m: leafCards(lv.shape, greens), fallback: greens[0] }));
    // finer than life, as on the bushes: real-sized leaves on a low bed read as patches
    const card = (lv.leaf / leafFraction(lv.shape)) * 0.45;
    const centre = at.clone().add(v(0, H * lv.tall * 0.4, 0));
    const n = Math.round(lv.count * 1.6 * (young ? 0.6 : 1));
    for (let k = 0; k < n; k++) {
      const u = rand() * Math.PI * 2;
      const t = Math.pow(rand(), 0.8);
      const r = room * lv.spread * Math.sqrt(rand()) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.3 + t)));
      const p = at.clone().add(v(Math.cos(u) * r, Math.max(card * 0.3, t * H * lv.tall), Math.sin(u) * r));
      if (g.m) g.cards.add(p, card * (0.8 + rand() * 0.4), (rand() - 0.5) * 1.6, rand() * Math.PI * 2, (rand() - 0.5) * 1.2, centre);
      else b.batch(new THREE.PlaneGeometry(card * 0.5, card * 0.5), leafMat(greens[k % greens.length]), new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, 0)), v(1, 1, 1)));
    }
  }
  // a lavender's spikes: thin stems, each topped by a spike of tiny purple flowers in summer
  if (f.spike) {
    const sp = f.spike;
    const stalk = leafMat("#7d8f78");
    const purple = sp.colors.map((c) => mat(c, { roughness: 1 }));
    const spike = new THREE.OctahedronGeometry(1, 0);
    const show = flowering || stage === "summer";
    for (let k = 0; k < Math.round(sp.count * (young ? 0.3 : 1)); k++) {
      const u = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * room * 0.45;
      const base = at.clone().add(v(Math.cos(u) * r * 0.4, H * 0.3, Math.sin(u) * r * 0.4));
      const top = at.clone().add(v(Math.cos(u) * r, H * (0.8 + rand() * 0.2), Math.sin(u) * r));
      limb(b, base, top, 0.0025, 0.002, stalk, 3);
      if (!show || turned) continue;
      const dir = top.clone().sub(base).normalize();
      const len = H * sp.length * (0.7 + rand() * 0.4);
      for (let q = 0; q < 3; q++) {
        const c = top.clone().addScaledVector(dir, -len * (0.2 + q * 0.3));
        b.batch(spike.clone(), purple[(k + q) % purple.length], new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromUnitVectors(UP, dir), v(0.009 * (1 - q * 0.15), len * 0.2, 0.009 * (1 - q * 0.15))));
      }
    }
  }
  // stems up to the flowers (in flower; in leaf, the stems with buds or seed heads under the leaves)
  const hd = f.head;
  if (!hd || young || turned) return;
  const stem = leafMat(greens[0]);
  const thick = hd.kind === "sunflower" ? 0.012 : hd.size * 0.05;
  for (let k = 0; k < hd.per; k++) {
    const u = rand() * Math.PI * 2;
    const r = hd.per > 1 ? room * (0.1 + rand() * 0.3) : room * 0.05 * rand();
    const top = at.clone().add(v(Math.cos(u) * r, H * (hd.per > 1 ? 0.75 + rand() * 0.25 : 0.92 + rand() * 0.08) - hd.size * 0.4, Math.sin(u) * r));
    // a little bowed, as stems are
    const mid = at.clone().lerp(top, 0.5).add(v((rand() - 0.5) * room * 0.1, 0, (rand() - 0.5) * room * 0.1));
    limb(b, at, mid, thick, thick * 0.85, stem, 3);
    limb(b, mid, top, thick * 0.85, thick * 0.7, stem, 3);
    if (!flowering) continue;
    const list = all.heads.get(name) ?? [];
    all.heads.set(name, list);
    if (hd.bells) {
      // a spire of bells hanging round the stem's top, opening out and down, the topmost still buds
      const along = top.clone().sub(mid).normalize();
      for (let q = 0; q < hd.bells; q++) {
        const t = q / hd.bells;
        const p = top.clone().addScaledVector(along, -H * 0.4 * (1 - t));
        const side = rand() * Math.PI;
        const out = v(Math.cos(side) * (rand() < 0.5 ? -1 : 1), -0.5, Math.sin(side));
        list.push({ p: p.addScaledVector(out.clone().normalize(), hd.size * 0.4), out });
      }
    } else {
      const lean = hd.nod ?? 0.1;
      const out = v(Math.cos(u) * lean + (rand() - 0.5) * 0.3, 1 - lean * 0.6, Math.sin(u) * lean + (rand() - 0.5) * 0.3 + lean * 0.4);
      list.push({ p: top, out });
    }
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** The bed: its edging, the soil, and its flowers planted over it at their stage of the year. */
function flowerBed(b: Builder, w: number, d: number, h: number, finish: string, stage: TreeStage) {
  const rand = random(83 + variantOf(b));
  const name = FLOWERS[b.options.species ?? "mixed"] ? (b.options.species ?? "mixed") : "mixed";
  const edging = b.options.edging ?? "timber";
  // the edging and the soil inside it
  const eh = edging === "none" ? 0.03 : Math.min(0.12, h * 0.3);
  const rim = edging === "none" ? 0 : 0.04;
  // a bed of its own shape: the edging along its outline, the soil inside, plants only there
  const ring = b.shape.area ? ccw(b.shape.area) : undefined;
  let cx = 0;
  let cz = 0;
  if (ring) {
    const xs = ring.map((p) => p[0]);
    const zs = ring.map((p) => p[1]);
    [cx, cz] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    [w, d] = [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)];
    if (edging === "timber") b.add(slab(ring, 0, eh, offsetRing(ring, -rim)), mat("#8a6a4c", { roughness: 1 }));
    else if (edging === "stone") {
      const stones = [mat("#a8a49a", { roughness: 0.95 }), mat("#9a968c", { roughness: 0.95 }), mat("#b4b0a6", { roughness: 0.95 })];
      spaced(offsetRing(ring, -rim * 0.8), 0.18, true).forEach((st, i) =>
        bbox(b, 0.18 * 0.92, eh * (0.85 + rand() * 0.3), rim * 1.6, st.p[0], 0, st.p[1], stones[i % 3], 0, -Math.atan2(st.along[1], st.along[0]) + (rand() - 0.5) * 0.1, 0),
      );
    }
    b.add(slab(offsetRing(ring, -rim), 0, eh - 0.02), mat(C.soil, { roughness: 1 }));
  } else if (edging === "timber") {
    const edge = mat("#8a6a4c", { roughness: 1 });
    for (const sz of [-1, 1]) bbox(b, w, eh, rim, 0, 0, sz * (d / 2 - rim / 2), edge);
    for (const sx of [-1, 1]) bbox(b, rim, eh, d - rim * 2, sx * (w / 2 - rim / 2), 0, 0, edge);
  } else if (edging === "stone") {
    // a row of stones, each a little different
    const stones = [mat("#a8a49a", { roughness: 0.95 }), mat("#9a968c", { roughness: 0.95 }), mat("#b4b0a6", { roughness: 0.95 })];
    const lay = (len: number, along: "x" | "z", at: number) => {
      const n = Math.max(1, Math.round(len / 0.18));
      for (let i = 0; i < n; i++) {
        const c = -len / 2 + ((i + 0.5) / n) * len;
        const sl = (len / n) * 0.92;
        const sh = eh * (0.85 + rand() * 0.3);
        if (along === "x") bbox(b, sl, sh, rim * 1.6, c, 0, at, stones[i % 3], 0, (rand() - 0.5) * 0.1, 0);
        else bbox(b, rim * 1.6, sh, sl, at, 0, c, stones[i % 3], 0, (rand() - 0.5) * 0.1, 0);
      }
    };
    for (const s of [-1, 1]) lay(w, "x", s * (d / 2 - rim * 0.8));
    for (const s of [-1, 1]) lay(d - rim * 3.2, "z", s * (w / 2 - rim * 0.8));
  }
  if (!ring) bbox(b, w - rim * 2, eh - 0.02, d - rim * 2, 0, 0, 0, mat(C.soil, { roughness: 1 }));
  const room = ring ? offsetRing(ring, -rim - 0.06) : undefined;
  const soil = eh - 0.02;
  // the plants: in a jittered grid, never so many that a big bed gets heavy
  const iw = w - rim * 2 - 0.04;
  const id = d - rim * 2 - 0.04;
  const all: Gather = { heads: new Map(), cards: new Map() };
  const tone = (f: Flower) => (f.head ? { ...f.head, colors: f.head.tones?.[finish as Tone] ?? f.head.colors } : undefined);
  const grow = (sp: string, f: Flower, x0: number, x1: number, z0: number, z1: number, tall: number) => {
    const area = (x1 - x0) * (z1 - z0);
    const s = Math.max(f.spacing, Math.sqrt(area / 160));
    const nx = Math.max(1, Math.round((x1 - x0) / s));
    const nz = Math.max(1, Math.round((z1 - z0) / s));
    const coloured = { ...f, head: tone(f) };
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const x = cx + x0 + ((i + 0.5 + (rand() - 0.5) * 0.6) / nx) * (x1 - x0);
        const z = cz + z0 + ((k + 0.5 + (rand() - 0.5) * 0.6) / nz) * (z1 - z0);
        if (room && !insideRing(room, [x, z])) continue;
        plant(b, rand, sp, coloured, v(x, soil, z), Math.min(h - soil, tall * (0.85 + rand() * 0.15)), s, stage, all);
      }
  };
  const top = h - soil;
  if (name === "mixed") {
    // drifts along the bed: the tall ones behind (−z), the low in front, the heights as each grows beside the others
    const drifts = Math.max(1, Math.round(iw / 0.6));
    const deep = id > 0.6;
    for (let i = 0; i < drifts; i++) {
      const x0 = -iw / 2 + (i / drifts) * iw;
      const x1 = -iw / 2 + ((i + 1) / drifts) * iw;
      const front = FRONT[(i + Math.floor(rand() * 2)) % FRONT.length];
      const back = BACK[(i + Math.floor(rand() * 2)) % BACK.length];
      if (deep) {
        grow(back, FLOWERS[back], x0, x1, -id / 2, 0, top * Math.min(1, FLOWERS[back].height / 1.2));
        grow(front, FLOWERS[front], x0, x1, 0, id / 2, top * Math.min(1, FLOWERS[front].height / 1.2));
      } else grow(front, FLOWERS[front], x0, x1, -id / 2, id / 2, top * Math.min(1, FLOWERS[front].height / 1.2));
    }
  } else grow(name, FLOWERS[name], -iw / 2, iw / 2, -id / 2, id / 2, top);
  // all the leaf cards and the flowers, a mesh for each flower
  for (const g of all.cards.values()) if (g.m && !g.cards.empty) b.add(g.cards.geometry(), g.m);
  for (const [sp, list] of all.heads) {
    const hd = tone(FLOWERS[sp])!;
    drawHeads(b, { kind: hd.kind, size: hd.size, colors: hd.colors, small: true }, list, 89 + sp.length);
  }
}

export const BUILDERS: Record<string, Build> = {
  flower_bed: (b, w, d, h, _f, finish) => {
    // the stage the scene works out from the date (options.season), or the one chosen
    const chosen = b.options.season as TreeStage | undefined;
    const stage: TreeStage = chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : "blossom";
    flowerBed(b, w, d, h, finish, stage);
  },
};
