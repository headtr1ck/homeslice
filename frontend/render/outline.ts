// Shapes along an outline or a line, in a piece's own frame (x east, z south, metres): what a
// pond, a pool, a bed or a path of its own shape (an area) and a stream along its line are
// built from. Points are [x, z]; THREE shapes lie in x/y, so y is −z before they are laid flat.
import * as THREE from "three";
import type { Vec2 } from "../model/types";

/** The outline turned one way round (counter-clockwise in x/z), so outward is always to the same side. */
export function ccw(ring: Vec2[]): Vec2[] {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s >= 0 ? ring : [...ring].reverse();
}

/** The outline as a THREE shape (to fill, to extrude), laid flat by rotateX(−π/2). */
export function shapeOf(ring: Vec2[]): THREE.Shape {
  const s = new THREE.Shape();
  ring.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  return s;
}

/** The outline as a hole in another shape. */
export function holeOf(ring: Vec2[]): THREE.Path {
  const p = new THREE.Path();
  ring.forEach(([x, z], i) => (i ? p.lineTo(x, -z) : p.moveTo(x, -z)));
  p.closePath();
  return p;
}

/** The outline filled, lying at height y, facing up. */
export function flat(ring: Vec2[], y: number): THREE.BufferGeometry {
  return new THREE.ShapeGeometry(shapeOf(ring)).rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** A slab of the outline (with a hole: a ring, a pool's coping) from y up by t. */
export function slab(ring: Vec2[], y: number, t: number, hole?: Vec2[]): THREE.BufferGeometry {
  const s = shapeOf(ring);
  if (hole) s.holes.push(holeOf(hole));
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** The outline moved out by d metres (in, for a negative d), its corners mitred (and clipped where sharp). */
export function offsetRing(ring: Vec2[], d: number): Vec2[] {
  const r = ccw(ring);
  const n = r.length;
  // outward of an edge a→b on a counter-clockwise outline (x east, z south): (dz, −dx)
  const out = (a: Vec2, b: Vec2): Vec2 => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
  };
  return r.map((p, i) => {
    const n0 = out(r[(i - 1 + n) % n], p);
    const n1 = out(p, r[(i + 1) % n]);
    const m: Vec2 = [n0[0] + n1[0], n0[1] + n1[1]];
    const ml = Math.hypot(m[0], m[1]) || 1;
    const cos = (m[0] * n0[0] + m[1] * n0[1]) / ml;
    const k = d / Math.max(0.35, cos);
    return [p[0] + (m[0] / ml) * k, p[1] + (m[1] / ml) * k];
  });
}

/** The outward direction at each corner of an outline (as offsetRing moves it), and its tangent along. */
export function ringFrames(ring: Vec2[]): { p: Vec2; out: Vec2; along: Vec2 }[] {
  const r = ccw(ring);
  const n = r.length;
  return r.map((p, i) => {
    const [a, b] = [r[(i - 1 + n) % n], r[(i + 1) % n]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const along: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { p, out: [along[1], -along[0]], along };
  });
}

/**
 * A skin between two rows of points (an outline at two heights, or two outlines: a wall, a
 * pool's sloping side), its faces towards the side `toward` gives for its first quad. Closed:
 * the last point joins the first.
 */
export function skin(a: THREE.Vector3[], b: THREE.Vector3[], closed: boolean, toward: (mid: THREE.Vector3) => THREE.Vector3, uvScale = 1): THREE.BufferGeometry {
  const n = a.length;
  const pos: number[] = [];
  const uv: number[] = [];
  let run = 0;
  for (const p of [...a, ...b]) pos.push(p.x, p.y, p.z);
  const runs: number[] = [0];
  for (let i = 1; i < n; i++) runs.push((run += a[i].distanceTo(a[i - 1])));
  const h = a[0].distanceTo(b[0]);
  for (const r of runs) uv.push(r * uvScale, 0);
  for (const r of runs) uv.push(r * uvScale, h * uvScale);
  const idx: number[] = [];
  // which way round the first quad faces; every quad the same way
  const [p0, p1, q0] = [a[0], a[1 % n], b[0]];
  const nrm = p1.clone().sub(p0).cross(q0.clone().sub(p0));
  const flip = nrm.dot(toward(p0.clone().add(p1).add(q0).multiplyScalar(1 / 3))) < 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const [ai, aj, bi, bj] = [i, j, n + i, n + j];
    if (flip) idx.push(ai, bi, aj, aj, bi, bj);
    else idx.push(ai, aj, bi, aj, bj, bi);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** An outline's points at height y, as 3D points. */
export const at3 = (ring: Vec2[], y: number | ((i: number) => number)) => ring.map(([x, z], i) => new THREE.Vector3(x, typeof y === "number" ? y : y(i), z));

/** A wall standing along an outline from y0 to y1, facing out (or in). */
export function wall(ring: Vec2[], y0: number, y1: number, inward = false): THREE.BufferGeometry {
  const r = ccw(ring);
  const frames = ringFrames(r);
  return skin(at3(r, y0), at3(r, y1), true, (mid) => {
    // the nearest corner's outward direction
    let best = frames[0];
    let bd = Infinity;
    for (const f of frames) {
      const dd = (f.p[0] - mid.x) ** 2 + (f.p[1] - mid.z) ** 2;
      if (dd < bd) (bd = dd), (best = f);
    }
    return new THREE.Vector3(best.out[0] * (inward ? -1 : 1), 0, best.out[1] * (inward ? -1 : 1));
  });
}

/** Points spaced about `step` apart along an outline (closed) or a line, each with its direction along and outward (left of a line). */
export function spaced(points: Vec2[], step: number, closed: boolean): { p: Vec2; along: Vec2; out: Vec2 }[] {
  const pts = closed ? [...ccw(points), ccw(points)[0]] : points;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const count = Math.max(closed ? 3 : 2, Math.round(total / step));
  const want = (k: number) => (closed ? (k / count) * total : (k / (count - 1)) * total);
  const out: { p: Vec2; along: Vec2; out: Vec2 }[] = [];
  let seg = 1;
  let done = 0;
  for (let k = 0; k < count; k++) {
    const t = Math.min(total, want(k));
    while (seg < pts.length - 1 && done + Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]) < t) {
      done += Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]);
      seg++;
    }
    const [a, b] = [pts[seg - 1], pts[seg]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const f = Math.min(1, Math.max(0, (t - done) / len));
    const along: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    // outward of a counter-clockwise outline; the left (north of east) of a line
    out.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], along, out: closed ? [along[1], -along[0]] : [along[1], -along[0]] });
  }
  return out;
}

/** Sideways offsets of a line (positive: to its left), corners mitred: a stream's banks, a canal's walls. */
export function sideLine(line: Vec2[], d: (i: number) => number): Vec2[] {
  const n = line.length;
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const left: Vec2 = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
    return [p[0] + left[0] * d(i), p[1] + left[1] * d(i)];
  });
}

/** A line with points added so none are further apart than `step` (curves stay curves, long straights get points to bend water and banks). */
export function densify(line: Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
