// A DXF drawing (an architect's CAD plan, exported as text DXF) to a Homeslice house: closed
// polylines become rooms; where the walls are drawn as loose lines, the areas they close off
// do. Rooms are named by a text inside them. The drawing's units ($INSUNITS) give the scale,
// or its size does when it names none. DXF's y points up: flipped, so north stays up.
import { closedFaces } from "../model/faces";
import { bbox, edgeNormal, normalizeOrientation, offsetEdges, pointInPolygon, signedArea } from "../model/geometry";
import type { HouseInput, LevelInput, RoomInput, Vec2 } from "../model/types";
import { onWallCentres } from "./outer-faces";
import { withOutlines } from "./outline";

export interface DxfDrawing {
  /** Metres per drawing unit, and whether the drawing said so (else it was guessed from its size). */
  scale: number;
  unitsGiven: boolean;
  /** Straight pieces of every line, polyline and arc, in drawing units. */
  segments: [Vec2, Vec2][];
  /** Closed polylines. */
  closed: Vec2[][];
  texts: { at: Vec2; text: string }[];
}

// $INSUNITS: inches, feet, millimetres, centimetres, metres
const UNITS: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 };

/** The text of an MTEXT without its formatting (\P new paragraphs, {\f…;} fonts, \~ spaces). */
const plainText = (s: string) =>
  s
    .replace(/\\P/gi, " ")
    .replace(/\\[A-Za-z][^;\\{}]*;/g, "")
    .replace(/\\~/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** An arc as straight pieces (angles in degrees, counter-clockwise as DXF draws them). */
function arcPoints(c: Vec2, r: number, from: number, to: number): Vec2[] {
  let sweep = to - from;
  while (sweep <= 0) sweep += 360;
  const n = Math.max(2, Math.ceil(sweep / 15));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + (sweep * i) / n) * Math.PI) / 180;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as Vec2;
  });
}

/** The drawing's lines, closed shapes and texts (model space; blocks are not opened). */
export function readDxf(text: string): DxfDrawing {
  const lines = text.split(/\r?\n/);
  if (lines.length < 4 || !lines.some((l) => l.trim() === "SECTION")) throw new Error("Not a DXF drawing (a DWG must be saved as DXF first).");
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  let units: number | undefined;
  const at = pairs.findIndex(([c, v]) => c === 9 && v === "$INSUNITS");
  if (at >= 0 && pairs[at + 1]?.[0] === 70) units = UNITS[Number(pairs[at + 1][1])];
  // the entities, each its type and its group codes
  const start = pairs.findIndex(([c, v], i) => c === 2 && v === "ENTITIES" && pairs[i - 1]?.[1] === "SECTION");
  if (start < 0) throw new Error("This DXF has no drawing in it.");
  const entities: { type: string; codes: [number, string][] }[] = [];
  for (let i = start + 1; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c !== 0) {
      entities.at(-1)?.codes.push(pairs[i]);
      continue;
    }
    if (v === "ENDSEC") break;
    entities.push({ type: v, codes: [] });
  }
  const segments: [Vec2, Vec2][] = [];
  const closed: Vec2[][] = [];
  const texts: { at: Vec2; text: string }[] = [];
  const num = (codes: [number, string][], code: number, fallback = 0) => {
    const p = codes.find(([c]) => c === code);
    return p ? Number(p[1]) : fallback;
  };
  const chain = (points: Vec2[], isClosed: boolean) => {
    for (let k = 0; k + 1 < points.length; k++) segments.push([points[k], points[k + 1]]);
    if (isClosed && points.length > 2) {
      segments.push([points.at(-1)!, points[0]]);
      closed.push(points);
    }
  };
  for (let i = 0; i < entities.length; i++) {
    const { type, codes } = entities[i];
    if (type === "LINE") segments.push([[num(codes, 10), num(codes, 20)], [num(codes, 11), num(codes, 21)]]);
    else if (type === "LWPOLYLINE") {
      const points: Vec2[] = [];
      for (const [c, v] of codes) {
        if (c === 10) points.push([Number(v), 0]);
        else if (c === 20 && points.length) points[points.length - 1][1] = Number(v);
      }
      chain(points, (num(codes, 70) & 1) === 1);
    } else if (type === "POLYLINE") {
      // its corners are the VERTEX entities after it, up to SEQEND
      const points: Vec2[] = [];
      while (entities[i + 1]?.type === "VERTEX") {
        i++;
        points.push([num(entities[i].codes, 10), num(entities[i].codes, 20)]);
      }
      chain(points, (num(codes, 70) & 1) === 1);
    } else if (type === "ARC") chain(arcPoints([num(codes, 10), num(codes, 20)], num(codes, 40), num(codes, 50), num(codes, 51)), false);
    else if (type === "TEXT" || type === "MTEXT") {
      const raw = [...codes.filter(([c]) => c === 3).map(([, v]) => v), codes.find(([c]) => c === 1)?.[1] ?? ""].join("");
      const t = plainText(raw);
      if (t) texts.push({ at: [num(codes, 10), num(codes, 20)], text: t });
    }
  }
  if (!segments.length) throw new Error("No lines in this drawing.");
  // no units named: a house is some metres wide, so a big number is millimetres or centimetres
  let scale = units ?? 1;
  if (!units) {
    const { min, max } = bbox(segments.flat());
    const wide = Math.max(max[0] - min[0], max[1] - min[1]);
    scale = wide > 2000 ? 0.001 : wide > 200 ? 0.01 : 1;
  }
  return { scale, unitsGiven: !!units, segments, closed, texts };
}

export interface DxfImport {
  house: HouseInput;
  rooms: number;
  /** Whether the scale was guessed (the drawing named no units). */
  guessed: boolean;
}

const slug = (name: string, taken: Set<string>) => {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "room";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  taken.add(id);
  return id;
};

/** A label that names a room, not a measure ("12.5 m²", "2.40") or a number. */
const isName = (t: string) => /\p{L}/u.test(t) && !/^\s*[\d.,]+\s*(m²|m2|qm|sqm|sq ft|m)?\s*$/i.test(t);

/** How far a line lies out from a room's edge, parallel and beside it (null if it doesn't). */
function outFrom(a: Vec2, b: Vec2, normal: Vec2, c: Vec2, d: Vec2): number | null {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const len2 = Math.hypot(d[0] - c[0], d[1] - c[1]);
  if (len < 0.2 || len2 < 0.2) return null;
  const u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const v: Vec2 = [(d[0] - c[0]) / len2, (d[1] - c[1]) / len2];
  if (Math.abs(u[0] * v[1] - u[1] * v[0]) > 0.02) return null;
  const dist = (c[0] - a[0]) * normal[0] + (c[1] - a[1]) * normal[1];
  // beside it: overlapping along the edge by 20 cm at least
  const [t0, t1] = [(c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1], (d[0] - a[0]) * u[0] + (d[1] - a[1]) * u[1]];
  const overlap = Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
  return dist > 0.01 && dist <= 0.6 && overlap > 0.2 ? dist : null;
}

/**
 * Rooms drawn on their walls' inner faces, grown to where a house file has them: halfway to
 * the room across an inner wall, and out to the outer face of an outside wall (the farthest line
 * drawn beside it, or `outside` metres if none is), which `onWallCentres` then puts on the wall's centre.
 */
export function ontoWalls(rooms: Vec2[][], lines: [Vec2, Vec2][], outside = 0): Vec2[][] {
  return rooms.map((poly, r) =>
    offsetEdges(
      poly,
      poly.map((a, i) => {
        const b = poly[(i + 1) % poly.length];
        const n = edgeNormal(poly, i);
        const across = rooms.flatMap((q, k) => (k === r ? [] : q.map((c, j) => outFrom(a, b, n, c, q[(j + 1) % q.length])))).filter((x): x is number => x !== null);
        if (across.length) return Math.min(...across) / 2;
        const out = lines.map(([c, d]) => outFrom(a, b, n, c, d)).filter((x): x is number => x !== null);
        return out.length ? Math.max(...out) : outside;
      }),
    ).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as Vec2),
  );
}

/** The house in a DXF drawing: one level, a room per closed shape or per area its walls close off. */
export function dxfToHouse(text: string, id = "home"): DxfImport {
  const d = readDxf(text);
  const { min, max } = bbox(d.segments.flat());
  const toPlan = ([x, y]: Vec2): Vec2 => [Math.round((x - min[0]) * d.scale * 100) / 100, Math.round((max[1] - y) * d.scale * 100) / 100];
  const total = (max[0] - min[0]) * (max[1] - min[1]) * d.scale * d.scale;
  const area = (p: Vec2[]) => Math.abs(signedArea(p));
  // a room: more than a square metre, not the frame round the drawing, not a thin strip (a wall drawn with two lines)
  const roomLike = (p: Vec2[]) => {
    const a = area(p);
    let perimeter = 0;
    for (let i = 0; i < p.length; i++) perimeter += Math.hypot(p[(i + 1) % p.length][0] - p[i][0], p[(i + 1) % p.length][1] - p[i][1]);
    return a >= 1 && a <= total * 0.85 && a / (perimeter / 2) > 0.5;
  };
  let shapes = d.closed.map((p) => normalizeOrientation(p.map(toPlan))).filter(roomLike);
  // the house's outline drawn round its rooms is not a room
  shapes = shapes.filter((p) => shapes.filter((q) => q !== p && q.every((pt) => pointInPolygon(pt, p))).length < 2);
  const lines = d.segments.map(([a, b]) => [toPlan(a), toPlan(b)] as [Vec2, Vec2]);
  if (!shapes.length) {
    // walls as loose lines: the areas they close off
    shapes = closedFaces(lines, 1, 0.05)
      .map((p) => normalizeOrientation(p))
      .filter(roomLike);
  }
  if (!shapes.length) throw new Error("No rooms found: the drawing has no closed shapes.");
  // (named by the texts inside them as drawn, before they grow into the walls)
  const drawn = shapes;
  shapes = ontoWalls(shapes, lines);
  const texts = d.texts.map((t) => ({ at: toPlan(t.at), text: t.text })).filter((t) => isName(t.text));
  const taken = new Set<string>();
  const rooms: RoomInput[] = shapes.map((polygon, i) => {
    const label = texts.find((t) => pointInPolygon(t.at, drawn[i]))?.text;
    const name = label ?? `Room ${i + 1}`;
    return { id: slug(name, taken), name, polygon };
  });
  const level: LevelInput = { id: "ground", name: "Ground floor", rooms };
  // (measured on the outside, like the other importers' plans: see outer-faces.ts)
  const house = withOutlines<HouseInput>({ schema: 1, id, levels: [level] }, () => shapes);
  return { house: onWallCentres(house), rooms: rooms.length, guessed: !d.unitsGiven };
}
