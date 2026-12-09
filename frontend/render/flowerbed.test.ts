import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MODERN, resolveKind } from "../model/modern";
import { treeStage } from "../model/seasons";
import { buildModern } from "./modern";

/** A built bed's triangles, its height, and the colours of its materials. */
function bed(options: Record<string, string>, h = 0.8, finish?: string) {
  const g = buildModern("flower_bed", [2, 0.8], h, finish, undefined, options)!;
  let tris = 0;
  const colors = new Set<string>();
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    colors.add((o.material as THREE.MeshStandardMaterial).color.getHexString());
  });
  const box = new THREE.Box3().setFromObject(g);
  return { tris, colors, height: box.max.y - box.min.y };
}

describe("flower beds", () => {
  const species = MODERN.flower_bed.options!.species;

  it("each flower grows its own way, at its own height", () => {
    const sizes = species.map((s) => bed({ species: s, season: "blossom" }, MODERN.flower_bed.heightBy!.heights[s]).tris);
    expect(new Set(sizes).size).toBe(species.length);
    for (const s of species) expect(MODERN.flower_bed.heightBy!.heights[s], s).toBeGreaterThan(0);
    expect(bed({ species: "sunflower", season: "blossom" }, 1.8).height).toBeGreaterThan(1.5);
    expect(bed({ species: "crocus", season: "blossom" }, 0.15).height).toBeLessThan(0.2);
  });

  it("through the year: flowers in their weeks, bare soil over bulbs, dry stalks, a lavender's grey mounds", () => {
    const soil = bed({ species: "tulip", season: "winter" }).tris;
    expect(bed({ species: "tulip", season: "blossom" }).tris).toBeGreaterThan(soil * 20);
    expect(bed({ species: "tulip", season: "summer" }).tris).toBeLessThan(bed({ species: "tulip", season: "blossom" }).tris);
    expect(bed({ species: "coneflower", season: "winter" }).tris).toBeGreaterThan(soil);
    expect(bed({ species: "lavender", season: "winter" }).tris).toBeGreaterThan(soil * 10);
    expect(treeStage("tulip", new Date(2026, 3, 20))).toBe("blossom");
    expect(treeStage("crocus", new Date(2026, 1, 25))).toBe("blossom");
    expect(treeStage("sunflower", new Date(2026, 7, 1))).toBe("blossom");
    expect(treeStage("tulip", new Date(2026, 11, 1))).toBe("winter");
  });

  it("its finish colours the flowers that come in several colours", () => {
    const red = bed({ species: "tulip", season: "blossom" });
    const pink = bed({ species: "tulip", season: "blossom" }, 0.8, "pink");
    expect([...pink.colors].filter((c) => !red.colors.has(c)).length).toBeGreaterThan(0);
  });

  it("an edging of timber, stones or none", () => {
    const sizes = ["timber", "stone", "none"].map((e) => bed({ species: "tulip", season: "winter", edging: e }).tris);
    expect(new Set(sizes).size).toBe(3);
  });

  it("the lavender, bamboo and ornamental grass became species", () => {
    expect(resolveKind("lavender")).toEqual({ id: "flower_bed", options: { species: "lavender", edging: "none" } });
    expect(resolveKind("bamboo")).toEqual({ id: "shrub", options: { species: "bamboo" } });
    expect(resolveKind("ornamental_grass")).toEqual({ id: "shrub", options: { species: "miscanthus" } });
  });
});
