import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MODERN, growthOf, resolveKind } from "../model/modern";
import { buildModern } from "./modern";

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

describe("trees grown from their height", () => {
  it("a sapling has a few twigs, a giant a full crown, each its own height", () => {
    const small = count("tree_deciduous", 1, { season: "summer" });
    const big = count("tree_deciduous", 15, { season: "summer" });
    expect(big.tris).toBeGreaterThan(small.tris * 4);
    expect(small.height).toBeCloseTo(1, 0);
    expect(big.height).toBeGreaterThan(13);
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
