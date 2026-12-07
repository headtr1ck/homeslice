// Built-in pieces for what a house needs looked after but rarely shows: shutoff valves,
// an outdoor spigot, water and gas meters, a CO detector, an air filter grille, a water
// filter (the house book's things to find, #74). Same frame as ../modern.ts: centred,
// front at +z, back against the wall at -z, on y = 0. Each scales its parts with the size
// it is given, so it stays inside its box at any size.
import * as THREE from "three";
import type { Build } from "../modern";
import { Builder, C, back, ledMat, mat, matrix, v } from "../modern";

/** A box merged with others of its material (bottom centre at x, y, z, turned rx). */
function bx(b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, rx = 0) {
  if (w <= 0 || h <= 0 || d <= 0) return;
  b.batch(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), m, matrix(x, y, z, rx, 0, 0));
}

/** A disc facing forward (+z), centred at x, y, z. */
function disc(b: Builder, r: number, t: number, x: number, y: number, z: number, m: THREE.Material, seg = 24) {
  b.add(new THREE.CylinderGeometry(r, r, t, seg).rotateX(Math.PI / 2), m, x, y, z);
}

/** A hexagon nut around an upright pipe, its bottom at y. */
const nut = (b: Builder, r: number, h: number, x: number, y: number, z: number, m: THREE.Material) => b.cyl(r, r, h, x, y, z, m, 6);

const copper = () => mat("#b87333", { metalness: 0.6, roughness: 0.35 });
const steel = () => mat(C.steel, { metalness: 0.6, roughness: 0.35 });
const dark = () => mat("#2b2d30");

/**
 * A shutoff valve on an upright pipe close to the wall: a ball valve's body with its nuts,
 * the stem, and a lever (along the pipe: open) or a round wheel, in the handle's colour.
 */
function valve(b: Builder, w: number, d: number, h: number, body: THREE.Material, handle: THREE.Material, pipe: THREE.Material, kind: string) {
  const s = Math.min(w / 0.12, d / 0.1, h / 0.2);
  const zb = back(d);
  const zp = zb + 0.035 * s;
  const y = h / 2;
  b.rod(v(0, 0, zp), v(0, h, zp), 0.011 * s, pipe, 10);
  // the clips holding the pipe to the wall
  for (const t of [0.08, 0.86]) bx(b, 0.03 * s, 0.012 * s, zp - zb, 0, h * t, (zb + zp) / 2, steel());
  b.sphere(0.026 * s, 0, y, zp, body, 1, 0.95, 1);
  b.cyl(0.022 * s, 0.022 * s, 0.07 * s, 0, y - 0.035 * s, zp, body, 16);
  nut(b, 0.02 * s, 0.016 * s, 0, y + 0.035 * s, zp, body);
  nut(b, 0.02 * s, 0.016 * s, 0, y - 0.051 * s, zp, body);
  // the stem coming forward, and the handle on it
  const zs = zp + 0.044 * s;
  b.rod(v(0, y, zp + 0.02 * s), v(0, y, zs), 0.005 * s, steel(), 8);
  if (kind === "wheel") {
    b.add(new THREE.TorusGeometry(0.034 * s, 0.006 * s, 6, 24), handle, 0, y, zs);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      b.rod(v(0, y, zs), v(Math.cos(a) * 0.032 * s, y + Math.sin(a) * 0.032 * s, zs), 0.004 * s, handle, 6);
    }
    b.sphere(0.01 * s, 0, y, zs, handle);
  } else {
    // a lever along the pipe: the valve is open
    b.box(0.017 * s, 0.11 * s, 0.007 * s, 0, y - 0.085 * s, zs, handle, 0.003 * s);
    b.sphere(0.009 * s, 0, y, zs, steel());
  }
}

export const BUILDERS: Record<string, Build> = {
  shutoff_valve: (b, w, d, h, f, _c, a) => valve(b, w, d, h, f, a, copper(), b.options.handle ?? "lever"),
  gas_valve: (b, w, d, h, f, _c, a) => valve(b, w, d, h, f, a, steel(), "lever"),

  outdoor_spigot: (b, w, d, h, f, _c, a) => {
    // a hose bib: a round plate on the wall, the body coming out, the spout turned down with
    // its hose thread, the wheel on top
    const s = Math.min(w / 0.1, d / 0.16, h / 0.16);
    const zb = back(d);
    const y = h * 0.55;
    disc(b, 0.04 * s, 0.008 * s, 0, y, zb + 0.004 * s, f);
    const zf = zb + 0.09 * s;
    b.rod(v(0, y, zb + 0.004 * s), v(0, y, zf), 0.013 * s, f, 12);
    b.sphere(0.018 * s, 0, y, zf, f);
    const end = v(0, y - 0.05 * s, zf + 0.022 * s);
    b.rod(v(0, y, zf), end, 0.011 * s, f, 12);
    for (const t of [0.004, 0.012]) b.add(new THREE.TorusGeometry(0.012 * s, 0.002 * s, 4, 16).rotateX(Math.PI / 2 - 0.42), f, 0, end.y + t * s, end.z - t * s * 0.42);
    b.rod(v(0, y, zf - 0.02 * s), v(0, y + 0.04 * s, zf - 0.02 * s), 0.005 * s, steel(), 8);
    b.add(new THREE.TorusGeometry(0.026 * s, 0.006 * s, 6, 20).rotateX(Math.PI / 2), a, 0, y + 0.042 * s, zf - 0.02 * s);
    for (const r of [0, Math.PI / 2]) b.add(new THREE.BoxGeometry(0.052 * s, 0.006 * s, 0.006 * s).rotateY(r), a, 0, y + 0.042 * s, zf - 0.02 * s);
  },

  water_meter: (b, w, d, h, f, _c, a) => {
    // on a pipe along the wall: couplings either side, the brass body, the round counter on
    // top with its white dial and red needle under glass, the lid folded back
    const s = Math.min(w / 0.24, d / 0.12, h / 0.16);
    const zb = back(d);
    const zp = zb + 0.04 * s;
    const y = h * 0.35;
    b.rod(v(-w / 2, y, zp), v(w / 2, y, zp), 0.012 * s, copper(), 10);
    for (const sx of [-1, 1]) b.add(new THREE.CylinderGeometry(0.018 * s, 0.018 * s, 0.02 * s, 6).rotateZ(Math.PI / 2), f, sx * 0.07 * s, y, zp);
    b.add(new THREE.CylinderGeometry(0.028 * s, 0.028 * s, 0.1 * s, 18).rotateZ(Math.PI / 2), f, 0, y, zp);
    b.cyl(0.04 * s, 0.036 * s, 0.035 * s, 0, y + 0.012 * s, zp, f, 24);
    b.cyl(0.033 * s, 0.033 * s, 0.003 * s, 0, y + 0.047 * s, zp, mat("#f4f3ee"), 24);
    bx(b, 0.026 * s, 0.002 * s, 0.003 * s, 0.008 * s, y + 0.05 * s, zp, mat("#c0392b"));
    for (let i = 0; i < 4; i++) bx(b, 0.005 * s, 0.002 * s, 0.006 * s, -0.012 * s + i * 0.007 * s, y + 0.05 * s, zp - 0.012 * s, dark());
    b.cyl(0.035 * s, 0.035 * s, 0.002 * s, 0, y + 0.051 * s, zp, mat("#cfe3ea", { transparent: true, opacity: 0.35, roughness: 0.1 }), 24);
    // the lid, folded back against the wall
    b.add(new THREE.CylinderGeometry(0.042 * s, 0.042 * s, 0.006 * s, 24).rotateX(Math.PI / 2 - 0.25), a, 0, y + 0.085 * s, zb + 0.012 * s);
  },

  gas_meter: (b, w, d, h, f) => {
    // a housing with its counter (white digits on black) behind a window, the label, and
    // the pipes in and out on top with their nuts
    const s = Math.min(w / 0.34, d / 0.2, h / 0.32);
    const zb = back(d);
    const bodyH = h - 0.07 * s;
    const bodyD = d - 0.03 * s;
    b.box(w, bodyH, bodyD, 0, 0, zb + bodyD / 2, f, 0.02 * s);
    const zf = zb + bodyD;
    bx(b, w * 0.62, bodyH * 0.18, 0.004 * s, 0, bodyH * 0.58, zf, dark());
    const digits = 8;
    for (let i = 0; i < digits; i++) bx(b, w * 0.05, bodyH * 0.11, 0.003 * s, -w * 0.27 + (i + 0.5) * ((w * 0.54) / digits), bodyH * 0.615, zf + 0.002 * s, i >= 5 ? mat("#c0392b") : mat("#f4f3ee"));
    bx(b, w * 0.66, bodyH * 0.22, 0.002 * s, 0, bodyH * 0.56, zf + 0.004 * s, mat("#cfe3ea", { transparent: true, opacity: 0.25, roughness: 0.1 }));
    bx(b, w * 0.3, bodyH * 0.1, 0.002 * s, 0, bodyH * 0.25, zf + 0.001 * s, mat("#f2d14b"));
    for (const sx of [-1, 1]) {
      const x = sx * w * 0.3;
      const zc = zb + bodyD * 0.45;
      b.rod(v(x, bodyH - 0.01 * s, zc), v(x, h, zc), 0.013 * s, steel(), 10);
      nut(b, 0.02 * s, 0.022 * s, x, bodyH, zc, mat("#9aa0a6", { metalness: 0.5, roughness: 0.4 }));
    }
  },

  co_detector: (b, w, d, h, f) => {
    // a small carbon monoxide alarm on the wall: slots over the sensor, a light, the test button
    const s = Math.min(w / 0.11, d / 0.04, h / 0.12);
    const zb = back(d);
    b.box(w, h, d, 0, 0, 0, f, 0.012 * s);
    const zf = zb + d;
    for (let i = 0; i < 5; i++) bx(b, w * 0.6, 0.003 * s, 0.002 * s, 0, h * 0.58 + i * 0.008 * s, zf, mat("#8d9299"));
    b.box(0.006 * s, 0.006 * s, 0.003 * s, -w * 0.22, h * 0.3, zf, ledMat());
    disc(b, 0.012 * s, 0.004 * s, w * 0.12, h * 0.3, zf + 0.001 * s, mat("#d8d8d4"));
  },

  air_filter: (b, w, d, h, f) => {
    // a return-air grille: its frame and slanted louvers, the pleated filter behind, the latches
    const s = Math.min(w / 0.6, d / 0.04, h / 0.4);
    const zb = back(d);
    const t = Math.min(0.03 * s, w / 6, h / 6);
    bx(b, w, t, d, 0, 0, 0, f);
    bx(b, w, t, d, 0, h - t, 0, f);
    for (const sx of [-1, 1]) bx(b, t, h - 2 * t, d, sx * (w / 2 - t / 2), t, 0, f);
    // the filter, pleated: light and shaded strips
    const pleats = Math.max(4, Math.round((w - 2 * t) / 0.025));
    for (let i = 0; i < pleats; i++) bx(b, (w - 2 * t) / pleats, h - 2 * t, 0.006 * s, -w / 2 + t + (i + 0.5) * ((w - 2 * t) / pleats), t, zb + 0.006 * s, mat(i % 2 ? "#d9d6cc" : "#efece4"));
    const n = Math.max(3, Math.floor((h - 2 * t) / (0.022 * s)));
    for (let i = 0; i < n; i++) bx(b, w - 2 * t, 0.003 * s, d * 0.6, 0, t + (i + 0.5) * ((h - 2 * t) / n), zb + d * 0.6, f, -0.6);
    for (const sx of [-1, 1]) bx(b, 0.03 * s, 0.01 * s, 0.006 * s, sx * w * 0.3, h - t * 0.8, zb + d + 0.001 * s, mat("#9aa0a6"));
  },

  water_filter: (b, w, d, h, f) => {
    // a filter on its wall bracket: the white head with water in and out (brass nuts) and the
    // pressure button, the sump in its colour holding the cartridge, a ring to unscrew it by
    const s = Math.min(w / 0.16, d / 0.14, h / 0.42);
    const zb = back(d);
    const zc = zb + 0.075 * s;
    const head = mat("#ecebe7");
    bx(b, w * 0.8, 0.05 * s, 0.006 * s, 0, h - 0.065 * s, zb + 0.003 * s, steel());
    b.rod(v(0, h - 0.04 * s, zb + 0.006 * s), v(0, h - 0.04 * s, zc), 0.012 * s, steel(), 8);
    b.cyl(0.055 * s, 0.055 * s, 0.055 * s, 0, h - 0.07 * s, zc, head, 24);
    b.cyl(0.008 * s, 0.008 * s, 0.012 * s, 0.025 * s, h - 0.015 * s, zc, mat("#c0392b"), 12);
    for (const sx of [-1, 1]) {
      b.rod(v(sx * 0.05 * s, h - 0.045 * s, zc), v((sx * w) / 2, h - 0.045 * s, zc), 0.011 * s, copper(), 10);
      b.add(new THREE.CylinderGeometry(0.016 * s, 0.016 * s, 0.016 * s, 6).rotateZ(Math.PI / 2), mat("#c9a646", { metalness: 0.7, roughness: 0.3 }), sx * 0.065 * s, h - 0.045 * s, zc);
    }
    const sump = h - 0.07 * s - 0.03 * s;
    b.cyl(0.048 * s, 0.044 * s, sump, 0, 0.03 * s, zc, f, 24);
    b.sphere(0.044 * s, 0, 0.03 * s, zc, f, 1, 0.6, 1);
    b.cyl(0.052 * s, 0.052 * s, 0.02 * s, 0, h - 0.09 * s, zc, f, 12);
  },
};
