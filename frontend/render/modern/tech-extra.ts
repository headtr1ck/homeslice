// Built-in pieces for technology, the utility room, the workshop, sport, music and pets, many
// of them in several looks. LOOKS adds
// choices to pieces drawn elsewhere, whose first choice stays as it is. Frame as ../modern.ts.
import * as THREE from "three";
import { back, C, ledMat, mat, matrix, random, screenMat, v, warmMat } from "../modern";
import type { Build, Builder } from "../modern";
import { ball, box, clear, cyl, dark, drawn, flatRing, lathe, lit, looks, pale, pipe, plate, ring, rod, rubber, screen, soft, steel, turned, wheelRing, xcyl, zcyl } from "./shapes";

type M = THREE.Material;
const copper = () => mat("#b87333", { metalness: 0.6, roughness: 0.35 });
const woodM = () => mat("#c9a47c", { roughness: 0.7 });
const TOYS = ["#d9534f", "#4a90d9", "#e8b93c", "#5fae6a", "#b06fc4", "#ee8a3c"];

/** A dial facing the front: a white face, ticks, a red hand. */
function dial(b: Builder, r: number, x: number, y: number, z: number, rim: M) {
  zcyl(b, r, 0.015, x, y, z, rim, 20);
  zcyl(b, r * 0.86, 0.002, x, y, z + 0.008, pale(), 20);
  rod(b, [x, y, z + 0.0105], [x + r * 0.45, y + r * 0.45, z + 0.0105], r * 0.05, mat("#c0392b"), 5);
}

// ----- loudspeakers and screens -----

const SPEAKER: Record<string, Build> = {
  ball: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    b.batch(new THREE.SphereGeometry(r, 28, 18).scale(1, (h - 0.008) / (2 * r), 1), f, matrix(0, h / 2 + 0.004, 0));
    cyl(b, r * 0.5, r * 0.56, 0.01, 0, 0, 0, rubber());
    ringLight(b, r * 0.3, h - 0.002 - r * 0.045);
  },
  puck: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    turned(b, [[0, 0], [r * 0.82, 0], [r, h * 0.4], [r * 0.93, h * 0.85], [r * 0.75, h], [0, h]], 0, 0, 0, f, 36);
    ringLight(b, r * 0.35, h);
  },
  // an upright rounded one, a stereo pair behind its cloth
  pod: (b, w, d, h, f) => {
    soft(b, w, h - 0.006, d, 0, 0.006, 0, f, Math.min(w, d) * 0.45);
    soft(b, w * 0.8, 0.012, d * 0.8, 0, 0, 0, rubber(), 0.005);
    soft(b, w * 0.4, 0.004, d * 0.3, 0, h - 0.002, 0, dark(), 0.002);
  },
  portable: (b, w, d, h, f) => {
    const r = Math.min(h * 0.45, d / 2);
    xcyl(b, r, w * 0.86, 0, h - r - 0.004, 0, f, 28);
    for (const s of [-1, 1]) {
      xcyl(b, r * 1.02, w * 0.05, s * w * 0.45, h - r - 0.004, 0, dark(), 28);
      xcyl(b, r * 0.7, 0.006, s * (w / 2 - 0.012), h - r - 0.004, 0, steel(), 24);
      box(b, 0.03, 0.02, d * 0.6, s * w * 0.3, 0, 0, rubber());
    }
    for (let i = 0; i < 4; i++) cyl(b, 0.008, 0.008, 0.004, (i - 1.5) * 0.03, h - 0.007, 0, dark(), 10);
  },
};
const ringLight = (b: Builder, r: number, y: number) => b.batch(new THREE.TorusGeometry(r, 0.0025, 5, 28).rotateX(Math.PI / 2), ledMat("#3f8fe0"), matrix(0, y, 0));

const WALL_DISPLAY: Record<string, Build> = {
  tablet: (b, w, d, h, f) => {
    soft(b, w, h, Math.min(d, 0.025), 0, 0, back(d) + Math.min(d, 0.025) / 2, f, 0.008);
    b.box(w - 0.02, h - 0.02, 0.002, 0, 0.01, back(d) + Math.min(d, 0.025) + 0.0005, screenMat());
  },
  // the indoor station of a door phone: its screen, the keys below, a handset beside it
  intercom: (b, w, d, h, f) => {
    const t = Math.min(d, 0.03);
    const z = back(d) + t;
    soft(b, w, h, t, 0, 0, back(d) + t / 2, f, 0.01);
    b.box(w * 0.58, h * 0.5, 0.002, w * 0.16, h * 0.4, z + 0.0005, screenMat());
    for (let i = 0; i < 4; i++) soft(b, w * 0.1, h * 0.1, 0.004, w * (-0.06 + i * 0.145), h * 0.16, z + 0.001, i ? pale() : ledMat(), 0.002);
    soft(b, w * 0.17, h * 0.84, 0.03, -w * 0.36, h * 0.08, z + 0.008, f, 0.012);
    for (const y of [0.2, 0.74]) soft(b, w * 0.18, h * 0.16, 0.034, -w * 0.36, h * y - h * 0.04, z + 0.014, f, 0.012);
  },
};

const MONITOR = (screens: number, wide: boolean): Build => (b, w, d, h) => {
  const black = dark();
  const sw = wide ? w : w / screens;
  const sh = Math.min(h * 0.72, wide ? h : sw * 0.6);
  const y = h - sh;
  for (let i = 0; i < screens; i++) {
    const side = i - (screens - 1) / 2;
    const turn = -side * (screens > 2 ? 0.34 : 0.16);
    const x = side * sw * (screens > 2 ? 0.97 : 1);
    const z = -d * 0.12 + Math.abs(side) * sw * Math.sin(Math.abs(turn)) * 0.5;
    if (wide) {
      // a curved ultrawide: facets along an arc
      for (let k = 0; k < 8; k++) {
        const t = (k - 3.5) / 8;
        const g = b.box(sw / 8 + 0.002, sh - 0.016, 0.004, t * sw, y + 0.008, z + t * t * 0.22 + 0.012, screenMat())!;
        g.rotation.y = -t * 0.44;
        box(b, sw / 8 + 0.003, sh, 0.02, t * sw, y, z + t * t * 0.22, black, 0, -t * 0.44);
      }
    } else {
      box(b, sw - 0.004, sh, 0.022, x, y, z, black, 0, turn);
      const g = b.box(sw - 0.02, sh - 0.018, 0.004, x + Math.sin(turn) * 0.0115, y + 0.009, z + Math.cos(turn) * 0.0115, screenMat())!;
      g.rotation.y = turn;
    }
  }
  if (screens > 1) box(b, w * 0.62, 0.03, 0.03, 0, y + sh / 2, -d * 0.12 - 0.04, black);
  box(b, 0.05, y + sh * 0.6, 0.03, 0, 0, -d * 0.12 - 0.05, black);
  soft(b, 0.26, 0.012, Math.min(d, 0.2), 0, 0, 0, black, 0.005);
};

const printerFrame = (s: Builder, w: number, h: number, d: number, f: M) => {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(s, 0.03, h, 0.03, sx * (w / 2 - 0.015), 0, sz * (d / 2 - 0.015), f);
  box(s, w, 0.09, d, 0, 0, 0, f);
  box(s, w, 0.05, d, 0, h - 0.05, 0, f);
};
/** A print half done on the bed. */
const printed = (s: Builder, y: number) => {
  box(s, 0.24, 0.008, 0.24, 0, y, 0, mat("#4a4d52", { roughness: 0.6 }));
  turned(s, [[0, 0], [0.05, 0], [0.035, 0.03], [0.05, 0.07], [0.02, 0.08], [0, 0.08]], 0, y + 0.008, 0, mat("#ee8a3c", { roughness: 0.6 }), 24);
};
const PRINTER: Record<string, Build> = {
  enclosed: drawn([0.42, 0.42, 0.48], (s, f) => {
    printerFrame(s, 0.4, 0.46, 0.4, f);
    printed(s, 0.16);
    xcyl(s, 0.006, 0.36, 0, 0.36, 0, steel());
    soft(s, 0.06, 0.09, 0.07, 0.03, 0.27, 0, dark(), 0.01);
    for (const sx of [-1, 1]) box(s, 0.004, 0.3, 0.34, sx * 0.198, 0.1, 0, clear());
    box(s, 0.34, 0.31, 0.004, 0, 0.095, 0.2, clear());
    box(s, 0.34, 0.31, 0.006, 0, 0.095, -0.197, f);
    s.box(0.1, 0.05, 0.004, 0.1, 0.02, 0.202, screenMat());
    box(s, 0.02, 0.09, 0.02, 0.15, 0.2, 0.21, steel());
  }),
  // enclosed, a box with four spools on top
  multicolour: (b, w, d, h, f, c, a, ac) => {
    const top = h * 0.32;
    PRINTER.enclosed(b, w, d, h - top, f, c, a, ac);
    soft(b, w * 0.9, top * 0.45, d * 0.7, 0, h - top, 0, dark(), 0.02);
    soft(b, w * 0.9, top * 0.55, d * 0.7, 0, h - top * 0.58, 0, clear(), 0.05);
    for (let i = 0; i < 4; i++) xcyl(b, top * 0.42, w * 0.13, (i - 1.5) * w * 0.2, h - top * 0.52, 0, mat(TOYS[i]), 22);
  },
  resin: drawn([0.3, 0.3, 0.5], (s, f) => {
    soft(s, 0.28, 0.17, 0.28, 0, 0, 0, f, 0.02);
    box(s, 0.23, 0.31, 0.23, 0, 0.17, 0, mat("#d8712a", { transparent: true, opacity: 0.45, roughness: 0.1 }));
    box(s, 0.24, 0.012, 0.24, 0, 0.48, 0, mat("#b85a1c"));
    box(s, 0.04, 0.27, 0.03, 0, 0.17, -0.09, steel());
    box(s, 0.13, 0.02, 0.09, 0, 0.32, 0, dark());
    s.box(0.09, 0.05, 0.004, 0, 0.06, 0.141, screenMat());
  }),
};

const simRig: Build = drawn([0.75, 1.6, 1.3], (s, f, a) => {
  // an aluminium frame, a bucket seat, the wheel, pedals and a screen in front
  const alu = steel();
  for (const sx of [-1, 1]) box(s, 0.04, 0.08, 1.5, sx * 0.25, 0.02, 0, alu);
  for (const z of [-0.7, -0.1, 0.35]) box(s, 0.54, 0.06, 0.04, 0, 0.03, z, alu);
  // the driver looks to the back (-z), where the screen stands
  soft(s, 0.46, 0.1, 0.46, 0, 0.3, 0.32, f, 0.04, 0.12);
  soft(s, 0.46, 0.72, 0.1, 0, 0.36, 0.6, f, 0.05, 0.22);
  soft(s, 0.28, 0.2, 0.09, 0, 1.0, 0.72, f, 0.04, 0.22);
  for (const sx of [-1, 1]) {
    soft(s, 0.07, 0.5, 0.16, sx * 0.21, 0.42, 0.55, a, 0.03, 0.22);
    soft(s, 0.07, 0.12, 0.4, sx * 0.22, 0.34, 0.32, a, 0.03, 0.12);
    box(s, 0.04, 0.24, 0.3, sx * 0.17, 0.08, 0.35, dark());
    rod(s, [sx * 0.25, 0.08, -0.12], [sx * 0.25, 0.72, -0.18], 0.022, alu);
  }
  box(s, 0.56, 0.05, 0.16, 0, 0.7, -0.18, alu);
  soft(s, 0.16, 0.14, 0.2, 0, 0.74, -0.16, dark(), 0.02);
  s.batch(new THREE.TorusGeometry(0.14, 0.016, 8, 30).rotateX(-0.35), dark(), matrix(0, 0.82, 0.01));
  box(s, 0.24, 0.05, 0.02, 0, 0.795, 0.005, dark(), -0.35);
  for (const x of [-0.12, 0, 0.12]) box(s, 0.06, 0.16, 0.015, x, 0.12, -0.55, alu, 0.5);
  box(s, 0.06, 0.6, 0.06, 0, 0.1, -0.72, dark());
  s.box(0.74, 0.42, 0.03, 0, 0.84, -0.74, dark(), 0.01);
  s.box(0.71, 0.39, 0.004, 0, 0.855, -0.723, screenMat());
});

const SERVERS: Record<string, Build> = {
  mini_pc: drawn([0.13, 0.13, 0.05], (s, f) => {
    soft(s, 0.13, 0.045, 0.13, 0, 0.004, 0, f, 0.012);
    for (const x of [-0.035, -0.015]) box(s, 0.012, 0.006, 0.002, x, 0.022, 0.065, dark());
    box(s, 0.002, 0.012, 0.09, 0.0655, 0.018, 0, dark());
    zcyl(s, 0.004, 0.002, 0.045, 0.026, 0.066, ledMat(), 10);
    box(s, 0.1, 0.005, 0.1, 0, 0, 0, rubber());
  }),
  // a small board computer in its open case, stacked
  board: drawn([0.1, 0.08, 0.14], (s, f) => {
    for (let i = 0; i < 4; i++) {
      const y = 0.008 + i * 0.033;
      box(s, 0.09, 0.002, 0.06, 0, y, 0, mat("#2f7a4a", { roughness: 0.6 }));
      box(s, 0.016, 0.006, 0.016, -0.01, y + 0.002, 0, steel());
      for (const z of [-0.018, 0, 0.018]) box(s, 0.02, 0.014, 0.014, 0.036, y + 0.002, z, steel());
      s.box(0.004, 0.003, 0.002, -0.036, y + 0.002, 0.029, ledMat());
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(s, 0.003, 0.003, 0.14, sx * 0.041, 0, sz * 0.026, f, 8);
  }),
  // it bridges power cuts
  ups: drawn([0.13, 0.32, 0.28], (s, f) => {
    soft(s, 0.12, 0.28, 0.32, 0, 0, 0, f, 0.012);
    s.box(0.07, 0.04, 0.003, 0, 0.2, 0.161, screenMat());
    zcyl(s, 0.011, 0.004, 0, 0.165, 0.161, steel(), 16);
    for (let i = 0; i < 6; i++) box(s, 0.08, 0.004, 0.003, 0, 0.04 + i * 0.012, 0.16, dark());
  }),
  // a radio stick on its cable: Zigbee, Thread or Z-Wave
  stick: drawn([0.12, 0.06, 0.11], (s, f) => {
    soft(s, 0.018, 0.055, 0.01, 0.03, 0.012, 0, f, 0.004);
    rod(s, [0.03, 0.065, 0], [0.03, 0.108, 0], 0.004, dark());
    soft(s, 0.03, 0.014, 0.02, 0.03, 0, 0, dark(), 0.004);
    pipe(s, [[0.018, 0.006, 0], [-0.01, 0.004, 0.02], [-0.035, 0.004, -0.01], [-0.058, 0.004, 0]], 0.0025, dark());
    zcyl(s, 0.002, 0.002, 0.03, 0.05, 0.0055, ledMat(), 8);
  }),
};

const serverRack: Build = (b, w, d, h, f) => {
  const zf = d / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.04, h - 0.04, 0.04, sx * (w / 2 - 0.02), 0.04, sz * (d / 2 - 0.02), f);
  for (const y of [0.04, h - 0.03]) box(b, w, 0.03, d, 0, y, 0, f);
  for (const sx of [-1, 1]) box(b, 0.006, h - 0.1, d - 0.06, sx * (w / 2 - 0.004), 0.06, 0, f);
  box(b, w - 0.06, h - 0.1, 0.006, 0, 0.06, back(d) + 0.01, f);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(b, 0.02, 0.025, 0.04, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), rubber(), 10);
  // units from the bottom: a battery, servers, disks, switches and patch panels at the top
  const U = 0.0445;
  const rows = Math.floor((h - 0.14) / U);
  const uw = w - 0.12;
  const kinds: [number, string][] = [[3, "ups"], [2, "server"], [2, "server"], [4, "disks"], [1, "server"], [1, "server"], [0, ""], [1, "switch"], [1, "patch"], [1, "switch"], [1, "patch"]];
  let u = 0;
  for (let i = 0; u < rows; i++) {
    const [n, kind] = kinds[i % kinds.length];
    if (u + (n || 2) > rows) break;
    const y = 0.075 + u * U;
    u += n || 2;
    if (!n) continue;
    const uh = n * U - 0.004;
    box(b, uw, uh, d * 0.7, 0, y, zf - 0.05 - d * 0.35, kind === "patch" ? steel() : dark());
    const z = zf - 0.05;
    if (kind === "disks") for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      box(b, uw / 5 - 0.01, uh / 3 - 0.006, 0.006, -uw / 2 + (uw * (c + 0.5)) / 5, y + (uh * r) / 3 + 0.003, z, steel());
      b.batch(new THREE.BoxGeometry(0.006, 0.006, 0.003), ledMat(), matrix(-uw / 2 + (uw * (c + 0.12)) / 5, y + (uh * (r + 0.5)) / 3, z + 0.005));
    }
    else if (kind === "switch" || kind === "patch") for (let c = 0; c < 16; c++) {
      box(b, 0.014, 0.012, 0.003, -uw / 2 + 0.05 + c * ((uw - 0.09) / 15), y + 0.01, z, rubber());
      if (kind === "switch" && c % 3) b.batch(new THREE.BoxGeometry(0.005, 0.004, 0.003), ledMat(c % 4 ? "#3fd27a" : "#f2a53a"), matrix(-uw / 2 + 0.05 + c * ((uw - 0.09) / 15), y + 0.029, z + 0.001));
    }
    else {
      for (let c = 0; c < 14; c++) box(b, 0.012, uh * 0.6, 0.003, -uw * 0.4 + c * uw * 0.045, y + uh * 0.2, z, rubber());
      b.batch(new THREE.BoxGeometry(0.012, 0.006, 0.003), ledMat(kind === "ups" ? "#3f8fe0" : undefined), matrix(uw * 0.4, y + uh * 0.5, z + 0.001));
    }
  }
  box(b, w - 0.08, h - 0.11, 0.004, 0, 0.07, zf - 0.004, mat("#6a7680", { transparent: true, opacity: 0.18, roughness: 0.1 }));
  box(b, 0.015, 0.12, 0.02, w / 2 - 0.05, h * 0.48, zf + 0.004, steel());
};

// ----- sensors, switches and power -----

const presence: Build = (b, w, d, h, f) => {
  // a flat round radar sensor on its foot
  const s = Math.min(w / 0.07, h / 0.09);
  const z = back(d) + d * 0.55;
  zcyl(b, 0.034 * s, d * 0.4, 0, h * 0.55, z, f, 28);
  zcyl(b, 0.02 * s, 0.002, 0, h * 0.55, z + d * 0.2, dark(), 24);
  b.batch(new THREE.CylinderGeometry(0.003 * s, 0.003 * s, 0.003, 8).rotateX(Math.PI / 2), ledMat("#3f8fe0"), matrix(0, h * 0.55, z + d * 0.2 + 0.001));
  box(b, 0.02 * s, h * 0.2, d * 0.4, 0, 0, z - d * 0.1, f);
  soft(b, 0.045 * s, 0.006, d * 0.8, 0, 0, 0, f, 0.003);
};

const camDome: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  cyl(b, r, r * 0.94, h * 0.42, 0, h * 0.58, 0, f, 28);
  b.batch(new THREE.SphereGeometry(r * 0.78, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, (h * 0.58) / (r * 0.78), 1), mat("#23262a", { roughness: 0.08, metalness: 0.3, side: THREE.DoubleSide }), matrix(0, h * 0.58, 0));
  zcyl(b, r * 0.24, r * 0.3, 0, h * 0.34, r * 0.42, mat("#4a6a8a", { roughness: 0.1 }));
};
const camPanTilt: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  turned(b, [[0, 0], [r * 0.8, 0], [r * 0.85, h * 0.14], [r * 0.7, h * 0.3], [0, h * 0.3]], 0, 0, 0, f);
  b.batch(new THREE.SphereGeometry(r * 0.92, 26, 16).scale(1, (h * 0.72) / (r * 1.84), 1), f, matrix(0, h * 0.64, 0));
  zcyl(b, r * 0.52, 0.01, 0, h * 0.66, r * 0.8, dark(), 26);
  zcyl(b, r * 0.22, 0.005, 0, h * 0.68, r * 0.8 + 0.007, mat("#4a6a8a", { roughness: 0.1 }));
  b.batch(new THREE.SphereGeometry(0.003, 8, 6), ledMat(), matrix(0, h * 0.53, r * 0.8 + 0.006));
};

const powerStrip: Build = (b, w, d, h, f) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.008);
  const n = Math.max(2, Math.round((w - 0.06) / 0.055));
  const step = (w - 0.07) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.02 + step * (i + 0.5);
    cyl(b, Math.min(step, d) * 0.4, Math.min(step, d) * 0.4, 0.002, x, h - 0.001, 0, mat("#d4d6d8"), 20);
    for (const s of [-1, 1]) cyl(b, 0.0028, 0.0028, 0.002, x, h + 0.0005, s * 0.0095, dark(), 8);
  }
  b.batch(new THREE.BoxGeometry(0.02, 0.006, d * 0.5), ledMat("#e0632f"), matrix(w / 2 - 0.022, h, 0));
  pipe(b, [[-w / 2, h * 0.4, 0], [-w / 2 - 0.03, 0.006, 0.01], [-w / 2 - 0.06, 0.005, -0.03]], 0.0035, f);
};

const radiatorHead: Build = drawn([0.055, 0.09, 0.055], (s, f) => {
  // a smart thermostat for a radiator: screwed onto its valve, a ring to turn, the display in front
  zcyl(s, 0.014, 0.02, 0, 0.0275, -0.035, steel());
  zcyl(s, 0.025, 0.058, 0, 0.0275, 0.0, f, 28);
  zcyl(s, 0.0275, 0.018, 0, 0.0275, 0.03, f, 28);
  zcyl(s, 0.022, 0.003, 0, 0.0275, 0.04, mat("#101214", { roughness: 0.2 }), 28);
  for (const x of [-0.006, 0.006]) box(s, 0.006, 0.012, 0.001, x, 0.0215, 0.0418, screen("#f0f4f6"));
});

const electricMeter: Build = drawn([0.18, 0.08, 0.26], (s, f) => {
  soft(s, 0.18, 0.26, 0.05, 0, 0, -0.012, f, 0.012);
  soft(s, 0.15, 0.13, 0.03, 0, 0.11, 0.018, pale(), 0.008);
  box(s, 0.11, 0.035, 0.002, 0, 0.18, 0.034, mat("#b9c7a8", { roughness: 0.3 }));
  for (let i = 0; i < 6; i++) box(s, 0.008, 0.02, 0.001, -0.04 + i * 0.016, 0.187, 0.0355, dark());
  // the reading head on it, held by a magnet
  zcyl(s, 0.017, 0.016, 0.035, 0.145, 0.04, dark());
  s.batch(new THREE.SphereGeometry(0.0025, 8, 6), ledMat("#e04a3a"), matrix(0.035, 0.145, 0.049));
  box(s, 0.14, 0.06, 0.02, 0, 0.02, 0.018, dark());
  for (let i = 0; i < 5; i++) pipe(s, [[-0.05 + i * 0.025, 0.02, 0.012], [-0.05 + i * 0.025, 0.004, 0.012]], 0.004, mat(["#6b4a35", "#26282b", "#8d9299", "#3f78b5", "#7fa03c"][i]));
});

/** A charging station on its own post. */
const chargingPillar: Build = (b, w, d, h, f, _c, a) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.02);
  soft(b, w + 0.08, 0.02, d + 0.08, 0, 0, 0, dark(), 0.006);
  b.box(w * 0.7, h * 0.13, 0.004, 0, h * 0.8, d / 2 + 0.001, screenMat());
  b.batch(new THREE.BoxGeometry(w * 0.7, 0.014, 0.004), ledMat(), matrix(0, h * 0.77, d / 2 + 0.002));
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 + 0.012);
    zcyl(b, 0.035, 0.05, sx * w * 0.24, h * 0.62, d / 2 + 0.012, dark());
    pipe(b, [[sx * w * 0.24, h * 0.6, d / 2 + 0.03], [sx * w * 0.3, h * 0.3, d / 2 + 0.05], [x, h * 0.22, d * 0.2], [x, h * 0.5, 0]], 0.012, a, 24);
  }
};
/** A wall box with a socket: the car brings its own cable. */
const wallboxSocket: Build = (b, w, d, h, f) => {
  soft(b, w, h, d, 0, 0, 0, f, 0.03);
  zcyl(b, w * 0.27, 0.02, 0, h * 0.34, d / 2 + 0.004, dark(), 28);
  zcyl(b, w * 0.2, 0.004, 0, h * 0.34, d / 2 + 0.015, steel(), 28);
  zcyl(b, w * 0.17, 0.003, 0, h * 0.34, d / 2 + 0.017, rubber(), 28);
  b.batch(new THREE.BoxGeometry(w * 0.5, 0.01, 0.003), ledMat(), matrix(0, h * 0.68, d / 2 + 0.001));
  b.box(w * 0.4, h * 0.12, 0.003, 0, h * 0.76, d / 2, screenMat());
};

// ----- heating, water, air -----

const towerFan: Build = (b, w, d, h, f, _c, a) => {
  const r = Math.min(w, d) / 2;
  turned(b, [[0, 0], [r, 0], [r, 0.02], [r * 0.4, 0.04], [0, 0.04]], 0, 0, 0, a, 32);
  const [bw, bd] = [Math.min(r * 1.1, 0.24), Math.min(r * 1.1, 0.24)];
  soft(b, bw, h - 0.04, bd, 0, 0.04, 0, f, bw * 0.4);
  box(b, bw * 0.62, h * 0.72, 0.004, 0, h * 0.14, bd / 2 - 0.002, dark());
  // the drum behind the slats turns while it runs
  b.spinner(0, h * 0.5, bd * 0.18, "y", 6, () => {
    for (let i = 0; i < 6; i++) b.box(0.004, h * 0.68, bd * 0.16, Math.sin((i * Math.PI) / 3) * bd * 0.16, h * 0.16, bd * 0.18 + Math.cos((i * Math.PI) / 3) * bd * 0.16, steel())!.rotation.y = (i * Math.PI) / 3;
  });
  for (let i = 0; i < Math.round(h / 0.035); i++) box(b, bw * 0.62, 0.004, 0.008, 0, h * 0.14 + (i * h * 0.72) / Math.round(h / 0.035), bd / 2, f);
  zcyl(b, 0.014, 0.004, 0, h * 0.93, bd / 2, ledMat("#3f8fe0"), 16);
};

const heatingPanel: Build = (b, w, d, h, f) => {
  // an infrared panel: a thin plate a little off the wall, all of it warm
  const t = Math.min(0.022, d * 0.6);
  box(b, w * 0.7, h * 0.7, Math.max(0.004, d - t), 0, h * 0.15, back(d) + (d - t) / 2, dark());
  b.box(w, h, t, 0, 0, d / 2 - t / 2, warmMat(f), 0.004);
};

const waterHeaterWall: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  turned(b, [[0, h * 0.06], [r * 0.7, h * 0.06], [r, h * 0.14], [r, h * 0.9], [r * 0.7, h * 0.98], [0, h]], 0, 0, back(d) + r + 0.01, f, 36);
  const z = back(d) + 2 * r + 0.01;
  zcyl(b, r * 0.3, 0.02, 0, h * 0.24, z - 0.012, pale());
  b.box(r * 0.36, 0.03, 0.003, 0, h * 0.23, z + 0.001, screenMat());
  for (const [x, c] of [[-0.08, "#d9443a"], [0.08, "#3f8fe0"]] as const) {
    rod(b, [x, 0, back(d) + r], [x, h * 0.12, back(d) + r], 0.011, copper());
    cyl(b, 0.016, 0.016, 0.014, x, h * 0.03, back(d) + r, mat(c), 12);
  }
  for (const y of [0.3, 0.75]) box(b, w * 0.5, 0.03, 0.03, 0, h * y, back(d) + 0.015, steel());
};

const waterPump: Build = drawn([0.5, 0.35, 0.55], (s, f) => {
  // a domestic waterworks: the pump and its motor on a small pressure tank
  for (const sx of [-1, 1]) box(s, 0.03, 0.05, 0.26, sx * 0.13, 0, 0, dark());
  xcyl(s, 0.12, 0.34, 0, 0.17, 0, f, 28);
  for (const sx of [-1, 1]) ball(s, 0.12, sx * 0.17, 0.17, 0, f, 0.45, 1, 1, 24);
  box(s, 0.24, 0.03, 0.14, -0.02, 0.29, 0, dark());
  xcyl(s, 0.075, 0.24, -0.06, 0.39, 0, mat("#3a5f8a", { roughness: 0.5 }), 24);
  for (let i = 0; i < 9; i++) wheelRing(s, 0.076, 0.003, -0.15 + i * 0.022, 0.39, 0, dark(), 20);
  xcyl(s, 0.085, 0.09, 0.1, 0.39, 0, steel(), 24);
  soft(s, 0.12, 0.06, 0.09, -0.06, 0.46, 0, dark(), 0.01);
  cyl(s, 0.02, 0.02, 0.09, 0.1, 0.46, 0, copper());
  rod(s, [0.14, 0.39, 0], [0.25, 0.39, 0], 0.02, copper());
  dial(s, 0.03, 0.17, 0.5, 0.02, dark());
});

/** Tanks, by what they hold. */
const TANKS: Record<string, Build> = {
  oil: (b, w, d, h, f) => {
    // blow-moulded plastic tanks in steel hoops, as many as fit side by side
    const n = Math.max(1, Math.round(w / 0.75));
    const tw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + tw * (i + 0.5);
      soft(b, tw - 0.04, h * 0.92, d - 0.02, x, 0.02, 0, f, 0.09);
      for (const t of [0.22, 0.5, 0.78]) soft(b, tw - 0.025, 0.035, d, x, h * t, 0, steel(), 0.01);
      cyl(b, 0.05, 0.05, 0.05, x, h * 0.93, d * 0.2, dark());
      cyl(b, 0.02, 0.02, h * 0.06, x, h * 0.93, -d * 0.15, steel());
    }
    rod(b, [-w / 2 + tw * 0.5, h * 0.985, -d * 0.15], [w / 2 - tw * 0.5, h * 0.985, -d * 0.15], 0.012, copper());
  },
  water: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    const m = Math.max(3, Math.round(h / 0.22));
    const line: [number, number][] = [[0, 0], [r * 0.94, 0]];
    for (let i = 0; i < m; i++) for (const [t, q] of [[0.1, 1], [0.8, 1], [0.95, 0.95]]) line.push([r * q, h * 0.84 * ((i + t) / m)]);
    line.push([r * 0.9, h * 0.86], [r * 0.32, h * 0.95], [r * 0.32, h], [0, h]);
    turned(b, line, 0, 0, 0, f, 36);
    zcyl(b, 0.025, 0.08, 0, 0.1, r + 0.02, dark());
    b.box(0.03, 0.03, 0.03, 0, 0.12, r + 0.05, mat("#d9443a"), 0.01);
  },
  // rain water: a flat tank against the wall, a down pipe into it
  rain: (b, w, d, h, f) => {
    soft(b, w, h * 0.95, d, 0, 0, 0, f, 0.06);
    const n = Math.max(3, Math.round(w / 0.18));
    for (let i = 0; i < n; i++) soft(b, (w / n) * 0.55, h * 0.8, 0.03, -w / 2 + ((i + 0.5) * w) / n, h * 0.07, d / 2, f, 0.014);
    cyl(b, 0.09, 0.09, 0.04, w * 0.25, h * 0.94, 0, dark());
    pipe(b, [[w * 0.42, h, -d * 0.4], [w * 0.42, h * 0.98, -d * 0.2]], 0.035, steel());
    zcyl(b, 0.016, 0.06, -w * 0.3, 0.12, d / 2 + 0.03, mat(C.chrome, { metalness: 0.7, roughness: 0.3 }));
  },
  // liquid gas: a lying cylinder on feet, a dome over its valves
  gas: (b, w, d, h, f) => {
    const r = Math.min(d / 2, h * 0.42);
    const y = h * 0.9 - r;
    xcyl(b, r, w - 1.1 * r, 0, y, 0, f, 32);
    for (const s of [-1, 1]) {
      ball(b, r, s * (w / 2 - 0.55 * r), y, 0, f, 0.55, 1, 1, 28);
      box(b, 0.12, y - r * 0.7, d * 0.6, s * w * 0.28, 0, 0, mat("#a8a59f", { roughness: 0.95 }));
    }
    cyl(b, r * 0.34, r * 0.36, h * 0.12, 0, h * 0.88, 0, f, 24);
  },
  // the red vessel that takes up the water as it warms
  expansion: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    turned(b, [[0, h * 0.12], [r * 0.6, h * 0.14], [r, h * 0.3], [r, h * 0.78], [r * 0.6, h * 0.92], [0, h * 0.95]], 0, 0, 0, f, 32);
    flatRing(b, r, 0.008, 0, h * 0.54, 0, f, 32);
    cyl(b, 0.014, 0.014, h * 0.06, 0, h * 0.94, 0, copper());
    for (let i = 0; i < 3; i++) rod(b, [Math.cos(i * 2.1) * r * 0.75, 0, Math.sin(i * 2.1) * r * 0.75], [Math.cos(i * 2.1) * r * 0.8, h * 0.26, Math.sin(i * 2.1) * r * 0.8], 0.014, dark());
  },
};

const exhaustFan: Build = (b, w, d, h, f) => {
  const zb = back(d);
  const r = Math.min(w, h) * 0.4;
  soft(b, w, h, d * 0.5, 0, 0, zb + d * 0.25, f, 0.012);
  zcyl(b, r * 1.08, 0.004, 0, h / 2, zb + d * 0.5, dark(), 32);
  b.spinner(0, h / 2, zb + d * 0.5 + 0.004, "z", 5, () => {
    for (let i = 0; i < 5; i++) {
      const g = b.add(new THREE.BoxGeometry(r * 0.42, r * 0.8, 0.003).translate(0, r * 0.52, 0).rotateY(0.35), steel(), 0, h / 2, zb + d * 0.5 + 0.004);
      g.rotation.z = (i * Math.PI * 2) / 5;
    }
    b.add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.012, 18).rotateX(Math.PI / 2), dark(), 0, h / 2, zb + d * 0.5 + 0.006);
  });
  for (const t of [0.35, 0.68, 1]) ring(b, r * t * 1.08, 0.0035, 0, h / 2, d / 2 - 0.004, f, 32);
  for (let i = 0; i < 8; i++) rod(b, [0, h / 2, d / 2 - 0.004], [Math.cos((i * Math.PI) / 4) * r * 1.08, h / 2 + Math.sin((i * Math.PI) / 4) * r * 1.08, d / 2 - 0.004], 0.0025, f, 5);
  ring(b, r * 1.12, d * 0.16, 0, h / 2, d / 2 - d * 0.3, f, 32);
};

// ----- workshop and storage -----

const locker: Build = (b, w, d, h, f) => {
  const n = Math.max(1, Math.round(w / 0.35));
  const cw = w / n;
  box(b, w, h - 0.08, d - 0.02, 0, 0.08, -0.01, f);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.03, 0.08, 0.03, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.05), dark());
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5);
    soft(b, cw - 0.012, h - 0.1, 0.016, x, 0.09, d / 2 - 0.004, f, 0.004);
    for (const y0 of [0.16, h - 0.28]) for (let k = 0; k < 5; k++) box(b, cw * 0.45, 0.007, 0.003, x, y0 + k * 0.022, d / 2 + 0.004, dark());
    soft(b, 0.022, 0.09, 0.016, x + cw * 0.36, h * 0.5, d / 2 + 0.01, steel(), 0.005);
    box(b, cw * 0.3, 0.03, 0.002, x, h * 0.78, d / 2 + 0.004, pale());
  }
};

const storageBoxes: Build = (b, w, d, h, f) => {
  const cols = Math.max(1, Math.round(w / 0.42));
  const rows = Math.max(1, Math.round(h / 0.32));
  const [cw, rh] = [w / cols, h / rows];
  const lid = mat("#4a4d52");
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = -w / 2 + cw * (c + 0.5);
    const y = r * rh;
    soft(b, cw - 0.05, rh - 0.03, d - 0.04, x, y, 0, f, 0.02);
    soft(b, cw - 0.02, 0.04, d - 0.01, x, y + rh - 0.045, 0, lid, 0.012);
    for (const sx of [-1, 1]) soft(b, 0.014, 0.07, 0.09, x + sx * (cw / 2 - 0.018), y + rh - 0.1, 0, lid, 0.004);
    box(b, cw * 0.3, rh * 0.24, 0.002, x, y + rh * 0.35, d / 2 - 0.018, pale());
  }
};

const wheelAt = (s: Builder, r: number, t: number, x: number, z: number) => {
  xcyl(s, r, t, x, r, z, rubber(), 22);
  xcyl(s, r * 0.55, t + 0.006, x, r, z, steel(), 16);
};
/** Machines for the workshop, the garage and the garden. */
const MACHINES: Record<string, Build> = {
  drill_press: drawn([0.4, 0.6, 1.0], (s, f) => {
    soft(s, 0.3, 0.05, 0.5, 0, 0, 0, mat("#4a4d52"), 0.01);
    cyl(s, 0.035, 0.035, 0.85, 0, 0.05, -0.16, steel());
    box(s, 0.26, 0.03, 0.26, 0, 0.36, 0.06, mat("#4a4d52"));
    soft(s, 0.2, 0.26, 0.5, 0, 0.72, -0.02, f, 0.04);
    soft(s, 0.22, 0.07, 0.56, 0, 0.93, -0.02, dark(), 0.02);
    cyl(s, 0.035, 0.03, 0.1, 0, 0.63, 0.1, steel());
    cyl(s, 0.02, 0.012, 0.06, 0, 0.57, 0.1, dark());
    cyl(s, 0.004, 0.003, 0.09, 0, 0.48, 0.1, steel(), 8);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + 0.4;
      const end: [number, number, number] = [0.16, 0.8 + Math.sin(a) * 0.15, 0.06 + Math.cos(a) * 0.15];
      rod(s, [0.12, 0.8, 0.06], end, 0.006, steel());
      ball(s, 0.016, ...end, rubber());
    }
    zcyl(s, 0.014, 0.01, -0.05, 0.8, 0.236, mat("#d9443a"));
    zcyl(s, 0.014, 0.01, 0.0, 0.8, 0.236, mat("#5fae6a"));
  }),
  table_saw: drawn([1.1, 0.75, 0.95], (s, f) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(s, [sx * 0.28, 0, sz * 0.3], [sx * 0.24, 0.6, sz * 0.24], 0.018, steel());
    soft(s, 0.56, 0.26, 0.56, 0, 0.58, 0, f, 0.03);
    box(s, 1.1, 0.03, 0.7, 0, 0.83, 0, steel());
    box(s, 0.012, 0.002, 0.42, 0, 0.861, 0, dark());
    s.batch(new THREE.CylinderGeometry(0.13, 0.13, 0.004, 36, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), steel(), matrix(0, 0.862, 0.02));
    box(s, 0.03, 0.05, 0.72, 0.28, 0.86, 0, mat(C.chrome, { metalness: 0.6, roughness: 0.3 }));
    box(s, 0.014, 0.09, 0.22, 0, 0.86, -0.06, mat("#d98a1e", { transparent: true, opacity: 0.55 }));
    zcyl(s, 0.06, 0.02, 0, 0.68, 0.3, dark());
    zcyl(s, 0.016, 0.01, 0.18, 0.72, 0.285, mat("#d9443a"));
  }),
  mitre_saw: drawn([1.3, 0.75, 1.15], (s, f) => {
    // on its stand, the arms out for long boards
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(s, [sx * 0.5, 0, sz * 0.3], [sx * 0.36, 0.72, sz * 0.1], 0.016, f);
    box(s, 1.3, 0.05, 0.08, 0, 0.7, 0, f);
    for (const sx of [-1, 1]) xcyl(s, 0.02, 0.1, sx * 0.6, 0.78, 0, steel());
    cyl(s, 0.17, 0.17, 0.05, 0, 0.75, 0.05, steel(), 28);
    box(s, 0.5, 0.05, 0.26, 0, 0.75, 0, mat("#4a4d52"));
    box(s, 0.5, 0.07, 0.02, 0, 0.8, -0.06, steel());
    rod(s, [0, 0.8, -0.24], [0, 1.02, -0.1], 0.03, f);
    s.batch(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 30, 1, false).rotateZ(Math.PI / 2), f, matrix(0, 1.0, 0.0));
    xcyl(s, 0.125, 0.004, 0.03, 0.98, 0.0, steel(), 36);
    xcyl(s, 0.05, 0.16, -0.09, 1.0, 0, dark());
    pipe(s, [[0, 1.08, 0.06], [0, 1.14, 0.12], [0, 1.08, 0.2], [0, 1.0, 0.16]], 0.016, dark());
  }),
  compressor: drawn([0.75, 0.38, 0.65], (s, f) => {
    xcyl(s, 0.13, 0.52, 0, 0.23, 0, f, 28);
    for (const sx of [-1, 1]) ball(s, 0.13, sx * 0.26, 0.23, 0, f, 0.4, 1, 1, 24);
    wheelAt(s, 0.09, 0.04, -0.2, 0.15);
    wheelAt(s, 0.09, 0.04, -0.2, -0.15);
    box(s, 0.03, 0.13, 0.2, 0.2, 0, 0, dark());
    box(s, 0.42, 0.02, 0.16, 0, 0.355, 0, dark());
    soft(s, 0.17, 0.13, 0.15, -0.1, 0.37, 0, dark(), 0.03);
    soft(s, 0.12, 0.2, 0.13, 0.09, 0.37, 0, steel(), 0.01);
    for (let i = 0; i < 6; i++) box(s, 0.135, 0.005, 0.145, 0.09, 0.42 + i * 0.024, 0, steel());
    pipe(s, [[0.09, 0.56, 0.05], [0.2, 0.55, 0.06], [0.22, 0.4, 0.05], [0.2, 0.34, 0.03]], 0.008, copper());
    dial(s, 0.025, 0.24, 0.42, 0.08, dark());
    pipe(s, [[0.26, 0.34, 0.1], [0.34, 0.5, 0.1], [0.34, 0.5, -0.1], [0.26, 0.34, -0.1]], 0.012, rubber());
  }),
  welder: drawn([0.35, 0.7, 0.8], (s, f) => {
    wheelAt(s, 0.09, 0.035, -0.15, -0.24);
    wheelAt(s, 0.09, 0.035, 0.15, -0.24);
    for (const sx of [-1, 1]) wheelAt(s, 0.04, 0.025, sx * 0.12, 0.24);
    box(s, 0.3, 0.02, 0.62, 0, 0.11, 0, dark());
    soft(s, 0.26, 0.4, 0.42, 0, 0.14, 0.09, f, 0.02);
    box(s, 0.2, 0.12, 0.004, 0, 0.38, 0.301, dark());
    zcyl(s, 0.02, 0.012, -0.04, 0.44, 0.305, steel());
    zcyl(s, 0.02, 0.012, 0.04, 0.44, 0.305, steel());
    // the gas bottle behind
    turned(s, [[0, 0], [0.07, 0], [0.07, 0.52], [0.03, 0.6], [0.02, 0.64], [0, 0.64]], 0, 0.13, -0.22, mat("#5d6a72", { roughness: 0.4 }));
    cyl(s, 0.03, 0.03, 0.03, 0, 0.77, -0.22, mat("#5fae6a"));
    pipe(s, [[0.08, 0.2, 0.3], [0.15, 0.12, 0.32], [0.17, 0.3, 0.2], [0.15, 0.5, 0.1], [0.1, 0.56, 0.12]], 0.011, rubber(), 26);
    rod(s, [-0.12, 0.58, 0.28], [0.12, 0.58, 0.28], 0.012, steel());
  }),
  // a workshop vacuum
  vacuum: drawn([0.42, 0.42, 0.62], (s, f) => {
    for (let i = 0; i < 4; i++) ball(s, 0.032, Math.cos(i * 1.57 + 0.78) * 0.17, 0.032, Math.sin(i * 1.57 + 0.78) * 0.17, rubber());
    turned(s, [[0, 0.05], [0.16, 0.05], [0.18, 0.08], [0.18, 0.36], [0, 0.36]], 0, 0, 0, steel(), 32);
    flatRing(s, 0.182, 0.008, 0, 0.36, 0, dark(), 32);
    turned(s, [[0, 0.36], [0.18, 0.36], [0.17, 0.48], [0.1, 0.55], [0, 0.55]], 0, 0, 0, f, 32);
    pipe(s, [[-0.08, 0.53, 0], [-0.07, 0.6, 0], [0.07, 0.6, 0], [0.08, 0.53, 0]], 0.012, dark());
    zcyl(s, 0.03, 0.04, 0, 0.26, 0.18, dark());
    pipe(s, [[0, 0.26, 0.19], [0.1, 0.2, 0.2], [0.2, 0.34, 0.06], [0.16, 0.5, -0.12], [-0.04, 0.42, -0.2], [-0.19, 0.3, -0.05]], 0.02, dark(), 40);
  }),
  pressure_washer: drawn([0.38, 0.4, 0.9], (s, f) => {
    for (const sx of [-1, 1]) wheelAt(s, 0.11, 0.045, sx * 0.15, -0.08);
    soft(s, 0.25, 0.5, 0.24, 0, 0.06, 0, f, 0.05);
    soft(s, 0.26, 0.12, 0.25, 0, 0.14, 0, dark(), 0.03);
    pipe(s, [[-0.11, 0.4, -0.1], [-0.11, 0.86, -0.13], [0.11, 0.86, -0.13], [0.11, 0.4, -0.1]], 0.012, dark(), 24);
    for (let i = 0; i < 4; i++) ring(s, 0.085, 0.009, 0, 0.62, -0.06 + i * 0.022, dark(), 26);
    zcyl(s, 0.024, 0.02, 0, 0.45, 0.125, mat("#d9443a"));
    rod(s, [0.16, 0.12, 0.06], [0.15, 0.82, 0.02], 0.009, steel());
    soft(s, 0.03, 0.12, 0.05, 0.15, 0.62, 0.03, dark(), 0.01);
  }),
  snow_blower: drawn([0.65, 1.3, 1.0], (s, f) => {
    for (const sx of [-1, 1]) wheelAt(s, 0.17, 0.1, sx * 0.2, -0.1);
    soft(s, 0.62, 0.42, 0.24, 0, 0.03, 0.42, f, 0.03);
    box(s, 0.58, 0.36, 0.02, 0, 0.06, 0.54, dark());
    // the auger in its mouth
    for (let i = 0; i < 9; i++) wheelRing(s, 0.13, 0.012, -0.26 + i * 0.065, 0.23, 0.55, mat("#d9443a"), 18);
    soft(s, 0.32, 0.24, 0.36, 0, 0.3, 0.08, dark(), 0.04);
    cyl(s, 0.075, 0.085, 0.34, 0, 0.42, 0.34, f);
    soft(s, 0.14, 0.12, 0.2, 0, 0.72, 0.42, f, 0.03, 0.35);
    for (const sx of [-1, 1]) {
      pipe(s, [[sx * 0.16, 0.3, -0.05], [sx * 0.22, 0.75, -0.38], [sx * 0.24, 0.92, -0.55], [sx * 0.24, 0.94, -0.64]], 0.014, dark());
      rod(s, [sx * 0.24, 0.93, -0.55], [sx * 0.24, 0.94, -0.65], 0.022, rubber());
    }
    box(s, 0.44, 0.03, 0.08, 0, 0.8, -0.42, dark());
  }),
};

const tyres: Build = looks("storage", {
  stack: (b, w, d, h) => {
    const r = Math.min(w, d) / 2;
    const n = Math.max(1, Math.round(h / 0.21));
    const t = h / n;
    for (let i = 0; i < n; i++) tyre(b, r, t, 0, (i + 0.5) * t, 0, false);
  },
  rack: (b, w, d, h, f) => {
    const levels = Math.max(1, Math.round(h / 0.85));
    const z = d / 2 - 0.02;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.035, h, 0.035, sx * (w / 2 - 0.018), 0, sz * z, f);
    for (let i = 0; i < levels; i++) {
      const y = 0.12 + (i * (h - 0.05)) / levels;
      for (const s of [-1, 1]) {
        rod(b, [-w / 2, y, s * d * 0.28], [w / 2, y, s * d * 0.28], 0.016, f);
        rod(b, [s * (w / 2 - 0.018), y, -z], [s * (w / 2 - 0.018), y, z], 0.014, f);
      }
      const r = Math.min(0.32, (h / levels) * 0.42);
      const n = Math.max(1, Math.floor((w - 0.08) / 0.225));
      for (let k = 0; k < n; k++) tyre(b, r, 0.2, -w / 2 + 0.04 + ((k + 0.5) * (w - 0.08)) / n, y + Math.sqrt(Math.max(0.01, (r + 0.016) ** 2 - (d * 0.28) ** 2)), 0, true);
    }
  },
});
/** A wheel: lying, or standing with its axle along x. */
function tyre(b: Builder, r: number, t: number, x: number, y: number, z: number, standing: boolean) {
  const lie = (g: THREE.BufferGeometry) => (standing ? g.rotateZ(Math.PI / 2) : g);
  b.batch(lie(lathe([[r * 0.62, -t * 0.42], [r * 0.9, -t * 0.48], [r, -t * 0.3], [r, t * 0.3], [r * 0.9, t * 0.48], [r * 0.62, t * 0.42], [r * 0.62, -t * 0.42]])), rubber(), matrix(x, y, z));
  b.batch(lie(lathe([[0, -t * 0.1], [r * 0.6, -t * 0.3], [r * 0.64, -t * 0.42], [r * 0.64, t * 0.42], [r * 0.6, t * 0.3], [r * 0.2, t * 0.3], [0, t * 0.1]])), steel(), matrix(x, y, z));
}

const garageOpener: Build = (b, w, d, h, f) => {
  // the rail runs from the door (in front) to the motor at the back
  soft(b, w, h, 0.42, 0, 0, back(d) + 0.21, f, 0.03);
  box(b, w * 0.22, 0.035, d - 0.3, 0, h * 0.62, 0.15, steel());
  box(b, w * 0.4, 0.05, 0.12, 0, h * 0.55, d * 0.2, dark());
  rod(b, [0, h * 0.55, d * 0.22], [0, h * 0.1, d * 0.38], 0.01, steel());
  soft(b, w * 0.6, 0.02, 0.18, 0, -0.004, back(d) + 0.21, lit(), 0.008);
  for (const z of [back(d) + 0.1, back(d) + 0.32]) box(b, 0.02, 0.02, 0.02, 0, h - 0.02, z, steel());
};

const workLight: Build = (b, w, d, h, f) => {
  const r = Math.min(w, d) / 2;
  const top = h - 0.24;
  for (let i = 0; i < 3; i++) rod(b, [Math.cos(i * 2.094 + 0.5) * r, 0.01, Math.sin(i * 2.094 + 0.5) * r], [0, h * 0.42, 0], 0.012, dark());
  rod(b, [0, h * 0.3, 0], [0, top + 0.12, 0], 0.014, steel());
  box(b, w * 0.86, 0.025, 0.025, 0, top + 0.08, 0, dark());
  for (const sx of [-1, 1]) {
    soft(b, w * 0.4, 0.2, 0.06, sx * w * 0.24, top + 0.03, 0.02, f, 0.012, -0.12);
    box(b, w * 0.35, 0.16, 0.004, sx * w * 0.24, top + 0.052, 0.054, lit("#f4f8ff"), -0.12);
  }
};

// ----- sport and music -----

const bar = (s: Builder, y: number, z: number, len: number, plates: number[]) => {
  xcyl(s, 0.014, len, 0, y, z, steel());
  for (const sx of [-1, 1]) plates.forEach((r, i) => xcyl(s, r, 0.03, sx * (len / 2 - 0.08 - i * 0.034), y, z, rubber(), 26));
};
/** Small gear for training at home. */
const GYM_GEAR: Record<string, Build> = {
  ball: (b, w, d, h, f) => {
    ball(b, 0.5, 0, h / 2, 0, f, w, h, d, 32);
    for (const t of [-0.3, -0.1, 0.1, 0.3]) b.batch(new THREE.TorusGeometry(Math.sqrt(0.25 - t * t * 0.25) * 1.002, 0.004, 5, 40).rotateX(Math.PI / 2).scale(w, 1, d), f, matrix(0, h / 2 + t * h * 0.5, 0));
  },
  kettlebells: (b, w, d, h, f) => {
    const n = Math.max(1, Math.round(w / 0.24));
    for (let i = 0; i < n; i++) {
      const k = 1 - 0.13 * i;
      const [x, r] = [-w / 2 + ((i + 0.5) * w) / n, Math.min(d / 2, w / n / 2, h * 0.36) * k];
      ball(b, r, x, r * 0.94, 0, f, 1, 0.94, 1, 24);
      pipe(b, [[x - r * 0.55, r * 1.55, 0], [x - r * 0.62, r * 2.2, 0], [x, r * 2.62, 0], [x + r * 0.62, r * 2.2, 0], [x + r * 0.55, r * 1.55, 0]], r * 0.15, f, 24);
      zcyl(b, r * 0.4, 0.004, x, r * 0.94, r * 0.985, mat(TOYS[i % TOYS.length]));
    }
  },
  // a barbell on the floor and a tree of plates
  weights: drawn([1.5, 0.6, 0.95], (s, f) => {
    bar(s, 0.22, 0.17, 1.5, [0.22, 0.22, 0.16]);
    box(s, 0.5, 0.04, 0.3, 0, 0, -0.14, f);
    box(s, 0.06, 0.92, 0.06, 0, 0.03, -0.14, f);
    for (const [y, r] of [[0.28, 0.2], [0.56, 0.16], [0.82, 0.11]]) for (const sx of [-1, 1]) {
      xcyl(s, 0.014, 0.18, sx * 0.12, y, -0.14, steel());
      for (const k of [0, 1]) xcyl(s, r, 0.03, sx * (0.07 + k * 0.036), y, -0.14, k ? rubber() : mat("#4a4d52"), 26);
    }
  }),
  step: (b, w, d, h, f) => {
    soft(b, w, h * 0.5, d, 0, h * 0.5, 0, f, 0.04);
    box(b, w - 0.12, 0.004, d - 0.08, 0, h - 0.002, 0, dark());
    for (const sx of [-1, 1]) for (const k of [0, 1]) soft(b, w * 0.24, h * 0.26, d * (0.9 - 0.03 * k), sx * w * 0.32, k * h * 0.26, 0, dark(), 0.02);
  },
};

const wallBars: Build = (b, w, d, h, f) => {
  const zb = back(d);
  for (const sx of [-1, 0, 1]) if (sx || w > 1.4) box(b, 0.035, h, Math.min(0.12, d), sx * (w / 2 - 0.018), 0, zb + Math.min(0.12, d) / 2, f);
  const n = Math.max(4, Math.round(h / 0.16));
  for (let i = 0; i < n; i++) {
    const top = i === n - 1;
    b.batch(new THREE.CylinderGeometry(0.018, 0.018, w - 0.03, 14).rotateZ(Math.PI / 2).scale(1, 1.25, 1), f, matrix(0, 0.12 + (i * (h - 0.17)) / (n - 1), top ? d / 2 - 0.02 : zb + 0.07));
  }
  for (const sx of [-1, 1]) box(b, 0.035, 0.1, d, sx * (w / 2 - 0.018), h - 0.1, 0, f);
};

const cableMachine: Build = drawn([1.1, 1.2, 2.1], (s, f, a) => {
  const x = 0.45;
  for (const sx of [-1, 1]) {
    box(s, 0.06, 0.06, 1.1, sx * x, 0, 0, f);
    box(s, 0.06, 2.0, 0.06, sx * x, 0.06, -0.3, f);
    for (const k of [-0.05, 0.05]) rod(s, [sx * 0.24 + k, 0.1, -0.3], [sx * 0.24 + k, 1.9, -0.3], 0.008, steel());
    for (let i = 0; i < 12; i++) box(s, 0.16, 0.035, 0.1, sx * 0.24, 0.1 + i * 0.04, -0.3, dark());
    pipe(s, [[sx * 0.24, 0.6, -0.3], [sx * 0.24, 1.98, -0.28], [sx * x, 1.96, -0.2], [sx * x, 1.3, -0.16]], 0.004, rubber());
    xcyl(s, 0.05, 0.02, sx * x, 1.96, -0.22, a);
    s.batch(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI).rotateZ(Math.PI), rubber(), matrix(sx * x, 1.27, -0.16));
  }
  for (const y of [0.0, 2.04]) box(s, 0.96, 0.06, 0.06, 0, y, -0.3, f);
  pipe(s, [[-0.4, 2.0, -0.1], [-0.2, 2.06, -0.1], [0.2, 2.06, -0.1], [0.4, 2.0, -0.1]], 0.016, dark());
  for (const sx of [-1, 1]) rod(s, [sx * 0.2, 2.07, -0.3], [sx * 0.2, 2.06, -0.1], 0.016, f);
  soft(s, 0.34, 0.07, 0.4, 0, 0.45, 0.25, a, 0.025);
  box(s, 0.07, 0.42, 0.07, 0, 0.04, 0.25, f);
  box(s, 0.06, 0.05, 0.5, 0, 0.02, 0.05, f);
});

const massageChair: Build = drawn([0.8, 1.35, 1.15], (s, f, a) => {
  // shells at both sides, a long back and a raised foot part
  for (const sx of [-1, 1]) {
    soft(s, 0.13, 0.5, 0.86, sx * 0.33, 0.06, -0.12, a, 0.06);
    soft(s, 0.12, 0.14, 0.6, sx * 0.32, 0.54, -0.04, f, 0.05);
  }
  soft(s, 0.52, 0.16, 0.6, 0, 0.32, -0.02, f, 0.06, -0.08);
  soft(s, 0.54, 0.82, 0.2, 0, 0.36, -0.42, f, 0.08, -0.38);
  soft(s, 0.62, 0.7, 0.14, 0, 0.42, -0.52, a, 0.06, -0.38);
  soft(s, 0.32, 0.2, 0.13, 0, 0.92, -0.5, f, 0.05, -0.38);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) ball(s, 0.035, sx * 0.1, 0.5 + i * 0.12, -0.27 - i * 0.05, f, 1, 1, 0.5);
  soft(s, 0.5, 0.14, 0.46, 0, 0.18, 0.42, f, 0.05, 0.42);
  for (const sx of [-1, 0, 1]) soft(s, 0.05, 0.14, 0.44, sx * 0.22, 0.24, 0.44, a, 0.02, 0.42);
  soft(s, 0.5, 0.06, 0.6, 0, 0, -0.1, dark(), 0.02);
  rod(s, [0.38, 0.6, 0.18], [0.38, 0.78, 0.22], 0.01, dark());
  s.box(0.09, 0.13, 0.012, 0.37, 0.78, 0.22, screenMat());
});

const spinBike: Build = drawn([0.55, 1.15, 1.2], (s, f, a) => {
  for (const z of [-0.42, 0.42]) {
    box(s, 0.52, 0.05, 0.07, 0, 0.03, z, dark());
    for (const sx of [-1, 1]) wheelAt(s, 0.03, 0.02, sx * 0.24, z);
  }
  rod(s, [0, 0.08, -0.42], [0, 0.34, 0.06], 0.035, f);
  rod(s, [0, 0.08, 0.42], [0, 0.34, 0.06], 0.035, f);
  // the heavy flywheel in front
  xcyl(s, 0.23, 0.035, 0, 0.33, 0.33, a, 40);
  wheelRing(s, 0.215, 0.02, 0, 0.33, 0.33, steel(), 40);
  rod(s, [0, 0.3, -0.04], [0, 0.88, -0.22], 0.024, f);
  soft(s, 0.15, 0.06, 0.26, 0, 0.88, -0.24, rubber(), 0.025);
  rod(s, [0, 0.32, 0.12], [0, 0.98, 0.3], 0.024, f);
  pipe(s, [[-0.2, 1.02, 0.44], [-0.18, 1.04, 0.3], [0.18, 1.04, 0.3], [0.2, 1.02, 0.44]], 0.014, rubber(), 24);
  s.box(0.36, 0.22, 0.02, 0, 1.0, 0.44, screenMat())!.rotation.set(-0.15, Math.PI, 0);
  xcyl(s, 0.09, 0.03, 0.05, 0.3, 0.02, dark());
  for (const [sx, dy] of [[1, -0.14], [-1, 0.14]]) {
    rod(s, [sx * 0.08, 0.3, 0.02], [sx * 0.1, 0.3 + dy, 0.05], 0.012, steel());
    box(s, 0.08, 0.02, 0.09, sx * 0.15, 0.29 + dy, 0.05, dark());
  }
});
/** A road bike held at its back wheel by a trainer. */
const bikeTrainer: Build = drawn([0.6, 1.7, 1.05], (s, f) => {
  const R = 0.33;
  wheelRing(s, R, 0.012, 0, R, 0.52, rubber(), 40);
  for (let i = 0; i < 12; i++) rod(s, [0, R, 0.52], [0, R + Math.cos(i * 0.524) * R, 0.52 + Math.sin(i * 0.524) * R], 0.0015, steel(), 4);
  soft(s, 0.16, 0.06, 0.22, 0, 0, 0.52, dark(), 0.02);
  // the trainer takes the place of the back wheel
  xcyl(s, 0.2, 0.07, 0, 0.26, -0.44, dark(), 32);
  xcyl(s, 0.14, 0.09, 0, 0.26, -0.44, steel(), 32);
  for (const sx of [-1, 1]) rod(s, [0, 0.12, -0.44], [sx * 0.28, 0.02, -0.6], 0.02, dark());
  box(s, 0.08, 0.04, 0.4, 0, 0.0, -0.4, dark());
  const bb: [number, number, number] = [0, 0.28, 0];
  const seat: [number, number, number] = [0, 0.78, -0.16];
  const head: [number, number, number] = [0, 0.8, 0.36];
  for (const [p, q, r] of [[bb, seat, 0.016], [seat, head, 0.014], [bb, [0, 0.66, 0.4], 0.018], [head, [0, 0.62, 0.42], 0.018], [[0, 0.62, 0.42], [0, R, 0.52], 0.012]] as const) rod(s, [...p], [...q], r, f);
  for (const sx of [-1, 1]) {
    rod(s, [sx * 0.02, 0.28, 0], [sx * 0.05, 0.33, -0.44], 0.008, f);
    rod(s, [sx * 0.02, 0.74, -0.15], [sx * 0.05, 0.33, -0.44], 0.007, f);
    pipe(s, [[0, 0.93, 0.42], [sx * 0.2, 0.93, 0.42], [sx * 0.2, 0.92, 0.52], [sx * 0.2, 0.82, 0.53], [sx * 0.2, 0.79, 0.45]], 0.013, rubber());
    rod(s, [sx * 0.07, 0.28, 0], [sx * 0.08, 0.28 + sx * 0.12, 0.08], 0.01, steel());
    box(s, 0.07, 0.015, 0.05, sx * 0.13, 0.275 + sx * 0.12, 0.08, dark());
  }
  rod(s, [...head], [0, 0.93, 0.42], 0.013, dark());
  rod(s, [...seat], [0, 0.92, -0.2], 0.012, steel());
  soft(s, 0.13, 0.04, 0.26, 0, 0.92, -0.18, rubber(), 0.018);
  xcyl(s, 0.085, 0.006, 0.05, 0.28, 0, dark(), 28);
});
const walkingPad: Build = (b, w, d, h, f) => {
  soft(b, w, Math.min(h, 0.13), d, 0, 0, 0, f, 0.03);
  const t = Math.min(h, 0.13);
  box(b, w - 0.12, 0.004, d - 0.14, 0, t - 0.002, 0.02, rubber());
  b.box(w * 0.4, 0.004, 0.06, 0, t - 0.001, back(d) + 0.045, screenMat());
  for (const sx of [-1, 1]) box(b, 0.01, 0.003, d - 0.2, sx * (w / 2 - 0.045), t, 0.02, steel());
};

const STAGE_GEAR: Record<string, Build> = {
  amplifier: drawn([0.55, 0.28, 0.5], (s, f) => {
    soft(s, 0.55, 0.49, 0.27, 0, 0.01, -0.005, dark(), 0.02);
    box(s, 0.49, 0.32, 0.004, 0, 0.04, 0.131, mat("#6d6456", { roughness: 1 }));
    for (let i = 0; i < 16; i++) box(s, 0.49, 0.002, 0.002, 0, 0.05 + i * 0.02, 0.134, mat("#a39a86"));
    box(s, 0.49, 0.06, 0.006, 0, 0.39, 0.131, f);
    for (let i = 0; i < 7; i++) zcyl(s, 0.011, 0.014, -0.17 + i * 0.05, 0.42, 0.14, rubber(), 14);
    s.batch(new THREE.SphereGeometry(0.006, 8, 6), ledMat("#e04a3a"), matrix(0.21, 0.42, 0.137));
    pipe(s, [[-0.1, 0.495, 0], [-0.08, 0.52, 0], [0.08, 0.52, 0], [0.1, 0.495, 0]], 0.01, rubber());
    for (const sx of [-1, 1]) for (const y of [0, 0.46]) ball(s, 0.022, sx * 0.262, y + 0.02, 0.118, steel(), 1, 1, 1, 8);
  }),
  microphone: drawn([0.55, 0.55, 1.6], (s, f) => {
    for (let i = 0; i < 3; i++) rod(s, [0, 0.12, 0], [Math.cos(i * 2.094) * 0.26, 0.01, Math.sin(i * 2.094) * 0.26], 0.009, f);
    rod(s, [0, 0.08, 0], [0, 1.25, 0], 0.011, f);
    rod(s, [0, 1.2, -0.12], [0, 1.5, 0.2], 0.008, f);
    zcyl(s, 0.014, 0.05, 0, 1.24, 0, dark());
    s.batch(new THREE.CylinderGeometry(0.018, 0.012, 0.16, 16).rotateX(1.9), dark(), matrix(0, 1.54, 0.23));
    ball(s, 0.028, 0, 1.51, 0.31, steel(), 1, 1, 1.1);
    pipe(s, [[0, 1.55, 0.15], [0.03, 1.3, 0.06], [0.02, 0.7, 0.03], [0.05, 0.1, 0.02], [0.2, 0.006, 0.1]], 0.004, rubber(), 30);
  }),
  music_stand: drawn([0.5, 0.45, 1.25], (s, f) => {
    for (let i = 0; i < 3; i++) rod(s, [0, 0.16, 0], [Math.cos(i * 2.094 + 0.5) * 0.23, 0.01, Math.sin(i * 2.094 + 0.5) * 0.21], 0.009, f);
    rod(s, [0, 0.1, 0], [0, 1.0, 0], 0.01, f);
    box(s, 0.48, 0.32, 0.006, 0, 0.91, 0.0, f, -0.35);
    box(s, 0.48, 0.008, 0.05, 0, 0.92, 0.075, f, -0.35);
    for (const sx of [-1, 1]) {
      box(s, 0.21, 0.28, 0.002, sx * 0.107, 0.94, 0.006, pale(), -0.35);
      for (let i = 0; i < 6; i++) box(s, 0.17, 0.006, 0.002, sx * 0.107, 0.97 + i * 0.037, 0.03 - i * 0.0135, dark(), -0.35);
    }
  }),
  mixer: drawn([0.6, 0.45, 0.14], (s, f) => {
    plate(s, [[-0.22, 0], [0.22, 0], [0.22, 0.05], [-0.22, 0.13]], 0.6, 0, 0, 0, dark(), -Math.PI / 2);
    for (const sx of [-1, 1]) plate(s, [[-0.225, 0], [0.225, 0], [0.225, 0.058], [-0.225, 0.14]], 0.014, sx * 0.296, 0, 0, f, -Math.PI / 2);
    const y = (z: number) => 0.09 - (z / 0.44) * 0.08 + 0.002;
    for (let c = 0; c < 12; c++) {
      const x = -0.255 + c * 0.0465;
      for (let r = 0; r < 5; r++) cyl(s, 0.007, 0.008, 0.013, x, y(-0.19 + r * 0.04), -0.19 + r * 0.04, mat(TOYS[r % TOYS.length]), 10);
      box(s, 0.003, 0.002, 0.14, x, y(0.12), 0.12, rubber(), 0.18);
      soft(s, 0.012, 0.014, 0.024, x, y(0.07 + ((c * 5) % 7) * 0.016), 0.07 + ((c * 5) % 7) * 0.016, pale(), 0.004);
      s.batch(new THREE.BoxGeometry(0.006, 0.003, 0.006), ledMat(c % 4 ? "#3fd27a" : "#f2a53a"), matrix(x, y(0.025) + 0.001, 0.025));
    }
  }),
};

/** Electric guitar or bass on its stand, a solid body with horns. */
const electric = (bass: boolean): Build => drawn([0.4, 0.35, bass ? 1.2 : 1.05], (s, f, a) => {
  const H = bass ? 1.2 : 1.05;
  const lean = -0.13;
  for (const sx of [-1, 1]) rod(s, [sx * 0.05, 0.3, -0.08], [sx * 0.18, 0.01, 0.13], 0.009, a);
  rod(s, [0, 0.55, -0.12], [0, 0.01, -0.16], 0.009, a);
  for (const sx of [-1, 1]) rod(s, [sx * 0.1, 0.13, 0.0], [sx * 0.1, 0.12, 0.09], 0.011, rubber());
  const side = [[0.03, 0.4], [0.13, 0.46], [0.16, 0.42], [0.125, 0.34], [0.12, 0.27], [0.165, 0.16], [0.13, 0.04], [0, 0]];
  const pts: [number, number][] = [...side.map(([x, y]) => [x, y] as [number, number]), ...side.slice(0, -1).reverse().map(([x, y], i) => [-x, y - (i > 4 ? 0.035 : 0)] as [number, number])];
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => v(x, y, 0)), true, "centripetal").getPoints(56);
  s.batch(new THREE.ExtrudeGeometry(new THREE.Shape(curve.map((p) => new THREE.Vector2(p.x, p.y))), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 }), f, matrix(0, 0.13, 0.01, lean));
  const at = (y: number, z: number): [number, number] => [0.13 + y * Math.cos(lean) - z * Math.sin(lean), 0.01 + y * Math.sin(lean) + z * Math.cos(lean)];
  const on = (w: number, h: number, d: number, x: number, y: number, z: number, m: M) => {
    const [yy, zz] = at(y + h / 2, z);
    s.batch(new THREE.BoxGeometry(w, h, d), m, matrix(x, yy, zz, lean));
  };
  const neck = H - 0.13 - 0.12;
  on(0.05, neck - 0.3, 0.022, 0, 0.3, 0.036, woodM());
  on(0.046, neck - 0.27, 0.006, 0, 0.3, 0.049, mat("#3a2a20"));
  for (let i = 0; i < 12; i++) on(0.046, 0.002, 0.002, 0, 0.36 + i * (neck - 0.4) * 0.083, 0.053, steel());
  on(0.075, 0.14, 0.016, 0, neck, 0.034, bass ? woodM() : f);
  for (let i = 0; i < (bass ? 4 : 6); i++) on(0.014, 0.012, 0.018, i % 2 ? 0.043 : -0.043, neck + 0.015 + (i >> 1) * 0.04, 0.034, steel());
  on(0.11, 0.2, 0.003, 0.01, 0.12, 0.038, pale());
  for (const y of bass ? [0.2] : [0.14, 0.2, 0.26]) on(0.07, 0.018, 0.008, 0, y, 0.041, dark());
  on(0.075, 0.02, 0.012, 0, 0.09, 0.041, steel());
  for (let i = 0; i < (bass ? 4 : 6); i++) on(0.0014, neck - 0.06, 0.0014, (i - (bass ? 1.5 : 2.5)) * (bass ? 0.01 : 0.0065), 0.1, 0.057, steel());
});

// ----- pets -----

const scratcher: Build = looks("style", {
  post: (b, w, d, h, f) => {
    soft(b, w, 0.05, d, 0, 0, 0, f, 0.015);
    const r = Math.min(w, d) * 0.13;
    cyl(b, r, r, h - 0.13, 0, 0.05, 0, mat("#cdb78e", { roughness: 1 }));
    for (let y = 0.06; y < h - 0.09; y += 0.014) flatRing(b, r, 0.006, 0, y, 0, mat("#bda577", { roughness: 1 }), 16);
    soft(b, r * 3.4, 0.08, r * 3.4, 0, h - 0.08, 0, f, 0.03);
    pipe(b, [[r * 1.4, h - 0.06, 0], [r * 1.5, h - 0.2, 0]], 0.002, dark());
    ball(b, 0.024, r * 1.5, h - 0.22, 0, mat("#d9534f"));
  },
  barrel: (b, w, d, h, f) => {
    const r = Math.min(w, d) / 2;
    const m = mat("#cdb78e", { roughness: 1 });
    cyl(b, r * 0.94, r * 0.94, h - 0.08, 0, 0.03, 0, m, 32);
    for (let y = 0.05; y < h - 0.06; y += 0.03) flatRing(b, r * 0.94, 0.012, 0, y, 0, m, 28);
    soft(b, 2 * r, 0.04, 2 * r, 0, 0, 0, f, 0.015);
    turned(b, [[0, h - 0.07], [r, h - 0.07], [r, h], [r * 0.8, h], [r * 0.7, h - 0.04], [0, h - 0.04]], 0, 0, 0, f, 32);
    for (const y of h > 0.7 ? [0.28, 0.7] : [0.5]) {
      zcyl(b, r * 0.5, 0.05, 0, h * y, r * 0.95, dark(), 28);
      ring(b, r * 0.5, 0.024, 0, h * y, r * 0.96, f, 28);
    }
  },
});

const CAT_WALL: Record<string, Build> = {
  shelf: (b, w, d, h, f, _c, a) => {
    soft(b, w, 0.025, d, 0, h - 0.055, 0, f, 0.008);
    soft(b, w - 0.03, 0.03, d - 0.03, 0, h - 0.03, 0, a, 0.012);
    for (const sx of [-1, 1]) plate(b, [[0, h - 0.055], [0, 0], [0.02, 0], [d * 0.8, h - 0.055]], 0.02, sx * w * 0.3, 0, back(d), f, -Math.PI / 2);
  },
  // steps going up the wall
  steps: (b, w, d, h, f, _c, a) => {
    const n = Math.max(2, Math.round(w / 0.4));
    for (let i = 0; i < n; i++) {
      const [x, y] = [-w / 2 + ((i + 0.5) * w) / n, (i * (h - 0.09)) / Math.max(1, n - 1)];
      soft(b, Math.min(0.3, w / n - 0.04), 0.025, d, x, y + 0.03, 0, f, 0.008);
      soft(b, Math.min(0.27, w / n - 0.07), 0.02, d - 0.03, x, y + 0.055, 0, a, 0.008);
      box(b, 0.05, 0.09, 0.02, x, y, back(d) + 0.01, f);
    }
  },
  // a scratching board on the wall
  scratching: (b, w, d, h, f) => {
    const m = mat("#cdb78e", { roughness: 1 });
    box(b, w, h, 0.02, 0, 0, back(d) + 0.01, f);
    box(b, w - 0.05, h - 0.06, 0.014, 0, 0.03, back(d) + 0.025, m);
    for (let y = 0.035; y < h - 0.04; y += 0.012) rod(b, [-w / 2 + 0.03, y, back(d) + 0.032], [w / 2 - 0.03, y, back(d) + 0.032], 0.005, mat("#bda577", { roughness: 1 }), 5);
  },
  // a rope bridge between two platforms
  bridge: (b, w, d, h, f, _c, a) => {
    for (const sx of [-1, 1]) {
      soft(b, w * 0.2, 0.025, d, sx * w * 0.4, h * 0.6, 0, f, 0.008);
      soft(b, w * 0.18, 0.02, d - 0.03, sx * w * 0.4, h * 0.6 + 0.025, 0, a, 0.008);
      box(b, 0.05, h * 0.6, 0.02, sx * w * 0.4, 0, back(d) + 0.01, f);
    }
    const n = Math.max(4, Math.round((w * 0.6) / 0.07));
    const y = (t: number) => h * 0.6 - Math.sin(t * Math.PI) * h * 0.4;
    for (let i = 0; i < n; i++) soft(b, 0.045, 0.02, d - 0.04, -w * 0.3 + ((i + 0.5) * w * 0.6) / n, y((i + 0.5) / n), 0, f, 0.006);
    for (const sz of [-1, 1]) pipe(b, Array.from({ length: 9 }, (_, i) => [-w * 0.3 + (i * w * 0.6) / 8, y(i / 8) + 0.012, sz * (d / 2 - 0.03)] as [number, number, number]), 0.006, mat("#bda577"), 28);
  },
};
const catShelf: Build = looks("style", CAT_WALL);

const petStairs: Build = looks("style", {
  stairs: (b, w, d, h, f) => {
    const n = Math.max(2, Math.round(h / 0.15));
    for (let i = 0; i < n; i++) {
      const sd = (d * (n - i)) / n;
      soft(b, w, h / n + 0.004, sd, 0, (i * h) / n, back(d) + sd / 2, f, 0.02);
    }
  },
  ramp: (b, w, d, h, f) => {
    plate(b, [[-d / 2, 0], [d / 2, 0], [-d / 2, h]], w, 0, 0, 0, f, Math.PI / 2 + Math.PI);
    const len = Math.hypot(d, h);
    box(b, w - 0.04, 0.012, len - 0.03, 0, h / 2 - 0.002, 0, mat("#8d8478", { roughness: 1 }), Math.atan2(h, d));
  },
});

/** Wire on four sides, round the middle x. */
const wires = (b: Builder, w: number, h: number, d: number, y: number, x0: number, m: M, step = 0.035) => {
  for (const s of [-1, 1]) {
    const [x1, z1] = [x0 + (s * w) / 2, (s * d) / 2];
    for (let x = -w / 2; x <= w / 2 + 1e-6; x += w / Math.round(w / step)) rod(b, [x0 + x, y, z1], [x0 + x, y + h, z1], 0.0022, m, 4);
    for (let q = -d / 2; q <= d / 2 + 1e-6; q += d / Math.round(d / step)) rod(b, [x1, y, q], [x1, y + h, q], 0.0022, m, 4);
    for (const yy of [y, y + h]) {
      rod(b, [x0 - w / 2, yy, z1], [x0 + w / 2, yy, z1], 0.004, m, 5);
      rod(b, [x1, yy, -d / 2], [x1, yy, d / 2], 0.004, m, 5);
    }
  }
};
/** A home for small animals. */
const PET_HOMES: Record<string, Build> = {
  hamster: (b, w, d, h, f) => {
    const tray = h * 0.3;
    soft(b, w, tray, d, 0, 0, 0, f, 0.03);
    box(b, w - 0.05, 0.02, d - 0.05, 0, tray - 0.012, 0, mat("#d9c08a", { roughness: 1 }));
    wires(b, w - 0.03, h - tray - 0.01, d - 0.03, tray, 0, steel());
    for (let x = -w / 2 + 0.02; x < w / 2; x += 0.035) rod(b, [x, h - 0.01, -d / 2 + 0.015], [x, h - 0.01, d / 2 - 0.015], 0.0022, steel(), 4);
    const r = Math.min(0.09, (h - tray) * 0.38);
    for (const s of [-1, 1]) ring(b, r, 0.005, -w * 0.24, tray + r + 0.02, s * 0.03, mat("#4a90d9"));
    for (let i = 0; i < 16; i++) box(b, 0.02, 0.003, 0.06, -w * 0.24 + Math.cos(i * 0.3927) * r, tray + r + 0.018 + Math.sin(i * 0.3927) * r, 0, mat("#4a90d9"), 0, 0, i * 0.3927 + Math.PI / 2);
    soft(b, w * 0.24, (h - tray) * 0.32, d * 0.4, w * 0.26, tray, -d * 0.1, woodM(), 0.02);
  },
  cage: (b, w, d, h, f) => {
    soft(b, w, h * 0.34, d, 0, 0, 0, f, 0.04);
    box(b, w - 0.06, 0.02, d - 0.06, 0, h * 0.33, 0, mat("#d9c08a", { roughness: 1 }));
    wires(b, w - 0.04, h * 0.64, d - 0.04, h * 0.34, 0, steel());
    for (let x = -w / 2 + 0.03; x < w / 2; x += 0.035) rod(b, [x, h - 0.01, -d / 2 + 0.02], [x, h - 0.01, d / 2 - 0.02], 0.0022, steel(), 4);
    soft(b, w * 0.28, h * 0.3, d * 0.5, -w * 0.28, h * 0.34, -d * 0.12, woodM(), 0.03);
  },
  // a hutch with its run, for the garden
  hutch: (b, w, d, h, f) => {
    const hw = w * 0.42;
    const x0 = -w / 2 + hw / 2;
    const floor = h * 0.4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.05, floor, 0.05, x0 + sx * (hw / 2 - 0.025), 0, sz * (d / 2 - 0.025), f);
    box(b, hw, h * 0.42, d - 0.04, x0, floor, 0, f);
    box(b, hw * 0.4, h * 0.32, 0.01, x0 + hw * 0.24, floor + h * 0.05, d / 2 - 0.016, mat("#4a4038"));
    for (let i = 0; i < 5; i++) rod(b, [x0 + hw * (0.06 + i * 0.09), floor + h * 0.05, d / 2 - 0.008], [x0 + hw * (0.06 + i * 0.09), floor + h * 0.37, d / 2 - 0.008], 0.003, steel(), 4);
    box(b, hw * 0.4, h * 0.34, 0.012, x0 - hw * 0.24, floor + h * 0.04, d / 2 - 0.014, woodM());
    box(b, hw + 0.08, 0.03, Math.hypot(d + 0.1, h * 0.12), x0, h * 0.89, 0, mat("#4a4d52", { roughness: 0.95 }), 0.12 * Math.min(1, h / d));
    // the run beside it, under the same frame
    const rw = w - hw;
    const rx = w / 2 - rw / 2;
    for (const y of [0, h * 0.62]) for (const sz of [-1, 1]) box(b, rw, 0.045, 0.045, rx, y, sz * (d / 2 - 0.022), f);
    for (const sz of [-1, 1]) box(b, 0.045, h * 0.66, 0.045, w / 2 - 0.022, 0, sz * (d / 2 - 0.022), f);
    for (const y of [0, h * 0.62]) box(b, 0.045, 0.045, d, w / 2 - 0.022, y, 0, f);
    wires(b, rw - 0.04, h * 0.6, d - 0.05, 0.03, rx, steel(), 0.07);
    box(b, 0.16, 0.02, h * 0.6, x0 + hw / 2 + 0.14, h * 0.17, 0, woodM(), 0.7);
  },
};
const petCage: Build = looks("style", PET_HOMES);

const DOGBED: Record<string, Build> = {
  basket: (b, w, d, h, f) => {
    // wicker, low in front, a cushion in it
    const rim = (y: number, k: number, t: number, m: M) => b.batch(new THREE.TorusGeometry(0.5, t, 6, 44).rotateX(Math.PI / 2).scale(w * k, 1, d * k), m, matrix(0, y, 0));
    const wicker = mat("#a67c4f", { roughness: 0.9 });
    const n = Math.max(5, Math.round(h / 0.03));
    for (let i = 0; i < n; i++) rim(((i + 0.5) * h) / n, 0.84 + 0.1 * (i / n), 0.017, i % 2 ? wicker : mat("#8f6940", { roughness: 0.9 }));
    b.batch(new THREE.CylinderGeometry(0.46, 0.42, h * 0.5, 36).scale(w * 0.92, 1, d * 0.92), f, matrix(0, h * 0.26, 0));
  },
  // a cave to crawl into
  cave: (b, w, d, h, f) => {
    b.batch(new THREE.SphereGeometry(0.5, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(w, h * 1.45, d), f, matrix(0, h * 0.275, 0));
    b.batch(new THREE.CylinderGeometry(0.47, 0.45, 0.05, 32).scale(w, 1, d), f, matrix(0, 0.025, 0));
    b.batch(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 30).rotateX(Math.PI / 2).scale(w * 0.5, h * 0.52, 1), dark(), matrix(0, h * 0.36, d * 0.49, -0.12));
    b.batch(new THREE.TorusGeometry(0.5, 0.045, 8, 36).scale(w * 0.52, h * 0.55, 0.6), f, matrix(0, h * 0.36, d * 0.485, -0.12));
  },
};
const LITTER: Record<string, Build> = {
  covered: (b, w, d, h, f) => {
    soft(b, w, h * 0.42, d, 0, 0, 0, mat("#7d838a"), 0.05);
    soft(b, w - 0.02, h * 0.62, d - 0.02, 0, h * 0.38, 0, f, 0.09);
    soft(b, w * 0.5, h * 0.42, 0.012, 0, h * 0.36, d / 2 - 0.008, mat("#9fb3c0", { transparent: true, opacity: 0.6, roughness: 0.2 }), 0.005);
    pipe(b, [[-w * 0.16, h - 0.01, 0], [-w * 0.12, h + 0.03, 0], [w * 0.12, h + 0.03, 0], [w * 0.16, h - 0.01, 0]], 0.01, f);
  },
  open_tray: (b, w, d, h, f) => {
    const t = Math.min(h, 0.2);
    for (const s of [-1, 1]) {
      soft(b, 0.035, t, d, s * (w / 2 - 0.018), 0, 0, f, 0.012);
      soft(b, w, t, 0.035, 0, 0, s * (d / 2 - 0.018), f, 0.012);
    }
    box(b, w - 0.04, t * 0.42, d - 0.04, 0, 0, 0, mat("#cfc8ba", { roughness: 1 }));
    const rand = random(19);
    for (let i = 0; i < 60; i++) ball(b, 0.012, (rand() - 0.5) * (w - 0.1), t * 0.42, (rand() - 0.5) * (d - 0.1), mat("#b9b1a2", { roughness: 1 }), 1, 0.7, 1, 6);
  },
};
/** The same tank for a reptile: sand, stones, a branch, warm light. */
const reptile: Build = (b, w, d, h, f) => {
  const stand = h * 0.55;
  box(b, w, stand, d, 0, 0, 0, f);
  const n = Math.max(2, Math.round(w / 0.5));
  for (let i = 1; i < n; i++) box(b, 0.004, stand - 0.04, 0.003, -w / 2 + (i * w) / n, 0.03, d / 2, dark());
  const th = h - stand;
  box(b, w, 0.05, d, 0, h - 0.05, 0, dark());
  box(b, w - 0.04, 0.006, d * 0.4, 0, h - 0.056, 0, lit("#ffd9a0"));
  box(b, w - 0.02, th * 0.14, d - 0.02, 0, stand, 0, mat("#d8b478", { roughness: 1 }));
  box(b, w - 0.01, th - 0.05, 0.01, 0, stand, back(d) + 0.01, mat("#8a6a48", { roughness: 1 }));
  for (const [x, r] of [[-0.3, 0.09], [-0.2, 0.06], [0.34, 0.07]]) ball(b, Math.min(r, th * 0.2), x * w, stand + th * 0.16, -d * 0.1, mat("#8d8478", { roughness: 1 }), 1.3, 0.8, 1);
  pipe(b, [[-w * 0.1, stand + th * 0.12, d * 0.1], [w * 0.05, stand + th * 0.4, 0], [w * 0.25, stand + th * 0.62, -d * 0.15]], 0.016, mat("#7a5a3c", { roughness: 1 }));
  for (let i = 0; i < 5; i++) ball(b, 0.02, w * 0.38, stand + th * (0.2 + i * 0.07), d * 0.1, mat("#5d7a60"), 1, 1.3, 1, 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(b, 0.012, th, 0.012, sx * (w / 2 - 0.006), stand, sz * (d / 2 - 0.006), dark());
  box(b, w - 0.02, th - 0.05, 0.004, 0, stand, d / 2 - 0.004, clear());
  for (const sx of [-1, 1]) box(b, 0.004, th - 0.05, d - 0.02, sx * (w / 2 - 0.004), stand, 0, clear());
};

/** A gate to keep a child or a pet from the stairs: it opens with its device like a garden gate. */
const safetyGate: Build = (b, w, _d, h, f) => {
  const t = 0.022;
  for (const sx of [-1, 1]) box(b, 0.03, h, 0.03, sx * (w / 2 - 0.015), 0, 0, f);
  box(b, w, 0.03, 0.03, 0, 0, 0, f);
  b.leaf(-w / 2 + 0.035, 0, { swing: Math.PI / 2 }, () => {
    const lw = w - 0.07;
    for (const y of [0.05, h - 0.05]) box(b, lw, 0.03, t, 0, y, 0, f);
    const n = Math.max(3, Math.round(lw / 0.075));
    for (let i = 0; i <= n; i++) cyl(b, 0.007, 0.007, h - 0.1, -lw / 2 + 0.007 + (i * (lw - 0.014)) / n, 0.06, 0, f, 8);
    soft(b, 0.09, 0.045, 0.04, lw / 2 - 0.05, h - 0.045, 0, dark(), 0.012);
  });
};

export const LOOKS: Record<string, [option: string, looks: Record<string, Build>]> = {
  smart_speaker: ["shape", SPEAKER],
  monitor: ["screens", { dual: MONITOR(2, false), triple: MONITOR(3, false), ultrawide: MONITOR(1, true) }],
  printer_3d: ["style", PRINTER],
  motion_sensor: ["style", { presence }],
  security_camera: ["style", { dome: camDome, pan_tilt: camPanTilt }],
  wallbox: ["style", { socket: wallboxSocket }],
  fan_standing: ["style", { tower: towerFan }],
  exercise_bike: ["style", { spin: spinBike }],
  guitar_stand: ["instrument", { electric: electric(false), bass: electric(true) }],
  dog_bed: ["style", DOGBED],
  litter_box: ["style", LITTER],
};

export const BUILDERS: Record<string, Build> = {
  walking_pad: walkingPad,
  bike_trainer: bikeTrainer,
  reptile_terrarium: reptile,
  rabbit_hutch: PET_HOMES.hutch,
  scratching_board: CAT_WALL.scratching,
  wall_tablet: WALL_DISPLAY.tablet,
  door_intercom: WALL_DISPLAY.intercom,
  sim_rig: simRig,
  mini_pc: SERVERS.mini_pc,
  board_computer: SERVERS.board,
  ups: SERVERS.ups,
  radio_stick: SERVERS.stick,
  server_rack: serverRack,
  power_strip: powerStrip,
  radiator_thermostat: radiatorHead,
  electricity_meter: electricMeter,
  charging_pillar: chargingPillar,
  heating_panel: heatingPanel,
  water_heater_wall: waterHeaterWall,
  water_pump: waterPump,
  oil_tank: TANKS.oil,
  water_tank: TANKS.water,
  rainwater_tank: TANKS.rain,
  gas_tank: TANKS.gas,
  expansion_vessel: TANKS.expansion,
  exhaust_fan: exhaustFan,
  locker,
  storage_boxes: storageBoxes,
  drill_press: MACHINES.drill_press,
  table_saw: MACHINES.table_saw,
  mitre_saw: MACHINES.mitre_saw,
  air_compressor: MACHINES.compressor,
  welder: MACHINES.welder,
  workshop_vacuum: MACHINES.vacuum,
  pressure_washer: MACHINES.pressure_washer,
  snow_blower: MACHINES.snow_blower,
  tyres,
  garage_door_opener: garageOpener,
  work_light: workLight,
  exercise_ball: GYM_GEAR.ball,
  kettlebells: GYM_GEAR.kettlebells,
  barbell: GYM_GEAR.weights,
  step_bench: GYM_GEAR.step,
  wall_bars: wallBars,
  cable_machine: cableMachine,
  massage_chair: massageChair,
  guitar_amplifier: STAGE_GEAR.amplifier,
  microphone_stand: STAGE_GEAR.microphone,
  music_stand: STAGE_GEAR.music_stand,
  mixing_desk: STAGE_GEAR.mixer,
  scratching_post: scratcher,
  cat_shelf: catShelf,
  pet_stairs: petStairs,
  pet_cage: petCage,
  safety_gate: safetyGate,
};
