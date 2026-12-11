// An iPhone or iPad room scan (Apple's RoomPlan) to a Homeslice house. A scan is boxes:
// walls, doors, windows and openings, and the furniture it recognised (16 kinds), each with
// its size, place and turn; newer scans add each room's floor outline. Read from the USDZ
// RoomPlan exports (parts known by their names) or from its JSON (CapturedRoom, as apps
// export it). The scan has no compass: it is turned so its walls run north–south and
// east–west, and the plan's north is set afterwards like any other.
import * as THREE from "three";
import { closedFaces } from "../model/faces";
import { bbox, normalizeOrientation, pointInPolygon, signedArea } from "../model/geometry";
import type { FurnitureInput, FurnitureType, HouseInput, LevelInput, OpeningInput, RoomInput, Vec2 } from "../model/types";
import { ontoWalls } from "./dxf";
import { onWallCentres } from "./outer-faces";
import { withOutlines } from "./outline";
import { placeOnRoom } from "./sweethome";

export type ScanKind = "wall" | "door" | "window" | "opening" | "floor" | "object";

/** One part of a scan, in the scan's metres (y up). */
export interface ScanPart {
  kind: ScanKind;
  /** Objects: what RoomPlan took it for (storage, sofa, refrigerator…). */
  category?: string;
  center: [number, number, number];
  /** Along its own x (a wall's length, a door's width), up, and its own z (depth). */
  size: [number, number, number];
  /** Where its own x points on the floor: radians from the scan's x towards its z. */
  yaw: number;
  /** Floors: the outline on the floor (x, z). */
  corners?: Vec2[];
}

export interface Scan {
  parts: ScanPart[];
  /** Rooms the scan named (iOS 17: living room, bedroom…), where. */
  sections: { label: string; at: Vec2 }[];
}

const OBJECTS = ["bathtub", "bed", "chair", "dishwasher", "fireplace", "oven", "refrigerator", "sink", "sofa", "stairs", "storage", "stove", "table", "television", "toilet", "washerdryer"];
// a part's name: its kind or category and a number (Wall0, Door_1, Storage3)
const PART = new RegExp(`^(wall|door|window|opening|floor|${OBJECTS.join("|")}|washer_dryer)[_ ]?\\d+`, "i");

/** A RoomPlan 4×4 transform (column-major, flat or as four columns): its place and where its x points. */
function placeOf(t: unknown): { at: [number, number, number]; yaw: number } {
  const flat = Array.isArray(t) ? (t.flat(2) as number[]) : [];
  if (flat.length !== 16) return { at: [0, 0, 0], yaw: 0 };
  return { at: [flat[12], flat[13], flat[14]], yaw: Math.atan2(flat[2], flat[0]) };
}

/** A category as RoomPlan's JSON writes it: `{"storage": {}}` (or a plain string). */
const categoryOf = (c: unknown) => (typeof c === "string" ? c : c && typeof c === "object" ? Object.keys(c)[0] : undefined)?.toLowerCase();

/** A scan from RoomPlan's JSON (CapturedRoom, or a CapturedStructure with its rooms). */
export function scanFromJson(json: unknown): Scan {
  const data = json as Record<string, unknown>;
  const rooms = Array.isArray(data.rooms) ? (data.rooms as Record<string, unknown>[]) : [data];
  const parts: ScanPart[] = [];
  const sections: Scan["sections"] = [];
  for (const room of rooms) {
    const surfaces = (key: string, kind: ScanKind) => {
      for (const s of (Array.isArray(room[key]) ? room[key] : []) as Record<string, unknown>[]) {
        const { at, yaw } = placeOf(s.transform);
        const d = (s.dimensions as number[] | undefined) ?? [0, 0, 0];
        // a floor's outline: its corners in its own frame, turned and moved like it
        const corners = Array.isArray(s.polygonCorners)
          ? (s.polygonCorners as number[][]).map(([x, , z]) => [at[0] + x * Math.cos(yaw) - (z ?? 0) * Math.sin(yaw), at[2] + x * Math.sin(yaw) + (z ?? 0) * Math.cos(yaw)] as Vec2)
          : undefined;
        parts.push({ kind, center: at, size: [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0], yaw, ...(corners && corners.length > 2 ? { corners } : {}) });
      }
    };
    surfaces("walls", "wall");
    surfaces("doors", "door");
    surfaces("windows", "window");
    surfaces("openings", "opening");
    surfaces("floors", "floor");
    for (const o of (Array.isArray(room.objects) ? room.objects : []) as Record<string, unknown>[]) {
      const { at, yaw } = placeOf(o.transform);
      const d = (o.dimensions as number[] | undefined) ?? [0, 0, 0];
      parts.push({ kind: "object", category: categoryOf(o.category), center: at, size: [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0], yaw });
    }
    for (const s of (Array.isArray(room.sections) ? room.sections : []) as Record<string, unknown>[]) {
      const c = s.center as number[] | undefined;
      const label = categoryOf(s.label);
      if (c && label) sections.push({ label, at: [c[0], c[2]] });
    }
  }
  if (!parts.some((p) => p.kind === "wall")) throw new Error("Not a room scan: no walls in it.");
  return { parts, sections };
}

/** A floor mesh's outline: its edges used by one triangle only, joined into a ring (x, z). */
function outlineOf(mesh: THREE.Mesh): Vec2[] | undefined {
  const pos = mesh.geometry.attributes.position;
  const index = mesh.geometry.index;
  const v = new THREE.Vector3();
  const point = (i: number): Vec2 => {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    return [v.x, v.z];
  };
  const key = (p: Vec2) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`;
  const count = new Map<string, [Vec2, Vec2, number]>();
  const n = index ? index.count : pos.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const tri = [0, 1, 2].map((k) => point(index ? index.getX(t + k) : t + k));
    for (let k = 0; k < 3; k++) {
      const [a, b] = [tri[k], tri[(k + 1) % 3]];
      const id = [key(a), key(b)].sort().join("|");
      const e = count.get(id);
      if (e) e[2]++;
      else count.set(id, [a, b, 1]);
    }
  }
  const edges = [...count.values()].filter((e) => e[2] === 1);
  if (edges.length < 3) return undefined;
  const ring: Vec2[] = [edges[0][0], edges[0][1]];
  edges.splice(0, 1);
  while (edges.length) {
    const end = key(ring.at(-1)!);
    const i = edges.findIndex((e) => key(e[0]) === end || key(e[1]) === end);
    if (i < 0) break;
    const [a, b] = edges.splice(i, 1)[0];
    ring.push(key(a) === end ? b : a);
  }
  if (key(ring.at(-1)!) === key(ring[0])) ring.pop();
  return ring.length > 2 ? ring : undefined;
}

/** A scan from the 3D model RoomPlan exports (USDZ, loaded): its parts known by their names. */
export function scanFromObject(root: THREE.Object3D): Scan {
  root.updateMatrixWorld(true);
  const parts: ScanPart[] = [];
  const visit = (o: THREE.Object3D) => {
    const m = PART.exec(o.name);
    if (!m) {
      o.children.forEach(visit);
      return;
    }
    const word = m[1].toLowerCase().replace("_", "");
    const kind: ScanKind = ["wall", "door", "window", "opening", "floor"].includes(word) ? (word as ScanKind) : "object";
    // its box in its own frame (all its meshes), then where that is and how big
    const inverse = o.matrixWorld.clone().invert();
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    let floorMesh: THREE.Mesh | undefined;
    o.traverse((c) => {
      if (!(c instanceof THREE.Mesh) || !c.geometry.attributes.position) return;
      floorMesh ??= c;
      const toPart = inverse.clone().multiply(c.matrixWorld);
      const pos = c.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(toPart));
    });
    if (box.isEmpty()) return;
    const scale = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    o.matrixWorld.decompose(new THREE.Vector3(), turn, scale);
    const size = box.getSize(new THREE.Vector3()).multiply(scale);
    const center = box.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld);
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(turn);
    const corners = kind === "floor" && floorMesh ? outlineOf(floorMesh) : undefined;
    parts.push({ kind, ...(kind === "object" ? { category: word } : {}), center: [center.x, center.y, center.z], size: [size.x, size.y, size.z], yaw: Math.atan2(x.z, x.x), ...(corners ? { corners } : {}) });
  };
  visit(root);
  if (!parts.some((p) => p.kind === "wall")) throw new Error("Not a room scan: no walls in it.");
  return { parts, sections: [] };
}

/** Our piece for what RoomPlan recognised (its size decides between a bed and a single bed…); null: left out. */
function furnitureFor(category: string | undefined, [w, h, d]: [number, number, number]): FurnitureType | null {
  switch (category) {
    case "bathtub": return "bathtub";
    case "bed": return Math.min(w, d) < 1.2 ? "bed_single" : "bed";
    case "chair": return "chair";
    case "dishwasher":
    case "oven":
    case "stove": return "kitchen";
    case "refrigerator": return "fridge";
    case "sink": return "sink";
    case "sofa": return "sofa";
    case "storage": return h > 1.5 ? "wardrobe" : "shelf";
    case "table": return h < 0.55 ? "coffee_table" : "table";
    case "television": return "tv";
    case "toilet": return "toilet";
    case "washerdryer": return "washer";
    case "fireplace": return "item";
    // stairs lead to another floor: drawn as stairs, not furniture
    default: return null;
  }
}

const NAMES: Record<string, string> = { livingroom: "Living room", bedroom: "Bedroom", kitchen: "Kitchen", bathroom: "Bathroom", diningroom: "Dining room" };

const slug = (name: string, taken: Set<string>) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "room";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  taken.add(id);
  return id;
};

export interface ScanImport {
  house: HouseInput;
  rooms: number;
  openings: number;
  furniture: number;
}

/** The house in a scan: one floor, its rooms, doors and windows in their walls, its furniture. */
export function scanToHouse(scan: Scan, id = "home"): ScanImport {
  const walls = scan.parts.filter((p) => p.kind === "wall");
  // the walls' main direction (lengths weighing in; a quarter turn is the same direction)
  const [s4, c4] = walls.reduce(([s, c], w) => [s + w.size[0] * Math.sin(4 * w.yaw), c + w.size[0] * Math.cos(4 * w.yaw)], [0, 0]);
  const theta = Math.atan2(s4, c4) / 4;
  const turn = ([x, z]: Vec2): Vec2 => [x * Math.cos(-theta) - z * Math.sin(-theta), x * Math.sin(-theta) + z * Math.cos(-theta)];
  const ends = (p: ScanPart): [Vec2, Vec2] => {
    const [dx, dz] = [(Math.cos(p.yaw) * p.size[0]) / 2, (Math.sin(p.yaw) * p.size[0]) / 2];
    return [turn([p.center[0] - dx, p.center[2] - dz]), turn([p.center[0] + dx, p.center[2] + dz])];
  };
  const raw = walls.map(ends);
  const { min } = bbox(raw.flat());
  const round = (v: number) => Math.round(v * 100) / 100;
  const plan = ([x, z]: Vec2): Vec2 => [round(x - min[0]), round(z - min[1])];
  const segs = raw.map(([a, b]) => [plan(a), plan(b)] as [Vec2, Vec2]);
  const area = (p: Vec2[]) => Math.abs(signedArea(p));
  // rooms: the floors' outlines, else what the walls close off (corners a little apart are joined), else the walls' box
  let shapes = scan.parts.filter((p) => p.kind === "floor" && p.corners).map((p) => normalizeOrientation(p.corners!.map((c) => plan(turn(c)))));
  if (!shapes.length) shapes = closedFaces(segs, 1, 0.25).map((p) => normalizeOrientation(p));
  shapes = shapes.filter((p) => area(p) >= 1);
  if (!shapes.length) {
    const b = bbox(segs.flat());
    shapes = [[b.min, [b.max[0], b.min[1]], b.max, [b.min[0], b.max[1]]]];
  }
  // the scan sees the walls' inside faces: grown halfway to the next room, or by an outside wall
  const grown = ontoWalls(shapes, segs, 0.36);
  const floorY = Math.min(...walls.map((w) => w.center[1] - w.size[1] / 2));
  const height = Math.max(...walls.map((w) => w.size[1]));
  const taken = new Set<string>();
  const sections = scan.sections.map((s) => ({ label: s.label, at: plan(turn(s.at)) }));
  const rooms: (RoomInput & { poly: Vec2[] })[] = grown.map((poly, i) => {
    const label = sections.find((s) => pointInPolygon(s.at, shapes[i]))?.label;
    const name = (label && (NAMES[label] ?? label)) ?? (grown.length === 1 ? "Room" : `Room ${i + 1}`);
    return { id: slug(name, taken), name, polygon: poly, poly };
  });
  // doors, windows and openings on the room side they sit on
  const openings: OpeningInput[] = [];
  for (const p of scan.parts.filter((x) => x.kind === "door" || x.kind === "window" || x.kind === "opening")) {
    const [a, b] = ends(p).map(plan);
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const at = placeOnRoom(rooms.map((r) => ({ id: r.id, poly: r.poly })), mid, Math.atan2(b[1] - a[1], b[0] - a[0]));
    if (!at) continue;
    const width = round(p.size[0]);
    const sill = round(Math.max(0, p.center[1] - p.size[1] / 2 - floorY));
    const type = p.kind === "door" ? "door" : p.kind === "opening" ? "opening" : "window";
    openings.push({ room: at.room, side: at.side, at: Math.max(0, round(at.at - width / 2)), width, ...(type !== "window" ? { type } : {}), height: round(p.size[1]), ...(type === "window" ? { sill } : {}) });
  }
  // furniture in the room it stands in, from the room's corner, turned as it stood
  let furniture = 0;
  for (const p of scan.parts.filter((x) => x.kind === "object")) {
    const type = furnitureFor(p.category, p.size);
    if (!type) continue;
    const at = plan(turn([p.center[0], p.center[2]]));
    const room = rooms.find((r) => pointInPolygon(at, r.poly));
    if (!room) continue;
    const corner = bbox(room.poly).min;
    let rotation = (((p.yaw - theta) * 180) / Math.PI + 720) % 360;
    // nearly square to the walls: square to them
    const square = Math.round(rotation / 90) * 90;
    if (Math.abs(rotation - square) < 8) rotation = square % 360;
    const piece: FurnitureInput = {
      type,
      at: [round(at[0] - corner[0]), round(at[1] - corner[1])],
      size: [round(p.size[0]), round(p.size[2])],
      height: round(p.size[1]),
      ...(Math.round(rotation) ? { rotation: Math.round(rotation) } : {}),
      ...(p.center[1] - p.size[1] / 2 - floorY > 0.1 ? { elevation: round(p.center[1] - p.size[1] / 2 - floorY) } : {}),
    };
    (room.furniture ??= []).push(piece);
    furniture++;
  }
  const level: LevelInput = { id: "ground", name: "Ground floor", height: round(height), rooms: rooms.map(({ poly: _p, ...r }) => r), ...(openings.length ? { openings } : {}) };
  // (measured on the outside, like the other importers' plans: see outer-faces.ts)
  const house = withOutlines<HouseInput>({ schema: 1, id, name: "Scanned home", levels: [level] }, () => grown);
  return { house: onWallCentres(house), rooms: rooms.length, openings: openings.length, furniture };
}

/** The house in a room scan file: RoomPlan's USDZ (or USD) or its JSON. */
export async function roomScanToHouse(bytes: ArrayBuffer, name: string, id = "home"): Promise<ScanImport> {
  if (/\.json$/i.test(name)) return scanToHouse(scanFromJson(JSON.parse(new TextDecoder().decode(bytes))), id);
  const { USDLoader } = await import("three/examples/jsm/loaders/USDLoader.js");
  const root = new USDLoader().parse(bytes) as THREE.Object3D;
  return scanToHouse(scanFromObject(root), id);
}
