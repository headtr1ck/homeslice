// Bushes, grown like the broadleaf trees (trees.ts): several stems from the ground instead of
// a trunk, branching towards clumps of leaf cards on the species' outline, through the year
// as the date (or the choice) says: flowers, berries, autumn colours, bare twigs.
import { TREE_STAGES, type TreeStage } from "../../model/seasons";
import type { Build } from "../modern";
import { broadleafTree, type Broadleaf } from "./trees";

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
  // big flowers, red with a dark eye and a long stamen, all summer long
  hibiscus: bush({
    seed: 419,
    profile: UPRIGHT,
    evergreen: true,
    width: 0.9,
    body: ["#1f3f1c", "#2a5025", "#36602e"],
    leaves: ["#2f5c2a", "#3c6c33", "#4a7c3c", "#28522a"],
    shape: "ovate",
    leaf: 0.1,
    blossom: { body: ["#2a5025", "#36602e", "#4a7c3c"], leaves: ["#d81f2a", "#e83a3a", "#c4161f", "#f04a42"], shape: "hibiscus", greens: 0.95, greenColors: ["#2f5c2a", "#3c6c33", "#4a7c3c"] },
  }),
  // a shrub rose: arching stems, small leaves; roses all summer, hips in autumn
  rose: bush({
    seed: 421,
    profile: MOUND,
    density: 1,
    body: ["#25461f", "#305628", "#3d6832"],
    leaves: ["#355f2c", "#426e34", "#4f7d3d", "#2e5428"],
    autumnBody: ["#6a3a1c", "#8a5024", "#a0682e"],
    autumnLeaves: ["#b0702e", "#9a5024", "#c48a3a", "#8a4a20"],
    shape: "ovate",
    leaf: 0.045,
    blossom: { body: ["#305628", "#3d6832", "#4f7d3d"], leaves: ["#d8345a", "#e85a7a", "#c42a4a", "#f07a92"], shape: "rose", greens: 0.85, greenColors: ["#355f2c", "#426e34", "#4f7d3d"] },
    cardFruit: { colors: ["#e0461e", "#c8321a", "#e8642a"], size: 0.09, share: 0.25, long: 1.3 },
  }),
  // big round heads of blue and violet flowers in summer, big leaves
  hydrangea: bush({
    seed: 431,
    profile: MOUND,
    density: 1.15,
    body: ["#28501f", "#346028", "#427232"],
    leaves: ["#3c702e", "#4a7e37", "#589040", "#326428"],
    autumnBody: ["#6a4a26", "#8a5e30", "#a07440"],
    autumnLeaves: ["#a87a3a", "#8a5a2e", "#c09048", "#b05a3a"],
    shape: "ovate",
    leaf: 0.14,
    blossom: { body: ["#346028", "#427232", "#589040"], leaves: ["#7a9ad8", "#9ab0e8", "#b49ad8", "#8a84d0", "#a8c0f0"], shape: "hydrangea", greens: 0.75, greenColors: ["#3c702e", "#4a7e37", "#589040"] },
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
    blossom: { body: ["#244a22", "#2e5a2b", "#416a36"], leaves: ["#c8508c", "#d86aa0", "#b8407c", "#e080b0"], shape: "truss", greens: 0.55, greenColors: ["#2c5228", "#365e2f", "#416a36"] },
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
  // arching twigs smothered in yellow stars in March, before any leaf
  forsythia: bush({
    seed: 443,
    profile: VASE,
    stems: 7,
    crook: 0.35,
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
    blossom: { body: ["#1f421d", "#285025", "#386630"], leaves: ["#e04a6a", "#f06a88", "#d8304e", "#f8a0b4"], shape: "rose", greens: 0.8, greenColors: ["#244a20", "#2e5828", "#386630"] },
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
    stems: 6,
    crook: 0.3,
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
  // a redcurrant: upright stems, lobed leaves; strings of red berries in early summer
  redcurrant: bush({
    seed: 503,
    profile: UPRIGHT,
    stems: 6,
    body: ["#2c4f26", "#3a6230", "#4b763d"],
    leaves: ["#4a7d36", "#5a8d41", "#3f6f30", "#68994b"],
    autumnBody: ["#6a5a24", "#86722c", "#9e8a38"],
    autumnLeaves: ["#b09a3a", "#c4a83e", "#9a8a30", "#c4703a"],
    shape: "maple",
    leaf: 0.06,
    cardFruit: { colors: ["#d0101e", "#e8202a", "#b80814"], size: 0.07, share: 0.45, cluster: 9, long: 1 },
  }),
};

export const BUILDERS: Record<string, Build> = {
  shrub: (b, w, d, h) => {
    // the stage the scene works out from the date (options.season), or the one chosen
    const chosen = b.options.season as TreeStage | undefined;
    const stage: TreeStage = chosen && (TREE_STAGES as readonly string[]).includes(chosen) ? chosen : "summer";
    broadleafTree(b, w, d, h, BUSHES[b.options.species ?? "cherry_laurel"] ?? BUSHES.cherry_laurel, stage);
  },
};
