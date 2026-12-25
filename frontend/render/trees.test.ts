import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MODERN, growthOf, resolveKind } from "../model/modern";
import { buildModern } from "./modern";
import { reachable } from "./modern/trees/broadleaf";
import { ageOf, treeMeasures } from "./modern/trees/measures";

/** A built tree's triangles, and those in leaf-like (double-sided) materials. */
function count(kind: string, h: number, options: Record<string, string>, wide = 0.9) {
  const g = buildModern(kind, [h * wide, h * wide], h, undefined, undefined, options)!;
  let tris = 0;
  let leaves = 0;
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    tris += n;
    const m = o.material as THREE.Material;
    if (m.side === THREE.DoubleSide) leaves += n;
  });
  const box = new THREE.Box3().setFromObject(g);
  return { tris, leaves, height: box.max.y - box.min.y };
}

/** How wide and tall a built tree is, and its trunk's thickness between two heights. */
function shape(kind: string, size: [number, number], h: number, options: Record<string, string>, from = 0.8, to = 1) {
  const g = buildModern(kind, size, h, undefined, undefined, { season: "winter", ...options })!;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  return { width: box.max.x - box.min.x, height: box.max.y, tris: count(kind, h, options, size[0] / h).tris, wood: wood(g, from, to) };
}
/** The widest any part standing on the ground is between two heights (its trunk below the crown). */
function wood(g: THREE.Group, from: number, to: number) {
  let widest = 0;
  const p = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  for (let y = from; y <= to; y += (to - from) / 4)
    for (const side of [-1, 1]) {
      ray.set(p.set(side * 5, y, 0.001), new THREE.Vector3(-side, 0, 0));
      const hit = ray.intersectObject(g, true)[0];
      if (hit) widest = Math.max(widest, Math.abs(hit.point.x) * 2);
    }
  return widest;
}

describe("a tree's own measures", () => {
  const oak = (options: Record<string, string> = {}, size: [number, number] = [6, 6]) => shape("tree_deciduous", size, 7, { species: "oak", ...options });

  it("follow the height when they aren't given", () => {
    const m = treeMeasures("tree_deciduous", { species: "oak" }, 7);
    expect(m).toMatchObject({ age: ageOf(7), older: 0, grown: 7 });
    // written down as they are, the tree is the same one
    expect(oak({ trunk: String(m.trunk), crown_from: String(m.crownFrom), age: String(m.age * 100) }).height).toBeCloseTo(oak().height, 1);
    // what isn't a number is left out
    expect(treeMeasures("tree_deciduous", { species: "oak", age: "old", trunk: "" }, 7)).toEqual(m);
  });

  it("the trunk is as thick as given, whatever the age and height", () => {
    for (const age of ["0", "100"]) expect(treeMeasures("tree_deciduous", { species: "oak", trunk: "0.8", age }, 7).trunk).toBe(0.8);
    const [thin, thick] = [oak({ trunk: "0.2" }), oak({ trunk: "0.8" })];
    expect(thin.wood).toBeLessThan(0.3);
    expect(thick.wood).toBeGreaterThan(0.6);
    expect(thick.height).toBeCloseTo(thin.height, 0);
  });

  it("an older tree has more branches and a thicker trunk at the same height and width", () => {
    const [young, old] = [oak({ age: "0" }), oak({ age: "100" })];
    expect(old.tris).toBeGreaterThan(young.tris * 1.5);
    expect(old.wood).toBeGreaterThan(young.wood * 2);
    expect(old.height).toBeCloseTo(young.height, 0);
    const share = (age: string) => treeMeasures("tree_deciduous", { species: "oak", age }, 7).crownShare;
    expect(share("0")).toBe(share("100"));
  });

  it("the crown is as wide as the piece with crown: fill, else as its species grows", () => {
    const poplar = (options: Record<string, string>) => shape("tree_deciduous", [6, 6], 7, { species: "poplar", ...options }).width;
    expect(poplar({})).toBeLessThan(3);
    expect(poplar({ crown: "fill" })).toBeGreaterThan(5);
  });

  it("conifers and palms take theirs", () => {
    // bare up to its crown: only the trunk at two metres
    const spruce = (options: Record<string, string>) => shape("tree_conifer", [3, 3], 7, { species: "spruce", ...options }, 1.8, 2.2).wood;
    expect(spruce({ crown_from: "3.5" })).toBeLessThan(0.4);
    expect(spruce({})).toBeGreaterThan(0.6);
    expect(treeMeasures("tree_palm", { species: "date", trunk: "0.9" }, 7).trunk).toBe(0.9);
    expect(shape("tree_palm", [4, 4], 7, { species: "date", trunk: "0.9" }, 1.8, 2.2).wood).toBeGreaterThan(shape("tree_palm", [4, 4], 7, { species: "date", trunk: "0.3" }, 1.8, 2.2).wood);
  });
});

describe("trees grown from their height", () => {
  it("a sapling has a few twigs, a giant a full crown, each its own height", () => {
    const small = count("tree_deciduous", 1, { season: "summer" });
    const big = count("tree_deciduous", 15, { season: "summer" });
    expect(big.tris).toBeGreaterThan(small.tris * 4);
    expect(small.height).toBeCloseTo(1, 0);
    expect(big.height).toBeGreaterThan(13);
  });

  it("a branch forks no higher than its lowest clump lets it: none drops to its leaves", () => {
    const clumps = [{ p: new THREE.Vector3(2, 3, 0) }, { p: new THREE.Vector3(1, 5, 0) }];
    const at = new THREE.Vector3(0, 9, 0);
    expect(reachable(at, clumps, 0.1)).toBeCloseTo(3.2);
    // where a limb leaves the trunk: lower, so that it rises to them
    expect(reachable(at, clumps, -0.35)).toBeCloseTo(2.3);
  });

  it("each species grows its own way", () => {
    const sizes = ["oak", "beech", "maple", "japanese_maple", "linden", "horse_chestnut", "birch", "poplar", "willow", "rowan", "ginkgo", "magnolia", "cherry", "cherry_white", "apple", "pear", "fig", "persimmon", "olive", "holm_oak", "lemon", "orange", "crape_myrtle", "jacaranda", "eucalyptus"].map((s) => count("tree_deciduous", 8, { species: s, season: "summer" }).tris);
    expect(new Set(sizes).size).toBe(sizes.length);
    const conifers = ["spruce", "pine", "cypress"].map((s) => count("tree_conifer", 8, { species: s }, 0.37).tris);
    expect(new Set(conifers).size).toBe(3);
    const palms = ["coconut", "date", "fan"].map((s) => count("tree_palm", 8, { species: s }, 0.6).tris);
    expect(new Set(palms).size).toBe(3);
  });

  it("stands bare in winter and fuller in summer than while budding", () => {
    const winter = count("tree_deciduous", 8, { season: "winter" });
    const budding = count("tree_deciduous", 8, { season: "budding" });
    const summer = count("tree_deciduous", 8, { season: "summer" });
    expect(winter.leaves).toBe(0);
    expect(summer.leaves).toBeGreaterThan(0);
    expect(summer.tris).toBeGreaterThan(budding.tris);
  });

  it("bushes: each species its own, from several stems, flowering in season", () => {
    const species = ["cherry_laurel", "boxwood", "hibiscus", "rose", "hydrangea", "rhododendron", "lilac", "forsythia", "camellia", "oleander", "bougainvillea", "buddleia", "holly", "juniper", "yew", "smoke_bush", "blueberry", "redcurrant", "raspberry"];
    const sizes = species.map((s) => count("shrub", 1.5, { species: s, season: "summer" }, 1).tris);
    // (without a canvas, two may come out alike: drawn with plain leaves, not their own)
    expect(new Set(sizes).size).toBeGreaterThan(species.length - 3);
    expect(count("shrub", 0.3, { species: "rose" }, 1).height).toBeLessThan(0.4);
    expect(count("shrub", 1.5, { species: "forsythia", season: "winter" }, 1).leaves).toBe(0);
    expect(resolveKind("rose_bush")).toEqual({ id: "shrub", options: { species: "rose" } });
  });

  it("bushes: big flowers drawn as flowers, canes from the ground", () => {
    // a hibiscus's and a hydrangea's flowers come on top of their leaves
    for (const s of ["hibiscus", "hydrangea", "rose", "camellia", "rhododendron"])
      expect(count("shrub", 1.5, { species: s, season: "blossom" }, 1).tris, s).toBeGreaterThan(count("shrub", 1.5, { species: s, season: "summer" }, 1).tris);
    // a hydrangea's canes stand bare in winter, many of them
    const winter = count("shrub", 1.5, { species: "hydrangea", season: "winter" }, 1);
    expect(winter.leaves).toBe(0);
    // (a lilac's wood has its curved limbs and side twigs: a quarter of it)
    expect(winter.tris).toBeGreaterThan(count("shrub", 1.5, { species: "lilac", season: "winter" }, 1).tris / 4);
  });

  it("grasses: only long leaves, plumes from late summer", () => {
    const flax = count("shrub", 1.2, { species: "flax", season: "winter" }, 1);
    expect(flax.leaves).toBe(flax.tris);
    expect(flax.tris).toBe(count("shrub", 1.2, { species: "flax", season: "summer" }, 1).tris);
    expect(count("shrub", 2, { species: "pampas_grass", season: "winter" }, 1).tris).toBeGreaterThan(count("shrub", 2, { species: "pampas_grass", season: "summer" }, 1).tris);
    // cut back in spring: the new blades short
    expect(count("shrub", 1.5, { species: "miscanthus", season: "budding" }, 1).height).toBeLessThan(count("shrub", 1.5, { species: "miscanthus", season: "summer" }, 1).height * 0.7);
    expect(count("shrub", 1.5, { species: "miscanthus", season: "blossom" }, 1).height).toBeCloseTo(1.5, 0);
  });

  it("grows another way in each variant", () => {
    const variants = ["1", "2", "3"].map((x) => count("tree_deciduous", 8, { season: "summer", variant: x }).tris);
    expect(new Set(variants).size).toBeGreaterThan(1);
  });

  it("the older trees are species of the two now", () => {
    expect(resolveKind("tree_birch")).toEqual({ id: "tree_deciduous", options: { species: "birch" } });
    expect(resolveKind("tree_pine")).toEqual({ id: "tree_conifer", options: { species: "pine" } });
  });
  it("each conifer grows its own width: a stone pine as wide as tall, a cypress a pencil, others as the kind", () => {
    const conifer = MODERN.tree_conifer;
    expect(growthOf(conifer, { species: "stone_pine" })).toBe(1);
    expect(growthOf(conifer, { species: "cypress" })).toBeLessThan(0.25);
    // the first species when none is chosen; a kind without species widths grows as it says
    expect(growthOf(conifer, {})).toBe(0.4);
    expect(growthOf(MODERN.tree_deciduous, { species: "oak" })).toBe(MODERN.tree_deciduous.grows);
  });
});
