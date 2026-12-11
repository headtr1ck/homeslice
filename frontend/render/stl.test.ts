import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { PRINT_SCALE, printable, toStl } from "./stl";

describe("the house for a 3D printer", () => {
  const scene = () => {
    const root = new THREE.Group();
    // a wall 4 m long, 2.5 m high, standing on a slab
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.2), new THREE.MeshLambertMaterial());
    wall.position.set(2, 1.25, 0);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 3), new THREE.MeshLambertMaterial());
    slab.position.set(2, -0.1, 1.5);
    // not printed: glass, a glow, a hidden tap target, a sofa
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.03), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.45 }));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ visible: false }));
    const sofa = new THREE.Group();
    sofa.userData.furniturePiece = true;
    sofa.add(new THREE.Mesh(new THREE.BoxGeometry(2, 0.8, 0.9), new THREE.MeshLambertMaterial()));
    root.add(wall, slab, glass, glow, hit, sofa);
    return root;
  };

  it("keeps the solid building, scaled 1:100 in millimetres, z up, on the bed", () => {
    const out = printable(scene());
    expect(out.children).toHaveLength(2);
    const box = new THREE.Box3().setFromObject(out);
    const size = box.getSize(new THREE.Vector3());
    // 4 m along x, 3 m deep, 2.7 m high (slab and wall): 40 × 30 × 27 mm
    expect(size.x).toBeCloseTo(4 * PRINT_SCALE);
    expect(size.y).toBeCloseTo(3.1 * PRINT_SCALE);
    expect(size.z).toBeCloseTo(2.7 * PRINT_SCALE);
    expect(box.min.z).toBeCloseTo(0);
    expect((box.min.x + box.max.x) / 2).toBeCloseTo(0);
  });

  it("writes a binary STL: a header, a count, 50 bytes a triangle", () => {
    const stl = toStl(scene());
    const triangles = stl.getUint32(80, true);
    expect(triangles).toBe(24);
    expect(stl.byteLength).toBe(84 + triangles * 50);
  });
});
