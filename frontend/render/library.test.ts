// What went wrong in the library once: colours nobody saw, a trunk inside out, see-through hedges.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FINISHES, MODERN } from "../model/modern";
import { buildModern, laidOver } from "./modern";

const piece = (id: string, finish?: string, options: Record<string, string> = {}) => {
  const { size } = MODERN[id];
  return buildModern(id, [size[0], size[1]], size[2], finish, undefined, options)!;
};
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  g.traverse((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
};
const colours = (g: THREE.Object3D) => new Set(meshes(g).map((m) => `#${m.material.color.getHexString()}`));

describe("the furniture library", () => {
  it("curtains and lampshades come in the colour that was picked", () => {
    for (const id of ["curtains", "pendant_dome", "pendant_bell", "wall_swing_arm", "floor_lamp_drum", "table_lamp_glass"])
      for (const finish of MODERN[id].finishes.filter((f) => ["green", "terracotta", "blue", "brass"].includes(f)))
        expect(colours(piece(id, finish)), `${id} in ${finish}`).toContain(FINISHES[finish]);
  });

  it("a closed curtain meets the other one in the middle, alone it covers the window", () => {
    const panels = (side: string) => meshes(piece("curtains", "blue", { side })).filter((m) => m.userData.curtain);
    const width = (m: THREE.Mesh) => {
      m.geometry.computeBoundingBox();
      return (m.geometry.boundingBox!.max.x - m.geometry.boundingBox!.min.x) * (m.userData.curtain as number);
    };
    expect(panels("both").map((m) => Math.round(width(m) * 10) / 10)).toEqual([1, 1]);
    expect(panels("left").map((m) => Math.round(width(m) * 10) / 10)).toEqual([2]);
  });

  it("a palm's trunk faces outwards", () => {
    for (const species of MODERN.tree_palm.options!.species) {
      // the trunk: the mesh from the ground up, the thinnest of the tall ones
      const trunk = meshes(piece("tree_palm", undefined, { species })).filter((m) => m.geometry.index && m.geometry.attributes.uv).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0].geometry;
      const [p, n] = [trunk.attributes.position, trunk.attributes.normal];
      // its lowest ring stands round its middle
      const ring = Array.from({ length: 18 }, (_, i) => i);
      const [cx, cz] = [ring.reduce((s, i) => s + p.getX(i), 0) / 18, ring.reduce((s, i) => s + p.getZ(i), 0) / 18];
      for (const i of ring) expect((p.getX(i) - cx) * n.getX(i) + (p.getZ(i) - cz) * n.getZ(i), species).toBeGreaterThan(0);
    }
  });

  it("a hedge of small leaves is as dense as one of large ones", () => {
    // the area of its leaves for each square metre of its faces
    const cover = (species: string) =>
      meshes(piece("hedge_leafy", undefined, { species, season: "summer" })).reduce((sum, m) => {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
        const p = g.attributes.position;
        const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
        for (let i = 0; i < p.count; i += 3) sum += new THREE.Triangle(a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, i + 1), c.fromBufferAttribute(p, i + 2)).getArea();
        return sum;
      }, 0);
    const laurel = cover("cherry_laurel");
    for (const species of ["privet", "hornbeam", "hawthorn", "holly"]) expect(cover(species), species).toBeGreaterThan(laurel * 0.7);
  });

  it("a rug's pattern is laid over the whole rug once", () => {
    const uv = laidOver(new THREE.BoxGeometry(2, 0.01, 1.4)).attributes.uv;
    const u = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect([Math.min(...u), Math.max(...u)]).toEqual([0, 1]);
  });
});
