// Fitting the house between the card's buttons: moved aside where they would cover it, made a
// little smaller where that isn't enough.
import type { Vec2 } from "../model/types";

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The picture scaled about the middle of the card by `s`, then moved by `x`, `y` pixels. */
export interface Fit {
  s: number;
  x: number;
  y: number;
}

export const UNMOVED: Fit = { s: 1, x: 0, y: 0 };
export const mixFit = (a: Fit, b: Fit, t: number): Fit => (t >= 1 ? b : { s: a.s + (b.s - a.s) * t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
/** Not smaller than this: small rooms would be hard to tap. */
const LEAST = 0.75;
/** Pixels between the house and a button, and between the places tried at first. */
const GAP = 8;
const STEP = 12;

/** The points around all others (monotone chain). */
export function hull(points: Vec2[]): Vec2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const half = (list: Vec2[]) => {
    const out: Vec2[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}

const bounds = (pts: Vec2[]): Rect => {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};

/** Whether a convex shape and a rectangle share any point: no line parallel to a side of either keeps them apart. */
function touches(shape: Vec2[], box: Rect, r: Rect): boolean {
  if (box.right <= r.left || box.left >= r.right || box.bottom <= r.top || box.top >= r.bottom) return false;
  const corners: Vec2[] = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
  return !shape.some((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const n: Vec2 = [b[1] - a[1], a[0] - b[0]];
    const side = (p: Vec2) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];
    // (the shape lies on one side of each of its own edges)
    const inside = Math.sign(shape.reduce((most, p) => (Math.abs(side(p)) > Math.abs(most) ? side(p) : most), 0));
    return inside !== 0 && corners.every((c) => side(c) * inside <= 0);
  });
}

/**
 * Where to draw the house so that nothing covers it: `shapes` are its parts as they are on screen
 * (convex, pixels), `taken` what lies over it. As large and as near its place as it goes; where nothing
 * larger than three quarters fits, it stays as it is. What is `beside` it (gardens) stays on the card,
 * but may be covered.
 */
export function fitAround(shapes: Vec2[][], taken: Rect[], width: number, height: number, beside: Vec2[][] = []): Fit {
  const all = [...shapes, ...beside].flat();
  const over = taken.map((r) => ({ left: r.left - GAP, top: r.top - GAP, right: r.right + GAP, bottom: r.bottom + GAP })).filter((r) => r.right > 0 && r.bottom > 0 && r.left < width && r.top < height);
  if (!all.length || !over.length) return UNMOVED;
  const parts = shapes.map((shape) => ({ shape, box: bounds(shape) }));
  const free = ({ s, x, y }: Fit) => {
    // (the buttons moved the other way: the shapes stay as they are)
    const back = over.map((r) => ({ left: (r.left - x - width / 2) / s + width / 2, right: (r.right - x - width / 2) / s + width / 2, top: (r.top - y - height / 2) / s + height / 2, bottom: (r.bottom - y - height / 2) / s + height / 2 }));
    return !parts.some((p) => back.some((r) => touches(p.shape, p.box, r)));
  };
  if (free(UNMOVED)) return UNMOVED;
  const box = bounds(all);
  // how far it can go and stay on the card
  const range = (s: number, lo: number, hi: number, size: number) => [Math.min(0, GAP - ((lo - size / 2) * s + size / 2)), Math.max(0, size - GAP - ((hi - size / 2) * s + size / 2))];
  /** The free place nearest the middle, among steps around `x`, `y` (`far`: all there are). */
  const search = (s: number, x: number, y: number, step: number, far = Infinity): Fit | undefined => {
    const steps = (at: number, [from, to]: number[]) => {
      const out = [at];
      for (let d = step; d <= far && (at + d <= to || at - d >= from); d += step) out.push(at + d, at - d);
      return out.filter((v) => v >= from && v <= to);
    };
    const ys = steps(y, range(s, box.top, box.bottom, height));
    const places = steps(x, range(s, box.left, box.right, width)).flatMap((a) => ys.map((b) => ({ s, x: a, y: b })));
    return places.sort((a, b) => a.x ** 2 + a.y ** 2 - b.x ** 2 - b.y ** 2).find(free);
  };
  // roughly first, then to the per cent and a few pixels around there: a little change of the house or the
  // buttons moves it only a little
  for (let k = 20; k >= LEAST * 20; k--) {
    const found = search(k / 20, 0, 0, STEP);
    if (!found) continue;
    for (let more = k < 20 ? 4 : 0; more >= 0; more--) {
      const finer = search(k / 20 + more / 100, found.x, found.y, STEP / 6, STEP);
      if (finer) return finer;
    }
    return found;
  }
  return UNMOVED;
}
