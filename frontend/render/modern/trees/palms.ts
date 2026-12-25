// Palms: coconut, date and fan, each its own trunk and fronds.
import * as THREE from "three";
import { leafMat, mat, matrix, random, v } from "../../modern";
import type { Builder } from "../../modern";
import { limb } from "../outside";
import { palmTrunk } from "../palmbark";
import { treeMeasures } from "./measures";

// ----- palms -----

/** The palm species (options.species of modern:tree_palm), the first the default. */
export const PALMS = ["coconut", "date", "fan"] as const;
const UP = new THREE.Vector3(0, 1, 0);

/** A coconut palm: a ringed, curving trunk, a crown of arching fronds with leaflets hanging from both sides, coconuts. */
export function coconutPalm(b: Builder, w: number, d: number, h: number, variant: number) {
  // a ringed, curving trunk; a crown of arching fronds with leaflets hanging from both sides
  const rand = random(263 + variant);
  const R = Math.min(w, d) / 2;
  // a slender trunk leaning its own way (as far as it likes, towards the light) and swaying on its way up
  const lean = rand() * Math.PI * 2;
  const how = 0.1 + rand() * 0.25;
  const dir = v(Math.cos(lean), 0, Math.sin(lean));
  // one gentle bow, leaning more the higher it gets, and only the slightest sway
  const sway = () => v((rand() - 0.5) * R * 0.03, 0, (rand() - 0.5) * R * 0.03);
  const top = dir.clone().multiplyScalar(R * how).add(v(0, h * 0.8, 0));
  const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => dir.clone().multiplyScalar(R * how * Math.pow(t, 1.7)).add(v(0, h * 0.8 * t, 0)).add(t > 0 && t < 1 ? sway() : v(0, 0, 0))));
  const r0 = treeMeasures("tree_palm", b.options, h).trunk / 2;
  palmTrunk(b, curve, r0, r0 * 0.66, "coconut", 263 + variant, 1.5);
  // the crown shaft and coconuts
  b.batch(new THREE.SphereGeometry(0.16, 10, 8), mat("#6f6a3c", { roughness: 1 }), new THREE.Matrix4().compose(top.clone().add(v(0, 0.08, 0)), new THREE.Quaternion(), v(1, 1.4, 1)));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.batch(new THREE.SphereGeometry(0.075, 8, 6), mat(i % 2 ? "#6b5a2e" : "#7d6a33", { roughness: 0.8 }), matrix(top.x + Math.cos(a) * 0.15, top.y - 0.05 - (i % 2) * 0.06, top.z + Math.sin(a) * 0.15));
  }
  const leafMats = [leafMat("#3f7a34"), leafMat("#4d8a3c"), leafMat("#36692f")];
  const rachis = mat("#6d7a3c");
  const fronds = 13;
  for (let s = 0; s < fronds; s++) {
    const a = (s / fronds) * Math.PI * 2 + rand() * 0.3;
    const lift = s % 3 === 0 ? 0.45 : s % 3 === 1 ? 0.1 : -0.25; // some up, some flat, some hanging
    const out = (R - top.x * 0.3) * (0.85 + rand() * 0.15);
    const dir = v(Math.cos(a), 0, Math.sin(a));
    const c1 = top.clone().addScaledVector(dir, out * 0.45).add(v(0, h * (0.1 + lift * 0.15), 0));
    const c2 = top.clone().addScaledVector(dir, out * (0.95 - Math.max(0, -lift) * 0.15)).add(v(0, h * (-0.12 + lift * 0.12), 0));
    const fr = new THREE.QuadraticBezierCurve3(top.clone().add(v(0, 0.15, 0)), c1, c2);
    b.batch(new THREE.TubeGeometry(fr, 8, 0.014, 4, false), rachis);
    // leaflets: thin quads, two per step, drooping off both sides
    const pos: number[] = [];
    const steps = 22;
    for (let k = 2; k < steps; k++) {
      const t = k / steps;
      const p = fr.getPoint(t);
      const tan = fr.getTangent(t);
      const side = tan.clone().cross(UP).normalize();
      const len = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (out / 1.6) + 0.08;
      for (const sd of [-1, 1]) {
        const tip = p.clone().addScaledVector(side, sd * len * 0.75).add(v(0, -len * 0.6, 0)).addScaledVector(tan, len * 0.25);
        const b0 = p;
        const b1 = p.clone().addScaledVector(tan, 0.05);
        const t1 = tip.clone().addScaledVector(tan, 0.02);
        pos.push(b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, t1.x, t1.y, t1.z, b0.x, b0.y, b0.z, t1.x, t1.y, t1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, leafMats[s % 3]);
  }
  // a few dead fronds: bent out at the base, then hanging down the trunk, their dry leaflets drooping
  const k = Math.min(1, h / 7);
  const dry = ["#8a7550", "#9c8660", "#7a6444", "#a8946a"].map((c) => mat(c, { roughness: 1, side: THREE.DoubleSide }));
  for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
    const a = i * 2.1 + rand() * 0.8;
    const out = v(Math.cos(a), 0, Math.sin(a));
    const len = (1.2 + rand() * 0.8) * k;
    const fr = new THREE.CatmullRomCurve3([
      top.clone(),
      top.clone().addScaledVector(out, 0.28 * k).add(v(0, -0.05 * k, 0)),
      top.clone().addScaledVector(out, 0.36 * k).add(v(0, -len * 0.45, 0)).add(v((rand() - 0.5) * 0.1 * k, 0, (rand() - 0.5) * 0.1 * k)),
      top.clone().addScaledVector(out, (0.3 + rand() * 0.15) * k).add(v(0, -len, 0)),
    ]);
    b.batch(new THREE.TubeGeometry(fr, 8, 0.022 * Math.max(0.4, k), 4, false), dry[0]);
    const pos: number[] = [];
    for (let s2 = 2; s2 < 18; s2++) {
      const t = s2 / 18;
      const p = fr.getPoint(t);
      const side = fr.getTangent(t).cross(UP).normalize();
      if (side.lengthSq() < 0.01) side.set(-out.z, 0, out.x);
      const ll = (0.3 + rand() * 0.15) * k * Math.sin(Math.PI * Math.min(1, t * 1.1));
      for (const sd of [-1, 1]) {
        if (rand() < 0.2) continue;
        // a dry leaflet hangs, curled, a little out to its side
        const tip = p.clone().addScaledVector(side, sd * ll * 0.35).addScaledVector(out, ll * 0.15).add(v(0, -ll, 0));
        const b1 = p.clone().add(v(0, -0.03 * k, 0));
        pos.push(p.x, p.y, p.z, b1.x, b1.y, b1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, dry[1 + (i % 3)]);
  }
}

/**
 * A date palm: a thick, straight trunk patterned with the stubs of old leaves, a dense
 * round crown of stiff blue-green fronds, clusters of orange dates hanging under it.
 */
export function datePalm(b: Builder, w: number, d: number, h: number, variant: number) {
  const rand = random(277 + variant);
  const R = Math.min(w, d) / 2;
  const top = v(0, h * 0.72, 0);
  const r0 = treeMeasures("tree_palm", b.options, h).trunk / 2;
  // the trunk: a dark fibrous core, covered in the bases of old leaves set in a spiral (as
  // the leaves grew, each turned by the golden angle), each its own size, tilt and colour,
  // some broken off; under the crown they are fresher and paler
  const core = new THREE.CatmullRomCurve3([v(0, 0, 0), v((rand() - 0.5) * 0.08, top.y * 0.5, (rand() - 0.5) * 0.08), top.clone()]);
  palmTrunk(b, core, r0 * 0.85, r0 * 0.72, "fibre", 277 + variant, 1.3);
  const stubs = ["#8a7556", "#77654a", "#9a8564", "#6e5c44", "#a08b6a", "#83704f"].map((c) => mat(c, { roughness: 1 }));
  const fresh = ["#a8966f", "#b5a37c", "#9c8a62"].map((c) => mat(c, { roughness: 1 }));
  const step = 0.035 + r0 * 0.05;
  const count = Math.floor(top.y / step);
  const wedge = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  for (let i = 0; i < count; i++) {
    if (rand() < 0.07) continue;
    const t = i / count;
    const y = t * top.y + (rand() - 0.5) * step;
    const a = i * 2.39996 + (rand() - 0.5) * 0.25;
    const p = core.getPoint(Math.min(1, Math.max(0, y / top.y)));
    const r = r0 * (0.85 - 0.13 * t) + (t < 0.05 ? r0 * 0.2 : 0);
    const size = (0.75 + rand() * 0.5) * r0;
    const m = t > 0.85 ? fresh[Math.floor(rand() * fresh.length)] : stubs[Math.floor(rand() * stubs.length)];
    // a stub pointing up and out from the trunk, flattened, tilted its own way
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + rand() * 0.5, -a + Math.PI / 2, (rand() - 0.5) * 0.3, "YXZ"));
    b.batch(wedge.clone(), m, new THREE.Matrix4().compose(v(p.x + Math.cos(a) * r * 0.8, y, p.z + Math.sin(a) * r * 0.8), q, v(size * 0.55, size * (0.8 + rand() * 0.6), size * 0.22)));
  }
  const greens = [leafMat("#5f7f5a"), leafMat("#6d8c63"), leafMat("#526f4e")];
  const rachis = mat("#8a8a5a");
  const fronds = Math.round(22 + 18 * Math.min(1, h / 12));
  for (let s = 0; s < fronds; s++) {
    // a dome of fronds: the youngest straight up in the middle, older ones arching out and down
    const f = s / fronds;
    const a = s * 2.39996 + rand() * 0.2;
    const tilt = 0.15 + f * 1.55;
    const len = R * (0.85 + rand() * 0.2);
    const dir = v(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const start = top.clone().add(v(0, 0.1, 0));
    const mid = start.clone().addScaledVector(dir, len * 0.55);
    const end = start.clone().addScaledVector(dir, len).add(v(0, -len * 0.18 * f, 0));
    const fr = new THREE.QuadraticBezierCurve3(start, mid, end);
    b.batch(new THREE.TubeGeometry(fr, 6, 0.016, 4, false), rachis);
    // stiff leaflets, pointing out and a little up in a V
    const pos: number[] = [];
    const steps = 26;
    for (let k = 3; k < steps; k++) {
      const t = k / steps;
      const p = fr.getPoint(t);
      const tan = fr.getTangent(t);
      const side = tan.clone().cross(UP).normalize();
      const ll = 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (len / 2.5) + 0.06;
      for (const sd of [-1, 1]) {
        const tip = p.clone().addScaledVector(side, sd * ll * 0.8).add(v(0, ll * 0.3, 0)).addScaledVector(tan, ll * 0.35);
        const b1 = p.clone().addScaledVector(tan, 0.04);
        pos.push(p.x, p.y, p.z, b1.x, b1.y, b1.z, tip.x, tip.y, tip.z);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, greens[s % 3]);
  }
  // dates: orange clusters on stalks under the crown
  if (h > 3) {
    const date = new THREE.SphereGeometry(0.025, 5, 4);
    const fruit = [mat("#d9822b", { roughness: 0.5 }), mat("#c46a24", { roughness: 0.5 }), mat("#e8a03a", { roughness: 0.5 })];
    for (let c = 0; c < 5; c++) {
      const a = c * 1.3 + rand();
      const cx = Math.cos(a) * r0 * 1.6;
      const cz = Math.sin(a) * r0 * 1.6;
      for (let i = 0; i < 40; i++) b.batch(date.clone(), fruit[i % 3], matrix(cx + (rand() - 0.5) * 0.25, top.y - 0.15 - rand() * 0.5, cz + (rand() - 0.5) * 0.25));
    }
  }
}

/**
 * A fan palm (a Washingtonia): a tall straight trunk, a skirt of dry leaves hanging under the
 * crown, round pleated fans on long stalks spreading every way.
 */
export function fanPalm(b: Builder, w: number, d: number, h: number, variant: number) {
  const rand = random(281 + variant);
  const R = Math.min(w, d) / 2;
  const top = v(0, h * 0.8, 0);
  const r0 = treeMeasures("tree_palm", b.options, h).trunk / 2;
  const stem = new THREE.CatmullRomCurve3([v(0, 0, 0), v((rand() - 0.5) * 0.1, top.y * 0.45, (rand() - 0.5) * 0.1), v((rand() - 0.5) * 0.12, top.y * 0.8, (rand() - 0.5) * 0.12), top.clone()]);
  palmTrunk(b, stem, r0, r0 * 0.7, "fan", 281 + variant, 1.45);
  // the skirt of dead leaves, straw coloured
  const skirt = Math.min(top.y * 0.45, 0.6 + h * 0.08);
  const straws = ["#a68a5a", "#937649", "#b89c6a", "#7f6640"].map((c) => mat(c, { roughness: 1, side: THREE.DoubleSide }));
  // dead leaves hanging every way, shaggy: each its own length and lean
  const hang = Math.round(36 + 24 * Math.min(1, h / 12));
  for (let k = 0; k < hang; k++) {
    const a = (k / hang) * Math.PI * 2 + rand() * 0.3;
    const len = skirt * (0.7 + rand() * 0.45);
    const lean = 0.12 + rand() * 0.18;
    const x = Math.cos(a) * (r0 * 1.3 + Math.sin(lean) * len * 0.5);
    const z = Math.sin(a) * (r0 * 1.3 + Math.sin(lean) * len * 0.5);
    // a strip down from under the crown, bending out and curling at its end, twisting a little, narrowing
    const out = v(Math.cos(a), 0, Math.sin(a));
    const side0 = v(-out.z, 0, out.x);
    const width = 0.1 + rand() * 0.07;
    const curl = len * (0.15 + rand() * 0.25);
    const twist = (rand() - 0.5) * 1.2;
    const pos: number[] = [];
    const segs = 7;
    const at = (t: number) => v(x, top.y - 0.02, z).add(v(0, -len * t, 0)).addScaledVector(out, Math.sin(lean) * len * t * 0.5 + curl * t * t * t);
    for (let i = 0; i < segs; i++) {
      const ta = i / segs;
      const tb = (i + 1) / segs;
      const ea = side0.clone().applyAxisAngle(UP, twist * ta).multiplyScalar((width * (1 - 0.55 * ta)) / 2);
      const eb = side0.clone().applyAxisAngle(UP, twist * tb).multiplyScalar((width * (1 - 0.55 * tb)) / 2);
      const pa = at(ta);
      const pb = at(tb);
      const [a0, a1, b0, b1] = [pa.clone().sub(ea), pa.clone().add(ea), pb.clone().sub(eb), pb.clone().add(eb)];
      pos.push(a0.x, a0.y, a0.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z, a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, a1.x, a1.y, a1.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, straws[k % 4]);
  }
  const greens = [leafMat("#4f7a3c"), leafMat("#5c8a46"), leafMat("#456c35")];
  const stalk = mat("#6f7a42");
  const fans = Math.round(16 + 12 * Math.min(1, h / 12));
  for (let s = 0; s < fans; s++) {
    const f = s / fans;
    const a = s * 2.39996 + rand() * 0.2;
    const tilt = 0.25 + f * 1.4;
    const len = R * (0.55 + rand() * 0.15);
    const dir = v(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const start = top.clone();
    const end = start.clone().addScaledVector(dir, len);
    limb(b, start, end, 0.022, 0.012, stalk, 4);
    // the fan: segments radiating from the stalk's end, pleated (alternately raised), tips drooping
    const fr = R * (0.32 + rand() * 0.08);
    const side = dir.clone().cross(UP).normalize();
    if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    const out = dir.clone();
    const up = side.clone().cross(out).normalize();
    const pos: number[] = [];
    const segs = 22;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs - 0.5) * Math.PI * 1.25;
      const a1 = ((k + 0.85) / segs - 0.5) * Math.PI * 1.25;
      const rise = (k % 2 ? 1 : -1) * fr * 0.05;
      const at = (ang: number, r: number, droop: number) =>
        end.clone().addScaledVector(out, Math.cos(ang) * r).addScaledVector(side, Math.sin(ang) * r).addScaledVector(up, rise * (r / fr) - droop);
      const p0 = at(a0, fr * 0.1, 0);
      const p1 = at(a0, fr, fr * 0.25);
      const p2 = at(a1, fr, fr * 0.25);
      const p3 = at(a1, fr * 0.1, 0);
      pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    b.batch(geo, greens[s % 3]);
  }
}
