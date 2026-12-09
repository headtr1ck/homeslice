import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { resolveKind } from "../model/modern";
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
    const species = ["cherry_laurel", "boxwood", "hibiscus", "rose", "hydrangea", "rhododendron", "lilac", "forsythia", "camellia", "oleander", "bougainvillea", "buddleia", "holly", "juniper", "yew", "smoke_bush", "blueberry", "redcurrant"];
    const sizes = species.map((s) => count("shrub", 1.5, { species: s, season: "summer" }, 1).tris);
    // (without a canvas, two may come out alike: drawn with plain leaves, not their own)
    expect(new Set(sizes).size).toBeGreaterThan(species.length - 3);
    expect(count("shrub", 0.3, { species: "rose" }, 1).height).toBeLessThan(0.4);
    expect(count("shrub", 1.5, { species: "forsythia", season: "winter" }, 1).leaves).toBe(0);
    expect(resolveKind("rose_bush")).toEqual({ id: "shrub", options: { species: "rose" } });
  });

  it("grows another way in each variant", () => {
    const variants = ["1", "2", "3"].map((x) => count("tree_deciduous", 8, { season: "summer", variant: x }).tris);
    expect(new Set(variants).size).toBeGreaterThan(1);
  });

  it("the older trees are species of the two now", () => {
    expect(resolveKind("tree_birch")).toEqual({ id: "tree_deciduous", options: { species: "birch" } });
    expect(resolveKind("tree_pine")).toEqual({ id: "tree_conifer", options: { species: "pine" } });
  });
});
