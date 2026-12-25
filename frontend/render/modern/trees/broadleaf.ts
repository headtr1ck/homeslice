// Broadleaf trees and bushes grown from their height: the crown's foliage in clumps on the
// species' outline, the branches growing towards them, so the wood and the leaves agree.
// Same frame as ../../modern.ts: centred, on y = 0, within the given width, depth and height.
import * as THREE from "three";
import { leafMat, mat, matrix, random, smallLeaf, v } from "../../modern";
import type { Builder } from "../../modern";
import { barkMat, bbox, clump, limb, trunk } from "../outside";
import { type TreeStage } from "../../../model/seasons";
import { Cards, leafCards, leafFraction } from "../leafcards";
import type { Broadleaf } from "./species";
import { broadleafMeasures } from "./measures";
import { drawHeads } from "../flowers";

type V = THREE.Vector3;

export const variantOf = (b: Builder) => (Math.max(1, Math.min(9, Number(b.options.variant) || 1)) - 1) * 7919;

const tinted = new Map<string, THREE.Material>();
/** A bark in another colour (its texture's pattern kept): a beech's grey, a eucalyptus's pale. */
function tintedBark(id: "bark" | "bark_birch", tint: string): THREE.Material {
  const key = `${id}|${tint}`;
  let m = tinted.get(key);
  if (!m) {
    const base = barkMat(id) as THREE.MeshStandardMaterial;
    m = base.map ? new THREE.MeshStandardMaterial({ map: base.map, color: tint, roughness: 1 }) : mat(tint, { roughness: 1 });
    tinted.set(key, m);
  }
  return m;
}

/** The outline's radius at t (0 bottom … 1 top), between its points. */
export function outline(profile: [number, number][], t: number): number {
  const c = Math.max(0, Math.min(1, t));
  for (let i = 1; i < profile.length; i++) {
    const [t1, r1] = profile[i];
    if (c <= t1) {
      const [t0, r0] = profile[i - 1];
      return r0 + ((r1 - r0) * (c - t0)) / Math.max(1e-6, t1 - t0);
    }
  }
  return profile[profile.length - 1][1];
}

/**
 * A bush's canes: long and thin from its middle on the ground, rising and bowing over towards
 * its rim, a few side shoots on each. Each cane's (and shoot's) leaves become small clumps along
 * it (into `leaves`), its ends where flowers and bare twigs go (into `ends`).
 */
export function canes(
  b: Builder,
  rand: () => number,
  sp: Broadleaf,
  c: NonNullable<Broadleaf["canes"]>,
  g: { rx: number; rz: number; rm: number; h: number; age: number },
  bark: THREE.Material,
  leaves: { p: V; s: number }[],
  ends: { at: V; dir: V }[],
) {
  const { rx, rz, rm, h, age } = g;
  // (enough canes on a young bush too that their leaves fill a dome, not fingers or antlers)
  const count = Math.max(4, Math.round(c.count * (0.65 + 0.35 * age)));
  // the leaf clumps along a cane: a little more than a leaf across, about as far apart
  const s = Math.max(0.05, Math.min(0.16, sp.leaf * 1.3)) * (0.75 + 0.25 * age);
  const phase = rand() * 6;
  const along = (curve: THREE.Curve<V>, from: number, len: number) => {
    const steps = Math.max(1, Math.round((len * (1 - from)) / (s * 1.25)));
    for (let i = 0; i <= steps; i++) {
      const t = from + ((1 - from) * i) / steps;
      // fewer, smaller leaves low on the cane; the most towards its end
      // (an open plant, a bamboo, has fewer sprays along its canes)
      if (rand() > (0.7 + 0.3 * t) * Math.sqrt(sp.open ?? 1)) continue;
      // evenly along its length (a cane rises fast at first: by its parameter, the low part would go bare)
      leaves.push({ p: curve.getPointAt(t).add(v((rand() - 0.5) * s * 0.4, (rand() - 0.5) * s * 0.4, (rand() - 0.5) * s * 0.4)), s: s * (0.7 + 0.5 * t) * (0.85 + rand() * 0.3) });
    }
  };
  for (let i = 0; i < count; i++) {
    const a = phase + i * 2.39996 + (rand() - 0.5) * 0.5;
    // the outer canes reach the rim and bow most, the inner stand straighter
    // (some stand up in the middle: a bush is full there, not a V of canes leaning apart)
    const reach = i % 4 === 0 ? 0.08 + rand() * 0.2 : 0.45 + Math.sqrt(rand()) * 0.5;
    const tall = Math.min(1, (0.62 + rand() * 0.38) * (1.1 - reach * 0.25));
    const arch = c.arch * reach * (0.6 + rand() * 0.6);
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    // from one crown on the ground (a clump, not canes coming up one by one across the lawn)
    const foot = v(ox * rm * 0.22 * Math.sqrt(rand()), 0, oz * rm * 0.22 * Math.sqrt(rand()));
    const top = h * tall;
    // leaning out from the ground already, curving up and over
    const mid = v(ox * rx * reach * 0.55, Math.min(h * 0.98, top * (0.8 + 0.4 * arch)), oz * rz * reach * 0.55);
    const end = v(ox * rx * reach * 0.92, Math.max(h * 0.12, top * (1 - 0.5 * arch)), oz * rz * reach * 0.92);
    // a little crooked: the control point nudged sideways
    mid.add(v(-oz * rm * 0.08 * (rand() - 0.5), 0, ox * rm * 0.08 * (rand() - 0.5)));
    const curve = new THREE.QuadraticBezierCurve3(foot, mid, end);
    const len = curve.getLength();
    // thin as a finger at most, however big the bush
    const r = (c.thick ? Math.max(0.005, c.thick * age) : Math.max(0.0035, Math.min(0.009, 0.005 * h))) * (0.75 + rand() * 0.5);
    const pts = curve.getPoints(8);
    const taper = c.thick ? 0.4 : 0.65;
    for (let k = 0; k < 8; k++) limb(b, pts[k], pts[k + 1], r * (1 - (k / 8) * taper), r * (1 - ((k + 1) / 8) * taper), bark, c.thick ? 7 : 5);
    // a bamboo's joints: a slightly thicker ring every so often up the culm
    if (c.nodes)
      for (let t = 0.1 + rand() * 0.05; t < 0.95; t += 0.24 / len + 0.04) {
        const p = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        limb(b, p.clone().addScaledVector(tan, -0.006), p.clone().addScaledVector(tan, 0.006), r * (1 - t * taper) * 1.18, r * (1 - t * taper) * 1.18, bark, 7);
      }
    along(curve, 1 - (c.leafy ?? 0.65), len);
    ends.push({ at: end, dir: curve.getTangent(1) });
    // side shoots from the upper part, out and up, ending in leaves (and flowers)
    const shoots = Math.round(c.shoots * (0.5 + 0.5 * age) * (0.6 + rand() * 0.8));
    for (let q = 0; q < shoots; q++) {
      const t = 0.45 + rand() * 0.4;
      const at = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const side = v(-tan.z, 0, tan.x).normalize().multiplyScalar(rand() < 0.5 ? -1 : 1);
      const dir = tan.clone().multiplyScalar(0.6).add(side).add(v(0, 0.55, 0)).normalize();
      const l = len * (0.12 + rand() * 0.14);
      const tip = at.clone().addScaledVector(dir, l);
      tip.x = Math.max(-rx, Math.min(rx, tip.x));
      tip.z = Math.max(-rz, Math.min(rz, tip.z));
      tip.y = Math.min(h - s * 0.6, tip.y);
      const shoot = new THREE.LineCurve3(at, tip);
      limb(b, at, tip, r * 0.5, r * 0.3, bark, 4);
      along(shoot, 0.25, l);
      ends.push({ at: tip, dir });
    }
  }
}

/**
 * A fruit's shape, hanging (stalk up): round (an apple, an orange), a lemon pointed at both
 * ends, a pear narrow at the top, a fig widening down to a round bottom, a persimmon flattened.
 */
function fruitShape(f: NonNullable<Broadleaf["fruit"]>): THREE.BufferGeometry {
  const r = f.size;
  // a profile from the bottom (y −r…) up to the stalk, turned round
  const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * r, y * r)), 10);
  if (f.form === "lemon") return lathe([[0, -1.3], [0.25, -1.15], [0.8, -0.6], [1, 0], [0.8, 0.6], [0.25, 1.15], [0, 1.3]]);
  if (f.form === "pear") return lathe([[0, -1], [0.7, -0.85], [1, -0.4], [0.9, 0.1], [0.55, 0.55], [0.4, 0.95], [0.15, 1.2], [0, 1.25]]);
  if (f.form === "fig") return lathe([[0, -0.9], [0.75, -0.75], [1, -0.25], [0.8, 0.35], [0.4, 0.85], [0.12, 1.15], [0, 1.2]]);
  if (f.form === "flat") return new THREE.SphereGeometry(r, 10, 7).scale(1.08, 0.72, 1.08);
  return new THREE.SphereGeometry(r, 8, 6).scale(1, f.long ?? 1, 1);
}

/**
 * How high a branch may be at a point (its x and z) to reach all its clumps at a slope: falling by
 * that much per metre at most, or (below 0) rising to each by at least as much.
 */
export const reachable = (at: V, clumps: { p: V }[], slope: number) => Math.min(...clumps.map((t) => t.p.y + slope * Math.hypot(t.p.x - at.x, t.p.z - at.z)));

/** A broadleaf tree of species sp, h tall, its crown filling w × d, as it looks at a stage of its year. */
export function broadleafTree(b: Builder, w: number, d: number, h: number, sp: Broadleaf, stage: TreeStage = "summer") {
  const rand = random(sp.seed + variantOf(b));
  const own = broadleafMeasures(sp, b.options, h);
  const { age, older, grown: tall, crownFrom: base, crownShare: slim } = own;
  const rx = (w / 2) * slim;
  const rz = (d / 2) * slim;
  const rm = Math.min(rx, rz);
  const span = h - base;
  const r0 = own.trunk / 2;
  // (a bush branches until every clump has its own twig)
  const levels = sp.stems ? (h < 0.6 ? 1 : Infinity) : tall < 1.6 ? 1 : tall < 3.5 ? 2 : tall < 8 ? 3 : 4;
  // older than its height tells: more crooked, its crown more ragged, a wider foot (younger: less)
  const crook = sp.crook * (1 + 0.8 * older);
  const flare = 1 + 0.6 * older;
  // (a tall young tree has few branches, but the leaves to fill its crown)
  const leafy = older < 0 ? age - 0.7 * older : age;
  // an evergreen keeps its leaves: never bare, turning or budding
  if (sp.evergreen && stage !== "blossom" && stage !== "fruit") stage = "summer";
  // the stage's colours and how much of the foliage there is
  const turned = stage === "autumn" || stage === "falling";
  const blossom = stage === "blossom" && sp.blossom ? sp.blossom : undefined;
  // big flowers among the summer's leaves (a hibiscus): the leaves stay green
  const flowering = stage === "blossom" && sp.heads ? sp.heads : undefined;
  const fresh = stage === "budding" || (stage === "blossom" && !sp.blossom && !flowering);
  const body = blossom ? blossom.body : turned ? sp.autumnBody : fresh ? (sp.spring?.body ?? ["#5f8f38", "#76a444", "#8fbf55"]) : sp.body;
  const leaves = blossom ? blossom.leaves : turned ? sp.autumnLeaves : fresh ? (sp.spring?.leaves ?? ["#9cc95a", "#b5d66e", "#86b84c", "#a8cf62"]) : sp.leaves;
  const grown = stage === "winter" ? 0 : fresh ? 0.6 : stage === "falling" ? 0.62 : 1;
  const bark = sp.barkTint ? tintedBark(sp.bark, sp.barkTint) : barkMat(sp.bark);
  const crownBark = bark;
  // the twigs in the trunk's colour, a little darker (a birch's white limbs, not brown ones on a white trunk)
  const twig = mat(sp.barkTint ? "#" + new THREE.Color(sp.barkTint).multiplyScalar(0.72).getHexString() : sp.bark === "bark_birch" ? "#cfc8bd" : "#5e4635", { roughness: 1 });

  // the foliage: clumps on the outline (a golden-angle spiral down the crown), as many as the tree's age gives
  // distinct clumps with gaps between them where the branches show: a quarter of the crown's radius each
  const n = sp.stems ? Math.max(6, Math.round((10 + 22 * age) * sp.density)) : tall < 1.6 && h < 1.6 ? 3 : Math.max(4, Math.round((10 + 22 * leafy) * sp.density));
  const cs = Math.max(0.06, rm * (n <= 3 ? 0.34 : 0.25 + 0.08 * (1 - leafy)));
  type Tip = { p: V; s: number };
  const outer: Tip[] = [];
  const phase = rand() * 6;
  for (let i = 0; i < n; i++) {
    const t = 1 - (i + 0.5) / n;
    const a = phase + i * 2.39996 + (rand() - 0.5) * 0.3;
    const s = cs * (0.65 + rand() * 0.55);
    const rough = Math.max(0, (sp.rough ?? 0.16) + 0.15 * older);
    const k = outline(sp.profile, t) * (1 - rough + rand() * rough);
    const y = Math.min(h - s * 0.85, Math.max(base + s * 0.6, base + t * span));
    outer.push({ p: v(Math.cos(a) * Math.max(0, rx * k - s * 0.35), y, Math.sin(a) * Math.max(0, rz * k - s * 0.35)), s });
  }
  // here and there a clump missing, sky through the crown as in a real tree: left out before
  // the branches grow, so no branch ends bare where it was
  const gaps = n > 8 && !sp.canes && !sp.stems ? 0.05 : 0;
  if (gaps) for (let i = outer.length - 1; i >= 0; i--) if (rand() < gaps) outer.splice(i, 1);

  // a branch from a to c, a little crooked if the species grows that way
  const knuckle = (p: V, r: number, m: THREE.Material) => r > 0.004 && b.batch(new THREE.IcosahedronGeometry(r, 1), m, matrix(p.x, p.y, p.z));
  const seg = (a: V, c: V, ra: number, rc: number) => {
    // (the bark down to the finer limbs: a twig colour only for the thinnest)
    const m = ra > 0.012 ? crownBark : twig;
    const s = ra > 0.1 ? 8 : ra > 0.03 ? 6 : 4;
    knuckle(a, ra * 1.02, m);
    const len = a.distanceTo(c);
    if (crook > 0 && len > 0.4) {
      // crooked as a curve through a nudged middle, in a few pieces: bends, no elbows
      const mid = a.clone().lerp(c, 0.5).add(v((rand() - 0.5) * len * crook * 0.5, (rand() - 0.3) * len * crook * 0.3, (rand() - 0.5) * len * crook * 0.5));
      const pts = new THREE.QuadraticBezierCurve3(a, mid, c).getPoints(4);
      for (let k = 0; k < 4; k++) {
        const r1 = ra + ((rc - ra) * k) / 4;
        const r2 = ra + ((rc - ra) * (k + 1)) / 4;
        limb(b, pts[k], pts[k + 1], r1, r2, m, s);
        if (k < 3) knuckle(pts[k + 1], r2 * 1.01, m);
      }
    } else limb(b, a, c, ra, rc, m, s);
  };
  // branches towards groups of clumps, splitting by direction until each reaches its clump
  const joints: V[] = [];
  const ends: { at: V; dir: V }[] = [];
  // where big flowers open: cane ends, or the outside of the clumps
  const blooms: { p: V; out: V }[] = [];
  // small clumps along the last twigs and on short side twigs: the leaves sit along the
  // branches, not as balls at the ends of bare sticks
  const twigTips: Tip[] = [];
  /** Short side twigs along a branch, each with a small clump of leaves. */
  const leafAlong = (from: V, to: V, r: number, s: number) => {
    const len = from.distanceTo(to);
    if (len < s * 1.1) return;
    const dir = to.clone().sub(from).normalize();
    const side = v(-dir.z, 0, dir.x).normalize();
    const cnt = Math.min(3, Math.floor(len / (s * 0.9)));
    for (let q = 0; q < cnt; q++) {
      const p = from.clone().lerp(to, 0.3 + (0.5 * (q + rand() * 0.6)) / cnt);
      const out = side.clone().multiplyScalar(rand() < 0.5 ? -1 : 1).addScaledVector(dir, 0.5).add(v(0, 0.35, 0)).normalize();
      const tip = p.clone().addScaledVector(out, s * (0.5 + rand() * 0.4));
      limb(b, p, tip, Math.max(0.004, r * 0.3), 0.003, twig, 3);
      twigTips.push({ p: tip, s: s * (0.45 + rand() * 0.2) });
    }
  };
  const branch = (from: V, r: number, group: Tip[], level: number, upTrunk = 0) => {
    if (level >= levels || group.length === 1) {
      for (const t of group) {
        const at = from.clone().lerp(t.p, 0.85);
        seg(from, at, r, Math.max(0.006, r * 0.5));
        ends.push({ at, dir: at.clone().sub(from).normalize() });
        if (!sp.canes) leafAlong(from, at, r, t.s);
      }
      return;
    }
    const k = Math.min(group.length, level === 0 ? sp.limbs : rand() < 0.4 ? 3 : 2);
    const turn = rand() * Math.PI * 2;
    const az = (t: Tip) => (Math.atan2(t.p.z - from.z, t.p.x - from.x) + turn + Math.PI * 4) % (Math.PI * 2);
    const split = (tips: Tip[], n: number, by: (t: Tip) => number) => {
      const sorted = [...tips].sort((p, q) => by(p) - by(q));
      return Array.from({ length: n }, (_, i) => sorted.slice(Math.floor((i * sorted.length) / n), Math.floor(((i + 1) * sorted.length) / n))).filter((g) => g.length);
    };
    const height = (t: Tip) => t.p.y;
    // low clumps get limbs of their own, lower down, and a group taller than it is wide splits by
    // height: a limb feeding high and low clumps alike has to send branches down to the low ones
    const box = new THREE.Box3().setFromPoints(group.map((t) => t.p)).getSize(v(0, 0, 0));
    const subs =
      level === 0 && k > 3
        ? split(group, 2, height).flatMap((tier, i) => split(tier, i ? Math.floor(k / 2) : Math.ceil(k / 2), az))
        : split(group, k, !sp.stems && box.y > Math.hypot(box.x, box.z) * 0.8 ? height : az);
    const centre = (g: Tip[]) => g.reduce((s, t) => s.add(t.p), v(0, 0, 0)).multiplyScalar(1 / g.length);
    // the main limbs leave the trunk one above another (the lowest to the lowest clumps), not
    // all from one point: the trunk goes on up between them, thinning
    const order = subs.map((g, i) => ({ i, y: centre(g).y })).sort((p, q) => p.y - q.y);
    if (upTrunk > 0 && subs.length > 1) seg(from, from.clone().setY(from.y + upTrunk), r, r * 0.55);
    for (const [rank, { i }] of order.entries()) {
      const sub = subs[i];
      const c = centre(sub);
      const up = upTrunk > 0 && subs.length > 1 ? rank / (subs.length - 1) : 0;
      const start = from.clone().setY(from.y + up * upTrunk);
      // (from lower on the trunk if its clumps hang low, rising to them)
      if (level === 0) start.y = Math.max(Math.min(start.y, base * 0.8), Math.min(start.y, reachable(start, sub, -0.35)));
      const rs = r * (1 - 0.35 * up);
      // (a bush's stems fork low, near the ground: no bare canes holding the leaves up on stilts)
      const joint = start.clone().lerp(c, start.y < 0.05 ? 0.22 + rand() * 0.1 : 0.4 + rand() * 0.15);
      // rising first, at about 27° or more: a branch running level across the crown reads as a
      // crossbar between the limbs; but never above what it feeds, to drop to it from an elbow
      const out = Math.hypot(joint.x - start.x, joint.z - start.z);
      joint.y = Math.max(joint.y, start.y + out * 0.5, start.y + 0.02);
      if (!sp.stems) joint.y = Math.min(joint.y, Math.max(start.y, reachable(joint, sub, 0.1)));
      seg(start, joint, rs, rs * 0.78);
      joints.push(joint);
      // leaves along the inner branches too, inside the crown: no hollow shell, no bare sticks to the clumps
      if (!sp.stems && joint.y > base) leafAlong(start, joint, rs * 0.78, cs * 0.8);
      branch(joint, rs * 0.62, sub, level + 1);
    }
  };

  if (sp.canes) {
    // canes from the ground: the leaves along them in place of the outline's clumps
    outer.length = 0;
    // (a bamboo's culms are smooth and green, not bark)
    canes(b, rand, sp, sp.canes, { rx, rz, rm, h, age }, sp.canes.nodes ? mat(sp.barkTint ?? "#8aa040", { roughness: 0.55 }) : bark, outer, ends);
  } else if (sp.stems) {
    // a bush: stems from the ground, each to the clumps on its side, branching on the way
    const k = Math.min(outer.length, Math.max(2, Math.round(sp.stems * (0.5 + 0.5 * age))));
    const turn = rand() * Math.PI * 2;
    const az = (t: Tip) => (Math.atan2(t.p.z, t.p.x) + turn + Math.PI * 4) % (Math.PI * 2);
    const sorted = [...outer].sort((p, q) => az(p) - az(q));
    for (let i = 0; i < k; i++) {
      const group = sorted.slice(Math.floor((i * sorted.length) / k), Math.floor(((i + 1) * sorted.length) / k));
      if (!group.length) continue;
      const c = group.reduce((s2, t) => s2.add(t.p), v(0, 0, 0)).multiplyScalar(1 / group.length);
      // (from a crown a quarter of the bush wide, not one point: no V of stems, no stilts)
      const foot = v(c.x, 0, c.z).normalize().multiplyScalar(rm * 0.25 * (0.4 + rand() * 0.6));
      branch(foot, r0, group, levels > 1 ? 1 : 0);
    }
  } else if (sp.leader && levels > 1) {
    // the trunk on up through the crown; limbs from it in tiers, each to the clumps beside it
    const topY = h - cs * 0.6;
    trunk(b, r0, Math.max(0.006, r0 * 0.18), topY, bark, (h > 4 ? 1.5 : 1.15) * flare);
    const bands = Math.max(1, Math.ceil(sp.limbs / 2));
    const byY = [...outer].sort((p, q) => p.p.y - q.p.y);
    for (let i = 0; i < bands; i++) {
      const band = byY.slice(Math.floor((i * byY.length) / bands), Math.floor(((i + 1) * byY.length) / bands));
      const turn = i * 2.4;
      const sides = [0, 1].map((s) => band.filter((t) => (Math.atan2(t.p.z, t.p.x) + turn + Math.PI * 4) % (Math.PI * 2) < Math.PI === (s === 0)));
      for (const side of sides) {
        if (!side.length) continue;
        const cy = side.reduce((s, t) => s + t.p.y, 0) / side.length;
        // (a narrow tree's, a Lombardy poplar's, rise steeply along the trunk to their clumps)
        // (rising at an angle to their clumps, not straight out at 90°; a narrow tree's steeply)
        const y = Math.max(base * 0.9, Math.min(h * 0.85, cy - (sp.width < 0.45 ? span * 0.2 : rm * 0.75)));
        const rr = Math.max(0.008, r0 * (1 - (0.8 * y) / h) * 0.5);
        branch(v(0, y, 0), rr, side, 1);
      }
    }
  } else {
    // a trunk up into the crown, forking there
    const fork = base + span * (levels > 1 ? 0.1 : 0.05);
    if (sp.gnarled && h > 1.5) {
      // strands twisting round each other up to the fork, each bulging its own way, a wide foot
      const strands = 3;
      for (let k = 0; k < strands; k++) {
        const a0 = (k / strands) * Math.PI * 2 + rand() * 0.5;
        const pts: V[] = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          const a = a0 + t * (1.4 + rand() * 0.4);
          const r = r0 * (0.55 - 0.25 * t) * (0.85 + rand() * 0.3);
          pts.push(v(Math.cos(a) * r, t * fork, Math.sin(a) * r));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        for (let i = 0; i < 8; i++) {
          const [t0, t1] = [i / 8, (i + 1) / 8];
          const ra = r0 * 0.55 * (1 - 0.35 * t0) * (1 + 0.6 * Math.pow(1 - t0, 4));
          const rb = r0 * 0.55 * (1 - 0.35 * t1) * (1 + 0.6 * Math.pow(1 - t1, 4));
          limb(b, curve.getPoint(t0), curve.getPoint(t1), ra, rb, bark, 8);
          b.batch(new THREE.IcosahedronGeometry(rb, 1), bark, matrix(curve.getPoint(t1).x, curve.getPoint(t1).y, curve.getPoint(t1).z));
        }
      }
    } else trunk(b, r0, r0 * 0.72, fork, bark, (h > 4 ? 1.6 : 1.15) * flare);
    // (an old olive's strands fork as they are; other trees' limbs leave the trunk one above another)
    branch(v(0, fork, 0), r0 * 0.62, outer, 0, sp.gnarled || levels < 2 ? 0 : span * 0.22);
  }

  // the crown's inside: darker clumps on the inner joints, so it doesn't look hollow
  // leaves large beside their clump, so they stand out of it and the crown reads as leaves, not lumps
  const leafSize = Math.min(cs * 0.6, Math.max(sp.leafSize * 0.8, cs * 0.36));
  const detail = 1;
  const innerAt: V[] = [];
  if (age > 0.15 && grown > 0) {
    const inner = joints.filter((j) => j.y > base + span * 0.15).filter((_, i) => i % 2 === 0).slice(0, Math.round(n * 0.4 * sp.density));
    for (const j of inner.filter((_, i) => stage !== "falling" || i % 2 === 0)) innerAt.push(j);
  }
  const perClump = Math.round((64 + 46 * age) * (blossom ? 1.3 : grown < 1 ? 0.6 : 1) * (sp.open ?? 1));
  // leaf cards (in a browser): the leaves painted on squares, many of them round a dark core
  // (a very open plant's sprays carry few leaves: a bamboo's, airy)
  const sparse = grown < 1 || (sp.open ?? 1) < 0.4;
  const ripe = sp.cardFruit && (stage === "fruit" || (sp.fruitLate && (stage === "autumn" || stage === "falling")));
  const cardMat = grown > 0 ? (blossom ? leafCards(blossom.shape ?? "blossom", blossom.leaves.slice(0, 5), false, blossom.greenColors ?? ["#7fae48", "#94bf55", "#6f9e3e"], blossom.greens ?? 0.2) : leafCards(sp.shape, leaves, sparse, [], 0.3, 0, ripe ? sp.cardFruit : undefined)) : null;
  // blossom lit softly (light shines through petals), leaves a little less
  const cards = new Cards(blossom ? 1.4 : 0.5);
  // (along canes a card is a sprig of a few leaves, no bigger than the clumps it makes up)
  // a bush's leaves drawn finer than life: seen from afar, real-sized ones on a small plant read as patches
  // (a conifer bush's needles and scales finer still: big sprays of them read as lobed leaves)
  const fine = sp.stems || sp.canes ? (sp.shape === "needles" || sp.shape === "scale" ? 0.35 : 0.6) : 1;
  const card = fine * Math.min(sp.leaf / leafFraction(blossom?.shape ?? (blossom ? "blossom" : sp.shape)), sp.canes ? 2.4 * Math.max(0.05, Math.min(0.16, sp.leaf * 1.3)) : Infinity);
  const want = (s: number, ry: number) => (2.75 * 4 * Math.PI * s * ((s + ry) / 2)) / (card * card) * (blossom ? 1.6 : sparse ? 0.8 : 1) * (sp.open ?? 1);
  // within the piece's triangle budget: thinned evenly where a big tree would ask for more
  const asked = [...outer, ...twigTips].reduce((t, c) => t + want(c.s * grown, c.s * 0.85 * grown), 0) * (1 + 0.4 * sp.density) * (sp.weep === 1 ? 2 : 1);
  const thin = Math.min(1, 13000 / Math.max(1, asked));
  const cardsFor = (s: number, ry: number) => Math.max(sp.canes ? 2 : 8, Math.round(want(s, ry) * thin));
  const foliage = (x: number, y: number, z: number, s: number, ry: number, color: string, count: number, hang = false) => {
    // (the clumps along canes are small: fewer leaves in each)
    if (!cardMat) return clump(b, rand, x, y, z, s, ry, s, color, leaves, sp.canes ? Math.max(4, Math.round(count * Math.min(1, (s / cs) ** 2))) : count, leafSize, detail);
    const centre = v(x, y, z);
    // fine twigs from the clump's middle out towards its edge, seen through the gaps
    if (!hang && grown > 0 && !sp.canes) {
      for (let q = 0; q < 4; q++) {
        const u = rand() * Math.PI * 2;
        const tip = v(x + Math.cos(u) * s * 0.8, y + (rand() - 0.3) * ry * 0.6, z + Math.sin(u) * s * 0.8);
        limb(b, centre, tip, Math.max(0.004, s * 0.02), 0.002, twig, 3);
      }
    }
    // only leaves: the clump's depth comes from cards reaching into its middle, shaded darker there
    const n = hang ? Math.max(6, Math.round(((ry * 2) / (card * 0.3)) * Math.max(thin, 0.4))) : cardsFor(s, ry);
    for (let i = 0; i < n; i++) {
      if (hang) {
        // a strand: cards one under another, hanging
        const p = v(x + (rand() - 0.5) * s * 0.6, y + ry - ((i + 0.5) / n) * ry * 2, z + (rand() - 0.5) * s * 0.6);
        cards.add(p, card * (0.8 + rand() * 0.4), (rand() - 0.5) * 0.3, rand() * Math.PI * 2, Math.PI + (rand() - 0.5) * 0.4, centre);
        continue;
      }
      const u = rand() * Math.PI * 2;
      const cw = Math.min(1, 2 * rand() - 0.7);
      const sw = Math.sqrt(1 - cw * cw);
      // denser in the middle, thinning out to a ragged edge
      const k = 0.08 + Math.pow(rand(), 0.75) * 1.05;
      const p = v(x + sw * Math.cos(u) * s * k, y + cw * ry * k, z + sw * Math.sin(u) * s * k);
      cards.add(p, card * (0.8 + rand() * 0.4), (rand() - 0.5) * 1.6, rand() * Math.PI * 2, (rand() - 0.5) * 1.2, centre);
    }
  };
  // bare in winter: the branches end in fine twigs (canes are bare as they are)
  if ((grown === 0 || stage === "falling") && !sp.canes) {
    for (const e of ends) {
      for (let q = 0; q < 3; q++) {
        const dir = e.dir.clone().add(v((rand() - 0.5) * 1.2, rand() * 0.6, (rand() - 0.5) * 1.2)).normalize();
        limb(b, e.at, e.at.clone().addScaledVector(dir, cs * (0.5 + rand() * 0.5)), 0.006, 0.003, twig, 3);
      }
    }
  }
  // fallen leaves on the ground under the crown
  if (stage === "falling") {
    const leaf = smallLeaf(Math.min(0.12, sp.leafSize * 0.7));
    const fallen = Math.round(60 + 140 * age);
    for (let i = 0; i < fallen; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * 0.95;
      b.batch(leaf.clone(), leafMat(leaves[i % leaves.length]), matrix(Math.cos(a) * rx * r, 0.01 + rand() * 0.01, Math.sin(a) * rz * r, -Math.PI / 2 + (rand() - 0.5) * 0.3, rand() * 6, 0));
    }
  }
  for (const [ci, c] of outer.entries()) {
    if (grown === 0 || (stage === "falling" && ci % 3 === 1)) continue;
    const t = (c.p.y - base) / span;
    const color = body[t > 0.6 ? body.length - 1 : 1];
    let { x, y, z } = c.p;
    let ry = c.s * 0.85;
    // hanging twigs: the clumps sit lower on the sides and are taller than wide
    if (sp.weep && sp.weep < 1) {
      y -= sp.weep * c.s * 0.5 * (1 - t);
      ry = c.s * (0.85 + sp.weep * 0.5);
    }
    const s = c.s * grown;
    foliage(x, y, z, s, ry * grown, color, perClump);
    // a few big flowers on the clump's outside, facing out and up
    if (flowering && !sp.canes) {
      const out = v(x, 0, z).normalize();
      for (let q = Math.floor(flowering.per + rand()); q > 0; q--) {
        const u = Math.atan2(z, x) + (rand() - 0.5) * 2.2;
        const up = (rand() - 0.25) * 0.9;
        const dir = v(Math.cos(u) * Math.sqrt(1 - up * up), up, Math.sin(u) * Math.sqrt(1 - up * up));
        blooms.push({ p: v(x, y, z).addScaledVector(dir, s * 0.92), out: dir.clone().add(out.multiplyScalar(0.3)).add(v(0, 0.5, 0)) });
      }
    }
    // a willow's curtains: strands of leaves hanging from the dome's rim nearly to the ground
    if (sp.weep === 1 && t < 0.75 && grown > 0) {
      for (let q = 0; q < 2; q++) {
        const a = Math.atan2(z, x) + (q - 0.5) * 0.25;
        const rr = Math.hypot(x, z) + c.s * (0.55 + rand() * 0.25);
        const sx = Math.cos(a) * rr;
        const sz = Math.sin(a) * rr;
        const len = Math.max(0.2, (y - Math.max(0.2, h * 0.05)) * (0.75 + rand() * 0.25));
        if (cardMat) foliage(sx, y - (len / 2) * grown, sz, c.s * 0.75, (len / 2) * grown, body[2], 0, true);
        else clump(b, rand, sx, y - (len / 2) * grown, sz, c.s * 0.32 * grown, (len / 2) * grown, c.s * 0.32 * grown, body[2], leaves, Math.round(perClump * 0.7), leafSize, 1, 0.1);
      }
    }
  }

  // the leaves along the twigs
  if (grown > 0) for (const [ci, c] of twigTips.entries()) if (stage !== "falling" || ci % 3 !== 1) foliage(c.p.x, c.p.y, c.p.z, c.s * grown, c.s * 0.85 * grown, body[1], Math.round(perClump * 0.45));
  // the crown's inside, then all the cards as one mesh
  for (const j of innerAt) foliage(j.x, j.y + cs * 0.2, j.z, cs * grown, cs * 0.85 * grown, body[0], Math.round((12 + 14 * age) * grown));
  if (cardMat && !cards.empty) b.add(cards.geometry(), cardMat);
  // the big flowers: at the canes' ends, or on the clumps
  if (flowering) {
    // at a cane's end, standing out of its last leaves, nodding a little under its weight
    if (sp.canes)
      for (const e of ends) {
        if (rand() >= flowering.per) continue;
        const out = e.dir.clone().setY(Math.max(0, e.dir.y)).normalize().add(v(0, 1.1, 0)).normalize();
        blooms.push({ p: e.at.clone().addScaledVector(out, flowering.size * 0.45), out });
      }
    drawHeads(b, flowering, blooms, sp.seed + 17);
  }

  // fruit on the outside of the clumps, mostly on their lower half
  if (sp.fruit && h > 2.5 && (stage === "fruit" || (sp.fruitLate && (stage === "autumn" || stage === "falling" || stage === "winter")))) {
    const fruit = fruitShape(sp.fruit);
    const mats = sp.fruit.colors.map((c) => mat(c, { roughness: 0.45 }));
    // a persimmon's green calyx on top
    const calyx = sp.fruit.form === "flat" ? new THREE.CylinderGeometry(sp.fruit.size * 0.55, sp.fruit.size * 0.7, sp.fruit.size * 0.18, 4).translate(0, sp.fruit.size * 0.72, 0) : null;
    const count = Math.min(140, outer.length * 6);
    for (let i = 0; i < count; i++) {
      const c = outer[i % outer.length];
      const u = rand() * Math.PI * 2;
      const cw = -0.7 + rand() * 1.1;
      const sw = Math.sqrt(1 - cw * cw);
      // on the crown's outside, where it shows (and on a bare tree on its twigs)
      const k = c.s * (grown > 0 ? 1.05 : 0.7);
      const at = matrix(c.p.x + Math.cos(u) * sw * k, c.p.y + cw * k * 0.85, c.p.z + Math.sin(u) * sw * k, (rand() - 0.5) * 0.4, rand() * 6, (rand() - 0.5) * 0.4, 0.9 + rand() * 0.3);
      b.batch(fruit.clone(), mats[i % mats.length], at);
      if (calyx) b.batch(calyx.clone(), mat("#4a6a2a", { roughness: 0.9 }), at);
    }
  }

  // a birch's dark markings on its white bark
  if (sp.bark === "bark_birch") {
    const dark = mat("#2f2a27", { roughness: 1 });
    const marks = Math.round(8 + 18 * age);
    for (let i = 0; i < marks; i++) {
      const y = 0.15 + rand() * h * 0.6;
      const a = rand() * Math.PI * 2;
      const r = Math.max(0.006, r0 * (1 - (0.82 * y) / h));
      bbox(b, 0.01 + r * 0.6, 0.012 + rand() * 0.014, 0.01, Math.cos(a) * (r - 0.003), y, Math.sin(a) * (r - 0.003), dark, 0, -a + Math.PI / 2);
    }
  }
}
