// Turns the short input form into the expanded model: resolves grid names, rectangles,
// defaults and elevations. Problems are collected as issues instead of thrown, so a
// partly broken file still renders and the user sees every problem at once.

import { lineMiddle, pointsBox, ringArea } from "./lines";

/** The size of the box round an area's corners (its width east, its depth south). */
const areaSize = (area: [number, number][]): [number, number] | undefined => {
  const { min, max } = pointsBox(area);
  return max[0] - min[0] > 0 && max[1] - min[1] > 0 ? [max[0] - min[0], max[1] - min[1]] : undefined;
};
import { roomsOutlines } from "./faces";
import { climbOf, climbsTowards } from "./steps";
import { bbox, bendEdges, edges, labelPoint, normalizeOrientation, offsetEdges, outwardNormal, pointInPolygon, rectPolygon, sideOf, signedArea } from "./geometry";
import { facadeHalves } from "./walls";
import { FURNITURE } from "./furniture";
import { FLOOR_FINISHES, ROOF_FINISHES, TEXTURE_REF, WALL_FINISHES } from "./finishes";
import { ALL_DESIGNS, OPENING_COLORS, OPENING_HEADS, OPENING_STYLES, designsFor, headsFor } from "./opening-design";
import { isSeasonSpec, SEASONS } from "./seasons";
import { checkInfo, PHOTO } from "./info";

/** A furniture model reference (see FurnitureInput.model). */
// kenney:<name> was a bundled model; such pieces now show their type's built-in piece
const MODEL_REF = /^(builtin|(kenney|polyhaven|custom|modern|piece):[A-Za-z0-9_-]+)$/;
/** How a light can look (see LightInput.type). */
export const LIGHT_TYPES: LightType[] = ["lamp", "spot", "strip", "indirect"];
import type {
  Ground,
  DormerInput,
  RoofPart,
  RoofWindowInput,
  FurnitureInput,
  Coord,
  Energy,
  FurnitureType,
  House,
  HouseInput,
  Issue,
  Level,
  LightType,
  Opening,
  OpeningInput,
  OpeningStyle,
  OpeningType,
  Robot,
  Room, RoomInput,
  Building,
  Section,
  ShapeInput,
  Side,
  Vec2,
  Vertical,
  WallThickness,
} from "./types";
import { ROOM_READINGS } from "./types";

export const DEFAULTS = {
  levelHeight: 2.6,
  slab: 0.25,
  walls: { exterior: 0.36, interior: 0.12, party: 0.24 } satisfies WallThickness,
  floor: { room: "wood", outdoor: "lawn", void: "none" },
  opening: {
    window: { sill: 0.9, height: 1.3 },
    door: { sill: 0, height: 2.1 },
    garage_door: { sill: 0, height: 2.1 },
    opening: { sill: 0, height: 2.1 },
  } satisfies Record<OpeningType, { sill: number; height: number }>,
};

const SIDES = ["north", "south", "east", "west"];
/** A built-in finish of the list, a Poly Haven texture or an uploaded picture. */
const finishOk = (v: unknown, list: string[]) => typeof v === "string" && (list.includes(v) || TEXTURE_REF.test(v));
const FLOOR_HINT = "a floor finish like wood, oak_herringbone or tile_white (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>";
const ROOF_HINT = "a roof covering like roof_clay, roof_slate or roof_metal (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>";
const WALL_HINT = "a wall finish like paint_white, acoustic_oak or brick_red (see the catalogue), polyhaven:<texture> or photo:<file>@<metres>";
const OPENING_TYPES = Object.keys(DEFAULTS.opening);
const BLIND_STYLES = ["roller", "venetian"];
const COVER_STYLES = ["roller", "venetian"];

export interface ExpandResult {
  house: House | null;
  issues: Issue[];
}

/** An opening's kind and the way it opens, with the defaults per type. */
function look(o: Pick<OpeningInput, "style" | "hinge" | "swing" | "width" | "split" | "tip" | "design" | "color" | "head" | "shutters">, type: OpeningType, height: number): Pick<Opening, "style" | "hinge" | "swing" | "split" | "tip" | "design" | "color" | "head" | "shutters"> {
  // wide windows and doors have two leaves unless they say otherwise
  const fallback: OpeningStyle = type === "opening" ? "square" : (type === "window" && o.width > 1.3) || (type === "door" && o.width > 1.4) ? "double" : "single";
  const split = typeof o.split === "number" && o.split > 0 && o.split < height ? o.split : height / 2;
  // a triangle is a window's shape (a door or a plain opening can't be one), and so are the newer kinds only their own type's
  const older: OpeningStyle[] = ["single", "double", "triple", "fixed", "split", "split_single", "top_hung", "sliding", "sliding_glass", "lift_slide", "glass", "glass_double", "entrance_strip", "entrance_panes", "entrance_sidelight", "square", "arch"];
  const style = o.style && (older.includes(o.style) || OPENING_STYLES[type].includes(o.style)) ? o.style : fallback;
  const tip = typeof o.tip === "number" && o.tip >= 0 && o.tip <= 1 ? o.tip : 0.5;
  // (nor has a kind a design or a head it can't have)
  const design = designsFor(type, style).find((d) => d === o.design);
  const head = headsFor(type, style).find((x) => x === o.head);
  const color = type === "opening" ? undefined : o.color;
  return { style, hinge: o.hinge === "right" ? "right" : "left", swing: o.swing === "out" ? "out" : "in", split, tip, ...(design ? { design } : {}), ...(head ? { head } : {}), ...(color ? { color } : {}), ...(o.shutters && type === "window" ? { shutters: o.shutters } : {}) };
}
/** What is wrong with how a door or window is dressed: the field and what it may be. */
function badLook(o: Pick<OpeningInput, "design" | "color" | "head" | "shutters">): [string, string] | undefined {
  const may: [keyof typeof o, readonly string[]][] = [["design", ALL_DESIGNS], ["color", OPENING_COLORS], ["head", OPENING_HEADS], ["shutters", OPENING_COLORS]];
  for (const [key, list] of may) if (o[key] !== undefined && !list.includes(o[key]!)) return [key, `${key} must be one of ${list.join(", ")}, got ${JSON.stringify(o[key])}.`];
}

const energySlug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "item";

/** Rooms that are parts of another (`part_of`): what they take over from it. */
function joinParts(h: HouseInput, levels: Level[], err: (path: string, message: string) => void) {
  const inputs = new Map<string, RoomInput>(h.levels.flatMap((l) => (l?.rooms ?? []).filter((r) => r?.id && r.kind !== "void").map((r) => [`${l.id}/${r.id}`, r] as const)));
  const room = (key: string) => levels.flatMap((l) => l.rooms.filter((r) => `${l.id}/${r.id}` === key))[0];
  for (const li of h.levels)
    for (const ri of li?.rooms ?? []) {
      if (!ri?.id || ri.part_of === undefined) continue;
      const path = `levels.${li.id}.rooms.${ri.id}.part_of`;
      const own = `${li.id}/${ri.id}`;
      const key = typeof ri.part_of !== "string" ? "" : ri.part_of.includes("/") ? ri.part_of : `${li.id}/${ri.part_of}`;
      const main = inputs.get(key);
      if (!inputs.has(own)) err(path, "A void can't be part of a room.");
      else if (key === own) err(path, "A room can't be part of itself.");
      else if (!main) err(path, `part_of must be the id of a room on this level, or level/room on another, got ${JSON.stringify(ri.part_of)}.`);
      else if (main.part_of !== undefined) err(path, `"${ri.part_of}" is itself part of a room: name that one.`);
      else {
        const [part, whole] = [room(own), room(key)];
        if (!part || !whole) continue;
        part.partOf = key;
        if (part.areaId && part.areaId !== whole.areaId) continue;
        if (whole.areaId) Object.assign(part, { areaId: whole.areaId, sharesArea: true });
        if (whole.sensors) part.sensors = { ...whole.sensors, ...part.sensors };
        part.name = whole.name ?? whole.id;
      }
    }
}

export function expandHouse(input: unknown): ExpandResult {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ severity: "error", path, message });
  const warn = (path: string, message: string) => issues.push({ severity: "warning", path, message });
  // the house book's info on a piece, room or door/window: a broken one is reported and left out, never its owner
  const info = (raw: unknown, path: string) => {
    const r = checkInfo(raw, path);
    if (r.error) err(r.error.path, r.error.message);
    return r.info;
  };

  if (!input || typeof input !== "object") {
    err("", "The house file is empty or not a mapping.");
    return { house: null, issues };
  }
  // an older file (its outline on the walls' outer face) is read as it is meant
  const h = input as HouseInput;
  if (h.schema !== 2) err("schema", `Unsupported schema ${JSON.stringify(h.schema)}; expected 2.`);
  if (!Array.isArray(h.levels) || h.levels.length === 0) {
    err("levels", "A house needs at least one level.");
    return { house: null, issues };
  }

  const coord = (c: Coord, axis: "x" | "y", path: string): number => {
    if (typeof c === "number") return c;
    const v = h.grid?.[axis]?.[c];
    if (v === undefined) {
      const known = Object.keys(h.grid?.[axis] ?? {});
      err(path, `Unknown grid ${axis} axis "${c}"` + (known.length ? ` (known: ${known.join(", ")}).` : "; no grid defined."));
      return 0;
    }
    return v;
  };

  /** A rect's corners in their written order: north-west, north-east, south-east, south-west. */
  const polygonOfRect = (s: ShapeInput): Vec2[] => {
    const [x, y, w, d] = s.rect ?? [0, 0, 0, 0];
    const [x0, y0] = [coord(x, "x", "rect"), coord(y, "y", "rect")];
    return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + d], [x0, y0 + d]];
  };
  const shape = (s: ShapeInput | undefined, path: string): Vec2[] | null => {
    if (!s) return null;
    if (s.rect && s.polygon) warn(path, "Both rect and polygon given; using polygon.");
    if (s.polygon) {
      if (!Array.isArray(s.polygon) || s.polygon.length < 3) {
        err(`${path}.polygon`, "A polygon needs at least 3 points.");
        return null;
      }
      const pts = s.polygon.map(([x, y], i): Vec2 => [coord(x, "x", `${path}.polygon[${i}]`), coord(y, "y", `${path}.polygon[${i}]`)]);
      if (Math.abs(signedArea(pts)) < 1e-6) {
        err(`${path}.polygon`, "The polygon has no area (points on one line?).");
        return null;
      }
      return curved(s, pts, path);
    }
    if (s.rect) {
      const [x, y, w, d] = s.rect;
      if (!(w > 0 && d > 0)) {
        err(`${path}.rect`, `Width and depth must be positive, got ${w} × ${d}.`);
        return null;
      }
      return curved(s, rectPolygon(coord(x, "x", `${path}.rect`), coord(y, "y", `${path}.rect`), w, d), path);
    }
    return null;
  };
  /** A shape's curved edges bent (see ShapeInput.curves); null on a broken curve. */
  const curved = (s: ShapeInput, pts: Vec2[], path: string): Vec2[] | null => {
    if (s.curves === undefined) return normalizeOrientation(pts);
    if (!Array.isArray(s.curves)) {
      err(`${path}.curves`, "curves must be a list of {edge, bulge}.");
      return null;
    }
    for (const [i, c] of s.curves.entries()) {
      if (!(Number.isInteger(c?.edge) && c.edge >= 0 && c.edge < pts.length)) {
        err(`${path}.curves[${i}]`, `edge must be a corner number from 0 to ${pts.length - 1}.`);
        return null;
      }
      const a = pts[c.edge];
      const b = pts[(c.edge + 1) % pts.length];
      const half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
      if (!(typeof c.bulge === "number" && Math.abs(c.bulge) <= half + 1e-9)) {
        err(`${path}.curves[${i}]`, `bulge must be metres, at most half the edge (${Math.round(half * 100) / 100}).`);
        return null;
      }
    }
    return normalizeOrientation(bendEdges(pts, s.curves));
  };

  const walls: WallThickness = { ...DEFAULTS.walls, ...(h.walls ?? {}) };
  // `outline: auto`: each level's is the outer edge of its rooms; the house's (façades, roof) the lowest level's
  const autoHouse = h.outline === "auto";
  let houseOutline = autoHouse ? null : shape(h.outline as ShapeInput | undefined, "outline");
  const waiting: { level: Level; path: string }[] = [];
  if (h.facade !== undefined && !finishOk(h.facade, WALL_FINISHES)) err("facade", `facade must be ${WALL_HINT}, got ${JSON.stringify(h.facade)}.`);

  /** The pieces that can be laid along a line. */
  const LINE_TYPES: string[] = ["hedge", "fence", "garden_path", "water"];
  /** The pieces that can fill an area of their own shape. */
  const AREA_TYPES: string[] = ["water", "flower_bed", "garden_path"];
  const isLine = (v: unknown): v is [number, number][] => Array.isArray(v) && v.length >= 2 && v.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)));

  /** Pieces in a room or on a roof part: `at` from the shape's north-west corner (`min`). */
  const parseFurniture = (list: FurnitureInput[] | undefined, rp: string, min: Vec2) => {
    const furniture: Room["furniture"] = [];
    (list ?? []).forEach((fi, j) => {
      const fp = `${rp}.furniture.${j}`;
      const def = FURNITURE[fi?.type as FurnitureType];
      if (!def) return err(fp, `type must be one of ${Object.keys(FURNITURE).join(", ")}, got ${JSON.stringify(fi?.type)}.`);
      if (fi.line !== undefined) {
        if (!LINE_TYPES.includes(fi.type)) return err(fp, `line is for hedges, fences, paths and streams (type hedge, fence, garden_path or water), got ${JSON.stringify(fi.type)}.`);
        if (!isLine(fi.line)) return err(`${fp}.line`, "line must be at least two points [[x, y], [x, y], …], metres from the room's north-west corner.");
        const close = fi.line.findIndex((p, k) => k > 0 && Math.hypot(p[0] - fi.line![k - 1][0], p[1] - fi.line![k - 1][1]) < 0.2);
        if (close > 0) return err(`${fp}.line.${close}`, "line's points must be at least 0.2 m apart.");
      }
      if (fi.area !== undefined) {
        if (fi.line !== undefined) return err(fp, "A piece has line or area, not both.");
        if (!AREA_TYPES.includes(fi.type)) return err(fp, `area is for ponds, pools, flower beds and paths (type water, flower_bed or garden_path), got ${JSON.stringify(fi.type)}.`);
        if (!isLine(fi.area) || fi.area.length < 3) return err(`${fp}.area`, "area must be at least three corners [[x, y], [x, y], [x, y], …], metres from the room's north-west corner.");
        const close = fi.area.findIndex((p, k) => k > 0 && Math.hypot(p[0] - fi.area![k - 1][0], p[1] - fi.area![k - 1][1]) < 0.2);
        if (close > 0) return err(`${fp}.area.${close}`, "area's corners must be at least 0.2 m apart.");
        if (ringArea(fi.area) < 0.04) return err(`${fp}.area`, "The area has no room inside (corners on one line?).");
      }
      if (fi.smooth !== undefined && typeof fi.smooth !== "boolean") return err(fp, "smooth must be true or false.");
      if (!Array.isArray(fi.at) || fi.at.length !== 2) return err(fp, "at must be [metres east, metres south] of the room's north-west corner (the piece's centre).");
      const at = fi.at;
      // a house piece comes at its own size
      const own = typeof fi.model === "string" && fi.model.startsWith("piece:") ? h.pieces?.find((x) => x.id === fi.model!.slice(6)) : undefined;
      const size = fi.size ?? (own ? [own.size[0], own.size[1]] : def.size);
      if (!(size[0] > 0 && size[1] > 0)) return err(fp, "size must be [width, depth] in metres.");
      const mount = fi.mount ?? def.mount ?? "floor";
      if (!["floor", "wall", "ceiling"].includes(mount)) return err(fp, `mount must be floor, wall or ceiling, got ${JSON.stringify(fi.mount)}.`);
      // floor pieces stand on the floor, or on what they were placed on (a toaster on the worktop)
      const elevation = mount === "ceiling" ? null : mount === "wall" ? (fi.elevation ?? def.elevation ?? 1.2) : (fi.elevation ?? 0);
      if (fi.height !== undefined && !(typeof fi.height === "number" && fi.height > 0)) return err(fp, "height must be in metres.");
      if (fi.elevation !== undefined && !(typeof fi.elevation === "number" && fi.elevation >= 0)) return err(fp, "elevation must be metres above the floor.");
      if (fi.model !== undefined && !(typeof fi.model === "string" && MODEL_REF.test(fi.model)))
        return err(fp, `model must be modern:<kind>, polyhaven:<id>, custom:<id>, piece:<id> or builtin, got ${JSON.stringify(fi.model)}.`);
      if (fi.model?.startsWith("piece:") && !pieceIds.has(fi.model!.slice(6))) return err(fp, `model ${fi.model} names no piece in pieces (pieces: ${[...pieceIds].join(", ") || "none"}).`);
      if (fi.finish !== undefined && typeof fi.finish !== "string") return err(fp, "finish must be a name like oak, white or grey.");
      if (fi.accent !== undefined && typeof fi.accent !== "string") return err(fp, "accent must be a name like black, brass or oak.");
      if (fi.options !== undefined && !(fi.options && typeof fi.options === "object" && !Array.isArray(fi.options) && Object.values(fi.options).every((o) => typeof o === "string" || typeof o === "number")))
        return err(fp, "options must name a choice (or give a number) per option, e.g. {handle: knob}.");
      if (fi.readings !== undefined && !(Array.isArray(fi.readings) && fi.readings.every((r) => typeof r === "string" && r.includes("."))))
        return err(fp, "readings must be a list of entity ids, e.g. [sensor.car_battery].");
      if (fi.visible_when !== undefined && !(typeof fi.visible_when === "string" && fi.visible_when.includes(".")))
        return err(fp, "visible_when must be an entity id, e.g. input_boolean.christmas.");
      if (fi.visible_during !== undefined && !isSeasonSpec(fi.visible_during))
        return err(fp, `visible_during must be a season (${SEASONS.join(", ")}) or days of the year like "12-01/01-06".`);
      if (fi.picture !== undefined && !(typeof fi.picture === "string" && PHOTO.test(fi.picture))) return err(fp, "picture must be a picture file name, e.g. holiday.jpg.");
      if (fi.tiles !== undefined && !(Array.isArray(fi.tiles) && fi.tiles.length > 0 && fi.tiles.length <= 200 && fi.tiles.every((t) => Array.isArray(t) && t.length === 2 && t.every((n) => Number.isInteger(n) && Math.abs(n) <= 500))))
        return err(fp, "tiles must be a list of [column, row] in whole numbers (1–200 tiles), e.g. [[0, 0], [1, 0]].");
      if (fi.text !== undefined && !(typeof fi.text === "string" && fi.text.trim() && [...fi.text].length <= 40)) return err(fp, "text must be what the sign says, at most 40 characters.");
      const about = info(fi.info, fp);
      furniture.push({
        type: fi.type,
        at: [min[0] + at[0], min[1] + at[1]],
        ...(fi.line ? { line: fi.line.map(([x, y]) => [min[0] + x, min[1] + y] as Vec2) } : {}),
        ...(fi.area ? { area: fi.area.map(([x, y]) => [min[0] + x, min[1] + y] as Vec2) } : {}),
        ...((fi.line || fi.area) && fi.smooth ? { smooth: true } : {}),
        rotation: (((fi.rotation ?? 0) % 360) + 360) % 360,
        // (a piece filling an area: the box round it)
        size: fi.area && fi.line === undefined ? (areaSize(fi.area) ?? [size[0], size[1]]) : [size[0], size[1]],
        height: fi.height ?? own?.size[2] ?? def.height,
        mount,
        elevation,
        mirror: !!fi.mirror,
        ...(fi.entity ? { entity: fi.entity } : {}),
        ...(fi.model ? { model: fi.model } : {}),
        ...(fi.finish ? { finish: fi.finish } : {}),
        ...(fi.accent ? { accent: fi.accent } : {}),
        ...(fi.options && Object.keys(fi.options).length ? { options: Object.fromEntries(Object.entries(fi.options).map(([k, o]) => [k, String(o)])) } : {}),
        ...(fi.readings?.length ? { readings: fi.readings } : {}),
        ...(fi.visible_when ? { visibleWhen: fi.visible_when } : {}),
        ...(fi.visible_during ? { visibleDuring: fi.visible_during } : {}),
        ...(fi.picture ? { picture: fi.picture } : {}),
        ...(fi.tiles ? { tiles: fi.tiles } : {}),
        ...(fi.text ? { text: fi.text } : {}),
        ...(about ? { info: about } : {}),
      });
    });
    return furniture;
  };

  // dormers and roof windows: on the house's roof or a roof level's parts
  const parseDormers = (list: DormerInput[] | undefined, path: string) => {
    const out: Required<DormerInput>[] = [];
    (list ?? []).forEach((d, i) => {
      const dp = `${path}.${i}`;
      if (!d || !SIDES.includes(d.side) || typeof d.at !== "number") return err(dp, "A dormer needs side (north, south, east or west) and at (metres along the ridge).");
      if (d.width !== undefined && !(typeof d.width === "number" && d.width >= 0.5 && d.width <= 6)) return err(`${dp}.width`, "width must be in metres (0.5–6).");
      if (d.shape !== undefined && d.shape !== "gable" && d.shape !== "shed") return err(`${dp}.shape`, "shape must be gable or shed.");
      out.push({ side: d.side, at: d.at, width: d.width ?? 1.6, shape: d.shape ?? "gable" });
    });
    return out;
  };
  const parseWindows = (list: RoofWindowInput[] | undefined, path: string) => {
    const out: House["roof"]["windows"] = [];
    (list ?? []).forEach((w, i) => {
      const wp = `${path}.${i}`;
      if (!w || !SIDES.includes(w.side) || typeof w.at !== "number") return err(wp, "A roof window needs side (north, south, east or west) and at (metres along the ridge).");
      for (const [k, lo, hi] of [["up", 0, 20], ["width", 0.3, 3], ["height", 0.3, 3]] as const)
        if (w[k] !== undefined && !(typeof w[k] === "number" && w[k]! >= lo && w[k]! <= hi)) return err(`${wp}.${k}`, `${k} must be in metres (${lo}–${hi}).`);
      if (w.cover !== undefined && !(typeof w.cover === "string" && w.cover.startsWith("cover."))) return err(`${wp}.cover`, "cover must be a cover entity, e.g. cover.….");
      if (w.contact !== undefined && !(typeof w.contact === "string" && w.contact.includes("."))) return err(`${wp}.contact`, "contact must be an entity id, e.g. binary_sensor.….");
      out.push({ side: w.side, at: w.at, up: w.up ?? 1.2, width: w.width ?? 0.78, height: w.height ?? 1.18, ...(w.cover ? { cover: w.cover } : {}), ...(w.contact ? { contact: w.contact } : {}) });
    });
    return out;
  };
  const ROOF_SHAPES = ["gable", "hip", "shed", "flat"];

  // the house's own pieces
  const pieceIds = new Set<string>();
  const SHAPES = ["box", "cylinder", "taper", "sphere"];
  const size3 = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && x > 0 && x < 50);
  (h.pieces ?? []).forEach((pi, i) => {
    const pp = `pieces[${pi?.id ?? i}]`;
    if (typeof pi?.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(pi.id)) return err(pp, "A piece needs an id of letters, digits, _ and -.");
    if (pieceIds.has(pi.id)) return err(pp, `Duplicate piece id "${pi.id}".`);
    if (!size3(pi.size)) return err(`${pp}.size`, "size must be [width, depth, height] in metres.");
    if (!Array.isArray(pi.parts) || !pi.parts.length) return err(`${pp}.parts`, "A piece needs parts: a list of shapes.");
    for (const [j, part] of pi.parts.entries()) {
      const qp = `${pp}.parts[${j}]`;
      if (!SHAPES.includes(part?.shape)) return err(qp, `shape must be one of ${SHAPES.join(", ")}, got ${JSON.stringify(part?.shape)}.`);
      if (!size3(part.size)) return err(`${qp}.size`, "size must be [width, depth, height] in metres.");
      if (part.at !== undefined && !(Array.isArray(part.at) && part.at.length === 3 && part.at.every((x) => typeof x === "number")))
        return err(`${qp}.at`, "at must be [metres right, towards the front, up] from the piece's bottom centre.");
      if (part.finish !== undefined && typeof part.finish !== "string") return err(`${qp}.finish`, "finish must be a name like oak or a colour like #c9a47c.");
    }
    pieceIds.add(pi.id);
  });

  const ids = new Set<string>();
  const levels: Level[] = [];
  let elevation = 0;
  h.levels.forEach((li, index) => {
    const lp = `levels.${li?.id ?? index}`;
    if (!li?.id) err(lp, "Every level needs an id.");
    if (ids.has(li.id)) err(lp, `Duplicate level id "${li.id}".`);
    ids.add(li.id);
    const named = typeof li.display_name === "string" && !!li.display_name.trim();
    if (li.display_name !== undefined && !named) err(`${lp}.display_name`, 'display_name must be the text on the floor\'s button (a number in quotes: "2").');

    const roomIds = new Set<string>();
    const rooms: Room[] = [];
    // rooms that set their building's roof and walls
    const buildingRooms: { polygon: Vec2[]; building: Building; path: string }[] = [];
    (li.rooms ?? []).forEach((ri, i) => {
      const rp = `${lp}.rooms.${ri?.id ?? i}`;
      if (!ri?.id) return err(rp, "Every room needs an id.");
      if (roomIds.has(ri.id)) err(rp, `Duplicate room id "${ri.id}" on this level.`);
      roomIds.add(ri.id);
      const polygon = shape(ri, rp);
      if (!polygon) {
        if (!ri.rect && !ri.polygon) err(rp, "A room needs rect: [x, y, width, depth] or polygon: [[x, y], …].");
        return;
      }
      if (ri.floor !== undefined && !finishOk(ri.floor, FLOOR_FINISHES)) err(`${rp}.floor`, `floor must be ${FLOOR_HINT}, got ${JSON.stringify(ri.floor)}.`);
      if (ri.wall !== undefined && !finishOk(ri.wall, WALL_FINISHES)) err(`${rp}.wall`, `wall must be ${WALL_HINT}, got ${JSON.stringify(ri.wall)}.`);
      const wallSides: Partial<Record<Side, string>> = {};
      if (ri.wall_sides !== undefined) {
        if (!ri.wall_sides || typeof ri.wall_sides !== "object" || Array.isArray(ri.wall_sides)) err(`${rp}.wall_sides`, "wall_sides must map sides to finishes, e.g. {north: acoustic_oak}.");
        else
          for (const [side, v] of Object.entries(ri.wall_sides)) {
            if (!SIDES.includes(side)) err(`${rp}.wall_sides`, `Unknown side "${side}" (north, south, east or west).`);
            else if (!finishOk(v, WALL_FINISHES)) err(`${rp}.wall_sides.${side}`, `A wall side must be ${WALL_HINT}, got ${JSON.stringify(v)}.`);
            else wallSides[side as Side] = v as string;
          }
      }
      if (ri.railing !== undefined && !["glass", "metal", "wood"].includes(ri.railing)) err(`${rp}.railing`, `railing must be glass, metal or wood, got ${JSON.stringify(ri.railing)}.`);
      if (ri.underfloor !== undefined && !(typeof ri.underfloor === "string" && ri.underfloor.includes("."))) err(`${rp}.underfloor`, "underfloor must be an entity id, e.g. climate.….");
      if (ri.building !== undefined) {
        const b = ri.building;
        const bp = `${rp}.building`;
        if (!b || typeof b !== "object" || Array.isArray(b)) err(bp, "building must be a mapping, e.g. {roof: gable, pitch: 25, thickness: 0.12}.");
        else if (b.roof !== undefined && !["shed", "gable", "hip", "flat"].includes(b.roof)) err(`${bp}.roof`, `roof must be shed, gable, hip or flat, got ${JSON.stringify(b.roof)}.`);
        else if (b.pitch !== undefined && !(typeof b.pitch === "number" && b.pitch >= 0 && b.pitch <= 60)) err(`${bp}.pitch`, `pitch is in degrees, 0 to 60; got ${JSON.stringify(b.pitch)}.`);
        else if (b.roof_finish !== undefined && !finishOk(b.roof_finish, ROOF_FINISHES)) err(`${bp}.roof_finish`, `roof_finish must be ${ROOF_HINT}, got ${JSON.stringify(b.roof_finish)}.`);
        else if (b.thickness !== undefined && !(typeof b.thickness === "number" && b.thickness > 0 && b.thickness < 1)) err(`${bp}.thickness`, `thickness is in metres, e.g. 0.12; got ${JSON.stringify(b.thickness)}.`);
        else if (b.facade !== undefined && !finishOk(b.facade, WALL_FINISHES)) err(`${bp}.facade`, `facade must be ${WALL_HINT}, got ${JSON.stringify(b.facade)}.`);
        else if (b.open !== undefined && typeof b.open !== "boolean") err(`${bp}.open`, `open must be true or false, got ${JSON.stringify(b.open)}.`);
        else {
          const roof = b.roof ?? "shed";
          buildingRooms.push({ polygon, path: bp, building: { roof, pitch: b.pitch ?? (roof === "shed" ? 8 : roof === "flat" ? 0 : 30), open: !!b.open, ...(b.roof_finish ? { finish: b.roof_finish } : {}), ...(b.thickness ? { thickness: b.thickness } : {}), ...(b.facade ? { facade: b.facade } : {}) } });
        }
      }
      const kind = ri.kind ?? "room";
      const { min } = bbox(polygon);
      const lights: Room["lights"] = [];
      (ri.lights ?? []).forEach((li, j) => {
        if (typeof li?.entity !== "string" || !li.entity.startsWith("light.")) return err(`${rp}.lights.${j}`, `A light needs entity: light.…, got ${JSON.stringify(li?.entity)}.`);
        const point = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number");
        if (li.at !== undefined && !point(li.at)) return err(`${rp}.lights.${j}`, "at must be [metres east, metres south] of the room's north-west corner.");
        if (li.type !== undefined && !LIGHT_TYPES.includes(li.type)) return err(`${rp}.lights.${j}.type`, `type must be ${LIGHT_TYPES.join(", ")}, got ${JSON.stringify(li.type)}.`);
        if (li.spots !== undefined && !(Array.isArray(li.spots) && li.spots.every(point)))
          return err(`${rp}.lights.${j}.spots`, "spots must be a list of [metres east, metres south] of the room's north-west corner.");
        if (li.to !== undefined && !point(li.to)) return err(`${rp}.lights.${j}.to`, "to must be [metres east, metres south] of the room's north-west corner.");
        if (li.height !== undefined && !(typeof li.height === "number" && li.height >= 0 && li.height <= 6)) return err(`${rp}.lights.${j}.height`, "height must be metres above the floor (0–6).");
        if (li.line !== undefined) {
          if (li.type !== "strip") return err(`${rp}.lights.${j}.line`, "line is for strips (type: strip).");
          if (!isLine(li.line)) return err(`${rp}.lights.${j}.line`, "line must be at least two points [[x, y], [x, y], …], metres from the room's north-west corner.");
          const close = li.line.findIndex((p, k) => k > 0 && Math.hypot(p[0] - li.line![k - 1][0], p[1] - li.line![k - 1][1]) < 0.2);
          if (close > 0) return err(`${rp}.lights.${j}.line.${close}`, "line's points must be at least 0.2 m apart.");
        }
        if (li.smooth !== undefined && typeof li.smooth !== "boolean") return err(`${rp}.lights.${j}`, "smooth must be true or false.");
        if (li.type === "strip" && li.line === undefined && (li.at === undefined || li.to === undefined)) return err(`${rp}.lights.${j}`, "A strip needs at and to (its two ends) or line (its points).");
        if (li.with !== undefined && !(Array.isArray(li.with) && li.with.every((e) => typeof e === "string" && e.startsWith("light."))))
          return err(`${rp}.lights.${j}.with`, "with must be a list of light entities, e.g. [light.b, light.c].");
        const abs = (p: [number, number]): Vec2 => [min[0] + p[0], min[1] + p[1]];
        lights.push({
          entity: li.entity,
          // (a strip along a line: at its middle unless given)
          at: li.at ? abs(li.at) : li.line ? abs(lineMiddle(li.line)) : undefined,
          hidden: !!li.hidden,
          type: li.type ?? "lamp",
          spots: (li.spots ?? []).map(abs),
          ...(li.to ? { to: abs(li.to) } : {}),
          ...(li.line ? { line: li.line.map(abs) } : {}),
          ...(li.line && li.smooth ? { smooth: true } : {}),
          ...(li.height !== undefined ? { height: li.height } : {}),
          ...(li.with?.length ? { with: li.with } : {}),
        });
      });
      const furniture = parseFurniture(ri.furniture, rp, min);
      // a piece's light is where the piece stands (it moves with it)
      for (const f of furniture) {
        if (!f.entity?.startsWith("light.")) continue;
        // (several pieces on one light — a group entity, one switch — each glow where they stand)
        const listed = lights.find((x) => x.entity === f.entity && !x.piece);
        if (listed) Object.assign(listed, { at: f.at, piece: true });
        else lights.push({ entity: f.entity, at: f.at, hidden: false, piece: true, type: "lamp", spots: [] });
      }
      const cameras: Room["cameras"] = [];
      (ri.cameras ?? []).forEach((ci, j) => {
        const cp = `${rp}.cameras.${j}`;
        if (typeof ci?.entity !== "string" || !ci.entity.startsWith("camera.")) return err(cp, `A camera needs entity: camera.…, got ${JSON.stringify(ci?.entity)}.`);
        if (!(Array.isArray(ci.at) && ci.at.length === 2 && ci.at.every((v) => typeof v === "number"))) return err(`${cp}.at`, "at must be [metres east, metres south] of the room's north-west corner.");
        const num = (v: unknown, lo: number, hi: number) => v === undefined || (typeof v === "number" && v >= lo && v <= hi);
        if (!num(ci.direction, -360, 360)) return err(`${cp}.direction`, "direction must be degrees clockwise from the plan's top (-360–360).");
        if (!num(ci.fov, 10, 360)) return err(`${cp}.fov`, "fov must be degrees (10–360).");
        if (!num(ci.range, 0.5, 50)) return err(`${cp}.range`, "range must be metres (0.5–50).");
        if (!num(ci.height, 0, 6)) return err(`${cp}.height`, "height must be metres above the floor (0–6).");
        if (ci.motion !== undefined && !(typeof ci.motion === "string" && ci.motion.includes("."))) return err(`${cp}.motion`, "motion must be an entity id, e.g. binary_sensor.….");
        cameras.push({ entity: ci.entity, at: [min[0] + ci.at[0], min[1] + ci.at[1]], direction: ci.direction ?? 180, fov: ci.fov ?? 90, range: ci.range ?? 5, height: ci.height ?? 2.3, ...(ci.motion ? { motion: ci.motion } : {}) });
      });
      const devices: Room["devices"] = [];
      (ri.devices ?? []).forEach((di, j) => {
        const dp = `${rp}.devices.${j}`;
        if (typeof di?.entity !== "string" || !di.entity.includes(".")) return err(dp, `A device needs entity: any entity of it, e.g. switch.…, got ${JSON.stringify(di?.entity)}.`);
        if (!(Array.isArray(di.at) && di.at.length === 2 && di.at.every((v) => typeof v === "number"))) return err(`${dp}.at`, "at must be [metres east, metres south] of the room's north-west corner.");
        devices.push({ entity: di.entity, at: [min[0] + di.at[0], min[1] + di.at[1]] });
      });
      const roofWindows: NonNullable<Room["roofWindows"]> = [];
      for (const [j, w] of (ri.roof_windows ?? []).entries()) {
        const wp = `${rp}.roof_windows.${j}`;
        if (!(Array.isArray(w?.at) && w.at.length === 2 && w.at.every((v) => typeof v === "number"))) {
          err(wp, "A roof window needs at: [metres east, metres south] of the room's north-west corner.");
          break;
        }
        const bad = (["width", "height"] as const).find((k) => w[k] !== undefined && !(typeof w[k] === "number" && w[k]! >= 0.3 && w[k]! <= 3));
        if (bad) {
          err(`${wp}.${bad}`, `${bad} must be in metres (0.3–3).`);
          break;
        }
        if (w.cover !== undefined && !(typeof w.cover === "string" && w.cover.startsWith("cover."))) {
          err(`${wp}.cover`, "cover must be a cover entity, e.g. cover.….");
          break;
        }
        if (w.contact !== undefined && !(typeof w.contact === "string" && w.contact.includes("."))) {
          err(`${wp}.contact`, "contact must be an entity id, e.g. binary_sensor.….");
          break;
        }
        roofWindows.push({ at: [min[0] + w.at[0], min[1] + w.at[1]], width: w.width ?? 0.78, height: w.height ?? 1.18, ...(w.cover ? { cover: w.cover } : {}), ...(w.contact ? { contact: w.contact } : {}) });
      }
      const about = info(ri.info, rp);
      // a garden's terrain: a height per corner (as written: a rect's from the north-west), points inside
      let ground: Ground | undefined;
      if (ri.ground !== undefined) {
        const gi = ri.ground;
        const corners: Vec2[] = ri.polygon ? ri.polygon.map(([x, y], k) => [coord(x, "x", `${rp}.polygon[${k}]`), coord(y, "y", `${rp}.polygon[${k}]`)]) : polygonOfRect(ri);
        const isHeight = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
        const isAt = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(isHeight);
        if (kind !== "outdoor") err(`${rp}.ground`, "ground is for gardens (kind: outdoor).");
        else if (!gi || typeof gi !== "object" || Array.isArray(gi)) err(`${rp}.ground`, "ground must be {corners: [heights], points: [{at, height}]}.");
        else if (gi.corners !== undefined && !(Array.isArray(gi.corners) && gi.corners.length === corners.length && gi.corners.every(isHeight)))
          err(`${rp}.ground.corners`, `corners must be one height per corner of the room (${corners.length}), in metres.`);
        else {
          const points: Ground["points"] = [];
          const list = Array.isArray(gi.points) ? gi.points : gi.points === undefined ? [] : null;
          if (!list) err(`${rp}.ground.points`, "points must be a list of {at: [x, y], height}.");
          for (const [k, pt] of (list ?? []).entries()) {
            if (!(pt && isAt(pt.at) && isHeight(pt.height))) {
              err(`${rp}.ground.points.${k}`, "A ground point needs at: [x, y] (metres from the room's north-west corner) and height (metres).");
              break;
            }
            if (pt.reach !== undefined && !(isHeight(pt.reach) && pt.reach > 0)) {
              err(`${rp}.ground.points.${k}.reach`, "reach must be metres (more than 0).");
              break;
            }
            points.push({ at: [min[0] + pt.at[0], min[1] + pt.at[1]], height: pt.height, ...(pt.reach !== undefined ? { reach: pt.reach } : {}) });
          }
          if (list && points.length === list.length) ground = { corners: corners.map((at, k) => ({ at, height: gi.corners?.[k] ?? 0 })), points };
        }
      }
      const room: Room = { id: ri.id, areaId: ri.area_id, name: ri.name, kind, floor: ri.floor ?? DEFAULTS.floor[kind], polygon, lights, furniture, cameras, devices };
      if (ground) room.ground = ground;
      if (roofWindows.length) room.roofWindows = roofWindows;
      if (about) room.info = about;
      if (ri.awning) room.awning = ri.awning;
      if (ri.railing && ["glass", "metal", "wood"].includes(ri.railing)) room.railing = ri.railing;
      if (ri.floor_level !== undefined) {
        if (kind !== "room") err(`${rp}.floor_level`, "floor_level is for rooms inside the house (kind: room); a garden has ground.");
        else if (!(typeof ri.floor_level === "number" && ri.floor_level >= -3 && ri.floor_level <= 2)) err(`${rp}.floor_level`, "floor_level must be metres above (+) or below (−) the level's floor (-3 to 2).");
        else if (ri.floor_level) room.floorLevel = ri.floor_level;
      }
      if (ri.display_name !== undefined) {
        if (typeof ri.display_name !== "string" || !ri.display_name.trim()) err(`${rp}.display_name`, "display_name must be the text on the room's label.");
        else room.displayName = ri.display_name;
      }
      for (const kind of ROOM_READINGS) {
        const sensor = ri[kind];
        if (sensor === undefined) continue;
        if (typeof sensor !== "string" || !(sensor === "none" || sensor.startsWith("sensor."))) err(`${rp}.${kind}`, `${kind} must be the sensor that measures this room, e.g. sensor.…, or none.`);
        else (room.sensors ??= {})[kind] = sensor === "none" ? null : sensor;
      }
      if (typeof ri.underfloor === "string" && ri.underfloor.includes(".")) room.underfloor = ri.underfloor;
      if (ri.wall) room.wall = ri.wall;
      if (Object.keys(wallSides).length) room.wallSides = wallSides;
      rooms.push(room);
    });

    const openings: Opening[] = [];
    (li.openings ?? []).forEach((oi, i) => {
      const op = `${lp}.openings[${i}]`;
      if (!roomIds.has(oi?.room)) return err(op, `Unknown room "${oi?.room}"` + ` (rooms on this level: ${[...roomIds].join(", ")}).`);
      if (!SIDES.includes(oi.side)) return err(op, `side must be one of ${SIDES.join(", ")}, got "${oi.side}".`);
      const type = oi.type ?? "window";
      if (!OPENING_TYPES.includes(type)) return err(op, `type must be one of ${OPENING_TYPES.join(", ")}, got "${type}".`);
      if (!(oi.width > 0)) return err(op, "width must be positive.");
      if (oi.lock !== undefined && !(typeof oi.lock === "string" && oi.lock.startsWith("lock."))) return err(`${op}.lock`, "lock must be a lock entity, e.g. lock.….");
      if (oi.blind !== undefined && !(typeof oi.blind === "string" && oi.blind.startsWith("cover."))) return err(`${op}.blind`, "blind must be a cover entity, e.g. cover.….");
      if (oi.blind_style !== undefined && !BLIND_STYLES.includes(oi.blind_style)) return err(`${op}.blind_style`, `blind_style must be one of ${BLIND_STYLES.join(", ")}, got "${oi.blind_style}".`);
      if (oi.tilt !== undefined && !(typeof oi.tilt === "string" && oi.tilt.includes("."))) return err(`${op}.tilt`, "tilt must be an entity id, e.g. binary_sensor.….");
      if (oi.cover_style !== undefined && !COVER_STYLES.includes(oi.cover_style)) return err(`${op}.cover_style`, `cover_style must be one of ${COVER_STYLES.join(", ")}, got "${oi.cover_style}".`);
      const odd = badLook(oi);
      if (odd) return err(`${op}.${odd[0]}`, odd[1]);
      const about = info(oi.info, op);
      const d = { ...DEFAULTS.opening[type], ...h.opening_defaults?.[type] };
      openings.push({
        id: oi.id ?? `${oi.room}_${oi.side}_${i}`,
        source: { kind: "level", index: i },
        room: oi.room,
        side: oi.side,
        at: oi.at ?? 0,
        width: oi.width,
        type,
        sill: oi.sill ?? d.sill,
        height: oi.height ?? d.height,
        ...look(oi, type, oi.height ?? d.height),
        cover: oi.cover,
        ...(oi.cover && oi.cover_style === "venetian" ? { coverStyle: "venetian" as const } : {}),
        contact: oi.contact,
        ...(oi.tilt ? { tilt: oi.tilt } : {}),
        ...(oi.lock ? { lock: oi.lock } : {}),
        ...(oi.blind ? { blind: oi.blind, blindStyle: oi.blind_style ?? "roller" } : {}),
        ...(about ? { info: about } : {}),
      });
    });

    const openBoundaries: Level["openBoundaries"] = [];
    const freeWalls: Level["freeWalls"] = [];
    const railings: Level["railings"] = [];
    const thickBoundaries: Level["thickBoundaries"] = [];
    (li.walls ?? []).forEach((wi, i) => {
      const wp = `${lp}.walls[${i}]`;
      if (wi?.between) {
        const unknown = wi.between.filter((r) => !roomIds.has(r));
        if (wi.between.length !== 2 || unknown.length) return err(wp, `between needs two rooms of this level (unknown: ${unknown.join(", ") || "none"}; rooms: ${[...roomIds].join(", ")}).`);
        if (wi.side && !SIDES.includes(wi.side)) return err(wp, `side must be one of ${SIDES.join(", ")}, got "${wi.side}".`);
        const pt = (q: unknown) => Array.isArray(q) && q.length === 2 && q.every((v) => typeof v === "number");
        if (wi.along !== undefined && !(Array.isArray(wi.along) && wi.along.length === 2 && wi.along.every(pt))) return err(`${wp}.along`, "along must be the wall's two ends, [[x, y], [x, y]] in metres.");
        const along = wi.along ? ([[wi.along[0][0], wi.along[0][1]], [wi.along[1][0], wi.along[1][1]]] as [Vec2, Vec2]) : undefined;
        if ((wi.type ?? "open") === "open") openBoundaries.push({ between: wi.between, side: wi.side, ...(along ? { along } : {}) });
        else if (wi.thickness !== undefined) {
          if (!(wi.thickness > 0 && wi.thickness < 2)) return err(wp, `thickness is in metres, e.g. 0.12; got ${wi.thickness}.`);
          thickBoundaries.push({ between: wi.between, side: wi.side, ...(along ? { along } : {}), thickness: wi.thickness });
        }
        return;
      }
      if (wi?.line) {
        const [[x0, y0], [x1, y1]] = wi.line;
        const a: Vec2 = [coord(x0, "x", wp), coord(y0, "y", wp)];
        const b: Vec2 = [coord(x1, "x", wp), coord(y1, "y", wp)];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05) return err(wp, "A wall line needs two different points.");
        if (wi.type === "railing") {
          if (wi.railing !== undefined && !["glass", "metal", "wood"].includes(wi.railing)) return err(`${wp}.railing`, `railing must be glass, metal or wood, got ${JSON.stringify(wi.railing)}.`);
          railings.push({ a, b, style: wi.railing ?? "metal" });
        } else if ((wi.type ?? "wall") === "wall") freeWalls.push({ a, b, thickness: wi.thickness });
        return;
      }
      err(wp, "A wall entry needs between: [room, room] or line: [[x, y], [x, y]].");
    });

    const auto = li.outline === "auto" || (autoHouse && !li.outline);
    let outline = auto ? null : (shape(li.outline as ShapeInput | undefined, `${lp}.outline`) ?? houseOutline);
    // (auto: groups of rooms standing apart are buildings of their own)
    let annexes: Vec2[][] = [];
    if (auto) {
      const [own = [], ...apart] = roomsOutlines(rooms.filter((r) => r.kind !== "outdoor").map((r) => r.polygon));
      if (own.length && autoHouse && !houseOutline) houseOutline = own;
      outline = own.length ? own : houseOutline;
      annexes = apart;
    } else if (outline) {
      // rooms wholly outside a drawn outline: buildings of their own too
      const shape = outline;
      const apart = rooms.filter((r) => r.kind !== "outdoor" && r.polygon.every((p) => !pointInPolygon(p, shape) || onBoundary(p, shape)) && !pointInPolygon(labelPoint(r.polygon), shape));
      if (apart.length) annexes = roomsOutlines(apart.map((r) => r.polygon));
    }
    // an outdoor room inside the house (a roof terrace, a loggia) is decked, not lawn
    if (outline)
      for (const r of rooms)
        if (r.kind === "outdoor" && !(li.rooms ?? []).find((x) => x.id === r.id)?.floor && pointInPolygon(labelPoint(r.polygon), outline)) r.floor = "decking";
    if (!outline && !auto) err(lp, "No outline: set outline on the house (shared by all levels) or on this level.");

    if (li.include_floors !== undefined && !(Array.isArray(li.include_floors) && li.include_floors.every((f) => typeof f === "string")))
      err(`${lp}.include_floors`, "include_floors must be a list of Home Assistant floor ids.");
    if (li.elevation !== undefined && !(typeof li.elevation === "number" && li.elevation >= -20 && li.elevation <= 100))
      err(`${lp}.elevation`, `elevation is the floor's height in metres (-20 to 100), got ${JSON.stringify(li.elevation)}.`);
    const kind = li.kind ?? "floor";
    if (kind !== "floor" && kind !== "roof") err(`${lp}.kind`, `kind must be floor or roof, got ${JSON.stringify(li.kind)}.`);
    if (kind === "roof" && index !== h.levels.length - 1) err(`${lp}.kind`, "A roof level must be the top level.");
    if (kind !== "roof" && li.roofs?.length) err(`${lp}.roofs`, "roofs belong on a roof level (kind: roof).");
    const roofs: RoofPart[] = [];
    if (kind === "roof")
      (li.roofs ?? []).forEach((ri, i) => {
        const rp = `${lp}.roofs.${ri?.id ?? i}`;
        const polygon = ri && (ri.rect || ri.polygon) ? shape(ri, rp) : null;
        if (!polygon) return err(rp, "A roof part needs rect: [x, y, width, depth] or polygon.");
        if (ri.shape !== undefined && !ROOF_SHAPES.includes(ri.shape)) return err(`${rp}.shape`, `shape must be gable, hip, shed or flat, got ${JSON.stringify(ri.shape)}.`);
        if (ri.ridge !== undefined && ri.ridge !== "left_right" && ri.ridge !== "up_down" && typeof ri.ridge !== "number") return err(`${rp}.ridge`, `ridge must be left_right, up_down or degrees, got ${JSON.stringify(ri.ridge)}.`);
        if (ri.pitch !== undefined && !(typeof ri.pitch === "number" && ri.pitch > 0 && ri.pitch < 75)) return err(`${rp}.pitch`, `pitch must be between 0 and 75 degrees, got ${JSON.stringify(ri.pitch)}.`);
        if (ri.overhang !== undefined && !(typeof ri.overhang === "number" && ri.overhang >= 0 && ri.overhang <= 2)) return err(`${rp}.overhang`, "overhang must be in metres (0–2).");
        if (ri.offset !== undefined && !(typeof ri.offset === "number" && ri.offset >= -10 && ri.offset <= 10)) return err(`${rp}.offset`, "offset must be in metres (-10–10).");
        if (ri.high !== undefined && !SIDES.includes(ri.high)) return err(`${rp}.high`, `high must be one of ${SIDES.join(", ")}.`);
        if (ri.finish !== undefined && !finishOk(ri.finish, ROOF_FINISHES)) return err(`${rp}.finish`, `finish must be ${ROOF_HINT}, got ${JSON.stringify(ri.finish)}.`);
        const angle = ri.ridge === "up_down" ? 90 : typeof ri.ridge === "number" ? ri.ridge : 0;
        roofs.push({
          id: ri.id ?? `roof_${i + 1}`,
          polygon,
          shape: ri.shape ?? "gable",
          angle,
          pitch: ri.pitch ?? 35,
          overhang: ri.overhang ?? 0.3,
          offset: ri.offset ?? 0,
          high: ri.high ?? (angle === 90 ? "east" : "south"),
          finish: ri.finish ?? "roof_clay",
          dormers: parseDormers(ri.dormers, `${rp}.dormers`),
          windows: parseWindows(ri.windows, `${rp}.windows`),
          furniture: parseFurniture(ri.furniture, rp, bbox(polygon).min),
        });
      });
    // a roof level has no storey of its own: it sits on the floor below
    const height = li.height ?? (kind === "roof" ? 0 : DEFAULTS.levelHeight);
    const slab = li.slab ?? (kind === "roof" ? 0 : DEFAULTS.slab);
    for (const r of buildingRooms)
      if (!annexes.some((a) => pointInPolygon(labelPoint(r.polygon), a))) warn(r.path, "building is for a room standing apart from the house (a shed, a garage); this one is part of the house.");
    const levelOut = {
      id: li.id,
      kind,
      roofs,
      floorId: li.floor_id,
      name: li.name ?? li.id,
      ...(named ? { displayName: li.display_name } : {}),
      index,
      elevation: typeof li.elevation === "number" ? li.elevation : elevation,
      height,
      slab,
      outline: outline ?? [],
      outer: [] as Vec2[],
      annexes,
      annexesOuter: [] as Vec2[][],
      // each building: what one of its rooms says, else a shed roof and the house's walls
      // (none set here: from its floors above or below, see further down)
      annexBuildings: annexes.map((a) => buildingRooms.find((r) => pointInPolygon(labelPoint(r.polygon), a))?.building) as Building[],
      partyWalls: li.party_walls ?? h.party_walls ?? [],
      rooms,
      openings,
      openBoundaries,
      freeWalls,
      railings,
      thickBoundaries,
    };
    levels.push(levelOut);
    // a level of the auto outline with no rooms (an empty attic) takes the house's, once known
    if (!outline && auto) waiting.push({ level: levelOut, path: lp });
    // (a split level at its own elevation leaves the stack as it is)
    if (typeof li.elevation !== "number") elevation += height + slab;
  });

  joinParts(h, levels, err);
  for (const w of waiting) {
    if (houseOutline) w.level.outline = houseOutline;
    // (a house just started, rooms still to draw: nothing to show yet, but it can be kept)
    else warn(w.path, "No rooms yet: draw rooms (outline: auto follows them) or set outline on the house or this level.");
  }
  // a room on its own floor height needs room over it, and under it upstairs
  for (const level of levels)
    for (const r of level.rooms) {
      if (!r.floorLevel) continue;
      const rp = `levels.${level.id}.rooms.${r.id}.floor_level`;
      const clear = level.height - r.floorLevel;
      if (clear < 2) warn(rp, `Only ${clear.toFixed(2)} m from this floor to the ceiling.`);
      const below = levels[level.index - 1];
      const under = r.floorLevel < 0 && below?.rooms.find((x) => x.kind === "room" && pointInPolygon(labelPoint(r.polygon), x.polygon));
      if (under && below.height + r.floorLevel < 2) warn(rp, `This floor reaches down into "${under.id}" below, which has only ${(below.height + r.floorLevel).toFixed(2)} m left.`);
    }
  // a building of its own over several floors (a garage with a loft) is one building: a floor
  // with no settings of its own takes those of the nearest floor of it that has them
  const set = new Map(levels.map((l) => [l, [...l.annexBuildings]] as const));
  for (const level of levels)
    level.annexBuildings = level.annexes.map((a, i) => {
      const own = set.get(level)![i];
      if (own) return own;
      const near = levels
        .filter((l) => l !== level)
        .sort((p, q) => Math.abs(p.index - level.index) - Math.abs(q.index - level.index))
        .map((l) => {
          // the same building: one floor's footprint over the other's
          const k = l.annexes.findIndex((o) => pointInPolygon(labelPoint(a), o) || pointInPolygon(labelPoint(o), a));
          return k >= 0 ? set.get(l)![k] : undefined;
        })
        .find((b): b is Building => !!b);
      return near ?? { roof: "shed", pitch: 8, open: false };
    });
  // the outside walls' outer face: the outline (their centre line) out by half of each
  for (const level of levels) {
    if (!level.outline.length) continue;
    const terraces = level.rooms.filter((r) => r.kind === "outdoor").map((r) => r.polygon);
    const halves = facadeHalves(level.outline, level.partyWalls, walls, (p) => terraces.some((t) => pointInPolygon(p, t)));
    level.outer = offsetEdges(level.outline, halves);
    level.annexesOuter = level.annexes.map((a, i) => {
      const b = level.annexBuildings[i];
      return b.open ? a : offsetEdges(a, facadeHalves(a, [], { ...walls, exterior: b.thickness ?? walls.exterior }));
    });
  }

  // façade openings: placed on each listed level in the room behind that stretch of wall
  (h.facade_openings ?? []).forEach((fi, i) => {
    const fp = `facade_openings[${fi?.id ?? i}]`;
    if (!SIDES.includes(fi?.side)) return err(fp, `side must be one of ${SIDES.join(", ")}, got "${fi?.side}".`);
    if (!(fi.width > 0)) return err(fp, "width must be positive.");
    const odd = badLook(fi);
    if (odd) return err(`${fp}.${odd[0]}`, odd[1]);
    const type = fi.type ?? "window";
    if (!OPENING_TYPES.includes(type)) return err(fp, `type must be one of ${OPENING_TYPES.join(", ")}, got "${type}".`);
    const about = info(fi.info, fp);
    const d = { ...DEFAULTS.opening[type], ...h.opening_defaults?.[type] };
    for (const levelId of fi.levels ?? []) {
      const level = levels.find((l) => l.id === levelId);
      if (!level) {
        err(fp, `Unknown level "${levelId}" (levels: ${levels.map((l) => l.id).join(", ")}).`);
        continue;
      }
      const along = fi.side === "north" || fi.side === "south" ? 0 : 1;
      const across = 1 - along;
      const ob = bbox(level.outline);
      const line = fi.side === "north" || fi.side === "west" ? ob.min[across] : ob.max[across];
      // positions along the façade use the house's shared coordinates, so stacked windows
      // stay aligned even where a level's outline sticks out (e.g. a cantilevered floor)
      const from = bbox(houseOutline ?? level.outline).min[along] + fi.at;
      const mid = from + fi.width / 2;
      const room = level.rooms.find(
        (r) =>
          r.kind === "room" &&
          edges(r.polygon).some(([a, b]) => {
            if (sideOf(outwardNormal(a, b)) !== fi.side || Math.abs(a[across] - line) > 0.05) return false;
            return mid > Math.min(a[along], b[along]) && mid < Math.max(a[along], b[along]);
          }),
      );
      if (!room) {
        warn(fp, `No room on the ${fi.side} façade of level "${levelId}" at ${fi.at} m.`);
        continue;
      }
      level.openings.push({
        id: `${fi.id ?? `facade${i}`}_${levelId}`,
        source: { kind: "facade", index: i },
        room: room.id,
        side: fi.side,
        at: from - bbox(room.polygon).min[along],
        width: fi.width,
        type,
        sill: fi.sill ?? d.sill,
        height: fi.height ?? d.height,
        ...look(fi, type, fi.height ?? d.height),
        cover: fi.covers?.[levelId],
        ...(fi.covers?.[levelId] && fi.cover_style === "venetian" ? { coverStyle: "venetian" as const } : {}),
        contact: fi.contacts?.[levelId],
        ...(fi.tilts?.[levelId] ? { tilt: fi.tilts[levelId] } : {}),
        ...(fi.locks?.[levelId] ? { lock: fi.locks[levelId] } : {}),
        ...(fi.blinds?.[levelId] ? { blind: fi.blinds[levelId], blindStyle: fi.blind_style ?? "roller" } : {}),
        ...(about ? { info: about } : {}),
      });
    }
  });

  const levelIndex = new Map(levels.map((l) => [l.id, l.index]));
  const vertical: Vertical[] = [];
  (h.vertical ?? []).forEach((vi, i) => {
    const vp = `vertical.${vi?.id ?? i}`;
    const polygon = shape(vi, vp);
    const from = levelIndex.get(vi.from);
    const to = levelIndex.get(vi.to);
    if (from === undefined) err(vp, `Unknown level "${vi.from}" in from.`);
    if (to === undefined) err(vp, `Unknown level "${vi.to}" in to.`);
    if (!vi?.rect && !vi?.polygon) err(vp, "Stairs need rect: [x, y, width, depth] or polygon: [[x, y], …].");
    if (!polygon || from === undefined || to === undefined) return;
    if (to < from) return err(vp, "to must be a level above from, or the same one (steps between two floor heights of it).");
    const stairShape = vi.shape ?? "straight";
    if (!["straight", "u_turn", "l_turn", "spiral", "curved"].includes(stairShape)) return err(vp, `shape must be straight, u_turn, l_turn, spiral or curved, got "${stairShape}".`);
    if (vi.railing !== undefined && !["glass", "metal", "wood"].includes(vi.railing)) return err(vp, `railing must be glass, metal or wood, got "${vi.railing}".`);
    if (vi.turns !== undefined && !([0, 1, 2, 3] as unknown[]).includes(vi.turns)) return err(`${vp}.turns`, `turns is the number of quarter turns: 0 (straight), 1 (an L), 2 (a U) or 3; got ${JSON.stringify(vi.turns)}.`);
    if (vi.turns && (stairShape === "spiral" || stairShape === "curved")) return err(`${vp}.turns`, `turns is for stairs in flights; a ${stairShape} stair turns by itself.`);
    if (vi.turn !== undefined && !["landing", "winders"].includes(vi.turn)) return err(`${vp}.turn`, `turn must be landing or winders, got ${JSON.stringify(vi.turn)}.`);
    if (vi.stringers !== undefined && !["sides", "centre", "none"].includes(vi.stringers)) return err(`${vp}.stringers`, `stringers must be sides, centre or none, got ${JSON.stringify(vi.stringers)}.`);
    if (vi.treads !== undefined && !["open", "solid"].includes(vi.treads)) return err(`${vp}.treads`, `treads must be open or solid, got ${JSON.stringify(vi.treads)}.`);
    if (vi.finish !== undefined && !finishOk(vi.finish, FLOOR_FINISHES)) return err(`${vp}.finish`, `finish must be ${FLOOR_HINT}, got ${JSON.stringify(vi.finish)}.`);
    if (vi.steps !== undefined && !(Number.isInteger(vi.steps) && vi.steps >= 2 && vi.steps <= 40)) return err(`${vp}.steps`, `steps must be a whole number (2–40), got ${JSON.stringify(vi.steps)}.`);
    const within = to === from;
    if (within && ((vi.shape !== undefined && !["straight", "l_turn"].includes(vi.shape)) || (vi.turns ?? 0) > 1)) return err(vp, "Steps within a level go straight or turn once (turns: 0 or 1).");
    const { min, max } = bbox(polygon);
    // steps between two floor heights climb to the higher one
    const auto = within && vi.up === undefined && vi.start === undefined && !vi.entry ? climbsTowards(levels[from], { id: vi.id, kind: "stairs", polygon, from, to, shape: "straight", turns: vi.turns ?? (vi.shape === "l_turn" ? 1 : 0), entry: 0 }) : null;
    const up = auto?.up ?? vi.up ?? (max[0] - min[0] >= max[1] - min[1] ? "east" : "south");
    if (!SIDES.includes(up)) return err(vp, `up must be one of ${SIDES.join(", ")}, got "${up}".`);
    const across: Side[] = up === "east" || up === "west" ? ["north", "south"] : ["east", "west"];
    const start = vi.start ?? across[1];
    if (!across.includes(start)) return err(vp, `start must be ${across.join(" or ")} for a stair climbing ${up}, got "${start}".`);
    const length = up === "east" || up === "west" ? max[0] - min[0] : max[1] - min[1];
    const entry = vi.entry ?? 0;
    if (typeof entry !== "number" || entry < 0 || entry > Math.max(0, length - 0.5)) return err(vp, `entry must be between 0 and ${Math.max(0, length - 0.5).toFixed(2)} m (the stairwell is ${length.toFixed(2)} m long), got ${entry}.`);
    // the older names: an L is one quarter turn, a U two (its turns winders unless said)
    const turns = vi.turns ?? (stairShape === "l_turn" ? 1 : stairShape === "u_turn" ? 2 : 0);
    const turn = vi.turn ?? (stairShape === "u_turn" ? "winders" : undefined);
    const form = stairShape === "spiral" || stairShape === "curved" ? stairShape : "straight";
    const stair: Vertical = { id: vi.id, kind: vi.kind ?? "stairs", polygon, from, to, shape: form, turns, up, start, entry, ...(vi.steps ? { steps: vi.steps } : {}), ...(vi.treads ? { treads: vi.treads } : {}), ...(vi.stringers ? { stringers: vi.stringers } : {}), ...(turn ? { turn } : {}), ...(vi.railing ? { railing: vi.railing } : {}), ...(vi.finish ? { finish: vi.finish } : {}) };
    if (within && stair.kind === "stairs") {
      const climb = climbOf(levels[from], stair);
      if (!climb.rise) warn(vp, "These steps lead nowhere: no higher floor adjoins their upper end. Put them against the edge of a room with another floor_level (or the house, from the garden).");
      stair.within = { base: climb.base, rise: climb.rise };
      // closed steps in the upper room's floor; from the garden up to the house, concrete ones
      stair.treads ??= "solid";
      stair.finish ??= climb.foot?.kind === "outdoor" ? "concrete" : climb.top?.floor;
    }
    vertical.push(stair);
  });

  // every house has a roof (defaults unless set); cards decide whether it is drawn
  const r = h.roof ?? {};
  if (r.ridge && r.ridge !== "east_west" && r.ridge !== "north_south") err("roof", `ridge must be east_west or north_south, got "${r.ridge}".`);
  const pitch = r.pitch ?? 35;
  if (!(pitch > 0 && pitch < 75)) err("roof", `pitch must be between 0 and 75 degrees, got ${pitch}.`);
  const top = levels[levels.length - 1];
  const tb = bbox(top?.outer.length ? top.outer : [[0, 0], [1, 1]]);
  const dormers = parseDormers(r.dormers, "roof.dormers");
  if (r.shape !== undefined && !ROOF_SHAPES.includes(r.shape)) err("roof.shape", `shape must be gable, hip, shed or flat, got ${JSON.stringify(r.shape)}.`);
  if (r.high !== undefined && !SIDES.includes(r.high)) err("roof.high", `high must be one of ${SIDES.join(", ")}.`);
  if (r.finish !== undefined && !finishOk(r.finish, ROOF_FINISHES)) err("roof.finish", `finish must be ${ROOF_HINT}, got ${JSON.stringify(r.finish)}.`);
  const windows = parseWindows(r.windows, "roof.windows");
  const ridge = r.ridge ?? (tb.max[0] - tb.min[0] >= tb.max[1] - tb.min[1] ? "east_west" : "north_south");
  const roof: House["roof"] = {
    shape: r.shape && ROOF_SHAPES.includes(r.shape) ? r.shape : "gable",
    ridge,
    pitch,
    overhang: r.overhang ?? 0.3,
    finish: r.finish ?? "roof_clay",
    high: r.high ?? (ridge === "east_west" ? "south" : "east"),
    dormers,
    windows,
  };

  const energy: Energy[] = [];
  const KINDS = ["solar", "battery", "grid", "inverter", "device"];
  (h.energy ?? []).forEach((e, index) => {
    const ep = `energy.${index}`;
    if (!e || !KINDS.includes(e.kind)) return err(ep, `kind must be one of ${KINDS.join(", ")}, got ${JSON.stringify(e?.kind)}.`);
    let onLevel: number | null = null;
    if (e.kind !== "solar") {
      const li = e.level === undefined ? undefined : levelIndex.get(e.level);
      if (li === undefined) return err(ep, `A ${e.kind} needs level: <level id> and at: [x, y]${e.level ? ` (unknown level "${e.level}")` : ""}.`);
      if (!Array.isArray(e.at) || e.at.length !== 2) return err(ep, "at must be [x, y] in metres.");
      onLevel = li;
    }
    if (e.kind === "device" && !e.power) return err(ep, "A device needs power: <sensor>.");
    if (e.roof && !SIDES.includes(e.roof)) return err(ep, `roof must be one of ${SIDES.join(", ")}.`);
    const detailOk = (d: unknown) => (typeof d === "string" && d.includes(".")) || (!!d && typeof d === "object" && typeof (d as { entity?: unknown }).entity === "string" && (d as { entity: string }).entity.includes("."));
    if (e.details !== undefined && !(Array.isArray(e.details) && e.details.every(detailOk))) return err(`${ep}.details`, "details must be a list of entity ids, e.g. [sensor.heat_pump_cop].");
    const details = (e.details ?? []).map((d) => (typeof d === "string" ? { entity: d } : { entity: d.entity, ...(d.name ? { name: d.name } : {}) }));
    energy.push({ kind: e.kind, id: "", to: null, index, levelIndex: onLevel, at: e.at ? [e.at[0], e.at[1]] : null, power: e.power, soc: e.soc, name: e.name, roof: e.roof ?? "south", details });
  });
  // ids (given, else from the name or kind) and where each flow line goes
  const taken = new Set<string>();
  for (const e of energy) {
    const given = h.energy![e.index].id;
    if (given && taken.has(given)) err(`energy.${e.index}`, `id "${given}" is used twice.`);
    let id = given ?? energySlug(e.name ?? e.kind);
    for (let n = 2; !given && taken.has(id); n++) id = `${energySlug(e.name ?? e.kind)}_${n}`;
    e.id = id;
    taken.add(id);
  }
  const hub = energy.find((e) => e.kind === "inverter") ?? energy.find((e) => e.kind === "battery") ?? energy.find((e) => e.kind === "grid");
  for (const e of energy) {
    const to = h.energy![e.index].to;
    if (to !== undefined) {
      const target = energy.find((x) => x.id === to);
      if (!target || target === e) err(`energy.${e.index}`, `to must be the id of another energy item (${energy.filter((x) => x !== e).map((x) => x.id).join(", ")}), got "${to}".`);
      else e.to = target.index;
    } else if (hub && hub !== e) e.to = hub.index;
  }

  if (issues.some((i) => i.severity === "error")) return { house: null, issues };
  if (h.inverted_covers !== undefined && !(Array.isArray(h.inverted_covers) && h.inverted_covers.every((c) => typeof c === "string")))
    err("inverted_covers", "inverted_covers must be a list of cover entities.");
  const invertedCovers = Array.isArray(h.inverted_covers) ? h.inverted_covers.filter((c) => typeof c === "string") : [];
  const robots: Robot[] = [];
  (h.robots ?? []).forEach((r, index) => {
    const rp = `robots.${index}`;
    const kind = r?.entity?.split(".")[0];
    if (kind !== "vacuum" && kind !== "lawn_mower") return err(rp, `entity must be a vacuum.* or lawn_mower.* entity, got ${JSON.stringify(r?.entity)}.`);
    const li = levelIndex.get(r.level);
    if (li === undefined) return err(rp, `level must be one of ${[...levelIndex.keys()].join(", ")}, got ${JSON.stringify(r.level)}.`);
    if (!Array.isArray(r.dock) || r.dock.length !== 2) return err(rp, "dock must be [x, y] in metres.");
    const points = (r.position?.points ?? []).filter((p) => Array.isArray(p) && p.length === 2);
    const map = r.map;
    const pair = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number");
    if (map !== undefined && !(typeof map?.entity === "string" && map.entity.startsWith("image.") && pair(map.size) && pair(map.origin) && typeof map.scale === "number" && map.scale > 0 && (map.rotation === undefined || typeof map.rotation === "number")))
      return err(`${rp}.map`, "map needs entity (image.*), size [width, height] in pixels, origin [x, y] in metres, scale (metres a pixel) and optionally rotation.");
    robots.push({
      index,
      entity: r.entity,
      kind,
      name: r.name,
      levelIndex: li,
      dock: [r.dock[0], r.dock[1]],
      ...(r.position ? { position: { entity: r.position.entity ?? r.entity, attribute: r.position.attribute, ...(typeof r.position.service === "string" ? { service: r.position.service } : {}), points: points.map(([a, b]) => [[a[0], a[1]], [b[0], b[1]]] as [Vec2, Vec2]) } } : {}),
      ...(map ? { map: { entity: map.entity, size: [map.size[0], map.size[1]], origin: [map.origin[0], map.origin[1]], scale: map.scale, rotation: map.rotation ?? 0 } } : {}),
    });
  });
  const sections: Section[] = [];
  (h.sections ?? []).forEach((s, index) => {
    const sp = `sections.${index}`;
    const point = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "number");
    if (typeof s?.id !== "string" || !Array.isArray(s.line) || s.line.length < 2 || !s.line.every(point)) return err(sp, "A section needs id, line: [[x, y], [x, y], …] and look: north, east, south or west.");
    if (!SIDES.includes(s.look)) return err(`${sp}.look`, `look must be one of ${SIDES.join(", ")}, got ${JSON.stringify(s.look)}.`);
    const line = s.line.map(([x, y]) => [x, y] as Vec2);
    const u = (p: Vec2) => (s.look === "east" || s.look === "west" ? p[1] : p[0]);
    if (Math.abs(u(line[line.length - 1]) - u(line[0])) < 0.5) return err(`${sp}.line`, "line must run across the way one looks (at least 0.5 m), e.g. from west to east for look: north.");
    // a stepped line keeps going one way across: each stretch keeps the strip across from it
    const way = Math.sign(u(line[line.length - 1]) - u(line[0]));
    const back = line.findIndex((p, i) => i > 0 && (u(p) - u(line[i - 1])) * way < -1e-6);
    if (back > 0) return err(`${sp}.line.${back}`, "line must keep going one way across the view; a step goes straight back or forth, not back across.");
    if (s.depth !== undefined && !(typeof s.depth === "number" && s.depth > 0)) return err(`${sp}.depth`, `depth must be metres (more than 0), got ${JSON.stringify(s.depth)}.`);
    sections.push({ id: s.id, name: typeof s.name === "string" ? s.name : s.id, line, look: s.look, ...(s.depth !== undefined ? { depth: s.depth } : {}) });
  });
  if (h.north !== undefined && typeof h.north !== "number") err("north", `north must be degrees (a number), got ${JSON.stringify(h.north)}.`);
  const north = typeof h.north === "number" ? h.north : 0;
  const of = (id: unknown, domain: string) => typeof id === "string" && id.startsWith(`${domain}.`);
  if (h.weather !== undefined && !of(h.weather, "weather")) err("weather", `weather must be a weather.* entity, got ${JSON.stringify(h.weather)}.`);
  if (h.snow_depth !== undefined && !of(h.snow_depth, "sensor")) err("snow_depth", `snow_depth must be a sensor.* entity, got ${JSON.stringify(h.snow_depth)}.`);
  const named = typeof h.display_name === "string" && !!h.display_name.trim();
  if (h.display_name !== undefined && !named) err("display_name", 'display_name must be the text on the button for the whole house, e.g. "All".');
  return { house: { id: h.id, name: h.name ?? h.id, ...(named ? { displayName: h.display_name } : {}), walls, levels, vertical, roof, energy, invertedCovers, robots, sections, north, ...(of(h.weather, "weather") ? { weather: h.weather } : {}), ...(of(h.snow_depth, "sensor") ? { snowDepth: h.snow_depth } : {}), ...(h.facade ? { facade: h.facade } : {}), ...(h.pieces?.length ? { pieces: h.pieces } : {}) }, issues };
}

/** Whether p lies on the polygon's boundary (a room sharing a wall with the house). */
function onBoundary(p: Vec2, poly: Vec2[]): boolean {
  return edges(poly).some(([a, b]) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l;
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l < 0.01 && t > -0.01 && t < l + 0.01;
  });
}
