// Shapes the newer built-in pieces are put together from. Everything is batched (one mesh per
// material and piece). A box or a cylinder stands on its y, what lies or is round is centred.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Builder, C, glowing, mat, matrix, v } from "../modern";
import type { Build } from "../modern";

type M = THREE.Material;

export function box(b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, m: M, rx = 0, ry = 0, rz = 0) {
  if (w > 0 && h > 0 && d > 0) b.batch(new THREE.BoxGeometry(w, h, d), m, matrix(x, y + h / 2, z, rx, ry, rz));
}
/** A box with rounded edges. */
export function soft(b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, m: M, r = 0.02, rx = 0, ry = 0, rz = 0) {
  if (w <= 0 || h <= 0 || d <= 0) return;
  b.batch(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * 0.49, h * 0.49, d * 0.49)), m, matrix(x, y + h / 2, z, rx, ry, rz));
}
export function cyl(b: Builder, top: number, bottom: number, h: number, x: number, y: number, z: number, m: M, seg = 20) {
  if (h > 0) b.batch(new THREE.CylinderGeometry(top, bottom, h, seg), m, matrix(x, y + h / 2, z));
}
/** A cylinder lying along x, or along z (`end`: its radius at the front). */
export const xcyl = (b: Builder, r: number, len: number, x: number, y: number, z: number, m: M, seg = 20) => b.batch(new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2), m, matrix(x, y, z));
export const zcyl = (b: Builder, r: number, len: number, x: number, y: number, z: number, m: M, seg = 20, end = r) => b.batch(new THREE.CylinderGeometry(end, r, len, seg).rotateX(Math.PI / 2), m, matrix(x, y, z));
export const ball = (b: Builder, r: number, x: number, y: number, z: number, m: M, sx = 1, sy = 1, sz = 1, seg = 16) => b.batch(new THREE.SphereGeometry(r, seg, Math.max(6, seg / 2)).scale(sx, sy, sz), m, matrix(x, y, z));
/** A ring lying flat, one facing the front, or one like a wheel (round x). */
export const flatRing = (b: Builder, R: number, t: number, x: number, y: number, z: number, m: M, seg = 28) => b.batch(new THREE.TorusGeometry(R, t, 6, seg).rotateX(Math.PI / 2), m, matrix(x, y, z));
export const ring = (b: Builder, R: number, t: number, x: number, y: number, z: number, m: M, seg = 28) => b.batch(new THREE.TorusGeometry(R, t, 6, seg), m, matrix(x, y, z));
export const wheelRing = (b: Builder, R: number, t: number, x: number, y: number, z: number, m: M, seg = 28) => b.batch(new THREE.TorusGeometry(R, t, 6, seg).rotateY(Math.PI / 2), m, matrix(x, y, z));
type P3 = [number, number, number];
/** A round bar from a to c. */
export function rod(b: Builder, a: P3, c: P3, r: number, m: M, seg = 8) {
  const [p, q] = [v(...a), v(...c)];
  const len = p.distanceTo(q);
  if (len < 1e-5) return;
  b.batch(new THREE.CylinderGeometry(r, r, len, seg), m, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), q.sub(p).normalize()), v(1, 1, 1)));
}
/** A bent pipe or cable through points, its ends closed. */
export function pipe(b: Builder, pts: P3[], r: number, m: M, seg = pts.length * 5, closed = false) {
  b.batch(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => v(...p)), closed, "centripetal"), seg, r, 7, closed), m);
  if (!closed) for (const p of [pts[0], pts[pts.length - 1]]) ball(b, r, ...p, m, 1, 1, 1, 6);
}
/** Turned on a lathe: a closed outline of [radius, height] from the bottom of the axis round to it (up the outside, down the inside); its edges stay sharp. */
export const lathe = (outline: [number, number][], seg = 28) => toCreasedNormals(new THREE.LatheGeometry(outline.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg), 0.6);
export const turned = (b: Builder, outline: [number, number][], x: number, y: number, z: number, m: M, seg = 28) => b.batch(lathe(outline, seg), m, matrix(x, y, z));
/** A board of any outline ([x, y] points), `t` thick, facing the front; `ry` turns it. */
export function plate(b: Builder, pts: [number, number][], t: number, x: number, y: number, z: number, m: M, ry = 0, rx = 0) {
  b.batch(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2), m, matrix(x, y, z, rx, ry));
}

export const steel = () => mat(C.steel, { metalness: 0.6, roughness: 0.35 });
export const dark = () => mat("#26282b", { roughness: 0.7 });
export const rubber = () => mat("#1a1b1d", { roughness: 0.95 });
export const pale = () => mat(C.ceramic, { roughness: 0.5 });
export const screen = (color = "#2f6f9f") => mat(color, { emissive: color, emissiveIntensity: 0.5, roughness: 0.3 });
export const clear = () => mat("#cfe3ea", { transparent: true, opacity: 0.35, roughness: 0.1 });
/** What a lamp lights up. */
export const lit = (color = "#fff3d6") => glowing(mat(color, { emissive: color, emissiveIntensity: 0.55 }));

/** A piece with one natural size (a drill press): drawn at `ref` (width, depth, height) and stretched to the size it is given. */
export const drawn =
  (ref: [number, number, number], draw: (s: Builder, f: THREE.MeshStandardMaterial, a: THREE.MeshStandardMaterial, color: string) => void): Build =>
  (b, w, d, h, f, color, a) => {
    const s = new Builder(b.options);
    draw(s, f, a, color);
    const g = s.done();
    g.scale.set(w / ref[0], h / ref[2], d / ref[1]);
    b.g.add(g);
  };

/** A piece whose look is one of its options: each value's own drawing. */
export const looks = (option: string, by: Record<string, Build>): Build => (b, ...rest) => (by[b.options[option]] ?? Object.values(by)[0])(b, ...rest);
