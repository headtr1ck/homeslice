// The house for a 3D printer: its solid parts (walls, floors, slabs, the roof, stairs) as one
// STL at 1:100 in millimetres, standing on its floor (z up). Furniture is left out (a chair would
// be half a millimetre), and so is what isn't solid: glass, glows, light, labels, tap targets.
import * as THREE from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

/** Metres in the house to millimetres on the print: 1:100. */
export const PRINT_SCALE = 1000 / 100;

/** Whether a mesh is part of the building a printer can make. */
function solid(mesh: THREE.Mesh): boolean {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.every((m) => m.visible && !(m.transparent && m.opacity < 0.9) && !(m instanceof THREE.MeshBasicMaterial) && !(m instanceof THREE.ShaderMaterial));
}

/**
 * The building's solid meshes, each in its place, scaled to the print and turned z up (a copy:
 * the scene itself is left as it is). Whatever lies under an object marked `userData.furniturePiece`
 * or hidden is skipped.
 */
export function printable(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  // y up in the house, z up on the printer bed; metres to millimetres at 1:100
  const toPrint = new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(PRINT_SCALE, PRINT_SCALE, PRINT_SCALE));
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || o.userData.furniturePiece) return;
    if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && o.geometry?.attributes.position && solid(o)) {
      const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(toPrint);
      out.add(new THREE.Mesh(geometry));
    }
    for (const child of o.children) walk(child);
  };
  walk(root);
  // on the bed: its lowest point at z 0, centred over the origin
  const box = new THREE.Box3().setFromObject(out);
  if (!box.isEmpty()) {
    const centre = box.getCenter(new THREE.Vector3());
    for (const m of out.children as THREE.Mesh[]) m.geometry.translate(-centre.x, -centre.y, -box.min.z);
  }
  return out;
}

/** The printable house as a binary STL. */
export function toStl(root: THREE.Object3D): DataView {
  return new STLExporter().parse(printable(root), { binary: true }) as DataView;
}
