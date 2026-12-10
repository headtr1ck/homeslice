// Leaf cards, the way scanned trees are made: small squares each showing a spray of leaves
// (painted here on a canvas, per species and colours), transparent around the leaves. Many
// of them, turned every way, make a crown that reads as leaves; their normals point out of
// the clump they belong to, so the crown is shaded as one soft volume.
import * as THREE from "three";
import { random } from "../modern";

/** The leaf shapes the painter knows. */
export type LeafShape = "oak" | "maple" | "palmate" | "heart" | "ovate" | "small" | "lance" | "fan" | "blossom" | "magnolia" | "candle" | "needles" | "pine" | "scale" | "compound" | "pinnate" | "holly" | Bloom;

/** The flowers of bushes, each painted its own way. */
export type Bloom = "hibiscus" | "rose" | "hydrangea" | "truss" | "panicle" | "forsythia" | "bract";
const BLOOMS: string[] = ["hibiscus", "rose", "hydrangea", "truss", "panicle", "forsythia", "bract"];
/** How often a twig ends in a flower (or cluster): a hibiscus has a big one here and there, a bougainvillea is smothered. */
const BLOOM_SHARE: Record<Bloom, number> = { hibiscus: 0.09, rose: 0.2, hydrangea: 0.13, truss: 0.28, panicle: 0.24, forsythia: 1, bract: 0.4 };

/** Fruit painted among a card's leaves: its colours, its size beside a leaf, how often, how many hang together. */
export interface CardFruit {
  colors: string[];
  size: number;
  share: number;
  cluster?: number;
  /** Longer than round (a pear, a lemon). */
  long?: number;
}

const SIZE = 1024;
const cache = new Map<string, THREE.MeshStandardMaterial | null>();

/** One leaf, its stalk at (0, 0), pointing up (−y on the canvas), `l` long. */
function leafPath(c: CanvasRenderingContext2D, shape: LeafShape, l: number) {
  c.beginPath();
  if (shape === "oak") {
    // lobed: the outline swells and pinches along the leaf
    const pts: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const w = l * 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.8) * (0.72 + 0.28 * Math.cos(t * Math.PI * 9));
      pts.push([w, -t * l]);
    }
    c.moveTo(0, 0);
    for (const [x, y] of pts) c.lineTo(x, y);
    for (const [x, y] of [...pts].reverse()) c.lineTo(-x, y);
  } else if (shape === "maple") {
    // five pointed lobes round the stalk
    const tips = [[0, 1], [0.55, 0.82], [-0.55, 0.82], [1.3, 0.62], [-1.3, 0.62]] as const;
    const at = (a: number, r: number): [number, number] => [Math.sin(a) * r * l, -Math.cos(a) * r * l * 0.55 - l * 0.35];
    const order = [-1.3, -0.55, 0, 0.55, 1.3];
    c.moveTo(0, -l * 0.12);
    for (let i = 0; i < order.length; i++) {
      const a = order[i];
      const r = tips.find((t) => t[0] === a)![1];
      const [tx, ty] = at(a, r);
      c.lineTo(tx, ty);
      if (i < order.length - 1) {
        const [ix, iy] = at((a + order[i + 1]) / 2, 0.42);
        c.lineTo(ix, iy);
      }
    }
  } else if (shape === "palmate") {
    // a Japanese maple's: seven slender lobes cut almost to the stalk, fanned like a hand
    const n = 7;
    c.moveTo(0, 0);
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.6;
      const r = l * (1 - Math.abs(i / (n - 1) - 0.5) * 0.6);
      const w = 0.24;
      c.lineTo(Math.sin(a - w) * r * 0.5, -Math.cos(a - w) * r * 0.5 - l * 0.08);
      c.lineTo(Math.sin(a) * r, -Math.cos(a) * r - l * 0.08);
      c.lineTo(Math.sin(a + w) * r * 0.5, -Math.cos(a + w) * r * 0.5 - l * 0.08);
      c.lineTo(Math.sin(a + 0.22) * l * 0.12, -Math.cos(a + 0.22) * l * 0.12 - l * 0.08);
    }
  } else if (shape === "compound") {
    // a horse chestnut's: seven separate leaflets spread like fingers from the stalk's end,
    // each narrow at its base and widest towards its pointed tip, gaps between them
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.7;
      const r = l * (1 - Math.abs(i / (n - 1) - 0.5) * 0.75);
      const [dx, dy] = [Math.sin(a), -Math.cos(a)];
      const [sx, sy] = [Math.cos(a), Math.sin(a)];
      const w = r * 0.27;
      const o = l * 0.07;
      const at = (along: number, side: number): [number, number] => [dx * (o + along) + sx * side, dy * (o + along) + sy * side];
      c.moveTo(...at(0, 0));
      c.bezierCurveTo(...at(r * 0.35, w * 0.35), ...at(r * 0.7, w * 1.15), ...at(r, 0));
      c.bezierCurveTo(...at(r * 0.7, -w * 1.15), ...at(r * 0.35, -w * 0.35), ...at(0, 0));
    }
  } else if (shape === "pinnate") {
    // a rowan's (or a jacaranda's, smaller): pairs of narrow leaflets along a stalk, one at its end
    const pairs = 6;
    for (let i = 0; i <= pairs; i++) {
      const y = -l * (0.15 + (0.8 * i) / pairs);
      const ll = l * 0.26 * (i === pairs ? 1.1 : 1);
      for (const side of i === pairs ? [0] : [-1, 1]) {
        const a = side * 1.1;
        const [ex, ey] = [Math.sin(a) * ll, y - Math.cos(a) * ll];
        const [nx, ny] = [-(ey - y) / ll * ll * 0.28, (ex) / ll * ll * 0.28];
        c.moveTo(0, y);
        c.quadraticCurveTo(ex * 0.5 + nx, y + (ey - y) * 0.5 + ny, ex, ey);
        c.quadraticCurveTo(ex * 0.5 - nx, y + (ey - y) * 0.5 - ny, 0, y);
      }
    }
  } else if (shape === "holly") {
    // a holly's: glossy, its edge waved into sharp spines
    const pts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const w = l * 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (i % 2 ? 1.25 : 0.7);
      pts.push([w, -t * l]);
    }
    c.moveTo(0, 0);
    for (const [x, y] of pts) c.lineTo(x, y);
    for (const [x, y] of [...pts].reverse()) c.lineTo(-x, y);
  } else if (shape === "fan") {
    // a ginkgo's fan, notched in the middle of its edge
    c.moveTo(0, 0);
    c.lineTo(-l * 0.5, -l * 0.85);
    c.quadraticCurveTo(-l * 0.25, -l * 1.05, -l * 0.04, -l * 0.9);
    c.lineTo(0, -l * 0.78);
    c.lineTo(l * 0.04, -l * 0.9);
    c.quadraticCurveTo(l * 0.25, -l * 1.05, l * 0.5, -l * 0.85);
  } else {
    const w = shape === "lance" ? 0.12 : shape === "small" ? 0.42 : shape === "heart" ? 0.5 : 0.36;
    const base = shape === "heart" ? 0.08 : 0;
    c.moveTo(0, -l * base);
    c.bezierCurveTo(l * w * (shape === "heart" ? 1.3 : 1), l * 0.05 - l * 0.25, l * w * 0.85, -l * 0.72, 0, -l);
    c.bezierCurveTo(-l * w * 0.85, -l * 0.72, -l * w * (shape === "heart" ? 1.3 : 1), l * 0.05 - l * 0.25, 0, -l * base);
  }
  c.closePath();
}

/**
 * A five-petalled flower at (0, 0), r across: rounded petals with a notch at the tip, pale at
 * their edge and flushed towards the middle, a darker eye with stamens.
 */
function flower(c: CanvasRenderingContext2D, r: number, petal: string, rand: () => number) {
  const turn = rand() * Math.PI;
  const deep = vary(petal, 0.82);
  for (let k = 0; k < 5; k++) {
    const a = turn + (k / 5) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    c.save();
    c.rotate(a);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.55);
    g.addColorStop(0, deep);
    g.addColorStop(0.55, petal);
    g.addColorStop(1, vary(petal, 1.12));
    c.fillStyle = g;
    // a rounded petal out along +x, a small notch in its tip
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(r * 0.2, -r * 0.3, r * 0.5, -r * 0.26, r * 0.52, -r * 0.06);
    c.lineTo(r * 0.45, 0);
    c.lineTo(r * 0.52, r * 0.06);
    c.bezierCurveTo(r * 0.5, r * 0.26, r * 0.2, r * 0.3, 0, 0);
    c.fill();
    c.restore();
  }
  c.fillStyle = vary(petal, 0.62);
  c.beginPath();
  c.arc(0, 0, r * 0.1, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#e9c75a";
  for (let k = 0; k < 7; k++) {
    const a = rand() * Math.PI * 2;
    c.beginPath();
    c.arc(Math.cos(a) * r * 0.13, Math.sin(a) * r * 0.13, Math.max(0.6, r * 0.025), 0, Math.PI * 2);
    c.fill();
  }
}

/** A magnolia's flower at (0, 0): a goblet of long petals, pale at the tips and flushed at the base, r tall. */
function goblet(c: CanvasRenderingContext2D, r: number, tip: string, base: string, rand: () => number) {
  for (let k = 0; k < 5; k++) {
    const a = (k / 4 - 0.5) * 1.1 + (rand() - 0.5) * 0.15;
    c.save();
    c.rotate(a);
    const g = c.createLinearGradient(0, 0, 0, -r);
    g.addColorStop(0, base);
    g.addColorStop(0.7, tip);
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, -r * 0.5, r * 0.2, r * 0.5, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

/** How long one leaf is on a card, as a share of the card's side (the card's size follows from the leaf's real size). */
export function leafFraction(shape: LeafShape): number {
  if (shape === "needles") return 0.12;
  if (shape === "pine") return 0.2;
  if (shape === "scale") return 0.15;
  if (shape === "lance") return 0.22;
  if (shape === "compound" || shape === "candle") return 0.3;
  if (BLOOMS.includes(shape)) return shape === "forsythia" ? 0.22 : 0.3;
  if (shape === "holly") return 0.26;
  if (shape === "pinnate") return 0.28;
  return 0.3 * (shape === "small" || shape === "palmate" ? 0.75 : shape === "fan" ? 0.85 : shape === "blossom" ? 0.85 : shape === "magnolia" ? 1.1 : 1);
}

/** Fruit at (x, y): one or a cluster, each round (or long) with a light on its upper side and a stalk. */
function hangFruit(c: CanvasRenderingContext2D, x: number, y: number, r: number, fruit: CardFruit, rand: () => number) {
  const n = fruit.cluster ? Math.max(1, Math.round(fruit.cluster * (0.6 + rand() * 0.8))) : 1;
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2;
    const d = n > 1 ? Math.sqrt(rand()) * r * 1.6 : 0;
    const fx = x + Math.cos(a) * d;
    const fy = y + Math.abs(Math.sin(a)) * d;
    const col = fruit.colors[Math.floor(rand() * fruit.colors.length)];
    c.strokeStyle = "rgba(80, 60, 40, 0.7)";
    c.lineWidth = Math.max(1, r * 0.12);
    c.beginPath();
    c.moveTo(fx, fy - r * 1.6);
    c.lineTo(fx, fy - r * 0.8);
    c.stroke();
    const g = c.createRadialGradient(fx - r * 0.3, fy - r * 0.35, r * 0.1, fx, fy, r * 1.05);
    g.addColorStop(0, vary(col, 1.35));
    g.addColorStop(0.5, col);
    g.addColorStop(1, vary(col, 0.65));
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(fx, fy, r, r * (fruit.long ?? 1), 0, 0, Math.PI * 2);
    c.fill();
  }
}

/** A bush's flower at the twig's end (the canvas turned along the twig; `up` turns back to upright). */
function bloom(c: CanvasRenderingContext2D, kind: Bloom, l: number, colors: string[], rand: () => number, up: number) {
  const col = () => vary(colors[Math.floor(rand() * colors.length)], 0.92 + rand() * 0.14);
  c.save();
  c.translate(0, -l * 0.55);
  if (kind === "hibiscus") {
    // five broad, ruffled petals, a dark eye, a long column of stamens with a yellow tip
    const r = l * 0.5;
    const base = col();
    const turn = rand() * Math.PI;
    for (let k = 0; k < 5; k++) {
      const a = turn + (k / 5) * Math.PI * 2;
      const g = c.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
      g.addColorStop(0, vary(base, 0.45));
      g.addColorStop(0.25, vary(base, 0.85));
      g.addColorStop(1, vary(base, 1.08));
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.55, r * 0.42, a, 0, Math.PI * 2);
      c.fill();
    }
    const s = rand() * Math.PI * 2;
    c.strokeStyle = vary(base, 1.1);
    c.lineWidth = Math.max(1, r * 0.05);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(s) * r * 0.85, Math.sin(s) * r * 0.85);
    c.stroke();
    c.fillStyle = "#f2c84a";
    for (let k = 0; k < 6; k++) {
      c.beginPath();
      c.arc(Math.cos(s) * r * 0.85 + (rand() - 0.5) * r * 0.12, Math.sin(s) * r * 0.85 + (rand() - 0.5) * r * 0.12, r * 0.035, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === "rose") {
    // rings of curved petals, smaller and darker towards the heart
    const r = l * 0.32;
    const base = col();
    for (let ring = 0; ring < 4; ring++) {
      const n = 5 + ring;
      const rr = r * (1 - ring * 0.22);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ring * 0.6 + rand() * 0.2;
        c.fillStyle = vary(base, 1.08 - ring * 0.12);
        c.beginPath();
        c.ellipse(Math.cos(a) * rr * 0.45, Math.sin(a) * rr * 0.45, rr * 0.5, rr * 0.36, a, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = vary(base, 0.6);
    c.beginPath();
    c.arc(0, 0, r * 0.12, 0, Math.PI * 2);
    c.fill();
  } else if (kind === "hydrangea") {
    // a big round head of small four-petalled florets, shaded darker underneath
    const r = l * 0.55;
    for (let k = 0; k < 70; k++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * r;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      const shade = 1.08 - (y / r) * 0.18;
      c.fillStyle = vary(colors[Math.floor(rand() * colors.length)], shade * (0.92 + rand() * 0.12));
      const f = r * 0.11;
      const t = rand() * Math.PI;
      for (let q = 0; q < 4; q++) {
        const b = t + (q / 4) * Math.PI * 2;
        c.beginPath();
        c.ellipse(x + Math.cos(b) * f * 0.55, y + Math.sin(b) * f * 0.55, f * 0.55, f * 0.42, b, 0, Math.PI * 2);
        c.fill();
      }
    }
  } else if (kind === "truss") {
    // a rhododendron's truss: a dome of funnel flowers, each a five-lobed star with a darker throat
    const r = l * 0.45;
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rand() * 0.4;
      const d = k === 0 ? 0 : r * (0.45 + rand() * 0.25);
      const [x, y] = [Math.cos(a) * d, Math.sin(a) * d * 0.8];
      const base = col();
      const f = r * 0.34;
      for (let q = 0; q < 5; q++) {
        const b = rand() * 0.3 + (q / 5) * Math.PI * 2;
        c.fillStyle = vary(base, 1.05);
        c.beginPath();
        c.ellipse(x + Math.cos(b) * f * 0.5, y + Math.sin(b) * f * 0.5, f * 0.52, f * 0.38, b, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = vary(base, 0.65);
      c.beginPath();
      c.arc(x, y, f * 0.16, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === "panicle") {
    // a lilac's or a butterfly bush's spike: a long, tapering cone of tiny florets, arching a little
    c.rotate(up * 0.6);
    const len = l * 1.1;
    for (let k = 0; k < 80; k++) {
      const f = rand();
      const wv = (1 - f) * len * 0.2 + len * 0.03;
      const bend = f * f * len * 0.15;
      c.fillStyle = col();
      c.beginPath();
      c.arc((rand() - 0.5) * 2 * wv + bend, -f * len, len * 0.035, 0, Math.PI * 2);
      c.fill();
    }
  } else if (kind === "forsythia") {
    // small four-petalled yellow stars along the bare twig
    for (let k = 0; k < 3; k++) {
      const y = -k * l * 0.28;
      const f = l * 0.11;
      c.fillStyle = col();
      for (let q = 0; q < 4; q++) {
        const b = rand() * 0.4 + (q / 4) * Math.PI * 2;
        c.beginPath();
        c.ellipse((rand() - 0.5) * l * 0.15 + Math.cos(b) * f * 0.55, y + Math.sin(b) * f * 0.55, f * 0.6, f * 0.28, b, 0, Math.PI * 2);
        c.fill();
      }
    }
  } else {
    // a bougainvillea's bracts: papery, three to a cluster, a tiny white flower in each
    for (let k = 0; k < 4; k++) {
      const [x, y] = [(rand() - 0.5) * l * 0.6, -rand() * l * 0.5];
      const f = l * 0.16;
      const base = col();
      for (let q = 0; q < 3; q++) {
        const b = rand() * 0.5 + (q / 3) * Math.PI * 2;
        c.fillStyle = vary(base, 0.95 + rand() * 0.12);
        c.beginPath();
        c.ellipse(x + Math.cos(b) * f * 0.5, y + Math.sin(b) * f * 0.5, f * 0.55, f * 0.45, b, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "#fff8ec";
      c.beginPath();
      c.arc(x, y, f * 0.1, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

/** A colour a little lighter or darker. */
export const vary = (hex: string, k: number) => {
  const col = new THREE.Color(hex);
  // lighter in lightness, keeping its hue and colour (towards white, a green turns grey)
  return "#" + (k > 1 ? col.offsetHSL(0, 0, (k - 1) * 0.35) : col.multiplyScalar(k)).getHexString();
};

/**
 * The material of a species' leaf cards in some colours (null where there is no canvas, as in
 * the tests): twigs spraying up from the bottom, leaves along them. `sparse`: few leaves
 * (budding, falling). For blossom, `colors` are the petals' and `greens` the young leaves among
 * them, `greenShare` how many (an apple flowers among its leaves, a cherry mostly on bare twigs).
 * `variant`: another painting of the same (several mixed on one tree, so no spray repeats).
 * `fruit`: fruit hanging among the leaves (apples, cherries, berries in clusters…), in season.
 * `even`: the leaves' brightness kept close (a clipped hedge reads as one surface), not each
 * leaf a little lighter or darker as on a tree.
 */
export function leafCards(shape: LeafShape, colors: string[], sparse = false, greens: string[] = [], greenShare = 0.3, variant = 0, fruit?: CardFruit, even = false): THREE.MeshStandardMaterial | null {
  const key = `${shape}|${colors.join(",")}|${sparse}|${greens.join(",")}|${greenShare}|${variant}|${fruit ? JSON.stringify(fruit) : ""}|${even}`;
  if (cache.has(key)) return cache.get(key)!;
  if (typeof document === "undefined") {
    cache.set(key, null);
    return null;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext("2d")!;
  const rand = random(key.length * 131 + shape.charCodeAt(0) + variant * 7919);
  const scale = SIZE / 256;
  const len = leafFraction(shape) * SIZE;
  const flowers = shape === "blossom" || shape === "magnolia" || shape === "candle" || BLOOMS.includes(shape);
  const conifer = shape === "needles" || shape === "pine" || shape === "scale";
  // many small leaves: fine at a distance, never a few big blots
  // a small twig: a few shoots, a handful of leaves each
  // twigs until the card is about as full as a spray of that tree is (judged on a tiny copy):
  // long leaves and needles take more room, so a fixed number of twigs would leave cards bare
  const full = sparse ? 0.16 : flowers ? 0.45 : 0.4;
  const probe = document.createElement("canvas");
  probe.width = probe.height = 32;
  const pc = probe.getContext("2d", { willReadFrequently: true })!;
  const filled = () => {
    pc.clearRect(0, 0, 32, 32);
    pc.drawImage(canvas, 0, 0, 32, 32);
    const d = pc.getImageData(0, 0, 32, 32).data;
    let sum = 0;
    for (let i = 3; i < d.length; i += 4) sum += d[i];
    return sum / (255 * 1024);
  };
  const stems = 40;
  // where fruit hangs: painted after all the leaves, so it shows in front of them
  const hanging: [number, number, number][] = [];
  // bushes' flowers, likewise painted last
  const blooms: (() => void)[] = [];
  for (let s = 0; s < stems; s++) {
    if (s >= 2 && filled() >= full) break;
    // a twig from near the bottom middle, fanning out
    // fanning out from the bottom middle, each twig its own way
    const a = -Math.PI / 2 + (rand() - 0.5) * 1.9;
    const x0 = SIZE / 2 + (rand() - 0.5) * 30 * scale;
    // the twigs start a little above the bottom edge: no stub cut off there either
    const y0 = even ? SIZE / 2 + SIZE * 0.3 : SIZE - len * 0.6;
    // nothing may touch the card's edges (a leaf cut off there shows as a straight line)
    const margin = len * 0.35;
    const room = Math.min(
      Math.cos(a) > 0.01 ? (SIZE - margin - x0) / Math.cos(a) : Math.cos(a) < -0.01 ? (margin - x0) / Math.cos(a) : Infinity,
      Math.sin(a) < -0.01 ? (margin - y0) / Math.sin(a) : Infinity,
    );
    const reach = Math.max(len, Math.min(SIZE * (0.7 + rand() * 0.22), room));
    const x1 = x0 + Math.cos(a) * reach;
    const y1 = y0 + Math.sin(a) * reach;
    // the twig (under flowers the wood is the tree's own, not painted; on a hedge hidden among its leaves)
    if (!flowers && !even) {
      c.strokeStyle = conifer ? "#4a3a28" : "#4f5a2c";
      c.lineWidth = 1.8 * scale;
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo((x0 + x1) / 2 + (rand() - 0.5) * 30 * scale, (y0 + y1) / 2, x1, y1);
      c.stroke();
    }
    const step = (sparse ? 1.8 : 1) * (shape === "lance" ? len * 0.3 : shape === "palmate" ? len * 0.42 : shape === "needles" ? len * 0.2 : shape === "pine" ? len * 0.45 : shape === "scale" ? len * 0.35 : len * 0.5);
    for (let d = len * 0.6; d < reach; d += step * (0.8 + rand() * 0.4)) {
      const t = d / reach;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      for (const side of [-1, 1]) {
        if (sparse && rand() < 0.35) continue;
        // up the twig, out to its side
        const turn = a + Math.PI / 2 + side * (0.6 + rand() * 0.5);
        const l = len * (0.75 + rand() * 0.45) * (1 - t * 0.25);
        // only where the whole leaf (or flower cluster) stays inside the card: a leaf cut off at its
        // edge would show as a straight line
        const w = l * (flowers ? 0.55 : 0.4);
        const tipX = px + Math.sin(turn) * l;
        const tipY = py - Math.cos(turn) * l;
        if ([px, tipX].some((x) => x < w || x > SIZE - w) || [py, tipY].some((y) => y < w || y > SIZE - w)) continue;
        // (even, a hedge's: inside a circle too, so the spray is round, no straight sides or base
        // to line up with its neighbours')
        if (even && [[px, py], [tipX, tipY]].some(([x, y]) => Math.hypot(x - SIZE / 2, y - SIZE / 2) > SIZE / 2 - w)) continue;
        c.save();
        c.translate(px, py);
        c.rotate(turn);
        if (BLOOMS.includes(shape)) {
          // a bush's flower (or a cluster of them) at the twig's end, its leaves round it
          for (let k = 0; k < 3; k++) {
            if (!greens.length || rand() >= greenShare * (k < 2 ? 1 : 0.5)) continue;
            c.save();
            c.rotate((rand() - 0.5) * 2);
            leafPath(c, "ovate", l * (0.55 + rand() * 0.25));
            c.fillStyle = vary(greens[Math.floor(rand() * greens.length)], 0.85 + rand() * 0.3);
            c.fill();
            c.restore();
          }
          // fewer flowers where the species shows more leaf among them (a hibiscus: big flowers here and there)
          if (rand() < BLOOM_SHARE[shape as Bloom]) {
            // painted after all the leaves, in front of them (a flower hidden under leaves doesn't show)
            const m = c.getTransform();
            const seed = rand();
            blooms.push(() => {
              c.save();
              c.setTransform(m);
              const r2 = random(Math.floor(seed * 1e6));
              bloom(c, shape as Bloom, l, colors, r2, -turn);
              c.restore();
            });
          }
        } else if (shape === "candle") {
          // a horse chestnut's candle: an upright cone of small white flowers among big leaves
          if (greens.length && rand() < greenShare) {
            c.save();
            c.rotate((rand() - 0.5) * 1.6);
            leafPath(c, "compound", l * 0.9);
            c.fillStyle = vary(greens[Math.floor(rand() * greens.length)], 0.9 + rand() * 0.2);
            c.fill();
            c.restore();
          }
          if (rand() < 0.5) {
            c.save();
            c.rotate(-turn + (rand() - 0.5) * 0.3);
            const ch = l * 1.2;
            for (let k = 0; k < 26; k++) {
              const f = rand();
              const wv = (1 - f) * ch * 0.22;
              const fx = (rand() - 0.5) * 2 * wv;
              const fy = -l * 0.2 - f * ch;
              c.fillStyle = vary(colors[Math.floor(rand() * colors.length)], 0.95 + rand() * 0.08);
              c.beginPath();
              c.arc(fx, fy, ch * 0.06, 0, Math.PI * 2);
              c.fill();
              if (rand() < 0.3) {
                c.fillStyle = rand() < 0.5 ? "#e8b84a" : "#d0566a";
                c.beginPath();
                c.arc(fx, fy, ch * 0.016, 0, Math.PI * 2);
                c.fill();
              }
            }
            c.restore();
          }
        } else if (conifer) {
          const col = () => vary(colors[Math.floor(rand() * colors.length)], even ? 0.9 + rand() * 0.1 : 0.8 + rand() * 0.4);
          if (shape === "needles") {
            // a spruce's short needles all round the shoot, pointing forward
            for (let k = 0; k < 7; k++) {
              c.strokeStyle = col();
              c.lineWidth = 1.5 * scale;
              const a = -Math.PI / 2 + (rand() - 0.5) * 1.6;
              const l2 = l * (0.35 + rand() * 0.2);
              c.beginPath();
              c.moveTo(0, 0);
              c.lineTo(Math.cos(a) * l2, Math.sin(a) * l2);
              c.stroke();
            }
          } else if (shape === "pine") {
            // a pine's long needles in a brush at the shoot's end
            for (let k = 0; k < 16; k++) {
              c.strokeStyle = col();
              c.lineWidth = 1.1 * scale;
              const a = -Math.PI / 2 + (rand() - 0.5) * 1.3;
              const l2 = l * (0.7 + rand() * 0.35);
              c.beginPath();
              c.moveTo(0, 0);
              c.quadraticCurveTo(Math.cos(a) * l2 * 0.5 + (rand() - 0.5) * 4 * scale, Math.sin(a) * l2 * 0.5, Math.cos(a) * l2, Math.sin(a) * l2);
              c.stroke();
            }
          } else {
            // a cypress's flat, feathery spray of tiny overlapping scales
            for (let k = 0; k < 6; k++) {
              c.fillStyle = col();
              c.beginPath();
              c.ellipse((rand() - 0.5) * l * 0.25, -k * l * 0.14, l * 0.09, l * 0.14, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
              c.fill();
            }
          }
        } else if (shape === "magnolia") {
          // a big flower at the twig's end, on bare wood
          if (rand() < 0.75) goblet(c, l * 1.35, vary(colors[0], 0.95 + rand() * 0.08), colors[1 + Math.floor(rand() * (colors.length - 1))], rand);
          if (greens.length && rand() < greenShare) {
            c.rotate((rand() - 0.5) * 1.2);
            leafPath(c, "ovate", l * 1.1);
            c.fillStyle = vary(greens[Math.floor(rand() * greens.length)], 0.9 + rand() * 0.2);
            c.fill();
          }
        } else if (shape === "blossom") {
          // a round cluster of small flowers on short stalks (fewer where the species flowers among many leaves)
          const blooms = Math.max(2, Math.round(7 * (1 - greenShare * 0.65)));
          const cx = 0;
          const cy = -l * 0.45;
          for (let k = 0; k < blooms; k++) {
            const a = rand() * Math.PI * 2;
            const d = Math.sqrt(rand()) * l * 0.42;
            const fx = cx + Math.cos(a) * d;
            const fy = cy + Math.sin(a) * d;
            c.strokeStyle = "rgba(90, 70, 50, 0.6)";
            c.lineWidth = Math.max(1, l * 0.02);
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(fx, fy);
            c.stroke();
            c.save();
            c.translate(fx, fy);
            flower(c, l * (0.3 + rand() * 0.06), vary(colors[Math.floor(rand() * colors.length)], 0.98 + rand() * 0.04), rand);
            c.restore();
          }
          // young leaves among the flowers, as many as the species has then
          for (let k = 0; k < 3; k++) {
            if (!greens.length || rand() >= greenShare * (k < 2 ? 1 : 0.5)) continue;
            c.save();
            c.rotate((rand() - 0.5) * 1.8);
            leafPath(c, "ovate", l * (0.6 + rand() * 0.25));
            c.fillStyle = vary(greens[Math.floor(rand() * greens.length)], 0.9 + rand() * 0.2);
            c.fill();
            c.restore();
          }
        } else {
          leafPath(c, shape, l);
          c.fillStyle = vary(colors[Math.floor(rand() * colors.length)], even ? 0.9 + rand() * 0.1 : 0.8 + rand() * 0.4);
          c.fill();
          // a horse chestnut's leaflets each their own midrib
          if (shape === "compound") {
            c.strokeStyle = "rgba(0, 0, 0, 0.2)";
            c.lineWidth = scale;
            for (let i = 0; i < 7; i++) {
              const ang = (i / 6 - 0.5) * 2.7;
              const r = l * (1 - Math.abs(i / 6 - 0.5) * 0.75);
              c.beginPath();
              c.moveTo(Math.sin(ang) * l * 0.07, -Math.cos(ang) * l * 0.07);
              c.lineTo(Math.sin(ang) * (l * 0.07 + r * 0.9), -Math.cos(ang) * (l * 0.07 + r * 0.9));
              c.stroke();
            }
          }
          // the midrib, a little darker
          else if (l > 20) {
            c.strokeStyle = "rgba(0, 0, 0, 0.18)";
            c.lineWidth = scale;
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(0, -l * 0.85);
            c.stroke();
          }
        }
        c.restore();
        // fruit hanging below the leaf's stalk, now and then
        if (fruit && rand() < fruit.share) hanging.push([px + Math.sin(turn) * l * 0.25, py + l * 0.15, l * fruit.size]);
      }
    }
  }
  for (const paint of blooms) paint();
  for (const [x, y, r] of hanging) hangFruit(c, x, y, r, fruit!, rand);
  const m = cardMaterial(c, SIZE, flowers);
  cache.set(key, m);
  return m;
}

/**
 * A card of single leaves (a hedge's, seen close enough for each leaf to show): four leaves of
 * the shape in a 2 × 2 grid, each its stalk at the bottom of its square, tip up, in one of the
 * colours, its midrib a little darker and one half a little lighter (light on its fold). A card
 * shows one square of it (uv: column, row).
 */
export interface LeafDetail {
  /** Side veins a side (a hornbeam's pleats: many; a beech's: a few). */
  veins?: number;
  /** A serrated edge (a hornbeam's). */
  teeth?: boolean;
  /** A glossy leaf's sheen painted on (0–1): the scene has no reflections to show it. */
  shine?: number;
  /** Narrower than its shape (a hornbeam's pointed leaf: 0.75). */
  narrow?: number;
}

export function singleLeaves(shape: LeafShape, colors: string[], variant = 0, roughness?: number, detail: LeafDetail = {}): THREE.MeshStandardMaterial | null {
  const key = `single|${shape}|${colors.join(",")}|${variant}|${roughness ?? ""}|${JSON.stringify(detail)}`;
  if (cache.has(key)) return cache.get(key)!;
  if (typeof document === "undefined") {
    cache.set(key, null);
    return null;
  }
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const rand = random(key.length * 977 + variant * 131);
  const cell = size / 2;
  for (let i = 0; i < 4; i++) {
    const [cx, cy] = [(i % 2) * cell, Math.floor(i / 2) * cell];
    // as long as the square allows with a margin: no leaf cut off at its edge
    const l = cell * 0.86;
    const color = colors[Math.floor(rand() * colors.length)];
    c.save();
    c.translate(cx + cell / 2, cy + cell * 0.95);
    c.rotate((rand() - 0.5) * 0.12);
    if (detail.narrow) c.scale(detail.narrow, 1);
    leafPath(c, shape, l);
    c.fillStyle = vary(color, 0.92 + rand() * 0.08);
    c.fill();
    c.save();
    c.clip();
    // light on one half of the fold, the other in its shade
    c.fillStyle = "rgba(255, 255, 255, 0.07)";
    c.fillRect(0, -l, l, l);
    // a glossy leaf's sheen: a soft light streak along its lit half
    if (detail.shine) {
      const g = c.createLinearGradient(0, 0, l * 0.3, 0);
      g.addColorStop(0, `rgba(255, 255, 255, ${0.05 * detail.shine})`);
      g.addColorStop(0.45, `rgba(235, 245, 235, ${0.42 * detail.shine})`);
      g.addColorStop(1, "rgba(255, 255, 255, 0)");
      c.fillStyle = g;
      c.fillRect(0, -l * 0.85, l * 0.3, l * 0.6);
    }
    // side veins from the midrib out and forward (a hornbeam's many make it look pleated)
    if (detail.veins) {
      c.strokeStyle = `rgba(0, 0, 0, ${detail.veins > 8 ? 0.32 : 0.2})`;
      c.lineWidth = detail.veins > 8 ? 2.2 : 1.5;
      for (let k = 1; k <= detail.veins; k++) {
        const y = -l * (0.08 + (0.8 * k) / (detail.veins + 1));
        for (const side of [-1, 1]) {
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(side * l * 0.42, y - l * 0.12);
          c.stroke();
        }
      }
    }
    c.restore();
    // a serrated edge: small bites taken out all along it
    if (detail.teeth) {
      c.save();
      c.globalCompositeOperation = "destination-out";
      // (coarse enough to show at a hedge's distance)
      c.setLineDash([5, 6]);
      c.lineWidth = 8;
      leafPath(c, shape, l);
      c.stroke();
      c.restore();
    }
    c.strokeStyle = "rgba(0, 0, 0, 0.22)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -l * 0.9);
    c.stroke();
    c.restore();
  }
  const m = cardMaterial(c, size, false);
  // glossy leaves (a laurel's, a holly's) shine: this material is the key's own
  if (roughness !== undefined) m.roughness = roughness;
  cache.set(key, m);
  return m;
}

/**
 * A card's material from its painted canvas: see-through pixels in the mean colour, mipmaps
 * that keep the leaves (or petals), cut out with alpha to coverage; flowers glow a little.
 */
export function cardMaterial(c: CanvasRenderingContext2D, size: number, flowers: boolean): THREE.MeshStandardMaterial {
  // the see-through pixels take the card's average colour (a canvas keeps them black): a card
  // seen small blends towards its leaves' colour, not towards black, so no grey fringes
  const img = c.getImageData(0, 0, size, size).data;
  let [mr, mg, mb, n] = [0, 0, 0, 0];
  for (let i = 0; i < img.length; i += 4)
    if (img[i + 3] > 128) {
      mr += img[i];
      mg += img[i + 1];
      mb += img[i + 2];
      n++;
    }
  if (n) [mr, mg, mb] = [mr / n, mg / n, mb / n];
  // rows turned over: the canvas's top is the texture's top, as a canvas texture has it
  const data = new Uint8Array(img.length);
  const row = size * 4;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < row; x += 4) {
      const from = y * row + x;
      const to = (size - 1 - y) * row + x;
      const clear = img[from + 3] === 0;
      data[to] = clear ? mr : img[from];
      data[to + 1] = clear ? mg : img[from + 1];
      data[to + 2] = clear ? mb : img[from + 2];
      data[to + 3] = img[from + 3];
    }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  // its smaller versions (for cards seen from afar) made here, keeping as much leaf: a graphics
  // card's own would let thin leaves and needles fade below the cut-out and vanish at a distance
  map.mipmaps = coverageMipmaps(data, size, [mr, mg, mb]);
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  // alpha to coverage: the leaves' edges smoothed by the renderer's antialiasing, not cut hard
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85 });
  // blossom glows a little in its own colours (pink pink, the leaves among it green): petals
  // in the shade stay bright, as light shining through them keeps them
  if (flowers) {
    m.emissive = new THREE.Color("#ffffff");
    m.emissiveMap = map;
    m.emissiveIntensity = 0.3;
  }
  return m;
}

/** The share of a texture's pixels solid enough to show (alpha over the cut-out). */
const CUT = 0.3 * 255;
function coverage(d: Uint8Array, scale = 1): number {
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] * scale > CUT) n++;
  return n / (d.length / 4);
}

/**
 * Mipmaps that keep a leaf texture's coverage: each level averages the one above (colour
 * weighted by alpha, so see-through pixels don't tint it), then its alpha is scaled until as
 * large a share shows through the cut-out as in the full texture.
 */
function coverageMipmaps(base: Uint8Array, size: number, fill: [number, number, number]): { data: Uint8Array; width: number; height: number }[] {
  const target = coverage(base);
  const levels = [{ data: base, width: size, height: size }];
  let prev = base;
  for (let w = size >> 1; w >= 1; w >>= 1) {
    const pw = w * 2;
    const next = new Uint8Array(w * w * 4);
    for (let y = 0; y < w; y++)
      for (let x = 0; x < w; x++) {
        let [r, g, b, a] = [0, 0, 0, 0];
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const i = ((y * 2 + dy) * pw + x * 2 + dx) * 4;
          const al = prev[i + 3];
          r += prev[i] * al;
          g += prev[i + 1] * al;
          b += prev[i + 2] * al;
          a += al;
        }
        const o = (y * w + x) * 4;
        if (a > 0) [next[o], next[o + 1], next[o + 2]] = [r / a, g / a, b / a];
        else [next[o], next[o + 1], next[o + 2]] = fill;
        next[o + 3] = a / 4;
      }
    // as much leaf as the full texture: the alpha scale found by halving the range
    let [lo, hi] = [1, 16];
    if (coverage(next) < target) {
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (coverage(next, mid) < target) lo = mid;
        else hi = mid;
      }
      for (let i = 3; i < next.length; i += 4) next[i] = Math.min(255, next[i] * hi);
    }
    levels.push({ data: next, width: w, height: w });
    prev = next;
  }
  return levels;
}

/** Cards gathered into one geometry: squares with their texture coordinates, normals out of their clump. */
export class Cards {
  /** How far the normals lean up from the clump's outward: more for thin petals light shines through. */
  constructor(private up = 0.5) {}
  private pos: number[] = [];
  private uv: number[] = [];
  private nor: number[] = [];
  /** A card `size` across, centred at p, turned by (rx, ry, rz); its normals from `centre` outwards (and a little up). */
  add(p: THREE.Vector3, size: number, rx: number, ry: number, rz: number, centre: THREE.Vector3, mirror = false, cell?: [number, number]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
    const h = size / 2;
    const corners = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyQuaternion(q).add(p));
    const full = mirror ? [[1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
    // one square of a 2 × 2 grid (single leaves): its column and row on the canvas, its bottom
    // (the leaf's stalk) at the card's bottom (the texture is the canvas unflipped: v 0 its top row)
    const uvs = cell ? full.map(([u, w]) => [(cell[0] + u) / 2, (cell[1] + 1 - w) / 2]) : full;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const c = corners[i];
      this.pos.push(c.x, c.y, c.z);
      this.uv.push(uvs[i][0], uvs[i][1]);
      const n = c.clone().sub(centre).normalize().add(new THREE.Vector3(0, this.up, 0)).normalize();
      this.nor.push(n.x, n.y, n.z);
    }
  }
  get empty() {
    return this.pos.length === 0;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}
