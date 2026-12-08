import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MODERN, resolveKind } from "../model/modern";
import { buildModern } from "./modern";

/** Where a piece's handles are: the centre of every mesh in the accent material (handles), left of centre or right. */
function handleSides(kind: string, size: [number, number, number], options: Record<string, string>) {
  const g = buildModern(kind, [size[0], size[1]], size[2], undefined, "chrome", options)!;
  g.updateMatrixWorld(true);
  const xs: number[] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const box = new THREE.Box3().setFromObject(o);
    const s = box.getSize(new THREE.Vector3());
    // a bar handle: thin, standing out in front of the doors
    if (s.x < 0.02 && s.y > 0.1 && box.max.z > size[1] / 2) xs.push((box.min.x + box.max.x) / 2);
  });
  return xs;
}

function meshes(kind: string, size: [number, number, number], options: Record<string, string>) {
  let n = 0;
  buildModern(kind, [size[0], size[1]], size[2], undefined, undefined, options)!.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) n++;
  });
  return n;
}

describe("the modular wardrobe", () => {
  const size: [number, number, number] = [1.0, 0.6, 2.2];

  it("draws every front it offers, each its own way", () => {
    const fronts = MODERN.wardrobe.options!.fronts;
    expect(fronts.length).toBeGreaterThan(6);
    const counts = fronts.map((f) => meshes("wardrobe", size, { fronts: f }));
    for (const c of counts) expect(c).toBeGreaterThan(5);
    expect(new Set(counts).size).toBeGreaterThan(fronts.length / 2);
  });

  it("has mirrors on its doors when asked", () => {
    expect(meshes("wardrobe", size, { mirror: "doors" })).toBeGreaterThan(meshes("wardrobe", size, {}));
  });

  it("hinges a single door on the left, or on the right when asked", () => {
    const narrow: [number, number, number] = [0.5, 0.6, 2.2];
    expect(handleSides("wardrobe", narrow, {}).every((x) => x > 0)).toBe(true);
    expect(handleSides("wardrobe", narrow, { hinge: "right" }).every((x) => x < 0)).toBe(true);
    expect(handleSides("wardrobe", narrow, {}).length).toBeGreaterThan(0);
  });

  it("is what the older wardrobes were", () => {
    expect(resolveKind("wardrobe_mirror")).toEqual({ id: "wardrobe", options: { fronts: "doors", mirror: "doors" } });
    expect(resolveKind("wardrobe_drawers").options.fronts).toBe("drawers_2_doors");
  });
});

describe("kitchen units with one door", () => {
  it("open away from their hinges", () => {
    const base: [number, number, number] = [0.6, 0.62, 0.91];
    expect(handleSides("kitchen_base", base, { fronts: "door" }).every((x) => x > 0)).toBe(true);
    expect(handleSides("kitchen_base", base, { fronts: "door", hinge: "right" }).every((x) => x < 0)).toBe(true);
    const upper: [number, number, number] = [0.6, 0.35, 0.72];
    expect(handleSides("kitchen_upper", upper, { hinge: "right" }).every((x) => x < 0)).toBe(true);
  });
});
