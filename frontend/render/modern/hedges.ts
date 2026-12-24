// Hedges, grown per species with the trees' leaf cards (trees.ts) and through the year: clipped
// to a block that is never quite straight (bulging, a sagging top, shoots since the last cut) or
// left natural (a row of overlapping bushes of uneven height). Their tone drifts along the length
// in patches, so a long hedge doesn't repeat.
import * as THREE from "three";
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import { leafMat, mat, random, v } from "../modern";
import type { Build, Builder } from "../modern";
import { Cards, leafCards, leafFraction, singleLeaves, vary, type CardFruit, type LeafDetail, type LeafShape } from "./leafcards";
import { limb } from "./outside";
import { variantOf } from "./trees";

export interface Hedge {
  seed: number;
  shape: LeafShape;
  /** How long one leaf really is (metres). */
  leaf: number;
  /** The inside (seen through gaps) and the leaves, in summer. */
  body: string;
  leaves: string[];
  evergreen?: boolean;
  /** Autumn colours (deciduous). */
  autumn?: string[];
  /** Keeps its dry leaves through winter (a clipped hornbeam's or beech's): their colours. */
  dry?: string[];
  /** Its young leaves in spring, if not the usual fresh green (a photinia's red). */
  spring?: string[];
  /** Flowers in their season: the shape painted on the cards and its colours. */
  blossom?: { shape: LeafShape; colors: string[] };
  /** Berries in their season, painted among the leaves. */
  fruit?: CardFruit;
  /** How far shoots stand out of a clipped one since its last cut (metres). */
  shoots: number;
  /** Its leaves drawn one by one (big enough to show singly: a laurel's, a privet's), not in painted sprays. */
  single?: boolean;
  /** How its single leaves are painted: veins, teeth, sheen. */
  detail?: LeafDetail;
  /** How glossy its leaves are (a laurel's shine, 0.35), single leaves only; matte 0.85. */
  gloss?: number;
  /** Its young shoots' colour on the top and outside (a photinia's red), all through the growing year. */
  tips?: string[];
  /** How many sprays cover a square of its face (default COVER): a laurel's open enough for its leaves to show, a thuja's closed. */
  cover?: number;
  /** Clipped, it is cut smooth (a thuja's even wall: no bulges, no shoots, a thin layer of sprays). */
  smooth?: boolean;
  /** Left natural, each plant grows as a cone (a thuja's), the cones overlapping along the row. */
  cones?: boolean;
  /** How flat its sprays lie along the face (a laurel's leaves, a thuja's fans: 1) or every way (0). */
  flat?: number;
}

/** The hedge species (options.species of the hedges): privet the clipped one's default, cherry laurel the natural one's. */
export const HEDGES: Record<string, Hedge> = {
  // the classic clipped hedge: pleated, serrated matte leaves, yellow in autumn, holding its brown leaves all winter
  hornbeam: { seed: 701, shape: "ovate", leaf: 0.085, body: "#22401f", leaves: ["#3d6a36", "#47753e", "#527f45", "#356030"], detail: { veins: 11, teeth: true, narrow: 0.75 }, autumn: ["#c9a53a", "#b88a2c", "#d6b850", "#9c7a2a"], dry: ["#8a6440", "#9a7048", "#7a5636", "#a87c50"], shoots: 0.12, flat: 0.3, single: true },
  // fresh, glossy wavy leaves in layered sprays; copper in autumn, russet all winter
  beech: { seed: 709, shape: "heart", leaf: 0.09, body: "#203d1d", leaves: ["#4f8030", "#5c8f38", "#44722a", "#68983f"], detail: { veins: 6, shine: 0.6 }, tips: ["#8cc04a", "#9ccb54", "#7fb442", "#a6d25e"], autumn: ["#c06a2a", "#a85520", "#d4843a", "#8e4a1e"], dry: ["#9a5e34", "#a8683a", "#87522c", "#b47444"], shoots: 0.1, flat: 0.6, single: true, gloss: 0.55 },
  // small oval leaves, mid green and dense, nearly evergreen; white flower spikes in early summer
  privet: { seed: 719, shape: "small", leaf: 0.05, body: "#1d3a1b", leaves: ["#3d6a2c", "#4a7834", "#56853c", "#35602a"], evergreen: true, blossom: { shape: "panicle", colors: ["#f4f1e6", "#ebe6d2", "#fbf8ee"] }, shoots: 0.16, flat: 0.2, single: true, gloss: 0.6, detail: { shine: 0.7 } },
  // big leathery leaves, dark and glossy all year: a coarse hedge whose leaves catch the light
  cherry_laurel: { seed: 727, shape: "ovate", leaf: 0.14, body: "#163016", leaves: ["#1d5a24", "#236a2b", "#2c7833", "#18501f"], evergreen: true, shoots: 0.2, flat: 0.85, single: true, gloss: 0.32, detail: { shine: 1 } },
  // flat needles, almost black-green, the finest texture, cut sharp; red berries in autumn
  yew: { seed: 733, shape: "needles", leaf: 0.025, body: "#0f220f", leaves: ["#0f2c1c", "#133422", "#183c27", "#0c2617"], evergreen: true, fruit: { colors: ["#c8202a", "#e0303a"], size: 0.008, share: 0.25 }, shoots: 0.06, flat: 0.1, cover: 9 },
  // flat fans of scales standing up, bright emerald
  thuja: { seed: 739, shape: "scale", leaf: 0.05, body: "#24401a", leaves: ["#5c8a2e", "#6a9a36", "#4e7a28", "#78a83e"], evergreen: true, shoots: 0.08, flat: 0.95, smooth: true, cones: true, cover: 10 },
  // tiny leaves packed close: a low edging
  boxwood: { seed: 743, shape: "small", leaf: 0.022, body: "#1a3318", leaves: ["#3d5e24", "#48692a", "#527430", "#365520"], evergreen: true, shoots: 0.04, cover: 9 },
  // glossy evergreen, its new shoots bright red in spring
  photinia: { seed: 751, shape: "ovate", leaf: 0.1, body: "#1d381b", leaves: ["#2f5a2a", "#3a6832", "#457539", "#2a5226"], evergreen: true, tips: ["#b8282a", "#c83a2c", "#a02024", "#c4402e"], shoots: 0.15, flat: 0.6, single: true, gloss: 0.4, detail: { shine: 0.8 } },
  // a country hedge: white blossom in May, red haws in autumn, bare in winter
  hawthorn: { seed: 757, shape: "oak", leaf: 0.04, body: "#203c1c", leaves: ["#3c6a2e", "#477634", "#53823b", "#33602a"], autumn: ["#a8662a", "#c07a30", "#8e5424", "#6a7a2c"], blossom: { shape: "blossom", colors: ["#fbf8f2", "#f4ecec", "#ffffff"] }, fruit: { colors: ["#a8141c", "#c02028"], size: 0.01, share: 0.35, cluster: 4 }, shoots: 0.22, single: true },
  // glossy spiny leaves, red berries through winter
  holly: { seed: 761, shape: "holly", leaf: 0.06, body: "#142e15", leaves: ["#1f4420", "#285028", "#2f5c2e", "#1a3a1b"], evergreen: true, fruit: { colors: ["#c0141c", "#d8242a"], size: 0.009, share: 0.3, cluster: 3 }, shoots: 0.12, flat: 0.6, single: true, gloss: 0.3, detail: { shine: 1 } },
};

/** A smooth wobble along x (and a little in y): a few waves of their own lengths and phases. */
function wobble(rand: () => number, waves = 3) {
  const w = Array.from({ length: waves }, (_, i) => ({ k: (2 + rand() * 3) * (i + 1), p: rand() * 6.3, a: 1 / (i + 1) }));
  const total = w.reduce((s, x) => s + x.a, 0);
  return (x: number, y = 0) => w.reduce((s, q) => s + q.a * Math.sin(q.k * x + q.p + y * q.k * 0.7), 0) / total;
}

/**
 * How a card is turned (Euler x, y, z in YXZ). The cards paint shoots growing up from their
 * bottom edge, so a card stays upright (little roll): its shoots grow up and out, as a hedge's
 * do. On a side it faces out, tipped a little up; `flat` near 1 keeps it close to the face (a
 * laurel's leaves, a thuja's fans), near 0 turns it more freely. On the top it stands up like
 * a fresh shoot, leaning back, facing any way.
 */
function facing(out: THREE.Vector3, flat: number, rand: () => number, smooth = false, single = false): [number, number, number] {
  // (single leaves: each held at its own angle on its shoot, tips mostly up and out)
  const roll = (rand() - 0.5) * (single ? 1.6 : 0.35 + 0.5 * (1 - flat));
  if (single) {
    if (out.y > 0.7) return [-(0.6 + rand() * 0.7), rand() * Math.PI * 2, roll];
    return [-(0.2 + rand() * 0.7), Math.atan2(out.x, out.z) + (rand() - 0.5) * 1.2, roll];
  }
  if (out.y > 0.7) return [-(0.35 + rand() * 0.6), rand() * Math.PI * 2, roll];
  const ry = Math.atan2(out.x, out.z) + (rand() - 0.5) * (0.5 + 1.4 * (1 - flat));
  // (a side lower down a natural one's clump faces down a little: its shoots still grow up)
  // (cut smooth: lying close to the face)
  const tip = (smooth ? -(0.03 + rand() * 0.12) : -(0.12 + rand() * 0.35)) - Math.max(0, out.y) * 0.6;
  return [tip, ry, roll];
}

/** What a hedge looks like at a stage: its leaves' colours and how full it is (0 bare). */
function look(sp: Hedge, stage: TreeStage, clipped: boolean): { colors: string[]; shape: LeafShape; full: number; fruit?: CardFruit; greens?: string[] } {
  // flowers among the leaves (the cards paint both)
  if (stage === "blossom" && sp.blossom) return { colors: sp.blossom.colors, shape: sp.blossom.shape, full: 1, greens: sp.leaves };
  if (stage === "fruit" && sp.fruit) return { colors: sp.leaves, shape: sp.shape, full: 1, fruit: sp.fruit };
  if (sp.evergreen) return { colors: stage === "budding" && sp.spring ? sp.spring : sp.leaves, shape: sp.shape, full: 1 };
  if (stage === "budding") return { colors: sp.spring ?? ["#7fb24a", "#94c258", "#a8cf62", "#6fa040"], shape: sp.shape, full: 0.7 };
  if (stage === "autumn") return { colors: sp.autumn ?? sp.leaves, shape: sp.shape, full: 1, ...(sp.fruit ? { fruit: sp.fruit } : {}) };
  // a clipped hornbeam or beech keeps its dry leaves; others drop them
  if (stage === "falling") return { colors: sp.dry && clipped ? sp.dry : (sp.autumn ?? sp.leaves), shape: sp.shape, full: sp.dry && clipped ? 1 : 0.5 };
  if (stage === "winter") return sp.dry && clipped ? { colors: sp.dry, shape: sp.shape, full: 0.9 } : { colors: ["#5a4636", "#6a5442"], shape: sp.shape, full: 0 };
  return { colors: sp.leaves, shape: sp.shape, full: 1 };
}

/** Whether a hedge draws its leaves singly now (not while flowering: the blossom comes in sprays). */
const useSingle = (sp: Hedge, lk: ReturnType<typeof look>) => !!sp.single && !lk.greens && lk.full > 0;

/** Single leaves in a hedge's three tones (two on the surface, a darker one further in), glossy as the species is. */
function singles(lk: ReturnType<typeof look>, sp: Hedge) {
  const mean = lk.colors.reduce((m, c) => m.add(new THREE.Color(c)), new THREE.Color(0, 0, 0)).multiplyScalar(1 / lk.colors.length);
  const close = lk.colors.map((c) => "#" + new THREE.Color(c).lerp(mean, 0.5).getHexString());
  return [1, 0.92, 0.66].map((k, i) => singleLeaves(lk.shape, close.map((c) => vary(c, k)), i, sp.gloss, sp.detail));
}

/**
 * Leaf cards for a hedge: its leaves' colours drawn close together (a hedge reads as one
 * surface, not a speckle of light and dark leaves), in two tones for the surface (barely apart,
 * drifting along the length) and a darker one for the leaves further in (its depth).
 */
function tones(lk: ReturnType<typeof look>) {
  const mean = lk.colors.reduce((m, c) => m.add(new THREE.Color(c)), new THREE.Color(0, 0, 0)).multiplyScalar(1 / lk.colors.length);
  const close = lk.colors.map((c) => "#" + new THREE.Color(c).lerp(mean, 0.6).getHexString());
  // (flowering: as many leaves as flowers on the cards)
  return [1, 0.94, 0.68].map((k, i) => leafCards(lk.shape, close.map((c) => vary(c, k)), lk.full < 1, lk.greens ?? [], lk.greens ? 0.55 : 0.3, i + 1, lk.fruit, true));
}

/** Bare stems at the foot, and in winter a mesh of twigs where the leaves were. */
function stems(b: Builder, rand: () => number, w: number, d: number, h: number, bare: boolean) {
  const wood = mat("#4e3c2e", { roughness: 1 });
  const twig = mat("#5e4a3a", { roughness: 1 });
  const n = Math.max(2, Math.round(w / 0.3));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5) + (rand() - 0.5) * 0.1;
    const z = (rand() - 0.5) * d * 0.3;
    const top = v(x + (rand() - 0.5) * 0.15, (bare ? 0.85 : 0.3) * h, z + (rand() - 0.5) * d * 0.3);
    limb(b, v(x, 0, z), top, 0.022, 0.012, wood, 5);
    if (!bare) continue;
    // branching up and out to the hedge's face
    for (let j = 0; j < 5; j++) {
      const from = v(x, h * (0.15 + rand() * 0.6), z);
      const to = v(from.x + (rand() - 0.5) * 0.5, Math.min(h, from.y + 0.2 + rand() * 0.4), (rand() < 0.5 ? -1 : 1) * d * (0.3 + rand() * 0.2));
      limb(b, from, to, 0.01, 0.004, twig, 3);
    }
  }
}

/** How deep the leaves go under a hedge's face (metres): a solid mass of them, nothing inside. */
const SHELL = 0.16;

/** The most leaves a hedge is drawn with. */
const MOST = 12000;

/** How many cards cover a square of a hedge's face, each about its own size: open enough that single leaves show. */
const COVER = 5;

/** The card size for a species, made bigger where a long hedge would need more than the budget. */
function cardSize(sp: Hedge, shape: LeafShape, area: number) {
  // a spray of leaves at their real size: a laurel's big leaves, a yew's fine needles
  const card = sp.leaf / leafFraction(shape);
  return Math.max(card, Math.sqrt((area * (sp.cover ?? COVER)) / MOST));
}

/** How many single leaves cover a square, each about its own size, and a leaf's card: bigger where so many small ones would pass the limit (a long hawthorn hedge would be see-through). */
const SINGLE = 4.4;
const leafCover = (sp: Hedge) => SINGLE / (sp.detail?.narrow ?? 1);
const singleSize = (sp: Hedge, area: number) => Math.max(sp.leaf / 0.86, Math.sqrt((area * leafCover(sp)) / MOST));

function clipped(b: Builder, w: number, d: number, h: number, sp: Hedge, stage: TreeStage) {
  const rand = random(sp.seed + variantOf(b));
  const lk = look(sp, stage, true);
  // narrower at the top (cut so light reaches its foot), the top line sagging a little
  const top = d * 0.86;
  const sag = wobble(rand);
  const bulge = wobble(rand, 4);
  const growth = sp.smooth ? 0.01 : Math.min(sp.shoots, d * 0.25, h * 0.15);
  // (cut smooth: hardly a bulge, a thin layer)
  const swell = sp.smooth ? 0.006 : 0.025;
  const shell = sp.smooth ? SHELL * 0.4 : SHELL;
  const topY = (x: number) => h - growth * 0.5 - (sp.smooth ? 0.008 : 0.035) * (1 + sag(x)) * Math.min(1, h);
  stems(b, rand, w, d, h, lk.full === 0);

  // leaves all over its faces: top, both sides and the ends, by their areas
  const area = w * top + 2 * w * h + 2 * d * h;
  // single leaves: each card one leaf (painted 0.86 of its square); sprays otherwise
  const one = useSingle(sp, lk);
  const card = one ? singleSize(sp, area) : cardSize(sp, lk.shape, area) * (sp.smooth ? 0.8 : 1);
  const full = Math.max(lk.full, 0.25);
  // (a single leaf covers about half its card: leaves in about two layers)
  const count = Math.min(MOST, Math.round(((area * (one ? leafCover(sp) : (sp.cover ?? COVER))) / (card * card)) * full));
  const sets = (one ? singles(lk, sp) : tones(lk)).map((m) => ({ m, cards: new Cards(0.35) }));
  const tipSet = sp.tips && lk.full === 1 && !lk.greens ? { m: one ? singleLeaves(lk.shape, sp.tips, 4, sp.gloss, sp.detail) : leafCards(lk.shape, sp.tips, false, [], 0.3, 4, undefined, true), cards: new Cards(0.35) } : null;
  const tone = wobble(rand, 2);
  const faces = [w * top, w * h, w * h, d * h, d * h];
  const sum = faces.reduce((s, a) => s + a, 0);
  for (let i = 0; i < count; i++) {
    let r = rand() * sum;
    let f = 0;
    while (f < 4 && r > faces[f]) r -= faces[f++];
    const x = -w / 2 + rand() * w;
    const y = rand() * h;
    // a point on that face and the way out of it
    let at: THREE.Vector3;
    let out: THREE.Vector3;
    if (f === 0) {
      at = v(x, topY(x), (rand() - 0.5) * top);
      out = v(0, 1, 0);
    } else if (f <= 2) {
      const s = f === 1 ? 1 : -1;
      const yy = Math.min(y, topY(x));
      at = v(x, yy, s * (d - (d - top) * (yy / h)) / 2);
      out = v(0, 0.08, s).normalize();
    } else {
      const s = f === 3 ? 1 : -1;
      const yy = Math.min(y, topY(s * w / 2));
      at = v((s * w) / 2, yy, (rand() - 0.5) * (d - (d - top) * (yy / h)));
      out = v(s, 0, 0);
    }
    // leaves through a shell under the cut face (no filling: its depth is leaves, fewer
    // further in), bulges, a thinner foot, here and there a shoot standing out
    const foot = at.y < h * 0.12 ? -0.04 : 0;
    // (single leaves standing far out would float: a shoot of them stays close)
    const shoot = !sp.smooth && rand() < 0.04 ? growth * (one ? 0.15 + rand() * 0.25 : 0.3 + rand() * 0.5) : 0;
    const depth = -Math.pow(rand(), 1.8) * shell;
    at.addScaledVector(out, depth + swell * bulge(at.x, at.y) + (sp.smooth ? 0 : foot) + shoot + growth * 0.3);
    // deeper in: the darker tone; on the surface one of two, in patches along it
    // young shoots (a photinia's red): on the top and standing out
    const young = tipSet && depth > -shell * 0.3 && (shoot > 0 || at.y > topY(at.x) - 0.12 || rand() < 0.03);
    const set = young ? tipSet : depth < -shell * 0.45 ? sets[2] : sets[tone(at.x * 0.35) + (rand() - 0.5) * 0.6 > 0 ? 0 : 1];
    set.cards.add(at, card * (0.8 + rand() * 0.4), ...facing(out, one ? 1 : (sp.flat ?? 0), rand, sp.smooth, one), at.clone().addScaledVector(out, -1), false, one ? [Math.floor(rand() * 2), Math.floor(rand() * 2)] : undefined);
  }
  // (without a browser no cards are painted: plain leaves, the same shape)
  // a few dark leaves through the middle: a gap shows leaves in the shade, not the sky behind
  const inside = Math.round(count * 0.18);
  for (let i = 0; i < inside; i++) {
    const at = v((rand() - 0.5) * w * 0.96, h * (0.08 + rand() * 0.84), (rand() - 0.5) * Math.max(0, d - shell * 1.2));
    sets[2].cards.add(at, card * (0.8 + rand() * 0.5), (rand() - 0.5) * 0.6, rand() * Math.PI * 2, (rand() - 0.5) * 0.4, at.clone().setY(at.y - 1), false, one ? [Math.floor(rand() * 2), Math.floor(rand() * 2)] : undefined);
  }
  for (const s of tipSet ? [...sets, tipSet] : sets) if (!s.cards.empty) b.add(s.cards.geometry(), s.m ?? leafMat(lk.colors[0]));
}

function natural(b: Builder, w: number, d: number, h: number, sp: Hedge, stage: TreeStage) {
  const rand = random(sp.seed * 3 + variantOf(b));
  const lk = look(sp, stage, false);
  stems(b, rand, w, d, h, lk.full === 0);
  // a row of overlapping bushes, each its own height and width, starting a little off the ground
  if (sp.cones) return coneRow(b, rand, w, d, h, sp, lk);
  const n = Math.max(2, Math.round(w / 0.45));
  const height = wobble(rand, 3);
  const clumps: { c: THREE.Vector3; r: THREE.Vector3 }[] = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5) + (rand() - 0.5) * 0.15;
    const hh = h * (0.82 + 0.13 * height(x) + rand() * 0.06);
    const rx = Math.min((w / n) * 0.85, w / 2 - Math.abs(x) + (w / n) * 0.5);
    const rz = (d / 2) * (0.82 + rand() * 0.18);
    const ry = hh * 0.46;
    clumps.push({ c: v(x, hh - ry, (rand() - 0.5) * d * 0.1), r: v(rx, ry, rz) });
    // and a smaller one on its shoulder now and then: an uneven top
    if (rand() < 0.5) {
      const s = 0.3 + rand() * 0.2;
      clumps.push({ c: v(x + (rand() - 0.5) * rx, hh - ry * 0.1, (rand() - 0.5) * d * 0.3), r: v(rx * s * 1.4, ry * s, rz * s * 1.2) });
    }
  }
  const area = clumps.reduce((s, k) => s + 4 * Math.PI * ((k.r.x * k.r.y + k.r.y * k.r.z + k.r.x * k.r.z) / 3), 0);
  const one = useSingle(sp, lk);
  const card = one ? singleSize(sp, area) : cardSize(sp, lk.shape, area);
  const full = Math.max(lk.full, 0.25);
  const sets = (one ? singles(lk, sp) : tones(lk)).map((m) => ({ m, cards: new Cards(0.5) }));
  const tone = wobble(rand, 2);
  for (const k of clumps) {
    const own = 4 * Math.PI * ((k.r.x * k.r.y + k.r.y * k.r.z + k.r.x * k.r.z) / 3);
    const count = Math.round(Math.min(MOST * (own / area), ((own * (one ? leafCover(sp) : (sp.cover ?? COVER))) / (card * card)) * full));
    for (let i = 0; i < count; i++) {
      // through the clump's outer part, most near its surface, a ragged edge standing out
      const u = rand() * Math.PI * 2;
      const cw = 2 * rand() - 1;
      const sw = Math.sqrt(1 - cw * cw);
      const kk = 1.08 - Math.pow(rand(), 1.8) * 0.4;
      const at = v(k.c.x + sw * Math.cos(u) * k.r.x * kk, Math.max(0.05, k.c.y + cw * k.r.y * kk), k.c.z + sw * Math.sin(u) * k.r.z * kk);
      const set = kk < 0.86 ? sets[2] : sets[tone(at.x * 0.35) + (rand() - 0.5) * 0.6 > 0 ? 0 : 1];
      set.cards.add(at, card * (0.8 + rand() * 0.4), ...facing(at.clone().sub(k.c).normalize(), (sp.flat ?? 0) * 0.7, rand, false, one), k.c, false, one ? [Math.floor(rand() * 2), Math.floor(rand() * 2)] : undefined);
    }
  }
  // (without a browser no cards are painted: plain leaves, the same shape)
  for (const s of sets) if (!s.cards.empty) b.add(s.cards.geometry(), s.m ?? leafMat(lk.colors[0]));
}

/** A row of conifers left to grow (a thuja's): each plant a cone, overlapping, of its own height. */
function coneRow(b: Builder, rand: () => number, w: number, d: number, h: number, sp: Hedge, lk: ReturnType<typeof look>) {
  // planted about every 60 cm, each as wide as the row is deep, a little wider than that apart
  const n = Math.max(1, Math.round(w / 0.5));
  // wider along the row than apart: their foot overlaps the next one's
  const r = Math.min(w / 2, (w / n) * 0.8);
  const plants = Array.from({ length: n }, (_, i) => ({ x: -w / 2 + (w / n) * (i + 0.5) + (rand() - 0.5) * 0.06, hh: h * (0.84 + rand() * 0.16), r: r * (0.9 + rand() * 0.2) }));
  const surface = (p: (typeof plants)[number]) => Math.PI * p.r * Math.hypot(p.r, p.hh);
  const area = plants.reduce((s, p) => s + surface(p), 0);
  const card = cardSize(sp, lk.shape, area);
  const sets = tones(lk).map((m) => ({ m, cards: new Cards(0.5) }));
  for (const [i, p] of plants.entries()) {
    const count = Math.round(Math.min(MOST * (surface(p) / area), ((surface(p) * (sp.cover ?? COVER)) / (card * card)) * Math.max(lk.full, 0.25)));
    for (let k = 0; k < count; k++) {
      // on the cone (round at its foot, a point at its tip), a thin layer of sprays
      const t = Math.pow(rand(), 0.8);
      const y = 0.02 + t * (p.hh - 0.02);
      const inward = Math.pow(rand(), 2) * 0.25;
      const rr = p.r * Math.pow(1 - y / p.hh, 0.85) * (1 - inward) + 0.02;
      const set = inward > 0.11 ? sets[2] : sets[i % 2];
      const a = rand() * Math.PI * 2;
      const at = v(Math.max(-w / 2, Math.min(w / 2, p.x + Math.cos(a) * rr)), y, Math.sin(a) * rr * (d / 2 / r));
      const out = v(Math.cos(a), p.r / p.hh, Math.sin(a)).normalize();
      set.cards.add(at, card * (0.75 + rand() * 0.5), ...facing(out, sp.flat ?? 0, rand), v(p.x, y, 0));
    }
  }
  // (leafy to the ground: no stems show)
  for (const s of sets) if (!s.cards.empty) b.add(s.cards.geometry(), s.m ?? leafMat(lk.colors[0]));
}

const stageOf = (b: Builder): TreeStage => {
  const chosen = b.options.season as TreeStage | undefined;
  return chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : "summer";
};

export const BUILDERS: Record<string, Build> = {
  hedge_trimmed: (b, w, d, h) => clipped(b, w, d, h, HEDGES[b.options.species ?? "privet"] ?? HEDGES.privet, stageOf(b)),
  hedge_leafy: (b, w, d, h) => natural(b, w, d, h, HEDGES[b.options.species ?? "cherry_laurel"] ?? HEDGES.cherry_laurel, stageOf(b)),
};
