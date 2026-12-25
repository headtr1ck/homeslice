// A tree's measures: they follow its height unless it says its own (options age, trunk,
// crown_from, crown). The builders draw by them and the editor shows them.
import { BROADLEAF, type Broadleaf } from "./species";

export interface TreeMeasures {
  /** How old it looks: 0 a sapling, 1 an old tree. */
  age: number;
  /** How much older (or younger) than its height tells: 0 unless it has an age of its own. */
  older: number;
  /** The height its wood is grown for (metres): its own, or between that and its age's. */
  grown: number;
  /** The trunk's thickness above its flare (metres). */
  trunk: number;
  /** Where the crown starts (metres above the ground); a palm's is always at its top. */
  crownFrom: number;
  /** The crown's width, a share of the piece's. */
  crownShare: number;
}

type Options = Record<string, string | number>;

/** How grown a tree of height h is: 0 for a sapling of a metre, 1 from 15 m. */
export const ageOf = (h: number) => Math.max(0, Math.min(1, (h - 1) / 14));

/** A number among a piece's options, within its limits (undefined: not given). */
const given = (options: Options, key: string, min: number, max: number) => {
  const x = options[key] === undefined || options[key] === "" ? NaN : Number(options[key]);
  return Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : undefined;
};

/** The conifers: the trunk's thickness per metre of height, and where the crown starts as a share of it. */
const CONIFER: Record<string, { trunk: number; from: (age: number, grown: number, h: number) => number }> = {
  spruce: { trunk: 0.028, from: (age) => 0.03 + 0.08 * age },
  pine: { trunk: 0.038, from: (age, grown) => (grown < 4.5 ? 0.2 : 0.42 + 0.18 * age) },
  cypress: { trunk: 0.024, from: (_a, _g, h) => Math.min(0.3 / h, 0.08) },
  cedar: { trunk: 0.052, from: () => 0.2 },
  stone_pine: { trunk: 0.05, from: (age) => 0.72 + 0.08 * (1 - age) },
  black_pine: { trunk: 0.06, from: () => 0.308 },
};

/** The palms' trunks: thickness per metre of height and what is added to it, the thinnest and the thickest. */
const PALM: Record<string, [number, number, number, number]> = { coconut: [0.044, 0.1, 0.14, 0.48], date: [0.07, 0.12, 0.16, 0.84], fan: [0.044, 0.12, 0.12, 0.64] };

/** The measures of a tree (modern:<kind>) of height h. */
export function treeMeasures(kind: string, options: Options, h: number): TreeMeasures {
  const species = String(options.species ?? "");
  if (kind === "tree_palm") {
    const [per, more, min, max] = PALM[species] ?? PALM.coconut;
    return { ...ages(options, h), trunk: given(options, "trunk", 0.03, 3) ?? Math.max(min, Math.min(max, per * h + more)), crownFrom: h * 0.8, crownShare: 1 };
  }
  if (kind === "tree_conifer") {
    const sp = CONIFER[species] ?? CONIFER.spruce;
    const a = ages(options, h);
    const least = ["cedar", "stone_pine", "black_pine"].includes(species) ? 0.04 : species === "cypress" ? 0.024 : 0.03;
    return {
      ...a,
      trunk: given(options, "trunk", 0.01, 3) ?? Math.max(least, sp.trunk * a.grown),
      crownFrom: given(options, "crown_from", 0, h * 0.85) ?? h * sp.from(a.age, a.grown, h),
      crownShare: species === "cypress" && options.crown !== "fill" ? 0.55 : 1,
    };
  }
  return broadleafMeasures(BROADLEAF[species] ?? BROADLEAF.oak, options, h);
}

function ages(options: Options, h: number) {
  // (given from 0 to 100)
  const own = given(options, "age", 0, 100);
  const age = own === undefined ? ageOf(h) : own / 100;
  // (a tall young tree still needs more of a trunk than a sapling's, a small old one less than a giant's)
  return { age, older: age - ageOf(h), grown: own === undefined ? h : Math.sqrt(h * (1 + 14 * age)) };
}

/** A broadleaf tree's, or a bush's (old at 2.5 m, always by its height). */
export function broadleafMeasures(sp: Broadleaf, options: Options, h: number): TreeMeasures {
  const a = sp.stems ? { age: Math.min(1, h / 2.5), older: 0, grown: h } : ages(options, h);
  const own = sp.stems ? {} : options;
  return {
    ...a,
    // (as stout as its crown asks: a big crown on a pole reads as a lollipop)
    trunk: given(own, "trunk", 0.01, 3) ?? 2 * Math.max(sp.stems ? 0.006 : 0.012, sp.stout * a.grown * (sp.stems ? 1 : 1.25)),
    // a young tree starts its crown lower, and a small one is slimmer
    crownFrom: given(own, "crown_from", 0, h * 0.85) ?? h * sp.clear * (0.75 + 0.25 * a.age),
    crownShare: own.crown === "fill" ? 1 : sp.width * (0.75 + 0.25 * (sp.stems ? a.age : ageOf(h))),
  };
}
