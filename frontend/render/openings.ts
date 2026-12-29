// The front of a door or window (model/opening-design.ts) as geometry: its flat shapes given their
// thickness, those of one material in one piece, apart below and above the height walls are cut at.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clipHalfPlane } from "../model/geometry";
import type { Part, Role } from "../model/opening-design";
import type { Vec2 } from "../model/types";

/**
 * The wall round a curve: pieces (see Front.around) as deep as the wall, faces towards +z and -z in groups 4
 * and 5 as a box's, so they take the wall's two finishes; texture coordinates in metres, as wallBox gives them.
 */
export function wallAround(pieces: Vec2[][], depth: number, start: number, foot: number, from: number, to: number): THREE.BufferGeometry | null {
  const sides: [number[], number[], number[]] = [[], [], []];
  const uvs: [number[], number[], number[]] = [[], [], []];
  const put = (k: 0 | 1 | 2, pts: [number, number, number][]) => {
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) {
      sides[k].push(...p);
      uvs[k].push((p[2] > 0 ? 1 : -1) * (start + p[0]), foot + p[1]);
    }
  };
  const z = depth / 2;
  for (const piece of pieces) {
    let pts = to < Infinity ? clipHalfPlane(piece, [0, -1], to) : piece;
    if (from > -Infinity && pts.length) pts = clipHalfPlane(pts, [0, 1], -from);
    if (pts.length < 3) continue;
    const area = pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0);
    if (Math.abs(area) < 1e-7) continue;
    if (area < 0) pts = [...pts].reverse();
    put(1, pts.map((p) => [p[0], p[1], z]));
    put(2, [...pts].reverse().map((p) => [p[0], p[1], -z]));
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      // (upright sides lie against the next piece)
      if (Math.abs(p[0] - q[0]) > 1e-6) put(0, [[p[0], p[1], z], [p[0], p[1], -z], [q[0], q[1], -z], [q[0], q[1], z]]);
    });
  }
  const pos = sides.flat();
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs.flat(), 2));
  geo.computeVertexNormals();
  let at = 0;
  for (const [k, group] of [[0, 0], [1, 4], [2, 5]] as const) {
    geo.addGroup(at, sides[k].length / 3, group);
    at += sides[k].length / 3;
  }
  return geo;
}

export interface FrontPiece {
  role: Role;
  /** Above the cut: hidden with the wall's upper part. */
  upper: boolean;
  geometry: THREE.BufferGeometry;
}

/**
 * Parts as meshes' geometry. `place` maps a point of the front to where it is drawn, `low`…`high` is the
 * height shown (low walls end below a door's top), `cut` where the wall is split.
 */
export function frontPieces(parts: Part[], place: (p: Vec2) => Vec2, high: number, cut = Infinity, side = 1): FrontPiece[] {
  const lists = new Map<string, THREE.BufferGeometry[]>();
  for (const part of parts) {
    if (part.t <= 0) continue;
    for (const upper of [false, true]) {
      const [from, to] = upper ? [cut, high] : [-Infinity, Math.min(cut, high)];
      if (from >= to) continue;
      let pts = part.pts;
      if (to < Infinity) pts = clipHalfPlane(pts, [0, -1], to);
      if (from > -Infinity && pts.length) pts = clipHalfPlane(pts, [0, 1], -from);
      if (pts.length < 3) continue;
      const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(...place(p))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: part.t, bevelEnabled: false }).translate(0, 0, (part.z ?? 0) * side - part.t / 2);
      const key = `${part.role}/${upper}`;
      lists.set(key, [...(lists.get(key) ?? []), geo]);
    }
  }
  return [...lists].map(([key, list]) => {
    const geometry = mergeGeometries(list, false)!;
    list.forEach((g) => g.dispose());
    const [role, upper] = key.split("/");
    return { role: role as Role, upper: upper === "true", geometry };
  });
}
