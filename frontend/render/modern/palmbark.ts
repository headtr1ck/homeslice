// Palm trunks: a bark painted per species and a trunk that isn't a perfect cylinder. Nothing
// in a real palm's trunk repeats: its leaf scars come at uneven spacing (crowding towards the
// crown), run wavy and broken, and the colour drifts along it.
import * as THREE from "three";
import { mat, random } from "../modern";
import type { Builder } from "../modern";

/** The barks the painter knows: a coconut's grey-brown with scars, a fan palm's grey, a date palm's dark fibre. */
export type PalmBark = "coconut" | "fan" | "fibre";

const W = 256;
const H = 1024;
/** Metres of trunk one copy of the bark covers (it repeats up the trunk, its edges matched). */
export const BARK_SPAN = 2.4;
const barks = new Map<PalmBark, THREE.MeshStandardMaterial>();

const LOOK: Record<PalmBark, { base: string[]; scar: string; lip: string; spacing: [number, number] }> = {
  coconut: { base: ["#8d7d68", "#7d6e5b", "#9a8a73", "#86776a"], scar: "rgba(52, 40, 30, 0.55)", lip: "rgba(222, 210, 190, 0.35)", spacing: [10, 46] },
  fan: { base: ["#8a8378", "#7a7369", "#968f84", "#827b70"], scar: "rgba(55, 50, 44, 0.45)", lip: "rgba(225, 220, 210, 0.3)", spacing: [6, 26] },
  fibre: { base: ["#4a3b2c", "#3e3125", "#56463a", "#45362a"], scar: "rgba(25, 18, 12, 0.6)", lip: "rgba(150, 120, 90, 0.25)", spacing: [4, 12] },
};

/** The bark's material, its texture painted once (a plain colour where there is no canvas, as in the tests). */
export function palmBark(kind: PalmBark): THREE.MeshStandardMaterial {
  const have = barks.get(kind);
  if (have) return have;
  const look = LOOK[kind];
  if (typeof document === "undefined") {
    const m = mat(look.base[0], { roughness: 1 }) as THREE.MeshStandardMaterial;
    barks.set(kind, m);
    return m;
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d")!;
  const rand = random(kind.length * 977 + kind.charCodeAt(0));
  // the colour drifting slowly along the trunk, in soft vertical bands
  const grad = c.createLinearGradient(0, 0, 0, H);
  for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, look.base[Math.floor(rand() * look.base.length)]);
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  // mottling: soft patches, lighter and darker, drawn wrapped so the texture's edges meet
  const wrapped = (draw: (dx: number, dy: number) => void) => {
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) draw(dx, dy);
  };
  for (let i = 0; i < 90; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 10 + rand() * 40;
    const light = rand() < 0.5;
    const tone = light ? `rgba(255, 245, 225, ${0.04 + rand() * 0.06})` : `rgba(20, 12, 6, ${0.05 + rand() * 0.08})`;
    wrapped((dx, dy) => {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, tone);
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      c.fillStyle = g;
      c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    });
  }
  // leaf scars: wavy, slightly tilted, of varying weight, broken here and there; uneven spacing
  let y = rand() * 10;
  while (y < H) {
    const tilt = (rand() - 0.5) * 14;
    const weight = 1.2 + rand() * (kind === "fibre" ? 2 : 3.2);
    const phase = rand() * Math.PI * 2;
    const wave = 1 + rand() * 3;
    let x = 0;
    while (x < W) {
      // a run of scar, then (sometimes) a gap
      const run = 30 + rand() * 120;
      const x1 = Math.min(W, x + run);
      const at = (px: number) => y + tilt * (px / W - 0.5) + Math.sin((px / W) * Math.PI * 2 * 2 + phase) * wave;
      c.strokeStyle = look.scar;
      c.lineWidth = weight * (0.7 + rand() * 0.6);
      c.beginPath();
      for (let px = x; px <= x1; px += 6) (px === x ? c.moveTo : c.lineTo).call(c, px, at(px));
      c.stroke();
      // the lighter lip above the scar
      c.strokeStyle = look.lip;
      c.lineWidth = weight * 0.6;
      c.beginPath();
      for (let px = x; px <= x1; px += 6) (px === x ? c.moveTo : c.lineTo).call(c, px, at(px) - weight * 1.1);
      c.stroke();
      x = x1 + (rand() < 0.35 ? 8 + rand() * 30 : 0);
    }
    y += look.spacing[0] + rand() * (look.spacing[1] - look.spacing[0]);
  }
  // fine vertical cracks and, on the fibrous bark, strands
  for (let i = 0; i < (kind === "fibre" ? 420 : 140); i++) {
    const x = rand() * W;
    const y0 = rand() * H;
    const len = kind === "fibre" ? 6 + rand() * 18 : 8 + rand() * 40;
    c.strokeStyle = kind === "fibre" ? `rgba(${rand() < 0.5 ? "120, 95, 70" : "20, 14, 8"}, 0.5)` : "rgba(40, 30, 22, 0.28)";
    c.lineWidth = 0.6 + rand() * 1.2;
    c.beginPath();
    c.moveTo(x, y0);
    c.lineTo(x + (rand() - 0.5) * 4, y0 + len);
    c.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  barks.set(kind, m);
  return m;
}

/**
 * A palm's trunk along `curve` (from its foot to the crown): radius r0 at the foot (flared),
 * r1 under the crown, with slow bulges and a slight unevenness round it, the bark's texture
 * running up it at its real scale.
 */
export function palmTrunk(b: Builder, curve: THREE.Curve<THREE.Vector3>, r0: number, r1: number, bark: PalmBark, seed: number, flare = 1.4) {
  const rand = random(seed);
  const length = curve.getLength();
  const rows = Math.max(12, Math.round(length * 10));
  const cols = 18;
  // slow bulges along the trunk and an unevenness round it, each the trunk's own
  const bulge = Array.from({ length: 5 }, () => ({ f: 1 + rand() * 4, p: rand() * Math.PI * 2, a: 0.02 + rand() * 0.04 }));
  const lobes = Array.from({ length: 3 }, () => ({ k: 2 + Math.floor(rand() * 3), p: rand() * Math.PI * 2, a: 0.01 + rand() * 0.025 }));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const frames = curve.computeFrenetFrames(rows, false);
  const twist = rand();
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const p = curve.getPointAt(t);
    let r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    r *= 1 + (flare - 1) * Math.pow(Math.max(0, 1 - t * 8), 2);
    for (const q of bulge) r *= 1 + q.a * Math.sin(t * q.f * Math.PI * 2 + q.p);
    const n = frames.normals[i];
    const bn = frames.binormals[i];
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2;
      let rr = r;
      for (const l of lobes) rr *= 1 + l.a * Math.sin(a * l.k + l.p + t * 3);
      const off = n.clone().multiplyScalar(Math.cos(a) * rr).addScaledVector(bn, Math.sin(a) * rr);
      pos.push(p.x + off.x, p.y + off.y, p.z + off.z);
      // round the trunk once; up it at the bark's scale (a slight twist so seams don't line up)
      uv.push(j / cols + twist, (t * length) / BARK_SPAN);
    }
  }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j;
      const c = a + cols + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  b.add(geo, palmBark(bark));
}
