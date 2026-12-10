// The broadleaf species: what makes each look like itself (outline, branching, leaves through the year).
import { type CardFruit, type LeafShape } from "../leafcards";
import type { Heads } from "../flowers";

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
  /** Its fruit: colours, size (m), longer than round, and its shape (a lemon's points, a pear's waist, a persimmon flat with its calyx). */
  fruit?: { colors: string[]; size: number; long?: number; form?: "lemon" | "pear" | "flat" | "fig" };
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
    profile: [[0, 0.8], [0.25, 1], [0.5, 1], [0.75, 0.85], [0.92, 0.5], [1, 0.15]],
    width: 1.2,
    clear: 0.26,
    limbs: 5,
    stout: 0.024,
    crook: 0.4,
    density: 0.85,
    rough: 0.34,
    bark: "bark",
    barkTint: "#b3a999",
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
    barkTint: "#b8ad9f",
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
    barkTint: "#a8968a",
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
    barkTint: "#a09484",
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
    profile: [[0, 0.35], [0.35, 0.8], [0.65, 1], [0.88, 0.92], [1, 0.45]],
    width: 1.15,
    clear: 0.22,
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
    profile: [[0, 0.4], [0.35, 0.85], [0.62, 1], [0.86, 0.88], [1, 0.4]],
    width: 1.1,
    clear: 0.22,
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
    profile: [[0, 0.7], [0.3, 1], [0.6, 0.95], [0.85, 0.62], [1, 0.2]],
    width: 1.15,
    clear: 0.14,
    limbs: 4,
    stout: 0.022,
    crook: 0.45,
    density: 1,
    rough: 0.26,
    bark: "bark",
    barkTint: "#a99886",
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
    barkTint: "#b5ab9c",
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
    barkTint: "#d0c9bd",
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
    width: 1,
    clear: 0.12,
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
    barkTint: "#ad9f90",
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
    profile: [[0, 0.78], [0.25, 1], [0.55, 1], [0.8, 0.78], [1, 0.25]],
    width: 1.05,
    clear: 0.08,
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
    fruit: { colors: ["#f2d22e", "#e8c41f", "#f7dc45"], size: 0.045, long: 1.25, form: "lemon" },
    cardFruit: { colors: ["#f2d22e", "#e8c41f", "#f7dc45"], size: 0.26, share: 0.12, long: 1.25 },
  },
  // an orange tree: like the lemon, rounder, oranges in winter
  orange: {
    seed: 157,
    profile: [[0, 0.78], [0.25, 1], [0.55, 1], [0.8, 0.78], [1, 0.25]],
    width: 1.05,
    clear: 0.08,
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
    profile: [[0, 0.85], [0.3, 1], [0.6, 0.95], [0.85, 0.6], [1, 0.2]],
    width: 1.2,
    clear: 0.1,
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
    fruit: { colors: ["#5a2f4a", "#6e3a58", "#4a6a2e"], size: 0.035, long: 1.2, form: "fig" },
    cardFruit: { colors: ["#5a2f4a", "#6e3a58", "#7a4a64", "#4a6a2e"], size: 0.12, share: 0.2, long: 1.2 },
  },
  // a persimmon (kaki): an upright oval, glossy leaves turning flame red; its orange fruit hangs on after them
  persimmon: {
    seed: 167,
    profile: [[0, 0.55], [0.3, 0.95], [0.55, 1], [0.8, 0.8], [1, 0.3]],
    width: 0.95,
    clear: 0.16,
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
    fruit: { colors: ["#f07a18", "#e86a14", "#f58c22"], size: 0.045, form: "flat" },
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
    profile: [[0, 0.42], [0.3, 0.85], [0.55, 1], [0.8, 0.78], [1, 0.25]],
    width: 0.85,
    clear: 0.14,
    limbs: 5,
    stout: 0.02,
    crook: 0.3,
    density: 0.95,
    bark: "bark",
    barkTint: "#9c9082",
    body: ["#2a5128", "#3a6a31", "#4b7f3d"],
    leaves: ["#3f7037", "#4c7d3a", "#5d9548", "#36652e"],
    autumnBody: ["#8a3a1a", "#a8521f", "#c26a28"],
    autumnLeaves: ["#d0622a", "#c8442a", "#e0942e", "#b8302a", "#d4b03a"],
    leafSize: 0.13,
    shape: "ovate",
    leaf: 0.07,
    blossom: { body: ["#7d9a52", "#93ad62", "#c9d6b0"], leaves: ["#ffffff", "#fbf6f0", "#f6eef0"], greens: 0.55 },
    fruit: { colors: ["#c8c246", "#b5b03a", "#d6c258"], size: 0.045, long: 1.35, form: "pear" },
    cardFruit: { colors: ["#c8c246", "#b5b03a", "#d6c258"], size: 0.16, share: 0.22, long: 1.35 },
  },
  // a jacaranda: a broad umbrella of fine, feathered leaves; a haze of violet blossom
  jacaranda: {
    seed: 181,
    profile: [[0, 0.35], [0.4, 0.88], [0.7, 1], [0.9, 0.95], [1, 0.6]],
    width: 1.25,
    clear: 0.34,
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
    barkTint: "#aca494",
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
