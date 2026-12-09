// Trees grown from their height, each species with its own crown: a sapling of a metre has
// a few twigs, a 15 m tree four levels of branches. The branches grow towards the crown's
// foliage (clumps on the species' outline), so the wood and the leaves always agree.
// Same frame as ../modern.ts: centred, on y = 0, within the given width, depth and height.
import * as THREE from "three";
import { leafMat, mat, matrix, random, smallLeaf, v } from "../modern";
import type { Build, Builder } from "../modern";
import { barkMat, bbox, clump, limb, trunk } from "./outside";
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import { Cards, leafCards, leafFraction, type CardFruit, type LeafShape } from "./leafcards";
import { palmTrunk } from "./palmbark";
import { drawHeads, type Heads } from "./flowers";

type V = THREE.Vector3;

/** What makes a broadleaf species look like itself. */
export interface Broadleaf {
  seed: number;
  /** The crown's outline from its bottom (0) to its top (1): its radius there, a share of the widest. */
  profile: [number, number][];
  /** The crown's width beside the piece's (a birch stays narrow in a wide box). */
  width: number;
  /** Where a grown tree's crown starts, a share of its height (a sapling's starts lower). */
  clear: number;
  /** The trunk runs on up through the crown, the limbs leaving it one above another. */
  leader?: boolean;
  /** Main limbs. */
  limbs: number;
  /** The trunk's radius per metre of height. */
  stout: number;
  /** How crooked the branches grow (an old oak's, an apple's). */
  crook: number;
  /** How much foliage the crown holds (a ginkgo's is sparse, gaps between its branches). */
  density: number;
  /** How ragged the crown's outline is (an old oak's clumps stand out and in), 0.15 for a neat one. */
  rough?: number;
  bark: "bark" | "bark_birch";
  /** Colours of the foliage clumps (inside to outside) and their leaves, in summer and autumn. */
  body: string[];
  leaves: string[];
  autumnBody: string[];
  autumnLeaves: string[];
  leafSize: number;
  /** The shape of its leaves on the leaf cards. */
  shape: LeafShape;
  /** How long one of its leaves really is (metres): the same on a sapling and an old tree. */
  leaf: number;
  /** Leaves hang at the twigs' ends (a birch, 0.4) or in curtains nearly to the ground (a willow, 1). */
  weep?: number;
  fruit?: { colors: string[]; size: number; long?: number };
  /** Fruit painted among the leaves in season (so a fruiting tree reads as one from afar). */
  cardFruit?: CardFruit;
  /** The fruit hangs on through autumn and after the leaves fall (a persimmon). */
  fruitLate?: boolean;
  /** Keeps its leaves all year (an olive, a holm oak, citrus): no autumn colours, never bare. */
  evergreen?: boolean;
  /** Its bark's colour over the bark texture (a beech's smooth grey, a eucalyptus's pale). */
  barkTint?: string;
  /** A massive, gnarled trunk of several twisting strands grown together (an old olive). */
  gnarled?: boolean;
  /** A bush: this many stems from the ground instead of a trunk (grown at its own scale: 2.5 m is old). */
  stems?: number;
  /** Its young leaves' colours in spring (a red maple's are red), if not the usual fresh green. */
  spring?: { body: string[]; leaves: string[] };
  /** Its blossom in spring: clumps of petals in place of leaves (big goblets on bare wood for a magnolia). */
  blossom?: { body: string[]; leaves: string[]; shape?: LeafShape; greens?: number; greenColors?: string[] };
  /**
   * A bush of long, thin canes all from the ground, leafy along their outer part (a hydrangea, a
   * raspberry): how many on a grown bush, how far they bow over (0 upright, 1 down to half their
   * height), side shoots on each, and whether leaves grow along the whole cane (a raspberry's) or
   * near its end (a hydrangea's).
   */
  canes?: {
    count: number;
    arch: number;
    shoots: number;
    leafy?: number;
    /** The canes' radius (metres) on a grown plant, if thicker than a finger (a bamboo's culms). */
    thick?: number;
    /** Rings at the joints every so far up (a bamboo's). */
    nodes?: boolean;
  };
  /** Big flowers drawn as flowers (a hibiscus's, a hydrangea's heads) at blossom time, among plain leaves; `per` to a clump or cane end. */
  heads?: Heads & { per: number };
  /** How open its foliage is (a hibiscus shows its twigs between few leaves): the share of leaf cards, 1 full. */
  open?: number;
}

/** The broadleaf species (options.species of modern:tree_deciduous), the first the default. */
export const BROADLEAF: Record<string, Broadleaf> = {
  // a broad, flattened dome on a short, stout trunk; crooked limbs reaching far out
  oak: {
    seed: 41,
    profile: [[0, 0.62], [0.2, 0.93], [0.42, 1], [0.68, 0.88], [0.88, 0.55], [1, 0.12]],
    width: 1,
    clear: 0.38,
    limbs: 5,
    stout: 0.024,
    crook: 0.4,
    density: 0.85,
    rough: 0.34,
    bark: "bark",
    body: ["#22421f", "#2f5a2a", "#3f6f36"],
    leaves: ["#3f6b32", "#4c7d3a", "#5b8a43", "#365f2e"],
    autumnBody: ["#5e3519", "#80501f", "#9a6a2b"],
    autumnLeaves: ["#b5782e", "#9a5424", "#c9963d", "#7f4a22", "#a8662a", "#d2a24a", "#6e4a26", "#8f3f1f"],
    leafSize: 0.22,
    shape: "oak",
    leaf: 0.09,
  },
  // dense and round, a little egg-shaped; red and orange in autumn
  maple: {
    seed: 59,
    profile: [[0, 0.5], [0.25, 0.94], [0.5, 1], [0.75, 0.86], [0.92, 0.5], [1, 0.12]],
    width: 0.88,
    clear: 0.27,
    limbs: 4,
    stout: 0.018,
    crook: 0.15,
    density: 1.15,
    bark: "bark",
    body: ["#27502a", "#356433", "#47793f"],
    leaves: ["#4f8a3c", "#5e9a45", "#3f7533", "#6fa64f"],
    autumnBody: ["#7a2318", "#a3361d", "#c4512a"],
    autumnLeaves: ["#d2452a", "#e0682e", "#b8301f", "#e8a03a", "#f2c040", "#c4562a", "#9c2a1e", "#e58a30"],
    leafSize: 0.2,
    shape: "maple",
    leaf: 0.11,
  },
  // a Japanese maple: small, wide and layered on low limbs; finely cut leaves, wine red all
  // summer, scarlet and crimson in autumn
  japanese_maple: {
    seed: 107,
    profile: [[0, 0.75], [0.3, 1], [0.55, 0.95], [0.8, 0.7], [1, 0.25]],
    width: 1,
    clear: 0.12,
    limbs: 5,
    stout: 0.014,
    crook: 0.35,
    density: 0.9,
    rough: 0.3,
    bark: "bark",
    body: ["#3d1014", "#52161b", "#6a1c22"],
    leaves: ["#7a1c22", "#8f2228", "#a32a2e", "#6a171c", "#b33a32", "#5e1418"],
    autumnBody: ["#8c1a1e", "#b0261f", "#c93a24"],
    autumnLeaves: ["#d92a2a", "#e8452e", "#c41e2a", "#f2602e", "#a8182a", "#f0882e", "#e0b040"],
    spring: { body: ["#6a1c22", "#7d2228", "#933036"], leaves: ["#b33a3a", "#c94a44", "#a32a30", "#d8604c"] },
    leafSize: 0.14,
    shape: "palmate",
    leaf: 0.05,
  },
  // a tall egg, widest low down, on a trunk that runs up through it; yellow in autumn
  linden: {
    seed: 67,
    profile: [[0, 0.62], [0.18, 0.96], [0.38, 1], [0.62, 0.78], [0.84, 0.45], [1, 0.06]],
    width: 0.8,
    clear: 0.24,
    leader: true,
    limbs: 8,
    stout: 0.02,
    crook: 0.12,
    density: 1.1,
    bark: "bark",
    body: ["#2a4f26", "#386230", "#4b773d"],
    leaves: ["#4c8538", "#5c9442", "#6ea34f", "#3d6f31"],
    autumnBody: ["#7d6a1e", "#9c8526", "#b8a03a"],
    autumnLeaves: ["#d6b13a", "#c9a032", "#e0c552", "#a8862a", "#e6a838", "#b8862e", "#c9783a", "#8a6a2a"],
    leafSize: 0.18,
    shape: "heart",
    leaf: 0.08,
  },
  // a vase opening upwards, its widest high up; dark red cherries
  cherry: {
    seed: 71,
    profile: [[0, 0.3], [0.3, 0.74], [0.6, 1], [0.82, 0.9], [1, 0.3]],
    width: 0.9,
    clear: 0.3,
    limbs: 4,
    stout: 0.017,
    crook: 0.2,
    density: 0.95,
    rough: 0.2,
    bark: "bark",
    body: ["#2b4f27", "#3a6331", "#4d773f"],
    leaves: ["#4a8238", "#5a9142", "#3c6e30", "#689e4c"],
    autumnBody: ["#7d2a1a", "#a04322", "#b8622e"],
    autumnLeaves: ["#c9452a", "#d9702f", "#e09a3a", "#a8331f", "#e8b84a", "#8c3020", "#d4582a", "#b8862e"],
    leafSize: 0.17,
    shape: "ovate",
    leaf: 0.07,
    fruit: { colors: ["#6e0f1e", "#8f1a2a", "#b0202f"], size: 0.04 },
    // clouds of pink blossom before the leaves
    blossom: { body: ["#e07fa6", "#ea93b6", "#f2a9c6"], leaves: ["#f7a8c7", "#f8afcb", "#f6a2c3"], greens: 0.06 },
  },
  // the wild cherry: taller, an oval crown, clouds of white blossom; red cherries
  cherry_white: {
    seed: 73,
    profile: [[0, 0.45], [0.3, 0.9], [0.55, 1], [0.8, 0.78], [1, 0.2]],
    width: 0.9,
    clear: 0.3,
    limbs: 4,
    stout: 0.017,
    crook: 0.2,
    density: 0.95,
    rough: 0.2,
    bark: "bark",
    body: ["#2b4f27", "#3a6331", "#4d773f"],
    leaves: ["#4a8238", "#5a9142", "#3c6e30", "#689e4c"],
    autumnBody: ["#7d2a1a", "#a04322", "#b8622e"],
    autumnLeaves: ["#c9452a", "#d9702f", "#e09a3a", "#a8331f", "#e8b84a", "#8c3020", "#d4582a", "#b8862e"],
    leafSize: 0.17,
    shape: "ovate",
    leaf: 0.07,
    fruit: { colors: ["#a3141f", "#c21f2a", "#8c1020"], size: 0.04 },
    // clouds of white blossom, a touch of pink in the buds
    blossom: { body: ["#e8e2e0", "#f2eeec", "#faf8f7"], leaves: ["#ffffff", "#fbf4f5", "#f6e4e8", "#fffaf0", "#f1d6dd"], greens: 0.3 },
  },
  // low and wide on a short trunk, crooked branches; apples
  apple: {
    seed: 43,
    profile: [[0, 0.62], [0.3, 1], [0.6, 0.95], [0.85, 0.6], [1, 0.15]],
    width: 1,
    clear: 0.24,
    limbs: 4,
    stout: 0.022,
    crook: 0.45,
    density: 1,
    rough: 0.26,
    bark: "bark",
    body: ["#2a5128", "#3a6a31", "#4b7f3d"],
    leaves: ["#4c7d3a", "#77a356", "#3f7037", "#5d9548"],
    autumnBody: ["#6b5a1e", "#8a7226", "#a3862f"],
    autumnLeaves: ["#c9a03a", "#b5823a", "#9fb34a", "#d9b04a", "#a86a2a", "#c4782e", "#8a5a26", "#d48a3a"],
    leafSize: 0.15,
    shape: "ovate",
    leaf: 0.06,
    fruit: { colors: ["#c8382c", "#d9572e", "#a82a26"], size: 0.045 },
    // white blossom flushed pink, among the first small leaves
    blossom: { body: ["#7d9a52", "#93ad62", "#c9d6b0"], leaves: ["#ffffff", "#f7dfe4", "#efc4cf", "#fbeef1"], greens: 0.7 },
  },
  // a narrow oval on a white trunk running up through it, its twigs hanging at the ends
  birch: {
    seed: 47,
    profile: [[0, 0.4], [0.3, 0.85], [0.55, 1], [0.8, 0.72], [1, 0.08]],
    width: 0.68,
    clear: 0.32,
    leader: true,
    limbs: 8,
    stout: 0.012,
    crook: 0.1,
    density: 0.85,
    bark: "bark_birch",
    body: ["#41702f", "#5a8a3a", "#78a04a"],
    leaves: ["#77a356", "#9fb34a", "#6f9c45", "#8fb556"],
    autumnBody: ["#9a8a2a", "#b8a032", "#ccb444"],
    autumnLeaves: ["#e0c03a", "#d4ad2c", "#ecd35a", "#c49a26", "#e8a830", "#b8862a", "#d68a2e", "#a07a2a"],
    leafSize: 0.12,
    shape: "small",
    leaf: 0.05,
    weep: 0.4,
  },
  // sparse and irregular, upright when young; its fan leaves turn bright yellow
  ginkgo: {
    seed: 83,
    profile: [[0, 0.55], [0.25, 0.92], [0.5, 0.8], [0.75, 0.55], [1, 0.12]],
    width: 0.72,
    clear: 0.22,
    leader: true,
    limbs: 6,
    stout: 0.016,
    crook: 0.25,
    density: 0.6,
    rough: 0.36,
    bark: "bark",
    body: ["#4a7a2e", "#5f8f38", "#76a444"],
    leaves: ["#6f9d3d", "#86b04a", "#5d8c35", "#98bd58"],
    autumnBody: ["#c49a1c", "#d9b02a", "#e6c23c"],
    autumnLeaves: ["#e8c22e", "#f2d54a", "#d9a91f", "#f5e070", "#e0b030", "#c9982a", "#f0c83a"],
    leafSize: 0.16,
    shape: "fan",
    leaf: 0.06,
  },
  // broad and rounded on low, spreading limbs; big goblet flowers on the bare wood in early spring
  magnolia: {
    seed: 101,
    profile: [[0, 0.7], [0.3, 1], [0.6, 0.92], [0.85, 0.6], [1, 0.15]],
    width: 0.95,
    clear: 0.16,
    limbs: 5,
    stout: 0.016,
    crook: 0.3,
    density: 0.9,
    rough: 0.22,
    bark: "bark",
    body: ["#2a4a26", "#365c30", "#46703c"],
    leaves: ["#3f6b32", "#4f7d3a", "#5e8c44", "#365e2e"],
    autumnBody: ["#6b5a24", "#8a742c", "#a08a3a"],
    autumnLeaves: ["#b89a3c", "#a3802e", "#c9b052", "#8c6a28", "#c4882e", "#7a5226", "#d4a848"],
    leafSize: 0.22,
    shape: "ovate",
    leaf: 0.14,
    blossom: { body: ["#b98a9e", "#c99cae", "#d9b3c3"], leaves: ["#fff7fa", "#e2779f", "#cc5a8c", "#ee9cbf"], shape: "magnolia", greens: 0.4 },
  },
  // a broad, dense dome on a smooth grey trunk; small glossy leaves turning copper in autumn
  beech: {
    seed: 113,
    profile: [[0, 0.65], [0.25, 0.96], [0.5, 1], [0.75, 0.86], [0.92, 0.5], [1, 0.12]],
    width: 0.95,
    clear: 0.24,
    limbs: 5,
    stout: 0.02,
    crook: 0.12,
    density: 1.15,
    bark: "bark",
    barkTint: "#a9a7a0",
    body: ["#25461f", "#335a29", "#426d35"],
    leaves: ["#3f6e2e", "#4d7f37", "#5d8f42", "#36622a"],
    autumnBody: ["#6b3a17", "#8a4e1e", "#a3662a"],
    autumnLeaves: ["#b8692a", "#a0521f", "#c98435", "#8a4419", "#d49a45", "#7a3d17"],
    leafSize: 0.14,
    shape: "ovate",
    leaf: 0.08,
  },
  // a great rounded dome on a short trunk, big hand-shaped leaves; white candles of blossom in May
  horse_chestnut: {
    seed: 127,
    profile: [[0, 0.7], [0.25, 0.98], [0.5, 1], [0.75, 0.85], [0.92, 0.5], [1, 0.12]],
    width: 1,
    clear: 0.26,
    limbs: 5,
    stout: 0.024,
    crook: 0.2,
    density: 1.1,
    rough: 0.2,
    bark: "bark",
    body: ["#26481f", "#34592a", "#456c37"],
    leaves: ["#3d6c2c", "#4b7c35", "#5a8b40", "#345f27"],
    autumnBody: ["#6b4a1c", "#8a5f24", "#a6782e"],
    autumnLeaves: ["#b8862f", "#9c6526", "#c99a3c", "#8a4f1f", "#d4ae4a", "#7a5420"],
    leafSize: 0.2,
    shape: "compound",
    leaf: 0.22,
    blossom: { body: ["#3a6a2c", "#4a7a36", "#6a9050"], leaves: ["#ffffff", "#fbf3ea", "#f6e6e6", "#fff8f0"], greens: 0.9, shape: "candle", greenColors: ["#3d6c2c", "#4b7c35", "#345f27"] },
  },
  // a small upright tree, feathered leaves; white flowers in May, clusters of red berries from August
  rowan: {
    seed: 131,
    profile: [[0, 0.5], [0.3, 0.92], [0.55, 1], [0.8, 0.75], [1, 0.15]],
    width: 0.8,
    clear: 0.28,
    limbs: 4,
    stout: 0.016,
    crook: 0.15,
    density: 0.9,
    bark: "bark",
    barkTint: "#a59f95",
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4a7d36", "#5a8d41", "#3f6f30", "#68994b"],
    autumnBody: ["#8a2e1a", "#a8431f", "#c25e28"],
    autumnLeaves: ["#d0482a", "#e06a2e", "#b8301f", "#e89a3a", "#c4782e", "#a83a22"],
    leafSize: 0.14,
    shape: "pinnate",
    leaf: 0.2,
    blossom: { body: ["#3a6a2c", "#4a7a36", "#6a9050"], leaves: ["#fffaf0", "#f8f2e4", "#fffdf6"], greens: 0.8 },
    cardFruit: { colors: ["#e0301c", "#f0461e", "#c8241a"], size: 0.075, share: 0.3, cluster: 12 },
  },
  // a Lombardy poplar: a tall, narrow column; small leaves turning gold
  poplar: {
    seed: 137,
    profile: [[0, 0.55], [0.2, 0.95], [0.45, 1], [0.75, 0.8], [0.95, 0.35], [1, 0.08]],
    width: 0.32,
    clear: 0.06,
    leader: true,
    limbs: 10,
    stout: 0.016,
    crook: 0.05,
    density: 2.2,
    bark: "bark",
    barkTint: "#9a958a",
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4c8038", "#5c9042", "#3f7031", "#6a9e4c"],
    autumnBody: ["#9a8226", "#b89a2e", "#ccb040"],
    autumnLeaves: ["#e0bc36", "#d4a82a", "#ecd056", "#c49624", "#e8a830"],
    leafSize: 0.1,
    shape: "heart",
    leaf: 0.06,
  },
  // gnarled and low, an open, irregular crown of narrow silvery leaves; olives in autumn
  olive: {
    seed: 139,
    profile: [[0, 0.75], [0.3, 1], [0.6, 0.92], [0.85, 0.6], [1, 0.18]],
    width: 1,
    clear: 0.32,
    limbs: 4,
    stout: 0.06,
    crook: 0.55,
    density: 0.85,
    rough: 0.32,
    evergreen: true,
    gnarled: true,
    bark: "bark",
    barkTint: "#cfc8bb",
    body: ["#3d4a35", "#4f5c45", "#647156"],
    leaves: ["#6f7c5c", "#8a967a", "#5d6a4c", "#a3ad95", "#7a8668"],
    autumnBody: ["#3d4a35", "#4f5c45", "#647156"],
    autumnLeaves: ["#6f7c5c", "#8a967a", "#5d6a4c", "#a3ad95"],
    leafSize: 0.1,
    shape: "lance",
    leaf: 0.06,
    cardFruit: { colors: ["#2f2a35", "#3d3548", "#5a6b2e", "#4a2f3a"], size: 0.09, share: 0.3, cluster: 3, long: 1.3 },
  },
  // the holm oak: a dense, dark, evergreen dome of small leathery leaves
  holm_oak: {
    seed: 149,
    profile: [[0, 0.7], [0.25, 0.97], [0.5, 1], [0.78, 0.82], [0.93, 0.45], [1, 0.1]],
    width: 0.95,
    clear: 0.22,
    limbs: 5,
    stout: 0.024,
    crook: 0.3,
    density: 1.2,
    rough: 0.18,
    evergreen: true,
    bark: "bark",
    barkTint: "#6e655c",
    body: ["#1d3319", "#28401f", "#344f29"],
    leaves: ["#2f4a26", "#3b5a2f", "#475f36", "#55703f"],
    autumnBody: ["#1d3319", "#28401f", "#344f29"],
    autumnLeaves: ["#2f4a26", "#3b5a2f", "#475f36"],
    leafSize: 0.08,
    shape: "ovate",
    leaf: 0.05,
  },
  // a lemon tree: small, dense and evergreen, glossy leaves; white blossom in spring, lemons in winter
  lemon: {
    seed: 151,
    profile: [[0, 0.65], [0.3, 1], [0.6, 0.95], [0.85, 0.6], [1, 0.15]],
    width: 0.95,
    clear: 0.22,
    limbs: 4,
    stout: 0.02,
    crook: 0.2,
    density: 1.1,
    evergreen: true,
    bark: "bark",
    barkTint: "#8a8070",
    body: ["#1f3d1c", "#2a4d24", "#365e2d"],
    leaves: ["#2f5a28", "#3c6a31", "#4a7a3a", "#28502a"],
    autumnBody: ["#1f3d1c", "#2a4d24", "#365e2d"],
    autumnLeaves: ["#2f5a28", "#3c6a31", "#4a7a3a"],
    leafSize: 0.1,
    shape: "ovate",
    leaf: 0.08,
    blossom: { body: ["#2a4d24", "#365e2d", "#4a7a3a"], leaves: ["#ffffff", "#fffaf2", "#f8f0f4"], greens: 0.85 },
    fruit: { colors: ["#f2d22e", "#e8c41f", "#f7dc45"], size: 0.04, long: 1.25 },
    cardFruit: { colors: ["#f2d22e", "#e8c41f", "#f7dc45"], size: 0.26, share: 0.12, long: 1.25 },
  },
  // an orange tree: like the lemon, rounder, oranges in winter
  orange: {
    seed: 157,
    profile: [[0, 0.6], [0.3, 0.98], [0.55, 1], [0.82, 0.7], [1, 0.18]],
    width: 0.95,
    clear: 0.22,
    limbs: 4,
    stout: 0.02,
    crook: 0.15,
    density: 1.15,
    evergreen: true,
    bark: "bark",
    barkTint: "#8a8070",
    body: ["#1f3d1c", "#2a4d24", "#365e2d"],
    leaves: ["#2f5a28", "#3c6a31", "#4a7a3a", "#28502a"],
    autumnBody: ["#1f3d1c", "#2a4d24", "#365e2d"],
    autumnLeaves: ["#2f5a28", "#3c6a31", "#4a7a3a"],
    leafSize: 0.1,
    shape: "ovate",
    leaf: 0.09,
    blossom: { body: ["#2a4d24", "#365e2d", "#4a7a3a"], leaves: ["#ffffff", "#fffaf2", "#f8f0f4"], greens: 0.85 },
    fruit: { colors: ["#ee8a1e", "#f29a24", "#e07a18"], size: 0.045 },
    cardFruit: { colors: ["#ee8a1e", "#f29a24", "#e07a18"], size: 0.28, share: 0.12 },
  },
  // a fig: low and wide on a smooth grey trunk, big lobed leaves; figs in late summer
  fig: {
    seed: 163,
    profile: [[0, 0.75], [0.3, 1], [0.6, 0.92], [0.85, 0.55], [1, 0.15]],
    width: 1,
    clear: 0.18,
    limbs: 5,
    stout: 0.022,
    crook: 0.35,
    density: 0.85,
    rough: 0.25,
    bark: "bark",
    barkTint: "#a6a29a",
    body: ["#2c5228", "#3a6532", "#4b783f"],
    leaves: ["#3f7234", "#4f843d", "#5e9447", "#36652d"],
    autumnBody: ["#7d6a24", "#9a822c", "#b29a3a"],
    autumnLeaves: ["#c9a83a", "#b8922e", "#d6bc52", "#a07a28"],
    leafSize: 0.22,
    shape: "maple",
    leaf: 0.18,
    fruit: { colors: ["#5a2f4a", "#6e3a58", "#4a6a2e"], size: 0.03, long: 1.2 },
    cardFruit: { colors: ["#5a2f4a", "#6e3a58", "#7a4a64", "#4a6a2e"], size: 0.12, share: 0.2, long: 1.2 },
  },
  // a persimmon (kaki): an upright oval, glossy leaves turning flame red; its orange fruit hangs on after them
  persimmon: {
    seed: 167,
    profile: [[0, 0.5], [0.3, 0.92], [0.55, 1], [0.8, 0.78], [1, 0.18]],
    width: 0.85,
    clear: 0.24,
    limbs: 4,
    stout: 0.02,
    crook: 0.25,
    density: 0.95,
    bark: "bark",
    barkTint: "#6a5c50",
    body: ["#25481f", "#335b29", "#436e36"],
    leaves: ["#3d6e2e", "#4c7f37", "#5b8f42", "#346228"],
    autumnBody: ["#8a2a18", "#a8401c", "#c45a24"],
    autumnLeaves: ["#d84a24", "#e8682a", "#c43a1e", "#f08a30", "#b83020", "#e0a03a"],
    leafSize: 0.14,
    shape: "ovate",
    leaf: 0.12,
    fruit: { colors: ["#f07a18", "#e86a14", "#f58c22"], size: 0.04 },
    cardFruit: { colors: ["#f07a18", "#e86a14", "#f58c22"], size: 0.16, share: 0.25 },
    fruitLate: true,
  },
  // a crape myrtle: several smooth, mottled stems, a small crown; clouds of pink blossom in late summer
  crape_myrtle: {
    seed: 173,
    profile: [[0, 0.55], [0.3, 0.95], [0.6, 1], [0.85, 0.7], [1, 0.2]],
    width: 0.9,
    clear: 0.2,
    limbs: 6,
    stout: 0.014,
    crook: 0.3,
    density: 0.95,
    bark: "bark_birch",
    barkTint: "#c8a888",
    body: ["#2a4d26", "#386030", "#4a733d"],
    leaves: ["#3f7033", "#4f803c", "#5e9046", "#36622c"],
    autumnBody: ["#8a2e1a", "#a8461f", "#c26228"],
    autumnLeaves: ["#d44a2a", "#e06a2e", "#c8302a", "#e89a3a"],
    leafSize: 0.1,
    shape: "ovate",
    leaf: 0.06,
    blossom: { body: ["#c84a8a", "#d8649c", "#e47eb0"], leaves: ["#e04a92", "#ea66a4", "#f080b6", "#d83c86"], greens: 0.2 },
  },
  // a pear: upright, tapering; white blossom among the first leaves, pears in late summer
  pear: {
    seed: 179,
    profile: [[0, 0.5], [0.25, 0.85], [0.5, 1], [0.75, 0.8], [0.92, 0.45], [1, 0.12]],
    width: 0.8,
    clear: 0.24,
    limbs: 5,
    stout: 0.02,
    crook: 0.3,
    density: 0.95,
    bark: "bark",
    body: ["#2a5128", "#3a6a31", "#4b7f3d"],
    leaves: ["#3f7037", "#4c7d3a", "#5d9548", "#36652e"],
    autumnBody: ["#8a3a1a", "#a8521f", "#c26a28"],
    autumnLeaves: ["#d0622a", "#c8442a", "#e0942e", "#b8302a", "#d4b03a"],
    leafSize: 0.13,
    shape: "ovate",
    leaf: 0.07,
    blossom: { body: ["#7d9a52", "#93ad62", "#c9d6b0"], leaves: ["#ffffff", "#fbf6f0", "#f6eef0"], greens: 0.55 },
    fruit: { colors: ["#c8c246", "#b5b03a", "#d6c258"], size: 0.04, long: 1.35 },
    cardFruit: { colors: ["#c8c246", "#b5b03a", "#d6c258"], size: 0.16, share: 0.22, long: 1.35 },
  },
  // a jacaranda: a broad umbrella of fine, feathered leaves; a haze of violet blossom
  jacaranda: {
    seed: 181,
    profile: [[0, 0.45], [0.35, 0.92], [0.65, 1], [0.88, 0.8], [1, 0.35]],
    width: 1,
    clear: 0.3,
    limbs: 5,
    stout: 0.018,
    crook: 0.35,
    density: 0.85,
    rough: 0.25,
    bark: "bark",
    barkTint: "#7a7068",
    body: ["#2f5428", "#3d6632", "#4e7a3e"],
    leaves: ["#4a7d36", "#5a8d41", "#6a9d4c", "#3f6f30"],
    autumnBody: ["#6b7a28", "#8a9430", "#a6aa40"],
    autumnLeaves: ["#a8aa40", "#c4b84a", "#8a9030"],
    leafSize: 0.1,
    shape: "pinnate",
    leaf: 0.12,
    blossom: { body: ["#6a5ab8", "#7a6ac6", "#8a7ad2"], leaves: ["#8a78d8", "#9c8ae0", "#7a68cc", "#ac9ce8"], greens: 0.15 },
  },
  // a eucalyptus: tall and open, hanging blue-grey leaves, pale bark peeling in strips
  eucalyptus: {
    seed: 191,
    profile: [[0, 0.45], [0.3, 0.9], [0.55, 1], [0.8, 0.75], [1, 0.25]],
    width: 0.75,
    clear: 0.38,
    leader: true,
    limbs: 6,
    stout: 0.018,
    crook: 0.35,
    density: 0.75,
    rough: 0.35,
    evergreen: true,
    bark: "bark_birch",
    barkTint: "#d8ccb4",
    body: ["#3e5248", "#4d6358", "#5f7569"],
    leaves: ["#6b8478", "#7d968a", "#5a7266", "#90a89c"],
    autumnBody: ["#3e5248", "#4d6358", "#5f7569"],
    autumnLeaves: ["#6b8478", "#7d968a", "#5a7266"],
    leafSize: 0.12,
    shape: "lance",
    leaf: 0.11,
    weep: 0.4,
  },
  // a weeping dome: curtains of thin hanging twigs nearly down to the ground
  willow: {
    seed: 97,
    profile: [[0, 0.82], [0.3, 1], [0.6, 0.95], [0.85, 0.68], [1, 0.22]],
    width: 1,
    clear: 0.42,
    limbs: 5,
    stout: 0.024,
    crook: 0.3,
    density: 1,
    bark: "bark",
    body: ["#5a7a2a", "#6f8f34", "#88a640"],
    leaves: ["#8aa944", "#9fb34a", "#7a9a3c", "#b1c25a"],
    autumnBody: ["#8a8028", "#a39632", "#b8aa40"],
    autumnLeaves: ["#c9b04a", "#b39a3a", "#d6c25a", "#e0a83a", "#c4782e", "#9a8a30", "#ddb84a", "#a86a2a"],
    leafSize: 0.12,
    shape: "lance",
    leaf: 0.09,
    weep: 1,
  },
};

/** The seed's offset for the tree's variant (options.variant 1–9; 1 is the tree as first drawn). */
export const variantOf = (b: Builder) => (Math.max(1, Math.min(9, Number(b.options.variant) || 1)) - 1) * 7919;

const tinted = new Map<string, THREE.Material>();
/** A bark in another colour (its texture's pattern kept): a beech's grey, a eucalyptus's pale. */
function tintedBark(id: "bark" | "bark_birch", tint: string): THREE.Material {
  const key = `${id}|${tint}`;
  let m = tinted.get(key);
  if (!m) {
    const base = barkMat(id) as THREE.MeshStandardMaterial;
    m = base.map ? new THREE.MeshStandardMaterial({ map: base.map, color: tint, roughness: 1 }) : mat(tint, { roughness: 1 });
    tinted.set(key, m);
  }
  return m;
}

/** The outline's radius at t (0 bottom … 1 top), between its points. */
function outline(profile: [number, number][], t: number): number {
  const c = Math.max(0, Math.min(1, t));
  for (let i = 1; i < profile.length; i++) {
    const [t1, r1] = profile[i];
    if (c <= t1) {
      const [t0, r0] = profile[i - 1];
      return r0 + ((r1 - r0) * (c - t0)) / Math.max(1e-6, t1 - t0);
    }
  }
  return profile[profile.length - 1][1];
}

/** How grown a tree of height h is: 0 for a sapling of a metre, 1 from 15 m. */
const ageOf = (h: number) => Math.max(0, Math.min(1, (h - 1) / 14));

/**
 * A bush's canes: long and thin from its middle on the ground, rising and bowing over towards
 * its rim, a few side shoots on each. Each cane's (and shoot's) leaves become small clumps along
 * it (into `leaves`), its ends where flowers and bare twigs go (into `ends`).
 */
function canes(
  b: Builder,
  rand: () => number,
  sp: Broadleaf,
  c: NonNullable<Broadleaf["canes"]>,
  g: { rx: number; rz: number; rm: number; h: number; age: number },
  bark: THREE.Material,
  leaves: { p: V; s: number }[],
  ends: { at: V; dir: V }[],
) {
  const { rx, rz, rm, h, age } = g;
  const count = Math.max(3, Math.round(c.count * (0.4 + 0.6 * age)));
  // the leaf clumps along a cane: a little more than a leaf across, about as far apart
  const s = Math.max(0.05, Math.min(0.16, sp.leaf * 1.3)) * (0.75 + 0.25 * age);
  const phase = rand() * 6;
  const along = (curve: THREE.Curve<V>, from: number, len: number) => {
    const steps = Math.max(1, Math.round((len * (1 - from)) / (s * 1.25)));
    for (let i = 0; i <= steps; i++) {
      const t = from + ((1 - from) * i) / steps;
      // fewer, smaller leaves low on the cane; the most towards its end
      // (an open plant, a bamboo, has fewer sprays along its canes)
      if (rand() > (0.7 + 0.3 * t) * Math.sqrt(sp.open ?? 1)) continue;
      // evenly along its length (a cane rises fast at first: by its parameter, the low part would go bare)
      leaves.push({ p: curve.getPointAt(t).add(v((rand() - 0.5) * s * 0.4, (rand() - 0.5) * s * 0.4, (rand() - 0.5) * s * 0.4)), s: s * (0.7 + 0.5 * t) * (0.85 + rand() * 0.3) });
    }
  };
  for (let i = 0; i < count; i++) {
    const a = phase + i * 2.39996 + (rand() - 0.5) * 0.5;
    // the outer canes reach the rim and bow most, the inner stand straighter
    const reach = 0.35 + Math.sqrt(rand()) * 0.6;
    const tall = Math.min(1, (0.62 + rand() * 0.38) * (1.1 - reach * 0.25));
    const arch = c.arch * reach * (0.6 + rand() * 0.6);
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    // spread over a patch of ground, not out of one stump
    const foot = v(ox * rm * 0.4 * Math.sqrt(rand()), 0, oz * rm * 0.4 * Math.sqrt(rand()));
    const top = h * tall;
    // leaning out from the ground already, curving up and over
    const mid = v(ox * rx * reach * 0.55, Math.min(h * 0.98, top * (0.8 + 0.4 * arch)), oz * rz * reach * 0.55);
    const end = v(ox * rx * reach * 0.92, Math.max(h * 0.12, top * (1 - 0.5 * arch)), oz * rz * reach * 0.92);
    // a little crooked: the control point nudged sideways
    mid.add(v(-oz * rm * 0.08 * (rand() - 0.5), 0, ox * rm * 0.08 * (rand() - 0.5)));
    const curve = new THREE.QuadraticBezierCurve3(foot, mid, end);
    const len = curve.getLength();
    // thin as a finger at most, however big the bush
    const r = (c.thick ? Math.max(0.005, c.thick * age) : Math.max(0.0035, Math.min(0.009, 0.005 * h))) * (0.75 + rand() * 0.5);
    const pts = curve.getPoints(8);
    const taper = c.thick ? 0.4 : 0.65;
    for (let k = 0; k < 8; k++) limb(b, pts[k], pts[k + 1], r * (1 - (k / 8) * taper), r * (1 - ((k + 1) / 8) * taper), bark, c.thick ? 7 : 5);
    // a bamboo's joints: a slightly thicker ring every so often up the culm
    if (c.nodes)
      for (let t = 0.1 + rand() * 0.05; t < 0.95; t += 0.24 / len + 0.04) {
        const p = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        limb(b, p.clone().addScaledVector(tan, -0.006), p.clone().addScaledVector(tan, 0.006), r * (1 - t * taper) * 1.18, r * (1 - t * taper) * 1.18, bark, 7);
      }
    along(curve, 1 - (c.leafy ?? 0.65), len);
    ends.push({ at: end, dir: curve.getTangent(1) });
    // side shoots from the upper part, out and up, ending in leaves (and flowers)
    const shoots = Math.round(c.shoots * (0.5 + 0.5 * age) * (0.6 + rand() * 0.8));
    for (let q = 0; q < shoots; q++) {
      const t = 0.45 + rand() * 0.4;
      const at = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const side = v(-tan.z, 0, tan.x).normalize().multiplyScalar(rand() < 0.5 ? -1 : 1);
      const dir = tan.clone().multiplyScalar(0.6).add(side).add(v(0, 0.55, 0)).normalize();
      const l = len * (0.12 + rand() * 0.14);
      const tip = at.clone().addScaledVector(dir, l);
      tip.x = Math.max(-rx, Math.min(rx, tip.x));
      tip.z = Math.max(-rz, Math.min(rz, tip.z));
      tip.y = Math.min(h - s * 0.6, tip.y);
      const shoot = new THREE.LineCurve3(at, tip);
      limb(b, at, tip, r * 0.5, r * 0.3, bark, 4);
      along(shoot, 0.25, l);
      ends.push({ at: tip, dir });
    }
  }
}

/** A broadleaf tree of species sp, h tall, its crown filling w × d, as it looks at a stage of its year. */
export function broadleafTree(b: Builder, w: number, d: number, h: number, sp: Broadleaf, stage: TreeStage = "summer") {
  const rand = random(sp.seed + variantOf(b));
  // a bush is grown at 2.5 m; a tree at 15 m
  const age = sp.stems ? Math.min(1, h / 2.5) : ageOf(h);
  // a young tree is slimmer and starts its crown lower
  const slim = sp.width * (0.75 + 0.25 * age);
  const rx = (w / 2) * slim;
  const rz = (d / 2) * slim;
  const rm = Math.min(rx, rz);
  const base = h * sp.clear * (0.75 + 0.25 * age);
  const span = h - base;
  const r0 = Math.max(sp.stems ? 0.006 : 0.012, sp.stout * h);
  const levels = sp.stems ? (h < 0.6 ? 1 : h < 1.5 ? 2 : 3) : h < 1.6 ? 1 : h < 3.5 ? 2 : h < 8 ? 3 : 4;
  // an evergreen keeps its leaves: never bare, turning or budding
  if (sp.evergreen && stage !== "blossom" && stage !== "fruit") stage = "summer";
  // the stage's colours and how much of the foliage there is
  const turned = stage === "autumn" || stage === "falling";
  const blossom = stage === "blossom" && sp.blossom ? sp.blossom : undefined;
  // big flowers among the summer's leaves (a hibiscus): the leaves stay green
  const flowering = stage === "blossom" && sp.heads ? sp.heads : undefined;
  const fresh = stage === "budding" || (stage === "blossom" && !sp.blossom && !flowering);
  const body = blossom ? blossom.body : turned ? sp.autumnBody : fresh ? (sp.spring?.body ?? ["#5f8f38", "#76a444", "#8fbf55"]) : sp.body;
  const leaves = blossom ? blossom.leaves : turned ? sp.autumnLeaves : fresh ? (sp.spring?.leaves ?? ["#9cc95a", "#b5d66e", "#86b84c", "#a8cf62"]) : sp.leaves;
  const grown = stage === "winter" ? 0 : fresh ? 0.6 : stage === "falling" ? 0.62 : 1;
  const bark = sp.barkTint ? tintedBark(sp.bark, sp.barkTint) : barkMat(sp.bark);
  const crownBark = bark;
  const twig = mat(sp.bark === "bark_birch" ? "#4a3f38" : "#5e4635", { roughness: 1 });

  // the foliage: clumps on the outline (a golden-angle spiral down the crown), as many as the tree's age gives
  // distinct clumps with gaps between them where the branches show: a quarter of the crown's radius each
  const n = sp.stems ? Math.max(6, Math.round((10 + 22 * age) * sp.density)) : h < 1.6 ? 3 : Math.max(4, Math.round((10 + 22 * age) * sp.density));
  const cs = Math.max(0.06, rm * (n <= 3 ? 0.34 : 0.25 + 0.08 * (1 - age)));
  type Tip = { p: V; s: number };
  const outer: Tip[] = [];
  const phase = rand() * 6;
  for (let i = 0; i < n; i++) {
    const t = 1 - (i + 0.5) / n;
    const a = phase + i * 2.39996 + (rand() - 0.5) * 0.3;
    const s = cs * (0.65 + rand() * 0.55);
    const rough = sp.rough ?? 0.16;
    const k = outline(sp.profile, t) * (1 - rough + rand() * rough);
    const y = Math.min(h - s * 0.85, Math.max(base + s * 0.6, base + t * span));
    outer.push({ p: v(Math.cos(a) * Math.max(0, rx * k - s * 0.35), y, Math.sin(a) * Math.max(0, rz * k - s * 0.35)), s });
  }

  // a branch from a to c, a little crooked if the species grows that way
  const knuckle = (p: V, r: number, m: THREE.Material) => r > 0.004 && b.batch(new THREE.IcosahedronGeometry(r, 1), m, matrix(p.x, p.y, p.z));
  const seg = (a: V, c: V, ra: number, rc: number) => {
    const m = ra > 0.03 ? crownBark : twig;
    const s = ra > 0.1 ? 8 : ra > 0.03 ? 6 : 4;
    knuckle(a, ra * 1.02, m);
    const len = a.distanceTo(c);
    if (sp.crook > 0 && len > 0.4) {
      const mid = a.clone().lerp(c, 0.5).add(v((rand() - 0.5) * len * sp.crook * 0.5, (rand() - 0.3) * len * sp.crook * 0.3, (rand() - 0.5) * len * sp.crook * 0.5));
      const rm2 = (ra + rc) / 2;
      limb(b, a, mid, ra, rm2, m, s);
      knuckle(mid, rm2 * 1.02, m);
      limb(b, mid, c, rm2, rc, m, s);
    } else limb(b, a, c, ra, rc, m, s);
  };
  // branches towards groups of clumps, splitting by direction until each reaches its clump
  const joints: V[] = [];
  const ends: { at: V; dir: V }[] = [];
  // where big flowers open: cane ends, or the outside of the clumps
  const blooms: { p: V; out: V }[] = [];
  const branch = (from: V, r: number, group: Tip[], level: number) => {
    if (level >= levels || group.length === 1) {
      for (const t of group) {
        const at = from.clone().lerp(t.p, 0.85);
        seg(from, at, r, Math.max(0.006, r * 0.5));
        ends.push({ at, dir: at.clone().sub(from).normalize() });
      }
      return;
    }
    const k = Math.min(group.length, level === 0 ? sp.limbs : rand() < 0.4 ? 3 : 2);
    const turn = rand() * Math.PI * 2;
    const az = (t: Tip) => (Math.atan2(t.p.z - from.z, t.p.x - from.x) + turn + Math.PI * 4) % (Math.PI * 2);
    const sorted = [...group].sort((p, q) => az(p) - az(q));
    for (let i = 0; i < k; i++) {
      const sub = sorted.slice(Math.floor((i * sorted.length) / k), Math.floor(((i + 1) * sorted.length) / k));
      if (!sub.length) continue;
      const c = sub.reduce((s, t) => s.add(t.p), v(0, 0, 0)).multiplyScalar(1 / sub.length);
      const joint = from.clone().lerp(c, 0.4 + rand() * 0.15);
      joint.y = Math.max(joint.y, from.y + 0.02);
      seg(from, joint, r, r * 0.78);
      joints.push(joint);
      branch(joint, r * 0.62, sub, level + 1);
    }
  };

  if (sp.canes) {
    // canes from the ground: the leaves along them in place of the outline's clumps
    outer.length = 0;
    // (a bamboo's culms are smooth and green, not bark)
    canes(b, rand, sp, sp.canes, { rx, rz, rm, h, age }, sp.canes.nodes ? mat(sp.barkTint ?? "#8aa040", { roughness: 0.55 }) : bark, outer, ends);
  } else if (sp.stems) {
    // a bush: stems from the ground, each to the clumps on its side, branching on the way
    const k = Math.min(outer.length, Math.max(2, Math.round(sp.stems * (0.5 + 0.5 * age))));
    const turn = rand() * Math.PI * 2;
    const az = (t: Tip) => (Math.atan2(t.p.z, t.p.x) + turn + Math.PI * 4) % (Math.PI * 2);
    const sorted = [...outer].sort((p, q) => az(p) - az(q));
    for (let i = 0; i < k; i++) {
      const group = sorted.slice(Math.floor((i * sorted.length) / k), Math.floor(((i + 1) * sorted.length) / k));
      if (!group.length) continue;
      const c = group.reduce((s2, t) => s2.add(t.p), v(0, 0, 0)).multiplyScalar(1 / group.length);
      const foot = v(c.x, 0, c.z).normalize().multiplyScalar(r0 * 3 * rand());
      branch(foot, r0, group, levels > 1 ? 1 : 0);
    }
  } else if (sp.leader && levels > 1) {
    // the trunk on up through the crown; limbs from it in tiers, each to the clumps beside it
    const topY = h - cs * 0.6;
    trunk(b, r0, Math.max(0.006, r0 * 0.18), topY, bark, h > 4 ? 1.5 : 1.15);
    const bands = Math.max(1, Math.ceil(sp.limbs / 2));
    const byY = [...outer].sort((p, q) => p.p.y - q.p.y);
    for (let i = 0; i < bands; i++) {
      const band = byY.slice(Math.floor((i * byY.length) / bands), Math.floor(((i + 1) * byY.length) / bands));
      const turn = i * 2.4;
      const sides = [0, 1].map((s) => band.filter((t) => (Math.atan2(t.p.z, t.p.x) + turn + Math.PI * 4) % (Math.PI * 2) < Math.PI === (s === 0)));
      for (const side of sides) {
        if (!side.length) continue;
        const cy = side.reduce((s, t) => s + t.p.y, 0) / side.length;
        const y = Math.max(base * 0.9, Math.min(h * 0.85, cy - rm * 0.35));
        const rr = Math.max(0.008, r0 * (1 - (0.8 * y) / h) * 0.5);
        branch(v(0, y, 0), rr, side, 1);
      }
    }
  } else {
    // a trunk up into the crown, forking there
    const fork = base + span * (levels > 1 ? 0.1 : 0.05);
    if (sp.gnarled && h > 1.5) {
      // strands twisting round each other up to the fork, each bulging its own way, a wide foot
      const strands = 3;
      for (let k = 0; k < strands; k++) {
        const a0 = (k / strands) * Math.PI * 2 + rand() * 0.5;
        const pts: V[] = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          const a = a0 + t * (1.4 + rand() * 0.4);
          const r = r0 * (0.55 - 0.25 * t) * (0.85 + rand() * 0.3);
          pts.push(v(Math.cos(a) * r, t * fork, Math.sin(a) * r));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        for (let i = 0; i < 8; i++) {
          const [t0, t1] = [i / 8, (i + 1) / 8];
          const ra = r0 * 0.55 * (1 - 0.35 * t0) * (1 + 0.6 * Math.pow(1 - t0, 4));
          const rb = r0 * 0.55 * (1 - 0.35 * t1) * (1 + 0.6 * Math.pow(1 - t1, 4));
          limb(b, curve.getPoint(t0), curve.getPoint(t1), ra, rb, bark, 8);
          b.batch(new THREE.IcosahedronGeometry(rb, 1), bark, matrix(curve.getPoint(t1).x, curve.getPoint(t1).y, curve.getPoint(t1).z));
        }
      }
    } else trunk(b, r0, r0 * 0.72, fork, bark, h > 4 ? 1.6 : 1.15);
    branch(v(0, fork, 0), r0 * 0.62, outer, 0);
  }

  // the crown's inside: darker clumps on the inner joints, so it doesn't look hollow
  // leaves large beside their clump, so they stand out of it and the crown reads as leaves, not lumps
  const leafSize = Math.min(cs * 0.6, Math.max(sp.leafSize * 0.8, cs * 0.36));
  const detail = 1;
  const innerAt: V[] = [];
  if (age > 0.15 && grown > 0) {
    const inner = joints.filter((j) => j.y > base + span * 0.15).filter((_, i) => i % 2 === 0).slice(0, Math.round(n * 0.4 * sp.density));
    for (const j of inner.filter((_, i) => stage !== "falling" || i % 2 === 0)) innerAt.push(j);
  }
  const perClump = Math.round((64 + 46 * age) * (blossom ? 1.3 : grown < 1 ? 0.6 : 1) * (sp.open ?? 1));
  // leaf cards (in a browser): the leaves painted on squares, many of them round a dark core
  // (a very open plant's sprays carry few leaves: a bamboo's, airy)
  const sparse = grown < 1 || (sp.open ?? 1) < 0.4;
  const ripe = sp.cardFruit && (stage === "fruit" || (sp.fruitLate && (stage === "autumn" || stage === "falling")));
  const cardMat = grown > 0 ? (blossom ? leafCards(blossom.shape ?? "blossom", blossom.leaves.slice(0, 5), false, blossom.greenColors ?? ["#7fae48", "#94bf55", "#6f9e3e"], blossom.greens ?? 0.2) : leafCards(sp.shape, leaves, sparse, [], 0.3, 0, ripe ? sp.cardFruit : undefined)) : null;
  // blossom lit softly (light shines through petals), leaves a little less
  const cards = new Cards(blossom ? 1.4 : 0.5);
  // (along canes a card is a sprig of a few leaves, no bigger than the clumps it makes up)
  // a bush's leaves drawn finer than life: seen from afar, real-sized ones on a small plant read as patches
  const fine = sp.stems || sp.canes ? 0.6 : 1;
  const card = fine * Math.min(sp.leaf / leafFraction(blossom?.shape ?? (blossom ? "blossom" : sp.shape)), sp.canes ? 2.4 * Math.max(0.05, Math.min(0.16, sp.leaf * 1.3)) : Infinity);
  const want = (s: number, ry: number) => (2.75 * 4 * Math.PI * s * ((s + ry) / 2)) / (card * card) * (blossom ? 1.6 : sparse ? 0.8 : 1) * (sp.open ?? 1);
  // within the piece's triangle budget: thinned evenly where a big tree would ask for more
  const asked = outer.reduce((t, c) => t + want(c.s * grown, c.s * 0.85 * grown), 0) * (1 + 0.4 * sp.density) * (sp.weep === 1 ? 2 : 1);
  const thin = Math.min(1, 13000 / Math.max(1, asked));
  const cardsFor = (s: number, ry: number) => Math.max(sp.canes ? 2 : 8, Math.round(want(s, ry) * thin));
  const foliage = (x: number, y: number, z: number, s: number, ry: number, color: string, count: number, hang = false) => {
    // (the clumps along canes are small: fewer leaves in each)
    if (!cardMat) return clump(b, rand, x, y, z, s, ry, s, color, leaves, sp.canes ? Math.max(4, Math.round(count * Math.min(1, (s / cs) ** 2))) : count, leafSize, detail);
    const centre = v(x, y, z);
    // fine twigs from the clump's middle out towards its edge, seen through the gaps
    if (!hang && grown > 0 && !sp.canes) {
      for (let q = 0; q < 4; q++) {
        const u = rand() * Math.PI * 2;
        const tip = v(x + Math.cos(u) * s * 0.8, y + (rand() - 0.3) * ry * 0.6, z + Math.sin(u) * s * 0.8);
        limb(b, centre, tip, Math.max(0.004, s * 0.02), 0.002, twig, 3);
      }
    }
    // only leaves: the clump's depth comes from cards reaching into its middle, shaded darker there
    const n = hang ? Math.max(6, Math.round(((ry * 2) / (card * 0.3)) * Math.max(thin, 0.4))) : cardsFor(s, ry);
    for (let i = 0; i < n; i++) {
      if (hang) {
        // a strand: cards one under another, hanging
        const p = v(x + (rand() - 0.5) * s * 0.6, y + ry - ((i + 0.5) / n) * ry * 2, z + (rand() - 0.5) * s * 0.6);
        cards.add(p, card * (0.8 + rand() * 0.4), (rand() - 0.5) * 0.3, rand() * Math.PI * 2, Math.PI + (rand() - 0.5) * 0.4, centre);
        continue;
      }
      const u = rand() * Math.PI * 2;
      const cw = Math.min(1, 2 * rand() - 0.7);
      const sw = Math.sqrt(1 - cw * cw);
      // denser in the middle, thinning out to a ragged edge
      const k = 0.08 + Math.pow(rand(), 0.75) * 1.05;
      const p = v(x + sw * Math.cos(u) * s * k, y + cw * ry * k, z + sw * Math.sin(u) * s * k);
      cards.add(p, card * (0.8 + rand() * 0.4), (rand() - 0.5) * 1.6, rand() * Math.PI * 2, (rand() - 0.5) * 1.2, centre);
    }
  };
  // bare in winter: the branches end in fine twigs (canes are bare as they are)
  if ((grown === 0 || stage === "falling") && !sp.canes) {
    for (const e of ends) {
      for (let q = 0; q < 3; q++) {
        const dir = e.dir.clone().add(v((rand() - 0.5) * 1.2, rand() * 0.6, (rand() - 0.5) * 1.2)).normalize();
        limb(b, e.at, e.at.clone().addScaledVector(dir, cs * (0.5 + rand() * 0.5)), 0.006, 0.003, twig, 3);
      }
    }
  }
  // fallen leaves on the ground under the crown
  if (stage === "falling") {
    const leaf = smallLeaf(Math.min(0.12, sp.leafSize * 0.7));
    const fallen = Math.round(60 + 140 * age);
    for (let i = 0; i < fallen; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.95;
      b.batch(leaf.clone(), leafMat(leaves[i % leaves.length]), matrix(Math.cos(a) * rx * r, 0.01 + rand() * 0.01, Math.sin(a) * rz * r, -Math.PI / 2 + (rand() - 0.5) * 0.3, rand() * 6, 0));
    }
  }
  // here and there a clump missing: sky through the crown, as in a real tree
  const gaps = n > 8 && !sp.canes && !sp.stems ? 0.14 : 0;
  for (const [ci, c] of outer.entries()) {
    if (grown === 0 || (stage === "falling" && ci % 3 === 1) || rand() < gaps) continue;
    const t = (c.p.y - base) / span;
    const color = body[t > 0.6 ? body.length - 1 : 1];
    let { x, y, z } = c.p;
    let ry = c.s * 0.85;
    // hanging twigs: the clumps sit lower on the sides and are taller than wide
    if (sp.weep && sp.weep < 1) {
      y -= sp.weep * c.s * 0.5 * (1 - t);
      ry = c.s * (0.85 + sp.weep * 0.5);
    }
    const s = c.s * grown;
    foliage(x, y, z, s, ry * grown, color, perClump);
    // a few big flowers on the clump's outside, facing out and up
    if (flowering && !sp.canes) {
      const out = v(x, 0, z).normalize();
      for (let q = Math.floor(flowering.per + rand()); q > 0; q--) {
        const u = Math.atan2(z, x) + (rand() - 0.5) * 2.2;
        const up = (rand() - 0.25) * 0.9;
        const dir = v(Math.cos(u) * Math.sqrt(1 - up * up), up, Math.sin(u) * Math.sqrt(1 - up * up));
        blooms.push({ p: v(x, y, z).addScaledVector(dir, s * 0.92), out: dir.clone().add(out.multiplyScalar(0.3)).add(v(0, 0.5, 0)) });
      }
    }
    // a willow's curtains: strands of leaves hanging from the dome's rim nearly to the ground
    if (sp.weep === 1 && t < 0.75 && grown > 0) {
      for (let q = 0; q < 2; q++) {
        const a = Math.atan2(z, x) + (q - 0.5) * 0.25;
        const rr = Math.hypot(x, z) + c.s * (0.55 + rand() * 0.25);
        const sx = Math.cos(a) * rr;
        const sz = Math.sin(a) * rr;
        const len = Math.max(0.2, (y - Math.max(0.2, h * 0.05)) * (0.75 + rand() * 0.25));
        if (cardMat) foliage(sx, y - (len / 2) * grown, sz, c.s * 0.75, (len / 2) * grown, body[2], 0, true);
        else clump(b, rand, sx, y - (len / 2) * grown, sz, c.s * 0.32 * grown, (len / 2) * grown, c.s * 0.32 * grown, body[2], leaves, Math.round(perClump * 0.7), leafSize, 1, 0.1);
      }
    }
  }

  // the crown's inside, then all the cards as one mesh
  for (const j of innerAt) foliage(j.x, j.y + cs * 0.2, j.z, cs * grown, cs * 0.85 * grown, body[0], Math.round((12 + 14 * age) * grown));
  if (cardMat && !cards.empty) b.add(cards.geometry(), cardMat);
  // the big flowers: at the canes' ends, or on the clumps
  if (flowering) {
    // at a cane's end, standing out of its last leaves, nodding a little under its weight
    if (sp.canes)
      for (const e of ends) {
        if (rand() >= flowering.per) continue;
        const out = e.dir.clone().setY(Math.max(0, e.dir.y)).normalize().add(v(0, 1.1, 0)).normalize();
        blooms.push({ p: e.at.clone().addScaledVector(out, flowering.size * 0.45), out });
      }
    drawHeads(b, flowering, blooms, sp.seed + 17);
  }

  // fruit on the outside of the clumps, mostly on their lower half
  if (sp.fruit && h > 2.5 && (stage === "fruit" || (sp.fruitLate && (stage === "autumn" || stage === "falling" || stage === "winter")))) {
    const fruit = new THREE.SphereGeometry(sp.fruit.size, 8, 6).scale(1, sp.fruit.long ?? 1, 1);
    const mats = sp.fruit.colors.map((c) => mat(c, { roughness: 0.45 }));
    const count = Math.min(140, outer.length * 6);
    for (let i = 0; i < count; i++) {
      const c = outer[i % outer.length];
      const u = rand() * Math.PI * 2;
      const cw = -0.7 + rand() * 1.1;
      const sw = Math.sqrt(1 - cw * cw);
      // on the crown's outside, where it shows (and on a bare tree on its twigs)
      const k = c.s * (grown > 0 ? 1.05 : 0.7);
      b.batch(fruit.clone(), mats[i % mats.length], matrix(c.p.x + Math.cos(u) * sw * k, c.p.y + cw * k * 0.85, c.p.z + Math.sin(u) * sw * k, 0, 0, 0, 0.9 + rand() * 0.3));
    }
  }

  // a birch's dark markings on its white bark
  if (sp.bark === "bark_birch") {
    const dark = mat("#2f2a27", { roughness: 1 });
    const marks = Math.round(8 + 18 * age);
    for (let i = 0; i < marks; i++) {
      const y = 0.15 + rand() * h * 0.6;
      const a = rand() * Math.PI * 2;
      const r = Math.max(0.006, r0 * (1 - (0.82 * y) / h));
      bbox(b, 0.01 + r * 0.6, 0.012 + rand() * 0.014, 0.01, Math.cos(a) * (r - 0.003), y, Math.sin(a) * (r - 0.003), dark, 0, -a + Math.PI / 2);
    }
  }
}

// ----- conifers -----

/** The conifer species (options.species of modern:tree_conifer), the first the default. */
export const CONIFERS = ["spruce", "pine", "cypress"] as const;

/** A spruce: a straight trunk, whorls of drooping, star-shaped skirts narrowing to a spike. */
function spruce(b: Builder, w: number, d: number, h: number) {
  const rand = random(53 + variantOf(b));
  const R = Math.min(w, d) / 2;
  trunk(b, Math.max(0.015, 0.012 * h), 0.01, h * 0.94, barkMat("bark"), h > 4 ? 1.4 : 1.1);
  const tiers = Math.max(3, Math.min(34, Math.round(h / 0.42)));
  const greens = ["#1f4426", "#24502c", "#2c5a31", "#33653a"].map((c) => leafMat(c));
  const tipsMat = leafMat("#4d7d45");
  const needle = smallLeaf(Math.min(0.09, 0.03 + 0.012 * h));
  const y0 = h * 0.07;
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
function pine(b: Builder, w: number, d: number, h: number) {
  const rand = random(269 + variantOf(b));
  const R = Math.min(w, d) / 2;
  const age = ageOf(h);
  const greens = ["#24452c", "#2c5234", "#365f3c"];
  const needles = ["#2f5a33", "#3d6b3a", "#4a7843"];
  const lower = mat("#6b5244", { roughness: 1 });
  const upper = mat("#b0673d", { roughness: 1 });
  const r0 = Math.max(0.015, 0.019 * h);
  if (h < 4.5) {
    trunk(b, r0, r0 * 0.3, h * 0.95, barkMat("bark"), 1.1);
    const tiers = Math.max(2, Math.round(h / 0.55));
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const y = h * (0.2 + 0.72 * f);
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
    limb(b, curve.getPoint(t0), curve.getPoint(t1), r0 * (1 - t0 * 0.75) + (i === 0 ? r0 * 0.25 : 0), r0 * (1 - t1 * 0.75), t0 < 0.4 ? lower : upper, 9);
  }
  // dead stubs low down
  for (let i = 0; i < 5; i++) {
    const p = curve.getPoint(0.3 + rand() * 0.25);
    const a = rand() * 6;
    limb(b, p, p.clone().add(v(Math.cos(a) * 0.35, 0.1, Math.sin(a) * 0.35)), 0.025, 0.01, lower, 4);
  }
  // the older, the higher the crown sits on its bare trunk
  const crown0 = h * (0.42 + 0.18 * age);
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
function cypress(b: Builder, w: number, d: number, h: number) {
  const rand = random(311 + variantOf(b));
  const R = (Math.min(w, d) / 2) * 0.55;
  trunk(b, Math.max(0.012, 0.012 * h), 0.01, h * 0.5, barkMat("bark"), 1.2);
  const profile: [number, number][] = [[0, 0.55], [0.22, 1], [0.6, 0.85], [0.88, 0.42], [1, 0.05]];
  const tiers = Math.max(3, Math.min(30, Math.round(h / 0.45)));
  const greens = ["#1d3a22", "#24452a", "#2b5031"];
  const tips = ["#2c5532", "#365f3a", "#406a40"];
  const y0 = Math.min(0.3, h * 0.08);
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


// ----- palms -----

/** The palm species (options.species of modern:tree_palm), the first the default. */
export const PALMS = ["coconut", "date", "fan"] as const;
const UP = new THREE.Vector3(0, 1, 0);

/** A coconut palm: a ringed, curving trunk, a crown of arching fronds with leaflets hanging from both sides, coconuts. */
function coconutPalm(b: Builder, w: number, d: number, h: number, variant: number) {
  // a ringed, curving trunk; a crown of arching fronds with leaflets hanging from both sides
  const rand = random(263 + variant);
  const R = Math.min(w, d) / 2;
  // a slender trunk leaning its own way (as far as it likes, towards the light) and swaying on its way up
  const lean = rand() * Math.PI * 2;
  const how = 0.1 + rand() * 0.25;
  const dir = v(Math.cos(lean), 0, Math.sin(lean));
  // one gentle bow, leaning more the higher it gets, and only the slightest sway
  const sway = () => v((rand() - 0.5) * R * 0.03, 0, (rand() - 0.5) * R * 0.03);
  const top = dir.clone().multiplyScalar(R * how).add(v(0, h * 0.8, 0));
  const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => dir.clone().multiplyScalar(R * how * Math.pow(t, 1.7)).add(v(0, h * 0.8 * t, 0)).add(t > 0 && t < 1 ? sway() : v(0, 0, 0))));
  const r0 = Math.max(0.07, Math.min(0.24, 0.022 * h + 0.05));
  palmTrunk(b, curve, r0, r0 * 0.66, "coconut", 263 + variant, 1.5);
  // the crown shaft and coconuts
  b.batch(new THREE.SphereGeometry(0.16, 10, 8), mat("#6f6a3c", { roughness: 1 }), new THREE.Matrix4().compose(top.clone().add(v(0, 0.08, 0)), new THREE.Quaternion(), v(1, 1.4, 1)));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.batch(new THREE.SphereGeometry(0.075, 8, 6), mat(i % 2 ? "#6b5a2e" : "#7d6a33", { roughness: 0.8 }), matrix(top.x + Math.cos(a) * 0.15, top.y - 0.05 - (i % 2) * 0.06, top.z + Math.sin(a) * 0.15));
  }
  const leafMats = [leafMat("#3f7a34"), leafMat("#4d8a3c"), leafMat("#36692f")];
  const rachis = mat("#6d7a3c");
  const fronds = 13;
  for (let s = 0; s < fronds; s++) {
    const a = (s / fronds) * Math.PI * 2 + rand() * 0.3;
    const lift = s % 3 === 0 ? 0.45 : s % 3 === 1 ? 0.1 : -0.25; // some up, some flat, some hanging
    const out = (R - top.x * 0.3) * (0.85 + rand() * 0.15);
    const dir = v(Math.cos(a), 0, Math.sin(a));
    const c1 = top.clone().addScaledVector(dir, out * 0.45).add(v(0, h * (0.1 + lift * 0.15), 0));
    const c2 = top.clone().addScaledVector(dir, out * (0.95 - Math.max(0, -lift) * 0.15)).add(v(0, h * (-0.12 + lift * 0.12), 0));
    const fr = new THREE.QuadraticBezierCurve3(top.clone().add(v(0, 0.15, 0)), c1, c2);
    b.batch(new THREE.TubeGeometry(fr, 8, 0.014, 4, false), rachis);
    // leaflets: thin quads, two per step, drooping off both sides
    const pos: number[] = [];
    const steps = 22;
    for (let k = 2; k < steps; k++) {
      const t = k / steps;
      const p = fr.getPoint(t);
      const tan = fr.getTangent(t);
      const side = tan.clone().cross(UP).normalize();
      const len = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (out / 1.6) + 0.08;
      for (const sd of [-1, 1]) {
        const tip = p.clone().addScaledVector(side, sd * len * 0.75).add(v(0, -len * 0.6, 0)).addScaledVector(tan, len * 0.25);
        const b0 = p;
        const b1 = p.clone().addScaledVector(tan, 0.05);
        const t1 = tip.clone().addScaledVector(tan, 0.02);
        pos.push(b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, t1.x, t1.y, t1.z, b0.x, b0.y, b0.z, t1.x, t1.y, t1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, leafMats[s % 3]);
  }
  // a few dead fronds: bent out at the base, then hanging down the trunk, their dry leaflets drooping
  const k = Math.min(1, h / 7);
  const dry = ["#8a7550", "#9c8660", "#7a6444", "#a8946a"].map((c) => mat(c, { roughness: 1, side: THREE.DoubleSide }));
  for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
    const a = i * 2.1 + rand() * 0.8;
    const out = v(Math.cos(a), 0, Math.sin(a));
    const len = (1.2 + rand() * 0.8) * k;
    const fr = new THREE.CatmullRomCurve3([
      top.clone(),
      top.clone().addScaledVector(out, 0.28 * k).add(v(0, -0.05 * k, 0)),
      top.clone().addScaledVector(out, 0.36 * k).add(v(0, -len * 0.45, 0)).add(v((rand() - 0.5) * 0.1 * k, 0, (rand() - 0.5) * 0.1 * k)),
      top.clone().addScaledVector(out, (0.3 + rand() * 0.15) * k).add(v(0, -len, 0)),
    ]);
    b.batch(new THREE.TubeGeometry(fr, 8, 0.022 * Math.max(0.4, k), 4, false), dry[0]);
    const pos: number[] = [];
    for (let s2 = 2; s2 < 18; s2++) {
      const t = s2 / 18;
      const p = fr.getPoint(t);
      const side = fr.getTangent(t).cross(UP).normalize();
      if (side.lengthSq() < 0.01) side.set(-out.z, 0, out.x);
      const ll = (0.3 + rand() * 0.15) * k * Math.sin(Math.PI * Math.min(1, t * 1.1));
      for (const sd of [-1, 1]) {
        if (rand() < 0.2) continue;
        // a dry leaflet hangs, curled, a little out to its side
        const tip = p.clone().addScaledVector(side, sd * ll * 0.35).addScaledVector(out, ll * 0.15).add(v(0, -ll, 0));
        const b1 = p.clone().add(v(0, -0.03 * k, 0));
        pos.push(p.x, p.y, p.z, b1.x, b1.y, b1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, dry[1 + (i % 3)]);
  }
}

/**
 * A date palm: a thick, straight trunk patterned with the stubs of old leaves, a dense
 * round crown of stiff blue-green fronds, clusters of orange dates hanging under it.
 */
function datePalm(b: Builder, w: number, d: number, h: number, variant: number) {
  const rand = random(277 + variant);
  const R = Math.min(w, d) / 2;
  const top = v(0, h * 0.72, 0);
  const r0 = Math.max(0.08, Math.min(0.42, 0.035 * h + 0.06));
  // the trunk: a dark fibrous core, covered in the bases of old leaves set in a spiral (as
  // the leaves grew, each turned by the golden angle), each its own size, tilt and colour,
  // some broken off; under the crown they are fresher and paler
  const core = new THREE.CatmullRomCurve3([v(0, 0, 0), v((rand() - 0.5) * 0.08, top.y * 0.5, (rand() - 0.5) * 0.08), top.clone()]);
  palmTrunk(b, core, r0 * 0.85, r0 * 0.72, "fibre", 277 + variant, 1.3);
  const stubs = ["#8a7556", "#77654a", "#9a8564", "#6e5c44", "#a08b6a", "#83704f"].map((c) => mat(c, { roughness: 1 }));
  const fresh = ["#a8966f", "#b5a37c", "#9c8a62"].map((c) => mat(c, { roughness: 1 }));
  const step = 0.035 + r0 * 0.05;
  const count = Math.floor(top.y / step);
  const wedge = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  for (let i = 0; i < count; i++) {
    if (rand() < 0.07) continue;
    const t = i / count;
    const y = t * top.y + (rand() - 0.5) * step;
    const a = i * 2.39996 + (rand() - 0.5) * 0.25;
    const p = core.getPoint(Math.min(1, Math.max(0, y / top.y)));
    const r = r0 * (0.85 - 0.13 * t) + (t < 0.05 ? r0 * 0.2 : 0);
    const size = (0.75 + rand() * 0.5) * r0;
    const m = t > 0.85 ? fresh[Math.floor(rand() * fresh.length)] : stubs[Math.floor(rand() * stubs.length)];
    // a stub pointing up and out from the trunk, flattened, tilted its own way
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + rand() * 0.5, -a + Math.PI / 2, (rand() - 0.5) * 0.3, "YXZ"));
    b.batch(wedge.clone(), m, new THREE.Matrix4().compose(v(p.x + Math.cos(a) * r * 0.8, y, p.z + Math.sin(a) * r * 0.8), q, v(size * 0.55, size * (0.8 + rand() * 0.6), size * 0.22)));
  }
  const greens = [leafMat("#5f7f5a"), leafMat("#6d8c63"), leafMat("#526f4e")];
  const rachis = mat("#8a8a5a");
  const fronds = Math.round(22 + 18 * Math.min(1, h / 12));
  for (let s = 0; s < fronds; s++) {
    // a dome of fronds: the youngest straight up in the middle, older ones arching out and down
    const f = s / fronds;
    const a = s * 2.39996 + rand() * 0.2;
    const tilt = 0.15 + f * 1.55;
    const len = R * (0.85 + rand() * 0.2);
    const dir = v(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const start = top.clone().add(v(0, 0.1, 0));
    const mid = start.clone().addScaledVector(dir, len * 0.55);
    const end = start.clone().addScaledVector(dir, len).add(v(0, -len * 0.18 * f, 0));
    const fr = new THREE.QuadraticBezierCurve3(start, mid, end);
    b.batch(new THREE.TubeGeometry(fr, 6, 0.016, 4, false), rachis);
    // stiff leaflets, pointing out and a little up in a V
    const pos: number[] = [];
    const steps = 26;
    for (let k = 3; k < steps; k++) {
      const t = k / steps;
      const p = fr.getPoint(t);
      const tan = fr.getTangent(t);
      const side = tan.clone().cross(UP).normalize();
      const ll = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (len / 2.5) + 0.06;
      for (const sd of [-1, 1]) {
        const tip = p.clone().addScaledVector(side, sd * ll * 0.8).add(v(0, ll * 0.3, 0)).addScaledVector(tan, ll * 0.35);
        const b1 = p.clone().addScaledVector(tan, 0.04);
        pos.push(p.x, p.y, p.z, b1.x, b1.y, b1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, greens[s % 3]);
  }
  // dates: orange clusters on stalks under the crown
  if (h > 3) {
    const date = new THREE.SphereGeometry(0.025, 5, 4);
    const fruit = [mat("#d9822b", { roughness: 0.5 }), mat("#c46a24", { roughness: 0.5 }), mat("#e8a03a", { roughness: 0.5 })];
    for (let c = 0; c < 5; c++) {
      const a = c * 1.3 + rand();
      const cx = Math.cos(a) * r0 * 1.6;
      const cz = Math.sin(a) * r0 * 1.6;
      for (let i = 0; i < 40; i++) b.batch(date.clone(), fruit[i % 3], matrix(cx + (rand() - 0.5) * 0.25, top.y - 0.15 - rand() * 0.5, cz + (rand() - 0.5) * 0.25));
    }
  }
}

/**
 * A fan palm (a Washingtonia): a tall straight trunk, a skirt of dry leaves hanging under the
 * crown, round pleated fans on long stalks spreading every way.
 */
function fanPalm(b: Builder, w: number, d: number, h: number, variant: number) {
  const rand = random(281 + variant);
  const R = Math.min(w, d) / 2;
  const top = v(0, h * 0.8, 0);
  const r0 = Math.max(0.06, Math.min(0.32, 0.022 * h + 0.06));
  const stem = new THREE.CatmullRomCurve3([v(0, 0, 0), v((rand() - 0.5) * 0.1, top.y * 0.45, (rand() - 0.5) * 0.1), v((rand() - 0.5) * 0.12, top.y * 0.8, (rand() - 0.5) * 0.12), top.clone()]);
  palmTrunk(b, stem, r0, r0 * 0.7, "fan", 281 + variant, 1.45);
  // the skirt of dead leaves, straw coloured
  const skirt = Math.min(top.y * 0.45, 0.6 + h * 0.08);
  const straws = ["#a68a5a", "#937649", "#b89c6a", "#7f6640"].map((c) => mat(c, { roughness: 1, side: THREE.DoubleSide }));
  // dead leaves hanging every way, shaggy: each its own length and lean
  const hang = Math.round(36 + 24 * Math.min(1, h / 12));
  for (let k = 0; k < hang; k++) {
    const a = (k / hang) * Math.PI * 2 + rand() * 0.3;
    const len = skirt * (0.7 + rand() * 0.45);
    const lean = 0.12 + rand() * 0.18;
    const x = Math.cos(a) * (r0 * 1.3 + Math.sin(lean) * len * 0.5);
    const z = Math.sin(a) * (r0 * 1.3 + Math.sin(lean) * len * 0.5);
    // a strip down from under the crown, bending out and curling at its end, twisting a little, narrowing
    const out = v(Math.cos(a), 0, Math.sin(a));
    const side0 = v(-out.z, 0, out.x);
    const width = 0.1 + rand() * 0.07;
    const curl = len * (0.15 + rand() * 0.25);
    const twist = (rand() - 0.5) * 1.2;
    const pos: number[] = [];
    const segs = 7;
    const at = (t: number) => v(x, top.y - 0.02, z).add(v(0, -len * t, 0)).addScaledVector(out, Math.sin(lean) * len * t * 0.5 + curl * t * t * t);
    for (let i = 0; i < segs; i++) {
      const ta = i / segs;
      const tb = (i + 1) / segs;
      const ea = side0.clone().applyAxisAngle(UP, twist * ta).multiplyScalar((width * (1 - 0.55 * ta)) / 2);
      const eb = side0.clone().applyAxisAngle(UP, twist * tb).multiplyScalar((width * (1 - 0.55 * tb)) / 2);
      const pa = at(ta);
      const pb = at(tb);
      const [a0, a1, b0, b1] = [pa.clone().sub(ea), pa.clone().add(ea), pb.clone().sub(eb), pb.clone().add(eb)];
      pos.push(a0.x, a0.y, a0.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, a1.x, a1.y, a1.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, straws[k % 4]);
  }
  const greens = [leafMat("#4f7a3c"), leafMat("#5c8a46"), leafMat("#456c35")];
  const stalk = mat("#6f7a42");
  const fans = Math.round(16 + 12 * Math.min(1, h / 12));
  for (let s = 0; s < fans; s++) {
    const f = s / fans;
    const a = s * 2.39996 + rand() * 0.2;
    const tilt = 0.25 + f * 1.4;
    const len = R * (0.55 + rand() * 0.15);
    const dir = v(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const start = top.clone();
    const end = start.clone().addScaledVector(dir, len);
    limb(b, start, end, 0.022, 0.012, stalk, 4);
    // the fan: segments radiating from the stalk's end, pleated (alternately raised), tips drooping
    const fr = R * (0.32 + rand() * 0.08);
    const side = dir.clone().cross(UP).normalize();
    if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    const out = dir.clone();
    const up = side.clone().cross(out).normalize();
    const pos: number[] = [];
    const segs = 22;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs - 0.5) * Math.PI * 1.25;
      const a1 = ((k + 0.85) / segs - 0.5) * Math.PI * 1.25;
      const rise = (k % 2 ? 1 : -1) * fr * 0.05;
      const at = (ang: number, r: number, droop: number) =>
        end.clone().addScaledVector(out, Math.cos(ang) * r).addScaledVector(side, Math.sin(ang) * r).addScaledVector(up, rise * (r / fr) - droop);
      const p0 = at(a0, fr * 0.1, 0);
      const p1 = at(a0, fr, fr * 0.25);
      const p2 = at(a1, fr, fr * 0.25);
      const p3 = at(a1, fr * 0.1, 0);
      pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, greens[s % 3]);
  }
}


// ----- conifers on leaf cards (in a browser; the shapes above where there is no canvas) -----

const CONIFER_GREENS: Record<string, string[]> = {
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
}
const SPRUCE: SpruceStyle = { seed: 53, droop: [0.06, 0.22], lift: 0.08, needle: 0.035, reach: 1, grown: 1 };

function spruceCards(b: Builder, w: number, d: number, h: number, mats: THREE.Material[], style: SpruceStyle = SPRUCE) {
  const rand = random(style.seed + variantOf(b));
  const R = Math.min(w, d) / 2;
  const age = ageOf(h);
  const r0 = Math.max(0.015, 0.014 * h);
  trunk(b, r0, 0.008, h * 0.97, barkMat("bark"), h > 4 ? 1.4 : 1.1);
  const wood = mat("#4a3a2a", { roughness: 1 });
  const card = style.needle / leafFraction("needles");
  const base = h * (0.03 + 0.08 * age);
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
      const reach = (R * Math.pow(1 - f, 0.95) + Math.min(0.06, R * 0.1)) * (0.72 + rand() * 0.42) * (whorl ? 1 : 0.6) * style.reach;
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
function cedarCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(317 + variantOf(b));
  const R = Math.min(w, d) / 2;
  const age = ageOf(h);
  const card = 0.03 / leafFraction("needles");
  const cards = new Cards();
  const r0 = Math.max(0.02, 0.026 * h);
  trunk(b, r0, r0 * 0.3, h * 0.92, barkMat("bark"), 1.4);
  const wood = mat("#4a3a2a", { roughness: 1 });
  const tiers = Math.max(3, Math.round(4 + age * 4));
  for (let t = 0; t < tiers; t++) {
    const f = t / Math.max(1, tiers - 1);
    const y = h * (0.18 + 0.72 * f) + (rand() - 0.5) * h * 0.04;
    // older trees keep their tiers wide right up to a flattened top
    const reach = R * (1 - f * (0.75 - 0.35 * age)) * (0.85 + rand() * 0.2);
    const n = 4 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand() * 0.8 + t * 1.3;
      const dir = v(Math.cos(a), 0, Math.sin(a));
      const end = dir.clone().multiplyScalar(reach).add(v(0, y + reach * 0.05, 0));
      limb(b, v(0, y, 0), end, Math.max(0.006, r0 * 0.3 * (1 - f * 0.6)), 0.004, wood, 4);
      // flat pads of needles along the branch, widest towards its end
      for (let q = 1; q <= 3; q++) {
        const p = v(0, y, 0).lerp(end, q / 3.2);
        cushionCards(cards, rand, card, p.add(v(0, 0.05, 0)), Math.max(0.15, reach * (0.18 + q * 0.07)), Math.max(0.06, reach * 0.06), 5);
      }
    }
  }
  b.add(cards.geometry(), m);
}

/**
 * A stone pine: a tall, bare, often forking trunk carrying a broad, flat umbrella of
 * needle cushions; young, a round bush of a crown.
 */
function stonePineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(331 + variantOf(b));
  const R = Math.min(w, d) / 2;
  const age = ageOf(h);
  const card = 0.12 / leafFraction("pine");
  const cards = new Cards();
  const bark = mat("#8a5a3a", { roughness: 1 });
  const r0 = Math.max(0.02, 0.025 * h);
  const fork = h * (0.35 + 0.25 * age);
  trunk(b, r0, r0 * 0.6, fork, barkMat("bark"), 1.3);
  const crown = h * (0.72 + 0.08 * (1 - age));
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
function blackPineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(337 + variantOf(b));
  const R = Math.min(w, d) / 2;
  const card = 0.1 / leafFraction("pine");
  const cards = new Cards();
  const bark = mat("#4a3c34", { roughness: 1 });
  const r0 = Math.max(0.02, 0.03 * h);
  const lean = rand() * Math.PI * 2;
  const pts = [0, 0.3, 0.55, 0.8, 1].map((t, i) => v(Math.cos(lean) * R * 0.35 * Math.sin(t * 2.4) + (i % 2 ? 0.08 : -0.05) * R, t * h * 0.88, Math.sin(lean) * R * 0.35 * Math.sin(t * 2.4)));
  const stem = new THREE.CatmullRomCurve3(pts);
  for (let i = 0; i < 10; i++) {
    const [t0, t1] = [i / 10, (i + 1) / 10];
    limb(b, stem.getPoint(t0), stem.getPoint(t1), r0 * (1 - t0 * 0.7), r0 * (1 - t1 * 0.7), bark, 8);
    b.batch(new THREE.IcosahedronGeometry(r0 * (1 - t1 * 0.7), 1), bark, matrix(stem.getPoint(t1).x, stem.getPoint(t1).y, stem.getPoint(t1).z));
  }
  const clouds = Math.max(3, Math.round(3 + h * 0.5));
  for (let k = 0; k < clouds; k++) {
    const t = 0.35 + (0.6 * k) / clouds;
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
function pineCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(269 + variantOf(b));
  const R = Math.min(w, d) / 2;
  const age = ageOf(h);
  const card = 0.1 / leafFraction("pine");
  const cards = new Cards();
  const lower = mat("#6b5244", { roughness: 1 });
  const upper = mat("#b0673d", { roughness: 1 });
  const r0 = Math.max(0.015, 0.019 * h);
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
  if (h < 4.5) {
    trunk(b, r0, r0 * 0.3, h * 0.95, barkMat("bark"), 1.1);
    const tiers = Math.max(2, Math.round(h / 0.55));
    for (let t = 0; t < tiers; t++) {
      const f = t / tiers;
      const y = h * (0.2 + 0.72 * f);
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
    limb(b, curve.getPoint(t0), curve.getPoint(t1), r0 * (1 - t0 * 0.75) + (i === 0 ? r0 * 0.25 : 0), r0 * (1 - t1 * 0.75), t0 < 0.4 ? lower : upper, 9);
  }
  for (let i = 0; i < 5; i++) {
    const p = curve.getPoint(0.3 + rand() * 0.25);
    const a = rand() * 6;
    limb(b, p, p.clone().add(v(Math.cos(a) * 0.35, 0.1, Math.sin(a) * 0.35)), 0.025, 0.01, lower, 4);
  }
  const crown0 = h * (0.42 + 0.18 * age);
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
function cypressCards(b: Builder, w: number, d: number, h: number, m: THREE.Material) {
  const rand = random(311 + variantOf(b));
  const R = (Math.min(w, d) / 2) * 0.55;
  trunk(b, Math.max(0.012, 0.012 * h), 0.01, h * 0.5, barkMat("bark"), 1.2);
  const profile: [number, number][] = [[0, 0.55], [0.22, 1], [0.6, 0.85], [0.88, 0.42], [1, 0.05]];
  const card = 0.05 / leafFraction("scale");
  const y0 = Math.min(0.3, h * 0.08);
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

export const BUILDERS: Record<string, Build> = {
  tree_palm: (b, w, d, h) => {
    const variant = variantOf(b);
    const species = b.options.species ?? "coconut";
    if (species === "date") datePalm(b, w, d, h, variant);
    else if (species === "fan") fanPalm(b, w, d, h, variant);
    else coconutPalm(b, w, d, h, variant);
  },
  tree_deciduous: (b, w, d, h, _f, color) => {
    // the stage the scene works out from the date (options.season), or the one chosen; autumn colours if the finish says so
    const chosen = b.options.season as TreeStage | undefined;
    const stage: TreeStage = chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : color === "autumn" ? "autumn" : "summer";
    broadleafTree(b, w, d, h, BROADLEAF[b.options.species ?? "oak"] ?? BROADLEAF.oak, stage);
  },
  tree_conifer: (b, w, d, h) => {
    const species = b.options.species ?? "spruce";
    // the newer kinds (their needles on cards only where there is a canvas; the spruce's solid shape elsewhere)
    if (["fir", "larch", "cedar", "stone_pine", "black_pine"].includes(species)) {
      // a larch turns gold in autumn and stands bare in winter, as the date (or the choice) says
      const stage = (TREE_STAGES as readonly string[]).includes(b.options.season ?? "") ? (b.options.season as TreeStage) : "summer";
      const larch = species === "larch";
      const greens = larch && (stage === "autumn" || stage === "falling") ? ["#d6a82e", "#e0b83c", "#c4922a", "#e8c654"] : larch && stage === "budding" ? ["#9cc95a", "#b5d66e", "#86b84c"] : CONIFER_GREENS[species];
      const sparse = larch && (stage === "budding" || stage === "falling");
      const shape = larch || species === "stone_pine" || species === "black_pine" ? "pine" : "needles";
      const cards = leafCards(shape, greens, sparse);
      if (!cards) return spruce(b, w, d, h);
      if (species === "cedar") cedarCards(b, w, d, h, cards);
      else if (species === "stone_pine") stonePineCards(b, w, d, h, cards);
      else if (species === "black_pine") blackPineCards(b, w, d, h, cards);
      else if (larch) spruceCards(b, w, d, h, [cards], { seed: 347, droop: [-0.05, 0.08], lift: 0.12, needle: 0.03, reach: 0.9, grown: stage === "winter" ? 0 : sparse ? 0.5 : 1 });
      // a fir: its branches level and turning up at their tips, darker and denser than a spruce
      else spruceCards(b, w, d, h, [cards, leafCards("needles", greens, false, [], 0.3, 1)!], { seed: 359, droop: [-0.04, 0.06], lift: 0.16, needle: 0.03, reach: 1, grown: 1 });
      return;
    }
    // needles on leaf cards where there is a canvas, the solid shapes where there isn't
    const kind = species === "pine" ? "pine" : species === "cypress" ? "cypress" : "spruce";
    const cards = leafCards(kind === "spruce" ? "needles" : kind === "pine" ? "pine" : "scale", CONIFER_GREENS[kind]);
    if (kind === "pine") (cards ? pineCards(b, w, d, h, cards) : pine(b, w, d, h));
    else if (kind === "cypress") (cards ? cypressCards(b, w, d, h, cards) : cypress(b, w, d, h));
    // a spruce mixes three paintings of its needles, so no spray repeats
    else cards ? spruceCards(b, w, d, h, [cards, ...[1, 2].map((n) => leafCards("needles", CONIFER_GREENS.spruce, false, [], 0.3, n)!)]) : spruce(b, w, d, h);
  },
};

