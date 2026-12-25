// Conifers: simple shapes where there is no canvas, and on leaf cards in a browser.
import * as THREE from "three";
import { leafMat, mat, matrix, random, smallLeaf, v } from "../../modern";
import type { Builder } from "../../modern";
import { barkMat, clump, limb, trunk } from "../outside";
import { Cards, leafFraction } from "../leafcards";
import { variantOf, outline } from "./broadleaf";
import { treeMeasures } from "./measures";

type V = THREE.Vector3;

// ----- conifers -----

/** The conifer species (options.species of modern:tree_conifer), the first the default. */
export const CONIFERS = ["spruce", "pine", "cypress"] as const;

/**
 * A Scots pine's bark up its trunk: grey-brown and fissured below, turning to its orange
 * upper bark over a stretch (in a few steps, no seam).
 */
export function pineBark(t: number): THREE.Material {
  const k = Math.max(0, Math.min(1, (t - 0.3) / 0.25));
  const step = Math.round(k * 4) / 4;
  return mat("#" + new THREE.Color("#6b5244").lerp(new THREE.Color("#b0673d"), step).getHexString(), { roughness: 1 });
}

/** A spruce: a straight trunk, whorls of drooping, star-shaped skirts narrowing to a spike. */
export function spruce(b: Builder, w: number, d: number, h: number) {
  const rand = random(53 + variantOf(b));
  const { trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  trunk(b, thick / 2, 0.01, h * 0.94, barkMat("bark"), h > 4 ? 1.4 : 1.1);
  const tiers = Math.max(3, Math.min(34, Math.round(h / 0.42)));
  const greens = ["#1f4426", "#24502c", "#2c5a31", "#33653a"].map((c) => leafMat(c));
  const tipsMat = leafMat("#4d7d45");
  const needle = smallLeaf(Math.min(0.09, 0.03 + 0.012 * h));
  const y0 = crownFrom;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = y0 + f * (h * 0.93 - y0);
    const reach = R * Math.pow(1 - f, 0.9) * (0.92 + rand() * 0.08) + Math.min(0.08, R * 0.1);
    const drop = Math.max(0.08, ((h - y0) / tiers) * 1.9);
    const points = 7 + Math.round((1 - f) * 3);
    const geo = new THREE.ConeGeometry(1, 1, 16, 2, true);
    const p = geo.attributes.position;
    const phase = rand() * 6;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const yy = p.getY(i); // -0.5 (rim) … 0.5 (tip)
      const a = Math.atan2(z, x);
      const star = 1 + 0.22 * Math.cos(a * points + phase);
      const rim = 0.5 - yy;
      p.setXYZ(i, x * star, yy - rim * rim * 0.25 * (star - 0.8), z * star);
    }
    geo.deleteAttribute("normal");
    geo.deleteAttribute("uv");
    geo.computeVertexNormals();
    b.batch(geo, greens[t % greens.length], new THREE.Matrix4().compose(v(0, y + drop * 0.35, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * 6, 0)), v(reach, drop, reach)));
    // tufts of needles at the branch tips
    for (let k = 0; k < points; k++) {
      const a = phase / -points + (k / points) * Math.PI * 2;
      for (let q = 0; q < 3; q++) {
        const rr = reach * (0.8 + rand() * 0.45);
        b.batch(needle.clone(), q % 2 ? tipsMat : greens[(t + 1) % greens.length], matrix(Math.cos(a + (rand() - 0.5) * 0.4) * rr, y + drop * -0.15 - rand() * 0.06, Math.sin(a + (rand() - 0.5) * 0.4) * rr, rand() * 3, rand() * 6, rand() * 3, 1 + rand()));
      }
    }
  }
  b.batch(new THREE.ConeGeometry(Math.min(0.05, h * 0.02), Math.min(0.4, h * 0.12), 6), greens[3], matrix(0, h - Math.min(0.2, h * 0.06), 0));
}

/**
 * A Scots pine. Young, a loose cone of whorls of needle tufts; grown, a tall bare trunk,
 * grey-brown below and orange above, a few limbs carrying flat cushions of needles up top.
 */
export function pine(b: Builder, w: number, d: number, h: number) {
  const rand = random(269 + variantOf(b));
  const { age, grown, trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const greens = ["#24452c", "#2c5234", "#365f3c"];
  const needles = ["#2f5a33", "#3d6b3a", "#4a7843"];
  const lower = mat("#6b5244", { roughness: 1 });
  const upper = mat("#b0673d", { roughness: 1 });
  const r0 = thick / 2;
  if (grown < 4.5) {
    trunk(b, r0, r0 * 0.3, h * 0.95, barkMat("bark"), 1.1);
    const tiers = Math.max(2, Math.round(h / 0.55));
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const y = crownFrom + (h * 0.92 - crownFrom) * f;
      const reach = R * (1 - f) * 0.85 + 0.05;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 0.7;
        const end = v(Math.cos(a) * reach, y + reach * 0.45, Math.sin(a) * reach);
        limb(b, v(0, y, 0), end, Math.max(0.006, r0 * 0.3), 0.005, upper, 4);
        const s = Math.max(0.06, reach * 0.42);
        clump(b, rand, end.x, end.y, end.z, s, s * 0.6, s, greens[i % 3], needles, 14, Math.min(0.12, s * 0.6), 1, 0.25);
      }
    }
    clump(b, rand, 0, h * 0.94, 0, Math.max(0.06, R * 0.18), Math.max(0.08, R * 0.25), Math.max(0.06, R * 0.18), greens[2], needles, 12, 0.08, 1, 0.25);
    return;
  }
  const pts = [v(0, 0, 0), v(0.06, h * 0.25, 0.02), v(-0.04, h * 0.5, 0.05), v(0.05, h * 0.75, -0.02), v(0, h * 0.97, 0)];
  const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < 10; i++) {
    const t0 = i / 10;
    const t1 = (i + 1) / 10;
    limb(b, curve.getPoint(t0), curve.getPoint(t1), r0 * (1 - t0 * 0.75) + (i === 0 ? r0 * 0.25 : 0), r0 * (1 - t1 * 0.75), pineBark(t0), 9);
  }
  // dead stubs low down
  for (let i = 0; i < 5; i++) {
    const p = curve.getPoint(0.3 + rand() * 0.25);
    const a = rand() * 6;
    limb(b, p, p.clone().add(v(Math.cos(a) * 0.35, 0.1, Math.sin(a) * 0.35)), 0.025, 0.01, lower, 4);
  }
  // the older, the higher the crown sits on its bare trunk
  const crown0 = crownFrom;
  const limbs = Math.round(6 + 4 * age);
  for (let i = 0; i < limbs; i++) {
    const f = i / (limbs - 1);
    const a = i * 2.4 + rand() * 0.5;
    const y = crown0 + f * (h * 0.86 - crown0);
    const reach = R * (0.92 - f * 0.5) * (0.85 + rand() * 0.15);
    const start = curve.getPoint(y / h);
    const end = v(Math.cos(a) * reach * 0.72, y + 0.35 + rand() * 0.25, Math.sin(a) * reach * 0.72);
    limb(b, start, end, r0 * 0.35 * (1 - f * 0.5), 0.025, upper, 6);
    const s = reach * 0.42 + 0.15;
    clump(b, rand, end.x, end.y + 0.1, end.z, s, s * 0.32, s * 0.9, greens[i % 3], needles, 70, 0.18, 1, 0.25);
    const m2 = start.clone().lerp(end, 0.45);
    clump(b, rand, m2.x, m2.y + 0.15, m2.z, s * 0.7, s * 0.26, s * 0.7, greens[(i + 1) % 3], needles.slice(0, 2), 30, 0.16, 1, 0.25);
  }
  clump(b, rand, 0, h * 0.94, 0, R * 0.3, R * 0.14, R * 0.3, greens[2], needles.slice(1), 40, 0.16, 1, 0.25);
}

/** An Italian cypress: a short trunk inside a narrow, dense column, a flame-like tip. */
export function cypress(b: Builder, w: number, d: number, h: number) {
  const rand = random(311 + variantOf(b));
  const { trunk: thick, crownFrom, crownShare } = treeMeasures("tree_conifer", b.options, h);
  const R = (Math.min(w, d) / 2) * crownShare;
  trunk(b, thick / 2, 0.01, Math.max(h * 0.5, crownFrom + h * 0.1), barkMat("bark"), 1.2);
  const profile: [number, number][] = [[0, 0.55], [0.22, 1], [0.6, 0.85], [0.88, 0.42], [1, 0.05]];
  const tiers = Math.max(3, Math.min(30, Math.round(h / 0.45)));
  const greens = ["#1d3a22", "#24452a", "#2b5031"];
  const tips = ["#2c5532", "#365f3a", "#406a40"];
  const y0 = crownFrom;
  for (let t = 0; t < tiers; t++) {
    const f = (t + 0.5) / tiers;
    const y = y0 + f * (h - y0);
    const r = Math.max(0.05, R * outline(profile, f));
    const step = (h - y0) / tiers;
    // a core and lumps round it, overlapping the tiers above and below
    clump(b, rand, 0, y, 0, r * 0.75, step * 0.9, r * 0.75, greens[t % 3], tips, 10, Math.min(0.1, r * 0.4), 1, 0.15);
    for (let i = 0; i < 3; i++) {
      const a = t * 1.9 + (i / 3) * Math.PI * 2;
      clump(b, rand, Math.cos(a) * r * 0.4, y + (rand() - 0.5) * step * 0.4, Math.sin(a) * r * 0.4, r * 0.6, step * 0.8, r * 0.6, greens[(t + i) % 3], tips, 8, Math.min(0.1, r * 0.4), 1, 0.2);
    }
  }
}



// ----- conifers on leaf cards (in a browser; the shapes above where there is no canvas) -----

export const CONIFER_GREENS: Record<string, string[]> = {
  fir: ["#16301c", "#1a3a22", "#1f4428", "#24502e", "#183520"],
  cedar: ["#3f5a58", "#4a6866", "#557572", "#3a5250", "#62807c"],
  stone_pine: ["#2f5530", "#3b6438", "#477240", "#335a34"],
  black_pine: ["#1c3820", "#244428", "#2c5030", "#203c24"],
  larch: ["#6f9d48", "#82b054", "#5d8c3c", "#94bd62"],
  spruce: ["#1b3d24", "#20472a", "#26502f", "#2c5a34", "#1e4228"],
  pine: ["#2f5a33", "#3d6b3a", "#4a7843", "#36633a", "#557f48"],
  cypress: ["#1d3a22", "#24452a", "#2b5031", "#335a37", "#20402a"],
};

/** A card's turn so it lies flat (tilted by `tilt`) with its shoot pointing along azimuth a. */
const flatAlong = (a: number) => Math.atan2(-Math.cos(a), -Math.sin(a));

/**
 * A spruce: a straight trunk, whorls of branches drooping and turning up at their tips,
 * shorter towards the top, smaller branches between the whorls; sprays of short needles
 * along every branch, a dark core inside for depth. Nothing regular: the whorls come at
 * uneven heights, each with its own number of branches at their own angles, lengths and
 * droop, and the needle sprays are three paintings, mirrored and turned every way.
 */
/** How a spruce-like conifer grows: how its branches droop (or turn up), how long its needle sprays are, how far its whorls reach. */
interface SpruceStyle {
  seed: number;
  droop: [number, number];
  lift: number;
  needle: number;
  reach: number;
  /** How much of the foliage there is (a larch while its needles come or go). */
  grown: number;
  /** How far its side shoots hang below the branch (a Norway spruce's curtains), a share of its reach. */
  hang?: number;
  /** How much its branches' lengths vary (a ragged outline; a fir's is neat), default 0.42. */
  ragged?: number;
}
/** A Norway spruce: branches dipping and turning up at their tips, curtains of shoots hanging from them, a ragged outline. */
const SPRUCE: SpruceStyle = { seed: 53, droop: [0.14, 0.32], lift: 0.14, needle: 0.035, reach: 1, grown: 1, hang: 0.28, ragged: 0.5 };

export function spruceCards(b: Builder, w: number, d: number, h: number, mats: THREE.Material[], style: SpruceStyle = SPRUCE) {
  const rand = random(style.seed + variantOf(b));
  const { trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const r0 = thick / 2;
  trunk(b, r0, 0.008, h * 0.97, barkMat("bark"), h > 4 ? 1.4 : 1.1);
  const wood = mat("#4a3a2a", { roughness: 1 });
  const card = style.needle / leafFraction("needles");
  const base = crownFrom;
  const top = h * 0.95;
  // whorls at uneven heights (closer on a young tree), between them smaller branches
  const gap = Math.min(0.3, h * 0.07);
  const ys: { y: number; whorl: boolean }[] = [];
  for (let y = base; y < top; y += gap * (0.6 + rand() * 0.8)) {
    ys.push({ y, whorl: true });
    if (rand() < 0.7) ys.push({ y: y + gap * (0.3 + rand() * 0.4), whorl: false });
  }
  // within the piece's triangle budget: a big spruce's needles thinned evenly
  const asked = ys.length * 5 * ((R * 0.45) / card) * 10;
  const thin = Math.min(1, 13500 / Math.max(1, asked));
  const sets = mats.map(() => new Cards());
  const turn0 = rand() * Math.PI * 2;
  for (const { y, whorl } of ys) {
    const f = Math.min(1, (y - base) / (top - base));
    const n = whorl ? 4 + Math.floor(rand() * 4) : 1 + Math.floor(rand() * 2);
    const turn = turn0 + rand() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2 + (rand() - 0.5) * (Math.PI / n) * 1.4;
      // each branch its own length (a ragged outline) and droop; in-between branches shorter
      const ragged = style.ragged ?? 0.42;
      const reach = (R * Math.pow(1 - f, 0.95) + Math.min(0.06, R * 0.1)) * (1 - ragged * 0.66 + rand() * ragged) * (whorl ? 1 : 0.6) * style.reach;
      const droop = style.droop[0] + rand() * (style.droop[1] - style.droop[0]);
      const lift = rand() * style.lift;
      const dir = v(Math.cos(a), 0, Math.sin(a));
      const from = dir.clone().multiplyScalar(r0 * (1 - f) * 0.8).add(v(0, y, 0));
      const mid = from.clone().addScaledVector(dir, reach * (0.5 + rand() * 0.1)).add(v((rand() - 0.5) * reach * 0.1, -reach * droop, (rand() - 0.5) * reach * 0.1));
      const tip = from.clone().addScaledVector(dir, reach).add(v(0, -reach * (droop * 0.4 - lift), 0));
      const rb = Math.max(0.004, r0 * 0.25 * (1 - f) * (whorl ? 1 : 0.6));
      limb(b, from, mid, rb, rb * 0.6, wood, 4);
      limb(b, mid, tip, rb * 0.6, 0.003, wood, 3);
      const curve = new THREE.QuadraticBezierCurve3(from, mid, tip);
      // the branch's side shoots fan out widest near its middle, covered in needles, at random along it
      const count = style.grown > 0 ? Math.max(2, Math.round((reach / card) * 10 * thin * style.grown)) : 0;
      for (let i = 0; i < count; i++) {
        const t = 0.08 + 0.92 * Math.sqrt(rand());
        const p = curve.getPoint(t);
        const spread = Math.max(card * 0.4, reach * 0.32 * Math.sin(Math.PI * t));
        p.add(v(-dir.z, 0, dir.x).multiplyScalar((rand() - 0.5) * 2 * spread)).add(v(0, (rand() - 0.5) * card * 0.4, 0));
        // (a spruce's shoots hang from the branch in curtains, more towards its tip)
        if (style.hang) p.y -= rand() * reach * style.hang * t;
        const set = sets[Math.floor(rand() * sets.length)];
        set.add(p, card * (0.7 + rand() * 0.6), -Math.PI / 2 + (rand() - 0.5) * 1.1, flatAlong(a) + (rand() - 0.5) * 1.3, (rand() - 0.5) * 0.9, v(0, y, 0), rand() < 0.5);
      }
    }
  }
  // short shoots of needles close round the trunk: the crown's depth, only leaves
  const inner = Math.round(((top - base) / card) * 14 * thin * style.grown);
  for (let i = 0; i < inner; i++) {
    const y = base + rand() * (top - base);
    const f = (y - base) / (top - base);
    const a = rand() * Math.PI * 2;
    const r = (r0 + R * Math.pow(1 - f, 0.95) * 0.35 * Math.sqrt(rand())) ;
    sets[Math.floor(rand() * sets.length)].add(v(Math.cos(a) * r, y, Math.sin(a) * r), card * (0.7 + rand() * 0.5), -Math.PI / 2 + (rand() - 0.5) * 1.4, flatAlong(a) + (rand() - 0.5) * 1.5, (rand() - 0.5), v(0, y, 0), rand() < 0.5);
  }
  // the leader at the top
  for (let i = 0; i < (style.grown > 0 ? 6 : 0); i++) sets[i % sets.length].add(v((rand() - 0.5) * 0.05, h * 0.93 + i * 0.012, (rand() - 0.5) * 0.05), card * 0.7, (rand() - 0.5) * 0.6, rand() * 6, 0, v(0, h * 0.9, 0), rand() < 0.5);
  sets.forEach((set, i) => !set.empty && b.add(set.geometry(), mats[i]));
}

/** A cushion of needles: cards lying mostly flat in a flattened ball (a pine's, a cedar's layers, a cloud of a pruned pine). */
function cushionCards(cards: Cards, rand: () => number, card: number, c: THREE.Vector3, sx: number, sy: number, density = 6) {
  const n = Math.max(10, Math.round(((Math.PI * sx * sx) / (card * card)) * density));
  for (let i = 0; i < n; i++) {
    const u = rand() * Math.PI * 2;
    const k = Math.sqrt(rand());
    const p = v(c.x + Math.cos(u) * sx * k, c.y + (rand() - 0.3) * sy * (1 - k * 0.5), c.z + Math.sin(u) * sx * k);
    cards.add(p, card * (0.8 + rand() * 0.4), -Math.PI / 2 + (rand() - 0.5) * 1.1, flatAlong(u) + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.5, c.clone().add(v(0, -sy, 0)), rand() < 0.5);
  }
}

/**
 * An Atlas cedar: a sturdy trunk with broad, flat tiers of blue-green needles layered up it,
 * wide below and narrowing, the top flattening as it ages.
 */
export function cedarCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(317 + variantOf(b));
  const { age, trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const card = 0.03 / leafFraction("needles");
  const cards = new Cards();
  const r0 = thick / 2;
  const bark = barkMat("bark");
  trunk(b, r0, r0 * 0.3, h * 0.92, bark, 1.4);
  const tiers = Math.max(3, Math.round(4 + age * 4));
  for (let t = 0; t < tiers; t++) {
    const f = t / Math.max(1, tiers - 1);
    // tiers at uneven heights, not stacked like plates
    const y = crownFrom + (h * 0.9 - crownFrom) * f + (rand() - 0.5) * h * 0.08;
    // older trees keep their tiers wide right up to a flattened top
    const reach = R * (1 - f * (0.75 - 0.35 * age)) * (0.8 + rand() * 0.3);
    const n = 4 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand() * 0.8 + t * 1.3;
      const dir = v(Math.cos(a), 0, Math.sin(a));
      const side = v(-dir.z, 0, dir.x);
      // a limb out from the trunk, level, its tip rising a little; in the trunk's bark where it is thick
      const start = v(0, y, 0);
      const mid = dir.clone().multiplyScalar(reach * 0.55).add(v(0, y - reach * 0.03, 0));
      const end = dir.clone().multiplyScalar(reach).add(v(0, y + reach * 0.1, 0));
      const rl = Math.max(0.008, r0 * 0.42 * (1 - f * 0.5));
      limb(b, start, mid, rl, rl * 0.6, bark, 6);
      limb(b, mid, end, rl * 0.6, 0.005, bark, 5);
      // side branchlets fanning out level along it, each carrying a flat spray of needles
      for (let q = 1; q <= 3; q++) {
        const p = start.clone().lerp(end, 0.3 + q * 0.22);
        const spread = reach * (0.12 + q * 0.07);
        for (const sgn of [-1, 1]) {
          const tip = p.clone().addScaledVector(side, sgn * spread).addScaledVector(dir, spread * 0.4).add(v(0, spread * 0.08, 0));
          limb(b, p, tip, 0.006, 0.003, bark, 3);
          cushionCards(cards, rand, card, tip.clone().lerp(p, 0.35).add(v(0, 0.04, 0)), Math.max(0.12, spread * 0.7), Math.max(0.05, reach * 0.05), 5);
        }
        cushionCards(cards, rand, card, p.clone().add(v(0, 0.05, 0)), Math.max(0.12, spread * 0.55), Math.max(0.05, reach * 0.05), 5);
      }
    }
  }
  b.add(cards.geometry(), m);
}

/**
 * A stone pine: a tall, bare, often forking trunk carrying a broad, flat umbrella of
 * needle cushions; young, a round bush of a crown.
 */
export function stonePineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(331 + variantOf(b));
  const { age, trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const card = 0.12 / leafFraction("pine");
  const cards = new Cards();
  const bark = mat("#8a5a3a", { roughness: 1 });
  const r0 = thick / 2;
  const fork = (crownFrom * (0.35 + 0.25 * age)) / (0.72 + 0.08 * (1 - age));
  trunk(b, r0, r0 * 0.6, fork, barkMat("bark"), 1.3);
  const crown = crownFrom;
  const arms = 3 + Math.floor(rand() * 2);
  const ends: V[] = [];
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * Math.PI * 2 + rand() * 0.6;
    const end = v(Math.cos(a) * R * 0.45, crown, Math.sin(a) * R * 0.45);
    const mid = v(Math.cos(a) * R * 0.15, fork + (crown - fork) * 0.55, Math.sin(a) * R * 0.15);
    limb(b, v(0, fork, 0), mid, r0 * 0.55, r0 * 0.4, bark, 7);
    limb(b, mid, end, r0 * 0.4, r0 * 0.15, bark, 6);
    ends.push(end);
  }
  // the umbrella: cushions spread over a flat dome, highest in the middle
  const n = Math.round(10 + 20 * age);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rand() * 0.3;
    const rr = R * 0.85 * Math.sqrt((i + 0.5) / n);
    const y = h - (h - crown) * 0.35 - (rr / R) * (h - crown) * 0.6;
    const c = v(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const from = ends.reduce((p, q) => (q.distanceToSquared(c) < p.distanceToSquared(c) ? q : p));
    limb(b, from, c, r0 * 0.12, 0.01, bark, 4);
    cushionCards(cards, rand, card, c, Math.max(0.3, R * 0.28), Math.max(0.15, (h - crown) * 0.35), 5);
  }
  b.add(cards.geometry(), m);
}

/**
 * A Japanese black pine, cloud-pruned: a leaning, crooked trunk, its branches reaching out
 * level and ending in flat, rounded clouds of dark needles, one cloud crowning it.
 */
export function blackPineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(337 + variantOf(b));
  const { grown, trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const card = 0.1 / leafFraction("pine");
  const cards = new Cards();
  const bark = mat("#4a3c34", { roughness: 1 });
  const r0 = thick / 2;
  const lean = rand() * Math.PI * 2;
  const pts = [0, 0.3, 0.55, 0.8, 1].map((t, i) => v(Math.cos(lean) * R * 0.35 * Math.sin(t * 2.4) + (i % 2 ? 0.08 : -0.05) * R, t * h * 0.88, Math.sin(lean) * R * 0.35 * Math.sin(t * 2.4)));
  const stem = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < 10; i++) {
    const [t0, t1] = [i / 10, (i + 1) / 10];
    limb(b, stem.getPoint(t0), stem.getPoint(t1), r0 * (1 - t0 * 0.7), r0 * (1 - t1 * 0.7), bark, 8);
    b.batch(new THREE.IcosahedronGeometry(r0 * (1 - t1 * 0.7), 1), bark, matrix(stem.getPoint(t1).x, stem.getPoint(t1).y, stem.getPoint(t1).z));
  }
  const clouds = Math.max(3, Math.round(3 + grown * 0.5));
  for (let k = 0; k < clouds; k++) {
    const low = crownFrom / (h * 0.88);
    const t = low + ((0.95 - low) * k) / clouds;
    const from = stem.getPoint(t);
    const a = lean + Math.PI + (k % 2 ? 1 : -1) * (0.8 + rand() * 0.9);
    const reach = R * (0.75 - 0.35 * t) * (0.8 + rand() * 0.3);
    const end = from.clone().add(v(Math.cos(a) * reach, -reach * 0.08, Math.sin(a) * reach));
    limb(b, from, end, r0 * 0.3, r0 * 0.12, bark, 5);
    cushionCards(cards, rand, card, end.add(v(0, 0.08, 0)), Math.max(0.25, reach * 0.5), Math.max(0.12, reach * 0.18), 7);
  }
  cushionCards(cards, rand, card, stem.getPoint(1).add(v(0, 0.1, 0)), Math.max(0.3, R * 0.35), Math.max(0.15, R * 0.15), 7);
  b.add(cards.geometry(), m);
}

/**
 * A Scots pine on cards: young, whorls of branches ending in brushes of long needles in a
 * loose cone; grown, a tall bare trunk (grey-brown below, orange above) and limbs carrying
 * flat cushions of needles up top.
 */
export function pineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(269 + variantOf(b));
  const { age, grown, trunk: thick, crownFrom } = treeMeasures("tree_conifer", b.options, h);
  const R = Math.min(w, d) / 2;
  const card = 0.1 / leafFraction("pine");
  const cards = new Cards();
  const lower = mat("#6b5244", { roughness: 1 });
  const upper = mat("#b0673d", { roughness: 1 });
  const r0 = thick / 2;
  // a cushion of needles: cards lying mostly flat in a flattened ball
  const cushion = (c: THREE.Vector3, sx: number, sy: number) => {
    const n = Math.max(10, Math.round(((Math.PI * sx * sx) / (card * card)) * 6));
    for (let i = 0; i < n; i++) {
      const u = rand() * Math.PI * 2;
      const k = Math.sqrt(rand());
      const p = v(c.x + Math.cos(u) * sx * k, c.y + (rand() - 0.3) * sy, c.z + Math.sin(u) * sx * k);
      cards.add(p, card * (0.8 + rand() * 0.4), -Math.PI / 2 + (rand() - 0.5) * 1.1, flatAlong(u) + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.5, c.clone().add(v(0, -sy, 0)));
    }
  };
  if (grown < 4.5) {
    trunk(b, r0, r0 * 0.3, h * 0.95, barkMat("bark"), 1.1);
    const tiers = Math.max(2, Math.round(h / 0.55));
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const y = crownFrom + (h * 0.92 - crownFrom) * f;
      const reach = R * (1 - f) * 0.85 + 0.05;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 0.7 + rand() * 0.3;
        const end = v(Math.cos(a) * reach, y + reach * 0.45, Math.sin(a) * reach);
        limb(b, v(0, y, 0), end, Math.max(0.006, r0 * 0.3), 0.005, upper, 4);
        cushion(end, Math.max(0.12, reach * 0.45), Math.max(0.08, reach * 0.3));
      }
    }
    cushion(v(0, h * 0.94, 0), Math.max(0.1, R * 0.2), Math.max(0.1, R * 0.2));
    b.add(cards.geometry(), m);
    return;
  }
  const pts = [v(0, 0, 0), v(0.06, h * 0.25, 0.02), v(-0.04, h * 0.5, 0.05), v(0.05, h * 0.75, -0.02), v(0, h * 0.97, 0)];
  const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < 10; i++) {
    const t0 = i / 10;
    const t1 = (i + 1) / 10;
    limb(b, curve.getPoint(t0), curve.getPoint(t1), r0 * (1 - t0 * 0.75) + (i === 0 ? r0 * 0.25 : 0), r0 * (1 - t1 * 0.75), pineBark(t0), 9);
  }
  for (let i = 0; i < 5; i++) {
    const p = curve.getPoint(0.3 + rand() * 0.25);
    const a = rand() * 6;
    limb(b, p, p.clone().add(v(Math.cos(a) * 0.35, 0.1, Math.sin(a) * 0.35)), 0.025, 0.01, lower, 4);
  }
  const crown0 = crownFrom;
  const limbs = Math.round(6 + 4 * age);
  for (let i = 0; i < limbs; i++) {
    const f = i / (limbs - 1);
    const a = i * 2.4 + rand() * 0.5;
    const y = crown0 + f * (h * 0.86 - crown0);
    const reach = R * (0.92 - f * 0.5) * (0.85 + rand() * 0.15);
    const start = curve.getPoint(y / h);
    const end = v(Math.cos(a) * reach * 0.72, y + 0.35 + rand() * 0.25, Math.sin(a) * reach * 0.72);
    limb(b, start, end, r0 * 0.35 * (1 - f * 0.5), 0.025, upper, 6);
    const s = reach * 0.42 + 0.15;
    cushion(end.clone().add(v(0, 0.1, 0)), s, s * 0.3);
    const m2 = start.clone().lerp(end, 0.45);
    cushion(m2.add(v(0, 0.15, 0)), s * 0.65, s * 0.24);
  }
  cushion(v(0, h * 0.94, 0), R * 0.3, R * 0.14);
  b.add(cards.geometry(), m);
}

/** An Italian cypress on cards: a narrow, dense column of upright scaly sprays round a dark core, a flame-like tip. */
export function cypressCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(311 + variantOf(b));
  const { trunk: thick, crownFrom, crownShare } = treeMeasures("tree_conifer", b.options, h);
  const R = (Math.min(w, d) / 2) * crownShare;
  trunk(b, thick / 2, 0.01, Math.max(h * 0.5, crownFrom + h * 0.1), barkMat("bark"), 1.2);
  const profile: [number, number][] = [[0, 0.55], [0.22, 1], [0.6, 0.85], [0.88, 0.42], [1, 0.05]];
  const card = 0.05 / leafFraction("scale");
  const y0 = crownFrom;
  const cards = new Cards();
  const area = 2 * Math.PI * R * 0.75 * (h - y0);
  // only leaves, from the middle out: as many as fill the column
  const n = Math.min(12500, Math.round((area / (card * card)) * 4.2));
  for (let i = 0; i < n; i++) {
    const f = rand();
    const y = y0 + f * (h - y0);
    const a = rand() * Math.PI * 2;
    const r = Math.max(0.03, R * outline(profile, f)) * (0.15 + Math.sqrt(rand()) * 0.85);
    // upright sprays, a little out from the column
    cards.add(v(Math.cos(a) * r, y, Math.sin(a) * r), card * (0.8 + rand() * 0.4), (rand() - 0.5) * 0.5 - 0.15, -a + Math.PI / 2 + (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.5, v(0, y, 0));
  }
  b.add(cards.geometry(), m);
}
