// Bushes, grown like the broadleaf trees (trees.ts): several stems from the ground instead of
// a trunk, branching towards clumps of leaf cards on the species' outline, through the year
// as the date (or the choice) says: flowers, berries, autumn colours, bare twigs.
import * as THREE from "three";
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import { leafMat, mat, random, v } from "../modern";
import type { Build, Builder } from "../modern";
import { limb } from "./outside";
import { broadleafTree, variantOf, type Broadleaf } from "./trees";

/** Outlines a bush grows in, from the ground (0) to its top (1). */
const MOUND: [number, number][] = [[0, 0.75], [0.3, 1], [0.6, 0.95], [0.85, 0.65], [1, 0.2]];
const VASE: [number, number][] = [[0, 0.3], [0.35, 0.75], [0.7, 1], [0.9, 0.85], [1, 0.4]];
const BALL: [number, number][] = [[0, 0.7], [0.25, 0.97], [0.5, 1], [0.75, 0.97], [0.95, 0.6], [1, 0.25]];
const UPRIGHT: [number, number][] = [[0, 0.5], [0.3, 0.9], [0.6, 1], [0.85, 0.75], [1, 0.25]];
const CONE: [number, number][] = [[0, 0.85], [0.3, 1], [0.6, 0.75], [0.85, 0.4], [1, 0.08]];

/** What every bush shares: grown low from several stems, its own seeds and leaves set per species. */
const bush = (o: Partial<Broadleaf> & Pick<Broadleaf, "seed" | "profile" | "body" | "leaves" | "shape" | "leaf">): Broadleaf => ({
  width: 1,
  clear: 0.04,
  limbs: 3,
  stout: 0.014,
  crook: 0.25,
  density: 1.1,
  bark: "bark",
  barkTint: "#7a6a5a",
  autumnBody: o.body,
  autumnLeaves: o.leaves,
  leafSize: 0.1,
  stems: 5,
  ...o,
});

/** The bush species (options.species of modern:shrub), the first the default. */
export const BUSHES: Record<string, Broadleaf> = {
  // a dense, glossy evergreen: the all-round garden shrub and hedge
  cherry_laurel: bush({ seed: 401, profile: MOUND, evergreen: true, density: 1.3, body: ["#1c3a1a", "#244a22", "#2e5a2b"], leaves: ["#2c5a28", "#376a31", "#42783a", "#24502a"], shape: "ovate", leaf: 0.13 }),
  // clipped into a ball: tiny dark leaves, packed close
  boxwood: bush({ seed: 409, profile: BALL, evergreen: true, density: 2.6, rough: 0.03, stems: 6, width: 1.05, body: ["#1a3318", "#22411f", "#2b4f27"], leaves: ["#2e5228", "#385e2f", "#426a36", "#28482a"], shape: "small", leaf: 0.035 }),
  // an open shrub of few, glossy leaves, its twigs showing; big red trumpets with a long stamen all summer
  hibiscus: bush({
    seed: 419,
    profile: UPRIGHT,
    evergreen: true,
    width: 0.9,
    stems: 4,
    density: 0.75,
    open: 0.45,
    body: ["#1f3f1c", "#2a5025", "#36602e"],
    leaves: ["#2f5c2a", "#3c6c33", "#4a7c3c", "#28522a"],
    shape: "ovate",
    leaf: 0.1,
    heads: { kind: "hibiscus", size: 0.18, colors: ["#e0202c"], per: 1.1 },
  }),
  // a shrub rose: a few long canes arching over, small leaves; roses all summer, hips in autumn
  rose: bush({
    seed: 421,
    profile: MOUND,
    canes: { count: 16, arch: 0.9, shoots: 4, leafy: 0.92 },
    body: ["#25461f", "#305628", "#3d6832"],
    leaves: ["#355f2c", "#426e34", "#4f7d3d", "#2e5428"],
    autumnBody: ["#6a3a1c", "#8a5024", "#a0682e"],
    autumnLeaves: ["#b0702e", "#9a5024", "#c48a3a", "#8a4a20"],
    shape: "ovate",
    leaf: 0.045,
    heads: { kind: "rose", size: 0.085, colors: ["#d8345a", "#e04a6a", "#c42a4a"], per: 1 },
    cardFruit: { colors: ["#e0461e", "#c8321a", "#e8642a"], size: 0.09, share: 0.25, long: 1.3 },
  }),
  // thin canes all from the ground, big leaves in pairs; a big round head of blue florets at each end in summer
  hydrangea: bush({
    seed: 431,
    profile: MOUND,
    canes: { count: 26, arch: 0.6, shoots: 1, leafy: 0.8 },
    body: ["#28501f", "#346028", "#427232"],
    leaves: ["#3c702e", "#4a7e37", "#589040", "#326428"],
    autumnBody: ["#6a4a26", "#8a5e30", "#a07440"],
    autumnLeaves: ["#a87a3a", "#8a5a2e", "#c09048", "#b05a3a"],
    shape: "ovate",
    leaf: 0.14,
    heads: { kind: "hydrangea", size: 0.24, colors: ["#5a7ad0", "#7690e0", "#9478d0", "#6a64c0", "#86a0e8"], per: 1 },
  }),
  // an evergreen mound covered in trusses of pink flowers in May
  rhododendron: bush({
    seed: 433,
    profile: MOUND,
    evergreen: true,
    density: 1.25,
    body: ["#1c3a1a", "#244a22", "#2e5a2b"],
    leaves: ["#2c5228", "#365e2f", "#416a36", "#264a24"],
    shape: "lance",
    leaf: 0.1,
    heads: { kind: "truss", size: 0.17, colors: ["#c8508c", "#d86aa0", "#b8407c", "#e080b0"], per: 2.2 },
  }),
  // upright stems, heart-shaped leaves; scented spikes of lilac flowers in May
  lilac: bush({
    seed: 439,
    profile: VASE,
    width: 0.85,
    body: ["#28481f", "#345828", "#426a32"],
    leaves: ["#3c6c2e", "#4a7a37", "#588a40", "#326028"],
    autumnBody: ["#5a5a24", "#727030", "#8a863a"],
    autumnLeaves: ["#8a8a3a", "#a0963e", "#76782e"],
    shape: "heart",
    leaf: 0.08,
    blossom: { body: ["#345828", "#426a32", "#588a40"], leaves: ["#a88ad0", "#b89ae0", "#9878c4", "#c8aae8"], shape: "panicle", greens: 0.65, greenColors: ["#3c6c2e", "#4a7a37", "#588a40"] },
  }),
  // long canes arching over, smothered in yellow stars in March before any leaf
  forsythia: bush({
    seed: 443,
    profile: VASE,
    canes: { count: 18, arch: 0.75, shoots: 3, leafy: 0.9 },
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4a7d36", "#5a8d41", "#3f6f30", "#68994b"],
    autumnBody: ["#6a5a24", "#86722c", "#9e8a38"],
    autumnLeaves: ["#a08a3a", "#b49a3e", "#8a7a30", "#a0603a"],
    shape: "ovate",
    leaf: 0.06,
    blossom: { body: ["#c8a018", "#d8b020", "#e8c030"], leaves: ["#f2c81e", "#f8d838", "#e8b812"], shape: "forsythia", greens: 0 },
  }),
  // a glossy evergreen with rose-like flowers in late winter
  camellia: bush({
    seed: 449,
    profile: UPRIGHT,
    evergreen: true,
    density: 1.2,
    body: ["#173416", "#1f421d", "#285025"],
    leaves: ["#244a20", "#2e5828", "#386630", "#1f4220"],
    shape: "ovate",
    leaf: 0.09,
    heads: { kind: "camellia", size: 0.095, colors: ["#e04a6a", "#e8587a", "#d8304e"], per: 2.6 },
  }),
  // a Mediterranean evergreen of narrow grey-green leaves; clusters of pink flowers all summer
  oleander: bush({
    seed: 457,
    profile: UPRIGHT,
    evergreen: true,
    width: 0.9,
    stems: 6,
    body: ["#2e4a32", "#3a5a3e", "#486a4a"],
    leaves: ["#4a6a4c", "#587a5a", "#3e5e42", "#667e66"],
    shape: "lance",
    leaf: 0.12,
    blossom: { body: ["#3a5a3e", "#486a4a", "#587a5a"], leaves: ["#f080a8", "#f898b8", "#e86a98", "#fbb0c8"], greens: 0.6, greenColors: ["#4a6a4c", "#587a5a", "#3e5e42"] },
  }),
  // a sprawling mound ablaze with papery magenta bracts most of the year
  bougainvillea: bush({
    seed: 461,
    profile: MOUND,
    evergreen: true,
    crook: 0.4,
    body: ["#2a4a22", "#365a2b", "#446a34"],
    leaves: ["#3e6c32", "#4a7a3a", "#588a44", "#36602c"],
    shape: "ovate",
    leaf: 0.06,
    blossom: { body: ["#c01a7a", "#d02a8a", "#e03a9c"], leaves: ["#d81a8a", "#e83a9c", "#c8107c", "#f05aac"], shape: "bract", greens: 0.35, greenColors: ["#3e6c32", "#4a7a3a", "#588a44"] },
  }),
  // a butterfly bush: arching stems, grey-green leaves, long purple spikes in summer
  buddleia: bush({
    seed: 463,
    profile: VASE,
    canes: { count: 12, arch: 0.55, shoots: 2, leafy: 0.6 },
    body: ["#32483a", "#3e5846", "#4e6a56"],
    leaves: ["#56705c", "#64806a", "#48624e", "#728c78"],
    autumnBody: ["#5a5a3a", "#6e6a44", "#827e50"],
    autumnLeaves: ["#8a8a5a", "#9a9460", "#76764e"],
    shape: "lance",
    leaf: 0.12,
    blossom: { body: ["#3e5846", "#4e6a56", "#64806a"], leaves: ["#8a4ac8", "#9a5ad6", "#7a3ab8", "#aa70de"], shape: "panicle", greens: 0.6, greenColors: ["#56705c", "#64806a", "#48624e"] },
  }),
  // a holly: dark, glossy, spiny leaves; red berries in winter
  holly: bush({
    seed: 467,
    profile: CONE,
    evergreen: true,
    width: 0.85,
    density: 1.3,
    body: ["#142c14", "#1c381b", "#244622"],
    leaves: ["#1f421d", "#285025", "#305c2c", "#1a3a1a"],
    shape: "holly",
    leaf: 0.06,
    cardFruit: { colors: ["#d0141e", "#e8261e", "#b80c18"], size: 0.08, share: 0.5, cluster: 6 },
  }),
  // a juniper: spreading sprays of blue-green scales
  juniper: bush({ seed: 479, profile: VASE, evergreen: true, stems: 8, density: 1.3, crook: 0.3, body: ["#2f4a46", "#3a5a54", "#466a62"], leaves: ["#4a6a64", "#587a72", "#3e5e58", "#668a80"], shape: "scale", leaf: 0.03 }),
  // a yew: dense dark needles, clipped or free; red berries in autumn
  yew: bush({
    seed: 487,
    profile: BALL,
    evergreen: true,
    density: 1.6,
    rough: 0.08,
    body: ["#0f2414", "#152e1a", "#1c3a21"],
    leaves: ["#173a1f", "#1f4628", "#28522f", "#143220"],
    shape: "needles",
    leaf: 0.03,
    cardFruit: { colors: ["#d8202a", "#e8343a", "#c41822"], size: 0.08, share: 0.12 },
  }),
  // a smoke bush: round leaves of deep purple, turning scarlet in autumn
  smoke_bush: bush({
    seed: 491,
    profile: MOUND,
    body: ["#3a1a28", "#4a2232", "#5a2c3e"],
    leaves: ["#5a2a3a", "#6e3448", "#7e4058", "#4a2232"],
    autumnBody: ["#8a1e1e", "#a82e22", "#c4442a"],
    autumnLeaves: ["#d03a2a", "#e05a2e", "#b82a22", "#e8862e"],
    spring: { body: ["#4a2232", "#5a2c3e", "#6e3448"], leaves: ["#7e4058", "#8e4a66", "#6e3448"] },
    shape: "heart",
    leaf: 0.07,
  }),
  // a blueberry: small leaves, white bell flowers in May, blue berries in summer, red in autumn
  blueberry: bush({
    seed: 499,
    profile: MOUND,
    stems: 7,
    body: ["#28481f", "#345828", "#426a32"],
    leaves: ["#3c6c2e", "#4a7a37", "#588a40", "#326028"],
    autumnBody: ["#7a1e22", "#982a26", "#b03a2a"],
    autumnLeaves: ["#c42a2a", "#d8442e", "#a81e24", "#e06a32"],
    shape: "ovate",
    leaf: 0.04,
    blossom: { body: ["#345828", "#426a32", "#588a40"], leaves: ["#fbf6f0", "#f6eaea", "#ffffff"], greens: 0.8, greenColors: ["#3c6c2e", "#4a7a37", "#588a40"] },
    cardFruit: { colors: ["#4a5ab0", "#3a4aa0", "#5a6ac0", "#2e3c88"], size: 0.12, share: 0.6, cluster: 7 },
  }),
  // a redcurrant: upright canes, lobed leaves; strings of red berries in early summer
  redcurrant: bush({
    seed: 503,
    profile: UPRIGHT,
    canes: { count: 12, arch: 0.25, shoots: 3, leafy: 0.9 },
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4a7d36", "#5a8d41", "#3f6f30", "#68994b"],
    autumnBody: ["#6a5a24", "#86722c", "#9e8a38"],
    autumnLeaves: ["#b09a3a", "#c4a83e", "#9a8a30", "#c4703a"],
    shape: "maple",
    leaf: 0.06,
    cardFruit: { colors: ["#d0101e", "#e8202a", "#b80814"], size: 0.07, share: 0.45, cluster: 9, long: 1 },
  }),
  // a clumping bamboo: straight green culms jointed every hand's breadth, sprays of narrow leaves up top
  bamboo: bush({
    seed: 541,
    profile: UPRIGHT,
    evergreen: true,
    width: 0.8,
    canes: { count: 24, arch: 0.4, shoots: 3, leafy: 0.4, thick: 0.014, nodes: true },
    open: 0.28,
    barkTint: "#8aa63e",
    body: ["#3a6228", "#467230", "#548238"],
    leaves: ["#5a8a3a", "#6a9a44", "#4e7c34", "#78a64e"],
    shape: "lance",
    leaf: 0.13,
  }),
  // a raspberry: long, thin canes from the ground, small leaves all along them; red berries in July
  raspberry: bush({
    seed: 509,
    profile: UPRIGHT,
    width: 0.85,
    canes: { count: 18, arch: 0.35, shoots: 2, leafy: 0.92 },
    barkTint: "#8a6a50",
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4a7d36", "#5a8d41", "#3f6f30", "#68994b"],
    autumnBody: ["#6a5a24", "#86722c", "#9e8a38"],
    autumnLeaves: ["#a8903a", "#c09a3e", "#8a7a30", "#b0603a"],
    shape: "ovate",
    leaf: 0.045,
    cardFruit: { colors: ["#c8142e", "#d82a3e", "#b00c24"], size: 0.085, share: 0.35 },
  }),
};

/** A plant of long leaves from the ground and nothing else (a grass, a New Zealand flax). */
export interface Grass {
  seed: number;
  /** Blades on a grown clump, how wide one is at its base (metres), how far they bow over (0 stiff, 1 nearly to the ground). */
  count: number;
  blade: number;
  arch: number;
  /** How sharply a blade is folded along its midrib (a flax's keel), 0 flat. */
  fold: number;
  /** How high the blades reach, a share of the plant's height: its plumes stand above them. */
  tall: number;
  green: string[];
  autumn: string[];
  winter: string[];
  /** Keeps its green all year (the plumes still come and go). */
  evergreen?: boolean;
  /** Feathery plumes on stalks above the leaves from late summer, standing through the winter: their length and width (metres), and how many. */
  plume?: { colors: string[]; length: number; width: number; stalks: number; branched?: boolean };
}

/** The grasses among the bush species. */
export const GRASSES: Record<string, Grass> = {
  // a fountain of long, narrow grey-green blades; tall silky white plumes from September through the winter
  pampas_grass: {
    seed: 521,
    count: 300,
    blade: 0.014,
    arch: 0.75,
    fold: 0.25,
    tall: 0.55,
    evergreen: true,
    green: ["#6a7e5a", "#76886a", "#5e7250", "#829272"],
    autumn: ["#8a8a62", "#9a946a"],
    winter: ["#a49870", "#b4a67c"],
    plume: { colors: ["#f2ece0", "#e8e0cc", "#faf6ee"], length: 0.5, width: 0.13, stalks: 14 },
  },
  // Chinese silver grass: upright arching green blades, silvery-pink fans of plumes in late summer, all straw in winter
  miscanthus: {
    seed: 523,
    count: 260,
    blade: 0.012,
    arch: 0.5,
    fold: 0.2,
    tall: 0.72,
    green: ["#4e7a3a", "#5a8842", "#46703a", "#66924c"],
    autumn: ["#b07a3a", "#c08a44", "#9a6a34", "#c89a52"],
    winter: ["#c4ac7a", "#d0b886", "#b8a070", "#dac494"],
    plume: { colors: ["#d8c0b8", "#e4d0c4", "#c8aca4"], length: 0.28, width: 0.09, stalks: 12, branched: true },
  },
  // New Zealand flax: stiff, broad sword leaves in a fan, deep bronze-red, all year
  flax: {
    seed: 527,
    count: 46,
    blade: 0.07,
    arch: 0.22,
    fold: 0.35,
    tall: 1,
    evergreen: true,
    green: ["#5a2a2c", "#6a3234", "#4e2428", "#7a3e3a"],
    autumn: ["#5a2a2c", "#6a3234"],
    winter: ["#5a2a2c", "#6a3234"],
  },
};

/**
 * A blade: a long leaf from `base`, out along `a` and up, tapering to a point, bowing over as far as
 * `arch` says; folded along its midrib so it has a little depth from every side. Fitted to reach
 * `high` and lean `out` from where it grows.
 */
export function blade(base: THREE.Vector3, a: number, high: number, out: number, arch: number, width: number, fold: number, spread: number): THREE.BufferGeometry {
  const n = 9;
  const dir = v(Math.cos(a), 0, Math.sin(a));
  // a curve rising, then bowing over: fitted to its height and lean afterwards
  const raw: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // leaning out from the ground already (a fountain, not a sheaf tied at its foot)
    const p1 = [0.15 + 0.5 * spread, 1];
    const p2 = [0.45 + arch * 0.8, 1 - arch * 1.4];
    raw.push([2 * t * (1 - t) * p1[0] + t * t * p2[0], 2 * t * (1 - t) * p1[1] + t * t * p2[1]]);
  }
  const top = Math.max(...raw.map(([, y]) => y));
  const far = Math.max(...raw.map(([x]) => x));
  const pts = raw.map(([x, y]) => base.clone().addScaledVector(dir, (x / far) * out).add(v(0, Math.max(0.005, (y / top) * high), 0)));
  const pos: number[] = [];
  const side = v(-dir.z, 0, dir.x);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const tan = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const up = side.clone().cross(tan).normalize();
    // narrow at its foot, widest low down, to a point
    const wd = width * Math.min(1, 0.55 + t * 5) * Math.pow(1 - t, 0.8);
    const c = pts[i];
    const l = c.clone().addScaledVector(side, -wd / 2);
    const r = c.clone().addScaledVector(side, wd / 2);
    const m = c.clone().addScaledVector(up, -wd * fold);
    pos.push(l.x, l.y, l.z, m.x, m.y, m.z, r.x, r.y, r.z);
  }
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a0, b0] = [i * 3, (i + 1) * 3];
    idx.push(a0, a0 + 1, b0 + 1, a0, b0 + 1, b0, a0 + 1, a0 + 2, b0 + 2, a0 + 1, b0 + 2, b0 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A plume: fine strands standing out of a stalk's last part (or of a fan of spikes, a
 * miscanthus's), fullest a third of the way down: soft and silky from afar.
 */
function plume(rand: () => number, at: THREE.Vector3, dir: THREE.Vector3, len: number, width: number, branched: boolean, out: number[][]) {
  const axes: { from: THREE.Vector3; dir: THREE.Vector3; len: number; width: number }[] = [];
  if (branched) {
    for (let k = 0; k < 7; k++) {
      const d = dir.clone().add(v((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5)).normalize();
      axes.push({ from: at.clone().addScaledVector(dir, len * 0.1 * rand()), dir: d, len: len * (0.7 + rand() * 0.3), width: width * 0.35 });
    }
  } else axes.push({ from: at, dir, len, width });
  for (const ax of axes) {
    const strands = Math.round(branched ? 26 : 90);
    const side = v(-ax.dir.z, 0, ax.dir.x).normalize();
    for (let i = 0; i < strands; i++) {
      const s = rand();
      const c = ax.from.clone().addScaledVector(ax.dir, s * ax.len);
      const full = Math.sin(Math.PI * Math.pow(s, 0.6));
      const u = rand() * Math.PI * 2;
      const across = side.clone().applyAxisAngle(ax.dir, u);
      const tip = c.clone().addScaledVector(across, ax.width * 0.5 * full * (0.6 + rand() * 0.5)).addScaledVector(ax.dir, ax.width * 0.6);
      const wd = ax.width * 0.07;
      const w2 = ax.dir.clone().cross(across).normalize().multiplyScalar(wd);
      const list = out[Math.floor(rand() * out.length)];
      list.push(c.x - w2.x, c.y - w2.y, c.z - w2.z, c.x + w2.x, c.y + w2.y, c.z + w2.z, tip.x, tip.y, tip.z);
    }
  }
}

/** A grass (or a flax) at its stage of the year: a clump of blades, plumes above from late summer. */
function grass(b: Builder, w: number, d: number, h: number, g: Grass, stage: TreeStage) {
  const rand = random(g.seed + variantOf(b));
  const age = Math.min(1, h / 1.5);
  // in spring the new blades are short and fresh (the old ones cut back)
  const fresh = stage === "budding" && !g.evergreen;
  const colors = g.evergreen || stage === "summer" || stage === "blossom" || stage === "fruit" ? g.green : fresh ? ["#7aa64e", "#8ab45a", "#6e9a46"] : stage === "winter" ? g.winter : g.autumn;
  const plumes = g.plume && ["blossom", "autumn", "falling", "winter"].includes(stage);
  const mats = colors.map((c) => leafMat(c));
  const R = Math.min(w, d) / 2;
  const high = h * g.tall * (fresh ? 0.45 : 1);
  const count = Math.max(8, Math.round(g.count * (0.35 + 0.65 * age)));
  const foot = R * 0.22;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * foot;
    const base = v(Math.cos(a) * r, 0, Math.sin(a) * r);
    // the inner blades stand up, the outer bow out over the rest
    const k = Math.pow(rand(), 0.7);
    const lean = rand() * 0.6 - 0.3;
    const reach = (R - foot) * (0.25 + 0.75 * k);
    const tall = high * (0.55 + 0.45 * (1 - k * 0.6)) * (0.85 + rand() * 0.15);
    const arch = Math.min(1, g.arch * (0.4 + 0.9 * k) * (fresh ? 0.4 : 1));
    b.batch(blade(base, a + lean, tall, reach, arch, g.blade * (0.7 + rand() * 0.5) * (0.6 + 0.4 * age), g.fold, k), mats[i % mats.length]);
  }
  if (!plumes || !g.plume || h < 0.5) return;
  // the plumes on their stalks, a little apart, leaning out
  const p = g.plume;
  const lists: number[][] = p.colors.map(() => []);
  const stalk = mat(g.evergreen ? "#8a8a62" : stage === "winter" ? "#b8a070" : "#7a8a50", { roughness: 0.9 });
  const len = Math.min(p.length, h * 0.35);
  for (let i = 0; i < Math.round(p.stalks * (0.4 + 0.6 * age)); i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * foot * 0.8;
    const base = v(Math.cos(a) * r, 0, Math.sin(a) * r);
    const lean = (0.05 + rand() * 0.18) * (R / Math.max(0.3, h));
    const dir = v(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const top = h * (0.88 + rand() * 0.12) - len;
    const at = base.clone().addScaledVector(dir, top / dir.y);
    limb(b, base, at.clone().addScaledVector(dir, len * 0.6), 0.004, 0.0025, stalk, 4);
    plume(rand, at, dir, len, p.width * (0.8 + rand() * 0.4), !!p.branched, lists);
  }
  for (const [i, list] of lists.entries()) {
    if (!list.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
    geo.computeVertexNormals();
    // lit through: soft and bright even on the shaded side
    b.add(geo, mat(p.colors[i], { side: THREE.DoubleSide, roughness: 1, emissive: p.colors[i], emissiveIntensity: 0.25 }));
  }
}

export const BUILDERS: Record<string, Build> = {
  shrub: (b, w, d, h) => {
    // the stage the scene works out from the date (options.season), or the one chosen
    const chosen = b.options.season as TreeStage | undefined;
    const stage: TreeStage = chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : "summer";
    const species = b.options.species ?? "cherry_laurel";
    if (GRASSES[species]) return grass(b, w, d, h, GRASSES[species], stage);
    broadleafTree(b, w, d, h, BUSHES[species] ?? BUSHES.cherry_laurel, stage);
  },
};
