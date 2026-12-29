// The "Modern" library: furniture Homeslice draws itself (render/modern.ts), fitted to
// each piece's size: a wider sofa gets more seats, a wardrobe more doors, a cube shelf
// more cells, a kitchen run more units. Each kind lists its finishes (the first is the
// default) and is placed as a furniture type (plan symbol, lights, defaults).

import { FIRST_TILES, TILE_SHAPES, tileLayout, tileSize } from "./tiles";
import type { FurnitureMount, FurnitureType } from "./types";

export interface ModernKind {
  id: string;
  type: FurnitureType;
  /** Width, depth, height in metres. */
  size: [number, number, number];
  mount?: FurnitureMount;
  elevation?: number;
  finishes: string[];
  /** A second colour (legs, frame, shade, base), the first is the default. */
  accents?: string[];
  /** The widths it is sold in (metres), offered in the editor; any other width still works. */
  widths?: number[];
  /** The heights it is made in (metres), offered in the editor like the widths. */
  heights?: number[];
  /**
   * Choices the drawing follows, each with its values (the first is the default), e.g.
   * `handle: ["bar", "knob", "handleless", "push"]`. A piece stores its choice as
   * `options: { handle: knob }`.
   */
  options?: Record<string, string[]>;
  /** Draws parts outside its outline in some of its choices (an open wall bed): the editor shows how far it reaches. */
  reach?: boolean;
  /** Seasonal decoration: the season it is put up for (model/seasons.ts), set on a new piece as `visible_during`. */
  season?: string;
  /**
   * Grows with its height (a tree): choosing one of its heights in the editor makes it this
   * many metres wide (and deep) per metre of height, so a sapling isn't as wide as an old tree.
   */
  grows?: number;
  /**
   * Measures of its own beside its size (a tree's), given among its options as numbers in place of
   * what follows from its height: age (0 young – 100 old), trunk (its thickness in metres), crown_from
   * (metres from the ground to its crown); crown: fill makes the crown as wide as the piece.
   */
  measures?: Measure[];
  /** The option that changes how it looks from above (a sink or a hob in a base unit): the plan has a picture per choice. */
  planBy?: string;
  /** The option whose choices look most unlike each other (a tree's species): the inspector shows a small picture of each. */
  pictures?: string;
  /** Choices that grow to their own height (a bed of sunflowers, one of crocuses): choosing one in the editor sets the piece's height. */
  heightBy?: { option: string; heights: Record<string, number> };
  /** Choices with a size of their own (one monitor, three): choosing one in the editor gives the piece its width, depth and height. */
  sizeBy?: { option: string; sizes: Record<string, [number, number, number]> };
  /** Choices with a first finish of their own, or a whole list (a wooden boardwalk among stone paths: no teak gravel); the others: the piece's. */
  finishBy?: { option: string; finishes: Record<string, string | string[]> };
  /** Choices that grow wider or narrower than `grows` (a stone pine's umbrella, a cypress's pencil): metres wide per metre of height. */
  growsBy?: { option: string; grows: Record<string, number> };
}

/** Whether a pictured choice looks just like the piece's own picture: its first (but a tree's shows it in flower). */
export const picturedAlready = (kind: ModernKind, value: string) => !kind.options?.season && kind.options?.[kind.pictures!]?.[0] === value;

export type Measure = "age" | "trunk" | "crown_from" | "crown";

/** The size a piece has for its options (width, depth, height): a choice's own, else the kind's. */
export function sizeOf(kind: ModernKind, options: Record<string, string> = {}): [number, number, number] {
  const by = kind.sizeBy;
  return (by && by.sizes[options[by.option] ?? kind.options![by.option][0]]) ?? kind.size;
}

/** The finish a piece has when none is chosen: its look's own, else the first. */
export function finishOf(kind: ModernKind, options: Record<string, string> = {}): string {
  return [lookFinish(kind, options) ?? kind.finishes].flat()[0];
}

/** The finishes to choose from: its look's own, else the piece's. */
export function finishesOf(kind: ModernKind, options: Record<string, string> = {}): string[] {
  const own = lookFinish(kind, options);
  return Array.isArray(own) ? own : kind.finishes;
}

const lookFinish = ({ finishBy: by, options: all }: ModernKind, options: Record<string, string>) => by?.finishes[options[by.option] ?? all![by.option][0]];

/** How wide a piece that grows (a tree) is per metre of its height, for its options (its species). */
export function growthOf(kind: ModernKind, options: Record<string, string> = {}): number | undefined {
  const by = kind.growsBy;
  const chosen = by ? (options[by.option] ?? kind.options?.[by.option]?.[0]) : undefined;
  return (chosen !== undefined ? by!.grows[chosen] : undefined) ?? kind.grows;
}

/** The flowers a flower bed is planted with (render/modern/flowerbed.ts), a mixed border first. */
const FLOWER_SPECIES = ["mixed", "tulip", "daffodil", "crocus", "iris", "allium", "peony", "poppy", "foxglove", "lavender", "coneflower", "sunflower", "dahlia"];

/** Colours of the finishes (wood, lacquer, fabric, stone). */
export const FINISHES: Record<string, string> = {
  white: "#eeece8",
  oak: "#c9a47c",
  walnut: "#6e4b33",
  birch: "#dcc8a4",
  pine: "#d9b070",
  beech: "#cc9f78",
  cherry: "#a5633f",
  teak: "#9a6a3c",
  oak_dark: "#4f3a2b",
  black: "#2b2c2e",
  anthracite: "#45484d",
  grey: "#8d9299",
  beige: "#d6c9b2",
  sand: "#c4b08f",
  green: "#5d7a60",
  blue: "#4d6a88",
  terracotta: "#b5683f",
  pink: "#d4a19b",
  yellow: "#e2c33a",
  brown: "#6b4a35",
  concrete: "#a8a59f",
  marble: "#e6e3dd",
  red: "#a8322d",
  silver: "#b9bdc2",
  brass: "#b5955a",
  chrome: "#c9cdd1",
  autumn: "#c98a3a",
  terrazzo: "#dcd7cf",
  granite: "#6f7072",
  marble_black: "#2c2d31",
};

/** The woods, each with its own grain (render/modern.ts SHARED). A piece that offers oak and walnut offers them all. */
export const WOODS = ["oak", "walnut", "birch", "pine", "beech", "cherry", "teak", "oak_dark"];
/** Finishes with a texture: which of the surfaces' (render/finishes.ts) it is. */
export const TEXTURED: Record<string, string> = { ...Object.fromEntries(WOODS.map((w) => [w, `veneer_${w}`])), marble: "marble", marble_black: "marble_black", granite: "granite", concrete: "concrete", terrazzo: "terrazzo" };
const withWoods = (list: string[]) => (list.includes("oak") && list.includes("walnut") ? list.flatMap((f) => (f === "walnut" ? WOODS.filter((w) => w === f || !list.includes(w)) : [f])) : list);

const WOOD = ["oak", "white", "walnut", "black", "anthracite"];
export const FABRIC = ["grey", "beige", "anthracite", "green", "blue", "terracotta", "pink"];
const LAMP = ["black", "white", "oak", "sand"];
const POT = ["white", "terracotta", "anthracite", "concrete", "sand", "green", "pink", "black"];
const WORKTOP = ["marble", "marble_black", "granite", "concrete", "terrazzo", "white", "oak", "black", "anthracite"];
const TAPS = ["chrome", "black", "brass"];
const HANDLES = ["black", "chrome", "brass", "oak"];
/** Every kitchen cabinet's colours, so units, shelves and panels match; `own` first (its default). */
const CABINET = ["white", "anthracite", "oak", "walnut", "green", "blue", "black", "grey", "beige", "concrete", "marble", "terrazzo"];
const cabinet = (own = "white") => [own, ...CABINET.filter((x) => x !== own)];
const PAVING = ["concrete", "grey", "sand", "anthracite", "terracotta", "white"];
const PAINT = ["silver", "white", "black", "anthracite", "blue", "red", "green"];

const k = (id: string, type: FurnitureType, size: [number, number, number], finishes: string[], more: Partial<ModernKind> = {}): ModernKind => ({ id, type, size, finishes: withWoods(finishes), ...more, ...(more.accents ? { accents: withWoods(more.accents) } : {}),
  ...(more.finishBy ? { finishBy: { ...more.finishBy, finishes: Object.fromEntries(Object.entries(more.finishBy.finishes).map(([look, own]) => [look, Array.isArray(own) ? withWoods(own) : own])) } } : {}),
});

/** A rug's patterns: each with its picture in the editor and on the plan. */
const RUG = (pattern: string[]): Partial<ModernKind> => ({ options: { pattern }, planBy: "pattern", pictures: "pattern" });

/**
 * One thing in several looks (a bicycle, a cargo bike): each with its own size (none: the
 * piece's own), its picture in the editor and on the plan. Things the first look's picture
 * doesn't stand for are pieces of their own.
 */
const FAMILY = (option: string, sizes: Record<string, [number, number, number] | null>): Partial<ModernKind> => {
  const own = Object.entries(sizes).filter((x): x is [string, [number, number, number]] => !!x[1]);
  return { options: { [option]: Object.keys(sizes) }, planBy: option, pictures: option, ...(own.length ? { sizeBy: { option, sizes: Object.fromEntries(own) } } : {}) };
};

/** Light tiles: each shape's first figure at its real size; the whole of it turned if one likes (model/tiles.ts). */
const LIGHT_TILES = ((): Partial<ModernKind> => {
  const family = FAMILY("shape", Object.fromEntries(TILE_SHAPES.map((s) => { const [w, h] = tileSize(tileLayout(s, FIRST_TILES[s])); return [s, [Math.round(w * 1000) / 1000, 0.03, Math.round(h * 1000) / 1000]]; })));
  return { ...family, options: { ...family.options, turn: ["level", "upright"] } };
})();

/** Switches and sockets side by side: the plate as wide as they are. */
const GANGS = (depth: number): ModernKind["sizeBy"] => ({ option: "gangs", sizes: Object.fromEntries([0.086, 0.157, 0.228, 0.299].map((w, i) => [String(i + 1), [w, depth, 0.086]])) });

/** A parasol's cloth: spread, or let down and tied. */
const CLOTH: Partial<ModernKind> = { options: { cloth: ["open", "closed"] }, planBy: "cloth" };

/** What lies on a sofa, and what stands on a desk. */
const CUSHIONS: Partial<ModernKind> = { options: { cushions: ["scatter", "none", "throw"] }, planBy: "cushions" };
const SETUP = ["monitor", "dual", "laptop", "empty"];

/** Kitchen units come in these widths. */
const UNIT = [0.3, 0.45, 0.5, 0.6, 0.8, 0.9, 1.0, 1.2];
/** How fronts open (render/modern.ts fronts), the piece's own way first. */
const HANDLE = { handle: ["bar", "knob", "handleless", "push"] };
/** A bed's choices (the first of each is how it is drawn by default). */
const BED = {
  base: ["legs", "platform", "boxspring", "storage", "floor", "futon"],
  legs: ["tapered", "block", "metal", "turned"],
  headboard: ["upholstered", "tufted", "wingback", "panel", "slatted", "rattan", "none"],
  top: ["none", "posts", "canopy", "crown", "house"],
  cover: ["duvet", "quilt", "throw", "bare"],
  linen: ["white", "grey", "beige", "green", "blue", "pink", "terracotta"],
};
const KNOB = { handle: ["knob", "bar", "handleless", "push"] };
const PUSH = { handle: ["push", "bar", "knob", "handleless"] };
/** What a base unit has behind its fronts and in its worktop (render/modern.ts kitchen_base, TOPS). */
const BASE_FRONTS = ["drawer_door", "door", "drawers_2", "drawers_3", "panel_drawer", "oven", "dishwasher_integrated", "dishwasher_semi", "dishwasher_free", "washer", "dryer", "shelves"];
/** What a tall unit has behind its fronts, from the plinth up (render/modern.ts kitchen_tall). */
const TALL_FRONTS = ["doors", "drawers_doors", "dishwasher", "oven", "oven_microwave", "oven_steam", "coffee", "fridge", "fridge_freezer", "apothecary", "niche"];
/** A modular wardrobe's fronts, from the bottom up (render/modern/bedroom-kids.ts WARDROBE_LAYOUTS). */
const WARDROBE_FRONTS = ["doors", "drawer_doors", "drawers_2_doors", "drawers_3_doors", "door_shelf_door", "doors_top", "glass", "shelves", "rail"];
/** Which side a single door hinges on, seen from the front. */
const HINGE = { hinge: ["left", "right"] };
/** Heights a tree is offered in, from a sapling to a giant (its branches follow its height). */
const TREE_HEIGHTS = [1, 2, 3, 5, 7, 10, 12, 15];
/** A tree grown another way (its randomness seeded differently): click through until one suits the spot. */
const VARIANT = { variant: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] };
/** A hedge's stages through the year (its species decides which it has). */
const HEDGE_SEASONS = ["auto", "budding", "blossom", "summer", "fruit", "autumn", "falling", "winter"];
const BASE_TOPS = ["none", "sink", "hob_gas", "hob_ceran", "hob_electric", "hob_downdraft"];

/**
 * Pieces that became a look of another as they were (a quadrant shower: a shower): the piece,
 * the option, and by look the older name, under which its drawing still is (render/modern.ts).
 */
export const MERGED: Record<string, { option: string; was: Record<string, string> }> = {
  shower_glass: { option: "style", was: { walk_in: "shower_walk_in", bench: "shower_large", niche: "shower_niche", corner: "shower_corner", quadrant: "shower_quadrant" } },
  bathtub: { option: "style", was: { oval: "bathtub_oval", squared: "bathtub_square", round: "bathtub_round", built_in: "bathtub_built_in", corner: "bathtub_corner" } },
  toilet_wall: { option: "style", was: { wall_square: "toilet_wall_square", floor_round: "toilet_floor", floor_square: "toilet_floor_square", prewall: "toilet_prewall" } },
  bidet: { option: "style", was: { squared: "bidet_square", standing: "bidet_floor" } },
  sink_wall: { option: "style", was: { squared: "sink_wall_square", cloakroom: "sink_wall_small", column: "sink_pedestal" } },
  sink_large: { option: "style", was: { square_bowl: "sink_counter_square" } },
  vanity: { option: "style", was: { squared: "vanity_square", double: "vanity_double" } },
  mailbox: { option: "style", was: { classic: "letter_box" } },
  mailbox_post: { option: "style", was: { classic: "letter_box_post" } },
  dresser: { option: "style", was: { low: "chest_low", tall: "chest_tall" } },
  radiator_panel: { option: "style", was: { smooth: "radiator_flat", vertical: "radiator_vertical", tube: "radiator_tube", convector: "radiator_convector" } },
  ac_split: { option: "style", was: { squared: "ac_wall_design" } },
  speaker_inwall_round: { option: "shape", was: { square: "speaker_inwall_square", rect: "speaker_inwall_rect" } },
  speaker_ceiling_round: { option: "shape", was: { square: "speaker_ceiling_square" } },
  robot_dock: { option: "style", was: { emptying: "robot_dock_empty", washing: "robot_dock_wash" } },
  robot_mower: { option: "style", was: { awd: "robot_mower_awd", wire_free: "robot_mower_vision" } },
  rug: { option: "pattern", was: { persian: "rug_persian", berber: "rug_berber", shaggy: "rug_shaggy" } },
  pool: { option: "style", was: { frame_pool: "pool_frame", steel_wall: "pool_steel_wall", inflatable: "pool_quickup" } },
  mirror_wall: { option: "shape", was: { round: "mirror_round" } },
  fence_slats: { option: "style", was: { picket: "fence_picket", planks: "fence_planks" } },
  path_paving: { option: "surface", was: { stepping: "path_stepping", boardwalk: "path_boardwalk", gravel: "path_gravel" } },
};

/**
 * Pieces that became a choice of another: older houses still name them, and they are
 * drawn (and edited) as that piece with these options.
 */
export const FOLDED: Record<string, { kind: string; options: Record<string, string>; renamed?: Record<string, Record<string, string>> }> = {
  kitchen_drawers: { kind: "kitchen_base", options: { fronts: "drawers_3" } },
  kitchen_oven: { kind: "kitchen_base", options: { fronts: "oven" } },
  kitchen_dishwasher: { kind: "kitchen_base", options: { fronts: "dishwasher_integrated" } },
  // the sink unit had its own fronts: doors, or a drawer under a panel
  kitchen_sink_unit: { kind: "kitchen_base", options: { top: "sink", fronts: "door" }, renamed: { fronts: { doors: "door", drawer: "panel_drawer" } } },
  kitchen_hob_gas: { kind: "kitchen_base", options: { top: "hob_gas", fronts: "oven" } },
  kitchen_hob_ceran: { kind: "kitchen_base", options: { top: "hob_ceran", fronts: "oven" } },
  kitchen_hob_electric: { kind: "kitchen_base", options: { top: "hob_electric", fronts: "oven" } },
  kitchen_hob_downdraft: { kind: "kitchen_base", options: { top: "hob_downdraft", fronts: "drawers_2" } },
  kitchen_pantry: { kind: "kitchen_tall", options: { fronts: "doors" } },
  kitchen_pantry_mid: { kind: "kitchen_tall", options: { fronts: "doors" } },
  kitchen_tall_fridge: { kind: "kitchen_tall", options: { fronts: "fridge_freezer" } },
  kitchen_tall_oven: { kind: "kitchen_tall", options: { fronts: "oven_microwave" } },
  // the wardrobes became one modular frame: its doors follow its width (one per half metre)
  wardrobe_1door: { kind: "wardrobe", options: { fronts: "doors" } },
  wardrobe_2door: { kind: "wardrobe", options: { fronts: "doors" } },
  wardrobe_3door: { kind: "wardrobe", options: { fronts: "doors" } },
  wardrobe_4door: { kind: "wardrobe", options: { fronts: "doors" } },
  wardrobe_mirror: { kind: "wardrobe", options: { fronts: "doors", mirror: "doors" } },
  wardrobe_drawers: { kind: "wardrobe", options: { fronts: "drawers_2_doors" } },
  wardrobe_top: { kind: "wardrobe", options: { fronts: "doors_top" } },
  // the trees became two, broadleaf and conifer, their species a choice
  tree_birch: { kind: "tree_deciduous", options: { species: "birch" } },
  tree_fruit: { kind: "tree_deciduous", options: { species: "apple" } },
  tree_pine: { kind: "tree_conifer", options: { species: "pine" } },
  // the bushes became one, their species a choice
  rose_bush: { kind: "shrub", options: { species: "rose" } },
  hydrangea: { kind: "shrub", options: { species: "hydrangea" } },
  bamboo: { kind: "shrub", options: { species: "bamboo" } },
  ornamental_grass: { kind: "shrub", options: { species: "miscanthus" } },
  // the flower beds became one, their flower a choice
  lavender: { kind: "flower_bed", options: { species: "lavender", edging: "none" } },
  ...Object.fromEntries(Object.entries(MERGED).flatMap(([kind, { option, was }]) => Object.entries(was).map(([look, old]) => [old, { kind, options: { [option]: look } }]))),
};

/** A built-in piece by its name, older names included: the piece and the options they stand for. */
export function resolveKind(id: string, chosen: Record<string, string | number> = {}): { id: string; options: Record<string, string> } {
  const options = Object.fromEntries(Object.entries(chosen).map(([k, v]) => [k, String(v)]));
  const folded = FOLDED[id];
  if (!folded) return { id, options };
  const own = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, folded.renamed?.[k]?.[v] ?? v]));
  return { id: folded.kind, options: { ...folded.options, ...own } };
}

export const MODERN_GROUPS: { id: string; kinds: ModernKind[] }[] = [
  {
    id: "seating",
    kinds: [
      k("sofa", "sofa", [2.2, 0.95, 0.8], FABRIC, { widths: [1.6, 1.8, 2.2, 2.5], accents: ["black", "oak", "brass", "chrome"], options: { style: ["modern", "chesterfield", "channel"], ...CUSHIONS.options }, planBy: "style", pictures: "style" }),
      k("sofa_corner", "sofa_corner", [2.8, 1.9, 0.8], FABRIC, { accents: ["black", "oak", "brass", "chrome"], ...CUSHIONS }),
      k("sofa_chaise", "sofa_corner", [2.6, 1.6, 0.8], FABRIC, { accents: ["black", "oak", "brass", "chrome"], ...CUSHIONS }),
      k("sofa_u", "sofa_corner", [3.4, 2.1, 0.8], FABRIC, { accents: ["black", "oak", "brass", "chrome"], ...CUSHIONS }),
      k("sofa_midcentury", "sofa", [2.0, 0.85, 0.8], FABRIC, { accents: ["walnut", "oak", "black"], ...CUSHIONS }),
      k("sofa_modular", "sofa", [3.0, 1.05, 0.72], FABRIC, CUSHIONS),
      k("sofa_bed", "sofa", [2.0, 0.95, 0.85], FABRIC, { options: { position: ["closed", "open"] }, reach: true }),
      k("daybed", "sofa", [2.0, 0.9, 0.72], FABRIC, { accents: ["oak", "walnut", "black", "white"] }),
      k("chaise_longue", "sofa", [1.7, 0.72, 0.82], FABRIC, { accents: ["black", "oak", "brass", "chrome"], ...FAMILY("style", { classic: null, wave: [1.75, 0.6, 0.85] }) }),
      k("armchair", "armchair", [0.85, 0.85, 0.8], FABRIC, { accents: ["black", "oak", "brass", "chrome"] }),
      k("armchair_wingback", "armchair", [0.8, 0.85, 1.05], FABRIC, { accents: ["walnut", "oak", "black", "brass"] }),
      k("armchair_club", "armchair", [0.9, 0.9, 0.78], ["brown", "black", "terracotta", "green", "beige"]),
      k("armchair_chesterfield", "armchair", [1.0, 0.9, 0.75], ["brown", "green", "black", "terracotta", "blue"]),
      k("armchair_cocktail", "armchair", [0.7, 0.75, 0.78], FABRIC, { accents: ["brass", "black", "oak"] }),
      k("armchair_barrel", "armchair", [0.75, 0.75, 0.75], FABRIC, { accents: ["oak", "walnut", "black", "brass"] }),
      k("armchair_slipper", "armchair", [0.65, 0.75, 0.82], FABRIC, { accents: ["oak", "walnut", "black", "brass"] }),
      k("armchair_swivel", "armchair", [0.8, 0.8, 0.78], FABRIC, { accents: ["chrome", "black", "brass"] }),
      k("armchair_rattan", "armchair", [0.75, 0.8, 0.8], ["sand", "brown", "black"], { accents: FABRIC }),
      k("armchair_bentwood", "armchair", [0.68, 0.82, 1.0], ["oak", "walnut", "black", "white"], { accents: ["beige", "grey", "anthracite", "green", "blue", "terracotta"] }),
      k("recliner", "armchair", [0.85, 0.95, 1.05], ["grey", "brown", "black", "beige", "anthracite"]),
      k("lounge_chair", "armchair", [0.85, 0.85, 0.85], ["black", "beige", "terracotta", "grey"], { accents: ["walnut", "oak", "black"] }),
      k("lounge_ottoman", "stool", [0.65, 0.55, 0.42], ["black", "beige", "terracotta", "grey"], { accents: ["walnut", "oak", "black"] }),
      k("rocking_chair", "armchair", [0.6, 0.9, 0.95], ["oak", "walnut", "white", "black"]),
      k("egg_chair", "armchair", [1.0, 1.0, 1.95], ["sand", "black", "white"], { accents: ["black", "white"] }),
      k("papasan_chair", "armchair", [1.1, 1.1, 0.85], ["sand", "white", "black"], { accents: FABRIC }),
      k("bean_bag", "armchair", [0.85, 0.85, 0.7], FABRIC, { options: { shape: ["sack", "lounger"] }, planBy: "shape" }),
      k("pouf", "stool", [0.5, 0.5, 0.4], FABRIC, FAMILY("shape", { round: [0.5, 0.5, 0.4], cube: [0.45, 0.45, 0.42], cushion: [0.65, 0.65, 0.16] })),
    ],
  },
  {
    id: "living",
    kinds: [
      k("coffee_table", "coffee_table", [1.2, 0.6, 0.4], WOOD, { widths: [0.9, 1.2], accents: ["black", "oak", "brass", "white"] }),
      k("coffee_table_round", "coffee_table", [0.8, 0.8, 0.38], WOOD),
      k("coffee_table_block", "coffee_table", [1.1, 0.7, 0.32], ["concrete", "terrazzo", "oak", "white", "marble", "black"]),
      k("coffee_tables_nested", "coffee_table", [1.0, 0.65, 0.45], ["oak", "walnut", "black", "white", "marble"], { accents: ["black", "brass", "chrome"] }),
      k("side_table", "side_table", [0.45, 0.45, 0.52], ["black", "oak", "white", "marble", "terrazzo"], { widths: [0.45, 0.55], accents: ["black", "brass", "chrome", "white"] }),
      k("sideboard", "shelf", [1.6, 0.45, 0.8], WOOD, { options: HANDLE }),
      k("display_cabinet", "shelf", [1.0, 0.42, 1.9], WOOD, { accents: HANDLES }),
      k("tv_board", "shelf", [1.8, 0.4, 0.45], WOOD, { widths: [1.2, 1.8, 2.4], accents: ["black", "oak", "brass"] }),
      k("tv_board_wall", "shelf", [1.8, 0.38, 0.32], WOOD, { widths: [1.2, 1.8, 2.4], mount: "wall", elevation: 0.35 }),
      k("bookshelf", "shelf", [0.8, 0.3, 2.0], WOOD, { widths: [0.4, 0.8], heights: [1.06, 2.02, 2.37] }),
      k("bookshelf_wide", "shelf", [1.6, 0.35, 2.1], WOOD, { options: KNOB }),
      k("bookshelf_low", "shelf", [1.2, 0.3, 0.8], WOOD),
      k("bookshelf_grid", "shelf", [1.5, 0.35, 1.8], WOOD),
      k("bookshelf_ladder", "shelf", [0.7, 0.42, 1.8], ["oak", "white", "black", "walnut"]),
      k("bookshelf_wall", "shelf", [1.2, 0.22, 0.9], ["oak", "white", "black", "walnut"], { mount: "wall", elevation: 1.0 }),
      k("cube_shelf", "shelf", [0.77, 0.39, 1.47], ["white", "oak", "black", "walnut"], { widths: [0.42, 0.77, 1.12, 1.47, 1.82], heights: [0.42, 0.77, 1.12, 1.47, 1.82] }),
      k("shelving_wood", "shelf", [0.89, 0.3, 1.79], ["oak", "white", "walnut", "black"], { widths: [0.48, 0.89, 1.74], heights: [1.24, 1.79, 2.26] }),
      k("fireplace_stove", "item", [0.55, 0.45, 2.4], ["black", "anthracite", "red"], FAMILY("fuel", { wood: null, pellet: null })),
      k("media_wall", "tv", [3.0, 0.42, 2.4], ["oak", "walnut", "white", "anthracite", "black"]),
      k("basket", "item", [0.44, 0.44, 0.36], ["sand", "white", "grey", "brown", "black"], FAMILY("holds", { blankets: null, cushions: null, firewood: [0.44, 0.44, 0.42], toys: null, empty: null })),
      k("fireplace_wall", "item", [1.6, 0.4, 1.3], ["white", "concrete", "anthracite"]),
      k("fireplace_open", "item", [1.5, 0.45, 1.2], ["white", "concrete", "sand", "terracotta", "anthracite"], { accents: ["oak", "walnut", "white", "marble", "black"] }),
      k("fireplace_glass", "item", [1.0, 0.55, 2.4], ["anthracite", "white", "concrete", "black"]),
    ],
  },
  {
    id: "media",
    kinds: [
      k("tv_stand", "tv", [1.6, 0.4, 1.3], WOOD),
      k("tv_wall", "tv", [1.45, 0.06, 0.84], ["black"], { mount: "wall", elevation: 1.0 }),
      k("tv_frame", "tv", [1.45, 0.03, 0.83], ["terracotta", "blue", "green", "sand"], { mount: "wall", elevation: 1.0, accents: ["oak", "white", "black", "walnut"] }),
      k("projector", "item", [0.35, 0.3, 0.35], ["white", "black"], { mount: "ceiling" }),
      k("projector_table", "item", [0.3, 0.24, 0.11], ["white", "black", "silver"], FAMILY("throw", { standard: [0.3, 0.24, 0.11], ultra_short: [0.55, 0.35, 0.14] })),
      k("projector_screen", "tv", [2.4, 0.08, 1.6], ["white", "black"], { mount: "wall", elevation: 0.8 }),
      k("soundbar", "item", [0.95, 0.11, 0.07], ["black", "white"], { mount: "wall", elevation: 0.85 }),
      k("speaker_floor", "item", [0.22, 0.3, 1.0], ["black", "walnut", "white"]),
      k("speaker_shelf", "item", [0.18, 0.24, 0.3], ["black", "white", "walnut"], FAMILY("placement", { shelf: [0.18, 0.24, 0.3], stand: [0.26, 0.3, 1.0] })),
      k("speaker_centre", "item", [0.5, 0.28, 0.17], ["black", "white", "walnut"]),
      k("speaker_subwoofer", "item", [0.38, 0.4, 0.4], ["black", "white", "walnut"]),
      k("av_receiver", "item", [0.43, 0.38, 0.16], ["black", "silver"]),
      k("hifi_rack", "shelf", [0.6, 0.42, 0.9], ["black", "oak", "walnut", "white"], { accents: ["black", "chrome", "brass"], ...FAMILY("holds", { hifi: null, records: null, consoles: null }) }),
      k("speaker_inwall_round", "item", [0.22, 0.03, 0.22], ["white", "black"], { mount: "wall", elevation: 1.6, ...FAMILY("shape", { round: [0.22, 0.03, 0.22], square: [0.24, 0.03, 0.24], rect: [0.2, 0.03, 0.3] }) }),
      k("speaker_ceiling_round", "item", [0.22, 0.22, 0.03], ["white", "black", "silver"], { mount: "ceiling", ...FAMILY("shape", { round: [0.22, 0.22, 0.03], square: [0.22, 0.22, 0.03] }) }),
      k("cinema_seats", "sofa", [2.4, 1.0, 1.05], ["black", "anthracite", "grey", "terracotta", "beige"]),
      k("record_player", "item", [0.45, 0.35, 0.13], ["walnut", "black", "white", "oak"]),
      k("game_console", "item", [0.3, 0.27, 0.1], ["white", "black"]),
    ],
  },
  {
    id: "dining",
    kinds: [
      k("dining_table", "table", [1.8, 0.9, 0.75], ["oak", "walnut", "white", "black"], { accents: ["black", "oak", "walnut", "white", "chrome"] }),
      k("dining_table_round", "table", [1.1, 1.1, 0.75], ["oak", "walnut", "white", "black", "marble"], { accents: ["black", "oak", "walnut", "white", "marble"] }),
      k("dining_table_oval", "table", [2.0, 1.05, 0.75], ["oak", "walnut", "white", "black", "marble"], { accents: ["black", "oak", "white", "walnut"] }),
      k("dining_table_legs", "table", [2.0, 1.0, 0.75], WOOD, { accents: ["oak", "black", "walnut", "white"] }),
      k("dining_table_glass", "table", [1.6, 0.9, 0.75], ["white"], { accents: ["chrome", "black", "brass"] }),
      k("bar_table", "table", [0.7, 0.7, 1.06], ["oak", "walnut", "white", "black", "marble"], { accents: ["black", "white", "chrome", "brass"], ...FAMILY("style", { pedestal: [0.7, 0.7, 1.06], frame: [1.4, 0.7, 1.06], wall: [1.4, 0.4, 1.06] }) }),
      k("folding_table", "table", [0.9, 0.55, 0.75], ["white", "oak", "walnut", "black"], { accents: ["black", "white", "silver"], ...FAMILY("fold", { open: [0.9, 0.55, 0.75], closed: [0.9, 0.08, 0.75] }) }),
      k("chair_wood", "chair", [0.45, 0.5, 0.8], ["oak", "walnut", "black"]),
      k("chair_shell", "chair", [0.48, 0.53, 0.8], ["white", "black", "grey", "green", "terracotta", "sand"], { accents: ["oak", "black", "chrome", "walnut"] }),
      k("chair_upholstered", "chair", [0.5, 0.58, 0.88], FABRIC, { accents: ["oak", "walnut", "black", "brass"] }),
      k("chair_cantilever", "chair", [0.46, 0.56, 0.82], ["black", "grey", "beige", "anthracite", "terracotta", "green"], { accents: ["chrome", "black", "brass"] }),
      k("chair_spindle", "chair", [0.5, 0.52, 0.9], ["oak", "walnut", "black", "white", "green"]),
      k("chair_wishbone", "chair", [0.55, 0.51, 0.76], ["oak", "walnut", "black", "white"]),
      k("chair_folding", "chair", [0.45, 0.5, 0.8], ["oak", "black", "white"], { accents: ["black", "chrome", "white"] }),
      k("dining_armchair", "chair", [0.58, 0.55, 0.8], FABRIC, { accents: ["oak", "walnut", "black", "brass"] }),
      k("chair_arm_wood", "chair", [0.56, 0.54, 0.92], ["oak", "walnut", "black", "white"], { accents: FABRIC }),
      k("dining_bench", "bench", [1.6, 0.38, 0.45], ["oak", "walnut", "black", "white"], FAMILY("shape", { straight: [1.6, 0.38, 0.45], back: [1.6, 0.55, 0.88] })),
      k("corner_bench", "bench", [1.9, 1.5, 0.88], ["oak", "walnut", "black", "white"]),
      k("bar_stool", "stool", [0.4, 0.4, 0.75], ["black", "oak", "white"], { accents: ["black", "brass", "chrome"] }),
      k("bar_stool_back", "stool", [0.45, 0.45, 1.0], FABRIC, { accents: ["black", "brass", "oak", "chrome"] }),
      k("stool_wood", "stool", [0.35, 0.35, 0.45], ["oak", "walnut", "black", "white"]),
    ],
  },
  {
    id: "kitchen",
    kinds: [
      k("kitchen", "kitchen", [3.0, 0.62, 0.91], cabinet(), { accents: WORKTOP, options: PUSH }),
      k("kitchen_island", "kitchen", [2.4, 1.0, 0.92], cabinet(), { accents: WORKTOP, options: { top: ["none", "sink", "hob_ceran", "hob_gas", "hob_downdraft"] }, planBy: "top" }),
      k("kitchen_base", "kitchen", [0.6, 0.62, 0.91], cabinet(), { accents: WORKTOP, widths: UNIT, options: { top: BASE_TOPS, fronts: BASE_FRONTS, ...HANDLE, ...HINGE }, planBy: "top" }),
      k("kitchen_corner", "kitchen", [1.0, 1.0, 0.91], cabinet(), { accents: WORKTOP, options: HANDLE }),
      k("kitchen_tall", "kitchen", [0.6, 0.62, 2.2], cabinet(), { widths: [0.3, 0.45, 0.5, 0.6], heights: [1.45, 2.0, 2.2], options: { fronts: TALL_FRONTS, ...HANDLE, ...HINGE } }),
      // a board on a unit's open side, often in another colour: as tall as a base, mid-height or tall unit
      k("kitchen_panel", "kitchen", [0.02, 0.62, 0.91], cabinet("oak"), { heights: [0.91, 1.45, 2.2] }),
      k("kitchen_upper", "kitchen_upper", [0.6, 0.35, 0.72], cabinet(), { mount: "wall", elevation: 1.45, widths: UNIT, options: { ...HANDLE, ...HINGE } }),
      k("kitchen_upper_glass", "kitchen_upper", [0.8, 0.35, 0.72], cabinet(), { mount: "wall", elevation: 1.45, widths: UNIT }),
      k("kitchen_upper_open", "kitchen_upper", [0.8, 0.25, 0.72], cabinet("oak"), { mount: "wall", elevation: 1.45, widths: UNIT }),
      k("kitchen_hood", "kitchen_upper", [0.9, 0.5, 1.0], ["silver", "black", "white"], { mount: "wall", elevation: 1.55, widths: [0.6, 0.9, 1.2], options: { style: ["chimney", "angled", "flat"] } }),
      k("hood_island", "kitchen_upper", [0.9, 0.6, 1.0], ["silver", "black", "white", "anthracite"], { mount: "ceiling", ...FAMILY("style", { box: [0.9, 0.6, 1.0], cylinder: [0.4, 0.4, 1.0], glass: [0.9, 0.6, 1.0] }) }),
      k("kitchenette", "kitchen", [1.0, 0.6, 0.91], cabinet(), { accents: WORKTOP, widths: [1.0, 1.2, 1.5] }),
      k("range_cooker", "kitchen", [0.9, 0.6, 0.91], ["black", "white", "anthracite", "green", "blue", "red", "silver"], { accents: ["chrome", "brass", "black"] }),
      k("fridge_freestanding", "fridge", [0.6, 0.66, 1.85], ["silver", "white", "black", "anthracite", "blue", "red"], FAMILY("style", { modern: null, retro: [0.6, 0.68, 1.5], freezer: [0.6, 0.65, 1.85], drinks: [0.6, 0.6, 1.85] })),
      k("fridge_double", "fridge", [0.91, 0.72, 1.78], ["silver", "black", "white"], FAMILY("doors", { side: null, french: null })),
      k("wine_fridge", "fridge", [0.6, 0.58, 0.85], ["black", "silver"]),
      k("water_cooler", "item", [0.32, 0.32, 1.3], ["white", "black", "silver"]),
      k("kitchen_bin", "item", [0.3, 0.3, 0.65], ["silver", "black", "white"]),
      k("waste_sorting", "item", [0.66, 0.34, 0.6], ["silver", "black", "white"]),
      k("kitchen_trolley", "item", [0.6, 0.42, 0.9], ["white", "black", "oak"], { accents: ["chrome", "black"] }),
      k("bar_cart", "item", [0.7, 0.42, 0.82], ["black", "white", "oak"], { accents: ["brass", "black", "chrome"] }),
    ],
  },
  {
    id: "worktop",
    kinds: [
      k("microwave", "item", [0.48, 0.38, 0.28], ["silver", "black", "white"]),
      k("coffee_automatic", "item", [0.26, 0.44, 0.37], ["black", "silver", "anthracite", "white"], { accents: ["chrome", "black"] }),
      k("coffee_capsule", "item", [0.14, 0.38, 0.27], ["black", "red", "white", "silver"]),
      k("coffee_portafilter", "item", [0.38, 0.42, 0.4], ["silver", "black", "white", "red"]),
      k("kettle", "item", [0.22, 0.17, 0.25], ["silver", "black", "white", "red", "green"]),
      k("toaster", "item", [0.3, 0.18, 0.2], ["silver", "black", "white", "red", "green"]),
      k("air_fryer", "item", [0.3, 0.38, 0.32], ["black", "white"]),
      k("stand_mixer", "item", [0.35, 0.3, 0.36], ["red", "white", "black", "silver", "green", "blue"]),
      k("food_processor", "item", [0.33, 0.33, 0.34], ["white", "black"]),
      k("blender", "item", [0.18, 0.18, 0.42], ["black", "white", "silver", "red", "green"]),
      k("rice_cooker", "item", [0.3, 0.3, 0.26], ["black", "white", "silver", "red", "green"]),
      k("soda_maker", "item", [0.14, 0.24, 0.43], ["black", "white", "silver", "red", "green"]),
      k("popcorn_maker", "item", [0.3, 0.26, 0.42], ["black", "white", "silver", "red", "green"]),
      k("kitchen_rail", "item", [0.6, 0.1, 0.4], ["black", "silver", "oak", "white", "brass"], { mount: "wall", elevation: 1.35, accents: ["silver", "black", "red", "brass"], ...FAMILY("holds", { utensils: [0.6, 0.1, 0.4], pots: [0.9, 0.15, 0.55] }) }),
      k("knife_rail", "item", [0.4, 0.05, 0.4], ["black", "silver", "oak", "white", "brass"], { mount: "wall", elevation: 1.35, accents: ["silver", "black", "red", "brass"] }),
      k("spice_rack", "item", [0.45, 0.1, 0.45], ["black", "silver", "oak", "white", "brass"], { mount: "wall", elevation: 1.35, accents: ["silver", "black", "red", "brass"] }),
      k("knife_block", "item", [0.15, 0.12, 0.33], ["oak", "walnut", "black"]),
      k("bread_bin", "item", [0.4, 0.25, 0.22], ["white", "black", "oak", "red", "green"]),
      k("pots_pans", "item", [0.55, 0.4, 0.22], ["silver", "red", "black", "blue"]),
      k("dish_rack", "item", [0.45, 0.32, 0.25], ["white", "black", "oak"]),
    ],
  },
  {
    id: "bedroom",
    kinds: [
      k("bed", "bed", [1.8, 2.1, 1.0], ["beige", "grey", "anthracite", "green", "blue", "pink", "oak", "walnut", "white", "black"], { accents: ["black", "oak", "brass", "chrome"], widths: [1.4, 1.6, 1.8, 2.0], options: BED }),
      k("bed_single", "bed_single", [0.9, 2.05, 0.9], ["beige", "grey", "anthracite", "green", "blue", "pink", "oak", "walnut", "white", "black"], { accents: ["black", "oak", "brass", "chrome"], widths: [0.7, 0.8, 0.9, 1.0, 1.2], options: { ...BED, rails: ["none", "half", "full"] } }),
      k("bed_storage", "bed", [1.6, 2.1, 0.95], WOOD, { accents: HANDLES, options: HANDLE }),
      k("bed_platform", "bed", [2.0, 2.2, 0.7], ["oak", "walnut", "black", "white"]),
      k("bed_upholstered", "bed", [1.8, 2.15, 1.25], FABRIC, { accents: ["black", "oak", "walnut", "brass"] }),
      k("bed_canopy", "bed", [1.8, 2.1, 2.1], ["oak", "walnut", "black", "white"]),
      k("bed_murphy", "bed", [1.6, 0.45, 2.25], ["white", "oak", "grey", "anthracite"], { options: { position: ["closed", "open"] }, reach: true }),
      k("nightstand", "nightstand", [0.45, 0.38, 0.5], WOOD, { accents: ["black", "oak", "brass"], options: KNOB }),
      k("nightstand_wall", "nightstand", [0.45, 0.32, 0.18], WOOD, { mount: "wall", elevation: 0.45, accents: HANDLES }),
      k("wardrobe", "wardrobe", [1.0, 0.6, 2.2], WOOD, { accents: HANDLES, widths: [0.4, 0.5, 0.75, 1.0, 1.5], heights: [2.0, 2.2, 2.36, 2.4], options: { fronts: WARDROBE_FRONTS, mirror: ["none", "doors"], ...HANDLE, ...HINGE } }),
      k("wardrobe_sliding", "wardrobe", [2.0, 0.65, 2.2], [...WOOD, "grey"], { widths: [1.5, 2.0], heights: [2.0, 2.36], accents: ["black", "chrome", "brass"] }),
      k("wardrobe_legs", "wardrobe", [1.0, 0.55, 1.8], WOOD, { accents: HANDLES }),
      k("wardrobe_open", "wardrobe", [1.6, 0.55, 2.0], ["black", "oak", "white"]),
      k("wardrobe_corner", "wardrobe", [1.0, 1.0, 2.2], WOOD, { accents: HANDLES, heights: [2.0, 2.2, 2.4], options: HANDLE }),
      k("clothes_rail", "wardrobe", [1.1, 0.45, 1.65], ["black", "white", "chrome", "brass"], { accents: ["oak", "walnut", "white", "black"], ...FAMILY("holds", { clothes: null, nothing: null }) }),
      k("dresser", "shelf", [1.2, 0.48, 0.8], WOOD, { widths: [0.4, 0.6, 0.8, 1.2, 1.6], heights: [0.8, 1.0, 1.2], accents: ["black", "oak", "brass", "chrome"], ...FAMILY("style", { wide: [1.2, 0.48, 0.8], low: [0.8, 0.48, 0.8], tall: [0.8, 0.48, 1.2] }), options: { style: ["wide", "low", "tall"], ...HANDLE } }),
      k("dressing_table", "desk", [1.0, 0.45, 0.76], ["white", "oak", "walnut", "pink"], { accents: ["brass", "black", "oak", "white"], options: KNOB }),
      k("storage_bench", "bench", [1.2, 0.42, 0.46], ["beige", "grey", "green", "blue", "pink", "terracotta", "oak", "walnut", "white", "anthracite"], { accents: ["black", "oak", "brass", "silver"], ...FAMILY("style", { upholstered: [1.2, 0.42, 0.46], chest: [1.0, 0.45, 0.5], window: [1.6, 0.5, 0.48] }) }),
      k("alarm_clock", "item", [0.2, 0.08, 0.09], ["white", "black", "red", "green", "oak"], { accents: ["brass", "chrome", "black"], ...FAMILY("style", { digital: [0.2, 0.08, 0.09], bells: [0.13, 0.07, 0.17], sunrise: [0.18, 0.12, 0.19] }) }),
    ],
  },
  {
    id: "kids",
    kinds: [
      k("crib", "bed_single", [0.68, 1.28, 0.95], ["white", "oak", "green", "pink", "blue"]),
      k("crib_bedside", "bed_single", [0.6, 0.95, 0.82], ["white", "oak", "grey"]),
      k("moses_basket", "bed_single", [0.5, 0.9, 0.7], ["sand", "white", "grey"]),
      k("changing_table", "shelf", [0.8, 0.55, 1.0], ["white", "oak", "green", "pink", "blue"], { accents: ["oak", "white", "black"], options: KNOB }),
      k("bunk_bed", "bed_single", [1.0, 2.05, 1.6], ["oak", "white", "walnut", "black"]),
      k("bunk_bed_l", "bed_single", [2.15, 2.15, 1.65], ["oak", "white", "grey", "walnut"]),
      k("loft_bed", "bed_single", [1.0, 2.08, 1.9], ["white", "oak", "grey"]),
      k("loft_bed_slide", "bed_single", [1.0, 3.0, 1.9], ["white", "oak", "blue", "pink"]),
      k("bed_midsleeper", "bed_single", [1.0, 2.08, 1.25], ["white", "oak", "grey", "blue", "pink"], { options: { under: ["storage", "play"] } }),
      k("bed_trundle", "bed_single", [0.98, 2.08, 0.85], ["white", "oak", "grey", "blue"], { reach: true }),
      k("bed_car", "bed_single", [1.05, 2.25, 0.62], ["red", "blue", "white", "green", "black"]),
      k("kids_table", "table", [1.1, 0.6, 0.52], ["white", "oak", "green", "pink", "blue"], { accents: ["oak", "white", "black"] }),
      k("toy_box", "item", [0.8, 0.42, 0.45], ["white", "blue", "green", "pink", "oak"]),
      k("toy_shelf", "shelf", [1.1, 0.4, 0.95], ["white", "oak", "grey", "pink", "green"], FAMILY("holds", { bins: null, books: null, covers: [0.8, 0.35, 1.1] })),
      k("rocking_horse", "item", [0.32, 0.85, 0.72], ["oak", "white", "walnut"]),
      k("teepee", "item", [1.3, 1.3, 1.8], ["beige", "white", "grey", "pink", "green"], FAMILY("style", { tent: [1.3, 1.3, 1.8], canopy: [1.2, 1.2, 2.4] })),
      k("play_kitchen", "item", [0.85, 0.32, 0.95], ["white", "oak", "pink", "green"], { accents: ["oak", "white", "silver"] }),
      k("climbing_frame", "item", [0.9, 1.1, 0.9], ["oak", "white"]),
      k("climbing_wall", "item", [1.6, 1.1, 2.1], ["oak", "white"]),
      k("ball_pit", "item", [1.0, 1.0, 0.35], ["grey", "beige", "pink", "blue", "green"]),
      k("high_chair", "chair", [0.46, 0.5, 0.8], ["oak", "walnut", "white", "black", "grey", "green", "pink"], { accents: ["white", "grey", "beige", "green", "silver", "oak"], ...FAMILY("style", { wood: [0.46, 0.5, 0.8], plastic: [0.58, 0.62, 0.9] }), finishBy: { option: "style", finishes: { plastic: ["white", "grey", "green", "pink", "black"] } } }),
      k("playpen", "item", [1.2, 1.2, 0.7], ["white", "oak", "grey"]),
      k("baby_monitor", "item", [0.09, 0.09, 0.13], ["white", "grey", "pink"], FAMILY("unit", { camera: [0.09, 0.09, 0.13], parent: [0.09, 0.05, 0.16] })),
      k("slide", "item", [0.6, 2.4, 1.5], ["blue", "red", "green", "terracotta"], { accents: ["white", "oak", "anthracite"] }),
    ],
  },
  {
    id: "bathroom",
    kinds: [
      k("toilet_wall", "toilet", [0.37, 0.55, 0.8], ["white", "black"], { accents: TAPS, ...FAMILY("style", { wall_round: [0.37, 0.55, 0.8], wall_square: [0.36, 0.54, 0.8], floor_round: [0.38, 0.68, 0.84], floor_square: [0.36, 0.66, 0.84], prewall: [1.0, 0.75, 1.2] }) }),
      k("bidet", "toilet", [0.37, 0.54, 0.4], ["white", "black"], { accents: TAPS, ...FAMILY("style", { rounded: [0.37, 0.54, 0.4], squared: [0.36, 0.53, 0.4], standing: [0.36, 0.56, 0.4] }) }),
      k("urinal", "toilet", [0.36, 0.34, 0.65], ["white", "black"], { mount: "wall", elevation: 0.55, accents: TAPS }),
      k("sink_wall", "sink", [0.6, 0.46, 0.86], ["white", "black", "concrete"], { accents: TAPS, ...FAMILY("style", { rounded: [0.6, 0.46, 0.86], squared: [0.6, 0.45, 0.86], cloakroom: [0.45, 0.32, 0.86], column: [0.6, 0.47, 0.86] }) }),
      k("sink_large", "sink", [1.0, 0.5, 0.9], ["white", "concrete", "marble", "black"], { accents: TAPS, ...FAMILY("style", { bowls: [1.0, 0.5, 0.9], square_bowl: [1.0, 0.45, 0.9] }) }),
      k("vanity", "sink", [0.8, 0.47, 0.85], WOOD, { accents: TAPS, ...FAMILY("style", { rounded: [0.8, 0.47, 0.85], squared: [0.8, 0.47, 0.85], double: [1.4, 0.47, 0.85] }) }),
      k("vanity_floor", "sink", [0.8, 0.47, 0.9], ["oak", "walnut", "black", "white"], { accents: ["black", "chrome", "brass"] }),
      k("shower_glass", "shower", [1.2, 0.9, 2.1], ["black", "white", "chrome"], { accents: TAPS, ...FAMILY("style", { screen: [1.2, 0.9, 2.1], walk_in: [1.6, 0.9, 2.1], bench: [1.8, 1.2, 2.2], niche: [1.0, 0.9, 2.1], corner: [0.9, 0.9, 2.0], quadrant: [0.9, 0.9, 2.0] }), finishBy: { option: "style", finishes: { quadrant: "chrome" } } }),
      k("bathtub", "bathtub", [1.8, 0.8, 0.58], ["white", "black", "concrete", "green"], { accents: TAPS, ...FAMILY("style", { rounded: [1.8, 0.8, 0.58], oval: [1.7, 0.8, 0.6], squared: [1.7, 0.8, 0.58], round: [1.5, 1.5, 0.6], built_in: [1.8, 0.8, 0.58], corner: [1.4, 1.4, 0.58] }) }),
      k("whirlpool", "bathtub", [2.0, 2.0, 0.9], ["grey", "anthracite", "oak", "white"], { accents: TAPS }),
      k("mirror_cabinet", "mirror", [0.8, 0.15, 0.7], ["white", "black", "oak"], { mount: "wall", elevation: 1.25 }),
      k("mirror_lit", "mirror", [0.8, 0.04, 0.7], ["white", "black", "silver"], { mount: "wall", elevation: 1.2 }),
      k("bath_tall_cabinet", "shelf", [0.4, 0.35, 1.7], WOOD, { accents: TAPS, options: HANDLE }),
      k("bath_shelf", "shelf", [0.6, 0.15, 0.32], ["oak", "white", "black"], { mount: "wall", elevation: 1.3 }),
      k("towel_radiator", "item", [0.5, 0.06, 1.2], ["white", "black", "anthracite"], { mount: "wall", elevation: 0.2 }),
      k("towel_ladder", "item", [0.5, 0.4, 1.7], ["oak", "black", "white"]),
      k("toilet_roll_holder", "item", [0.16, 0.12, 0.13], ["chrome", "black", "white", "brass"], { mount: "wall", elevation: 0.7 }),
      k("soap_dispenser", "item", [0.1, 0.11, 0.2], ["chrome", "black", "white", "brass"], { mount: "wall", elevation: 1.05 }),
      k("paper_towel_dispenser", "item", [0.28, 0.12, 0.34], ["chrome", "black", "white", "brass"], { mount: "wall", elevation: 1.2 }),
      k("hair_dryer", "item", [0.12, 0.13, 0.32], ["chrome", "black", "white", "brass"], { mount: "wall", elevation: 1.3 }),
      k("bathroom_scale", "item", [0.3, 0.3, 0.03], ["white", "black", "silver"]),
      k("laundry_hamper", "item", [0.42, 0.35, 0.62], ["oak", "white", "black"]),
    ],
  },
  {
    id: "hall",
    kinds: [
      k("coat_hooks", "item", [0.9, 0.12, 0.6], ["black", "oak", "white"], { mount: "wall", elevation: 1.15, accents: ["black", "brass", "chrome"] }),
      k("coat_stand", "item", [0.45, 0.45, 1.75], ["black", "oak", "white"]),
      k("hall_wardrobe", "wardrobe", [1.3, 0.4, 2.0], WOOD, { accents: HANDLES, options: HANDLE }),
      k("shoe_shelf", "shelf", [0.8, 0.3, 0.9], ["black", "oak", "white"]),
      k("shoe_cabinet", "shelf", [0.8, 0.24, 1.05], WOOD, { options: HANDLE }),
      k("hall_bench", "bench", [1.0, 0.38, 0.47], ["oak", "black", "white", "walnut"]),
      k("foot_mat", "rug", [0.7, 0.45, 0.018], ["brown", "anthracite", "grey", "beige", "blue", "green", "white"], FAMILY("use", { door: [0.7, 0.45, 0.018], bath: [0.8, 0.5, 0.025] })),
      k("console_table", "side_table", [1.1, 0.32, 0.8], ["oak", "walnut", "black", "white", "marble"], { accents: ["black", "brass", "oak"] }),
      k("umbrella_stand", "item", [0.26, 0.26, 0.55], ["black", "white", "terracotta", "brass"]),
      k("key_cabinet", "item", [0.3, 0.08, 0.4], ["white", "oak", "black"], { mount: "wall", elevation: 1.5, accents: HANDLES, options: KNOB }),
      k("mailbox", "item", [0.38, 0.12, 0.34], ["anthracite", "black", "white", "silver", "red", "concrete"], { mount: "wall", elevation: 1.1, ...FAMILY("style", { modern: [0.38, 0.12, 0.34], classic: [0.38, 0.12, 0.42] }) }),
      k("mailbox_post", "item", [0.42, 0.35, 1.25], ["anthracite", "black", "white", "silver", "concrete"], { ...FAMILY("style", { modern: [0.42, 0.35, 1.25], classic: [0.4, 0.3, 1.25] }) }),
      k("parcel_box", "item", [0.5, 0.4, 1.1], ["anthracite", "white", "silver", "black"], { accents: ["yellow", "silver", "red", "blue"] }),
    ],
  },
  {
    id: "office",
    kinds: [
      k("desk", "desk", [1.4, 0.7, 0.75], ["oak", "white", "walnut", "black"], { widths: [1.0, 1.2, 1.4, 1.6, 1.8], accents: ["black", "white", "chrome", "oak"], options: { setup: SETUP }, planBy: "setup" }),
      k("desk_drawers", "desk", [1.4, 0.7, 0.75], WOOD, { accents: ["black", "chrome", "white", "oak"], options: { setup: SETUP, ...HANDLE }, planBy: "setup" }),
      k("desk_standing", "desk", [1.6, 0.8, 1.05], ["oak", "white", "walnut", "black"], { widths: [1.2, 1.4, 1.6], accents: ["black", "white", "silver"], options: { setup: SETUP }, planBy: "setup" }),
      k("desk_corner", "desk", [1.6, 1.4, 0.75], ["oak", "white", "walnut", "black"], { accents: ["black", "white", "silver"], options: { setup: SETUP }, planBy: "setup" }),
      k("chair_office", "chair", [0.6, 0.6, 1.05], ["black", "grey", "white"], { accents: ["black", "chrome", "white"] }),
      k("gaming_chair", "chair", [0.7, 0.7, 1.35], ["black", "red", "blue", "grey", "white"], { accents: ["black", "red", "white", "blue"] }),
      k("drawer_unit", "shelf", [0.42, 0.55, 0.62], WOOD, { widths: [0.36, 0.42], accents: HANDLES, options: HANDLE }),
      k("filing_cabinet", "item", [0.42, 0.6, 1.02], ["grey", "white", "anthracite", "black"]),
      k("whiteboard", "item", [1.2, 0.04, 0.9], ["white"], { mount: "wall", elevation: 0.95, accents: ["silver", "black", "oak"] }),
      k("monitor", "tv", [0.62, 0.2, 0.48], ["black", "white", "silver"], FAMILY("screens", { single: [0.62, 0.2, 0.48], dual: [1.24, 0.25, 0.5], triple: [1.75, 0.4, 0.5], ultrawide: [0.82, 0.25, 0.46] })),
      k("laptop", "item", [0.32, 0.22, 0.2], ["silver", "black", "white"]),
      k("tower_pc", "item", [0.22, 0.47, 0.48], ["black", "white"]),
      k("mini_pc", "item", [0.13, 0.13, 0.05], ["black", "silver", "white"]),
      k("board_computer", "item", [0.1, 0.08, 0.14], ["black", "silver", "white"]),
      k("ups", "item", [0.13, 0.32, 0.28], ["black", "silver", "white"]),
      k("radio_stick", "item", [0.12, 0.06, 0.11], ["black", "silver", "white"]),
      k("meeting_table", "table", [2.4, 1.1, 0.75], ["oak", "walnut", "white", "black", "anthracite"], { accents: ["black", "white", "silver"], ...FAMILY("shape", { boat: [2.4, 1.1, 0.75], rect: [2.0, 1.0, 0.75], round: [1.3, 1.3, 0.75] }) }),
      k("whiteboard_mobile", "item", [1.3, 0.55, 1.85], ["white"], { accents: ["silver", "black", "white"] }),
      k("docking_station", "item", [0.2, 0.08, 0.025], ["anthracite", "silver", "black"]),
      k("server_rack", "item", [0.6, 0.8, 2.0], ["black", "anthracite", "white"], { heights: [0.6, 1.2, 2.0] }),
      k("printer", "item", [0.45, 0.38, 0.25], ["white", "black", "grey"]),
      k("printer_3d", "item", [0.42, 0.42, 0.48], ["anthracite", "black", "white"], FAMILY("style", { open: [0.42, 0.42, 0.48], enclosed: [0.42, 0.42, 0.48], multicolour: [0.42, 0.42, 0.72], resin: [0.3, 0.3, 0.5] })),
    ],
  },
  {
    id: "decor",
    kinds: [
      k("vase_flowers", "item", [0.3, 0.3, 0.55], ["white", "terracotta", "black", "green", "blue", "sand"]),
      k("vase_branches", "item", [0.45, 0.45, 0.9], ["white", "terracotta", "black", "green", "blue", "sand"], { options: { stems: ["leafy", "pampas", "cotton", "blossom"] }, pictures: "stems" }),
      k("fruit_bowl", "item", [0.3, 0.3, 0.12], ["oak", "white", "black", "terracotta"]),
      k("bowl_decor", "item", [0.35, 0.35, 0.12], ["white", "terracotta", "black", "green", "blue", "sand"]),
      k("candles", "item", [0.3, 0.12, 0.25], ["white", "sand", "terracotta"], { accents: ["brass", "black", "marble"], ...FAMILY("style", { tray: [0.3, 0.12, 0.25], candelabra: [0.32, 0.14, 0.36], led: [0.32, 0.1, 0.18] }) }),
      k("tray_decor", "item", [0.4, 0.28, 0.15], ["oak", "black", "brass", "marble"]),
      k("books", "item", [0.4, 0.22, 0.25], ["white"]),
      k("globe", "item", [0.3, 0.3, 0.45], ["blue"], { accents: ["brass", "black", "oak"], options: { map: ["modern", "antique"] } }),
      k("magazine_rack", "item", [0.4, 0.3, 0.4], ["oak", "black", "white", "brass"]),
      k("terrarium", "plant", [0.25, 0.25, 0.32], ["brass", "black"]),
      k("photo_frames", "item", [0.5, 0.15, 0.2], ["black", "oak", "white", "brass"], FAMILY("style", { trio: [0.5, 0.15, 0.2], single: [0.18, 0.12, 0.24], digital: [0.27, 0.1, 0.2], ledge: [0.9, 0.1, 0.35] })),
      k("picture_frame", "item", [0.6, 0.025, 0.8], ["terracotta", "blue", "green", "sand", "pink"], { mount: "wall", elevation: 1.3, accents: ["black", "oak", "white", "brass"], options: { frame: ["glass", "painting", "canvas", "acrylic", "poster"] } }),
      k("picture_set", "item", [1.4, 0.025, 0.6], ["terracotta", "blue", "green", "sand"], { mount: "wall", elevation: 1.4, accents: ["black", "oak", "white", "brass"] }),
      k("wall_clock", "item", [0.35, 0.04, 0.35], ["white", "black", "oak"], { mount: "wall", elevation: 1.8, accents: ["black", "brass", "white"], options: { face: ["lines", "numbers", "roman", "plain"] }, pictures: "face" }),
      k("mirror_wall", "mirror", [0.5, 0.03, 1.1], ["black", "oak", "white", "sand"], { mount: "wall", elevation: 0.9, ...FAMILY("shape", { rect: [0.5, 0.03, 1.1], round: [0.7, 0.03, 0.7] }) }),
      k("mirror_floor", "mirror", [0.6, 0.35, 1.8], ["black", "oak", "white", "sand"], { mount: "floor" }),
      k("rug", "rug", [2.0, 1.4, 0.015], ["beige", "grey", "terracotta", "green", "blue", "anthracite", "white", "sand"], { ...RUG(["border", "plain", "stripes", "check", "diamonds", "arches", "tatami", "road", "persian", "berber", "shaggy"]), sizeBy: { option: "pattern", sizes: { persian: [2.5, 1.7, 0.012], berber: [2.0, 1.4, 0.02], shaggy: [2.0, 1.4, 0.04] } }, finishBy: { option: "pattern", finishes: { persian: "terracotta" } } }),
      k("rug_round", "rug", [1.6, 1.6, 0.015], ["beige", "grey", "terracotta", "green", "blue", "anthracite"], RUG(["rings", "plain", "check", "diamonds"])),
      k("rug_runner", "rug", [0.8, 2.5, 0.012], ["beige", "grey", "terracotta", "blue", "anthracite"], RUG(["stripes", "border", "plain", "diamonds"])),
      k("curtains", "item", [2.0, 0.12, 2.4], ["beige", "white", "grey", "green", "blue", "terracotta"], { mount: "wall", elevation: 0, accents: ["black", "brass", "white", "oak"], options: { fabric: ["drapes", "sheer", "both"], side: ["both", "left", "right"] }, pictures: "fabric" }),
      k("folding_screen", "item", [1.5, 0.4, 1.7], ["oak", "white", "black", "sand"], FAMILY("panels", { fabric: null, shoji: null })),
    ],
  },
  {
    id: "plants_large",
    kinds: [
      k("monstera", "plant", [0.9, 0.9, 1.15], POT),
      k("fiddle_fig", "plant", [0.6, 0.6, 1.7], POT),
      k("areca_palm", "plant", [0.9, 0.9, 1.6], POT),
      k("olive_tree", "plant", [0.6, 0.6, 1.5], POT),
      k("rubber_tree", "plant", [0.6, 0.6, 1.5], POT),
      k("palm_kentia", "plant", [1.1, 1.1, 1.8], POT),
      k("dracaena", "plant", [0.55, 0.55, 1.5], POT),
      k("yucca", "plant", [0.7, 0.7, 1.5], POT),
      k("bird_of_paradise", "plant", [0.9, 0.9, 1.7], POT),
      k("money_tree", "plant", [0.65, 0.65, 1.3], POT),
      k("weeping_fig", "plant", [0.8, 0.8, 1.7], POT),
      k("bamboo_potted", "plant", [0.6, 0.6, 1.7], POT),
      k("cactus_column", "plant", [0.4, 0.4, 1.1], POT),
    ],
  },
  {
    id: "plants_small",
    kinds: [
      k("snake_plant", "plant", [0.35, 0.35, 0.85], POT),
      k("plant_hanging", "plant", [0.45, 0.45, 0.75], POT, { mount: "ceiling" }),
      k("plant_small", "plant", [0.22, 0.22, 0.3], POT),
      k("peace_lily", "plant", [0.55, 0.55, 0.75], POT),
      k("fern", "plant", [0.7, 0.7, 0.55], POT),
      k("zz_plant", "plant", [0.5, 0.5, 0.7], POT),
      k("pothos_stand", "plant", [0.42, 0.42, 0.95], POT),
      k("cactus_round", "plant", [0.22, 0.22, 0.28], POT),
      k("succulent_bowl", "plant", [0.36, 0.36, 0.16], POT),
      k("aloe", "plant", [0.32, 0.32, 0.5], POT),
      k("bonsai", "plant", [0.5, 0.35, 0.45], POT),
      k("orchid", "plant", [0.35, 0.3, 0.6], POT),
      k("poinsettia", "plant", [0.42, 0.42, 0.42], POT),
      k("herb_pot", "plant", [0.26, 0.26, 0.28], POT),
      k("plant_shelf", "plant", [0.8, 0.32, 1.4], ["oak", "white", "black", "walnut"], { accents: ["black", "white", "silver"] }),
      k("herb_garden", "plant", [0.45, 0.2, 0.38], ["white", "black", "oak"]),
      k("living_wall", "plant", [1.2, 0.2, 1.8], ["black", "white", "oak", "anthracite"], { mount: "wall", elevation: 0.3 }),
    ],
  },
  {
    id: "ceiling_lights",
    kinds: [
      k("pendant_dome", "ceiling_lamp", [0.4, 0.4, 0.9], ["white", "beige", "black", "sand", "green", "terracotta"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("pendant_globe", "ceiling_lamp", [0.3, 0.3, 0.8], ["white"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("pendant_bell", "ceiling_lamp", [0.38, 0.38, 0.9], ["black", "white", "green", "anthracite", "brass"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("pendant_linear", "ceiling_lamp", [1.2, 0.08, 0.8], ["black", "white", "brass", "oak"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("pendant_cluster", "ceiling_lamp", [0.5, 0.5, 0.9], ["white"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("pendant_rattan", "ceiling_lamp", [0.5, 0.5, 0.8], ["sand", "black", "white"], { mount: "ceiling", accents: ["black", "brass", "white", "chrome"] }),
      k("chandelier", "ceiling_lamp", [0.7, 0.7, 0.7], ["white"], { mount: "ceiling", accents: ["brass", "black", "chrome"] }),
      k("ceiling_flush", "ceiling_lamp", [0.4, 0.4, 0.1], ["white"], { mount: "ceiling", accents: ["white", "black", "brass"] }),
      k("ceiling_spots", "ceiling_lamp", [1.0, 0.1, 0.25], ["black", "white", "brass"], { mount: "ceiling" }),
      k("ceiling_panel", "ceiling_lamp", [0.6, 0.6, 0.04], ["white", "black", "silver"], { mount: "ceiling", ...FAMILY("shape", { square: [0.6, 0.6, 0.04], round: [0.45, 0.45, 0.05], batten: [1.2, 0.09, 0.08], hexagons: [1.7, 1.3, 0.06] }) }),
      k("star_ceiling", "ceiling_lamp", [2.0, 2.0, 0.03], ["black"], { mount: "ceiling" }),
      k("wall_sconce", "wall_lamp", [0.12, 0.18, 0.28], ["black", "white", "brass", "anthracite"], { mount: "wall", elevation: 1.75 }),
      k("wall_swing_arm", "wall_lamp", [0.2, 0.55, 0.4], ["white", "beige", "black", "sand", "green", "terracotta"], { mount: "wall", elevation: 1.5, accents: ["black", "brass", "white", "chrome"] }),
      k("wall_globe", "wall_lamp", [0.2, 0.25, 0.22], ["white"], { mount: "wall", elevation: 1.8, accents: ["black", "brass", "white", "chrome"] }),
      k("picture_light", "wall_lamp", [0.4, 0.18, 0.12], ["brass", "black", "white", "chrome"], { mount: "wall", elevation: 1.95 }),
      k("light_tiles", "wall_lamp", [0.805, 0.03, 0.398], ["white", "black"], { mount: "wall", elevation: 1.35, ...LIGHT_TILES }),
      k("neon_sign", "wall_lamp", [0.55, 0.04, 0.5], ["pink", "blue", "yellow", "green", "red", "white"], { mount: "wall", elevation: 1.5, ...FAMILY("sign", { heart: [0.55, 0.04, 0.5], bolt: [0.35, 0.04, 0.6], star: [0.55, 0.04, 0.55], cactus: [0.45, 0.04, 0.6], text: [0.8, 0.04, 0.36] }) }),
      k("wall_updown", "wall_lamp", [0.1, 0.12, 0.25], ["anthracite", "black", "white", "silver"], { mount: "wall", elevation: 2.0 }),
    ],
  },
  {
    id: "lamps",
    kinds: [
      k("table_lamp", "table_lamp", [0.3, 0.3, 0.5], LAMP, { accents: ["black", "brass", "chrome"] }),
      k("table_lamp_mushroom", "table_lamp", [0.3, 0.3, 0.38], ["white", "green", "terracotta", "black", "pink"]),
      k("table_lamp_ceramic", "table_lamp", [0.36, 0.36, 0.6], ["terracotta", "white", "green", "blue", "sand"], { accents: ["brass", "black"] }),
      k("table_lamp_glass", "table_lamp", [0.34, 0.34, 0.55], ["white", "beige", "black", "sand", "green", "terracotta"], { accents: ["brass", "chrome", "black"] }),
      k("desk_lamp", "table_lamp", [0.4, 0.25, 0.6], ["black", "white", "green", "red"], { accents: ["black", "chrome", "brass"], ...FAMILY("style", { arm: [0.4, 0.25, 0.6], banker: [0.3, 0.2, 0.38] }) }),
      k("orb_lamp", "table_lamp", [0.16, 0.16, 0.15], ["white", "black"], FAMILY("shape", { orb: [0.16, 0.16, 0.15], cube: [0.16, 0.16, 0.16], portable: [0.13, 0.13, 0.25] })),
      k("light_bar", "table_lamp", [0.6, 0.1, 0.26], ["black", "white"]),
      k("night_light", "table_lamp", [0.18, 0.1, 0.2], ["white"], { accents: ["white", "oak", "pink", "blue"], ...FAMILY("shape", { moon: [0.18, 0.1, 0.2], cloud: [0.24, 0.12, 0.15], bunny: [0.14, 0.12, 0.22], stars: [0.16, 0.16, 0.17] }) }),
      k("floor_lamp_arc", "floor_lamp", [1.3, 0.4, 2.0], LAMP, { accents: TAPS }),
      k("floor_lamp_tripod", "floor_lamp", [0.55, 0.55, 1.55], LAMP, { accents: ["black", "brass", "chrome"] }),
      k("floor_lamp_globe", "floor_lamp", [0.3, 0.3, 1.45], LAMP, { accents: ["black", "brass", "chrome", "white"] }),
      k("floor_lamp_drum", "floor_lamp", [0.45, 0.45, 1.6], ["white", "beige", "black", "sand", "green", "terracotta"], { accents: ["black", "brass", "white", "chrome"] }),
      k("floor_lamp_uplight", "floor_lamp", [0.4, 0.4, 1.8], ["white", "black", "brass"], { accents: ["black", "brass", "white"] }),
      k("floor_lamp_paper", "floor_lamp", [0.4, 0.4, 1.5], ["white"], { accents: ["black", "oak", "white"] }),
      k("floor_lamp_reading", "floor_lamp", [0.3, 0.45, 1.4], ["black", "white", "green", "brass"], { accents: ["black", "brass", "white"] }),
      k("light_pillar", "floor_lamp", [0.3, 0.3, 1.45], ["black", "white", "oak"]),
      k("work_light", "floor_lamp", [0.9, 0.8, 1.7], ["yellow", "black", "red"]),
    ],
  },
  {
    id: "smart",
    kinds: [
      k("smoke_detector", "item", [0.12, 0.12, 0.045], ["white"], { mount: "ceiling" }),
      k("co_detector", "item", [0.11, 0.04, 0.12], ["white"], { mount: "wall", elevation: 1.5 }),
      k("siren", "item", [0.22, 0.1, 0.22], ["white", "anthracite"], { mount: "wall", elevation: 2.3 }),
      k("keypad", "item", [0.08, 0.02, 0.12], ["white", "black"], { mount: "wall", elevation: 1.4 }),
      k("motion_sensor", "item", [0.07, 0.06, 0.09], ["white", "black"], { mount: "wall", elevation: 2.1, ...FAMILY("style", { motion: null, presence: null }) }),
      k("contact_sensor", "item", [0.06, 0.02, 0.05], ["white", "black"], { mount: "wall", elevation: 1.9 }),
      k("leak_sensor", "item", [0.07, 0.07, 0.025], ["white", "black"]),
      k("climate_sensor", "item", [0.06, 0.02, 0.06], ["white", "black"], { mount: "wall", elevation: 1.5 }),
      k("air_quality_monitor", "item", [0.1, 0.07, 0.16], ["white", "oak"]),
      k("thermostat", "item", [0.09, 0.025, 0.09], ["white", "black", "silver"], { mount: "wall", elevation: 1.45 }),
      k("wall_switch", "item", [0.086, 0.012, 0.086], ["white", "black", "anthracite", "brass"], { mount: "wall", elevation: 1.05, widths: [0.086, 0.157, 0.228, 0.299], options: { gangs: ["1", "2", "3", "4"] }, sizeBy: GANGS(0.012) }),
      k("wall_socket", "item", [0.086, 0.04, 0.086], ["white", "black", "anthracite", "brass"], { mount: "wall", elevation: 0.3, widths: [0.086, 0.157, 0.228, 0.299], options: { gangs: ["1", "2", "3", "4"], housing: ["indoor", "outdoor"] }, sizeBy: GANGS(0.04) }),
      k("smart_plug", "item", [0.06, 0.04, 0.06], ["white", "black"], { mount: "wall", elevation: 0.3 }),
      k("power_strip", "item", [0.32, 0.055, 0.045], ["white", "black"]),
      k("doorbell_camera", "item", [0.05, 0.03, 0.14], ["black", "silver", "white"], { mount: "wall", elevation: 1.35 }),
      k("security_camera", "item", [0.09, 0.14, 0.1], ["white", "black"], { mount: "wall", elevation: 2.3, ...FAMILY("style", { bullet: [0.09, 0.14, 0.1], dome: [0.12, 0.12, 0.09], pan_tilt: [0.09, 0.09, 0.13] }) }),
      k("smart_hub", "item", [0.12, 0.12, 0.03], ["white", "black"]),
      k("smart_speaker", "item", [0.1, 0.1, 0.15], ["grey", "black", "white", "sand"], FAMILY("shape", { cylinder: [0.1, 0.1, 0.15], ball: [0.14, 0.14, 0.13], puck: [0.1, 0.1, 0.04], pod: [0.13, 0.1, 0.22], portable: [0.22, 0.1, 0.1] })),
      k("smart_display", "item", [0.2, 0.12, 0.14], ["white", "anthracite", "sand"]),
      k("wall_tablet", "tv", [0.25, 0.02, 0.17], ["black", "white", "silver"], { mount: "wall", elevation: 1.35 }),
      k("door_intercom", "tv", [0.21, 0.04, 0.19], ["black", "white", "silver"], { mount: "wall", elevation: 1.35 }),
      k("wifi_router", "item", [0.26, 0.16, 0.2], ["white", "black"]),
      k("access_point", "item", [0.2, 0.2, 0.04], ["white"], { mount: "ceiling" }),
      k("nas", "item", [0.22, 0.24, 0.24], ["black", "white"]),
      k("robot_dock", "item", [0.17, 0.1, 0.1], ["black", "white"], { ...FAMILY("style", { charging: [0.17, 0.1, 0.1], emptying: [0.32, 0.4, 0.42], washing: [0.42, 0.45, 0.5] }) }),
    ],
  },
  {
    id: "climate",
    kinds: [
      k("radiator_panel", "item", [1.0, 0.1, 0.6], ["white", "anthracite", "black", "silver", "red", "beige", "grey"], { mount: "wall", elevation: 0.15, ...FAMILY("style", { ribbed: [1.0, 0.1, 0.6], smooth: [1.0, 0.1, 0.6], vertical: [0.45, 0.08, 1.8], tube: [1.0, 0.1, 0.6], convector: [1.0, 0.16, 0.55] }), finishBy: { option: "style", finishes: { vertical: "anthracite" } } }),
      k("radiator_cast_iron", "item", [0.9, 0.2, 0.75], ["white", "anthracite", "silver", "green", "beige"]),
      k("heating_panel", "item", [1.0, 0.04, 0.6], ["white", "black", "anthracite", "marble"], { mount: "wall", elevation: 0.9 }),
      k("radiator_thermostat", "item", [0.055, 0.09, 0.055], ["white", "black"], { mount: "wall", elevation: 0.6 }),
      k("ac_split", "item", [0.9, 0.25, 0.3], ["white", "silver", "black", "sand"], { mount: "wall", elevation: 2.0, ...FAMILY("style", { rounded: [0.9, 0.25, 0.3], squared: [0.85, 0.2, 0.3] }) }),
      k("ac_cassette", "item", [0.62, 0.62, 0.05], ["white", "silver"], { mount: "ceiling" }),
      k("ac_ceiling", "item", [1.2, 0.65, 0.24], ["white", "silver"], { mount: "ceiling" }),
      k("ac_floor", "item", [0.7, 0.22, 0.6], ["white", "silver", "black"]),
      k("ac_outdoor", "item", [0.8, 0.3, 0.55], ["white", "anthracite", "grey"]),
      k("ac_outdoor_wall", "item", [0.8, 0.4, 0.6], ["white", "anthracite", "grey"], { mount: "wall", elevation: 1.2 }),
      k("heat_pump", "item", [1.1, 0.45, 0.95], ["white", "anthracite", "grey"]),
      k("heat_pump_indoor", "item", [0.6, 0.65, 1.85], ["white", "anthracite", "silver"]),
      k("boiler", "item", [0.44, 0.36, 0.72], ["white", "silver", "anthracite"], { mount: "wall", elevation: 1.2 }),
      k("boiler_floor", "item", [0.7, 0.9, 1.3], ["white", "red", "anthracite", "silver"], { options: { fuel: ["oil", "pellet"] } }),
      k("ufh_manifold", "item", [0.6, 0.14, 0.5], ["silver", "white"], { mount: "wall", elevation: 0.3 }),
      k("ventilation_unit", "item", [0.6, 0.4, 0.75], ["white", "silver"], { mount: "wall", elevation: 1.2 }),
      k("exhaust_fan", "item", [0.2, 0.09, 0.2], ["white", "silver", "black"], { mount: "wall", elevation: 2.1 }),
      k("ceiling_fan", "ceiling_fan", [1.3, 1.3, 0.45], ["oak", "white", "black", "walnut"], { mount: "ceiling", accents: ["white", "black", "brass"] }),
      k("fan_standing", "item", [0.45, 0.45, 1.3], ["white", "black", "silver"], { accents: ["white", "black", "silver"], ...FAMILY("style", { pedestal: [0.45, 0.45, 1.3], tower: [0.3, 0.3, 1.05] }) }),
      k("air_purifier", "item", [0.3, 0.3, 0.6], ["white", "anthracite", "sand"]),
      k("humidifier", "item", [0.24, 0.24, 0.38], ["white", "black"]),
      k("aroma_diffuser", "item", [0.13, 0.13, 0.17], ["white", "black"]),
      k("dehumidifier", "item", [0.35, 0.25, 0.55], ["white", "grey", "black"]),
    ],
  },
  {
    id: "laundry",
    kinds: [
      k("washer", "washer", [0.6, 0.6, 0.85], ["white", "anthracite", "silver"], { accents: ["chrome", "black", "white"] }),
      k("dryer", "dryer", [0.6, 0.6, 0.85], ["white", "anthracite", "silver"], { accents: ["chrome", "black", "white"] }),
      k("washer_dryer_stack", "washer", [0.6, 0.62, 1.75], ["white", "anthracite", "silver"], { accents: ["chrome", "black", "white"] }),
      k("utility_sink", "sink", [0.6, 0.55, 0.9], ["white", "silver", "anthracite"]),
      k("laundry_basket", "item", [0.45, 0.35, 0.5], ["sand"]),
      k("ironing_board", "item", [1.25, 0.38, 0.9], ["blue", "grey", "white", "green"]),
      k("drying_rack", "item", [1.4, 0.6, 0.95], ["silver"]),
      k("vacuum_stick", "item", [0.28, 0.24, 1.15], ["grey", "white", "anthracite"], { accents: ["red", "blue", "brass"] }),
      k("washer_cabinet", "washer", [0.7, 0.65, 2.0], ["white", "oak", "walnut", "anthracite", "grey", "black"], FAMILY("style", { tall: [0.7, 0.65, 2.0], basin: [1.2, 0.62, 0.9] })),
      k("freezer_chest", "fridge", [1.0, 0.65, 0.85], ["white", "silver", "anthracite"]),
      k("step_ladder", "item", [0.48, 0.7, 1.3], ["silver", "white"], { accents: ["blue", "red", "black"] }),
      k("storage_boxes", "item", [0.42, 0.55, 0.95], ["blue", "grey", "white", "green", "red"]),
    ],
  },
  {
    id: "workshop",
    kinds: [
      k("shelving_metal", "shelf", [1.2, 0.45, 1.8], ["anthracite", "silver", "black"]),
      k("workbench", "desk", [1.6, 0.7, 0.9], ["oak", "anthracite", "blue"], { accents: ["anthracite", "blue", "red", "silver"] }),
      k("tool_wall", "item", [1.2, 0.08, 0.9], ["oak", "white", "anthracite"], { mount: "wall", elevation: 1.0 }),
      k("tool_chest", "item", [0.7, 0.47, 1.0], ["red", "black", "anthracite", "blue"]),
      k("drill_press", "item", [0.4, 0.6, 1.0], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("table_saw", "item", [1.1, 0.75, 0.95], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("mitre_saw", "item", [1.3, 0.75, 1.15], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("air_compressor", "item", [0.75, 0.38, 0.65], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("welder", "item", [0.35, 0.7, 0.8], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("workshop_vacuum", "item", [0.42, 0.42, 0.62], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("pressure_washer", "item", [0.38, 0.4, 0.9], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("snow_blower", "item", [0.65, 1.3, 1.0], ["green", "blue", "red", "yellow", "terracotta", "anthracite"]),
      k("locker", "wardrobe", [0.7, 0.5, 1.8], ["grey", "blue", "green", "anthracite", "white"]),
      k("tyres", "item", [0.64, 0.64, 0.84], ["anthracite", "silver", "black"], FAMILY("storage", { stack: [0.64, 0.64, 0.84], rack: [1.0, 0.45, 1.7] })),
      k("parts_cabinet", "item", [0.5, 0.16, 0.6], ["blue", "anthracite", "red", "grey", "black"], { mount: "wall", elevation: 1.1 }),
      k("tool_charger", "item", [0.8, 0.2, 0.55], ["oak", "anthracite", "white", "black"], { mount: "wall", elevation: 1.2 }),
      k("bike_charger", "item", [0.2, 0.09, 0.45], ["black", "anthracite", "white"], { mount: "wall", elevation: 1.0 }),
      k("wheel_stop", "item", [0.55, 0.15, 0.1], ["black", "yellow"]),
      k("garage_door_opener", "item", [0.26, 3.0, 0.16], ["anthracite", "white", "black"], { mount: "ceiling" }),
    ],
  },
  {
    id: "technical",
    kinds: [
      k("water_heater", "item", [0.6, 0.6, 1.7], ["white", "silver", "anthracite"]),
      k("water_heater_wall", "item", [0.45, 0.48, 0.85], ["white", "silver", "anthracite"], { mount: "wall", elevation: 1.2 }),
      k("buffer_tank", "item", [0.8, 0.8, 1.8], ["silver", "white", "red", "anthracite"]),
      k("oil_tank", "item", [1.5, 0.75, 1.6], ["white", "green", "grey"]),
      k("water_tank", "item", [1.2, 1.2, 1.6], ["white", "blue", "green", "anthracite"]),
      k("rainwater_tank", "item", [1.2, 0.4, 1.4], ["anthracite", "green", "grey"]),
      k("gas_tank", "item", [2.5, 1.25, 1.5], ["white", "green", "grey"]),
      k("expansion_vessel", "item", [0.4, 0.4, 0.75], ["red", "white", "blue", "grey"]),
      k("water_pump", "item", [0.5, 0.35, 0.55], ["silver", "blue", "green", "red"]),
      k("water_softener", "item", [0.32, 0.52, 1.05], ["white", "black", "blue"]),
      k("fuse_box", "item", [0.55, 0.15, 0.8], ["white", "grey", "anthracite"], { mount: "wall", elevation: 1.1 }),
      k("network_cabinet", "item", [0.6, 0.4, 0.6], ["black", "anthracite", "white"], { mount: "wall", elevation: 1.2 }),
      k("home_battery", "item", [0.6, 0.2, 1.0], ["white", "anthracite", "silver"], { mount: "wall", elevation: 0.3 }),
      k("inverter", "item", [0.45, 0.18, 0.55], ["white", "anthracite", "silver"], { mount: "wall", elevation: 1.2 }),
      // what the house book points to: where the water and gas are shut off, the meters, the filters
      k("shutoff_valve", "item", [0.12, 0.1, 0.2], ["brass", "chrome"], { mount: "wall", elevation: 0.6, accents: ["red", "blue", "yellow", "black"], options: { handle: ["lever", "wheel"] } }),
      k("gas_valve", "item", [0.12, 0.1, 0.2], ["brass", "silver"], { mount: "wall", elevation: 1.0, accents: ["yellow", "red", "black"] }),
      k("water_meter", "item", [0.24, 0.12, 0.16], ["brass"], { mount: "wall", elevation: 0.5, accents: ["blue", "black"] }),
      k("gas_meter", "item", [0.34, 0.2, 0.32], ["grey", "white", "anthracite"], { mount: "wall", elevation: 1.2 }),
      k("electricity_meter", "item", [0.18, 0.08, 0.26], ["grey", "white", "black"], { mount: "wall", elevation: 1.5 }),
      k("water_filter", "item", [0.16, 0.14, 0.42], ["blue", "white", "anthracite"], { mount: "wall", elevation: 0.4 }),
      k("air_filter", "item", [0.6, 0.04, 0.4], ["white", "grey", "anthracite"], { mount: "wall", elevation: 0.15 }),
      k("pool_pump", "item", [0.65, 0.3, 0.38], ["blue", "anthracite", "grey"], { accents: ["black", "anthracite", "blue"] }),
      k("pool_filter", "item", [0.55, 0.6, 1.0], ["blue", "white", "sand", "grey"]),
      k("pool_doser", "item", [0.5, 0.32, 1.3], ["white", "anthracite", "grey"], { accents: ["white", "blue", "grey"] }),
      k("outdoor_spigot", "item", [0.1, 0.16, 0.16], ["brass", "chrome"], { mount: "wall", elevation: 0.45, accents: ["red", "black", "blue"] }),
    ],
  },
  {
    id: "sport",
    kinds: [
      k("treadmill", "item", [0.8, 1.9, 1.4], ["black", "anthracite", "white"], { accents: ["silver", "black"] }),
      k("walking_pad", "item", [0.55, 1.4, 0.13], ["black", "anthracite", "white"], { accents: ["silver", "black"] }),
      k("exercise_bike", "item", [0.55, 1.15, 1.25], ["black", "red", "silver"], { accents: ["anthracite", "white", "black"], ...FAMILY("style", { upright: [0.55, 1.15, 1.25], spin: [0.55, 1.15, 1.2] }) }),
      k("bike_trainer", "item", [0.6, 1.7, 1.05], ["black", "red", "blue", "silver"]),
      k("elliptical", "item", [0.7, 1.75, 1.6], ["black", "silver", "white"]),
      k("rowing_machine", "item", [0.55, 2.3, 0.6], ["black", "oak", "silver"], { accents: ["silver", "oak", "black"] }),
      k("power_rack", "item", [1.3, 1.4, 2.2], ["black", "red", "anthracite", "white"]),
      k("weight_bench", "item", [0.6, 1.25, 0.45], ["black", "red", "grey"], { accents: ["black", "silver"] }),
      k("dumbbell_rack", "item", [1.2, 0.45, 0.8], ["black", "anthracite", "red"], { accents: ["black", "silver"] }),
      k("punching_bag", "item", [0.38, 0.38, 1.8], ["black", "red", "sand"], { mount: "ceiling" }),
      k("yoga_mat", "rug", [0.62, 1.85, 0.006], ["green", "blue", "pink", "terracotta", "anthracite"]),
      k("exercise_ball", "item", [0.65, 0.65, 0.65], ["blue", "black", "red", "grey", "green"]),
      k("kettlebells", "item", [0.75, 0.24, 0.32], ["blue", "black", "red", "grey", "green"]),
      k("barbell", "item", [1.5, 0.6, 0.95], ["blue", "black", "red", "grey", "green"]),
      k("step_bench", "item", [1.1, 0.4, 0.2], ["blue", "black", "red", "grey", "green"]),
      k("wall_bars", "item", [0.9, 0.16, 2.3], ["oak", "white", "black"], { mount: "wall", elevation: 0.05 }),
      k("cable_machine", "item", [1.1, 1.2, 2.1], ["black", "anthracite", "white"], { accents: ["black", "red", "blue"] }),
      k("massage_chair", "armchair", [0.8, 1.35, 1.15], ["black", "beige", "brown", "grey"], { accents: ["anthracite", "white", "brown", "black"] }),
      k("sauna_cabin", "item", [2.0, 1.6, 2.05], ["oak", "walnut", "black", "sand"], { options: { heat: ["finnish", "infrared", "steam"] } }),
    ],
  },
  {
    id: "games_music",
    kinds: [
      k("billiard_table", "table", [1.4, 2.5, 0.8], ["walnut", "oak", "black"], { accents: ["oak", "walnut", "black"] }),
      k("table_tennis", "table", [1.52, 2.74, 0.76], ["blue", "green"]),
      k("foosball", "table", [0.75, 1.4, 0.92], ["oak", "black", "white", "red"], { accents: ["black", "red"] }),
      k("dartboard", "item", [0.45, 0.04, 0.45], ["black"], { mount: "wall", elevation: 1.5 }),
      k("arcade_cabinet", "item", [0.65, 0.8, 1.75], ["black", "red", "blue", "white"]),
      k("sim_rig", "item", [0.75, 1.6, 1.3], ["black", "red", "blue"], { accents: ["red", "black", "blue", "white"] }),
      k("piano_upright", "item", [1.5, 0.6, 1.25], ["black", "walnut", "white"]),
      k("piano_grand", "item", [1.5, 1.9, 1.0], ["black", "white", "walnut"]),
      k("keyboard_stand", "item", [1.3, 0.4, 0.95], ["black", "white", "red"], { accents: ["black", "silver"] }),
      k("guitar_stand", "item", [0.4, 0.35, 1.05], ["walnut", "oak", "red", "black", "sand"], { accents: ["black", "silver"], ...FAMILY("instrument", { acoustic: [0.4, 0.35, 1.05], electric: [0.4, 0.35, 1.05], bass: [0.4, 0.35, 1.2] }) }),
      k("drum_kit", "item", [1.6, 1.3, 1.1], ["red", "black", "blue", "walnut", "white"], { accents: ["chrome", "black"] }),
      k("guitar_amplifier", "item", [0.55, 0.28, 0.5], ["black", "beige", "red", "walnut"]),
      k("microphone_stand", "item", [0.55, 0.55, 1.6], ["black", "silver"]),
      k("music_stand", "item", [0.5, 0.45, 1.25], ["black", "silver", "oak"]),
      k("mixing_desk", "item", [0.6, 0.45, 0.14], ["black", "walnut", "oak"]),
      k("easel", "item", [0.7, 0.8, 1.65], ["oak", "walnut", "white"]),
    ],
  },
  {
    id: "pets",
    kinds: [
      k("dog_bed", "item", [0.9, 0.7, 0.25], ["grey", "beige", "anthracite", "green", "blue", "terracotta"], FAMILY("style", { cushion: null, basket: [0.8, 0.6, 0.28], cave: [0.5, 0.5, 0.42] })),
      k("dog_house", "item", [0.8, 1.0, 0.85], ["oak", "red", "green", "white"]),
      k("cat_tree", "item", [0.6, 0.6, 1.6], ["beige", "grey", "white", "anthracite"]),
      k("scratching_post", "item", [0.45, 0.45, 0.8], ["beige", "grey", "white", "anthracite"], FAMILY("style", { post: [0.45, 0.45, 0.8], barrel: [0.42, 0.42, 0.95] })),
      k("cat_shelf", "item", [0.6, 0.28, 0.2], ["oak", "white", "walnut", "black"], { mount: "wall", elevation: 1.1, accents: ["grey", "beige", "anthracite", "green"], ...FAMILY("style", { shelf: [0.6, 0.28, 0.2], steps: [1.2, 0.25, 0.95], bridge: [1.3, 0.25, 0.35] }) }),
      k("scratching_board", "item", [0.4, 0.05, 0.7], ["oak", "white", "walnut", "black"], { mount: "wall", elevation: 0.2 }),
      k("litter_box", "item", [0.6, 0.65, 0.62], ["white", "grey", "anthracite"], FAMILY("style", { self_cleaning: [0.6, 0.65, 0.62], covered: [0.42, 0.55, 0.45], open_tray: [0.4, 0.5, 0.14] })),
      k("pet_bowls", "item", [0.35, 0.2, 0.07], ["white", "black", "silver", "terracotta"]),
      k("pet_feeder", "item", [0.22, 0.3, 0.36], ["white", "black", "grey"]),
      k("pet_fountain", "item", [0.22, 0.22, 0.17], ["white", "grey", "blue"]),
      k("bird_cage", "item", [0.45, 0.45, 0.8], ["white", "black", "brass"]),
      k("pet_cage", "item", [0.8, 0.5, 0.5], ["white", "blue", "green", "grey", "oak"], FAMILY("style", { hamster: [0.8, 0.5, 0.5], cage: [1.0, 0.55, 0.5] })),
      k("rabbit_hutch", "item", [1.9, 0.7, 1.0], ["oak", "white", "green", "grey"]),
      k("pet_stairs", "item", [0.4, 0.6, 0.45], ["grey", "beige", "oak", "white"], FAMILY("style", { stairs: [0.4, 0.6, 0.45], ramp: [0.4, 1.1, 0.45] })),
      k("safety_gate", "fence", [0.85, 0.05, 0.78], ["white", "black", "oak"]),
      k("aquarium", "item", [1.0, 0.42, 1.3], WOOD),
      k("reptile_terrarium", "item", [1.0, 0.42, 1.3], WOOD),
    ],
  },
  {
    id: "patio",
    kinds: [
      k("cushion_box", "bench", [1.3, 0.65, 0.62], ["anthracite", "oak", "beige", "grey", "white"], { accents: ["silver", "black"] }),
      k("garden_table", "table", [1.6, 0.9, 0.74], ["oak", "anthracite", "white"], { accents: ["anthracite", "black", "silver"] }),
      k("bistro_set", "table", [1.5, 0.7, 0.72], ["green", "black", "white", "terracotta", "blue"], { accents: ["black", "green", "white"] }),
      k("garden_chair", "chair", [0.6, 0.6, 0.85], ["oak", "walnut", "anthracite", "white"]),
      k("adirondack_chair", "chair", [0.75, 0.9, 0.95], ["white", "oak", "green", "blue", "red"]),
      k("deck_chair", "chair", [0.6, 1.0, 0.9], ["blue", "terracotta", "green", "beige"], { accents: ["oak", "walnut", "black"] }),
      k("garden_sofa", "sofa", [1.9, 0.8, 0.7], ["anthracite", "sand", "grey"], { accents: ["anthracite", "black", "oak"] }),
      k("garden_bench", "bench", [1.5, 0.62, 0.85], ["oak", "walnut", "white", "green"], { accents: ["black", "anthracite", "green"] }),
      k("swing_bench", "bench", [2.3, 1.4, 2.0], ["oak", "white", "anthracite"]),
      k("beach_chair", "armchair", [1.25, 0.85, 1.6], ["blue", "white", "green", "red", "sand"]),
      k("sun_lounger", "item", [0.7, 1.95, 0.4], ["oak", "anthracite", "white"]),
      k("hammock", "item", [3.4, 1.0, 1.3], ["beige", "terracotta", "blue", "green"], { accents: ["oak", "walnut", "black"] }),
      k("parasol", "item", [2.8, 2.8, 2.5], ["sand", "white", "anthracite", "terracotta"], CLOTH),
      k("parasol_cantilever", "item", [3.0, 3.0, 2.6], ["sand", "anthracite", "white", "terracotta"], { accents: ["anthracite", "silver", "white"], ...CLOTH }),
      k("sun_sail", "item", [4.0, 3.5, 2.8], ["white", "sand", "anthracite", "terracotta"]),
      k("outdoor_rug", "rug", [2.4, 1.7, 0.01], ["blue", "green", "terracotta", "anthracite", "beige"], RUG(["stripes", "border", "check", "diamonds", "plain"])),
      k("patio_heater", "item", [0.8, 0.8, 2.25], ["silver", "black", "anthracite"], FAMILY("style", { mushroom: [0.8, 0.8, 2.25], pyramid: [0.5, 0.5, 2.2], electric: [0.75, 0.45, 1.9] })),
      k("fire_pit", "item", [0.9, 0.9, 0.4], ["terracotta", "black", "concrete"]),
      k("bbq_kettle", "item", [0.6, 0.6, 1.0], ["black", "red", "green"]),
      k("bbq_gas", "item", [1.35, 0.6, 1.15], ["black", "silver", "anthracite"]),
      k("bbq_smoker", "item", [1.3, 0.7, 1.35], ["black", "anthracite", "red"], FAMILY("style", { offset: [1.3, 0.7, 1.35], pellet: [1.3, 0.7, 1.25] })),
      k("kamado_grill", "item", [0.75, 0.7, 1.15], ["green", "black", "red", "anthracite"]),
      k("pizza_oven", "item", [1.0, 1.0, 1.6], ["concrete", "white", "anthracite", "terracotta"]),
      k("outdoor_kitchen", "kitchen", [2.4, 0.7, 0.92], ["concrete", "anthracite", "white", "terracotta"], { options: HANDLE }),
      k("string_lights", "item", [4.0, 0.1, 2.6], ["oak", "anthracite", "black"], FAMILY("bulbs", { warm: null, colourful: null })),
      k("lantern", "item", [0.25, 0.25, 0.55], ["black", "white", "brass", "anthracite"]),
      k("garden_light", "floor_lamp", [0.16, 0.16, 0.6], ["anthracite", "black", "silver"], FAMILY("style", { bollard: [0.16, 0.16, 0.6], spike: [0.14, 0.2, 0.32], torch: [0.14, 0.14, 1.5], path: [0.22, 0.22, 0.5] })),
    ],
  },
  {
    id: "landscape",
    kinds: [
      k("tree_deciduous", "tree", [6.3, 6.3, 7], ["green", "autumn"], { heights: TREE_HEIGHTS, grows: 0.9, measures: ["age", "trunk", "crown_from", "crown"], options: { species: ["oak", "beech", "maple", "japanese_maple", "linden", "horse_chestnut", "birch", "poplar", "willow", "rowan", "ginkgo", "magnolia", "cherry", "cherry_white", "apple", "pear", "fig", "persimmon", "olive", "holm_oak", "lemon", "orange", "crape_myrtle", "jacaranda", "eucalyptus"], season: ["auto", "budding", "blossom", "summer", "fruit", "autumn", "falling", "winter"], ...VARIANT }, planBy: "species", pictures: "species" }),
      k("tree_palm", "tree", [3.5, 3.5, 5], ["green"], { heights: TREE_HEIGHTS, grows: 0.6, measures: ["trunk"], options: { species: ["coconut", "date", "fan"], ...VARIANT }, planBy: "species", pictures: "species" }),
      k("tree_conifer", "pine", [2.6, 2.6, 7], ["green"], { heights: TREE_HEIGHTS, grows: 0.37, measures: ["age", "trunk", "crown_from", "crown"], options: { species: ["spruce", "fir", "pine", "black_pine", "stone_pine", "cedar", "larch", "cypress"], season: ["auto", "budding", "summer", "autumn", "falling", "winter"], ...VARIANT }, planBy: "species", pictures: "species", growsBy: { option: "species", grows: { spruce: 0.4, fir: 0.38, pine: 0.55, black_pine: 0.8, stone_pine: 1, cedar: 0.85, larch: 0.45, cypress: 0.18 } } }),
      k("tree_stump", "item", [0.5, 0.5, 0.4], ["oak"]),
      k("shrub", "bush", [1.2, 1.2, 1.2], ["green"], { heights: [0.3, 0.5, 1, 1.5, 2, 3, 4], grows: 1, options: { species: ["cherry_laurel", "boxwood", "hibiscus", "rose", "hydrangea", "rhododendron", "lilac", "forsythia", "camellia", "oleander", "bougainvillea", "buddleia", "holly", "juniper", "yew", "smoke_bush", "blueberry", "redcurrant", "raspberry", "pampas_grass", "miscanthus", "flax", "bamboo"], season: ["auto", "budding", "blossom", "summer", "fruit", "autumn", "falling", "winter"], ...VARIANT }, planBy: "species", pictures: "species" }),
      k("flower_bed", "flower_bed", [2, 0.8, 0.8], ["terracotta", "pink", "white", "blue"], {
        heights: [0.15, 0.3, 0.5, 0.8, 1.2, 1.8],
        options: { species: FLOWER_SPECIES, season: ["auto", "budding", "blossom", "summer", "autumn", "winter"], edging: ["timber", "stone", "none"], ...VARIANT },
        pictures: "species",
        heightBy: { option: "species", heights: { mixed: 0.8, tulip: 0.4, daffodil: 0.35, crocus: 0.15, iris: 0.7, allium: 0.9, peony: 0.8, poppy: 0.6, foxglove: 1.2, lavender: 0.5, coneflower: 0.8, sunflower: 1.8, dahlia: 1 } },
      }),
      k("flower_pots", "flower_bed", [0.9, 0.3, 0.5], POT),
      k("raised_bed", "flower_bed", [2.0, 0.8, 0.75], ["oak", "anthracite", "terracotta"], { heights: [0.25, 0.4, 0.75], options: { plants: ["mixed", "lettuce", "tomatoes", "herbs", "strawberries", "flowers"] }, planBy: "plants", pictures: "plants" }),
      k("planter_box", "plant", [1.2, 0.4, 0.9], ["anthracite", "terracotta", "concrete", "oak"]),
      k("planter_tall", "plant", [0.5, 0.5, 1.4], ["anthracite", "white", "terracotta", "concrete", "oak"]),
      k("railing_planter", "plant", [0.8, 0.28, 0.42], ["anthracite", "white", "terracotta", "green"], { mount: "wall", elevation: 0.75 }),
      k("boxwood_ball", "plant", [0.6, 0.6, 0.85], POT),
      k("topiary_cone", "plant", [0.55, 0.55, 1.4], POT),
      k("hedge_leafy", "hedge", [3, 0.7, 1.6], ["green"], { options: { species: ["cherry_laurel", "privet", "hornbeam", "beech", "hawthorn", "photinia", "holly", "yew", "thuja"], season: HEDGE_SEASONS, ...VARIANT }, pictures: "species" }),
      k("hedge_trimmed", "hedge", [3, 0.6, 1.4], ["green"], { options: { species: ["privet", "hornbeam", "beech", "yew", "thuja", "cherry_laurel", "boxwood", "photinia", "holly"], season: HEDGE_SEASONS, ...VARIANT }, pictures: "species" }),
      k("pond", "water", [2.6, 1.8, 0.15], ["grey", "sand", "anthracite"], { options: { edge: ["stones", "coping", "reeds"] } }),
      k("stream", "water", [4.0, 0.8, 0.3], ["grey", "sand", "anthracite"], { options: { style: ["brook", "rocky", "canal", "dry"] } }),
      k("fountain", "item", [1.2, 1.2, 1.2], ["concrete", "sand", "anthracite"]),
      k("bird_bath", "item", [0.55, 0.55, 0.75], ["concrete", "sand", "terracotta", "anthracite"]),
      k("bird_house", "item", [0.25, 0.25, 1.8], ["white", "oak", "green", "blue"]),
    ],
  },
  {
    id: "grounds",
    kinds: [
      k("fence_slats", "fence", [3.0, 0.08, 1.8], ["anthracite", "oak", "walnut", "grey", "white", "green"], { accents: ["black", "anthracite", "silver"], ...FAMILY("style", { slatted: [3.0, 0.08, 1.8], picket: [2.4, 0.06, 1.0], planks: [3.0, 0.1, 1.8] }), finishBy: { option: "style", finishes: { picket: "white", planks: "oak" } } }),
      k("privacy_screen", "fence", [1.8, 0.05, 1.8], ["sand", "oak", "anthracite", "grey", "white", "green"], FAMILY("material", { bamboo: null, wicker: null, glass: null })),
      k("side_awning", "fence", [3.0, 0.12, 1.7], ["sand", "oak", "anthracite", "grey", "white", "green"]),
      k("garden_gate", "fence", [1.2, 0.1, 1.2], ["oak", "white", "anthracite", "green"], { accents: ["black", "silver"] }),
      k("sliding_gate", "fence", [4.0, 0.1, 1.4], ["anthracite", "black", "silver", "oak"]),
      k("path_paving", "garden_path", [1.2, 3.0, 0.04], ["concrete", "grey", "sand", "anthracite", "terracotta", "oak", "walnut", "white"], { ...FAMILY("surface", { paving: [1.2, 3.0, 0.04], stepping: [0.6, 2.4, 0.05], boardwalk: [1.0, 3.0, 0.05], gravel: [1.2, 3.0, 0.04] }), finishBy: { option: "surface", finishes: { paving: PAVING, stepping: PAVING, gravel: ["grey", "sand", "anthracite", "terracotta", "white"], boardwalk: ["oak", "walnut", "grey", "anthracite", "white"] } } }),
      k("gazebo", "item", [3.0, 3.0, 2.7], ["anthracite", "white", "oak"], { accents: ["beige", "white", "grey", "green"] }),
      k("pergola", "item", [3.5, 3.0, 2.5], ["oak", "walnut", "anthracite", "white"], FAMILY("roof", { rafters: null, louvres: null, glass: null })),
      k("greenhouse", "item", [2.5, 1.9, 2.2], ["silver", "anthracite", "green"]),
      k("garden_shed", "item", [2.4, 2.0, 2.2], ["oak", "anthracite", "green", "grey", "red"]),
      k("carport", "item", [3.2, 5.5, 2.5], ["oak", "anthracite", "white", "walnut"], { accents: ["anthracite", "silver", "white"] }),
      k("bin_store", "item", [1.5, 0.85, 1.25], ["oak", "anthracite", "grey", "green"]),
      k("firewood_shelter", "item", [1.4, 0.6, 1.6], ["oak", "anthracite", "walnut"]),
    ],
  },
  {
    id: "garden",
    kinds: [
      k("log_stack", "item", [1.2, 0.4, 0.8], ["oak"]),
      k("wheelie_bin", "item", [0.58, 0.74, 1.07], ["anthracite", "green", "grey", "black"], { accents: ["anthracite", "blue", "brown", "yellow", "green", "red"] }),
      k("wheelie_bins", "item", [2.4, 0.75, 1.07], ["anthracite"]),
      k("compost_bin", "item", [0.8, 0.8, 0.8], ["oak", "green", "anthracite"]),
      k("rain_barrel", "item", [0.6, 0.6, 1.0], ["green", "anthracite", "oak"]),
      k("hose_reel", "item", [0.5, 0.35, 0.75], ["green", "anthracite", "blue"]),
      k("sprinkler", "item", [0.16, 0.16, 0.22], ["green", "anthracite", "black"]),
      k("valve_box", "item", [0.5, 0.36, 0.42], ["green", "black"]),
      k("outdoor_shower", "item", [0.5, 0.5, 2.2], ["oak", "silver", "black"]),
      k("rotary_dryer", "item", [2.6, 2.6, 1.9], ["silver", "white", "anthracite"]),
      k("wheelbarrow", "item", [0.62, 1.4, 0.62], ["green", "red", "silver"]),
      k("lawn_mower", "item", [0.55, 1.45, 1.0], ["green", "red", "anthracite", "blue"]),
      k("lawn_tractor", "item", [1.1, 1.9, 1.15], ["green", "red", "yellow", "anthracite"]),
      k("robot_mower", "item", [0.55, 0.65, 0.27], ["white", "anthracite", "green"], { ...FAMILY("style", { wired: [0.55, 0.65, 0.27], awd: [0.6, 0.8, 0.32], wire_free: [0.5, 0.62, 0.3] }), finishBy: { option: "style", finishes: { awd: "anthracite" } } }),
      k("robot_mower_dock", "item", [0.5, 0.7, 0.18], ["anthracite", "white", "green"]),
      k("robot_mower_garage", "item", [0.9, 1.0, 0.45], ["anthracite", "oak", "grey", "white"]),
      k("rtk_antenna", "item", [0.15, 0.15, 0.9], ["white", "black"]),
    ],
  },
  {
    id: "play",
    kinds: [
      k("pool", "water", [4.0, 2.2, 1.2], ["blue", "grey", "anthracite", "oak", "white"], { ...FAMILY("style", { rectangular: [4.0, 2.2, 1.2], frame_pool: [3.0, 2.0, 0.76], steel_wall: [4.6, 4.6, 1.2], inflatable: [3.05, 3.05, 0.76] }), finishBy: { option: "style", finishes: { steel_wall: "oak", frame_pool: ["blue", "grey", "anthracite", "white"], inflatable: ["blue", "grey", "anthracite", "white"] } } }),
      k("pool_inground", "water", [8.0, 4.0, 0.05], ["blue", "white", "anthracite", "sand"], { accents: ["concrete", "sand", "white", "oak"] }),
      k("paddling_pool", "water", [1.5, 1.5, 0.3], ["blue", "pink", "green", "yellow"]),
      k("hot_tub", "item", [2.2, 2.2, 0.9], ["walnut", "anthracite", "grey", "oak"]),
      k("ice_bath", "item", [0.95, 1.1, 1.0], ["oak", "walnut", "anthracite", "white"], FAMILY("style", { barrel: [0.95, 1.1, 1.0], insulated: [1.9, 0.75, 0.7] })),
      k("barrel_sauna", "item", [2.0, 2.4, 2.1], ["oak", "walnut", "anthracite"]),
      k("trampoline", "item", [3.0, 3.0, 2.6], ["green", "blue", "anthracite"], { options: { net: ["with", "without"] } }),
      k("swing", "item", [2.6, 1.6, 2.1], ["oak", "green", "blue"]),
      k("playhouse", "item", [1.5, 1.5, 1.8], ["blue", "red", "green", "white", "oak"]),
      k("play_tower", "item", [3.4, 1.4, 2.7], ["oak", "walnut", "white"], { accents: ["green", "red", "blue", "yellow"] }),
      k("sandbox", "item", [1.5, 1.5, 0.3], ["oak", "green", "blue"], { options: { roof: ["open", "lid", "canopy"] }, planBy: "roof", pictures: "roof" }),
    ],
  },
  {
    id: "vehicles",
    kinds: [
      k("car_hatchback", "car", [1.8, 4.1, 1.48], PAINT),
      k("car_estate", "car", [1.85, 4.8, 1.5], PAINT),
      k("car_saloon", "car", [1.85, 4.75, 1.44], PAINT),
      k("car_suv", "car", [1.95, 4.7, 1.7], PAINT),
      k("car_sports", "car", [1.9, 4.4, 1.25], PAINT, FAMILY("roof", { closed: null, open: null })),
      k("car_van", "car", [2.0, 5.0, 1.98], PAINT, FAMILY("use", { passenger: null, panel: null, camper: null })),
      k("car_pickup", "car", [2.0, 5.4, 1.85], PAINT),
      k("motorhome", "car", [2.3, 7.0, 3.0], ["white", "silver", "anthracite"]),
      k("caravan", "car", [2.3, 6.5, 2.6], ["white", "silver", "beige"]),
      k("trailer", "item", [1.5, 3.0, 0.9], ["silver", "anthracite", "black"], FAMILY("load", { open: [1.5, 3.0, 0.9], box: [1.6, 3.4, 1.7] })),
      k("boat_trailer", "item", [2.0, 5.6, 1.6], ["blue", "white", "red", "anthracite", "green"]),
      k("motorcycle", "car", [0.8, 2.15, 1.15], PAINT),
      k("motor_scooter", "car", [0.7, 1.85, 1.15], PAINT),
      k("quad_bike", "car", [1.1, 1.9, 1.15], PAINT),
      k("e_scooter", "item", [0.45, 1.1, 1.2], ["black", "white", "red", "anthracite"]),
      k("bicycle", "item", [0.6, 1.75, 1.05], ["black", "red", "blue", "silver", "green"], FAMILY("style", { touring: [0.6, 1.75, 1.05], electric: [0.62, 1.8, 1.1], cargo: [0.7, 2.5, 1.1], kids: [0.5, 1.2, 0.75] })),
      k("car_bus_classic", "car", [2.05, 4.35, 1.94], ["red", "blue", "green", "yellow", "terracotta", "grey", "black"], { accents: ["white", "beige", "silver", "black"], ...FAMILY("roof", { closed: null, pop_up: null, boards: null }) }),
      k("bike_rack", "item", [1.6, 0.5, 0.8], ["silver", "anthracite"], FAMILY("place", { ground: [1.6, 0.5, 0.8], wall: [1.2, 0.4, 1.5] })),
      k("wallbox", "item", [0.26, 0.13, 0.4], ["white", "anthracite", "black"], { mount: "wall", elevation: 1.0, ...FAMILY("style", { cable: null, socket: null }) }),
      k("charging_pillar", "item", [0.24, 0.2, 1.3], ["anthracite", "white", "black", "silver"], { accents: ["black", "blue", "green"] }),
    ],
  },
  {
    id: "building",
    kinds: [
      k("column", "item", [0.3, 0.3, 2.5], ["white", "concrete", "oak", "anthracite", "black", "marble"], { ...FAMILY("shape", { round: [0.3, 0.3, 2.5], square: [0.3, 0.3, 2.5], steel: [0.2, 0.2, 2.5], classic: [0.42, 0.42, 2.5], pilaster: [0.4, 0.14, 2.5] }), finishBy: { option: "shape", finishes: { steel: ["white", "anthracite", "black", "silver"] } } }),
      k("ceiling_beam", "item", [3.0, 0.18, 0.24], ["oak", "walnut", "white", "concrete", "black", "anthracite"], { mount: "ceiling", ...FAMILY("style", { solid: [3.0, 0.18, 0.24], steel: [3.0, 0.15, 0.2] }), finishBy: { option: "style", finishes: { steel: ["anthracite", "black", "white", "silver", "red"] } } }),
      k("coffered_ceiling", "item", [3.6, 2.7, 0.16], ["white", "oak", "walnut", "beige"], { mount: "ceiling" }),
      k("chimney", "item", [0.6, 0.45, 3.5], ["terracotta", "anthracite", "white", "concrete"]),
      k("chimney_breast", "item", [1.4, 0.5, 2.5], ["white", "terracotta", "concrete", "anthracite"]),
      k("room_divider_slats", "item", [1.2, 0.08, 2.5], ["oak", "walnut", "black", "white"]),
      k("wall_panel", "item", [1.8, 0.045, 2.5], ["oak", "walnut", "white", "anthracite", "black", "green", "blue", "grey", "beige"], { mount: "wall", elevation: 0, accents: ["walnut", "black", "beige", "green", "terracotta"], ...FAMILY("style", { slats: [1.8, 0.045, 2.5], wainscot: [2.4, 0.04, 1.0], fabric: [1.8, 0.05, 1.2], foam: [1.2, 0.06, 1.2], hexagons: [1.2, 0.05, 1.0] }), finishBy: { option: "style", finishes: { fabric: ["grey", "beige", "green", "blue", "terracotta", "anthracite", "black", "white"], foam: ["anthracite", "black", "grey", "blue", "white"] } } }),
      k("half_wall", "item", [1.6, 0.14, 1.1], ["white", "concrete", "beige", "terracotta", "anthracite"], { accents: ["oak", "white", "walnut", "marble", "black"] }),
      k("platform", "item", [3.0, 1.8, 0.36], ["oak", "walnut", "concrete", "grey", "white"], { accents: ["white", "anthracite", "oak", "walnut"], heights: [0.18, 0.36, 0.54], options: { edge: ["plain", "led"] } }),
      k("handrail", "item", [2.0, 0.08, 0.09], ["oak", "walnut", "silver", "black", "white"], { mount: "wall", elevation: 0.85, accents: ["silver", "black", "brass"], options: { edge: ["plain", "led"] } }),
      k("attic_ladder", "item", [0.7, 1.7, 2.5], ["oak", "silver", "white"], { mount: "ceiling", options: { fold: ["open", "closed"] }, planBy: "fold" }),
      k("glass_partition", "item", [2.0, 0.06, 2.5], ["black", "anthracite", "white", "brass"]),
      k("glass_block_wall", "item", [1.6, 0.08, 2.4], ["white", "grey", "black"]),
      k("solar_panel", "item", [1.13, 1.72, 0.04], ["black", "blue"]),
      k("balcony_solar", "item", [1.75, 0.3, 1.1], ["black"], FAMILY("place", { railing: [1.75, 0.3, 1.1], ground: [1.15, 1.0, 1.5] })),
      k("power_station", "item", [0.4, 0.28, 0.32], ["anthracite", "grey", "yellow", "white"]),
      k("satellite_dish", "item", [0.65, 0.55, 0.7], ["white", "anthracite", "grey"], { mount: "wall", elevation: 2.2 }),
    ],
  },
  {
    id: "seasonal",
    kinds: [
      k("christmas_tree", "plant", [1.2, 1.2, 2.1], ["green"], { accents: ["red", "yellow", "silver", "white", "blue"], season: "christmas" }),
      k("pumpkin", "item", [0.38, 0.38, 0.32], ["terracotta", "white", "green"], { options: { carved: ["lantern", "plain"] }, season: "halloween" }),
      k("snowman", "item", [0.7, 0.7, 1.3], ["white"], { season: "winter" }),
      k("halloween_skeleton", "item", [0.5, 0.4, 1.75], ["white"], { season: "halloween" }),
      k("halloween_tombstones", "item", [1.4, 0.5, 0.7], ["grey", "anthracite"], { season: "halloween" }),
      k("halloween_ghost", "item", [0.6, 0.6, 1.5], ["white"], { season: "halloween" }),
      k("halloween_cauldron", "item", [0.6, 0.6, 0.55], ["black"], { season: "halloween" }),
      k("halloween_spider_web", "item", [1.2, 0.05, 1.2], ["white"], { mount: "wall", elevation: 1.2, season: "halloween" }),
      k("halloween_bats", "item", [1.8, 0.05, 0.5], ["black", "anthracite"], { mount: "wall", elevation: 1.7, season: "halloween" }),
      k("scarecrow", "item", [0.7, 0.4, 1.8], ["sand", "brown"], { season: "autumn" }),
      k("advent_wreath", "item", [0.4, 0.4, 0.22], ["green"], { accents: ["red", "white", "yellow", "pink"], season: "christmas" }),
      k("christmas_reindeer", "item", [0.9, 0.35, 1.1], ["white", "yellow"], { season: "christmas" }),
      k("christmas_star_window", "item", [0.5, 0.05, 0.5], ["white", "red", "yellow"], { mount: "wall", elevation: 1.4, season: "christmas" }),
      k("candle_arch", "item", [0.45, 0.08, 0.3], ["oak", "white", "black"], { season: "christmas" }),
      k("nutcracker", "item", [0.25, 0.2, 0.6], ["red", "blue", "green"], { season: "christmas" }),
      k("christmas_presents", "item", [0.7, 0.5, 0.35], ["red", "green", "blue", "white"], { accents: ["yellow", "silver", "red", "white"], season: "christmas" }),
      k("easter_bunny", "item", [0.35, 0.3, 0.55], ["sand", "white", "brown"], { season: "easter" }),
      k("easter_tree", "plant", [0.5, 0.5, 1.0], ["white", "terracotta", "sand"], { season: "easter" }),
      k("easter_basket", "item", [0.35, 0.3, 0.25], ["sand", "brown", "white"], { season: "easter" }),
      k("menorah", "item", [0.4, 0.12, 0.35], ["silver", "brass"], { season: "hanukkah" }),
      k("diwali_diyas", "item", [0.4, 0.3, 0.06], ["terracotta"], { season: "diwali" }),
      k("ramadan_lantern", "item", [0.25, 0.25, 0.5], ["brass", "silver", "black"], { season: "ramadan" }),
      k("chinese_lanterns", "item", [1.0, 0.4, 0.6], ["red", "yellow"], { mount: "ceiling", season: "lunar_new_year" }),
    ],
  },
];

/**
 * What a piece is, for the entity it links to and what it does when linked: a `screen`
 * shows what plays, a `vehicle` is there only while it is home, a `bin` tells its pickup
 * day, a `plant` when it is thirsty… The drawing marks the parts that react (render/modern.ts).
 */
export type Tag =
  | "light" | "media_player" | "screen" | "speaker" | "climate" | "heating" | "fan" | "humidifier" | "cover" | "fire"
  | "detector" | "sensor" | "switch" | "camera" | "alarm" | "appliance" | "charger" | "vehicle" | "bin" | "mailbox" | "plant" | "solar"
  | "water" | "picture" | "valve";

const LAMP_TYPES: FurnitureType[] = ["floor_lamp", "table_lamp", "wall_lamp", "ceiling_lamp"];
const TAG_RULES: [RegExp, Tag[]][] = [
  [/^(tv_|monitor|projector|smart_display|wall_tablet)/, ["media_player", "screen"]],
  [/^(speaker|soundbar|smart_speaker|record_player|av_receiver)/, ["media_player", "speaker"]],
  [/^(game_console|hifi_rack|sim_rig)/, ["media_player"]],
  [/^(radiator|towel_radiator|heating_panel|boiler|ufh_manifold|sauna_cabin)/, ["climate", "heating"]],
  [/^(ac_|heat_pump|thermostat|hot_tub|ice_bath)/, ["climate"]],
  [/^(fan_|exhaust_fan|air_purifier|ceiling_fan|ventilation_unit|kitchen_hood|hood_island)/, ["fan"]],
  [/^((de)?humidifier|aroma_diffuser)/, ["humidifier"]],
  [/^(curtains|blind|sliding_gate|garden_gate|safety_gate|garage_door_opener|side_awning)/, ["cover"]],
  [/^(fireplace|fire_pit)/, ["fire"]],
  [/^(garden_light|string_lights|alarm_clock|plant_shelf|herb_garden|lantern|aquarium|christmas_tree|pumpkin|advent_wreath|christmas_reindeer|christmas_star_window|candle_arch|menorah|diwali_diyas|ramadan_lantern|chinese_lanterns|halloween_ghost|halloween_cauldron)/, ["light"]],
  [/^(smoke_detector|co_detector|leak_sensor|motion_sensor|contact_sensor)/, ["detector"]],
  [/^(climate_sensor|air_quality_monitor|water_meter|gas_meter|electricity_meter|bathroom_scale|(oil|water|rainwater|gas)_tank|expansion_vessel|power_station|ups)/, ["sensor"]],
  [/^(shutoff_valve|gas_valve)/, ["valve"]],
  [/^(smart_plug|power_strip|wall_switch|wall_socket)/, ["switch"]],
  [/^(doorbell_camera|security_camera|baby_monitor)/, ["camera"]],
  [/^(keypad|siren)/, ["alarm"]],
  [/^(washer|dryer|kitchen_base|kitchen_tall|kitchenette|water_heater|water_pump|buffer_tank|water_softener|air_fryer|food_processor|rice_cooker|popcorn_maker|air_compressor|range_cooker|microwave|coffee_|toaster|kettle|stand_mixer|fridge_|wine_fridge|freezer_chest|vacuum_stick|robot_dock|pet_feeder|pet_fountain|litter_box)/, ["appliance"]],
  [/^(wallbox|charging_pillar|bike_charger|tool_charger)/, ["charger"]],
  [/^(car_|motorcycle|motor_scooter|e_scooter|bicycle|quad_bike|caravan|motorhome|trailer|boat_trailer)/, ["vehicle"]],
  [/^(wheelie_bin|bin_store|kitchen_bin|waste_sorting|compost_bin)/, ["bin"]],
  [/^(mailbox|parcel_box)/, ["mailbox"]],
  [/^(solar_panel|balcony_solar)/, ["solar"]],
  [/^(pool|pond|stream|sprinkler|valve_box|paddling_pool)/, ["water"]],
  [/^picture_frame/, ["picture"]],
  [/^printer_3d/, ["appliance"]],
];

/** A kind's tags (its group's too: everything in Plants is a plant). */
export function kindTags(kind: string | undefined, type?: FurnitureType): Tag[] {
  const tags = new Set<Tag>();
  if (type && LAMP_TYPES.includes(type)) tags.add("light");
  if (type === "tv") ["media_player", "screen"].forEach((t) => tags.add(t as Tag));
  if (type === "ceiling_fan") tags.add("fan");
  if (type === "washer") tags.add("appliance");
  if (kind) {
    for (const [re, t] of TAG_RULES) if (re.test(kind)) t.forEach((x) => tags.add(x));
    if (MODERN_GROUPS.some((g) => g.id.startsWith("plants_") && g.kinds.some((x) => x.id === kind))) tags.add("plant");
  }
  return [...tags];
}

/** The entity domain each tag links to, in the order they are tried. */
export const TAG_DOMAINS: Partial<Record<Tag, string>> = {
  light: "light", media_player: "media_player", climate: "climate", fan: "fan", humidifier: "humidifier", cover: "cover", fire: "switch",
  detector: "binary_sensor", sensor: "sensor", switch: "switch", camera: "camera", alarm: "alarm_control_panel", appliance: "sensor",
  charger: "sensor", vehicle: "device_tracker", bin: "sensor", mailbox: "binary_sensor", plant: "plant", solar: "sensor",
  water: "switch", picture: "image", valve: "valve",
};

export const MODERN: Record<string, ModernKind> = Object.fromEntries(MODERN_GROUPS.flatMap((g) => g.kinds.map((x) => [x.id, x])));

/**
 * The piece a card draws for a type when it shows detailed furniture and the piece names
 * no model (or names one of the Kenney models Homeslice once bundled).
 */
export const DEFAULT_KIND: Partial<Record<FurnitureType, string>> = {
  sofa: "sofa",
  sofa_corner: "sofa_corner",
  armchair: "armchair",
  coffee_table: "coffee_table",
  side_table: "side_table",
  tv: "tv_stand",
  shelf: "bookshelf",
  rug: "rug",
  floor_lamp: "floor_lamp_tripod",
  table_lamp: "table_lamp",
  plant: "monstera",
  table: "dining_table",
  chair: "chair_wood",
  stool: "stool_wood",
  kitchen: "kitchen",
  kitchen_upper: "kitchen_upper",
  fridge: "fridge_freestanding",
  bed: "bed",
  bed_single: "bed_single",
  nightstand: "nightstand",
  wardrobe: "wardrobe",
  desk: "desk",
  bathtub: "bathtub",
  shower: "shower_glass",
  toilet: "toilet_wall",
  sink: "vanity",
  mirror: "mirror_wall",
  washer: "washer",
  dryer: "dryer",
  wall_lamp: "wall_sconce",
  ceiling_lamp: "pendant_dome",
  ceiling_fan: "ceiling_fan",
  tree: "tree_deciduous",
  // a small tree is the broadleaf tree at its size (its branches follow its height)
  tree_small: "tree_deciduous",
  pine: "tree_conifer",
  bush: "shrub",
  hedge: "hedge_leafy",
  flower_bed: "flower_bed",
  fence: "fence_slats",
  garden_path: "path_paving",
  water: "pond",
  bench: "dining_bench",
  car: "car_estate",
};

/** The default piece for a type as mounted (a TV on a wall has no stand). */
export function defaultKind(type: FurnitureType, mount = "floor"): string | undefined {
  if (type === "tv" && mount === "wall") return "tv_wall";
  return DEFAULT_KIND[type];
}
