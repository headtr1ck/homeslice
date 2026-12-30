// Builds a three.js scene from the expanded model and renders it on demand. Plan (x, y)
// maps to world (x, z) with y up, so south is +z. Nothing renders continuously: frames
// are drawn on request, and during short transitions (focusing a floor) only until the
// transition ends.

import { effectAt, effectSeed, visibleStep } from "./effects";
import type { LightEffect } from "../ha/hass";
import { conditionKey, treeStage } from "../model/seasons";
import { FINISHES, resolveKind } from "../model/modern";
import { photoUrl } from "../ha/photos";
import { LAMP_RANGE, LampReach, inRange, reachMap, readsLampReach, type Blocker } from "./lamp-reach";
import { Weather, type WeatherKind } from "./weather";
import * as THREE from "three";
import { fitAround, hull, mixFit, UNMOVED, type Fit, type Rect } from "./fit";
import { simplePiece } from "./simple";
import { detailFor, fitModel, loadModel, modelColor } from "./models";
import { nearestCorner, offsetPolygon, perimeterPath } from "../model/route";
import { finishLook, onFinishLoaded } from "./finishes";
import { FINISHES_BY_ID, TEXTURE_COLOR, isTexture } from "../model/finishes";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { InfoInput, RoofPart, Room, House, Level, LightType, PieceInput, Section, Side, Vec2, Vertical } from "../model/types";
import { without } from "../model/faces";
import { doorstep, hingeAtStart, innerPolygon, leftIsStart, outerFace, wallFoot, type Wall, type WallOpening } from "../model/walls";
import { alongLine, lineStretches, pieceShape } from "../model/lines";
import { bbox, clipHalfPlane, edgeDistance, innermost, labelPoint, nestedIn, normalizeOrientation, overlap, pointInPolygon, signedArea } from "../model/geometry";
import { followsGround, gardenGround, isFlat } from "../model/terrain";
import { drapeGeometry, earthSides, liftedGround } from "./outline";
import { type Column, type CutSource, type Strip, LOOK, acrossAxis, columnAt, pieceInSection, sectionColumns, sectionOpenings, sectionShows, sectionStrips, stripFaces } from "../model/sections";
import { flightOn, floorHeight } from "../model/steps";
import { colorOf, isDesigned, isGlazed, openingFront, openingOutline, shutters, type Part, type Role } from "../model/opening-design";
import { frontPieces, wallAround } from "./openings";
import { galleryRails, stairStringers, stairFrame, stairHoleOn, stairRail, stairTreads } from "../model/stairs";

/** `isometric`: parallel lines stay parallel; `perspective`: walls lean, like a photo. */
export type Projection = "isometric" | "perspective";

export interface Orientation {
  /** Compass direction the camera looks from: 0 north, 90 east, 180 south, 270 west. */
  azimuth: number;
  /** Degrees above the horizon. */
  elevation: number;
  projection?: Projection;
}

export interface ViewOptions {
  azimuth: number;
  elevation: number;
  /** Overview projection. */
  projection: Projection;
  /** Extra gap between levels in metres. */
  explode: number;
  /** Outer walls facing the camera are cut down to this height so you can look in… */
  cutHeight: number;
  /** …but only while the camera is lower than this many degrees; steeper views show full walls. */
  cutBelow: number;
  /** Which walls are cut down to that height: the outer ones in `front`, `none`, or `all`, inner walls too, whatever the angle. */
  cutWalls: "front" | "none" | "all";
  /** Camera when a level is focused; by default from the south, steep, with perspective. */
  focus: Orientation;
  /** Per-level camera when that level is focused, keyed by level id. */
  levels: Record<string, Partial<Orientation>>;
  /** Draw outdoor areas (garden, terrace); they are see-through so lower floors show. */
  showOutdoor: boolean;
  /** Draw the house's roof in the overview (hidden while a floor is picked or hovered). */
  roof: boolean;
  /** Furniture from simple shapes, or detailed models (loaded when first needed). */
  furniture: "simple" | "detailed";
  /** A floor plan: no shadows (they read as dirt from above), gardens framed with the floor, walls dark as on a drawn plan, door swings on the floor. */
  plan: boolean;
  /** Floors next to each other, left to right from the lowest, instead of stacked (a plan of every floor). */
  sideBySide: boolean;
  /** The model is only some of the house's rooms: what is told to be elsewhere (a lamp, a robot, a label) isn't drawn. */
  only: boolean;
  /**
   * Where the house is on the card: `auto` moves it out from under the card's buttons, else per cent of the
   * card's width to the right and of its height down (`[0, 0]`, or just 0: in the middle).
   */
  offset: "auto" | [number, number] | 0;
  /** Walls (and doors, windows) end at this height: a tilted plan that looks into the rooms (null: full height). */
  lowWalls: number | null;
}

/**
 * How far the pieces of a wall reach into each other (m): only touching, light and what is behind
 * show between them as a fine line.
 */
const LAP = 0.004;

/** Which faces a piece of a wall has. Those inside the wall are left out: at a joint they'd show as a fine line. */
interface Faces {
  /** Its ends (along the wall): whole, only from one height to another (beside an opening), or none. */
  start?: boolean | [number, number];
  end?: boolean | [number, number];
  top?: boolean;
  bottom?: boolean;
  /** Its long faces (local +z and −z): whole, from one place along the wall to another, or none. */
  front?: boolean | [number, number];
  back?: boolean | [number, number];
}

/**
 * The other walls that an end of this one (`at` metres along it) is inside of or runs on into, over its whole
 * width and height, and how far in from there each of its long faces is inside them (local +z, −z). None: its end shows.
 */
function buried(w: Wall, at: number, walls: Wall[]): { others: Wall[]; depth: [number, number] } {
  const frame = (x: Wall) => {
    const l = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1;
    return { l, v: [(x.b[0] - x.a[0]) / l, (x.b[1] - x.a[1]) / l] as Vec2 };
  };
  const { v: u, l: length } = frame(w);
  // from the end back along the wall
  const back = at > length / 2 ? -1 : 1;
  const others = new Set<Wall>();
  const depth = [1, -1].map((k) => {
    const p: Vec2 = [w.a[0] + u[0] * at - u[1] * k * (w.thickness / 2), w.a[1] + u[1] * at + u[0] * k * (w.thickness / 2)];
    let deep = -1;
    for (const x of walls) {
      // (rooms on other floor heights have walls of other heights)
      if (x === w || x.type === "open" || x.floors || w.floors || x.height < w.height - 0.01) continue;
      const { l, v } = frame(x);
      const along = (p[0] - x.a[0]) * v[0] + (p[1] - x.a[1]) * v[1];
      const across = (p[1] - x.a[1]) * v[0] - (p[0] - x.a[0]) * v[1];
      const [lo, hi, half] = [-x.extendStart, l + x.extendEnd, x.thickness / 2];
      const slack = 0.005;
      if (Math.abs(across) > half + slack || along < lo - slack || along > hi + slack) continue;
      if (x.openings.some((o) => o.end > along - w.thickness - slack && o.start < along + w.thickness + slack)) continue;
      others.add(x);
      // well inside it (not in the plane of its face): until the wall's face leaves it again
      const well = 0.001;
      const [da, dc] = [back * (u[0] * v[0] + u[1] * v[1]), back * (u[1] * v[0] - u[0] * v[1])];
      const until = (from: number, by: number, min: number, max: number) => (from < min || from > max ? 0 : Math.abs(by) < 1e-6 ? Infinity : ((by > 0 ? max : min) - from) / by);
      deep = Math.max(deep, 0, Math.min(until(along, da, lo + well, hi - well), until(across, dc, -half + well, half - well)));
    }
    return deep;
  }) as [number, number];
  return depth.some((d) => d < 0) ? { others: [], depth: [0, 0] } : { others: [...others], depth };
}

export const DEFAULT_VIEW: ViewOptions = {
  azimuth: 250,
  elevation: 38,
  projection: "isometric",
  explode: 2.6,
  cutHeight: 0.4,
  cutBelow: 60,
  cutWalls: "front",
  focus: { azimuth: 180, elevation: 65, projection: "perspective" },
  levels: {},
  showOutdoor: true,
  roof: false,
  furniture: "detailed",
  plan: false,
  sideBySide: false,
  only: false,
  offset: "auto",
  lowWalls: null,
};

/** View options from a card config or a saved view (which use snake_case keys). */
export function viewOptions(
  view: (Partial<ViewOptions> & { cut_height?: number; cut_below?: number; cut_walls?: ViewOptions["cutWalls"]; show_outdoor?: boolean; locked?: boolean; id?: string; name?: string }) | undefined,
): Partial<ViewOptions> {
  if (!view) return {};
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { cut_height, cut_below, cut_walls, show_outdoor, locked, id, name, ...rest } = view;
  return {
    ...rest,
    ...(cut_height !== undefined ? { cutHeight: cut_height } : {}),
    ...(cut_below !== undefined ? { cutBelow: cut_below } : {}),
    ...(cut_walls !== undefined ? { cutWalls: cut_walls } : {}),
    ...(show_outdoor !== undefined ? { showOutdoor: show_outdoor } : {}),
  };
}

/** The least power that moves the pulses on a flow line. */
const MIN_FLOW_WATTS = 10;
/** The pulses on a flow line and the gaps between them, in metres. */
const DASH = 0.45;
const GAP = 1.35;
// a robot's map picture on the card: fetched again at most this often while it changes
const ROBOT_MAP_MS = 5000;

// One perspective camera does both: "isometric" is a very narrow lens from far away, so
// switching projections animates as a smooth zoom.
const FOV: Record<Projection, number> = { isometric: 3, perspective: 40 };

export interface LightLook {
  rgb: [number, number, number];
  /** 0..1 */
  brightness: number;
  /** An effect it runs: drawn moving (see effects.ts) unless the viewer asked for less motion. */
  effect?: LightEffect;
}

/** The animated camera state. */
interface CameraState {
  azimuth: number;
  elevation: number;
  fov: number;
}

/** How the house is drawn: by day, at night, as a white model or as a blueprint. */
export type Look = "day" | "night" | "white" | "blueprint";

const BLUEPRINT = { background: "#0b1a33", surface: "#2f5c9e", glass: "#6aa6ff", piece: "#7fb2f0" };

/** The night look's outlines, unless the card picks another colour. */
export const DEFAULT_ACCENT = "#4fc3f7";

/** How high the camera looks at a section, in degrees. */
const SECTION_ELEVATION = 18;
/** What lies beyond a section's depth: a faint ghost. */
const GHOST_COLOR = "#8f9aa6";
/** The faces a section cuts through walls and slabs. */
const CUT_FACE = "#090a0d";
/** The cut faces of walls and slabs (as the shader writes it, after the colour space). */
const CUT_COLOR = "0.035, 0.04, 0.05";

const COLORS = {
  earth: "#6b5a46",
  plinth: "#9a958c",
  wall: "#eeeae3",
  planWall: "#3a3f45",
  heatFloor: "#a9a9a7",
  cameraView: "#4fa3ff",
  cameraMotion: "#ff4d4d",
  slab: "#6f7275",
  stairs: "#d8d3ca",
  tread: "#c9965c",
  steel: "#3b4046",
  glass: "#9cc8ee",
  glassOpen: "#ffb05c",
  /** A tilted window: paler than an open one, still not closed. */
  glassTilted: "#ffd98a",
  door: "#a77b55",
  entranceDoor: "#f3f3f0",
  frosted: "#dde7ee",
  garageDoor: "#7d858d",
  shutter: "#5d666f",
  blind: "#ece6da",
  slat: "#d9dcdf",
  /** An outside venetian blind's aluminium slats. */
  raffstore: "#9aa1a8",
  shutterBox: "#4a5159",
  stripClosed: "#6b747c",
  stripOpen: "#7fb0ff",
  awning: "#d9c9a3",
  roof: "#8e5b45",
  panel: "#1d2b44",
  panelFrame: "#b9c0c8",
};

/** Colours of the energy overlay, per kind. */
export const ENERGY_COLORS: Record<string, string> = {
  solar: "#ffc23d",
  battery: "#4cd07d",
  grid: "#5aa9ff",
  inverter: "#c9d1d9",
  device: "#ff8a4c",
};

/** An item of the energy overlay as the renderer needs it. */
export interface EnergyItem {
  key: string;
  /** The item its flow line goes to (null: none). */
  to: string | null;
  kind: string;
  levelIndex: number | null;
  at: Vec2 | null;
  roof: string;
}

/** A point of a flow line: on a level, in that level's coordinates (it moves with the level). */
interface RoutePoint {
  levelIndex: number;
  local: THREE.Vector3;
}

/** The solar field on its roof side, for starting its line at the field's edge. */
interface SolarField {
  /** Where the field starts and ends along the ridge. */
  ends: [number, number];
  /** A point on the roof: `r` along the ridge, `k` from the eave (0) to the ridge (1). */
  at: (r: number, k: number) => THREE.Vector3;
  /** How far along the ridge a plan point is. */
  rOf: (p: Vec2) => number;
}

type EnergyPoint = { levelIndex: number; local: THREE.Vector3; onRoof?: boolean; field?: SolarField };

interface Flow {
  key: string;
  to: string;
  /** From the item along the walls and down a corner of the house to `to`. */
  route: RoutePoint[];
  /** The cable, always shown; `dots`: the coloured pulses moving along it (and their glow). */
  line: Line2;
  dots: THREE.Group;
  pulse: LineMaterial;
  glow: LineMaterial;
  geometry: LineGeometry;
  /** The world positions last given to the geometry (it is rebuilt only when they change). */
  placed: string;
  /** Watts towards `to` (negative: away from it). */
  watts: number;
  /** How far its pulses have run, in metres. */
  run: number;
}
const FOCUS_MS = 600;
const HOVER_MS = 160;
/** Opacity of the levels above a hovered level. */
/** Hovered: the floors above slide up out of the way and fade out completely (no ghosts). */
const HOVER_FADE = 0;
const HOVER_TINT = new THREE.Color(0x1d3047);
const SHUTTER_DEPTH = 0.05;

/** Shape in the XY plane that lands on the XZ plane after rotateX(-90°). */
function shapeOf(poly: Vec2[], holes: Vec2[][] = []): THREE.Shape {
  const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, -y)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, -y))));
  return shape;
}

/** For tests and debugging. */
export type RoofShape = House["roof"];

/** A soft round spot of light: white in the middle, fading out to the edge. */
function glowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.75)");
  g.addColorStop(0.45, "rgba(255,255,255,0.3)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bright at the top, fading out downwards: cones of downlights, washes on walls. */
function fadeTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,0.55)");
  g.addColorStop(0.35, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bright at the bottom, fading out upwards: the night look's light at the foot of walls. */
function riseTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 64, 0, 0);
  g.addColorStop(0, "rgba(255,255,255,0.6)");
  g.addColorStop(0.3, "rgba(255,255,255,0.2)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Pipe runs filling a polygon (plan metres): straight runs `spacing` apart, `inset` from
 * the walls, joined at alternating ends where a run is one piece. As [from, to] in plan x/y.
 */
export function serpentine(poly: Vec2[], spacing: number, inset: number): [Vec2, Vec2][] {
  const ys = poly.map((p) => p[1]);
  const runs: Vec2[][] = [];
  for (let y = Math.min(...ys) + inset; y <= Math.max(...ys) - inset + 1e-9; y += spacing) {
    const xs: number[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    xs.sort((p, q) => p - q);
    const row: Vec2[] = [];
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 2 * inset + 0.05) row.push([xs[i] + inset, xs[i + 1] - inset]);
    runs.push(row);
  }
  const out: [Vec2, Vec2][] = [];
  let y = Math.min(...ys) + inset;
  runs.forEach((row, i) => {
    for (const [x0, x1] of row) out.push([[x0, y], [x1, y]]);
    const next = runs[i + 1];
    if (row.length === 1 && next?.length === 1) {
      // the bend: at the right end after an even run, the left after an odd one
      const end = i % 2 === 0 ? 1 : 0;
      out.push([[row[0][end], y], [next[0][end], y + spacing]]);
    }
    y += spacing;
  });
  return out;
}

/**
 * A slab of snow `t` thick over a flat outline (counter-clockwise, in its own plane, raised
 * along z): straight sides up to where its outer edges round off (by about half the
 * thickness), a flat top; edges marked `shared` (meeting another face) stay square, so
 * neighbouring slabs join without a gap.
 */
export function snowSlabGeometry(flat: THREE.Vector2[], shared: boolean[], t: number): THREE.BufferGeometry {
  const r = Math.min(t * 0.5, 0.3);
  const steps = 4;
  const nrm = flat.map((p, i) => {
    const q = flat[(i + 1) % flat.length];
    return new THREE.Vector2(q.y - p.y, p.x - q.x).normalize(); // outward for a counter-clockwise outline
  });
  // the outline with each outer edge moved in by d (shared ones stay): corners where the moved edges meet
  const inset = (d: number) =>
    flat.map((p, i) => {
      const j = (i - 1 + flat.length) % flat.length;
      const a = nrm[j].clone().multiplyScalar(shared[j] ? 0 : -d);
      const b = nrm[i].clone().multiplyScalar(shared[i] ? 0 : -d);
      const p1 = flat[j].clone().add(a);
      const d1 = p.clone().sub(flat[j]);
      const p2 = p.clone().add(b);
      const d2 = flat[(i + 1) % flat.length].clone().sub(p);
      const den = d1.x * d2.y - d1.y * d2.x;
      if (Math.abs(den) < 1e-9) return p.clone().add(b);
      const k = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / den;
      return p1.clone().add(d1.multiplyScalar(k));
    });
  // rings from the foot up: the foot, where the rounding starts, round to the top
  const rings: { pts: THREE.Vector2[]; z: number }[] = [{ pts: inset(0), z: 0 }];
  for (let k = 0; k <= steps; k++) {
    const a = (k / steps) * (Math.PI / 2);
    rings.push({ pts: inset(r * (1 - Math.cos(a))), z: t - r + r * Math.sin(a) });
  }
  const pos: number[] = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    const [lo, hi] = [rings[k], rings[k + 1]];
    for (let i = 0; i < flat.length; i++) {
      const j = (i + 1) % flat.length;
      const q = [
        [lo.pts[i], lo.z],
        [lo.pts[j], lo.z],
        [hi.pts[j], hi.z],
        [hi.pts[i], hi.z],
      ] as [THREE.Vector2, number][];
      for (const n of [0, 1, 2, 0, 2, 3]) pos.push(q[n][0].x, q[n][0].y, q[n][1]);
    }
  }
  // the flat top
  const top = rings[rings.length - 1];
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(top.pts, [])) {
    // facing up, whichever way the triangulation turned it
    const [pa, pb, pc] = [top.pts[a], top.pts[b], top.pts[c]];
    const up = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x) > 0;
    for (const q of up ? [pa, pb, pc] : [pa, pc, pb]) pos.push(q.x, q.y, top.z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flat faces (convex, in order) as one geometry, textured in metres: u along `along`
 * (the eave), v up the face.
 */
export function roofGeometry(faces: { pts: THREE.Vector3[]; along: THREE.Vector3; origin?: THREE.Vector3 }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const { pts, along, origin: shared } of faces) {
    const a = along.clone().normalize();
    const normal = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    const up = new THREE.Vector3().crossVectors(normal, a).normalize();
    // v grows up the slope
    if (up.y < 0) up.negate();
    // (pieces of one face give its corner: their textures run on across them)
    const origin = shared ?? pts[0];
    const map = (p: THREE.Vector3) => [p.clone().sub(origin).dot(a), p.clone().sub(origin).dot(up)];
    for (let i = 1; i + 1 < pts.length; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        pos.push(p.x, p.y, p.z);
        uv.push(...map(p));
      }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function holesFor(level: Level, vertical: Vertical[]): Vec2[][] {
  // a stairwell cuts the floors it leads up to, not the one it starts on (nor the floor before
  // the first step of a stair starting there)
  return vertical.filter((v) => level.index > v.from && level.index <= v.to && v.part !== "flight").map((v) => stairHoleOn(v, vertical, level.index));
}

/** Lamps lighting the scene at once (a fixed number: changing it would rebuild every shader). */
const LIGHT_POOL = 8;

interface LevelState {
  group: THREE.Group;
  baseY: number;
  materials: Set<THREE.Material>;
  /** Materials of walls, slabs and stairs (not floors, whose glow shows the lights). */
  tintable: THREE.MeshLambertMaterial[];
  /** Animated values: 0..1 opacity and lift in metres for focus, 0..1 opacity for hover. */
  opacity: number;
  lift: number;
  hoverOpacity: number;
  /** Metres the level is lifted out of the way while a level below it is hovered. */
  hoverLift: number;
}

/**
 * A cover is drawn twice: as a shutter outside the window, and as a status strip on top
 * of the cut-down wall. Which one shows depends on the camera.
 */
interface CoverView {
  shutter: { mesh: THREE.Mesh; top: number; height: number } | null;
  /** An outside venetian blind (raffstore): its slats from the top down, let down as far as it is closed, turned by its tilt. */
  slats?: THREE.Mesh[];
  /** Its slats' tilt: 0 shut … 1 level. */
  tilt?: number;
  strip: { mesh: THREE.Mesh; material: THREE.MeshLambertMaterial };
  normal: Vec2;
  cuttable: boolean;
  /** 0 open … 1 closed */
  closed: number;
  /** A garage door with a contact but no cover: open or closed with the contact. */
  byContact?: boolean;
}

/** What a linked device shows (see ha/devices.ts). */
export interface DeviceLook {
  /** Switched on (a TV on, a fire burning, a pump powered). */
  on: boolean;
  /** Doing its work: playing, running, heating, charging. */
  active: boolean;
  /** Covers: 1 open … 0 closed. */
  open?: number | null;
  /** Climate: what it is doing, for the status light's colour; alarms are red. */
  tone?: "heat" | "cool" | "alarm" | null;
  /** Fans: 0 … 1. */
  speed?: number | null;
  /** Media: the picture of what plays (cover art), shown on screens. */
  picture?: string | null;
  /** Trackers (a car, a bike): false while it is away, and the piece is not drawn. */
  present?: boolean;
}

/** swing: around a side hinge; tilt: in at the top; top: out at the bottom (top-hung); slide / lift: along (a lift-and-slide door all the way); rise: up (a sash window); fold: in pairs towards the jamb. */
type LeafHow = "swing" | "tilt" | "top" | "slide" | "lift" | "rise" | "fold";

/** A light as the card places it (see model/lights.ts PlacedLight). */
export interface LampPlace {
  levelId: string;
  entity: string;
  at: Vec2;
  type?: LightType;
  spots?: Vec2[];
  to?: Vec2;
  /** A strip along a line: its points, corners rounded if smooth. */
  line?: Vec2[];
  smooth?: boolean;
  height?: number;
  /** Indirect light: the room's floor inside its walls, whose walls it washes. */
  outline?: Vec2[];
}

/** Draws one moving part of a door or window, or (`own`) only its pivot. */
type OpenLeaf = (s0: number, s1: number, z0: number, z1: number, material: THREE.Material, thickness: number, how: LeafHow, own?: { fromStart: boolean; face?: number; reach?: number; inset?: number }) => LeafView;

interface LeafView {
  pivot: THREE.Group;
  how: LeafHow;
  /** +1: the leaf runs from its hinge along the wall's direction, -1 against it. */
  dir: number;
  u: Vec2;
  n: Vec2;
  /** +1: it opens to the n side of the wall, -1 to the other. */
  swing: number;
  width: number;
  /** How far it slides, of its width (a sash that rises: metres up; a folding leaf: the how manyth from the hinges). */
  reach?: number;
  /** Where its hinge is while closed (plan). */
  home: Vec2;
  /**
   * 0 closed … 1 open: where it goes, and where it is. A turn-and-tilt window (how "tilt")
   * goes below 0 when swung open (−1 fully): from tilted to open it passes through closed, as a real one does.
   */
  target: number;
  now: number;
  shown?: boolean;
  /** Adds a part that moves with the leaf (glass in a door). */
  add(s0: number, s1: number, z0: number, z1: number, material: THREE.Material, thickness: number): THREE.Mesh;
  /** From the wall (metres along it and up) to the leaf's own frame. */
  place(p: Vec2): Vec2;
}

interface DeviceParts {
  materials: THREE.MeshLambertMaterial[];
  spinners: THREE.Object3D[];
  curtains: THREE.Object3D[];
  pulsers: THREE.Object3D[];
  /** Shown (and turning) only while it runs: a sprinkler's spray. */
  sprays: THREE.Object3D[];
  /** A gate's leaf: swings or slides open with its device (Builder.leaf). */
  leaves: THREE.Object3D[];
  piece: THREE.Object3D;
}

export class HouseRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private root = new THREE.Group();
  private section: Section | null = null;
  /**
   * Per floor, per stretch across: the clipping planes of one draw (the floor's room there,
   * whole from its front).
   */
  private sectionPasses: THREE.Plane[][][] = [];
  /** Per floor, the stretches across and the room each shows. */
  private sectionColumns: Column[][] = [];
  /** With a depth: per strip of the line, the planes keeping what lies beyond it. */
  private sectionGhost: THREE.Plane[][] = [];
  /** Counts the sections shown: what parts of a floor reach is measured once per section. */
  private sectionRun = 0;
  /** The rooms a section shows, as level/room. */
  sectionRoomsShown = new Set<string>();
  /** The section's strips and each floor's rooms (what is where it shows, for lamps and notes). */
  private sectionPlan: { strips: Strip[]; rooms: { id: string; polygon: Vec2[] }[][] } | null = null;
  private ghost: THREE.MeshBasicMaterial | null = null;
  /** Each floor's walls and slabs, for the faces a section cuts (built with the floor). */
  private cutSources: CutSource[] = [];
  private cutBuilding: CutSource | null = null;
  /** The faces the section shown cuts, one mesh per floor. */
  private cutFaces: THREE.Mesh[] = [];
  /** Each floor's walls (with their doors and windows), for the marks a section draws. */
  private sectionWalls: Wall[][] = [];
  /** A section's marks of doors and windows (outlines in front, signs in side walls), by opening. */
  private sectionMarks = new Map<string, LineMaterial[]>();
  private sectionMarkObjects: THREE.Object3D[] = [];
  /** Pieces a section leaves out or draws as outlines (shown again after it). */
  private sectionHidden: THREE.Object3D[] = [];
  private sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private sky = new THREE.HemisphereLight(0xffffff, 0x50555c, 1.4);
  private ambient = new THREE.AmbientLight(0xffffff, 0.35);
  /** The real sun (plan degrees: 0 north, 90 east) or null for the default light from the south-west. */
  private sunAt: { azimuth: number; elevation: number } | null = null;
  private view: ViewOptions = DEFAULT_VIEW;
  private levels: LevelState[] = [];

  private levelIds: string[] = [];
  /** Room floors keyed by `level/room`, each with its own material so it can glow. */
  private floors = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>();
  private covers = new Map<string, CoverView>();
  /** Inside blinds by opening: a fabric roller (one panel) or venetian slats. */
  private blinds = new Map<string, { style: "roller" | "venetian"; parts: THREE.Mesh[]; top: number; height: number; normal: Vec2; cuttable: boolean; closed: number; tilt: number }>();
  private glasses = new Map<string, THREE.MeshLambertMaterial>();
  /** Lamps by entity: the fitting and its pool of light on the floor. */
  private lamps = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]>();
  /** The glowing parts (bulbs, shades, opal glass) of pieces linked to a light, by light. */
  private pieceGlows = new Map<string, THREE.MeshLambertMaterial[]>();
  /** What decorative lights (light tiles, a neon sign) throw on the wall behind them, by their lamp. */
  private pieceShines = new Map<string, THREE.MeshBasicMaterial[]>();
  /**
   * Real light from the lamps that are on: a fixed pool (the shaders never change), given
   * to the brightest lamps on the levels in view. Where each lamp is: level and plan point.
   */
  private lightPool: THREE.PointLight[] = [];
  private lampPlaces = new Map<string, { level: number; at: Vec2; high?: boolean }[]>();
  /** Where each of those lights gets to: walls and closed doors stop it. */
  private lampReach: LampReach;
  /** Each floor's walls as the lamps meet them, kept until a door, window, shutter or blind moves. */
  private blockers = new Map<number, Blocker[]>();
  /** 0 by day … 1 at night: lamps light the rooms more when it is dark. */
  private night = 0;
  /** How strong lamps and sunlight are (1: as they come), the card's choice. */
  private brightness = { lamps: 1, sun: 1 };
  /** Each light's last look, for pieces that finish loading later. */
  private lampLooks = new Map<string, LightLook | null>();
  /** Pieces linked to an entity, for taps. */
  private linked: THREE.Object3D[] = [];
  /** Pieces with something to know about them (the house book): found under the mouse like linked ones. */
  private described: THREE.Object3D[] = [];
  /** Pieces shown only while an entity is on, and what those entities say. */
  private conditional: THREE.Object3D[] = [];
  /** Tall garden pieces that fade when in the way, and their see-through materials. */
  private occluders: THREE.Object3D[] = [];
  private ghosts = new Map<THREE.Material, THREE.Material>();
  private edgeMaterial = new THREE.LineBasicMaterial({ color: "#5f6770", transparent: true, opacity: 0.5 });
  private occluderView = "";
  private shownWhen = new Map<string, boolean>();
  /** Shows conditional pieces whatever their entity or season (the editor). */
  showConditional = false;
  /** The day the trees show (blossom, leaves, bare branches) and whether the house is in the southern hemisphere. */
  calendar: { now: Date; south: boolean } = { now: new Date(), south: false };
  /** The parts of linked pieces their device drives (screens, flames, fans…), by entity. */
  private devices = new Map<string, DeviceParts[]>();
  private deviceLooks = new Map<string, DeviceLook | null>();
  private look: Look = "day";
  /** Each material's own colour and texture, while a look paints over them. */
  private ownLooks = new WeakMap<THREE.Material, { color: THREE.Color; map: THREE.Texture | null }>();
  private accent = DEFAULT_ACCENT;
  private outlines: THREE.Group[] = [];
  /** Cameras' views on the floor, by camera. */
  private cameraViews = new Map<string, THREE.MeshBasicMaterial[]>();
  /** A drawn plan's door swings (wide lines need the canvas size). */
  private planLines: LineSegments2[] = [];
  /** Door leaves and window panes that open with their contact, by opening. */
  private leaves = new Map<string, LeafView[]>();
  private lastSpin = 0;
  private lastFlow = 0;
  /** Whether something moved at the last frame (a gap after it is slowness, not a pause). */
  private spunLast = false;
  private turnFrame = 0;
  /** Where the next floor starts when floors are side by side. */
  private sideX = 0;
  private lampObjects: THREE.Object3D[] = [];
  private glowTexture?: THREE.Texture;
  private fadeTexture?: THREE.Texture;
  private riseTexture?: THREE.Texture;
  private white?: THREE.Texture;
  private roof: THREE.Group | null = null;
  /** Furniture materials of the level being built. */
  private furnitureMaterials = new Map<string, THREE.MeshLambertMaterial>();
  /** Built-in pieces built for this house, by what they look like: copies share the geometry. */
  private modernBuilt = new Map<string, THREE.Group | null>();
  /** Detailed furniture models' materials turned into the level's, per level being built. */
  private modelMaterials = new Map<THREE.Material, THREE.MeshLambertMaterial>();
  private modelMaterialsOutside = new Map<THREE.Material, THREE.MeshLambertMaterial>();
  /** Bumped on every rebuild, so models that arrive late skip a house that is gone. */
  private generation = 0;
  private pendingModels: Promise<void>[] = [];
  /** Called when something changes without a call from outside (a model has loaded). */
  onChange?: () => void;
  /** The roof's shape and the level it sits on, for placing solar panels. */
  private roofInfo: { level: Level; shape: RoofShape } | null = null;
  private energyObjects: THREE.Object3D[] = [];
  /** Robots: their body (moved to the live position) and status ring, on their level. */
  private robots = new Map<string, { levelIndex: number; dock: Vec2; body: THREE.Group; ring: THREE.MeshBasicMaterial; glide?: { from: Vec2; to: Vec2; start: number; ms: number }; seen?: boolean }>();
  private robotObjects: THREE.Object3D[] = [];
  /** Roofs of buildings standing on their own, by level. */
  private annexRoofs: { levelIndex: number; group: THREE.Group }[] = [];
  /** Robots' map pictures on their floors: the picture shown, when it was last fetched. */
  private robotMaps = new Map<string, { mesh: THREE.Mesh; material: THREE.MeshBasicMaterial; url: string; at: number; later?: number }>();
  /** Where each energy item is, in its level group's coordinates (solar: on the roof). */
  private energyPoints = new Map<string, EnergyPoint>();
  private flows: Flow[] = [];
  /** Each level's outline and storey height, for routing the energy lines along the house. */
  private levelOutlines: Vec2[][] = [];
  private levelHeights: number[] = [];
  private levelRooms: Vec2[][][] = [];
  /** Awnings by "level/room": the fabric scales along its depth with the cover position. */
  private awnings = new Map<string, THREE.Mesh>();
  /** Upper parts of outer walls, hidden while they face a low camera. */
  /** What hides while its wall is cut low; `top`: what then closes the part that stays. */
  private cuttables: { mesh: THREE.Mesh; normal: Vec2; top?: THREE.Mesh }[] = [];
  /** Ends of walls inside others (`normals`), seen only while those are cut low and their own wall (`own`, if it can be) isn't. */
  private wallEnds: { mesh: THREE.Mesh; normals: Vec2[]; own: Vec2 | null }[] = [];
  /** Pieces hanging on walls that can be cut: see-through while theirs is. */
  private hanging: { piece: THREE.Object3D; normal: Vec2 }[] = [];
  private building: Set<THREE.Material> | null = null;
  /** The house's facade finish (outside faces of exterior walls). */
  private facade?: string;
  private size = { width: 1, height: 1 };
  private focus: number | null = null;
  /** The room of that floor the camera is close to (its id). */
  private closeTo: string | null = null;
  private animation = 0;
  private hover: number | null = null;
  private hoverAnimation = 0;
  /** Current camera (animated between the overview and focus cameras). */
  orientation: CameraState = { azimuth: 0, elevation: 0, fov: FOV.isometric };
  /** What the camera frames (animated, levels at rest). */
  private box = new THREE.Box3();
  /** Interactive zoom on top of the framing (1 = fit). */
  zoom = 1;
  /** A two-finger move: metres along the screen's right and up, kept while turning (0 after a focus change). */
  pan = { x: 0, y: 0 };
  private viewDistance = 0;
  /** The house moved out from under the card's buttons (animated with the focus), and where those are (CSS px). */
  private fit = UNMOVED;
  private taken: Rect[] = [];
  private fitted = "";
  /** The places found so far: the same floor, size and buttons are the same place (a tree's model that came since doesn't move the house). */
  private fits = new Map<string, Fit>();
  /** Width / height of the whole house as seen by the overview camera. */
  aspect = 1.6;

  /**
   * `low` quality is for weak wall tablets: no shadows or edge smoothing, plain colours
   * instead of textures, two lamp lights, one pixel per CSS pixel.
   */
  readonly quality: "high" | "low";

  constructor(canvas: HTMLCanvasElement, options: { quality?: "high" | "low" } = {}) {
    this.quality = options.quality ?? "high";
    const low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true });
    this.renderer.shadowMap.enabled = !low;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.add(this.root);
    this.scene.add(this.sky, this.ambient);
    this.sun.castShadow = !low;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    // round shapes (hedges, bushes) would shade themselves in stripes without it
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    for (let i = 0; i < (low ? 2 : LIGHT_POOL); i++) {
      const light = new THREE.PointLight(0xffe4b8, 0, LAMP_RANGE, 1.4);
      this.lightPool.push(light);
      this.scene.add(light);
    }
    this.lampReach = new LampReach(this.lightPool.length);
    // a downloaded floor or wall texture arrived: draw again
    this.stopFinishes = onFinishLoaded(() => this.onChange?.());
  }
  private stopFinishes: () => void;

  // ----- building -----

  /** How much snow lies (0 none … 1 deep): every snowy material reads it, so a change only redraws. */
  private snow = { value: 0 };

  /**
   * Lets snow settle on a material outside: wherever its surface faces up it whitens, a thin
   * veil under a little snow, solid under deep snow, less on steep slopes, none on walls. `cards`: leaf cards, whose normals are their clump's (not flipped behind).
   */
  private snowy<M extends THREE.Material>(m: M, cards = false): M {
    if (m.userData.snowy) return m;
    m.userData.snowy = true;
    const snow = this.snow;
    m.onBeforeCompile = (shader) => {
      readsLampReach(shader);
      shader.uniforms.snowAmount = snow;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vSnowN;\nvarying vec3 vSnowP;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvSnowN = normalize(mat3(modelMatrix) * objectNormal);")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvSnowP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float snowAmount;
varying vec3 vSnowN;
varying vec3 vSnowP;
float snowHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float snowNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1.0, 0.0)), u.x), mix(snowHash(i + vec2(0.0, 1.0)), snowHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
float snowCover = 0.0;
if (snowAmount > 0.001) {
  vec3 sn = normalize(vSnowN)${cards ? "" : " * (gl_FrontFacing ? 1.0 : -1.0)"};
  float slope = smoothstep(0.3, 0.8, sn.y);
  // a dusting is a thin, even veil the surface shows through (only a fine grain in it); it
  // thickens to solid white as the snow deepens
  float thick = clamp(snowAmount * 2.2, 0.0, 1.0);
  float grain = snowNoise(vSnowP.xz * 14.0) * 0.5 + snowNoise(vSnowP.xz * 37.0) * 0.5;
  float cover = slope * thick * mix(0.7 + 0.3 * grain, 1.0, thick);
  // snow isn't flat paint: a faint unevenness in its white
  vec3 white = vec3(0.86, 0.88, 0.92) * (0.94 + 0.06 * snowNoise(vSnowP.xz * 23.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, white, cover);
  snowCover = cover;
}`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
// glitter: in each few centimetres of snow one ice crystal facing its own way; the rare ones
// lined up between the eye and the sky flash bright (others as the view turns)
if (snowCover > 0.05) {
  vec3 cell = floor(vSnowP * 22.0);
  float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  if (h > 0.95) {
    vec3 facet = normalize(vec3(fract(h * 17.0) - 0.5, 1.1, fract(h * 31.0) - 0.5));
    vec3 eye = normalize(cameraPosition - vSnowP);
    float glint = pow(max(dot(facet, normalize(eye + vec3(0.3, 0.9, 0.3))), 0.0), 60.0);
    totalEmissiveRadiance += vec3(3.2, 3.4, 4.0) * glint * snowCover;
  }
}`,
        );
    };
    m.customProgramCacheKey = () => (cards ? "snow-cards" : "snow");
    return m;
  }

  /**
   * Snow lying on the roofs, the garden and what stands in it, `metres` deep (null: none). A
   * dusting under a few centimetres, full cover from about 15 cm; deeper, a layer that thick
   * lies on the garden (burying what is lower) and on the roofs (less on steep ones).
   */
  setSnow(metres: number | null) {
    // (at most a metre: deeper looks no different from the card's height)
    const depth = metres && metres > 0.005 ? Math.min(1, metres) : 0;
    const value = Math.min(1, depth / 0.15);
    if (value === this.snow.value && depth === this.snowDepth) return;
    this.snow.value = value;
    this.snowDepth = depth;
    this.laySnow();
    this.onChange?.();
  }

  /** How deep the snow lies (metres); the layers on roofs and gardens follow it. */
  private snowDepth = 0;
  /** The layers of snow: each a face's outline (in its own plane), which edges meet another face, how much its slope holds. */
  private snowLayers: { mesh: THREE.Mesh; flat: THREE.Vector2[]; shared: boolean[]; factor: number; built: number; drape?: (geo: THREE.BufferGeometry) => THREE.BufferGeometry }[] = [];
  /** What stands in the garden low enough to be buried: a mound of snow lies over it. */
  private snowMounds: { mesh: THREE.Mesh; height: number; size: [number, number] }[] = [];

  /**
   * The snow layers as thick as the snow lies (on a roof as much as its slope holds), hidden
   * under 3 cm; rebuilt when the depth changes (their edges round off by the thickness). The
   * mounds over buried things as high as what they cover, once the snow is that deep.
   */
  private laySnow() {
    for (const layer of this.snowLayers) {
      const t = this.snowDepth * layer.factor;
      layer.mesh.visible = t > 0.03;
      if (!layer.mesh.visible || Math.abs(t - layer.built) < 0.005) continue;
      layer.mesh.geometry.dispose();
      const geo = snowSlabGeometry(layer.flat, layer.shared, t);
      layer.mesh.geometry = layer.drape ? layer.drape(geo) : geo;
      layer.built = t;
    }
    for (const m of this.snowMounds) this.placeMound(m);
  }

  /** A mound as the snow lies now: hidden until it buries what is under it. */
  private placeMound(m: { mesh: THREE.Mesh; height: number; size: [number, number] }) {
    // buried: the snow over it rises as high as it is, a little wider than it
    const d = this.snowDepth;
    m.mesh.visible = d > 0.05 && m.height < d;
    if (!m.mesh.visible) return;
    m.mesh.scale.set(m.size[0] / 2 + d * 0.35, m.height * 0.9, m.size[1] / 2 + d * 0.35);
    m.mesh.position.y = m.mesh.userData.ground + d - 0.02;
  }

  /**
   * A layer of snow on a flat face (a roof's, a garden's): raised straight up from its outline
   * (snow's depth is measured upright, and two slopes' layers then meet exactly at the ridge),
   * its outer edges rounded off, the edges `shared` with another face (a ridge, a hip) left
   * square so the layers join; on a roof as much as its slope holds.
   */
  private snowLayer(pts: THREE.Vector3[], roof: boolean, shared: boolean[] = pts.map(() => false), ground?: (p: Vec2) => number): THREE.Object3D | null {
    if (pts.length < 3) return null;
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    if (n.y < 0) n.negate();
    if (n.y < 0.2) return null;
    const u = new THREE.Vector3().subVectors(pts[1], pts[0]).normalize();
    const v = new THREE.Vector3().crossVectors(n, u).normalize();
    let flat = pts.map((p) => new THREE.Vector2(p.clone().sub(pts[0]).dot(u), p.clone().sub(pts[0]).dot(v)));
    let edges = shared;
    // counter-clockwise, so the outer normals point out
    if (THREE.ShapeUtils.isClockWise(flat)) {
      flat = [...flat].reverse();
      edges = [...shared.slice(0, -1)].reverse().concat(shared.slice(-1));
    }
    const factor = roof ? THREE.MathUtils.smoothstep(n.y, 0.35, 0.85) : 1;
    const t = this.snowDepth * factor;
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    holder.matrix.makeBasis(u, v, new THREE.Vector3(0, 1, 0)).setPosition(pts[0].clone().add(new THREE.Vector3(0, 0.004, 0)));
    // on a garden's slope: the layer lies along its ground
    const drape = ground ? (geo: THREE.BufferGeometry) => drapeGeometry(geo, holder.matrix, (x, z) => ground([x, z]), 0.6) : undefined;
    const geo = snowSlabGeometry(flat, edges, Math.max(0.03, t));
    const mesh = this.mesh(drape ? drape(geo) : geo, this.snowSlab ?? (this.snowSlab = this.snowy(this.lambert("#e6ebf1"))), false);
    mesh.userData.outdoor = true; // not a tap target
    mesh.visible = t > 0.03;
    holder.add(mesh);
    this.snowLayers.push({ mesh, flat, shared: edges, factor, built: Math.max(0.03, t), drape });
    return holder;
  }

  /** A mound of snow over something low in the garden (shown once the snow buries it). */
  private snowMound(g: THREE.Group, at: Vec2, ground: number, size: [number, number], height: number, rotation: number) {
    const mesh = this.mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.snowSlab ?? (this.snowSlab = this.snowy(this.lambert("#e6ebf1"))), false);
    mesh.userData.outdoor = true;
    mesh.userData.ground = ground;
    mesh.position.set(at[0], ground, at[1]);
    mesh.rotation.y = -(rotation * Math.PI) / 180;
    g.add(mesh);
    // (as the snow lies when the house is drawn: none, most of the year)
    const mound = { mesh, height, size };
    this.snowMounds.push(mound);
    this.placeMound(mound);
  }
  private snowSlab: THREE.MeshLambertMaterial | null = null;

  /** A material owned by the level being built (levels fade independently). */
  private lambert(color: string, extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ color, ...extra });
    this.building?.add(m);
    return m;
  }

  /** An unlit material owned by the level being built. */
  private basic(params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
    const m = new THREE.MeshBasicMaterial(params);
    this.building?.add(m);
    return m;
  }

  setModel(house: House, walls: Map<string, Wall[]>, view: Partial<ViewOptions> = {}) {
    // a transition under way ends now (whoever waits for it goes on)
    cancelAnimationFrame(this.animation);
    this.focusDone?.();
    this.focusDone = undefined;
    this.view = { ...DEFAULT_VIEW, ...view, focus: { ...DEFAULT_VIEW.focus, ...view.focus }, levels: view.levels ?? {} };
    this.clear();
    this.sideX = 0;
    this.facade = house.facade;
    this.roofLevel = house.levels.find((l) => l.kind === "roof") ?? null;
    this.model = house;
    this.fitted = "";
    this.fits.clear();
    this.housePieces = house.pieces ?? [];
    this.clipSets = [];
    for (const level of house.levels) {
      const materials = new Set<THREE.Material>();
      this.building = materials;
      const below = house.levels[level.index - 1];
      this.terracesBelow = level.kind === "roof" && below ? this.terracesOf(below) : [];
      this.windowsBelow = level.kind === "roof" && below ? this.roomRoofWindows(house, below) : [];
      const group = this.buildLevel(level, walls.get(level.id) ?? [], house.vertical);
      this.building = null;
      this.cutSources[level.index] = this.cutBuilding ?? { walls: [], slabs: [], slab: 0 };
      this.sectionWalls[level.index] = walls.get(level.id) ?? [];
      this.cutBuilding = null;
      const baseY = this.view.sideBySide ? 0 : level.elevation + level.index * this.view.explode;
      group.position.y = baseY;
      // (a floor without rooms or outline, one a card of some rooms leaves out, takes no place)
      if (this.view.sideBySide && (level.outer.length || level.rooms.length)) {
        // each floor to the right of the one below (as the camera looks at them), a gap between
        // (with what is drawn outside: a garden beside a floor doesn't lie under the next one)
        const outside = this.view.showOutdoor ? level.rooms.filter((r) => r.kind === "outdoor") : [];
        const { min, max } = bbox(level.outer.length ? [...level.outer, ...outside.flatMap((r) => r.polygon)] : level.rooms.flatMap((r) => r.polygon));
        const right = this.axes(this.cameraFor(null)).right;
        const [a, b] = [min, max].map(([x, z]) => x * right.x + z * right.z);
        group.position.addScaledVector(right, this.sideX - Math.min(a, b));
        this.sideX += Math.abs(b - a) + 2;
      }
      this.root.add(group);
      const floorMaterials = new Set(level.rooms.map((r) => this.floors.get(`${level.id}/${r.id}`)?.material));
      const tintable = [...materials].filter((m): m is THREE.MeshLambertMaterial => m instanceof THREE.MeshLambertMaterial && !floorMaterials.has(m));
      this.levels.push({ group, baseY, materials, tintable, opacity: 1, lift: 0, hoverOpacity: 1, hoverLift: 0 });
      this.levelOutlines.push(level.outer);
      this.levelHeights.push(level.height);
      this.levelElevations.push(level.elevation);
      this.levelRooms.push(level.rooms.filter((r) => r.kind === "room").map((r) => r.polygon));
      this.levelIds.push(level.id);
      this.updateWells(this.levels.length - 1);
    }
    const top = house.levels[house.levels.length - 1];
    this.roofInfo = top ? { level: top, shape: house.roof } : null;
    // (a roof level brings its own roofs)
    if (this.view.roof && top && top.kind !== "roof") {
      this.roof = this.buildRoof(top, house.roof);
      const l = this.levels[this.levels.length - 1];
      l.group.add(this.roof);
    }
    this.sun.castShadow = !this.view.plan && this.quality !== "low";
    this.focus = null;
    this.closeTo = null;
    this.hover = null;
    this.orientation = this.cameraFor(null);
    this.box = this.boxFor(null);
    this.aspect = this.extent(this.orientation, this.box);
    this.applyTheme();
    this.placeSun();
    // a section shown stays (the same one, if the house still has it)
    if (this.section) {
      const same = house.sections?.find((x) => x.id === this.section!.id) ?? null;
      void this.setSection(same, false);
    }
  }

  private clear() {
    cancelAnimationFrame(this.animation);
    cancelAnimationFrame(this.hoverAnimation);
    this.generation++;
    this.pendingModels = [];
    this.modernBuilt.clear();
    this.root.traverse((o) => {
      // loaded models share their geometry between pieces and cards
      if (o instanceof THREE.Mesh && !o.userData.shared) o.geometry.dispose();
    });
    for (const l of this.levels) for (const m of l.materials) m.dispose();
    this.root.clear();
    this.snowLayers = [];
    this.snowMounds = [];
    this.snowSlab = null;
    this.levels = [];
    this.levelIds = [];
    this.floors.clear();
    for (const f of this.heatFields.values()) f.texture.dispose();
    this.heatFields.clear();
    this.entityTints.clear();
    this.pieceGlows.clear();
    this.pieceShines.clear();
    this.devices.clear();
    this.underfloors.clear();
    this.spills.clear();
    this.people.clear();
    this.roofWindows.clear();
    this.roomLightLooks.clear();
    this.leaves.clear();
    this.blockers.clear();
    this.outlines = [];
    this.planLines = [];
    this.cameraViews.clear();
    this.linked = [];
    this.described = [];
    this.conditional = [];
    this.occluders = [];
    this.occluderView = "";
    for (const m of this.ghosts.values()) m.dispose();
    this.ghosts.clear();
    this.covers.clear();
    this.blinds.clear();
    this.glasses.clear();
    this.awnings.clear();
    this.roof = null;
    this.annexRoofs = [];
    this.roofInfo = null;
    this.energyObjects = [];
    this.energyPoints.clear();
    this.flows = [];
    this.robots.clear();
    this.robotObjects = [];
    this.levelOutlines = [];
    this.levelHeights = [];
    this.levelElevations = [];
    this.levelRooms = [];
    this.lamps.clear();
    this.lampObjects = [];
    this.cuttables = [];
    this.wallEnds = [];
    this.hanging = [];
    this.swingMaterials = [];
    this.openingLines.clear();
  }

  private mesh<M extends THREE.Material | THREE.Material[]>(geometry: THREE.BufferGeometry, material: M, shadows = true) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = shadows;
    m.receiveShadow = true;
    return m;
  }

  private buildLevel(level: Level, walls: Wall[], vertical: Vertical[]): THREE.Group {
    const g = new THREE.Group();
    this.furnitureMaterials.clear();
    this.cutBuilding = { walls: walls.filter((w) => w.type !== "open"), slabs: [], slab: level.slab };
    // the snow's own material per floor too (floors fade on their own)
    this.snowSlab = null;
    this.modelMaterials = new Map();
    this.modelMaterialsOutside = new Map();
    g.name = level.id;
    const holes = holesFor(level, vertical);

    // a roof level: only its roof parts, sitting on the floor below
    if (level.kind === "roof") {
      // (its terraces are outdoor rooms of the floor below, under its slopes)
      if (this.view.roof) level.roofs.forEach((part, i) => g.add(this.buildRoofPart(part, 0, i + 1, this.terracesBelow, this.windowsBelow)));
      g.userData.roofLevel = true;
      return g;
    }

    // rooms on their own floor height: a sunken one has its own slab down there, a raised one is filled up to its floor
    const inside = level.rooms.filter((r) => r.kind !== "outdoor" || pointInPolygon(labelPoint(r.polygon), level.outline));
    const sunken = inside.filter((r) => (r.floorLevel ?? 0) < 0);
    for (const r of inside.filter((r) => r.floorLevel)) {
      const top = r.floorLevel!;
      const depth = top < 0 ? level.slab : top;
      const outer = top < 0 ? outerFace(r.polygon, walls) : innerPolygon(r.polygon, walls);
      const own = (plate: Vec2[]) => holes.map((h) => overlap(h, plate)).filter((h): h is Vec2[] => !!h);
      this.slab(g, outer, own(outer), top, depth);
      // a room inside a sunken one that isn't sunken itself stands on a slab of its own
      if (top < 0) for (const n of nestedIn(r, inside)) if (!sunken.includes(n)) this.slab(g, outerFace(n.polygon, walls), own(n.polygon), 0, level.slab);
    }
    // the slab under the level (under the outside walls too; without the sunken rooms)
    const plates = sunken.length
      ? without([level.outline, ...level.annexes].filter((p) => p.length), sunken.map((r) => r.polygon)).map((p) => outerFace(p, walls))
      : [...(level.outer.length ? [level.outer] : []), ...level.annexesOuter];
    for (const plate of plates) {
      // (a stairwell in a building of its own cuts that one's floor; a sunken room in the middle of another is a hole)
      this.slab(g, plate, [...holes.filter((h) => !sunken.some((r) => pointInPolygon(labelPoint(h), r.polygon))), ...sunken.map((r) => r.polygon)].filter((h) => pointInPolygon(labelPoint(h), plate)), 0, level.slab);
      if (level.annexesOuter.includes(plate)) continue;
      // where a garden's ground falls away beside the house: its plinth down to the ground
      const drop = this.groundBeside(level, plate);
      if (drop < -0.02) {
        const plinth = new THREE.ExtrudeGeometry(shapeOf(plate), { depth: -drop, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -level.slab + drop, 0);
        g.add(this.mesh(plinth, this.lambert(COLORS.plinth)));
      }
    }
    // buildings of their own (a shed, a detached garage): a roof where nothing stands on them
    level.annexesOuter.forEach((outer, i) => {
      const building = level.annexBuildings?.[i] ?? { roof: "shed", pitch: 8, open: false };
      // a carport: a post in each corner holds the roof
      if (building.open) {
        const post = this.lambert(COLORS.tread);
        const c = labelPoint(level.annexes[i]);
        for (const p of level.annexes[i]) {
          const d = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1;
          const m = this.mesh(new THREE.BoxGeometry(0.12, level.height, 0.12), post);
          // just inside the corner
          m.position.set(p[0] + ((c[0] - p[0]) / d) * 0.1, level.height / 2, p[1] + ((c[1] - p[1]) / d) * 0.1);
          m.userData.post = true;
          g.add(m);
        }
      }
      const inside = labelPoint(level.annexes[i]);
      const covered = (this.model?.levels ?? []).some((l) => l.index > level.index && l.kind !== "roof" && (pointInPolygon(inside, l.outline) || l.annexes.some((a) => pointInPolygon(inside, a))));
      if (!this.view.roof || covered) return;
      const { min, max } = bbox(outer);
      const roof = this.buildRoofPart(
        {
          id: `annex_${i}`,
          polygon: outer,
          // a low shed roof by default, falling along the longer side; a ridge along it
          shape: building.roof,
          angle: max[0] - min[0] >= max[1] - min[1] ? 0 : 90,
          pitch: building.pitch,
          overhang: 0.2,
          offset: 0,
          high: max[0] - min[0] >= max[1] - min[1] ? "north" : "west",
          finish: building.finish ?? this.model?.roof.finish ?? "roof_clay",
          dormers: [],
          windows: [],
          furniture: [],
        },
        level.height,
        100 + i,
      );
      g.add(roof);
      this.annexRoofs.push({ levelIndex: level.index, group: roof });
    });

    // a stairwell looks down into a dark shaft while the floor below is hidden
    for (const hole of holes) g.add(this.well(hole, level.slab));

    // at night a lit room's light falls out of its windows onto the garden or terrace
    if (this.view.showOutdoor) for (const w of walls) if (w.side) for (const o of w.openings) this.windowSpill(g, level, w, o);

    // room floors
    for (const room of level.rooms) {
      if (room.kind === "void" || (room.kind === "outdoor" && !this.view.showOutdoor)) continue;
      // floors end at the inside of their walls, so a room's light doesn't glow under them
      const floorPoly = room.kind === "room" ? innerPolygon(room.polygon, walls) : room.polygon;
      // the stairwell's part inside this room (it may reach into it only partly)
      const inside = holes.map((h) => overlap(h, floorPoly)).filter((h): h is Vec2[] => !!h);
      // a room inside this one (a closet, a shaft) is a hole in its floor: it has its own
      for (const n of nestedIn(room, level.rooms)) inside.push(n.polygon);
      // a terrace inside the house (under the roof) is a floor of this storey; gardens lie on the ground
      const terrace = room.kind === "outdoor" && level.outline.length > 0 && pointInPolygon(labelPoint(room.polygon), level.outline);
      // a garden whose ground rises and falls: a lifted grid on earth, else a flat floor
      const hilly = room.kind === "outdoor" && !terrace && !isFlat(room.ground);
      const heightAt = gardenGround(room.ground, room.furniture);
      const cell = Math.max(0.3, Math.sqrt(Math.abs(signedArea(floorPoly)) / 20000));
      const geo = hilly ? liftedGround(floorPoly, inside, heightAt, cell) : new THREE.ShapeGeometry(shapeOf(floorPoly, inside)).rotateX(-Math.PI / 2);
      geo.translate(0, room.kind === "outdoor" && !terrace ? -level.slab + 0.01 : 0.004 + (room.floorLevel ?? 0), 0);
      if (hilly) {
        // its earth: the sides down to a little below its lowest edge
        let low = 0;
        for (const p of floorPoly) low = Math.min(low, heightAt(p));
        const earth = earthSides(floorPoly, heightAt, low - 0.3).translate(0, -level.slab + 0.01, 0);
        g.add(this.mesh(earth, this.lambert(COLORS.earth)));
      }
      // its finish: a texture in plan metres, or a colour
      const { map, color } = this.finish(room.floor);
      // outdoor areas reach over the floors below in the exploded view: keep them see-through
      // (on the lowest level nothing is below: solid there)
      // (a balcony is a real floor: solid)
      const material = room.kind === "outdoor" && level.index > 0 && !room.railing && !terrace ? this.lambert(color, { map, transparent: true, opacity: 0.55, depthWrite: false }) : this.lambert(color, { map });
      const floor = this.mesh(geo, material, false);
      floor.userData.room = `${level.id}/${room.id}`;
      floor.userData.outdoor = room.kind === "outdoor";
      if (room.kind === "outdoor") {
        this.snowy(material);
        // deep snow lies on it as a layer, burying what is lower than the snow (on a flat ground)
        const gy = !terrace ? -level.slab + 0.01 : 0.004;
        const layer = this.snowLayer(room.polygon.map(([x, z]) => new THREE.Vector3(x, gy, z)), false, undefined, hilly ? heightAt : undefined);
        if (layer) g.add(layer);
      }
      this.floors.set(`${level.id}/${room.id}`, floor);
      g.add(floor);
    }

    for (const room of level.rooms) if (room.underfloor && room.kind === "room") g.add(this.underfloorLoops(room.underfloor, innerPolygon(room.polygon, walls)).translateY(room.floorLevel ?? 0));

    for (const room of level.rooms)
      // (a piece along a line, a hedge or a path, is drawn stretch by stretch)
      for (const f of room.furniture.flatMap(alongLine)) {
        // (under a sloped roof a pendant hangs from the slope)
        const piece = this.furniture(f, f.mount === "ceiling" ? this.ceilingUnderRoof(level, f.at) : level.height, room.kind === "outdoor");
        // in a garden: on the ground, a slab lower than the house's floor (what hangs on a wall stays)
        // (in a room on its own floor height: on its floor, what hangs on its walls too)
        if (room.kind === "room") piece.position.y += f.mount === "ceiling" ? 0 : (room.floorLevel ?? 0);
        else if (f.mount !== "wall" && f.mount !== "ceiling") piece.position.y += this.groundY(level, f.at);
        // a path, a bed, a stream on a garden's slope: bent along it (its detailed model too, once it comes)
        if (room.kind === "outdoor" && room.ground && !isFlat(room.ground) && followsGround(f)) this.drapePiece(piece, gardenGround(room.ground, room.furniture), f.at);
        // (a section draws it as it is, as an outline or not at all, by where it stands)
        piece.userData.sectionRoom = room.id;
        g.add(piece);
        const behind = f.mount === "wall" && f.elevation! + f.height + (room.floorLevel ?? 0) > this.view.cutHeight && !room.furniture.some((o) => standsOn(f, o)) && walls.find((w) => (w.type !== "interior" || w.outward || this.view.cutWalls === "all") && w.type !== "open" && hangsOn(f, w));
        if (behind) this.hanging.push({ piece, normal: behind.normal });
        // tall things in the garden (trees, a shed) fade when they stand in front of the house
        if (room.kind === "outdoor" && f.height >= 1.8) this.occluders.push(piece);
        // under deep snow, a mound over what stands low in the garden
        if (room.kind === "outdoor" && f.mount !== "wall" && f.mount !== "ceiling" && f.height < 1) this.snowMound(g, f.at, this.groundY(level, f.at), f.size, f.height, f.rotation);
      }

    for (const room of level.rooms) if (room.awning && (room.kind !== "outdoor" || this.view.showOutdoor)) this.awning(g, level, room);
    for (const room of level.rooms) if (room.railing && room.kind === "outdoor" && this.view.showOutdoor) this.railing(g, level, room);
    // free-standing railings: galleries, the edges of a stairwell
    for (const r of level.railings ?? []) this.railingSegment(g, r.a, r.b, this.floorBeside(level, r.a, r.b), r.style);
    // a stair with a railing has one round its well upstairs too
    for (const v of vertical) if (v.railing && v.to === level.index && v.part !== "flight") for (const [a, b] of galleryRails(v, walls)) this.railingSegment(g, a, b, this.floorBeside(level, a, b), v.railing);
    for (const room of level.rooms) for (const c of room.cameras ?? []) this.camera3d(g, c, room.floorLevel);

    // walls, split around openings; each face in its room's finish (or the facade's)
    // a drawn plan shows walls dark from above
    const wallMat = this.lambert(this.view.plan ? COLORS.planWall : COLORS.wall);
    // (a plan's section, seen from the side: these walls show their faces, light)
    if (this.view.plan) wallMat.userData.planWall = true;
    const finishMats = new Map<string, THREE.MeshLambertMaterial>();
    const finishMat = (id: string | undefined) => {
      if (!id) return wallMat;
      let m = finishMats.get(id);
      if (!m) {
        const look = this.finish(id);
        finishMats.set(id, (m = this.lambert(look.color, { map: look.map })));
      }
      return m;
    };
    const rooms = level.rooms.filter((r) => r.kind === "room");
    /** The finish of a wall face looking along n from the wall's middle. */
    const faceFinish = (w: Wall, n: Vec2): string | undefined => {
      const mid: Vec2 = [(w.a[0] + w.b[0]) / 2 + n[0] * (w.thickness / 2 + 0.05), (w.a[1] + w.b[1]) / 2 + n[1] * (w.thickness / 2 + 0.05)];
      const room = innermost(rooms, mid);
      if (!room && w.type === "exterior") {
        // a building of its own may have its own
        const inside: Vec2 = [(w.a[0] + w.b[0]) / 2 - n[0] * (w.thickness / 2 + 0.05), (w.a[1] + w.b[1]) / 2 - n[1] * (w.thickness / 2 + 0.05)];
        const i = level.annexes.findIndex((a) => pointInPolygon(inside, a));
        return (i >= 0 ? level.annexBuildings?.[i]?.facade : undefined) ?? this.facade;
      }
      if (!room) return undefined;
      // the room's wall on its north side faces south, and so on
      const side: Side = Math.abs(n[0]) > Math.abs(n[1]) ? (n[0] > 0 ? "west" : "east") : n[1] > 0 ? "north" : "south";
      return room.wallSides?.[side] ?? room.wall;
    };
    const glass = this.lambert(COLORS.glass, { transparent: true, opacity: 0.45 });
    const garage = this.lambert(COLORS.garageDoor);
    const doorLeaf = this.lambert(COLORS.door);
    const whiteLeaf = this.lambert(COLORS.entranceDoor);
    // doors stand out from their walls in the white and blueprint looks, like furniture
    for (const m of [garage, doorLeaf, whiteLeaf]) m.userData.piece = true;
    const frosted = this.lambert(COLORS.frosted, { transparent: true, opacity: 0.85 });
    // (under a slope walls are cut open: what is inside them shows, so every piece is whole)
    const trimmed = this.roofsInto(level).length > 0;
    for (const w of walls) {
      const foot = wallFoot(w);
      if (w.type === "open") {
        // rooms open to each other: no wall, but the step between two floor heights
        const step = w.floors && Math.max(...w.floors) - foot;
        if (step) g.add(this.wallBox(w, 0, Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), foot, foot + step, 0.03, wallMat));
        continue;
      }
      const finishes: [THREE.Material, THREE.Material] = [finishMat(faceFinish(w, w.normal)), finishMat(faceFinish(w, [-w.normal[0], -w.normal[1]]))];
      const painted = finishes[0] !== wallMat || finishes[1] !== wallMat;
      // outer walls are split at the cut height; the upper part hides while it faces a low camera
      // (inner walls too where the card cuts all)
      const cuts = (x: Wall) => x.type !== "interior" || !!x.outward || this.view.cutWalls === "all";
      const cuttable = cuts(w);
      // (so much over the floor of the room it stands round, but never below the slab's edge)
      const cutAt = Math.min(w.floors ? Math.max(0.02, this.view.cutHeight + doorstep(w)) : this.view.cutHeight, w.height);
      // walls meeting at a corner or a T overlap there: their tops a millimetre apart, so the
      // graphics card never has to pick between two faces in the same place (they shimmered)
      const H = (this.view.lowWalls ? Math.min(w.height, this.view.lowWalls) : w.height) + (walls.indexOf(w) % 3) * 0.0012;
      const box = (s: number, e: number, z0: number, z1: number, plain: THREE.Material, thickness = w.thickness, inside: Faces = {}) => {
        const faces = trimmed ? {} : inside;
        if (e - s < 1e-3 || z1 - z0 < 1e-3) return;
        if (z0 < 0 && plain === wallMat && thickness === w.thickness) {
          // beside a sunken room: down past the slab's edge, a hair thicker there (two faces in one place shimmer)
          box(s, e, z0, Math.min(0, z1), plain, thickness + 0.006, faces);
          if (z1 > 0) box(s, e, 0, z1, plain, thickness, faces);
          return;
        }
        // wall pieces carry their faces' finishes (frames and leaves stay as they are)
        const mat: THREE.Material | THREE.Material[] = plain === wallMat && painted ? this.wallFaces(w, wallMat, finishes) : plain;
        if (!cuttable || z1 <= cutAt + 1e-3) {
          g.add(this.wallBox(w, s, e, z0, z1, thickness, mat, 0, faces));
          return;
        }
        // (its underside stays, never seen from above: it keeps the sun from getting in below the wall)
        const split = z0 < cutAt;
        const upper = this.wallBox(w, s, e, split ? cutAt - (plain.transparent ? 0 : LAP) : z0, z1, thickness, mat, 0, faces);
        g.add(upper);
        const cut: (typeof this.cuttables)[number] = { mesh: upper, normal: w.normal };
        this.cuttables.push(cut);
        if (!split) return;
        g.add(this.wallBox(w, s, e, z0, cutAt, thickness, mat, 0, { ...faces, top: trimmed }));
        if (trimmed) return;
        cut.top = this.wallBox(w, s, e, cutAt - 0.001, cutAt, thickness, plain, 0, { start: false, end: false, bottom: false });
        g.add(cut.top);
      };
      // (and their ends stop just inside the other wall, not in its face)
      let cursor = -w.extendStart + (w.extendStart > 0 ? 0.002 : 0);
      const length = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) + w.extendEnd - (w.extendEnd > 0 ? 0.002 : 0);
      // its ends in other walls: seen only while one of those is cut low, and so are its long faces in there
      const { others: startIn, depth: startDepth } = buried(w, cursor, walls);
      const { others: endIn, depth: endDepth } = buried(w, length, walls);
      for (const [others, depth, atStart] of [[startIn, startDepth, true], [endIn, endDepth, false]] as const) {
        const normals = others.filter(cuts).map((x) => x.normal);
        if (trimmed || !normals.length || H <= cutAt + 1e-3) continue;
        const deep = Math.min(Math.max(...depth, 0.01), length - cursor);
        const [s, e] = atStart ? [cursor, cursor + deep] : [length - deep, length];
        const face = (d: number): Faces["front"] => (d ? (atStart ? [s, s + d] : [e - d, e]) : false);
        const mesh = this.wallBox(w, s, e, cutAt, H, w.thickness, painted ? this.wallFaces(w, wallMat, finishes) : wallMat, 0, { start: atStart, end: !atStart, top: false, bottom: false, front: face(depth[0]), back: face(depth[1]) });
        this.wallEnds.push({ mesh, normals, own: cuttable ? w.normal : null });
        g.add(mesh);
      }
      const long = (k: 0 | 1): Faces["front"] => [cursor + Math.max(0, startDepth[k] - LAP), length - Math.max(0, endDepth[k] - LAP)];
      const sides = { front: long(0), back: long(1) };
      // beside an opening the wall has an end only from its sill to its top
      const side = (o: WallOpening | undefined, outer: boolean): Faces["start"] => (o ? [Math.max(foot, o.sill), Math.min(o.sill + o.height, H)] : outer);
      for (const [i, o] of w.openings.entries()) {
        box(cursor, o.start, foot, H, wallMat, w.thickness, { ...sides, start: side(w.openings[i - 1], !startIn.length), end: side(o, true) });
        // below and above it: a little into the wall beside it, where there is one
        const [before, after] = [o.start - cursor, (w.openings[i + 1]?.start ?? length) - o.end].map((gap) => (gap > 1e-3 ? Math.min(gap, LAP) : 0));
        const filled = (z0: number, z1: number) => box(o.start - before, o.end + after, z0, z1, wallMat, w.thickness, { start: !before, end: !after });
        filled(foot, Math.min(o.sill, H));
        filled(o.sill + o.height, H);
        // seen and tapped in every mode: a tap target, its outline where the wall is cut low, its plan mark
        this.openingMarks(g, w, o, H);
        // low walls end below the top of a door or window (and a high window is gone)
        const top = Math.min(o.sill + o.height, H);
        if (top - o.sill < 0.02) {
          cursor = o.end;
          continue;
        }
        if (this.view.plan && o.type === "door") this.doorSwing(g, w, o, rooms);
        const mid = (o.start + o.end) / 2;
        // a bar in the middle (double windows, sliding doors)
        const bar = () => box(mid - 0.03, mid + 0.03, o.sill, top, wallMat, 0.07);
        // with a contact, leaves and panes move: they are drawn on their own, around their hinge
        // (a tilt sensor alone moves it too)
        const sensed = !!(o.contact || o.tilt);
        // drawn from its front, with its design and colour
        const dressed = isDesigned(o) && o.type !== "garage_door";
        const atStart = hingeAtStart(w, o, rooms.find((r) => r.id === o.room)?.polygon);
        const moving = sensed ? this.opener(g, w, o, rooms, cutAt, cuttable) : null;
        const pane = (s0: number, s1: number, z0: number, z1: number, m: THREE.Material, t: number, how: LeafHow) => (moving ? moving(s0, s1, z0, z1, m, t, how) : box(s0, s1, z0, z1, m, t));
        if (dressed) this.dressedOpening(g, w, o, top, cutAt, cuttable, moving, sensed ? null : glass, frosted, atStart, this.swingSide(w, o, rooms), painted ? this.wallFaces(w, wallMat, finishes) : wallMat);
        // windows, and glass doors (sliding and terrace doors)
        else if (o.type === "window" || (o.type === "door" && ["sliding_glass", "lift_slide", "glass", "glass_double"].includes(o.style))) {
          const mat = sensed ? this.lambert(COLORS.glass, { transparent: true, opacity: 0.45 }) : glass;
          if (sensed) this.glasses.set(o.id, mat);
          if (o.style === "triangle") {
            // a fixed pane under a gable: the wall fills the corners above its sloping sides, in
            // thin steps (the tip over `tip` of the width)
            box(o.start, o.end, o.sill, top, mat, 0.03);
            // the tip measured from its left end, seen from the room (as the hinges are)
            const fromStart = leftIsStart(w, o, rooms.find((r) => r.id === o.room)?.polygon);
            const apex = fromStart ? o.start + (o.end - o.start) * o.tip : o.end - (o.end - o.start) * o.tip;
            // each corner a wedge: a wall box whose bottom corners on the tip's side are lifted to its top
            const wedge = (s0: number, s1: number, towardEnd: boolean) => {
              if (s1 - s0 < 1e-3) return;
              const mat = painted ? this.wallFaces(w, wallMat, finishes) : wallMat;
              const piece = this.wallBox(w, s0, s1, o.sill, top, w.thickness, mat);
              const pos = piece.geometry.attributes.position;
              for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0 && (pos.getX(i) > 0) === towardEnd) pos.setY(i, -pos.getY(i));
              piece.geometry.computeVertexNormals();
              if (cuttable && top > cutAt) this.cuttables.push({ mesh: piece, normal: w.normal });
              g.add(piece);
            };
            wedge(o.start, apex, true);
            wedge(apex, o.end, false);
          } else if (!moving) box(o.start, o.end, o.sill, top, mat, 0.03);
          else if (o.type === "door" && (o.style === "sliding_glass" || o.style === "lift_slide")) {
            // two panels: the one on the hinge side slides over the other (lift-and-slide: all the way)
            const how = o.style === "lift_slide" ? "lift" : "slide";
            if (atStart) pane(o.start, mid + 0.03, o.sill, top, mat, 0.03, how);
            else pane(mid - 0.03, o.end, o.sill, top, mat, 0.03, how);
            if (atStart) box(mid - 0.03, o.end, o.sill, top, mat, 0.03);
            else box(o.start, mid + 0.03, o.sill, top, mat, 0.03);
          } else if (o.type === "door") {
            if (o.style === "glass_double") {
              pane(o.start, mid, o.sill, top, mat, 0.03, "swing");
              pane(mid, o.end, o.sill, top, mat, 0.03, "swing");
            } else pane(o.start, o.end, o.sill, top, mat, 0.03, "swing");
          } else if (o.style === "fixed" || o.style === "split" || o.style === "split_single") box(o.start, o.end, o.sill, top, mat, 0.03);
          else pane(o.start, o.end, o.sill, top, mat, 0.03, o.style === "top_hung" ? "top" : "tilt");
          if (o.style === "double" || o.style === "sliding_glass" || o.style === "lift_slide" || o.style === "glass_double") bar();
          if (o.style === "triple") {
            const third = (o.end - o.start) / 3;
            for (const b of [o.start + third, o.end - third]) box(b - 0.03, b + 0.03, o.sill, top, wallMat, 0.07);
          }
          if (o.style === "split" || o.style === "split_single") {
            // a fixed pane below, a double (or single) window above
            const at = o.sill + o.split;
            box(o.start, o.end, at - 0.03, at + 0.03, wallMat, 0.07);
            if (o.style === "split") box(mid - 0.03, mid + 0.03, at, top, wallMat, 0.07);
          }
        } else if (o.type === "door" && o.style.startsWith("entrance")) {
          // white entrance doors with frosted glass: a strip, small panes, or a side panel
          const w = o.end - o.start;
          // (the side panel is where the hinges aren't)
          const beside = o.style === "entrance_sidelight" ? w * 0.28 : 0;
          const [leafStart, leafEnd] = atStart ? [o.start, o.end - beside] : [o.start + beside, o.end];
          const [side0, side1] = atStart ? [leafEnd + 0.04, o.end] : [o.start, leafStart - 0.04];
          if (moving) {
            // the leaf and its glass swing together (the side panel stays)
            const leaf = moving(leafStart, leafEnd, o.sill, top, whiteLeaf, 0.045, "swing");
            const glassAt = (s0: number, s1: number, z0: number, z1: number) => leaf?.add(s0, s1, z0, z1, frosted, 0.055);
            if (o.style === "entrance_strip") glassAt(o.start + w * 0.3 - 0.06, o.start + w * 0.3 + 0.06, o.sill + 0.3, top - 0.3);
            else if (o.style !== "entrance_sidelight") for (let i = 0; i < 4; i++) glassAt(mid - 0.09, mid + 0.09, o.sill + 1.05 + i * 0.27, o.sill + 1.23 + i * 0.27);
            if (o.style === "entrance_sidelight") box(side0, side1, o.sill + 0.05, top - 0.05, frosted, 0.055);
          } else {
            box(leafStart, leafEnd, o.sill, top, whiteLeaf, 0.045);
            const glassPane = (s0: number, s1: number, z0: number, z1: number) => box(s0, s1, z0, z1, frosted, 0.055);
            if (o.style === "entrance_sidelight") glassPane(side0, side1, o.sill + 0.05, top - 0.05);
            else if (o.style === "entrance_strip") glassPane(o.start + w * 0.3 - 0.06, o.start + w * 0.3 + 0.06, o.sill + 0.3, top - 0.3);
            else for (let i = 0; i < 4; i++) glassPane(mid - 0.09, mid + 0.09, o.sill + 1.05 + i * 0.27, o.sill + 1.23 + i * 0.27);
          }
        } else if (o.type === "door") {
          // closed leaves: one, or two meeting in the middle
          if (o.style === "double") {
            pane(o.start, mid - 0.005, o.sill, top, doorLeaf, 0.045, "swing");
            pane(mid + 0.005, o.end, o.sill, top, doorLeaf, 0.045, "swing");
          } else pane(o.start, o.end, o.sill, top, doorLeaf, 0.045, o.style === "sliding" ? "slide" : "swing");
        }
        if (o.type === "garage_door" && (o.cover || o.contact || isDesigned(o))) this.addGarageDoor(g, w, o, top, garage);
        else if (o.type === "garage_door") box(o.start, o.end, o.sill, top, garage, 0.06);
        if (o.cover && o.type !== "garage_door" && !this.view.lowWalls) this.addCover(g, w, o, cutAt, cuttable);
        if (o.blind && o.type !== "garage_door" && !this.view.lowWalls) this.addBlind(g, w, o, cuttable);
        cursor = o.end;
      }
      box(cursor, length, foot, H, wallMat, w.thickness, { ...sides, start: side(w.openings.at(-1), !startIn.length), end: !endIn.length });
    }

    // one flight of stairs per storey the stairwell passes through
    for (const v of vertical) if (flightOn(v, level.index)) g.add(this.stairs(v, level));
    g.add(this.outline(walls));
    this.trimUnderRoof(g, level);
    return g;
  }

  /**
   * The night look's glow: lines along the foot of every wall, and a soft light rising
   * from the floor up each wall face, one group per level (hidden by day).
   */
  private outline(walls: Wall[]): THREE.Group {
    const pts: number[] = [];
    this.riseTexture ??= riseTexture();
    const glow = new THREE.MeshBasicMaterial({ color: this.accent, map: this.riseTexture, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.building?.add(glow);
    const faces: THREE.Mesh[] = [];
    const seg = (a: Vec2, b: Vec2, y: number) => pts.push(a[0], y, a[1], b[0], y, b[1]);
    for (const w of walls) {
      if (w.type === "open") continue;
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
      const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
      const t = w.thickness / 2;
      const p = (along: number, side: number): Vec2 => [w.a[0] + u[0] * along + w.normal[0] * t * side, w.a[1] + u[1] * along + w.normal[1] * t * side];
      const [s0, s1] = [-w.extendStart, len + w.extendEnd];
      const floors = w.floors ?? [0, 0];
      const y = 0.015 + Math.max(...floors);
      seg(p(s0, 1), p(s1, 1), 0.015 + floors[0]);
      seg(p(s0, -1), p(s1, -1), 0.015 + floors[1]);
      seg(p(s0, 1), p(s0, -1), y);
      seg(p(s1, 1), p(s1, -1), y);
      // the rising light on both faces, a hair in front of them
      for (const side of [1, -1]) {
        const h = Math.min(0.45, w.height);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(s1 - s0, h), glow);
        const c = p((s0 + s1) / 2, side);
        face.position.set(c[0] + w.normal[0] * 0.004 * side, h / 2 + floors[side > 0 ? 0 : 1], c[1] + w.normal[1] * 0.004 * side);
        face.rotation.y = Math.atan2(-u[1], u[0]);
        faces.push(face);
      }
    }
    // a sharp line over a wide faint one: a soft glow
    const lines = new THREE.Group();
    if (faces.length) lines.add(...faces); // (a floor without walls yet: none)
    for (const [linewidth, opacity] of [[6, 0.22], [1.6, 0.95]]) {
      const geo = new LineSegmentsGeometry().setPositions(pts);
      const material = new LineMaterial({ color: this.accent, linewidth, transparent: true, opacity, depthWrite: false });
      material.resolution.set(this.size.width, this.size.height);
      this.building?.add(material);
      lines.add(new LineSegments2(geo, material));
    }
    lines.visible = this.look === "night" || this.look === "blueprint";
    lines.traverse((o) => (o.userData.outdoor = true)); // not a tap target
    this.outlines.push(lines);
    return lines;
  }

  /**
   * The look: `day` (as lit by the sun) or `night` (dark, lamps and glowing outlines in the
   * accent colour stand out; for wall tablets at night).
   */
  setLook(look: Look, accent = DEFAULT_ACCENT) {
    if (look === this.look && accent === this.accent) return;
    // see-through copies are made again in the new look's colours
    this.refreshOccluders();
    this.look = look;
    this.accent = accent;
    for (const l of this.outlines) {
      l.visible = look === "night" || look === "blueprint";
      for (const part of l.children as (LineSegments2 | THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>)[]) part.material.color.set(accent);
    }
    this.scene.background = look === "blueprint" ? new THREE.Color(BLUEPRINT.background) : null;
    this.applyTheme();
    this.setSun(this.sunAt?.azimuth ?? null, this.sunAt?.elevation ?? null);
  }

  /** How strong the lamps light the rooms, and the sun the house (1: as they come); for the next setSun and room lights. */
  setBrightness(lamps = 1, sun = 1) {
    const clamp = (v: number) => Math.min(2.5, Math.max(0.1, v));
    this.brightness = { lamps: clamp(lamps), sun: clamp(sun) };
  }

  /** A light's colour as the look shows it: the blueprint's blue (brighter), else its own. */
  private lightRgb(rgb: [number, number, number]): [number, number, number] {
    if (this.look !== "blueprint") return rgb;
    const k = Math.max(rgb[0], rgb[1], rgb[2]) / 255;
    return [120 * k, 178 * k, 255 * k];
  }

  /** Door swings on plans, for their look. */
  private swingMaterials: LineMaterial[] = [];

  /** Doors' and windows' outlines and plan marks (open: orange), and the outline shown through everything while open. */
  private openingLines = new Map<string, { marks: LineMaterial[]; xray: LineSegments2 | null; open: boolean; tilted?: boolean }>();

  /**
   * What makes a door or window visible and tappable in every mode:
   * - a tap target over it (its cover, else its lock, else its contact), reaching the top of
   *   a low wall so a tap from above (2.5D, plan) finds it;
   * - where the walls are cut low (2.5D, plan), its frame as lines at its real height, and on
   *   the plan the window's mark on the wall top;
   * - with a contact, an orange outline that shows through walls, awnings and floors while open.
   */
  private openingMarks(g: THREE.Group, w: Wall, o: WallOpening, H: number) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const n = w.normal;
    const at = (t: number, side = 0): Vec2 => [w.a[0] + u[0] * t + n[0] * side, w.a[1] + u[1] * t + n[1] * side];
    const low = !!this.view.lowWalls;
    const entity = o.cover ?? o.lock ?? o.contact ?? o.tilt;
    // a door or window with something to know about it (the house book) is tappable too
    if (entity || o.info) {
      const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
      this.building?.add(hitMat);
      const z0 = low ? wallFoot(w) : o.sill;
      const z1 = low ? H + 0.03 : o.sill + o.height;
      const hit = this.wallBox(w, o.start, o.end, z0, z1, w.thickness + 0.14, hitMat);
      if (entity) hit.userData.entity = entity;
      hit.userData.outdoor = true;
      hit.userData.opening = o.id;
      hit.userData.kind = o.type;
      g.add(hit);
      if (entity) this.linked.push(hit);
      if (o.info) {
        hit.userData.info = o.info;
        this.described.push(hit);
      }
    }
    const entry = { marks: [] as LineMaterial[], xray: null as LineSegments2 | null, open: false };
    const lines = (pts: number[], material: LineMaterial) => {
      material.resolution.set(this.size.width, this.size.height);
      this.building?.add(material);
      const line = new LineSegments2(new LineSegmentsGeometry().setPositions(pts), material);
      line.userData.outdoor = true;
      line.raycast = () => {};
      // over a faint awning
      line.renderOrder = 5;
      this.planLines.push(line);
      g.add(line);
      return line;
    };
    const frame = (z0: number, z1: number, side = 0): number[] => {
      const round = openingOutline(o, o.end - o.start, z1 - z0).map(([x, y]) => { const p = at(o.start + x, side); return [p[0], z0 + y, p[1]]; });
      const pts = round.flatMap((p, i) => [...p, ...round[(i + 1) % round.length]]);
      // a window's sash: a line down its middle (two-leaf windows and doors)
      if ((o.type === "window" && !["round", "hung"].includes(o.style)) || o.style === "double" || o.style === "glass_double") {
        const m = at((o.start + o.end) / 2, side);
        pts.push(m[0], z0, m[1], m[0], z1, m[1]);
      }
      return pts;
    };
    const mark = () => {
      const m = new LineMaterial({ color: COLORS.planWall, linewidth: 1.5, transparent: true, opacity: 0.85 });
      entry.marks.push(m);
      this.themeOpeningMark(m, false);
      return m;
    };
    // cut low: the part above the wall as a wireframe, at both faces of the wall
    if (low && o.sill + o.height > H + 0.02 && o.type !== "opening") {
      const t = w.thickness / 2 + 0.004;
      lines([...frame(o.sill, o.sill + o.height, t), ...frame(o.sill, o.sill + o.height, -t)], mark());
    }
    // on the plan: a window is two thin lines along the wall, closed at its ends
    if (this.view.plan && o.type === "window") {
      const y = H + 0.006;
      const q = w.thickness * 0.22;
      const pts: number[] = [];
      for (const side of [-q, q]) {
        const [a, b] = [at(o.start, side), at(o.end, side)];
        pts.push(a[0], y, a[1], b[0], y, b[1]);
      }
      for (const t of [o.start, o.end]) {
        const [a, b] = [at(t, -w.thickness / 2), at(t, w.thickness / 2)];
        pts.push(a[0], y, a[1], b[0], y, b[1]);
      }
      lines(pts, mark());
    }
    // open (by its contact): an orange outline seen through everything in front of it
    if (o.contact || o.tilt) {
      const m = new LineMaterial({ color: COLORS.glassOpen, linewidth: 2.5, transparent: true, opacity: 0.95, depthTest: false });
      const xray = lines(frame(o.sill, o.sill + o.height), m);
      xray.renderOrder = 20;
      xray.visible = false;
      entry.xray = xray;
    }
    if (entry.marks.length || entry.xray) this.openingLines.set(o.id, entry);
  }

  private themeOpeningMark(m: LineMaterial, open: boolean, tilted = false) {
    if (open) {
      m.color.set(tilted ? COLORS.glassTilted : COLORS.glassOpen);
      m.opacity = 1;
      return;
    }
    // light: it reads on the dark tops of cut walls and against the background
    m.color.set(this.look === "white" ? "#8a9097" : this.look === "blueprint" ? BLUEPRINT.glass : this.look === "night" ? "#9cc8ee" : "#dfe6ec");
    m.opacity = this.look === "white" ? 0.7 : 0.9;
  }

  private themeSwing(m: LineMaterial) {
    m.color.set(this.look === "white" ? "#b9bdc1" : this.look === "blueprint" ? BLUEPRINT.glass : COLORS.planWall);
    m.opacity = this.look === "white" ? 0.55 : 0.8;
  }

  /** Every material in the house in the look's colours (or back in its own). */
  private applyTheme() {
    for (const m of this.swingMaterials) this.themeSwing(m);
    for (const e of this.openingLines.values()) for (const m of e.marks) this.themeOpeningMark(m, e.open, e.tilted);
    for (const level of this.levels) for (const m of level.materials) this.themeMaterial(m);
  }

  /**
   * One material in the look: its own colour and texture by day and night; one plain
   * colour for every surface of a white model or a blueprint (glass stays see-through,
   * lit parts keep their glow). A room's daylight (lux) dims its floor on top.
   */
  private themeMaterial(m: THREE.Material) {
    if (!(m instanceof THREE.MeshLambertMaterial)) return;
    let own = this.ownLooks.get(m);
    if (!own) this.ownLooks.set(m, (own = { color: m.color.clone(), map: m.map }));
    const plain = this.look === "white" || this.look === "blueprint";
    const see = m.transparent && ((m.userData.baseOpacity as number | undefined) ?? m.opacity) < 0.9;
    if (!plain) m.color.copy(own.color);
    // furniture a shade off the rooms, so it shows even with every lamp off
    else if (this.look === "white") m.color.set(see ? "#dfe8ee" : m.userData.piece ? "#dcdad4" : "#f1f0ec");
    else m.color.set(see ? BLUEPRINT.glass : m.userData.piece ? BLUEPRINT.piece : BLUEPRINT.surface);
    // under a heatmap a floor is neutral: wood or tiles would mix with its colours
    const neutral = !plain && !!m.userData.neutral;
    if (neutral) m.color.set(COLORS.heatFloor);
    const map = plain || neutral ? null : own.map;
    if (m.map !== map) {
      m.map = map;
      m.needsUpdate = true;
    }
    const tint = m.userData.tint as string | undefined;
    if (tint) m.color.lerp(new THREE.Color(tint), neutral ? 0.7 : 0.55);
    const daylight = m.userData.daylight as number | undefined;
    if (daylight !== undefined) m.color.multiplyScalar(0.3 + 0.7 * daylight);
  }

  /** A copy of a material that keeps its own look (for linked pieces' own materials). */
  private copyMaterial(m: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
    const c = m.clone();
    const own = this.ownLooks.get(m);
    if (own) this.ownLooks.set(c, own);
    return c;
  }

  /**
   * A camera: a small body where it hangs, looking its way, and what it sees as a fan of
   * light on the floor (blue; red while its motion sensor is on). A tap shows its picture.
   */
  private camera3d(g: THREE.Group, c: Level["rooms"][number]["cameras"][number], floor = 0) {
    const a = THREE.MathUtils.degToRad(c.direction);
    const look: Vec2 = [Math.sin(a), -Math.cos(a)];
    const body = new THREE.Group();
    body.position.set(c.at[0], floor + c.height, c.at[1]);
    body.rotation.y = Math.atan2(-look[1], look[0]);
    body.add(this.mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), this.lambert("#e9ebee")));
    const lens = this.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 16).rotateZ(Math.PI / 2), this.lambert("#1d2126"));
    lens.position.x = 0.075;
    body.add(lens);
    body.userData.entity = c.entity;
    body.userData.outdoor = true;
    body.traverse((o) => (o.userData.outdoor = true));
    this.linked.push(body);
    g.add(body);
    // the fan on the floor: the circle's angle 0 is plan +x, counter-clockwise seen from above
    const fov = THREE.MathUtils.degToRad(Math.min(c.fov, 359));
    const centre = Math.PI / 2 - a;
    const material = new THREE.MeshBasicMaterial({ color: COLORS.cameraView, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    this.building?.add(material);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(c.range, 32, centre - fov / 2, fov).rotateX(-Math.PI / 2), material);
    fan.position.set(c.at[0], floor + 0.025, c.at[1]);
    fan.renderOrder = 2;
    fan.userData.outdoor = true;
    g.add(fan);
    const list = this.cameraViews.get(c.entity) ?? [];
    list.push(material);
    this.cameraViews.set(c.entity, list);
  }

  /** A camera's motion: its view red while something moves. */
  setCameraMotion(entity: string, moving: boolean) {
    for (const m of this.cameraViews.get(entity) ?? []) {
      m.color.set(moving ? COLORS.cameraMotion : COLORS.cameraView);
      m.opacity = moving ? 0.32 : 0.22;
      m.userData.baseOpacity = m.opacity;
    }
  }

  /** For tests: how a camera's view is drawn. */
  cameraState(entity: string) {
    const list = this.cameraViews.get(entity);
    return list ? { views: list.length, color: list[0].color.getHexString() } : null;
  }

  /**
   * A drawn plan's door swing: the leaf's quarter circle on the floor, on the side it
   * opens to (as the editor draws it); sliding doors have none.
   */
  private doorSwing(g: THREE.Group, w: Wall, o: WallOpening, rooms: Level["rooms"]) {
    if (["sliding", "sliding_glass", "lift_slide", "barn", "folding", "sidelights", "sliding_triple", "pivot"].includes(o.style) || o.style === "entrance_sidelight") return;
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const n: Vec2 = [-u[1], u[0]];
    const at = (t: number): Vec2 => [w.a[0] + u[0] * t, w.a[1] + u[1] * t];
    const room = rooms.find((r) => r.id === o.room);
    const m = at((o.start + o.end) / 2);
    const inward = room && pointInPolygon([m[0] + n[0] * 0.3, m[1] + n[1] * 0.3], room.polygon) ? 1 : -1;
    const swing = o.swing === "out" ? -inward : inward;
    const atStart = hingeAtStart(w, o, room?.polygon);
    const leaves: [number, number][] = o.style === "double" || o.style === "glass_double" ? [[o.start, (o.start + o.end) / 2], [o.end, (o.start + o.end) / 2]] : [atStart ? [o.start, o.end] : [o.end, o.start]];
    const pts: number[] = [];
    // (over the higher floor beside it)
    const y = 0.03 + Math.max(0, ...(w.floors ?? []));
    const face = (w.thickness / 2) * swing;
    for (const [h, e] of leaves) {
      const r = Math.abs(e - h);
      const along: Vec2 = [u[0] * Math.sign(e - h), u[1] * Math.sign(e - h)];
      const p = (a: number): Vec2 => {
        const hp = at(h);
        return [hp[0] + n[0] * face + (along[0] * Math.cos(a) + n[0] * swing * Math.sin(a)) * r, hp[1] + n[1] * face + (along[1] * Math.cos(a) + n[1] * swing * Math.sin(a)) * r];
      };
      const hp: Vec2 = [at(h)[0] + n[0] * face, at(h)[1] + n[1] * face];
      // the open leaf, then the arc back to the frame
      const tip = p(Math.PI / 2);
      pts.push(hp[0], y, hp[1], tip[0], y, tip[1]);
      for (let k = 0; k < 12; k++) {
        const [a, b] = [p((k / 12) * (Math.PI / 2)), p(((k + 1) / 12) * (Math.PI / 2))];
        pts.push(a[0], y, a[1], b[0], y, b[1]);
      }
    }
    const material = new LineMaterial({ color: COLORS.planWall, linewidth: 1.2, transparent: true, opacity: 0.8 });
    // (in the look's colours: soft on a white model, glowing on a blueprint)
    this.swingMaterials.push(material);
    this.themeSwing(material);
    material.resolution.set(this.size.width, this.size.height);
    this.building?.add(material);
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(pts), material);
    line.userData.outdoor = true;
    this.planLines.push(line);
    g.add(line);
  }

  /**
   * Draws an opening's moving parts (with a contact): each leaf or pane turns around its
   * hinge (seen from the room, as the plan draws it) into its swing side, a window tilts
   * in at the top, a sliding leaf slides. Returns the function that draws one part; parts
   * of a double door hinge at their own outer ends.
   */
  private opener(g: THREE.Group, w: Wall, o: WallOpening, rooms: Level["rooms"], cutAt: number, cuttable: boolean) {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const at = (t: number): Vec2 => [w.a[0] + u[0] * t, w.a[1] + u[1] * t];
    const n: Vec2 = [-u[1], u[0]];
    const room = rooms.find((r) => r.id === o.room);
    const m = at((o.start + o.end) / 2);
    const inward = room && pointInPolygon([m[0] + n[0] * 0.3, m[1] + n[1] * 0.3], room.polygon) ? 1 : -1;
    const swing = o.swing === "out" ? -inward : inward;
    // the hinge end, seen from the room facing the wall
    const atStart = hingeAtStart(w, o, room?.polygon);
    const list = this.leaves.get(o.id) ?? [];
    this.leaves.set(o.id, list);
    // (`own`: a designed leaf, which comes without the plain slab; its hinge side, and how far before the wall's middle it hangs)
    return (s0: number, s1: number, z0: number, z1: number, material: THREE.Material, thickness: number, how: LeafHow, own?: { fromStart: boolean; face?: number; reach?: number; inset?: number }) => {
      // double doors: each half hinges at its own outer end
      const half = s1 - s0 < (o.end - o.start) * 0.75;
      const fromStart = own ? own.fromStart : half ? Math.abs(s0 - o.start) < 0.01 : atStart;
      const hinge = fromStart ? s0 + (own?.inset ?? 0) : s1 - (own?.inset ?? 0);
      const pivot = new THREE.Group();
      const face = own?.face !== undefined ? swing * own.face : how === "slide" || how === "lift" ? swing * 0.04 : swing * Math.max(0, w.thickness / 2 - thickness / 2);
      const p = at(hinge);
      // tilting turns about the sill, top-hung about the head
      const pivotY = how === "tilt" ? z0 : how === "top" ? z1 : 0;
      pivot.position.set(p[0] + n[0] * face, pivotY, p[1] + n[1] * face);
      g.add(pivot);
      const leaf: LeafView = {
        pivot,
        how,
        dir: fromStart ? 1 : -1,
        u,
        n,
        swing,
        width: s1 - s0,
        reach: own?.reach,
        home: [pivot.position.x, pivot.position.z],
        target: 0,
        now: 0,
        place: ([s, z]) => [(s - hinge) * leaf.dir, z - pivotY],
        add: (a0, a1, b0, b1, mat, t) => {
          const mesh = this.mesh(new THREE.BoxGeometry(a1 - a0, b1 - b0, t), mat);
          // along the leaf from its hinge, up from the floor (or the sill, tilting)
          mesh.position.set(((a0 + a1) / 2 - hinge) * leaf.dir, (b0 + b1) / 2 - pivotY, 0);
          pivot.add(mesh);
          if (cuttable && b1 > cutAt + 1e-3) this.cuttables.push({ mesh, normal: w.normal });
          return mesh;
        },
      };
      if (!own) leaf.add(s0, s1, z0, z1, material, thickness);
      list.push(leaf);
      this.placeLeaf(leaf);
      return leaf;
    };
  }

  /** A slab of a level (its top and depth in metres from the level's floor), with its holes; a section shows it cut. */
  private slab(g: THREE.Group, outer: Vec2[], holes: Vec2[][], top: number, depth: number) {
    this.cutBuilding?.slabs.push({ outer, holes, top, depth });
    g.add(this.mesh(new THREE.ExtrudeGeometry(shapeOf(outer, holes), { depth, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, top - depth, 0), this.lambert(COLORS.slab)));
  }

  /**
   * The ground's height at a point of a level (from its floor): a slab lower outside the house
   * (a garden lies on the ground, its floor is drawn there), inside the floor itself (a room
   * may have its own height).
   */
  private groundY(level: Level, p: Vec2): number {
    return floorHeight(level, p);
  }

  /** The higher floor beside a line on a level (a railing at the edge of a step stands up there). */
  private floorBeside(level: Level, a: Vec2, b: Vec2): number {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n: Vec2 = [(-(b[1] - a[1]) / len) * 0.1, ((b[0] - a[0]) / len) * 0.1];
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    return Math.max(...[1, -1].map((side) => innermost(level.rooms, [mid[0] + n[0] * side, mid[1] + n[1] * side])?.floorLevel ?? 0));
  }

  /** How high a room's own floor is over its level's at a plan point (0: on it, as most are; outside too). */
  floorAt(level: number | string, p: Vec2): number {
    const l = this.model?.levels[typeof level === "string" ? this.levelIds.indexOf(level) : level];
    return l?.rooms.some((r) => r.floorLevel) ? (innermost(l.rooms, p)?.floorLevel ?? 0) : 0;
  }

  /** Where one stands at a plan point of a level: on its floor, or on the steps between two of its floors. */
  private standingAt(levelId: string, p: Vec2): number {
    const index = this.levelIds.indexOf(levelId);
    for (const v of this.model?.vertical ?? []) {
      if (!v.within || v.from !== index) continue;
      const step = stairTreads(v, v.within.rise).find((t) => pointInPolygon(p, t.poly));
      if (step) return v.within.base + step.top;
    }
    return this.floorAt(levelId, p);
  }

  /**
   * A piece lying on a slope (a path, a bed, a stream): its meshes bent so each part lies on the
   * ground where it is, from the ground's height at the piece's spot; what replaces them later
   * (its detailed model) is bent the same way.
   */
  private drapePiece(g: THREE.Group, heightAt: (p: Vec2) => number, at: Vec2) {
    const base = heightAt(at);
    const drape = (obj: THREE.Object3D) => {
      g.updateMatrix();
      obj.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        // the mesh's coordinates to the plan's: its frames up to the piece, then the piece's place
        const m = new THREE.Matrix4();
        for (let p: THREE.Object3D | null = o; p && p !== g; p = p.parent) {
          p.updateMatrix();
          m.premultiply(p.matrix);
        }
        m.premultiply(g.matrix);
        // (a centimetre over the ground: its grid and the piece's bend round curves a little differently)
        o.geometry = drapeGeometry(o.geometry, m, (x, z) => heightAt([x, z]) - base + 0.01, 0.25);
      });
    };
    for (const child of g.children) drape(child);
    g.userData.drape = drape;
  }

  /** How far a garden's ground falls below the house's ground anywhere along an outline (0: nowhere): how deep its plinth goes. */
  private groundBeside(level: Level, outline: Vec2[]): number {
    const gardens = level.rooms.filter((r) => r.kind === "outdoor" && r.ground && !isFlat(r.ground));
    if (!gardens.length) return 0;
    let low = 0;
    const ring = normalizeOrientation(outline);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // just outside the outline, every half metre along it
      const out: Vec2 = [((b[1] - a[1]) / len) * 0.3, (-(b[0] - a[0]) / len) * 0.3];
      for (let t = 0; t <= len; t += 0.5) {
        const p: Vec2 = [a[0] + ((b[0] - a[0]) * t) / len + out[0], a[1] + ((b[1] - a[1]) * t) / len + out[1]];
        const garden = gardens.find((r) => pointInPolygon(p, r.polygon));
        if (garden) low = Math.min(low, gardenGround(garden.ground, garden.furniture)(p));
      }
    });
    return low;
  }

  /** The side of its wall a door or window opens to: +1 where [-u.y, u.x] points (u along the wall), -1 the other. */
  private swingSide(w: Wall, o: WallOpening, rooms: Level["rooms"]): number {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const mid = (o.start + o.end) / 2;
    const room = rooms.find((r) => r.id === o.room);
    const inward = room && pointInPolygon([w.a[0] + u[0] * mid - u[1] * 0.3, w.a[1] + u[1] * mid + u[0] * 0.3], room.polygon) ? 1 : -1;
    return o.swing === "out" ? -inward : inward;
  }

  /** What a designed door or window is made of: its colour, the grooves a little darker, glass, paper, brass, iron. */
  private openingMaterials(o: WallOpening, glass: THREE.Material | null, frosted: THREE.Material): Record<Role, THREE.Material> {
    const base = new THREE.Color(FINISHES[colorOf(o)] ?? COLORS.door);
    const solid = (color: string) => {
      const m = this.lambert(color);
      // stands out from its wall in the white and blueprint looks, like furniture
      m.userData.piece = true;
      return m;
    };
    if (!glass) this.glasses.set(o.id, (glass = this.lambert(COLORS.glass, { transparent: true, opacity: 0.45 })) as THREE.MeshLambertMaterial);
    return { leaf: solid(base.getStyle()), shade: solid(base.clone().multiplyScalar(base.getHSL({ h: 0, s: 0, l: 0 }).l > 0.12 ? 0.72 : 1.6).getStyle()), glass, frosted, paper: this.lambert("#f6f0e0", { transparent: true, opacity: 0.94 }), metal: solid("#c39a45"), steel: solid("#b9bec4"), dark: solid("#2c2d30") };
  }

  /** A door or window drawn from its front: the frame, its sashes or leaves (with a contact they move), what lies beside it. */
  private dressedOpening(g: THREE.Group, w: Wall, o: WallOpening, top: number, cutAt: number, cuttable: boolean, moving: OpenLeaf | null, glass: THREE.Material | null, frosted: THREE.Material, left: boolean, toward: number, wallMat: THREE.Material | THREE.Material[]) {
    const W = o.end - o.start;
    const front = openingFront(o, W, o.height, left);
    const mats = this.openingMaterials(o, glass, frosted);
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const [high, cut] = [top - o.sill, cuttable ? cutAt - o.sill : Infinity];
    const add = (into: THREE.Object3D, parts: Part[], place: (p: Vec2) => Vec2, side = 1) => {
      for (const p of frontPieces(parts, place, high + 0.3, cut, side)) {
        const mesh = this.mesh(p.geometry, mats[p.role]);
        mesh.userData.wallAt = [w.a[0] + u[0] * (o.start + W / 2), w.a[1] + u[1] * (o.start + W / 2)];
        into.add(mesh);
        if (p.upper) this.cuttables.push({ mesh, normal: w.normal });
      }
    };
    // the front's own frame, `off` before the wall's middle on the side of `n`
    const n: Vec2 = [-u[1], u[0]];
    const plane = (off: number) => {
      const at = new THREE.Group();
      at.position.set(w.a[0] + u[0] * o.start + n[0] * off, o.sill, w.a[1] + u[1] * o.start + n[1] * off);
      at.rotation.y = Math.atan2(-u[1], u[0]);
      g.add(at);
      return at;
    };
    const same = (p: Vec2) => p;
    const middle = plane(0);
    add(middle, front.fixed, same);
    const before = w.thickness / 2 + 0.035;
    if (front.rail) add(plane(before * toward), front.rail, same);
    for (const s of front.sashes) {
      if (!moving || s.how === "fixed") {
        add(front.rail ? plane(before * toward) : middle, s.parts, same);
        continue;
      }
      // a pair's leaves hinge at their own outer ends, one alone or in the middle where the opening says
      const off = (s.x[0] + s.x[1]) / 2 - W / 2;
      const fromStart = Math.abs(off) > W * 0.1 && !["slide", "lift", "fold"].includes(s.how) ? off < 0 : left;
      const inset = o.style === "pivot" ? W * 0.15 : undefined;
      const leaf = moving(o.start + s.x[0], o.start + s.x[1], o.sill + s.y[0], o.sill + s.y[1], mats.leaf, 0.045, s.how, { fromStart, inset, face: front.rail ? before : inset ? 0 : s.how === "slide" || s.how === "lift" || s.how === "rise" ? 0 : undefined, reach: s.how === "rise" ? (s.y[1] - s.y[0]) * 0.85 : s.reach });
      add(leaf.pivot, s.parts, ([x, y]) => leaf.place([o.start + x, o.sill + y]), leaf.dir);
      this.placeLeaf(leaf);
    }
    // shutters folded open on the outside wall
    if (o.shutters && w.type !== "interior" && !this.view.lowWalls) {
      const paint = this.openingMaterials({ ...o, color: o.shutters }, mats.glass, frosted);
      const out = Math.sign(n[0] * w.normal[0] + n[1] * w.normal[1]) || 1;
      const face = plane((w.thickness / 2 + 0.028) * out);
      for (const s of shutters(W, o.height))
        for (const p of frontPieces(s.parts, same, high, cut)) {
          const mesh = this.mesh(p.geometry, paint[p.role]);
          face.add(mesh);
          if (p.upper) this.cuttables.push({ mesh, normal: w.normal });
        }
    }
    // the wall round an arch or a circle
    for (const [from, to] of [[-Infinity, Math.min(cut, high)], [cut, high]]) {
      const geo = front.around && from < to ? wallAround(front.around, w.thickness, o.start, o.sill, from, to) : null;
      if (!geo) continue;
      const mesh = this.mesh(geo, wallMat);
      middle.add(mesh);
      if (from > -Infinity) this.cuttables.push({ mesh, normal: w.normal });
    }
  }

  /** Turns, tilts or slides a leaf to how far open it is now (0 closed … 1 open). */
  private placeLeaf(l: LeafView) {
    // a turn-and-tilt window below 0: swung open like a door
    const turned = l.how === "tilt" && l.now < 0;
    const k = Math.abs(l.now);
    const along: Vec2 = [l.u[0] * l.dir, l.u[1] * l.dir];
    let v = along;
    if (l.how === "swing" || turned) {
      const a = k * THREE.MathUtils.degToRad(80);
      v = [along[0] * Math.cos(a) + l.n[0] * l.swing * Math.sin(a), along[1] * Math.cos(a) + l.n[1] * l.swing * Math.sin(a)];
    }
    if (l.how === "fold") {
      // leaves hinged to each other, in and out by turns, drawn together towards the jamb
      const i = l.reach ?? 0;
      const a = k * THREE.MathUtils.degToRad(82);
      const [back, out] = [-i * l.width * (1 - Math.cos(a)), i % 2 ? l.width * Math.sin(a) : 0];
      const turn = (i % 2 ? -1 : 1) * l.swing * Math.sin(a);
      v = [along[0] * Math.cos(a) + l.n[0] * turn, along[1] * Math.cos(a) + l.n[1] * turn];
      l.pivot.position.x = l.home[0] + along[0] * back + l.n[0] * l.swing * out;
      l.pivot.position.z = l.home[1] + along[1] * back + l.n[1] * l.swing * out;
    }
    // local x along the leaf, as walls are turned
    l.pivot.rotation.set(0, Math.atan2(-v[1], v[0]), 0);
    if (l.how === "tilt" && !turned) {
      // the top leans to the swing side (local z is the plan's n times dir)
      l.pivot.rotateX(k * THREE.MathUtils.degToRad(12) * l.swing * l.dir);
    }
    // top-hung: turned about the head, so the bottom swings out (away from the swing side)
    if (l.how === "top") l.pivot.rotateX(k * THREE.MathUtils.degToRad(30) * l.swing * l.dir);
    if (l.how === "rise") l.pivot.position.y = k * (l.reach ?? 0);
    const shift = l.how === "slide" ? k * l.width * (l.reach ?? 0.6) : l.how === "lift" ? k * l.width * 0.92 : 0;
    // a lift-and-slide door rises a little while it moves
    l.pivot.position.y = l.how === "lift" ? (k > 0 && k < 1 ? 0.01 : 0) : l.pivot.position.y;
    l.pivot.children.forEach((c) => {
      c.userData.base ??= c.position.x;
      c.position.x = (c.userData.base as number) + shift;
    });
  }

  /** Whether a door or window is still moving (the card animates only then). */
  get leavesMoving() {
    for (const list of this.leaves.values()) for (const l of list) if (l.now !== l.target) return true;
    // (and robots driving to their last reported spot)
    for (const r of this.robots.values()) if (r.glide) return true;
    return false;
  }

  /** Moves robots along to where they were last seen. */
  /** Whether a robot is on its way to where it was last reported. */
  get gliding() {
    for (const r of this.robots.values()) if (r.glide) return true;
    return false;
  }

  private glideRobots(now: number) {
    for (const r of this.robots.values()) {
      const g = r.glide;
      if (!g) continue;
      const t = Math.min(1, (now - g.start) / g.ms);
      const at: Vec2 = [g.from[0] + (g.to[0] - g.from[0]) * t, g.from[1] + (g.to[1] - g.from[1]) * t];
      const level = this.model?.levels[r.levelIndex];
      r.body.position.set(at[0], level ? this.groundY(level, at) : 0, at[1]);
      if (t >= 1) r.glide = undefined;
    }
  }

  /** For tests: how far an opening's leaves are open (0 … 1), and what of the plan each covers. */
  leafState(openingId: string) {
    return this.leaves.get(openingId)?.map((l) => ({ how: l.how, open: Math.abs(l.now), swung: l.how === "tilt" && l.now < 0, box: new THREE.Box3().setFromObject(l.pivot) })) ?? null;
  }

  private moveLeaves(dt: number) {

    for (const list of this.leaves.values())
      for (const l of list) {
        if (l.now === l.target) continue;
        // about 0.6 s from closed to open; the last step lands exactly on it
        const step = dt / 0.6;
        l.now = Math.abs(l.target - l.now) <= step ? l.target : l.now + Math.sign(l.target - l.now) * step;
        this.placeLeaf(l);
        this.lightMoved();
      }
  }

  /**
   * A garage door linked to a cover (or only a contact): it rolls up into the lintel as far
   * as the cover is open. It is drawn like a shutter, in the opening itself.
   */
  private addGarageDoor(g: THREE.Group, w: Wall, o: WallOpening, top: number, material: THREE.Material) {
    const strip = this.wallBox(w, o.start, o.end, top - 0.02, top, 0.07, this.lambert(COLORS.stripClosed));
    strip.visible = false;
    g.add(strip);
    // unit height, scaled to the closed part
    const looks = isDesigned(o) ? this.openingMaterials(o, null, this.lambert(COLORS.frosted, { transparent: true, opacity: 0.85 })) : null;
    const mesh = this.wallBox(w, o.start, o.end, 0, 1, looks ? 0.04 : 0.06, looks?.leaf ?? material);
    g.add(mesh);
    if (looks) {
      // (its fields drawn on a door one high, as the door itself is)
      const [W, H] = [o.end - o.start, o.height];
      for (const p of frontPieces(openingFront(o, W, H).fixed, ([x, y]) => [x - W / 2, y / H - 0.5], H)) mesh.add(this.mesh(p.geometry, looks[p.role]));
    }
    // a tap opens or closes it (or, with only a contact, shows it)
    mesh.userData.entity = o.cover ?? o.contact;
    this.linked.push(mesh);
    const view: CoverView = { shutter: { mesh, top, height: top - o.sill }, strip: { mesh: strip, material: strip.material as THREE.MeshLambertMaterial }, normal: w.normal, cuttable: false, closed: 1, byContact: !o.cover };
    this.covers.set(o.id, view);
    this.setCover(o.id, null);
  }

  /** Shutter (with its box) outside the window, plus a status strip for the cut-down wall. */
  private addCover(g: THREE.Group, w: Wall, o: WallOpening, cutAt: number, cuttable: boolean) {
    const outside = w.type === "interior" ? 0 : w.thickness / 2 + SHUTTER_DEPTH / 2 + 0.005;
    const stripMaterial = this.lambert(COLORS.stripClosed);
    const strip = this.wallBox(w, o.start, o.end, cutAt, cutAt + 0.06, w.thickness + 0.02, stripMaterial);
    strip.visible = false;
    g.add(strip);
    let shutter: CoverView["shutter"] = null;
    if (o.sill + o.height > cutAt) {
      const top = o.sill + o.height;
      const housing = this.wallBox(w, o.start - 0.03, o.end + 0.03, top, top + 0.14, SHUTTER_DEPTH + 0.04, this.lambert(COLORS.shutterBox), outside);
      g.add(housing);
      if (cuttable) this.cuttables.push({ mesh: housing, normal: w.normal });
      // unit height, scaled to the closed part
      const mesh = this.wallBox(w, o.start, o.end, 0, 1, SHUTTER_DEPTH, this.lambert(COLORS.shutter), outside);
      mesh.visible = false;
      g.add(mesh);
      // a closed shutter is tapped to open it
      if (o.cover) {
        mesh.userData.entity = o.cover;
        this.linked.push(mesh);
      }
      shutter = { mesh, top, height: o.height };
      if (o.coverStyle === "venetian") {
        // an outside venetian blind: broad metal slats, let down from the box (the shutter
        // box stays, the panel only marks where it can be tapped)
        mesh.material = this.lambert(COLORS.shutter, { colorWrite: false, depthWrite: false });
        const material = this.lambert(COLORS.raffstore);
        const n = Math.max(1, Math.round(o.height / 0.08));
        const slats: THREE.Mesh[] = [];
        for (let i = 0; i < n; i++) {
          const y = top - 0.05 - i * (o.height / n);
          const slat = this.wallBox(w, o.start, o.end, y - 0.04, y + 0.04, 0.004, material, outside);
          slat.rotation.order = "YXZ";
          slat.visible = false;
          if (o.cover) {
            slat.userData.entity = o.cover;
            this.linked.push(slat);
          }
          g.add(slat);
          slats.push(slat);
        }
        this.covers.set(o.id, { shutter, slats, tilt: 1, strip: { mesh: strip, material: stripMaterial }, normal: w.normal, cuttable, closed: 0 });
        return;
      }
    }
    this.covers.set(o.id, { shutter, strip: { mesh: strip, material: stripMaterial }, normal: w.normal, cuttable, closed: 0 });
  }

  /** An inside blind on the room side of the window: a fabric panel or slats, rolled down as far as it is closed. */
  private addBlind(g: THREE.Group, w: Wall, o: WallOpening, cuttable: boolean) {
    const inside = -(w.thickness / 2 + 0.025);
    const top = o.sill + o.height;
    const parts: THREE.Mesh[] = [];
    if (o.blindStyle === "venetian") {
      const material = this.lambert(COLORS.slat);
      const n = Math.max(1, Math.round(o.height / 0.05));
      for (let i = 0; i < n; i++) {
        const y = top - 0.03 - i * (o.height / n);
        const slat = this.wallBox(w, o.start + 0.01, o.end - 0.01, y - 0.022, y + 0.022, 0.003, material, inside);
        // turned about its own length (after the wall's turn)
        slat.rotation.order = "YXZ";
        g.add(slat);
        parts.push(slat);
      }
    } else {
      const mesh = this.wallBox(w, o.start + 0.01, o.end - 0.01, 0, 1, 0.01, this.lambert(COLORS.blind, { transparent: true, opacity: 0.92 }), inside);
      g.add(mesh);
      parts.push(mesh);
    }
    // the roll or the head rail at the top
    g.add(this.wallBox(w, o.start, o.end, top - 0.01, top + 0.05, 0.05, this.lambert(COLORS.blind), inside));
    this.blinds.set(o.id, { style: o.blindStyle ?? "roller", parts, top, height: o.height, normal: w.normal, cuttable, closed: 0, tilt: 0 });
    this.setBlind(o.id, null, null);
  }

  /** An inside blind: `open` 0 (down) … 1 (up), the slats' `tilt` 0 (shut) … 1 (level); null: up and level. */
  setBlind(openingId: string, open: number | null, tilt: number | null) {
    const b = this.blinds.get(openingId);
    if (!b) return;
    this.lightMoved();
    b.closed = open === null ? 0 : Math.min(1, Math.max(0, 1 - open));
    b.tilt = tilt === null ? 1 : Math.min(1, Math.max(0, tilt));
    if (b.style === "roller") {
      const m = b.parts[0];
      m.scale.y = Math.max(0.001, b.closed * b.height);
      m.position.y = b.top - (b.closed * b.height) / 2;
    } else for (const s of b.parts) s.rotation.x = (1 - b.tilt) * THREE.MathUtils.degToRad(75);
    this.applyCuts();
  }

  /** For tests: how an inside blind is drawn. */
  blindState(openingId: string) {
    const b = this.blinds.get(openingId);
    if (!b) return null;
    return { style: b.style, closed: b.closed, tilt: b.tilt, shown: b.parts.filter((p) => p.visible).length, parts: b.parts.length };
  }

  /**
   * The six materials of a wall box: its two long faces in their finishes (+z local is
   * the side of the wall's normal or the other), the rest plain.
   */
  private wallFaces(w: Wall, plain: THREE.Material, finishes: [THREE.Material, THREE.Material]): THREE.Material[] {
    const length = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const ux = (w.b[0] - w.a[0]) / length;
    const uy = (w.b[1] - w.a[1]) / length;
    const plusZIsNormal = -uy * w.normal[0] + ux * w.normal[1] > 0;
    const [pz, nz] = plusZIsNormal ? finishes : [finishes[1], finishes[0]];
    return [plain, plain, plain, plain, pz, nz];
  }

  private wallBox(w: Wall, s: number, e: number, z0: number, z1: number, thickness: number, mat: THREE.Material | THREE.Material[], offset = 0, faces: Faces = {}) {
    const dx = w.b[0] - w.a[0];
    const dy = w.b[1] - w.a[1];
    const length = Math.hypot(dx, dy);
    const ux = dx / length;
    const uy = dy / length;
    const mid = (s + e) / 2;
    const geo = new THREE.BoxGeometry(e - s, z1 - z0, thickness);
    // (the box's faces in this order, four corners each; the ends are cut by height, the long faces along the wall)
    const { index, groups } = geo;
    const shown = groups.filter((_, i) => {
      const face = [faces.end, faces.start, faces.top, faces.bottom, faces.front, faces.back][i];
      if (!Array.isArray(face)) return face !== false;
      const [axis, from, to] = i < 2 ? ([1, z0, z1] as const) : ([0, s, e] as const);
      const [lo, hi] = [Math.max(face[0], from), Math.min(face[1], to)];
      if (hi - lo < 1e-4) return false;
      const pos = geo.attributes.position;
      for (let k = i * 4; k < i * 4 + 4; k++) pos.setComponent(k, axis, (pos.getComponent(k, axis) > 0 ? hi : lo) - (from + to) / 2);
      return true;
    });
    if (Array.isArray(mat)) {
      // texture coordinates in metres along the wall and up, so patterns run on across pieces
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (const group of geo.groups.slice(4))
        for (let i = 0; i < group.count; i++) {
          const k = geo.index!.getX(group.start + i);
          uv.setXY(k, (pos.getZ(k) > 0 ? 1 : -1) * (mid + pos.getX(k)), (z0 + z1) / 2 + pos.getY(k));
        }
    }
    if (shown.length < groups.length) {
      geo.clearGroups();
      shown.forEach((x, i) => geo.addGroup(i * 6, 6, x.materialIndex));
      geo.setIndex(shown.flatMap((x) => Array.from({ length: x.count }, (_, k) => index!.getX(x.start + k))));
    }
    const m = this.mesh(geo, mat);
    m.position.set(w.a[0] + ux * mid + w.normal[0] * offset, (z0 + z1) / 2, w.a[1] + uy * mid + w.normal[1] * offset);
    m.rotation.y = Math.atan2(-dy, dx);
    // (where it stands, for trimming under a roof that starts lower)
    m.userData.wallAt = [w.a[0] + ux * mid, w.a[1] + uy * mid];
    return m;
  }

  /**
   * One flight of stairs up to the next level: open wooden treads on dark steel (or solid
   * steps). A U-shaped stair without a railing has a screen of bars between its flights.
   */
  private stairs(v: Vertical, level: Level): THREE.Group {
    const g = new THREE.Group();
    const { L, W, plan } = stairFrame(v);
    // (from the floor of the room they start in)
    const base = v.within?.base ?? this.groundY(level, labelPoint(v.polygon));
    g.position.y = base;
    const rise = v.within?.rise ?? level.height - base; // up to the ceiling: the real rise would poke out above the walls
    const look = v.finish ? this.finish(v.finish) : null;
    const wood = look ? this.lambert(look.color, { map: look.map }) : this.lambert(COLORS.tread);
    const steel = this.lambert(COLORS.steel);
    for (const t of stairTreads(v, rise)) {
      if (v.treads === "solid") {
        // a closed step, down to the floor
        const block = new THREE.ExtrudeGeometry(shapeOf(normalize(t.poly)), { depth: t.top, bevelEnabled: false });
        block.rotateX(-Math.PI / 2);
        const m = this.mesh(block, wood);
        m.userData.solidStep = true;
        g.add(m);
        continue;
      }
      const tread = new THREE.ExtrudeGeometry(shapeOf(normalize(t.poly)), { depth: 0.05, bevelEnabled: false });
      tread.rotateX(-Math.PI / 2);
      tread.translate(0, t.top - 0.05, 0);
      g.add(this.mesh(tread, wood));
      // stringers carry the steps instead (or nothing: floating steps)
      if (v.stringers && v.shape === "straight") continue;
      // dark steel carrier under the tread
      const carrier = new THREE.ExtrudeGeometry(shapeOf(normalize(shrink(t.poly, 0.06))), { depth: 0.04, bevelEnabled: false });
      carrier.rotateX(-Math.PI / 2);
      carrier.translate(0, t.top - 0.09, 0);
      g.add(this.mesh(carrier, steel));
    }
    // on a plan, steps in the floor's own finish show by their edges
    if (this.view.plan && v.within) {
      const pts = stairTreads(v, rise).flatMap((t) => t.poly.flatMap((p, i) => [p, t.poly[(i + 1) % t.poly.length]].flatMap(([x, y]) => [x, t.top + 0.01, y])));
      const material = new LineMaterial({ color: COLORS.planWall, linewidth: 1.2, transparent: true, opacity: 0.8 });
      this.swingMaterials.push(material);
      this.themeSwing(material);
      material.resolution.set(this.size.width, this.size.height);
      this.building?.add(material);
      const lines = new LineSegments2(new LineSegmentsGeometry().setPositions(pts), material);
      lines.userData.outdoor = true;
      this.planLines.push(lines);
      if (pts.length) g.add(lines);
    }
    if (v.shape === "straight" && v.turns === 2 && !v.railing) {
      // screen of vertical bars between the two flights
      const S = Math.max(0.5, L - W / 2);
      for (let u = 0.06; u < S; u += 0.11) {
        const [x, y] = plan([u, W / 2]);
        const bar = this.mesh(new THREE.BoxGeometry(0.03, rise, 0.03), steel);
        bar.position.set(x, rise / 2, y);
        g.add(bar);
      }
    }
    // the stringers: a board along each flight (its top edge just under the steps' fronts)
    for (const s of stairStringers(v, rise)) {
      const a = new THREE.Vector3(s.a[0], s.za - 0.16, s.a[1]);
      const b = new THREE.Vector3(s.b[0], s.zb - 0.16, s.b[1]);
      const len = a.distanceTo(b);
      if (len < 0.05) continue;
      const board = this.mesh(new THREE.BoxGeometry(0.05, 0.24, len), v.stringers === "centre" ? steel : wood);
      board.position.copy(a).add(b).multiplyScalar(0.5);
      board.lookAt(b);
      board.userData.stringer = true;
      g.add(board);
    }
    if (v.shape === "spiral") {
      // the post the steps turn round
      const [x, y] = plan([L / 2, W / 2]);
      const post = this.mesh(new THREE.CylinderGeometry(0.07, 0.07, rise + 0.9, 16), steel);
      post.position.set(x, (rise + 0.9) / 2, y);
      g.add(post);
    }
    const rail = v.railing ? stairRail(v, rise) : null;
    if (rail) g.add(this.stairRailing(rail, v.railing!));
    return g;
  }

  /** A handrail along the points (plan, height), with bars down to the steps or glass panes. */
  private stairRailing(rail: { at: Vec2; z: number; foot: number }[], style: "glass" | "metal" | "wood"): THREE.Group {
    const g = new THREE.Group();
    const material = style === "wood" ? this.lambert(COLORS.tread) : this.lambert(COLORS.steel);
    const thick = style === "wood" ? 0.05 : 0.035;
    const glass = style === "glass" ? new THREE.MeshLambertMaterial({ color: "#bcd8e6", transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }) : null;
    if (glass) this.building?.add(glass);
    for (let i = 0; i + 1 < rail.length; i++) {
      const p = rail[i];
      const q = rail[i + 1];
      const a = new THREE.Vector3(p.at[0], p.z, p.at[1]);
      const b = new THREE.Vector3(q.at[0], q.z, q.at[1]);
      const len = a.distanceTo(b);
      if (len < 1e-3) continue;
      const bar = this.mesh(new THREE.BoxGeometry(thick, thick, len), material);
      bar.position.copy(a).add(b).multiplyScalar(0.5);
      bar.lookAt(b);
      g.add(bar);
      if (glass) {
        // a pane from the steps up to the rail
        const pane = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p.at[0], p.foot + 0.05, p.at[1]), new THREE.Vector3(q.at[0], q.foot + 0.05, q.at[1]), b.clone().setY(q.z - 0.05), a.clone().setY(p.z - 0.05)]);
        pane.setIndex([0, 1, 2, 0, 2, 3]);
        pane.computeVertexNormals();
        g.add(this.mesh(pane, glass));
      }
    }
    // posts (metal and wood: a bar on every step; glass: at the ends)
    rail.forEach((p, i) => {
      if (glass && i !== 0 && i !== rail.length - 1) return;
      const h = p.z - p.foot;
      const post = this.mesh(new THREE.BoxGeometry(glass ? thick : 0.02, h, glass ? thick : 0.02), material);
      post.position.set(p.at[0], p.foot + h / 2, p.at[1]);
      g.add(post);
    });
    return g;
  }

  // ----- live state -----

  /** Lights a room's floor in the light's colour; `null` switches it off. */
  /** A room's floor tinted by a reading (heatmap), or null for its own colour; `neutral`: plain grey instead of its finish. */
  setRoomTint(levelId: string, roomId: string, color: string | null, neutral = false) {
    const m = this.floors.get(`${levelId}/${roomId}`)?.material;
    if (!m) return;
    if (color) m.userData.tint = color;
    else delete m.userData.tint;
    m.userData.neutral = neutral;
    this.themeMaterial(m);
  }

  /** Linked pieces tinted by a card rule, with their materials' own glow to go back to. */
  private entityTints = new Map<string, string>();

  /** Shows or hides the pieces that are there only while this entity is on, or in a season (model/seasons.ts conditionKey). */
  setShownWhen(entity: string, on: boolean) {
    if (this.shownWhen.get(entity) === on) return;
    this.shownWhen.set(entity, on);
    for (const g of this.conditional) if (g.userData.visibleWhen === entity) g.visible = on;
    this.draw();
  }

  /** For tests: how many pieces an entity shows. */
  shownPieces(entity: string) {
    return this.conditional.filter((g) => g.userData.visibleWhen === entity && g.visible).length;
  }

  /** Tints the pieces linked to an entity (a state rule), or back to their own look with null. */
  setEntityTint(entity: string, color: string | null) {
    if ((this.entityTints.get(entity) ?? null) === color) return;
    if (color) this.entityTints.set(entity, color);
    else this.entityTints.delete(entity);
    for (const g of this.linked) {
      if (g.userData.entity !== entity) continue;
      g.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!("emissive" in m)) continue;
          const mm = m as THREE.MeshLambertMaterial;
          mm.userData.ownEmissive ??= { color: mm.emissive.getHex(), intensity: mm.emissiveIntensity };
          const own = mm.userData.ownEmissive as { color: number; intensity: number };
          if (color) {
            mm.emissive.set(color);
            mm.emissiveIntensity = 0.55;
          } else {
            mm.emissive.setHex(own.color);
            mm.emissiveIntensity = own.intensity;
          }
        }
      });
    }
    this.draw();
  }

  /** Smooth heatmaps per level: one canvas over the level's indoor floors. */
  private heatFields = new Map<string, { texture: THREE.CanvasTexture; material: THREE.MeshBasicMaterial; meshes: THREE.Mesh[] }>();

  /**
   * A reading spread smoothly across a level's rooms (heatmap_style: smooth): each point of
   * the floor takes the inverse-distance mean of the samples (room middles, placed sensors)
   * and that value's colour; null removes it. `rooms`: only these (ids) are coloured.
   */
  setHeatField(levelId: string, samples: { at: Vec2; value: number }[] | null, color: (v: number) => [number, number, number, number], rooms?: Set<string>) {
    const old = this.heatFields.get(levelId);
    const l = this.levels[this.levelIds.indexOf(levelId)];
    if (!samples?.length || !l) {
      if (old) {
        for (const m of old.meshes) m.removeFromParent();
        old.texture.dispose();
        old.material.dispose();
        l?.materials.delete(old.material);
        this.heatFields.delete(levelId);
        this.draw();
      }
      return;
    }
    const floors = [...this.floors.entries()].filter(([k, f]) => k.startsWith(`${levelId}/`) && !f.userData.outdoor).map(([, f]) => f);
    if (!floors.length) return;
    const box = new THREE.Box3();
    for (const f of floors) box.expandByObject(f);
    const g = l.group.position;
    const min: Vec2 = [box.min.x - g.x, box.min.z - g.z];
    const size: Vec2 = [Math.max(0.5, box.max.x - box.min.x), Math.max(0.5, box.max.z - box.min.z)];
    // 10 px a metre, at most 384 across
    const res = Math.min(10, 384 / Math.max(...size));
    const w = Math.max(2, Math.ceil(size[0] * res));
    const h = Math.max(2, Math.ceil(size[1] * res));
    const canvas = (old?.texture.image as HTMLCanvasElement | undefined) ?? document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      const y = min[1] + (j + 0.5) / res;
      for (let i = 0; i < w; i++) {
        const x = min[0] + (i + 0.5) / res;
        let num = 0;
        let den = 0;
        let exact: number | null = null;
        for (const s of samples) {
          const d2 = (s.at[0] - x) ** 2 + (s.at[1] - y) ** 2;
          if (d2 < 1e-4) {
            exact = s.value;
            break;
          }
          const k = 1 / d2;
          num += s.value * k;
          den += k;
        }
        const c = color(exact ?? num / den);
        if (!c[3]) continue;
        const o = (j * w + i) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = Math.round(c[3] * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const texture = old?.texture ?? new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    // floor uvs are plan metres (x, −y): this puts the canvas over the level's floors
    texture.repeat.set(1 / size[0], 1 / size[1]);
    texture.offset.set(-min[0] / size[0], (min[1] + size[1]) / size[1]);
    texture.needsUpdate = true;
    const material = old?.material ?? new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    if (!old) {
      const meshes = floors.map((f) => {
        const m = new THREE.Mesh(f.geometry, material);
        m.position.y = 0.003;
        m.renderOrder = 1;
        m.raycast = () => {};
        f.add(m);
        return m;
      });
      l.materials.add(material);
      this.heatFields.set(levelId, { texture, material, meshes });
      this.applyLevel(l);
    }
    for (const m of this.heatFields.get(levelId)!.meshes) m.visible = !rooms || rooms.has(String(m.parent?.userData.room).slice(levelId.length + 1));
    this.draw();
  }

  /** Levels with a smooth heatmap (tests). */
  get heatFieldLevels() {
    return [...this.heatFields.keys()];
  }

  /**
   * How much daylight a room gets (0 dark … 1 bright, from its lux sensor), or null to
   * follow the sun alone: its floor dims, its lights still glow.
   */
  setRoomDaylight(levelId: string, roomId: string, k: number | null) {
    const m = this.floors.get(`${levelId}/${roomId}`)?.material;
    if (!m) return;
    if (k === null) delete m.userData.daylight;
    else m.userData.daylight = k;
    this.themeMaterial(m);
  }

  setRoomLight(levelId: string, roomId: string, light: LightLook | null) {
    const key = `${levelId}/${roomId}`;
    if (this.spills.has(key) && JSON.stringify(this.roomLightLooks.get(key) ?? null) !== JSON.stringify(light)) {
      this.roomLightLooks.set(key, light);
      this.applySpills();
    }
    if (light?.effect && !this.stillLights) this.roomEffects.set(key, light);
    else this.roomEffects.delete(key);
    this.paintRoomLight(key, light && this.shownLook(light, key));
  }

  /** Lights running an effect: rooms by key, lamps by entity (their looks change every frame). */
  private roomEffects = new Map<string, LightLook>();
  private lampEffects = new Set<string>();
  /** The time the frame being drawn shows, for light effects (seconds). */
  private effectTime = performance.now() / 1000;
  private lastEffect = this.effectTime;
  /** A viewer who asked for less motion sees effects as a steady light. */
  private get stillLights() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** A light as this frame shows it: its effect at this moment (a steady light as it is). */
  private shownLook(light: LightLook, name: string): LightLook {
    return light.effect && !this.stillLights ? effectAt(light, this.effectTime, effectSeed(name)) : light;
  }

  /** Whether a light runs an effect (the card animates only then). */
  get lightEffects() {
    return this.lampEffects.size > 0 || this.roomEffects.size > 0;
  }

  /** Every light running an effect, as it looks now. */
  private runEffects() {
    for (const entity of this.lampEffects) {
      const look = this.lampLooks.get(entity);
      if (look) this.paintLamp(entity, this.shownLook(look, entity));
    }
    for (const [key, look] of this.roomEffects) this.paintRoomLight(key, this.shownLook(look, key));
  }

  /** A room's floor lit by its lights. */
  private paintRoomLight(key: string, light: LightLook | null) {
    const m = this.floors.get(key)?.material;
    if (!m) return;
    if (!light) m.emissive.setRGB(0, 0, 0);
    else {
      // by day a little more, or the sunlight washes it out; the floor alone soon turns white: gently
      const k = (0.18 + 0.32 * light.brightness) * (1.3 - 0.3 * this.night) * Math.sqrt(this.brightness.lamps);
      const rgb = this.lightRgb(light.rgb);
      m.emissive.setRGB((rgb[0] / 255) * k, (rgb[1] / 255) * k, (rgb[2] / 255) * k, THREE.SRGBColorSpace);
    }
  }

  /**
   * An awning on the house wall along the room's side that lies on the level outline,
   * reaching across the room. Built fully extended; setAwning scales it.
   */
  private awning(g: THREE.Group, level: Level, room: Level["rooms"][number]) {
    // against the house: on the outside walls' centre line or their outer face
    const onOutline = (p: Vec2) =>
      [level.outline, level.outer].some((outline) => outline.some((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
        const dist = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len;
        return dist < 0.02 && t > -0.02 && t < len + 0.02;
      }));
    const poly = room.polygon;
    let best: [Vec2, Vec2] | null = null;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if (onOutline(a) && onOutline(b) && (!best || Math.hypot(b[0] - a[0], b[1] - a[1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]))) best = [a, b];
    });
    if (!best) return;
    const [a, b] = best as [Vec2, Vec2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // into the room: the polygon is positively oriented, so its inside is to the left
    const dir: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const c = centroid(poly);
    let n: Vec2 = [-dir[1], dir[0]];
    if ((c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
    const reach = Math.min(3.5, Math.max(...poly.map((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1])));
    const drop = 0.35;
    const depth = Math.hypot(reach, drop);
    const geo = new THREE.BoxGeometry(len, 0.03, depth);
    geo.translate(0, 0, depth / 2); // pivot on the wall
    // seen from above (plan, 2.5D) it would hide the doors under it: faint there
    const faint = !!this.view.lowWalls;
    const mesh = this.mesh(geo, this.snowy(this.lambert(COLORS.awning, { side: THREE.DoubleSide, transparent: true, opacity: faint ? 0.3 : 0.85, ...(faint ? { depthWrite: false } : {}) })));
    const mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    mesh.position.set(mid[0], level.height - 0.25, mid[1]);
    // local z → n in the plan (world x/z), tilted down by the drop
    mesh.rotation.order = "YXZ";
    mesh.rotation.y = Math.atan2(n[0], n[1]);
    mesh.rotation.x = Math.atan2(drop, reach);
    mesh.userData.outdoor = true;
    // the cassette on the wall: the fabric rolls out of it and back in (it stays when rolled up)
    const cassette = this.mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 16).rotateZ(Math.PI / 2), this.lambert("#d9d9d4"));
    cassette.position.copy(mesh.position).add(new THREE.Vector3(n[0] * 0.09, 0.02, n[1] * 0.09));
    cassette.rotation.y = mesh.rotation.y;
    cassette.userData.outdoor = true;
    // a tap on it works it, like on any linked piece
    if (room.awning) {
      for (const m of [mesh, cassette]) {
        m.userData.entity = room.awning;
        // (a door or window under it is what a tap there means)
        m.userData.yields = true;
        this.linked.push(m);
      }
    }
    mesh.visible = false;
    this.awnings.set(`${level.id}/${room.id}`, mesh);
    g.add(mesh, cassette);
  }

  /**
   * Places the lamps (replacing the previous ones): a soft pool of light on the floor
   * under each, shown while the light is on.
   */
  setLamps(lamps: LampPlace[]) {
    for (const o of this.lampObjects) {
      o.removeFromParent();
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    }
    this.lampObjects = [];
    this.lamps.clear();
    this.lampPlaces.clear();
    this.glowTexture ??= glowTexture();
    this.fadeTexture ??= fadeTexture();
    for (const lamp of lamps) {
      const i = this.levelIds.indexOf(lamp.levelId);
      const level = this.levels[i];
      if (!level || !this.shows(i, lamp.at)) continue;
      const height = this.levelHeights[i] ?? 2.6;
      // each part glows in the light's colour times k while it is on
      const glow = (geometry: THREE.BufferGeometry, k: number, map = this.glowTexture!, side: THREE.Side = THREE.FrontSide) => {
        // drawn just in front of what it lies on (a rug's top, a floor): no shimmer as the camera turns
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
        mesh.visible = false;
        mesh.renderOrder = 2;
        mesh.userData.outdoor = true; // not a tap target for rooms
        mesh.userData.k = k;
        level.group.add(mesh);
        level.materials.add(mesh.material);
        this.lampObjects.push(mesh);
        const list = this.lamps.get(lamp.entity) ?? [];
        list.push(mesh);
        this.lamps.set(lamp.entity, list);
        return mesh;
      };
      const places: Vec2[] = [];
      const type = lamp.type ?? "lamp";
      if (type === "spot") {
        // a downlight: a soft cone from the ceiling and a bright spot under it
        for (const at of [lamp.at, ...(lamp.spots ?? [])]) {
          const floor = this.floorAt(i, at);
          glow(new THREE.CircleGeometry(0.6, 32).rotateX(-Math.PI / 2), 1.25).position.set(at[0], floor + 0.02, at[1]);
          // (from the sloped ceiling under a roof)
          const top = this.ceilingAt(i, at) - floor;
          const cone = glow(new THREE.CylinderGeometry(0.03, 0.45, top - 0.05, 24, 1, true), 0.35, this.fadeTexture!, THREE.DoubleSide);
          cone.position.set(at[0], floor + (top - 0.05) / 2, at[1]);
          places.push(at);
        }
      } else if (type === "strip" && (lamp.to || lamp.line)) {
        // an LED strip, from one end to the other or along a line (stretch by stretch): the strip
        // itself, and a long pool of light under it
        const stretches = lamp.line ? lineStretches(lamp.line, lamp.smooth, 0.01) : lineStretches([lamp.at, lamp.to!]);
        const ends = lamp.line ?? [lamp.at, lamp.to!];
        const floor = this.floorAt(i, lamp.at);
        const y = lamp.height !== undefined ? floor + lamp.height : Math.min(...ends.map((p) => this.ceilingAt(i, p))) - 0.06;
        for (const st of stretches) {
          const turn = -(st.rotation * Math.PI) / 180;
          const bar = glow(new THREE.BoxGeometry(st.length, 0.02, 0.03), 2.2, this.whiteTexture());
          bar.position.set(st.at[0], y, st.at[1]);
          bar.rotation.y = turn;
          // (along a line the pools overlap less: each a little longer than its stretch)
          const pool = glow(new THREE.PlaneGeometry(st.length + (lamp.line ? 0.4 : 1.2), lamp.line ? 1 : 1.4).rotateX(-Math.PI / 2), 0.9);
          pool.position.set(st.at[0], floor + 0.02, st.at[1]);
          pool.rotation.y = turn;
          places.push(st.at);
        }
      } else if (type === "indirect" && lamp.outline?.length) {
        // light washing the walls from the ceiling down, all round the room
        const poly = lamp.outline;
        const band = Math.min(1.1, height * 0.45);
        poly.forEach((p, k) => {
          const q = poly[(k + 1) % poly.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (len < 0.05) return;
          const wash = glow(new THREE.PlaneGeometry(len, band), 0.8, this.fadeTexture!, THREE.DoubleSide);
          // a hair inside the wall face
          const inward = 0.01;
          const nx = -(q[1] - p[1]) / len;
          const ny = (q[0] - p[0]) / len;
          const centre: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          const side = pointInPolygon([centre[0] + nx * 0.05, centre[1] + ny * 0.05], poly) ? 1 : -1;
          wash.position.set(centre[0] + nx * inward * side, height - band / 2 - 0.02, centre[1] + ny * inward * side);
          wash.rotation.y = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
        });
        glow(new THREE.CircleGeometry(1.6, 32).rotateX(-Math.PI / 2), 0.45).position.set(lamp.at[0], this.floorAt(i, lamp.at) + 0.02, lamp.at[1]);
        places.push(lamp.at);
      } else {
        glow(new THREE.CircleGeometry(1.2, 32).rotateX(-Math.PI / 2), 1).position.set(lamp.at[0], this.floorAt(i, lamp.at) + 0.02, lamp.at[1]);
        places.push(lamp.at);
      }
      this.applyLevel(level);
      const list = this.lampPlaces.get(lamp.entity) ?? [];
      list.push(...places.map((at) => ({ level: i, at, high: type === "spot" || type === "indirect" })));
      this.lampPlaces.set(lamp.entity, list);
    }
  }

  /** A finish: its texture and colour, or at low quality only its colour (nothing downloaded). */
  private finish(id: string): { map: THREE.Texture | null; color: string } {
    if (this.quality !== "low") return finishLook(id);
    return { map: null, color: FINISHES_BY_ID[id]?.color ?? (isTexture(id) ? TEXTURE_COLOR : finishLook(id).color) };
  }

  /** A plain white texture (parts glowing evenly in the light's colour). */
  private whiteTexture() {
    if (!this.white) {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 2, 2);
      this.white = new THREE.CanvasTexture(c);
    }
    return this.white;
  }

  /**
   * A piece linked to a light: its glowing parts get their own materials (in the level's
   * fade, not its hover tint, which also uses the glow) and follow the light.
   */
  private linkGlow(entity: string, piece: THREE.Object3D, materials: Set<THREE.Material>) {
    const own = new Map<THREE.Material, THREE.MeshLambertMaterial>();
    piece.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const swap = (m: THREE.Material) => {
        if (!m.userData.glow) return m;
        let c = own.get(m);
        if (!c) {
          own.set(m, (c = this.copyMaterial(m as THREE.MeshLambertMaterial)));
          materials.add(c);
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    if (!own.size) return;
    const list = this.pieceGlows.get(entity) ?? [];
    list.push(...own.values());
    this.pieceGlows.set(entity, list);
    const spots: THREE.Object3D[] = [];
    piece.traverse((o) => o.userData.shine && spots.push(o));
    for (const o of spots) {
      const m = new THREE.MeshBasicMaterial({ map: (this.glowTexture ??= glowTexture()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, visible: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...(o.userData.shine as [number, number])), m);
      mesh.renderOrder = 2;
      // (light is nothing to tap)
      mesh.raycast = () => {};
      o.add(mesh);
      materials.add(m);
      this.pieceShines.set(entity, [...(this.pieceShines.get(entity) ?? []), m]);
    }
    if (this.lampLooks.has(entity)) this.setLamp(entity, this.lampLooks.get(entity)!);
  }

  /**
   * A piece linked to another device: its screens, flames, status lights and glowing parts
   * get their own materials (in the level's fade), its fans and drums turn, its curtains
   * follow the cover.
   */
  private linkDevice(entity: string, piece: THREE.Object3D, materials: Set<THREE.Material>) {
    const parts: DeviceParts = { materials: [], spinners: [], curtains: [], pulsers: [], sprays: [], leaves: [], piece };
    const own = new Map<THREE.Material, THREE.MeshLambertMaterial>();
    piece.traverse((o) => {
      if (o.userData.spin) parts.spinners.push(o);
      if (o.userData.pulse) parts.pulsers.push(o);
      if (o.userData.spray) parts.sprays.push(o);
      if (o.userData.curtain) parts.curtains.push(o);
      if (o.userData.leaf) parts.leaves.push(o);
      if (!(o instanceof THREE.Mesh)) return;
      const swap = (m: THREE.Material) => {
        if (!m.userData.part && !m.userData.glow) return m;
        let c = own.get(m);
        if (!c) {
          own.set(m, (c = this.copyMaterial(m as THREE.MeshLambertMaterial)));
          c.userData.lit = c.emissive.clone();
          c.userData.litIntensity = c.emissiveIntensity;
          materials.add(c);
          parts.materials.push(c);
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
    // (every linked piece: one with nothing that lights or moves may still come and go)
    const list = this.devices.get(entity) ?? [];
    list.push(parts);
    this.devices.set(entity, list);
    if (this.deviceLooks.has(entity)) this.setDevice(entity, this.deviceLooks.get(entity)!);
  }

  /**
   * A linked device's state: screens light up while it is on, flames burn, status lights
   * show running (in the heating or cooling colour), fans and drums turn while it runs,
   * curtains open as far as their cover. null: unknown, drawn as when not linked.
   */
  setDevice(entity: string, look: DeviceLook | null) {
    this.deviceLooks.set(entity, look);
    for (const parts of this.devices.get(entity) ?? []) {
      for (const m of parts.materials) {
        const lit = m.userData.lit as THREE.Color;
        const role = (m.userData.part as string | undefined) ?? "glow";
        // (a picture frame's photo only while there is a picture)
        m.visible = role !== "photo";
        if (!look) {
          m.emissive.copy(lit);
          m.emissiveIntensity = m.userData.litIntensity as number;
        } else if (role === "fire") {
          m.visible = look.on;
        } else if (role === "screen") {
          // what plays (its cover art), else a soft picture light; brighter while playing
          const picture = look.on && look.picture ? this.screenPicture(look.picture) : null;
          if (m.emissiveMap !== picture) {
            m.emissiveMap = picture;
            m.needsUpdate = true;
          }
          m.emissive.set(picture ? "#ffffff" : look.active ? "#6f8fc4" : "#3c4f6e");
          m.emissiveIntensity = look.on ? (picture ? 0.9 : look.active ? 0.75 : 0.45) : 0;
        } else if (role === "water") {
          // a pool's or pond's light (or pump): the water glows
          m.emissive.set("#38c8ff");
          m.emissiveIntensity = look.on ? 0.6 : 0;
        } else if (role === "photo") {
          // a picture frame: the image entity's picture, else the print behind
          const picture = look.on && look.picture ? this.screenPicture(look.picture) : null;
          m.visible = !!picture;
          if (m.emissiveMap !== picture) {
            m.emissiveMap = picture;
            m.needsUpdate = true;
          }
          m.emissive.set("#ffffff");
          m.emissiveIntensity = 0.85;
        } else if (role === "warm") {
          // a radiator: a warm glow while it heats
          m.emissive.set("#ff6a2a");
          m.emissiveIntensity = look.on && look.active && look.tone === "heat" ? 0.35 : 0;
        } else if (role === "cook") {
          // an oven's window, a hob's zones, a toaster's slots: lit while the appliance is on
          m.emissive.set("#ff9a48");
          m.emissiveIntensity = look.on ? (look.active ? 0.8 : 0.5) : 0;
        } else if (role === "led") {
          m.emissive.set(look.tone === "alarm" ? "#ff2a1f" : look.tone === "heat" ? "#ff8a3a" : look.tone === "cool" ? "#3fa8ff" : look.active ? "#3fd27a" : "#9fd6b0");
          m.emissiveIntensity = look.on ? (look.active ? (look.tone === "alarm" ? 1.4 : 0.9) : 0.3) : 0;
        } else {
          m.emissive.copy(lit);
          m.emissiveIntensity = look.on ? Math.max(0.5, m.userData.litIntensity as number) : 0;
        }
      }
      if (!look?.active) for (const o of parts.pulsers) o.scale.setScalar(1);
      for (const o of parts.sprays) o.visible = !!look?.active;
      parts.piece.visible = look?.present !== false;
      for (const c of parts.curtains) {
        // open: drawn back to the sides; closed: each panel to the middle
        const open = look?.open ?? 1;
        c.scale.x = 1 + (1 - open) * ((c.userData.curtain as number) - 1);
      }
      for (const o of parts.leaves) {
        // a gate: as far open as its cover, else open while its contact, switch or lock says so
        const k = Math.min(1, Math.max(0, look?.open ?? (look?.on ? 1 : 0)));
        const move = o.userData.leaf as { swing?: number; slide?: number };
        o.userData.shut ??= { x: o.position.x, ry: o.rotation.y };
        const shut = o.userData.shut as { x: number; ry: number };
        o.rotation.y = shut.ry + k * (move.swing ?? 0);
        o.position.x = shut.x + k * (move.slide ?? 0);
      }
    }
  }

  /**
   * A picture frame's own picture on its photo part: filling it (cut on the longer side), with
   * the shine its frame gives (glass and acrylic gleam, canvas and paper don't); shown once loaded.
   */
  private ownPicture(piece: THREE.Object3D, file: string, materials: Set<THREE.Material>) {
    piece.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || o.material.userData.part !== "photo") return;
      o.geometry.computeBoundingBox();
      const size = o.geometry.boundingBox!.getSize(new THREE.Vector3());
      const shine = (o.material.userData.shine as number | undefined) ?? 60;
      const m = new THREE.MeshPhongMaterial({ color: "#ffffff", shininess: shine, specular: new THREE.Color().setScalar(shine > 50 ? 0.45 : shine > 10 ? 0.15 : 0.02), visible: false });
      m.userData = { ...o.material.userData, own: true, piece: true };
      o.material = m;
      materials.add(m);
      const show = (t: THREE.Texture<HTMLImageElement>) => {
        t.colorSpace = THREE.SRGBColorSpace;
        const a = t.image.width / t.image.height;
        const frame = size.x / Math.max(1e-6, size.y);
        if (a > frame) {
          t.repeat.set(frame / a, 1);
          t.offset.set((1 - frame / a) / 2, 0);
        } else {
          t.repeat.set(1, a / frame);
          t.offset.set(0, (1 - a / frame) / 2);
        }
        m.map = t;
        m.visible = true;
        m.needsUpdate = true;
        this.onChange?.();
      };
      void photoUrl(file).then((url) => url && new THREE.TextureLoader().load(url, show));
    });
  }

  private pictures = new Map<string, THREE.Texture | null>();

  /** A screen's picture (cover art, loaded once; cropped to a 16:9 screen), or null while it loads. */
  private screenPicture(url: string): THREE.Texture | null {
    if (this.pictures.has(url)) return this.pictures.get(url)!;
    this.pictures.set(url, null);
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        const a = t.image.width / t.image.height;
        // fill the screen: a square cover loses its top and bottom
        if (a < 16 / 9) {
          t.repeat.set(1, a / (16 / 9));
          t.offset.set(0, (1 - t.repeat.y) / 2);
        } else {
          t.repeat.set(16 / 9 / a, 1);
          t.offset.set((1 - t.repeat.x) / 2, 0);
        }
        this.pictures.set(url, t);
        // the screens showing it
        for (const [entity, look] of this.deviceLooks) if (look?.picture === url) this.setDevice(entity, look);
        this.onChange?.();
      },
      undefined,
      () => this.pictures.delete(url),
    );
    return null;
  }

  private weatherFx: Weather | null = null;
  private get weather() {
    return (this.weatherFx ??= new Weather(this.quality === "low" ? 500 : 1600));
  }

  private sunPathGroup: THREE.Group | null = null;
  private sunPathEnds: THREE.Vector3[] = [];

  /**
   * Today's sun path as a glowing arc around the house, the sun on it now; points are in
   * the plan's directions (azimuth already turned by the house's north). null: none.
   */
  setSunPath(points: { azimuth: number; elevation: number }[] | null, now: { azimuth: number; elevation: number } | null) {
    if (this.sunPathGroup) {
      this.scene.remove(this.sunPathGroup);
      this.sunPathGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.sunPathGroup = null;
      this.sunPathEnds = [];
    }
    if (!points || points.length < 2) return this.draw();
    const box = this.boxFor(null);
    const center = box.getCenter(new THREE.Vector3());
    center.y = box.min.y;
    // just around the house, so it stays in the picture
    const r = Math.max(box.getSize(new THREE.Vector3()).x, box.getSize(new THREE.Vector3()).z) * 0.62 + 0.8;
    const at = (p: { azimuth: number; elevation: number }) => {
      const a = THREE.MathUtils.degToRad(p.azimuth);
      const e = THREE.MathUtils.degToRad(Math.max(-1, p.elevation));
      return center.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(r));
    };
    const g = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3(points.map(at));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 3, 0.05, 6), new THREE.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0.85 })));
    if (now && now.elevation > -1) {
      const sun = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 12), new THREE.MeshBasicMaterial({ color: "#ffd25a" }));
      sun.position.copy(at(now));
      g.add(sun);
    }
    this.sunPathEnds = [at(points.find((p) => p.elevation > 0) ?? points[0]), at([...points].reverse().find((p) => p.elevation > 0) ?? points.at(-1)!)];
    this.sunPathGroup = g;
    this.scene.add(g);
    this.draw();
  }

  get sunPathShown() {
    return !!this.sunPathGroup;
  }

  /** Sunrise and sunset on screen (CSS px), for their times. */
  projectSunPath(): { x: number; y: number }[] {
    return this.sunPathEnds.map((v) => {
      const p = v.clone().project(this.camera);
      return { x: ((p.x + 1) / 2) * this.size.width, y: ((1 - p.y) / 2) * this.size.height };
    });
  }

  /** Rain, snow or fog around the house (null: clear). */
  setWeather(effect: { kind: WeatherKind; amount: number } | null) {
    if (!this.weather.object.parent) this.scene.add(this.weather.object);
    this.weather.set(effect, this.boxFor(null), this.scene);
    this.draw();
  }

  /** Rain or snow falling (the card animates only then). */
  get weatherFalling() {
    return this.weather.falling;
  }

  /** Whether a linked fan, drum or pump is turning (the card animates only then). */
  get spinning() {
    for (const [entity, list] of this.devices) {
      const look = this.deviceLooks.get(entity);
      if (look?.active && list.some((p) => p.spinners.length || p.pulsers.length)) return true;
    }
    return false;
  }

  /** For tests: a linked device's parts as drawn. */
  deviceState(entity: string) {
    const list = this.devices.get(entity);
    if (!list) return null;
    const parts = list.flatMap((p) => p.materials);
    return {
      lit: parts.some((m) => m.visible && m.emissiveIntensity > 0.2),
      hidden: parts.some((m) => !m.visible),
      turn: list.flatMap((p) => p.spinners).map((o) => o.rotation.y + o.rotation.z),
      curtains: list.flatMap((p) => p.curtains).map((o) => o.scale.x),
      picture: parts.some((m) => !!m.emissiveMap),
      pulse: list.flatMap((p) => p.pulsers).map((o) => o.scale.x),
      spraying: list.some((p) => p.sprays.some((o) => o.visible)),
      leaves: list.flatMap((p) => p.leaves).map((o) => Math.round((o.rotation.y + o.position.x) * 1000) / 1000),
    };
  }

  private spin(now: number) {
    // after a pause (nothing moved, no frames) start again with one frame's step; slow
    // devices still move in real time (frames far apart while something moves: their gap,
    // up to the 0.6 s a leaf takes)
    const gap = (now - this.lastSpin) / 1000;
    const dt = gap > 0.5 && !this.spunLast ? 1 / 30 : Math.min(gap, 0.6);
    this.lastSpin = now;
    if (!dt) return;
    this.moveLeaves(dt);
    this.spunLast = this.leavesMoving || this.spinning;
    for (const [entity, list] of this.devices) {
      const look = this.deviceLooks.get(entity);
      if (!look?.active) continue;
      // about one turn a second, faster with a fan's speed
      const speed = Math.PI * 2 * (0.5 + (look.speed ?? 0.5));
      for (const p of list) for (const o of p.spinners) o.rotation[o.userData.spin as "y" | "z"] += visibleStep(speed * dt, (Math.PI * 2) / (o.userData.blades as number));
      // speakers: a beat, about two a second
      for (const p of list)
        for (const o of p.pulsers) {
          const phase = ((o.userData.phase as number | undefined) ?? 0) + visibleStep(dt * Math.PI * 4, Math.PI * 2);
          o.userData.phase = phase;
          o.scale.set(1 + 0.06 * Math.max(0, Math.sin(phase)), 1 + 0.06 * Math.max(0, Math.sin(phase)), 1);
        }
    }
  }

  /** A lamp's light: colour and brightness, or null when off. */
  setLamp(entity: string, light: LightLook | null) {
    this.lampLooks.set(entity, light);
    if (light?.effect && !this.stillLights) this.lampEffects.add(entity);
    else this.lampEffects.delete(entity);
    this.paintLamp(entity, light && this.shownLook(light, entity));
  }

  /** A lamp drawn with a light: its bulbs and shades, and the glow it throws. */
  private paintLamp(entity: string, light: LightLook | null) {
    // the piece itself: bulbs and shades lit in the light's colour, dull when off
    for (const m of this.pieceGlows.get(entity) ?? []) {
      if (light) {
        const rgb = this.lightRgb(light.rgb);
        m.emissive.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
        m.emissiveIntensity = 0.25 + 0.75 * light.brightness;
      } else {
        m.emissive.setRGB(0, 0, 0);
        m.emissiveIntensity = 0;
      }
    }
    const rgb = this.lightRgb(light?.rgb ?? [0, 0, 0]);
    const c = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
    const shines = this.pieceShines.get(entity);
    for (const m of shines ?? []) {
      m.visible = !!light;
      if (light) m.color.copy(c).multiplyScalar((0.3 + 0.7 * light.brightness) * (0.15 + 0.75 * this.night));
    }
    for (const glow of this.lamps.get(entity) ?? []) {
      // (a decorative light has its shine on the wall, no pool on the floor)
      if (!light || shines) {
        glow.visible = false;
        continue;
      }
      // by day the room's real light does most of it: the pool on the floor stays soft
      glow.material.color.copy(c).multiplyScalar((0.35 + 0.65 * light.brightness) * (0.4 + 0.6 * this.night) * ((glow.userData.k as number | undefined) ?? 1));
      glow.visible = true;
    }
  }

  /** A gable roof on top of the level: a prism over its outline's bounds, with overhang. */
  /** The house's single roof (houses without a roof level): one part over the top level. */
  private buildRoof(level: Level, roof: RoofShape): THREE.Group {
    const part: RoofPart = {
      id: "roof",
      polygon: level.outer,
      shape: roof.shape,
      angle: roof.ridge === "east_west" ? 0 : 90,
      pitch: roof.pitch,
      overhang: roof.overhang,
      offset: 0,
      high: roof.high,
      finish: roof.finish,
      dormers: roof.dormers,
      windows: roof.windows,
      furniture: [],
    };
    return this.buildRoofPart(part, level.height, 0, this.terracesOf(level), (this.model ? this.roomRoofWindows(this.model, level) : []));
  }

  /**
   * A roof part's frame: `a` along the ridge, `c` across it (both in plan metres), the
   * part's extent in them, and P(a, c, z) to a point in the level.
   */
  private roofFrame(part: RoofPart, base: number) {
    const th = (part.angle * Math.PI) / 180;
    const d: Vec2 = [Math.cos(th), Math.sin(th)];
    const n: Vec2 = [-Math.sin(th), Math.cos(th)];
    const as = part.polygon.map((p) => p[0] * d[0] + p[1] * d[1]);
    const cs = part.polygon.map((p) => p[0] * n[0] + p[1] * n[1]);
    const P = (a: number, c: number, z: number) => new THREE.Vector3(a * d[0] + c * n[0], z, a * d[1] + c * n[1]);
    // which slope a side means: the one facing it (c growing: the far one)
    const SIDE: Record<Side, Vec2> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
    const facing = (side: Side) => SIDE[side][0] * n[0] + SIDE[side][1] * n[1];
    return { d, n, P, r0: Math.min(...as), r1: Math.max(...as), u0: Math.min(...cs), u1: Math.max(...cs), base, t: Math.tan((part.pitch * Math.PI) / 180), facing };
  }

  /** One roof part: its faces textured with its covering, gable ends, dormers, windows, pieces. */
  /** A floor's roof terraces: its outdoor rooms inside the outline (the roof above them is cut away). */
  private terracesOf(level: Level): Level["rooms"] {
    return level.outline.length ? level.rooms.filter((r) => r.kind === "outdoor" && pointInPolygon(labelPoint(r.polygon), level.outline)) : [];
  }
  /** The floor under a roof level's terraces, while it is built. */
  private terracesBelow: Level["rooms"] = [];
  /** The house being drawn. */
  private model: House | null = null;
  private windowsBelow: { key: number; w: NonNullable<Room["roofWindows"]>[number] }[] = [];

  /**
   * A floor's rooms' roof windows, keyed after the roofs' own (10000 on, in the house's
   * order: the card uses the same keys).
   */
  private roomRoofWindows(house: House, level: Level) {
    let key = 10000;
    const out: { key: number; w: NonNullable<Room["roofWindows"]>[number] }[] = [];
    for (const l of house.levels)
      for (const r of l.rooms)
        for (const w of r.roofWindows ?? []) {
          if (l === level) out.push({ key, w });
          key++;
        }
    return out;
  }

  private buildRoofPart(part: RoofPart, levelBase: number, partIndex: number, terraces: Level["rooms"] = [], roomWindows: { key: number; w: NonNullable<Room["roofWindows"]>[number] }[] = []): THREE.Group {
    const g = new THREE.Group();
    const base = levelBase + part.offset;
    const f = this.roofFrame(part, base);
    const { P, r0, r1, u0, u1, t } = f;
    const o = part.overhang;
    const covering = this.finish(part.finish);
    const mat = this.snowy(new THREE.MeshLambertMaterial({ color: covering.color, map: covering.map, side: THREE.DoubleSide }));
    const ends = new THREE.MeshLambertMaterial({ color: COLORS.wall, side: THREE.DoubleSide });
    for (const m of [mat, ends]) this.building ? this.building.add(m) : this.levels[this.levels.length - 1]?.materials.add(m);
    const faces: { pts: THREE.Vector3[]; along: THREE.Vector3; origin?: THREE.Vector3 }[] = [];
    const walls: THREE.Vector3[][] = [];
    const A0 = r0 - o;
    const A1 = r1 + o;
    const C0 = u0 - o;
    const C1 = u1 + o;
    const zE = base - o * t;
    const alongA = P(1, 0, 0).sub(P(0, 0, 0));
    const alongC = P(0, 1, 0).sub(P(0, 0, 0));
    if (part.shape === "flat") {
      const top = base + 0.25;
      faces.push({ pts: [P(r0, u0, top), P(r1, u0, top), P(r1, u1, top), P(r0, u1, top)], along: alongA });
      for (const [a, b] of [
        [P(r0, u0, base), P(r1, u0, base)],
        [P(r1, u0, base), P(r1, u1, base)],
        [P(r1, u1, base), P(r0, u1, base)],
        [P(r0, u1, base), P(r0, u0, base)],
      ])
        walls.push([a, b, b.clone().setY(base + 0.45), a.clone().setY(base + 0.45)]);
    } else if (part.shape === "shed") {
      const highFar = f.facing(part.high) >= 0;
      const lowC = highFar ? C0 : C1;
      const highC = highFar ? C1 : C0;
      const wallHigh = highFar ? u1 : u0;
      const zTop = base + (u1 - u0) * t;
      faces.push({ pts: [P(A0, lowC, zE), P(A1, lowC, zE), P(A1, highC, zTop + o * t), P(A0, highC, zTop + o * t)], along: alongA });
      for (const a of [r0, r1]) walls.push([P(a, u0, base), P(a, u1, base), P(a, wallHigh, zTop)]);
      walls.push([P(r0, wallHigh, base), P(r1, wallHigh, base), P(r1, wallHigh, zTop), P(r0, wallHigh, zTop)]);
    } else {
      const half = (C1 - C0) / 2;
      const Cm = C0 + half;
      const zR = zE + half * t;
      if (part.shape === "hip") {
        const inset = Math.min(half, (A1 - A0) / 2);
        const Ra0 = A0 + inset;
        const Ra1 = A1 - inset;
        faces.push({ pts: [P(A0, C0, zE), P(A1, C0, zE), P(Ra1, Cm, zR), P(Ra0, Cm, zR)], along: alongA });
        faces.push({ pts: [P(A1, C1, zE), P(A0, C1, zE), P(Ra0, Cm, zR), P(Ra1, Cm, zR)], along: alongA.clone().negate() });
        faces.push({ pts: [P(A0, C1, zE), P(A0, C0, zE), P(Ra0, Cm, zR)], along: alongC.clone().negate() });
        faces.push({ pts: [P(A1, C0, zE), P(A1, C1, zE), P(Ra1, Cm, zR)], along: alongC });
      } else {
        // roof terraces (outdoor rooms under a slope, at its eave): the slope cut away above them
        const room = Math.max(0, half - o - 0.4);
        const cuts = (low: boolean) =>
          terraces
            .map((tr) => {
              const as = tr.polygon.map((p) => p[0] * f.d[0] + p[1] * f.d[1]);
              const cs = tr.polygon.map((p) => p[0] * f.n[0] + p[1] * f.n[1]);
              const [cmin, cmax] = [Math.min(...cs), Math.max(...cs)];
              // on this slope's eave: it reaches the wall line there
              const atEave = low ? Math.abs(cmin - u0) < 0.3 : Math.abs(cmax - u1) < 0.3;
              return atEave ? { tr, a0: Math.max(r0, Math.min(...as)), a1: Math.min(r1, Math.max(...as)), depth: Math.min(cmax - cmin, room) } : null;
            })
            .filter((x): x is NonNullable<typeof x> => !!x && x.a1 - x.a0 > 0.3 && x.depth > 0.3)
            .sort((x, y) => x.a0 - y.a0);
        // one slope, from its eave (c0) up to the ridge, z rising with the distance from the eave
        const slope = (low: boolean) => {
          const c0 = low ? C0 : C1;
          const z = (c: number) => zE + Math.abs(c - c0) * t;
          const quad = (a0: number, a1: number, ca: number, cb: number) =>
            low ? [P(a0, ca, z(ca)), P(a1, ca, z(ca)), P(a1, cb, z(cb)), P(a0, cb, z(cb))] : [P(a1, ca, z(ca)), P(a0, ca, z(ca)), P(a0, cb, z(cb)), P(a1, cb, z(cb))];
          const along = low ? alongA : alongA.clone().negate();
          // the pieces around a terrace share the whole slope's texture: no seams
          const origin = quad(A0, A1, c0, Cm)[0];
          let from = A0;
          for (const cut of cuts(low)) {
            const wallC = low ? u0 : u1;
            const back = low ? u0 + cut.depth : u1 - cut.depth;
            if (cut.a0 > from) faces.push({ pts: quad(from, cut.a0, c0, Cm), along, origin });
            faces.push({ pts: quad(cut.a0, cut.a1, back, Cm), along, origin });
            from = cut.a1;
            // the cheek walls up to the slope and the back wall (the terrace room has the floor, the railing and its door)
            const zb = z(back);
            for (const a of [cut.a0, cut.a1]) walls.push([P(a, wallC, base), P(a, back, base), P(a, back, zb)]);
            walls.push([P(cut.a0, back, base), P(cut.a1, back, base), P(cut.a1, back, zb), P(cut.a0, back, zb)]);
          }
          if (from < A1) faces.push({ pts: quad(from, A1, c0, Cm), along, origin });
        };
        slope(true);
        slope(false);
        for (const a of [r0, r1]) walls.push([P(a, u0, base), P(a, u1, base), P(a, Cm, base + (Cm - u0) * t)]);
      }
    }
    const tiles = this.mesh(roofGeometry(faces), mat);
    g.add(tiles);
    // snow lying on it (as deep as the snow, less on steep faces), part of the covering; square
    // where two faces meet (a ridge, a hip), rounded off at the eaves and gables
    const key = (a: THREE.Vector3, b: THREE.Vector3) => [a, b].map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).sort().join("|");
    const count = new Map<string, number>();
    for (const { pts } of faces) pts.forEach((p, i) => count.set(key(p, pts[(i + 1) % pts.length]), (count.get(key(p, pts[(i + 1) % pts.length])) ?? 0) + 1));
    for (const face of faces) {
      const layer = this.snowLayer(face.pts, true, face.pts.map((p, i) => (count.get(key(p, face.pts[(i + 1) % face.pts.length])) ?? 0) > 1));
      if (layer) tiles.add(layer);
    }
    if (walls.length) g.add(this.mesh(roofGeometry(walls.map((pts) => ({ pts, along: pts[1].clone().sub(pts[0]).normalize() }))), ends));
    if (part.shape === "gable" || part.shape === "hip") for (const d of part.dormers) this.dormer(g, d, f, mat);
    if (part.shape !== "flat") part.windows.forEach((w, i) => this.roofWindow(g, w, partIndex * 100 + i, part, f));
    // the rooms' roof windows under this part: in the slope above where they are on the plan
    if (part.shape !== "flat")
      for (const { key, w } of roomWindows) {
        const h = this.roofHeight(part, f, w.at);
        if (!h) continue;
        const a = w.at[0] * f.d[0] + w.at[1] * f.d[1];
        const c = w.at[0] * f.n[0] + w.at[1] * f.n[1];
        const side = (["north", "east", "south", "west"] as Side[]).find((s) => (h.far ? f.facing(s) >= 0.5 : f.facing(s) <= -0.5));
        if (!side) continue;
        const run = h.far ? f.u1 - c : c - f.u0;
        this.roofWindow(g, { side, at: a - f.r0, up: Math.max(0.3, run / Math.cos(Math.atan(f.t))), width: w.width, height: w.height, ...(w.cover ? { cover: w.cover } : {}), ...(w.contact ? { contact: w.contact } : {}) }, key, part, f);
      }
    for (const piece of part.furniture) g.add(this.roofPiece(piece, part, f));
    g.userData.outdoor = true;
    g.traverse((x) => (x.userData.outdoor = true));
    return g;
  }

  /** Height of a roof part's surface over a plan point (null: outside it). */
  private roofHeight(part: RoofPart, f: ReturnType<HouseRenderer["roofFrame"]>, p: Vec2): { z: number; slope: number; far: boolean } | null {
    const a = p[0] * f.d[0] + p[1] * f.d[1];
    const c = p[0] * f.n[0] + p[1] * f.n[1];
    if (a < f.r0 - part.overhang || a > f.r1 + part.overhang || c < f.u0 - part.overhang || c > f.u1 + part.overhang) return null;
    if (part.shape === "flat") return { z: f.base + 0.25, slope: 0, far: true };
    if (part.shape === "shed") {
      const highFar = f.facing(part.high) >= 0;
      const k = highFar ? c - f.u0 : f.u1 - c;
      return { z: f.base + k * f.t, slope: f.t, far: !highFar };
    }
    const mid = (f.u0 + f.u1) / 2;
    const far = c > mid;
    const k = far ? f.u1 - c : c - f.u0;
    let z = f.base + k * f.t;
    if (part.shape === "hip") {
      // the end slopes are as steep: the lower of the two
      const ka = Math.min(a - f.r0, f.r1 - a);
      z = Math.min(z, f.base + ka * f.t);
    }
    return { z, slope: f.t, far };
  }

  /** A piece on a roof part (solar panels): on the slope, tilted with it; on a flat roof on a frame, tilted to the sun. */
  private roofPiece(piece: Room["furniture"][number], part: RoofPart, f: ReturnType<HouseRenderer["roofFrame"]>): THREE.Object3D {
    const obj = this.furniture({ ...piece, mount: "floor", elevation: 0 }, 3);
    const h = this.roofHeight(part, f, piece.at) ?? { z: f.base, slope: 0, far: true };
    const holder = new THREE.Group();
    holder.position.set(piece.at[0], h.z + 0.08, piece.at[1]);
    // lie in the slope: face down the slope (outwards), tilted by its pitch
    const out: Vec2 = h.far ? f.n : [-f.n[0], -f.n[1]];
    holder.rotation.order = "YXZ";
    holder.rotation.y = Math.atan2(out[0], out[1]);
    holder.rotation.x = part.shape === "flat" ? (15 * Math.PI) / 180 : Math.atan(h.slope);
    // the piece keeps its own turn on the roof
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, (-piece.rotation * Math.PI) / 180, 0);
    holder.add(obj);
    return holder;
  }

  /** Roof windows by their key (part × 100 + index): the shutter and the sash, for their states. */
  private roofWindows = new Map<number, { shutter: THREE.Object3D; sash: THREE.Object3D }>();

  /** A roof window lying in its slope: frame, glass, and an outside shutter rolled up at its top. */
  private roofWindow(g: THREE.Group, w: RoofPart["windows"][number], key: number, part: RoofPart, f: ReturnType<HouseRenderer["roofFrame"]>) {
    const facing = f.facing(w.side);
    if (Math.abs(facing) < 0.5) return;
    const far = facing > 0;
    if (part.shape === "shed" && far === f.facing(part.high) >= 0) return;
    const angle = Math.atan(f.t);
    const along = Math.max(f.r0 + w.width / 2, Math.min(f.r1 - w.width / 2, f.r0 + w.at));
    const run = w.up * Math.cos(angle);
    const c = far ? f.u1 - run : f.u0 + run;
    const z = f.base + w.up * Math.sin(angle) + 0.04;
    const holder = new THREE.Group();
    holder.position.copy(f.P(along, c, z));
    const out: Vec2 = far ? f.n : [-f.n[0], -f.n[1]];
    holder.rotation.order = "YXZ";
    holder.rotation.y = Math.atan2(out[0], out[1]);
    holder.rotation.x = -(Math.PI / 2 - angle);
    const frame = this.lambert("#3a3d41");
    const glass = this.lambert(COLORS.glass, { transparent: true, opacity: 0.8 });
    holder.add(this.mesh(new THREE.BoxGeometry(w.width, w.height, 0.05), frame).translateZ(0.01));
    const sash = new THREE.Group();
    sash.add(this.mesh(new THREE.BoxGeometry(w.width - 0.1, w.height - 0.1, 0.03), glass, false));
    sash.position.z = 0.03;
    holder.add(sash);
    const box = this.lambert("#4a4d52");
    holder.add(this.mesh(new THREE.BoxGeometry(w.width + 0.04, 0.12, 0.09), box).translateY(w.height / 2 + 0.04).translateZ(0.04));
    const shutter = new THREE.Group();
    shutter.position.set(0, w.height / 2 - 0.02, 0.06);
    const curtain = this.mesh(new THREE.BoxGeometry(w.width - 0.04, w.height - 0.04, 0.012), box);
    curtain.position.y = -(w.height - 0.04) / 2;
    shutter.add(curtain);
    shutter.scale.y = 0.001;
    shutter.visible = !!w.cover;
    holder.add(shutter);
    this.roofWindows.set(key, { shutter, sash });
    g.add(holder);
  }

  /** A roof window's state (key: part × 100 + index): how far its shutter is closed (0…1), open or not. */
  setRoofWindow(key: number, closed: number, open: boolean) {
    const w = this.roofWindows.get(key);
    if (!w) return;
    w.shutter.scale.y = Math.max(0.001, Math.min(1, closed));
    w.sash.rotation.x = open ? -0.25 : 0;
    this.draw();
  }

  /** For tests: a roof window as drawn. */
  roofWindowState(key: number) {
    const w = this.roofWindows.get(key);
    return w ? { closed: w.shutter.scale.y, open: w.sash.rotation.x !== 0 } : null;
  }

  private roofLevel: Level | null = null;
  private housePieces: PieceInput[] = [];
  private levelElevations: number[] = [];

  /**
   * How high the ceiling is over a plan point of a floor (metres above its floor): the
   * floor's height, or lower under a roof that starts below its top (a sloped ceiling).
   */
  ceilingAt(level: number | string, p: Vec2): number {
    const i = typeof level === "number" ? level : this.levelIds.indexOf(level);
    return this.ceilingOver(this.levelIds[i], this.levelElevations[i], this.levelHeights[i] ?? 2.6, p);
  }

  /** The same while a floor is being built (it is not in the lists yet). */
  private ceilingUnderRoof(level: Level, p: Vec2) {
    return this.ceilingOver(level.id, level.elevation, level.height, p);
  }

  private ceilingOver(id: string | undefined, elevation: number | undefined, full: number, p: Vec2) {
    const roof = this.roofLevel;
    // (the roof shapes the floors under it whether it is drawn or not)
    if (!roof || elevation === undefined || id === roof.id) return full;
    let ceiling = full;
    for (const part of roof.roofs) {
      const base = roof.elevation - elevation + part.offset;
      if (base >= full - 0.01) continue;
      const h = this.roofHeight(part, this.roofFrame(part, base), p);
      // under the rafters, not on the tiles
      if (h) ceiling = Math.min(ceiling, Math.max(0.5, h.z - 0.25));
    }
    return ceiling;
  }
  /** Clipping planes kept in the levels' coordinates, put in world coordinates before each frame. */
  private clipSets: { group: THREE.Object3D; local: THREE.Plane[]; world: THREE.Plane[] }[] = [];

  /**
   * Walls of a floor reaching into a roof that starts lower (a negative offset, or a roof
   * starting on the floor below): cut off along the roof's slopes, where that roof is.
   */
  private trimUnderRoof(g: THREE.Group, level: Level) {
    const parts = this.roofsInto(level);
    if (!parts.length) return;
    const clones = new Map<string, THREE.Material>();
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.wallAt) return;
      const at = o.userData.wallAt as Vec2;
      const hit = parts.find(({ part }) => {
        const f = this.roofFrame(part, 0);
        const a = at[0] * f.d[0] + at[1] * f.d[1];
        const c = at[0] * f.n[0] + at[1] * f.n[1];
        return a > f.r0 - 0.05 && a < f.r1 + 0.05 && c > f.u0 - 0.05 && c < f.u1 + 0.05;
      });
      if (!hit) return;
      const index = parts.indexOf(hit);
      const set = (this.clipSets.find((x) => x.group === g && (x as { key?: number }).key === index) as (typeof this.clipSets)[number] | undefined) ?? this.makeClipSet(g, hit.part, hit.base, index);
      const swap = (m: THREE.Material) => {
        const key = `${m.uuid}/${index}`;
        let c = clones.get(key);
        if (!c) {
          c = m.clone();
          c.clippingPlanes = set.world;
          c.clipShadows = true;
          clones.set(key, c);
          this.building?.add(c);
        }
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }

  /** The roofs that start below this floor's top, and how high over its floor. */
  private roofsInto(level: Level) {
    const roofLevel = this.roofLevel;
    // (also with the roof hidden: the walls keep the outline the roof gives them)
    if (!roofLevel || level.kind === "roof") return [];
    return roofLevel.roofs.map((part) => ({ part, base: roofLevel.elevation - level.elevation + part.offset })).filter(({ base }) => base < level.height - 0.01);
  }

  /** The planes under a roof part, in its floor's coordinates (keep what is below all of them). */
  private makeClipSet(g: THREE.Object3D, part: RoofPart, base: number, key: number) {
    const f = this.roofFrame(part, base);
    const t = f.t;
    const plane = (nx: number, ny: number, nz: number, c: number) => {
      const len = Math.hypot(nx, ny, nz) || 1;
      return new THREE.Plane(new THREE.Vector3(nx / len, ny / len, nz / len), c / len);
    };
    const [n0, n1] = f.n;
    const [d0, d1] = f.d;
    const local: THREE.Plane[] = [];
    if (part.shape === "flat") local.push(plane(0, -1, 0, base + 0.25));
    else if (part.shape === "shed") {
      const highFar = f.facing(part.high) >= 0;
      // z ≤ base + (c − u0)·t, or from the other side
      local.push(highFar ? plane(t * n0, -1, t * n1, base - f.u0 * t) : plane(-t * n0, -1, -t * n1, base + f.u1 * t));
    } else {
      local.push(plane(t * n0, -1, t * n1, base - f.u0 * t), plane(-t * n0, -1, -t * n1, base + f.u1 * t));
      if (part.shape === "hip") local.push(plane(t * d0, -1, t * d1, base - f.r0 * t), plane(-t * d0, -1, -t * d1, base + f.r1 * t));
    }
    const set = { group: g, local, world: local.map((p) => p.clone()), key };
    this.clipSets.push(set);
    this.renderer.localClippingEnabled = true;
    return set;
  }

  /** The trimming planes follow their floors as they lift and fade. */
  private placeClipping() {
    for (const set of this.clipSets) {
      set.group.updateMatrixWorld();
      set.local.forEach((p, i) => set.world[i].copy(p).applyMatrix4(set.group.matrixWorld));
    }
  }

  /** A balcony's railing along the edges that are not against the house, a metre high. */
  private railing(g: THREE.Group, level: Level, room: Level["rooms"][number]) {
    // against the house: on the outside walls' centre line or their outer face
    const onOutline = (p: Vec2) =>
      [level.outline, level.outer].some((outline) => outline.some((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len;
        const dist = Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len;
        return dist < 0.05 && t > -0.05 && t < len + 0.05;
      }));
    // a terrace inside the outline: its railing runs along the open outside (the house's edge);
    // a balcony outside it: along its free edges (the house side has the wall)
    const inside = level.outline.length > 0 && pointInPolygon(labelPoint(room.polygon), level.outline);
    const y = room.kind === "outdoor" && !inside ? -level.slab : 0;
    const poly = room.polygon;
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if (onOutline([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) !== inside) return;
      this.railingSegment(g, a, b, y, room.railing ?? "metal");
    });
  }

  /** A metre-high railing from a to b: a handrail and posts, glass, bars or boards between. */
  private railingSegment(g: THREE.Group, a: Vec2, b: Vec2, y: number, style: "glass" | "metal" | "wood") {
    const h = 1.0;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) return;
    const frame = this.lambert(style === "wood" ? "#8b6a4a" : "#3b4046");
    const piece = new THREE.Group();
    piece.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
    piece.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    piece.add(this.mesh(new THREE.BoxGeometry(len, 0.05, 0.06), frame).translateY(h));
    const posts = Math.max(2, Math.round(len / 1.2) + 1);
    for (let k = 0; k < posts; k++) piece.add(this.mesh(new THREE.BoxGeometry(0.05, h, 0.05), frame).translateX(-len / 2 + (k * len) / (posts - 1)).translateY(h / 2));
    if (style === "glass") piece.add(this.mesh(new THREE.BoxGeometry(len, h - 0.12, 0.015), this.lambert(COLORS.glass, { transparent: true, opacity: 0.35, depthWrite: false }), false).translateY((h - 0.12) / 2 + 0.04));
    else {
      const step = style === "wood" ? 0.14 : 0.11;
      const n = Math.max(1, Math.floor(len / step));
      for (let k = 1; k < n; k++) piece.add(this.mesh(new THREE.BoxGeometry(style === "wood" ? 0.08 : 0.018, h - 0.06, 0.018), frame).translateX(-len / 2 + k * (len / n)).translateY((h - 0.06) / 2));
    }
    piece.userData.railing = style;
    g.add(piece);
  }

  /**
   * A dormer: a little house sticking out of a slope, its front wall upright above the
   * eave with a window, its own roof (gable or shed) running back into the main roof.
   */
  private dormer(g: THREE.Group, d: RoofPart["dormers"][number], f: ReturnType<HouseRenderer["roofFrame"]>, mat: THREE.Material) {
    const facing = f.facing(d.side);
    if (Math.abs(facing) < 0.5) return;
    const low = facing < 0;
    const height = 1.25;
    const inset = 0.45;
    const depth = height / f.t - inset;
    if (depth < 0.25) return;
    const along = Math.max(f.r0 + d.width / 2, Math.min(f.r1 - d.width / 2, f.r0 + d.at));
    const front = low ? f.u0 + inset : f.u1 - inset;
    const mid = front + (low ? depth / 2 : -depth / 2);
    const wall = this.lambert(COLORS.wall);
    const parts = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(d.width, height, depth), wall);
    body.position.set(0, height / 2, 0);
    parts.add(body);
    const glass = this.lambert(COLORS.glass, { transparent: true, opacity: 0.75 });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(d.width * 0.62, height * 0.6), glass);
    pane.position.set(0, height * 0.5, (low ? -1 : 1) * (depth / 2 + 0.006));
    if (low) pane.rotation.y = Math.PI;
    parts.add(pane);
    if (d.shape === "shed") {
      const lid = new THREE.Mesh(new THREE.BoxGeometry(d.width + 0.2, 0.08, depth + 0.25), mat);
      lid.position.set(0, height + 0.04, (low ? -1 : 1) * 0.12);
      lid.rotation.x = (low ? 1 : -1) * 0.08;
      parts.add(lid);
    } else {
      const rise = (d.width / 2) * 0.7;
      const shape = new THREE.Shape([new THREE.Vector2(-d.width / 2 - 0.1, 0), new THREE.Vector2(d.width / 2 + 0.1, 0), new THREE.Vector2(0, rise)]);
      const lid = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: depth + 0.2, bevelEnabled: false }), mat);
      lid.position.set(0, height, -(depth + 0.2) / 2 + (low ? -0.1 : 0.1));
      parts.add(lid);
    }
    for (const p of parts.children) (p as THREE.Mesh).castShadow = (p as THREE.Mesh).receiveShadow = true;
    // local x along the ridge, local z across it (c growing)
    parts.rotation.y = Math.atan2(f.n[0], f.n[1]);
    parts.position.copy(f.P(along, mid, f.base));
    g.add(parts);
  }

  // ----- energy overlay -----

  /**
   * The energy overlay: a marker for each item, solar panels on the roof, and a line from
   * each item to the one it is connected to, for its flow.
   */
  setEnergy(items: EnergyItem[]) {
    for (const o of this.energyObjects) {
      o.removeFromParent();
      o.traverse((x) => {
        if (x instanceof THREE.Mesh || x instanceof THREE.Line || x instanceof THREE.Points) {
          x.geometry.dispose();
          (x.material as THREE.Material).dispose();
        }
      });
    }
    this.energyObjects = [];
    this.energyPoints.clear();
    this.flows = [];
    for (const item of items) {
      const color = ENERGY_COLORS[item.kind] ?? ENERGY_COLORS.device;
      if (item.kind === "solar") {
        const panels = this.solarPanels(item.roof);
        if (!panels) continue;
        this.energyObjects.push(panels.group);
        this.energyPoints.set(item.key, { levelIndex: this.levels.length - 1, local: panels.centre, onRoof: true, field: panels.field });
      } else if (item.levelIndex !== null && item.at && this.levels[item.levelIndex] && this.shows(item.levelIndex, item.at)) {
        const level = this.levels[item.levelIndex];
        const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 20), new THREE.MeshLambertMaterial({ color }));
        marker.position.set(item.at[0], 0.25, item.at[1]);
        marker.userData.outdoor = true;
        level.group.add(marker);
        level.materials.add(marker.material);
        this.applyLevel(level);
        this.energyObjects.push(marker);
        this.energyPoints.set(item.key, { levelIndex: item.levelIndex, local: new THREE.Vector3(item.at[0], 0.5, item.at[1]) });
      }
    }
    // a line and moving dots from each item to the one it is connected to, drawn over the house
    // lines that leave their floor get their own lane along the walls, side by side
    let lane = 0;
    for (const item of items) {
      if (!item.to || !this.energyPoints.has(item.key) || !this.energyPoints.has(item.to)) continue;
      const route = this.route(this.energyPoints.get(item.key)!, this.energyPoints.get(item.to)!, lane);
      if (route.length > 2) lane++;
      const color = new THREE.Color(ENERGY_COLORS[item.kind] ?? ENERGY_COLORS.device);
      // a light cable, and coloured pulses with a soft glow running along it
      const geometry = new LineGeometry();
      geometry.setPositions(new Array(route.length * 3).fill(0));
      const cable = new LineMaterial({ color: 0xd9dde2, linewidth: 3.5, transparent: true, opacity: 0.85, depthWrite: false });
      const pulse = new LineMaterial({ color, linewidth: 4.5, dashed: true, dashSize: DASH, gapSize: GAP, transparent: true, depthWrite: false });
      const glow = new LineMaterial({ color, linewidth: 11, dashed: true, dashSize: DASH, gapSize: GAP, transparent: true, opacity: 0.28, depthWrite: false });
      for (const m of [cable, pulse, glow]) m.resolution.set(this.size.width, this.size.height);
      const line = new Line2(geometry, cable);
      const dots = new THREE.Group();
      dots.add(new Line2(geometry, glow), new Line2(geometry, pulse));
      line.renderOrder = 10;
      dots.children.forEach((c, i) => (c.renderOrder = 11 + i));
      this.root.add(line, dots);
      this.energyObjects.push(line, dots);
      this.flows.push({ key: item.key, to: item.to, route, line, dots, pulse, glow, geometry, placed: "", watts: 0, run: 0 });
    }
  }

  /**
   * How a flow line runs: in the same room straight across; otherwise along the outside
   * of the walls to the house corner nearest the far end, up or down that corner (the
   * roof's eave for solar), and along the walls again. `lane` keeps lines apart.
   */
  private route(from: EnergyPoint, to: EnergyPoint, lane: number): RoutePoint[] {
    // a line towards the roof is the reverse of one from it
    if (to.onRoof && !from.onRoof) return this.route(to, from, lane).reverse();
    const start = { levelIndex: from.levelIndex, local: from.local.clone() };
    const end = { levelIndex: to.levelIndex, local: to.local.clone() };
    const plan = (p: { local: THREE.Vector3 }): Vec2 => [p.local.x, p.local.z];
    const sameFloor = !from.onRoof && !to.onRoof && from.levelIndex === to.levelIndex;
    // in the same room: straight across
    if (sameFloor && (this.levelRooms[from.levelIndex] ?? []).some((poly) => pointInPolygon(plan(from), poly) && pointInPolygon(plan(to), poly))) return [start, end];
    const base = to.onRoof ? from : to;
    const outline = this.levelOutlines[base.levelIndex];
    if (!outline?.length) return [start, end];
    const outer = offsetPolygon(outline, 0.25 + 0.12 * lane);
    const at = (levelIndex: number, [x, z]: Vec2, y: number): RoutePoint => ({ levelIndex, local: new THREE.Vector3(x, y, z) });
    // the same floor, different rooms: out to the wall, along the outside, and back in
    if (sameFloor) return [start, ...perimeterPath(outer, plan(from), plan(to)).map((q) => at(from.levelIndex, q, from.local.y)), end];
    // a corner on the side the overview camera looks from (azimuth: where it stands)
    const az = (this.view.azimuth * Math.PI) / 180;
    const corner = nearestCorner(outer, plan(base), [Math.sin(az), -Math.cos(az)]);
    const points: RoutePoint[] = [start];
    if (from.onRoof && from.field) {
      // from the field's lower corner nearest the house corner: down the roof, along the eave
      const f = from.field;
      const rc = f.rOf(corner);
      const r = Math.abs(f.ends[0] - rc) < Math.abs(f.ends[1] - rc) ? f.ends[0] : f.ends[1];
      const eave = f.at(rc, 0);
      points.splice(0, 1, { levelIndex: from.levelIndex, local: f.at(r, 0.1) }, { levelIndex: from.levelIndex, local: f.at(r, 0) }, { levelIndex: from.levelIndex, local: eave });
      points.push(at(from.levelIndex, corner, eave.y));
    } else if (from.onRoof) points.push(at(from.levelIndex, corner, this.levelHeights[from.levelIndex]));
    // leave along the walls to the corner
    else points.push(...perimeterPath(outer, plan(from), corner).map((q) => at(from.levelIndex, q, from.local.y)));
    // arrive the same way round
    if (to.onRoof) points.push(at(to.levelIndex, corner, this.levelHeights[to.levelIndex]));
    else points.push(...perimeterPath(outer, corner, plan(to)).map((q) => at(to.levelIndex, q, to.local.y)));
    points.push(end);
    return points;
  }

  /**
   * Robot vacuums and mowers: a dock at its place, and the robot with a ring in its
   * status colour (moved by setRobotState).
   */
  setRobots(items: { key: string; kind: "vacuum" | "lawn_mower"; levelIndex: number; dock: Vec2 }[]) {
    for (const o of this.robotObjects) {
      o.removeFromParent();
      o.traverse((x) => x instanceof THREE.Mesh && x.geometry.dispose());
    }
    this.robotObjects = [];
    this.robots.clear();
    for (const m of this.robotMaps.values()) {
      m.material.map?.dispose();
      clearTimeout(m.later);
    }
    this.robotMaps.clear();
    for (const item of items) {
      const level = this.levels[item.levelIndex];
      if (!level || !this.shows(item.levelIndex, item.dock)) continue;
      const mat = (color: string) => {
        const m = new THREE.MeshLambertMaterial({ color });
        level.materials.add(m);
        return m;
      };
      const mower = item.kind === "lawn_mower";
      // the dock: a small station (vacuum) or a platform (mower)
      const dock = this.mesh(mower ? new THREE.BoxGeometry(0.6, 0.06, 0.55) : new THREE.BoxGeometry(0.32, 0.12, 0.1), mat("#e4e4e2"));
      // (a mower's dock in the garden: on the ground)
      const ground = this.model?.levels[item.levelIndex] ? this.groundY(this.model.levels[item.levelIndex], item.dock) : 0;
      dock.position.set(item.dock[0], (mower ? 0.03 : 0.06) + ground, item.dock[1] + (mower ? 0 : -0.2));
      // the robot
      const body = new THREE.Group();
      if (mower) {
        const shell = this.mesh(new THREE.BoxGeometry(0.42, 0.18, 0.58), mat("#3f4a42"));
        shell.position.y = 0.17;
        const top = this.mesh(new THREE.BoxGeometry(0.34, 0.06, 0.4), mat("#e07a2f"));
        top.position.y = 0.29;
        body.add(shell, top);
        for (const [x, z] of [[-0.23, -0.18], [0.23, -0.18], [-0.23, 0.2], [0.23, 0.2]]) {
          const wheel = this.mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), mat("#222"));
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(x, 0.1, z);
          body.add(wheel);
        }
      } else {
        const disc = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 32), mat("#2f3337"));
        disc.position.y = 0.055;
        const cap = this.mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 32), mat("#7b8188"));
        cap.position.y = 0.105;
        const lidar = this.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 20), mat("#d8dadc"));
        lidar.position.set(0, 0.125, -0.07);
        body.add(disc, cap, lidar);
      }
      const ringMaterial = new THREE.MeshBasicMaterial({ color: "#9e9e9e", transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      level.materials.add(ringMaterial);
      const r = mower ? 0.42 : 0.24;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.06, 40), ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.012;
      body.add(ring);
      body.position.set(item.dock[0], ground, item.dock[1]);
      for (const o of [dock, body]) {
        o.traverse((x) => (x.userData.outdoor = true)); // taps go to the room underneath
        level.group.add(o);
        this.robotObjects.push(o);
      }
      this.robots.set(item.key, { levelIndex: item.levelIndex, dock: item.dock, body, ring: ringMaterial });
      this.applyLevel(level);
    }
  }

  /**
   * A robot's map picture on its floor, under everything, see-through (null: not shown).
   * A new `url` (the picture changed: the cleaned area grew) is fetched at most every few
   * seconds; a picture of another size than placed (the robot mapped more) isn't shown.
   */
  setRobotMap(key: string, map: { url: string; size: Vec2; origin: Vec2; scale: number; rotation: number } | null) {
    const r = this.robots.get(key);
    let entry = this.robotMaps.get(key);
    if (!r || !map) {
      if (entry) entry.mesh.visible = false;
      return;
    }
    const level = this.levels[r.levelIndex];
    if (!level) return;
    if (!entry) {
      const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
      level.materials.add(material);
      const [w, h] = [map.size[0] * map.scale, map.size[1] * map.scale];
      const geometry = new THREE.PlaneGeometry(w, h);
      geometry.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, material);
      // turned like the floor plan image: the picture's top-left corner at `origin`
      const t = (map.rotation * Math.PI) / 180;
      mesh.rotation.y = -t;
      mesh.position.set(map.origin[0] + (w / 2) * Math.cos(t) - (h / 2) * Math.sin(t), 0.008 + this.floorAt(r.levelIndex, r.dock), map.origin[1] + (w / 2) * Math.sin(t) + (h / 2) * Math.cos(t));
      mesh.renderOrder = 1;
      mesh.visible = false;
      mesh.userData.outdoor = true; // taps go to the room underneath
      level.group.add(mesh);
      this.robotObjects.push(mesh);
      entry = { mesh, material, url: "", at: 0 };
      this.robotMaps.set(key, entry);
      this.applyLevel(level);
    }
    const e = entry;
    if (e.url === map.url) {
      e.mesh.visible = !!e.material.map;
      return;
    }
    clearTimeout(e.later);
    const wait = e.at + ROBOT_MAP_MS - performance.now();
    if (wait > 0) {
      e.later = window.setTimeout(() => this.setRobotMap(key, map), wait);
      return;
    }
    e.url = map.url;
    e.at = performance.now();
    new THREE.TextureLoader().load(
      map.url,
      (texture) => {
        const img = texture.image as { width: number; height: number };
        if (e.url !== map.url || this.robotMaps.get(key) !== e || img.width !== map.size[0] || img.height !== map.size[1]) {
          texture.dispose();
          if (this.robotMaps.get(key) === e && e.url === map.url) e.mesh.visible = false;
          this.onChange?.();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        e.material.map?.dispose();
        e.material.map = texture;
        e.material.needsUpdate = true;
        e.mesh.visible = true;
        this.onChange?.();
      },
      undefined,
      () => undefined,
    );
  }

  /** For tests: the robots whose map picture shows on their floor. */
  robotMapsShown(): string[] {
    return [...this.robotMaps.entries()].filter(([, m]) => m.mesh.visible && !!m.material.map).map(([k]) => k);
  }

  /** Where a robot is (null: unknown, hidden) and its status colour. */
  /** Where a robot is and its status colour; `unsure`: its last known spot, faded. */
  private people = new Map<string, THREE.Group>();

  /**
   * People where they are: a simple figure in their colour on a level (null: not shown).
   * Figures are not part of a level's build, so they follow its lift and fade by hand.
   */
  setPeople(list: { key: string; levelId: string; at: Vec2; color: string; pet?: boolean }[]) {
    const keep = new Set(list.map((p) => p.key));
    for (const [key, g] of this.people) {
      if (keep.has(key)) continue;
      g.parent?.remove(g);
      g.traverse((o) => o instanceof THREE.Mesh && (o.geometry.dispose(), (o.material as THREE.Material).dispose()));
      this.people.delete(key);
    }
    for (const p of list) {
      const level = this.levels[this.levelIds.indexOf(p.levelId)];
      if (!level || !this.shows(this.levelIds.indexOf(p.levelId), p.at)) continue;
      let g = this.people.get(p.key);
      if (!g) {
        g = new THREE.Group();
        const m = new THREE.MeshLambertMaterial({ color: p.color });
        if (p.pet) {
          // a pet: a long body on four legs, a head and a tail
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 4, 10), m);
          body.rotation.z = Math.PI / 2;
          body.position.y = 0.3;
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), m);
          head.position.set(0.28, 0.42, 0);
          const parts: THREE.Mesh[] = [body, head];
          for (const [x, z] of [[0.15, 0.06], [0.15, -0.06], [-0.15, 0.06], [-0.15, -0.06]]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6), m);
            leg.position.set(x, 0.11, z);
            parts.push(leg);
          }
          const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.18, 6), m);
          tail.position.set(-0.3, 0.38, 0);
          tail.rotation.z = -0.8;
          parts.push(tail);
          for (const x of parts) x.castShadow = true;
          g.add(...parts);
          g.userData.pet = true;
        } else {
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.9, 4, 12), m);
          body.position.y = 0.62;
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
          head.position.y = 1.4;
          for (const x of [body, head]) x.castShadow = true;
          g.add(body, head);
        }
        g.userData.person = p.key;
        this.people.set(p.key, g);
      }
      (g.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>).material.color.set(p.color);
      if (g.parent !== level.group) level.group.add(g);
      g.position.set(p.at[0], this.floorAt(p.levelId, p.at), p.at[1]);
    }
    this.draw();
  }

  /** For tests and labels: who is drawn where. */
  peopleState() {
    return [...this.people].map(([key, g]) => ({ key, pet: !!g.userData.pet, level: this.levelIds[this.levels.findIndex((l) => l.group === g.parent)], at: [g.position.x, g.position.z] }));
  }

  setRobotState(key: string, at: Vec2 | null, color: string, unsure = false) {
    const r = this.robots.get(key);
    if (!r) return;
    const was = r.body.visible;
    r.body.visible = !!at && this.shows(r.levelIndex, at);
    if (at) {
      // a new reading near the last: drive there at a robot's pace (about 0.3 m/s); far, or just seen: jump
      const from: Vec2 = [r.body.position.x, r.body.position.z];
      const d = Math.hypot(at[0] - from[0], at[1] - from[1]);
      if (was && r.seen && d > 0.02 && d < 4) r.glide = { from, to: at, start: performance.now(), ms: Math.min(4000, Math.max(300, (d / 0.3) * 1000)) };
      else {
        r.glide = undefined;
        const lv = this.model?.levels[r.levelIndex];
        r.body.position.set(at[0], lv ? this.groundY(lv, at) : 0, at[1]);
      }
      r.seen = true;
    } else r.glide = undefined;
    r.ring.color.set(color);
    r.body.userData.unsure = unsure;
    r.body.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of [o.material].flat() as THREE.Material[]) {
        // the level's fade multiplies this base opacity; keep the part's own
        const own = (m.userData.ownOpacity ??= m.userData.baseOpacity ?? m.opacity) as number;
        const ownTransparent = (m.userData.ownTransparent ??= m.userData.baseTransparent ?? m.transparent) as boolean;
        m.userData.baseOpacity = own * (unsure ? 0.4 : 1);
        m.userData.baseTransparent = unsure || ownTransparent;
      }
    });
    const level = this.levels[r.levelIndex];
    if (level) this.applyLevel(level);
  }

  /** Screen position of a robot, or null when it isn't shown. */
  projectRobot(key: string): { x: number; y: number } | null {
    const r = this.robots.get(key);
    if (!r || !r.body.visible || !this.pointVisible({ levelIndex: r.levelIndex }) || !this.sectionKeeps(r.levelIndex, [r.body.position.x, r.body.position.z])) return null;
    const v = this.levels[r.levelIndex].group.localToWorld(r.body.position.clone().setY(r.body.position.y + 0.3)).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.width, y: ((1 - v.y) / 2) * this.size.height };
  }

  /** For tests: where each robot is drawn. */
  robotState() {
    // at: where it was reported; drawn: where it is on its way there
    return [...this.robots.entries()].map(([key, r]) => ({ key, visible: r.body.visible, at: r.glide ? [...r.glide.to] : [r.body.position.x, r.body.position.z], drawn: [r.body.position.x, r.body.position.z], color: `#${r.ring.color.getHexString()}`, unsure: !!r.body.userData.unsure }));
  }

  /** Power per item (W towards what it is connected to); flows below a few watts stand still. */
  setFlows(watts: Record<string, number | null>) {
    for (const f of this.flows) f.watts = watts[f.key] ?? 0;
  }

  /** Whether anything is flowing (the card animates only then). */
  get flowing() {
    return this.flows.some((f) => Math.abs(f.watts) >= MIN_FLOW_WATTS);
  }

  /** For tests: the energy overlay's state. */
  energyState() {
    return { items: this.energyPoints.size, flows: this.flows.map((f) => ({ key: f.key, to: f.to, watts: f.watts, visible: f.line.visible, dots: f.dots.visible, run: f.run })) };
  }

  /** Moves the flow lines with their levels and the dots along them. */
  private updateFlows(now: number) {
    const dt = Math.max(0, now - this.lastFlow) / 1000;
    this.lastFlow = now;
    for (const f of this.flows) {
      const hub = this.energyPoints.get(f.to);
      const from = this.energyPoints.get(f.key);
      const shown = !!hub && !!from && this.pointVisible(from) && this.pointVisible(hub);
      f.line.visible = shown;
      f.dots.visible = shown && Math.abs(f.watts) >= MIN_FLOW_WATTS;
      if (!shown || !hub || !from) continue;
      // the route follows its levels as they lift and fade (rebuilt only when it moved)
      const world = f.route.flatMap((p) => this.levels[p.levelIndex].group.localToWorld(p.local.clone()).toArray());
      const placed = world.map((v) => v.toFixed(3)).join(",");
      if (placed !== f.placed) {
        f.placed = placed;
        f.geometry.setPositions(world);
        f.line.computeLineDistances();
      }
      if (!f.dots.visible) continue;
      // pulses run towards `to` when positive; faster with more power
      const speed = Math.min(4, 0.6 + Math.abs(f.watts) / 800); // m/s
      f.run += visibleStep(speed * dt, DASH + GAP) * (f.watts > 0 ? 1 : -1);
      f.pulse.dashOffset = f.glow.dashOffset = -f.run % (DASH + GAP);
    }
  }

  private pointVisible(p: { levelIndex: number; onRoof?: boolean }) {
    const l = this.levels[p.levelIndex];
    if (!l || !l.group.visible || l.opacity * l.hoverOpacity < 0.5) return false;
    // solar panels show with the roof only (the overview)
    return !p.onRoof || !!this.roof?.visible;
  }

  /** Solar panels on one side of the roof: dark panels in rows, with a light frame. */
  private solarPanels(side: string): { group: THREE.Group; centre: THREE.Vector3; field: SolarField } | null {
    const info = this.roofInfo;
    if (!info || !this.roof) return null;
    const { level, shape } = info;
    const { min, max } = bbox(level.outer);
    const o = shape.overhang;
    const t = Math.tan((shape.pitch * Math.PI) / 180);
    const eastWest = shape.ridge === "east_west";
    const sides = eastWest ? ["south", "north"] : ["west", "east"];
    const s = sides.includes(side) ? side : sides[0];
    const [u0, u1] = eastWest ? [min[1], max[1]] : [min[0], max[0]];
    const [r0, r1] = eastWest ? [min[0], max[0]] : [min[1], max[1]];
    const half = (u1 - u0) / 2;
    const base = level.height;
    // eave and ridge across the slope (u) and their heights
    const far = s === "south" || s === "east";
    const eaveU = far ? u1 + o : u0 - o;
    const ridgeU = u0 + half;
    const eaveH = base - o * t;
    const ridgeH = base + half * t;
    const plan = (r: number, u: number): [number, number] => (eastWest ? [r, u] : [u, r]);
    const point = (r: number, k: number) => {
      // k: 0 at the eave, 1 at the ridge; slightly above the tiles
      const u = eaveU + (ridgeU - eaveU) * k;
      const h = eaveH + (ridgeH - eaveH) * k + 0.06;
      const [x, y] = plan(r, u);
      return new THREE.Vector3(x, h, y);
    };
    const group = new THREE.Group();
    group.visible = this.roof.visible;
    const panel = new THREE.MeshLambertMaterial({ color: COLORS.panel, side: THREE.DoubleSide });
    this.levels[this.levels.length - 1].materials.add(panel);
    const along = r1 - r0;
    const cols = Math.max(1, Math.floor((along - 0.6) / 1.05));
    const rows = 3;
    const r = (i: number) => r0 + (along - cols * 1.05) / 2 + i * 1.05;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const k0 = 0.12 + (row * 0.78) / rows;
        const k1 = k0 + 0.78 / rows - 0.03;
        const quad = [point(r(col), k0), point(r(col) + 1, k0), point(r(col) + 1, k1), point(r(col), k1)];
        const geo = new THREE.BufferGeometry().setFromPoints([quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]);
        geo.computeVertexNormals();
        group.add(this.mesh(geo, panel, false));
        const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(quad), new THREE.LineBasicMaterial({ color: COLORS.panelFrame }));
        group.add(outline);
      }
    group.userData.outdoor = true;
    group.traverse((x) => (x.userData.outdoor = true));
    // the panels show and hide with the roof
    this.roof.add(group);
    return {
      group,
      centre: point(r0 + along / 2, 0.5),
      field: {
        ends: [r(0), r(cols - 1) + 1],
        at: (rr: number, k: number) => point(Math.max(r0 - o, Math.min(r1 + o, rr)), k),
        rOf: ([x, y]: Vec2) => (eastWest ? x : y),
      },
    };
  }

  /**
   * A piece of furniture from a few boxes: centred on its spot, its back to the north
   * before turning (clockwise, seen from above).
   */
  private furniture(f: Level["rooms"][number]["furniture"][number], ceiling: number, outdoors = false): THREE.Group {
    // one material per colour and level (they fade with the level); outside their own, snow settles on them
    const m = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => {
      const key = `${color}${extra.opacity ?? ""}${outdoors ? "/out" : ""}`;
      let mat = this.furnitureMaterials.get(key);
      if (!mat) {
        mat = this.lambert(color, extra);
        if (outdoors) this.snowy(mat);
        this.furnitureMaterials.set(key, mat);
      }
      return mat;
    };
    const g = simplePiece({ ...f, shape: pieceShape(f) }, m, (geometry, material) => this.mesh(geometry, material));
    // wall pieces hang at their height; ceiling pieces hang from the ceiling of their level
    g.position.set(f.at[0], f.elevation ?? Math.max(0, ceiling - f.height), f.at[1]);
    g.rotation.y = -(f.rotation * Math.PI) / 180;
    // mirrored in its own frame, before turning
    if (f.mirror) g.scale.x = -1;
    g.traverse((o) => (o.userData.outdoor = true)); // not a tap target for rooms: taps go to the room
    // (left out of a 3D print: see stl.ts)
    g.userData.furniturePiece = true;
    if (f.entity) {
      g.userData.entity = f.entity;
      this.linked.push(g);
    }
    if (f.info) {
      g.userData.info = f.info;
      g.userData.kind = f.type;
      this.described.push(g);
    }
    const condition = conditionKey(f);
    if (condition) {
      g.userData.visibleWhen = condition;
      g.visible = this.showConditional || (this.shownWhen.get(condition) ?? false);
      this.conditional.push(g);
    }
    if (this.view.furniture === "detailed" && detailFor(f)) this.detail(g, f, outdoors);
    return g;
  }

  /** Swaps a piece's simple shapes for the detailed model once it has loaded. */
  private detail(g: THREE.Group, f: Level["rooms"][number]["furniture"][number], outdoors = false) {
    const generation = this.generation;
    const materials = this.building!;
    // a piece outside has its own copies of the shared materials: snow settles on those only
    const converted = outdoors ? this.modelMaterialsOutside : this.modelMaterials;
    const convert = (source: THREE.Material) => {
      let m = converted.get(source);
      if (!m) {
        const s = source as THREE.MeshStandardMaterial;
        m = new THREE.MeshLambertMaterial({ color: modelColor(source), map: s.map ?? null, transparent: s.transparent, opacity: s.opacity, alphaTest: s.alphaTest, alphaToCoverage: s.alphaToCoverage, side: s.side, emissive: s.emissive ?? 0x000000, emissiveMap: s.emissiveMap ?? null, emissiveIntensity: s.emissiveIntensity ?? 1, visible: s.visible });
        if (source.userData.glow) m.userData.glow = true;
        if (source.userData.part) m.userData.part = source.userData.part;
        // outside, snow settles on it (on leaf cards along their clump's normals)
        if (outdoors) this.snowy(m, s.alphaTest > 0);
        // furniture: its own shade in the white and blueprint looks
        m.userData.piece = true;
        converted.set(source, m);
        materials.add(m);
        this.themeMaterial(m);
        // join the level's fading and hover tint as they are now
        const level = this.levels.find((l) => l.materials === materials);
        if (level) {
          level.tintable.push(m);
          m.emissive.copy(level.tintable[0].emissive);
        }
      }
      return m;
    };
    const how = detailFor(f)!;
    // built-in pieces are drawn in code (their module loads with the first one)
    const done = Promise.all(["kind" in how ? import("./modern") : "piece" in how ? import("./pieces") : null, "file" in how ? loadModel(how.file) : null]).then(([mod, model]) => {
      if (generation !== this.generation) return;
      let piece: THREE.Group | null = null;
      if (mod && "piece" in how) {
        // the house's own piece, from its shapes
        const def = this.housePieces.find((p) => p.id === how.piece);
        piece = def ? (mod as typeof import("./pieces")).buildPiece(def, f.size, f.height, f.finish) : null;
        piece?.traverse((o) => {
          if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
        });
      } else if (mod && "kind" in how) {
        // the same piece again (a row of chairs, kitchen units): built once, the copies share its geometry
        // a broadleaf tree that follows the date: as it is today (blossom, leaves, autumn colours, bare)
        const kind = resolveKind(how.kind, f.options ?? {});
        const options =
          (kind.id === "tree_deciduous" || kind.id === "shrub" || kind.id === "flower_bed" || kind.id === "hedge_trimmed" || kind.id === "hedge_leafy" || (kind.id === "tree_conifer" && kind.options.species === "larch")) && (kind.options.season ?? "auto") === "auto" && f.finish !== "autumn"
            ? { ...kind.options, season: treeStage(kind.options.species ?? ({ shrub: "cherry_laurel", flower_bed: "mixed", hedge_trimmed: "privet", hedge_leafy: "cherry_laurel" } as Record<string, string>)[kind.id] ?? "oak", this.calendar.now, this.calendar.south) }
            : f.options;
        // (a pond, a pool, a bed or a path of its own shape, a stream along its line: built for it)
        const shape = pieceShape(f);
        const key = JSON.stringify([how.kind, f.size, f.height, f.finish, f.accent, options, shape]);
        if (!this.modernBuilt.has(key)) this.modernBuilt.set(key, (mod as typeof import("./modern")).buildModern(how.kind, f.size, f.height, f.finish, f.accent, options, shape));
        piece = this.modernBuilt.get(key)?.clone() ?? null;
        piece?.traverse((o) => {
          if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material);
        });
      } else if (model) piece = fitModel(model, f.size, f.height, convert);
      if (!piece) return; // keep the simple shapes
      for (const child of [...g.children]) {
        g.remove(child);
        child.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      }
      piece.traverse((o) => (o.userData.outdoor = true));
      piece.userData.detailed = true;
      if (f.entity?.startsWith("light.")) this.linkGlow(f.entity, piece, materials);
      else if (f.entity) this.linkDevice(f.entity, piece, materials);
      // its own picture (a picture frame's) wins over a linked image entity's
      if (f.picture) this.ownPicture(piece, f.picture, materials);
      g.add(piece);
      if (g.userData.drape) g.userData.drape(piece);
      // a faded tree's new model fades too (checked again on the next frame)
      if (g.userData.faded) this.refreshOccluders();
      const level = this.levels.find((l) => l.materials === materials);
      if (level) this.applyLevel(level);
      this.onChange?.();
    });
    this.pendingModels.push(done);
  }

  /** Resolves when every detailed piece asked for so far has loaded (or failed). */
  async modelsReady() {
    await Promise.all(this.pendingModels);
  }

  /** The house as a three.js object (for exporting it). */
  get object(): THREE.Object3D {
    return this.root;
  }

  // ----- sections -----

  /**
   * Cuts the house along a section's line: what lies before it (seen looking `look`) goes,
   * and the camera turns to look at the cut from a little above. Cut walls and slabs show
   * dark faces where they are cut. Null: the whole house again.
   */
  setSection(s: Section | null, animate = true): Promise<void> {
    this.section = s;
    this.sectionRun++;
    // the line picks, per stretch across and floor, the room it passes through: shown whole
    // from its front. three.js clips to what all planes keep (one convex piece), so each
    // stretch of each floor is drawn on its own, into the same picture; with a depth, what
    // lies beyond it after them, faded
    const strips = s ? sectionStrips(s) : [];
    const plane = (n: Vec2, c: number) => new THREE.Plane(new THREE.Vector3(n[0], 0, n[1]), c);
    // (a millimetre of overlap: no seam between stretches)
    const bounds = (st: Strip) => [...(st.from > -Infinity ? [plane(st.axis, -st.from + 0.001)] : []), ...(st.to < Infinity ? [plane([-st.axis[0], -st.axis[1]], st.to + 0.001)] : [])];
    const rooms = this.levels.map((_, i) => (this.model?.levels[i]?.rooms ?? []).filter((r) => r.kind !== "void"));
    this.sectionColumns = s ? this.levels.map((_, i) => sectionColumns(s, rooms[i], this.cutSources[i]?.walls ?? [])) : [];
    this.sectionPlan = s ? { strips, rooms } : null;
    // every draw with four planes (those not needed keep everything): three.js builds each
    // material's shader anew for each number of planes, which takes seconds on a slow device
    const four = (planes: THREE.Plane[]) => [...planes, ...Array.from({ length: 4 - planes.length }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6))];
    this.sectionPasses = this.sectionColumns.map((cols) =>
      cols.map((c) => {
        const st = strips[c.strip];
        return four([...bounds(c), plane(c.n, c.c), ...(s!.depth !== undefined ? [plane([-st.n[0], -st.n[1]], s!.depth - st.c)] : [])]);
      }),
    );
    this.sectionGhost = s && s.depth !== undefined ? strips.map((st) => four([...bounds(st), plane(st.n, st.c - s.depth!)])) : [];
    this.sectionRoomsShown = new Set(s ? this.sectionColumns.flatMap((cols, i) => cols.filter((c) => c.room).map((c) => `${this.levelIds[i]}/${c.room}`)) : []);
    // (shadows from floors drawn one at a time would be wrong: a section has none)
    this.sun.castShadow = !s && !this.view.plan && this.quality !== "low";
    // a plan's section is drawn like the plan: flat, straight from the side, what is cut
    // solid in the plan's wall colour, what lies behind seen face on
    const flat = !!s && this.view.plan;
    this.capCuts(!!s, flat);
    this.faceWalls(flat);
    this.drawCutFaces(s, flat);
    this.drawSectionMarks(s, flat);
    this.sectionFurniture(s);
    // a section stacks the floors as they really are (no gaps between them), framed so
    const lifts = this.levels.map((_, i) => (s && !this.view.sideBySide ? -i * this.view.explode : 0));
    const from = { lifts: this.levels.map((l) => l.lift), box: this.box.clone(), fit: this.fit };
    const box = this.boxFor(null, lifts);
    const settle = (e: number) => {
      this.levels.forEach((l, i) => {
        l.lift = from.lifts[i] + (lifts[i] - from.lifts[i]) * e;
        this.applyLevel(l);
      });
      this.box.min.lerpVectors(from.box.min, box.min, e);
      this.box.max.lerpVectors(from.box.max, box.max, e);
      // (a section stands in the middle; leaving one, the focus or the next picture finds its place)
      if (s) this.fit = mixFit(from.fit, UNMOVED, e);
    };
    // the camera on the near side, looking across the cut (none: where it is)
    const azimuth = s ? { south: 0, west: 90, north: 180, east: 270 }[s.look] : this.orientation.azimuth;
    const elevation = flat ? 0 : s ? SECTION_ELEVATION : this.orientation.elevation;
    if (flat) this.orientation = { ...this.orientation, fov: FOV.isometric };
    if (!animate || matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      settle(1);
      this.orientation = { ...this.orientation, azimuth, elevation };
      this.draw();
      return Promise.resolve();
    }
    return this.turnTo(azimuth, elevation, settle);
  }

  /** Where a room's label goes while a section is shown: in the part of it that stays (null: none does). */
  sectionLabelPoint(levelId: string, roomId: string, poly: Vec2[]): Vec2 | null {
    // in the room's widest stretch (the rest of it may stand behind other rooms)
    const cols = (this.sectionColumns[this.levelIds.indexOf(levelId)] ?? []).filter((c) => c.room === roomId);
    if (!cols.length) return null;
    const c = cols.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    let part = poly;
    if (c.from > -Infinity) part = clipHalfPlane(part, c.axis, -c.from);
    if (c.to < Infinity) part = clipHalfPlane(part, [-c.axis[0], -c.axis[1]], c.to);
    return part.length ? labelPoint(part) : labelPoint(poly);
  }

  /** The section shown, if any. */
  get sectionShown(): Section | null {
    return this.section;
  }

  /** Back faces of the house's own (closed) pieces drawn dark: the cut faces of walls and slabs (flat: in the plan's wall colour). */
  private capCuts(on: boolean, flat = false) {
    // (written after the colour space: the colour's own sRGB values)
    const plan = new THREE.Color(COLORS.planWall).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    const color = flat ? `${plan.r.toFixed(4)}, ${plan.g.toFixed(4)}, ${plan.b.toFixed(4)}` : CUT_COLOR;
    for (const l of this.levels)
      for (const m of l.materials) {
        if (!(m instanceof THREE.MeshLambertMaterial) || m.transparent) continue;
        if (on && (m.side === THREE.FrontSide || (m.userData.capped && m.userData.cutColor !== color))) {
          m.side = THREE.DoubleSide;
          m.userData.capped = true;
          m.userData.cutColor = color;
          m.onBeforeCompile = (shader) => {
            readsLampReach(shader);
            shader.fragmentShader = shader.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor = vec4(${color}, 1.0);`);
          };
          m.customProgramCacheKey = () => `section-cut-${color}`;
          m.needsUpdate = true;
        } else if (!on && m.userData.capped) {
          m.side = THREE.FrontSide;
          delete m.userData.capped;
          delete m.userData.cutColor;
          m.onBeforeCompile = readsLampReach;
          m.customProgramCacheKey = () => "";
          m.needsUpdate = true;
        }
      }
  }

  /** How far across the view a part of a floor reaches (kept until the house or section changes). */
  private acrossSpan(o: THREE.Object3D): [number, number] {
    const key = `${this.sectionRun}`;
    const cached = o.userData.acrossSpan as { key: string; span: [number, number] } | undefined;
    if (cached?.key === key) return cached.span;
    const axis = acrossAxis(this.section!.look);
    const box = new THREE.Box3().setFromObject(o);
    // (nothing to measure, a light say: always there)
    const span: [number, number] = box.isEmpty() ? [-Infinity, Infinity] : [Math.min(box.min.x * axis[0] + box.min.z * axis[1], box.max.x * axis[0] + box.max.z * axis[1]), Math.max(box.min.x * axis[0] + box.min.z * axis[1], box.max.x * axis[0] + box.max.z * axis[1])];
    o.userData.acrossSpan = { key, span };
    return span;
  }

  /**
   * The faces a section cuts through walls and slabs, solid (flat: in the plan's wall
   * colour). Seen straight from the side a hollow wall shows no inside of its own.
   */
  private drawCutFaces(s: Section | null, flat: boolean) {
    for (const m of this.cutFaces) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.cutFaces = [];
    if (!s) return;
    this.levels.forEach((l, i) => {
      const faces = this.cutSources[i] ? stripFaces(this.sectionColumns[i] ?? [], this.cutSources[i]) : [];
      if (!faces.length) return;
      const pos: number[] = [];
      for (const f of faces) {
        const q = [
          [f.a[0], f.y0, f.a[1]],
          [f.b[0], f.y0, f.b[1]],
          [f.b[0], f.y1, f.b[1]],
          [f.a[0], f.y1, f.a[1]],
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: flat ? COLORS.planWall : CUT_FACE, side: THREE.DoubleSide }));
      mesh.userData.cutFace = true;
      l.group.add(mesh);
      this.cutFaces.push(mesh);
    });
  }

  /**
   * The doors and windows a section's drawing would not show: in a removed front wall an
   * outline where it is (dashed), in a side wall (seen edge on) a sign in the wall; both in
   * the colours of their state, and tappable (their own targets stay).
   */
  private drawSectionMarks(s: Section | null, flat: boolean) {
    for (const o of this.sectionMarkObjects) {
      o.removeFromParent();
      if (o instanceof THREE.Mesh || o instanceof LineSegments2) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    }
    this.sectionMarkObjects = [];
    this.sectionMarks.clear();
    this.planLines = this.planLines.filter((l) => !l.userData.sectionMark);
    if (!s) return;
    this.levels.forEach((l, i) => {
      const rooms = (this.model?.levels[i]?.rooms ?? []).filter((r) => r.kind !== "void");
      for (const mark of sectionOpenings(s.look, this.sectionColumns[i] ?? [], rooms, this.sectionWalls[i] ?? [])) {
        const [a, b] = [mark.a, mark.b];
        const pts = [a[0], mark.y0, a[1], b[0], mark.y0, b[1], b[0], mark.y0, b[1], b[0], mark.y1, b[1], b[0], mark.y1, b[1], a[0], mark.y1, a[1], a[0], mark.y1, a[1], a[0], mark.y0, a[1]];
        // (over the faces the section cuts: a side wall's is right where its sign goes)
        const material = new LineMaterial({ linewidth: mark.kind === "side" ? 2 : 1.6, transparent: true, depthTest: false, dashed: mark.kind === "front", dashSize: 0.12, gapSize: 0.07 });
        material.resolution.set(this.size.width, this.size.height);
        material.userData.flat = flat;
        const line = new LineSegments2(new LineSegmentsGeometry().setPositions(pts), material);
        line.computeLineDistances();
        line.userData.sectionMark = true;
        line.raycast = () => {};
        line.renderOrder = 22;
        l.group.add(line);
        this.planLines.push(line);
        this.sectionMarkObjects.push(line);
        const list = this.sectionMarks.get(mark.opening) ?? [];
        list.push(material);
        this.sectionMarks.set(mark.opening, list);
        // a side window: glass between its lines
        if (mark.kind === "side") {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.Float32BufferAttribute([a[0], mark.y0, a[1], b[0], mark.y0, b[1], b[0], mark.y1, b[1], a[0], mark.y0, a[1], b[0], mark.y1, b[1], a[0], mark.y1, a[1]], 3));
          const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COLORS.glass, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
          fill.raycast = () => {};
          fill.renderOrder = 21;
          l.group.add(fill);
          this.sectionMarkObjects.push(fill);
        }
        const state = this.openingLines.get(mark.opening);
        this.themeSectionMark(material, !!state?.open, !!state?.tilted);
      }
    });
  }

  /**
   * The furniture of the rooms a section shows: whole and uncut, except what stands against
   * (or hangs on) the removed front wall, which would hide the room: an outline on the cut,
   * tappable where it is. What stands where another room is shown is left out.
   */
  private sectionFurniture(s: Section | null) {
    for (const p of this.sectionHidden) {
      p.visible = true;
      delete p.userData.sectionOutline;
    }
    this.sectionHidden = [];
    if (!s) return;
    const d = LOOK[s.look];
    this.levels.forEach((l, i) => {
      const cols = this.sectionColumns[i] ?? [];
      l.group.updateMatrixWorld(true);
      const toLevel = l.group.matrixWorld.clone().invert();
      for (const piece of l.group.children) {
        const room = piece.userData.sectionRoom as string | undefined;
        if (!room || !piece.visible) continue;
        const box = new THREE.Box3().setFromObject(piece).applyMatrix4(toLevel);
        if (box.isEmpty()) continue;
        const fate = pieceInSection(cols, room, { min: [box.min.x, box.min.z], max: [box.max.x, box.max.z] });
        if (fate === "shown") continue;
        piece.visible = false;
        this.sectionHidden.push(piece);
        if (fate === "hidden") continue;
        piece.userData.sectionOutline = true;
        // its edges, laid onto the cut (seen straight on, where they are)
        const centre = box.getCenter(new THREE.Vector3());
        const col = cols.find((c) => {
          const u = centre.x * c.axis[0] + centre.z * c.axis[1];
          return u >= c.from && u <= c.to;
        })!;
        const nd = col.n[0] * d[0] + col.n[1] * d[1];
        const onCut = (v: THREE.Vector3) => {
          const t = (0.004 - (col.n[0] * v.x + col.n[1] * v.z + col.c)) / nd;
          return v.set(v.x + d[0] * t, v.y, v.z + d[1] * t);
        };
        const pts: number[] = [];
        const meshes: THREE.Mesh[] = [];
        piece.traverse((o) => {
          if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o.material as THREE.Material).transparent) meshes.push(o);
        });
        const heavy = meshes.reduce((n, m) => n + (m.geometry.getAttribute("position")?.count ?? 0), 0) > 20000 || meshes.length === 0;
        if (heavy) {
          // a detailed model or a plant: its box's outline
          const [a, b] = [new THREE.Vector3(box.min.x, 0, box.min.z), new THREE.Vector3(box.max.x, 0, box.max.z)];
          const q = [
            [a.x, box.min.y, a.z],
            [b.x, box.min.y, b.z],
            [b.x, box.max.y, b.z],
            [a.x, box.max.y, a.z],
          ].map(([x, y, z]) => onCut(new THREE.Vector3(x, y, z)));
          for (let k = 0; k < 4; k++) pts.push(...q[k].toArray(), ...q[(k + 1) % 4].toArray());
        } else {
          for (const m of meshes) {
            const edges = new THREE.EdgesGeometry(m.geometry, 35);
            const at = edges.getAttribute("position");
            const toHere = toLevel.clone().multiply(m.matrixWorld);
            const v = new THREE.Vector3();
            for (let k = 0; k < at.count; k++) pts.push(...onCut(v.fromBufferAttribute(at, k).applyMatrix4(toHere)).toArray());
            edges.dispose();
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.look === "blueprint" ? BLUEPRINT.glass : COLORS.planWall, transparent: true, opacity: 0.7, depthTest: false }));
        lines.renderOrder = 20;
        lines.raycast = () => {};
        l.group.add(lines);
        this.sectionMarkObjects.push(lines);
      }
    });
  }

  /** For tests: a section's marks of doors and windows, where they are on screen and their colour. */
  sectionMarkList() {
    return this.sectionMarkObjects
      .filter((o): o is LineSegments2 => o instanceof LineSegments2)
      .map((line) => {
        const id = [...this.sectionMarks].find(([, ms]) => ms.includes(line.material))?.[0];
        const box = new THREE.Box3().setFromObject(line);
        const v = box.getCenter(new THREE.Vector3()).project(this.camera);
        return { opening: id, kind: line.material.dashed ? "front" : "side", x: ((v.x + 1) / 2) * this.size.width, y: ((1 - v.y) / 2) * this.size.height, color: `#${line.material.color.getHexString()}` };
      });
  }

  /** A section's mark of a door or window: dark on the light walls it is drawn over, in the state's colour when open. */
  private themeSectionMark(m: LineMaterial, open: boolean, tilted: boolean) {
    m.color.set(open ? (tilted ? COLORS.glassTilted : COLORS.glassOpen) : this.look === "blueprint" ? BLUEPRINT.glass : COLORS.planWall);
    m.opacity = open ? 1 : 0.85;
  }

  /** A plan's walls light while its section is seen from the side (their faces are what one sees), dark again after. */
  private faceWalls(on: boolean) {
    for (const l of this.levels) for (const m of l.materials) if (m.userData.planWall && m instanceof THREE.MeshLambertMaterial) m.color.set(on ? COLORS.wall : COLORS.planWall);
  }

  /** For tests: whether the roof is drawn. */
  roofVisible() {
    return !!this.roof?.visible;
  }

  /** For tests: whether a lamp is drawn lit. */
  lampState(entity: string) {
    const l = this.lamps.get(entity);
    return l ? { count: l.length, on: l.some((x) => x.visible), effect: this.lampEffects.has(entity), glow: l.find((x) => x.visible)?.material.color.getHexString() ?? null } : null;
  }

  /** Awning position: 1 fully extended, 0 retracted, null unknown (drawn retracted). */
  /** How far an awning is out (0…1), as its cover reports it (a moving awning reports as it goes). */
  setAwning(levelId: string, roomId: string, open: number | null) {
    const m = this.awnings.get(`${levelId}/${roomId}`);
    if (!m) return;
    const k = Math.min(1, Math.max(0, open ?? 0));
    m.visible = k > 0.01;
    m.scale.z = Math.max(0.001, k);
  }

  /** For tests: how far an awning is drawn extended (0..1), or null without one. */
  awningState(levelId: string, roomId: string) {
    const m = this.awnings.get(`${levelId}/${roomId}`);
    return m ? (m.visible ? m.scale.z : 0) : null;
  }

  /** An outside venetian blind's slats: `tilt` 0 (shut) … 1 (level); null: level. */
  setCoverTilt(openingId: string, tilt: number | null) {
    const c = this.covers.get(openingId);
    if (!c?.slats) return;
    c.tilt = tilt === null ? 1 : Math.min(1, Math.max(0, tilt));
    for (const s of c.slats) s.rotation.x = (1 - c.tilt) * THREE.MathUtils.degToRad(75);
  }

  /** Cover position for an opening: 1 fully open, 0 closed, null unknown. */
  setCover(openingId: string, open: number | null) {
    const c = this.covers.get(openingId);
    if (!c) return;
    c.strip.material.color.copy(new THREE.Color(COLORS.stripClosed).lerp(new THREE.Color(COLORS.stripOpen), open ?? 0));
    // unknown: a shutter is drawn open, a garage door closed
    this.lightMoved();
    c.closed = open === null ? (c.byContact !== undefined ? 1 : 0) : Math.min(1, Math.max(0, 1 - open));
    if (c.shutter) {
      c.shutter.mesh.scale.y = Math.max(0.001, c.closed * c.shutter.height);
      c.shutter.mesh.position.y = c.shutter.top - (c.closed * c.shutter.height) / 2;
    }
    this.applyCuts();
  }

  /** For tests: a door's or window's outlines and marks (count, colour), its see-through outline, its tap target. */
  openingLook(openingId: string) {
    const e = this.openingLines.get(openingId);
    const hit = this.linked.find((o) => o.userData.opening === openingId);
    const glass = this.glasses.get(openingId);
    return { marks: e?.marks.length ?? 0, color: e?.marks[0] ? `#${e.marks[0].color.getHexString()}` : null, glass: glass ? `#${glass.color.getHexString()}` : null, xray: !!e?.xray?.visible, open: !!e?.open, entity: (hit?.userData.entity as string | undefined) ?? null };
  }

  /** For tests and debugging: how a cover is currently drawn. */
  coverState(openingId: string) {
    const c = this.covers.get(openingId);
    if (!c) return null;
    return {
      shutterVisible: !!c.shutter?.mesh.visible,
      slats: c.slats?.filter((s) => s.visible).length ?? null,
      tilt: c.tilt ?? null,
      shutterHeight: c.shutter ? c.closed * c.shutter.height : 0,
      stripVisible: c.strip.mesh.visible,
      stripColor: c.strip.material.color.getHexString(),
    };
  }

  /**
   * Window contact: open windows get orange glass, tilted ones paler. `way`: tilted (in at the
   * top), fully open (a turn-and-tilt window swung open), how far (a motorised window).
   */
  setContact(openingId: string, open: boolean, way: { tilted?: boolean; fully?: boolean; amount?: number } = {}) {
    this.glasses.get(openingId)?.color.set(open ? (way.tilted ? COLORS.glassTilted : COLORS.glassOpen) : COLORS.glass);
    for (const m of this.sectionMarks.get(openingId) ?? []) this.themeSectionMark(m, open, open && !!way.tilted);
    const lines = this.openingLines.get(openingId);
    if (lines) {
      lines.open = open;
      lines.tilted = open && !!way.tilted;
      for (const m of lines.marks) this.themeOpeningMark(m, open, lines.tilted);
      if (lines.xray) {
        lines.xray.visible = open;
        (lines.xray.material as LineMaterial).color.set(lines.tilted ? COLORS.glassTilted : COLORS.glassOpen);
      }
    }
    if (this.covers.get(openingId)?.byContact) this.setCover(openingId, open ? 1 : 0);
    const amount = Math.max(0, Math.min(1, way.amount ?? 1));
    for (const l of this.leaves.get(openingId) ?? []) {
      // tilted: in at the top; fully open: a turn-and-tilt window swings (others open their own way)
      l.target = !open ? 0 : l.how === "tilt" && way.fully && !way.tilted ? -amount : amount;
      // the first state after drawing is shown at once, not animated
      if (!l.shown) {
        l.now = l.target;
        l.shown = true;
        this.placeLeaf(l);
        this.lightMoved();
      }
    }
  }

  /** Hides the upper parts of outer walls facing a low camera (or as `cutWalls` says); shows strips instead of shutters there. */
  private applyCuts() {
    const az = THREE.MathUtils.degToRad(this.orientation.azimuth);
    const toCamera: Vec2 = [Math.sin(az), -Math.cos(az)];
    // (a plan and a section have their own way with walls; walking, every wall stands)
    const which = this.view.plan || this.section ? "front" : this.view.cutWalls;
    const cutting = !this.walkView && which !== "none" && (which === "all" || this.orientation.elevation < this.view.cutBelow);
    const facing = (n: Vec2) => cutting && (which === "all" || n[0] * toCamera[0] + n[1] * toCamera[1] > 0.2);
    for (const c of this.cuttables) {
      c.mesh.visible = !facing(c.normal);
      if (c.top) c.top.visible = !c.mesh.visible;
    }
    for (const e of this.wallEnds) e.mesh.visible = e.normals.some(facing) && !(e.own && facing(e.own));
    for (const h of this.hanging) this.setFaded(h.piece, facing(h.normal), true);
    for (const b of this.blinds.values()) {
      const cut = b.cuttable && facing(b.normal);
      if (b.style === "roller") b.parts[0].visible = !cut && b.closed > 0.01;
      // slats from the top down, as far as it is let down
      else b.parts.forEach((s, i) => (s.visible = !cut && i < Math.round(b.closed * b.parts.length)));
    }
    for (const c of this.covers.values()) {
      const cut = c.cuttable && facing(c.normal);
      c.strip.mesh.visible = cut || !c.shutter;
      if (c.shutter) c.shutter.mesh.visible = !cut && c.closed > 0.01;
      // slats from the top down, as far as it is let down
      c.slats?.forEach((s, i) => (s.visible = !cut && i < Math.round(c.closed * c.slats!.length)));
    }
  }

  /**
   * The entity of a linked piece under a canvas position (CSS px), if it is in front of
   * the floor there.
   */
  pickEntity(x: number, y: number): string | null {
    return (this.pieceHit(x, y, this.linked)?.userData.entity as string | undefined) ?? null;
  }

  /**
   * The piece under a canvas position (CSS px), linked or with something to know about it:
   * its entity and its info (the house book), if it is in front of the floor there.
   */
  pickPiece(x: number, y: number): { entity?: string; info?: InfoInput; kind?: string } | null {
    const o = this.pieceHit(x, y, [...new Set([...this.linked, ...this.described])]);
    // `kind`: a piece's type, or a door's or window's (window, door, garage_door, opening)
    return o ? { entity: o.userData.entity as string | undefined, info: o.userData.info as InfoInput | undefined, kind: o.userData.kind as string | undefined } : null;
  }

  /** The first of these pieces under a canvas position, in front of the floor there; null if none (or a floor). */
  private pieceHit(x: number, y: number, list: THREE.Object3D[]): THREE.Object3D | null {
    const ndc = new THREE.Vector2((x / this.size.width) * 2 - 1, -(y / this.size.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    this.aim(ray, ndc);
    const visible = (o: THREE.Object3D) => {
      const level = this.levels.find((l) => l.group === o.parent);
      return !!level && this.pickable(level);
    };
    const pieces = list.filter(visible);
    if (!pieces.length) return null;
    const hits = ray.intersectObjects([...pieces, ...[...this.floors.values()].filter(visible)], true).filter((h) => h.object.visible && this.keptHit(h));
    let hit = hits[0]?.object;
    // an awning gives way to a door or window right under it
    if (hit?.userData.yields) {
      const floorAt = hits.findIndex((h) => h.object.userData.room);
      const opening = hits.find((h, i) => h.object.userData.opening && (floorAt < 0 || i < floorAt));
      if (opening) hit = opening.object;
    }
    let o: THREE.Object3D | null = hit ?? null;
    while (o && !o.userData.entity && !o.userData.info && !o.userData.room) o = o.parent;
    return o && !o.userData.room ? o : null;
  }

  /**
   * Whether the pointer can reach a level's rooms and pieces: shown, and not faded away (by a
   * focus on a floor below, or while a floor below is hovered: one reaches through to it).
   */
  private pickable(l: (typeof this.levels)[number]): boolean {
    return l.group.visible && l.opacity > 0.5 && l.hoverOpacity > 0.5;
  }

  /** Room under a canvas position (CSS px), as `level/room`. */
  pick(x: number, y: number): string | null {
    const ndc = new THREE.Vector2((x / this.size.width) * 2 - 1, -(y / this.size.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    this.aim(ray, ndc);
    // a section: the room shown where the ray meets the cut, on the floor at that height
    if (this.section) {
      let best: { key: string; at: number } | null = null;
      for (const [i, cols] of this.sectionColumns.entries()) {
        const l = this.levels[i];
        if (!l || !this.pickable(l)) continue;
        for (const c of cols) {
          if (!c.room) continue;
          const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(c.n[0], 0, c.n[1]), c.c), new THREE.Vector3());
          if (!at) continue;
          const u = at.x * c.axis[0] + at.z * c.axis[1];
          const y = at.y - l.group.position.y;
          const dist = at.distanceTo(ray.ray.origin);
          if (u >= c.from && u <= c.to && y >= 0 && y <= (this.levelHeights[i] ?? 2.6) && (!best || dist < best.at)) best = { key: `${this.levelIds[i]}/${c.room}`, at: dist };
        }
      }
      return best?.key ?? null;
    }
    const candidates = [...this.floors.values()].filter((f) => {
      const level = this.levels.find((l) => l.group === f.parent);
      return !!level && this.pickable(level);
    });
    const hit = ray.intersectObjects(candidates, false)[0];
    return (hit?.object.userData.room as string | undefined) ?? null;
  }

  /**
   * Whether a ray's hit is drawn: a section cuts away what lies before its rooms (the ray
   * passes through it). A door's or window's tap target stays: the front ones are drawn as
   * outlines where they are.
   */
  private keptHit(h: THREE.Intersection): boolean {
    if (!this.section || h.object.userData.opening) return true;
    let o: THREE.Object3D | null = h.object;
    // a piece drawn as an outline is tapped where it is; one left out not at all
    for (let p: THREE.Object3D | null = o; p; p = p.parent) {
      if (p.userData.sectionOutline) return true;
      if (this.sectionHidden.includes(p)) return false;
    }
    while (o && !this.levels.some((l) => l.group === o)) o = o.parent;
    const i = this.levels.findIndex((l) => l.group === o);
    if (i < 0) return true;
    const g = this.levels[i].group.position;
    return columnAt(this.sectionColumns[i] ?? [], sectionStrips(this.section), this.section.depth, [h.point.x - g.x, h.point.z - g.z]);
  }

  // ----- focus on a level -----

  /**
   * Shows the house up to `index` (null: everything). Levels above lift away and fade,
   * and the camera moves to the focused level's camera, close to one of its rooms if `room`
   * names it. Resolves when the transition ends.
   */
  setFocus(index: number | null, animate = true, room: string | null = null): Promise<void> {
    this.focus = index;
    this.closeTo = room;
    const from = {
      camera: { ...this.orientation },
      zoom: this.zoom,
      pan: { ...this.pan },
      fit: this.fit,
      box: this.box.clone(),
      levels: this.levels.map((l) => ({ opacity: l.opacity, lift: l.lift })),
    };
    const to = {
      fit: this.fitFor(index),
      camera: this.cameraFor(index),
      box: this.boxFor(index),
      // one floor on its own: the floors above rise away, the floors below sink away
      levels: this.levels.map((_, i) =>
        index === null || i === index ? { opacity: 1, lift: 0 } : i > index ? { opacity: 0, lift: this.view.explode * 1.5 + 1 } : { opacity: 0, lift: -(this.view.explode + 1.5) },
      ),
    };
    // turn the short way round
    if (to.camera.azimuth - from.camera.azimuth > 180) from.camera.azimuth += 360;
    if (from.camera.azimuth - to.camera.azimuth > 180) from.camera.azimuth -= 360;
    cancelAnimationFrame(this.animation);
    // a transition cut short still ends for whoever waits for it
    this.focusDone?.();
    this.focusDone = undefined;
    const apply = (t: number) => {
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const mix = (a: number, b: number) => (t >= 1 ? b : a + (b - a) * e);
      this.orientation = {
        azimuth: mix(from.camera.azimuth, to.camera.azimuth),
        elevation: mix(from.camera.elevation, to.camera.elevation),
        fov: mix(from.camera.fov, to.camera.fov),
      };
      this.zoom = mix(from.zoom, 1);
      this.pan = { x: mix(from.pan.x, 0), y: mix(from.pan.y, 0) };
      this.fit = mixFit(from.fit, to.fit, t >= 1 ? 1 : e);
      this.box.min.lerpVectors(from.box.min, to.box.min, e);
      this.box.max.lerpVectors(from.box.max, to.box.max, e);
      this.levels.forEach((l, i) => {
        l.opacity = mix(from.levels[i].opacity, to.levels[i].opacity);
        l.lift = mix(from.levels[i].lift, to.levels[i].lift);
        this.applyLevel(l);
      });
    };
    if (!animate || matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      apply(1);
      this.draw();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.focusDone = resolve;
      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / FOCUS_MS);
        apply(t);
        this.draw();
        if (t < 1) this.animation = requestAnimationFrame(frame);
        else {
          this.focusDone = undefined;
          resolve();
        }
      };
      this.animation = requestAnimationFrame(frame);
    });
  }

  get focusedIndex() {
    return this.focus;
  }

  isLevelVisible(levelId: string) {
    const l = this.levels[this.levelIds.indexOf(levelId)];
    return !!l && l.group.visible && l.opacity > 0.5;
  }

  /**
   * A dark shaft under a stairwell, from the slab down a metre, fading to black. Shown
   * while the floor below is hidden (one floor picked, plans), else one sees the stairs.
   */
  private well(hole: Vec2[], slab: number): THREE.Object3D {
    const depth = 1.1;
    const top = -0.002;
    const bottom = -slab - depth;
    const positions: number[] = [];
    const colors: number[] = [];
    const light = new THREE.Color("#5a5e63");
    const dark = new THREE.Color("#121416");
    hole.forEach((a, i) => {
      const b = hole[(i + 1) % hole.length];
      const quad = [
        [a, top],
        [b, top],
        [b, bottom],
        [a, top],
        [b, bottom],
        [a, bottom],
      ] as const;
      for (const [[x, y], h] of quad) {
        positions.push(x, h, y);
        const c = h === top ? light : dark;
        colors.push(c.r, c.g, c.b);
      }
    });
    const walls = new THREE.BufferGeometry();
    walls.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    walls.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const well = new THREE.Group();
    well.userData.well = true;
    // unlit: a shaft has no light of its own, whatever the look
    well.add(this.mesh(walls, this.basic({ vertexColors: true, side: THREE.DoubleSide }), false));
    const floor = new THREE.ShapeGeometry(shapeOf(hole));
    floor.rotateX(-Math.PI / 2);
    floor.translate(0, bottom, 0);
    well.add(this.mesh(floor, this.basic({ color: dark }), false));
    return well;
  }

  /** Underfloor heating pipes, by their entity: they glow while it heats. */
  private underfloors = new Map<string, THREE.MeshBasicMaterial[]>();

  /** A serpentine of pipes in a room's floor, hidden until its heating runs. */
  private underfloorLoops(entity: string, poly: Vec2[]): THREE.Object3D {
    const runs = serpentine(poly, 0.22, 0.18);
    const positions: number[] = [];
    const half = 0.014;
    const y = 0.011;
    for (const [[ax, az], [bx, bz]] of runs) {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / len) * half;
      const nz = ((bx - ax) / len) * half;
      positions.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const m = new THREE.MeshBasicMaterial({ color: "#ff7a3a", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    // (not the level's: its own opacity says heating, the level's fade must not reset it)
    const list = this.underfloors.get(entity) ?? [];
    list.push(m);
    this.underfloors.set(entity, list);
    const mesh = new THREE.Mesh(geo, m);
    mesh.visible = false;
    mesh.userData.underfloor = entity;
    mesh.renderOrder = 2;
    return mesh;
  }

  /** Shows or hides a room's underfloor heating. */
  setUnderfloor(entity: string, heating: boolean) {
    for (const m of this.underfloors.get(entity) ?? []) m.opacity = heating ? 0.75 : 0;
    this.object.traverse((o) => {
      if (o.userData.underfloor === entity) o.visible = heating;
    });
    this.draw();
  }

  /** Underfloor heatings shown as running (tests). */
  underfloorState(entity: string) {
    return (this.underfloors.get(entity) ?? []).map((m) => m.opacity > 0);
  }

  /** Light falling out of windows and open doors at night, by `level/room`. */
  private spills = new Map<string, { opening: WallOpening; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[]>();
  private spillsMoved = false;
  private roomLightLooks = new Map<string, LightLook | null>();

  /**
   * A patch of light on the outdoor floor in front of a window or door: the soft light of the
   * whole room, so it starts as wide as the opening, widens and fades (a lamp's own light is
   * too far away to be seen there). Under a window's sill the wall keeps it dark at first.
   */
  private windowSpill(g: THREE.Group, level: Level, w: Wall, o: WallOpening) {
    if (o.type === "garage_door") return;
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const dir: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const mid = (o.start + o.end) / 2;
    const depth = Math.min(3, 1.2 + o.height * 0.6);
    // from the wall's outer face on
    const out = w.thickness / 2 + 0.01;
    const base: Vec2 = [w.a[0] + dir[0] * mid + w.normal[0] * out, w.a[1] + dir[1] * mid + w.normal[1] * out];
    // only onto an outdoor area of this level (a garden, a terrace), not into thin air
    const probe: Vec2 = [base[0] + w.normal[0] * 0.6, base[1] + w.normal[1] * 0.6];
    if (!level.rooms.some((r) => r.kind === "outdoor" && pointInPolygon(probe, r.polygon))) return;
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geo = new THREE.PlaneGeometry(1, depth, 12, 12).rotateX(-Math.PI / 2).translate(0, 0, depth / 2);
    const at = geo.getAttribute("position");
    const shade = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      // softer sides the further out
      const soft = 0.05 + 0.3 * (z / depth);
      at.setX(i, x * (o.end - o.start + 0.8 * z));
      const side = THREE.MathUtils.smoothstep(0.5 - Math.abs(x), 0, soft);
      const rise = o.sill > 0.1 ? THREE.MathUtils.smoothstep(z, 0, o.sill) : 1;
      shade.fill(side * rise * (1 - z / depth) ** 1.5, i * 3, i * 3 + 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(shade, 3));
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(base[0], this.groundY(level, base) + 0.03, base[1]);
    mesh.rotation.y = Math.atan2(w.normal[0], w.normal[1]);
    mesh.renderOrder = 3;
    mesh.visible = false;
    g.add(mesh);
    const key = `${level.id}/${o.room}`;
    this.spills.set(key, [...(this.spills.get(key) ?? []), { opening: o, mesh }]);
  }

  /** The window light of every room, for the room's light, how dark it is outside and what is open. */
  private applySpills() {
    this.spillsMoved = false;
    for (const [key, list] of this.spills) {
      const light = this.roomLightLooks.get(key);
      for (const { opening: o, mesh } of list) {
        const gap = light && this.lightGap(o);
        const open = gap ? ((gap.end - gap.start) * (gap.to - gap.from)) / ((o.end - o.start) * o.height) : 0;
        mesh.material.opacity = light ? 0.75 * this.night * (0.35 + 0.65 * light.brightness) * open : 0;
        mesh.visible = mesh.material.opacity > 0.01;
        if (!light) continue;
        const rgb = this.lightRgb(light.rgb);
        mesh.material.color.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
      }
    }
  }

  /** For tests: how bright the window light of a room is. */
  spillState(levelId: string, roomId: string) {
    return (this.spills.get(`${levelId}/${roomId}`) ?? []).map((s) => s.mesh.material.opacity);
  }

  /** Shafts show under the stairwells of a level whose floor below can't be seen. */
  private updateWells(index: number) {
    const l = this.levels[index];
    if (!l) return;
    const below = this.levels[index - 1];
    const belowSeen = !!below && !this.view.sideBySide && below.group.visible && below.opacity * below.hoverOpacity > 0.5;
    for (const child of l.group.children) {
      if (!child.userData.well || child.visible === !belowSeen) continue;
      child.visible = !belowSeen;
      // first shown after the level faded: its shader may be stale, have it built again
      if (child.visible) child.traverse((o) => o instanceof THREE.Mesh && ((o.material as THREE.Material).needsUpdate = true));
    }
  }

  private applyLevel(l: LevelState) {
    l.group.position.y = l.baseY + l.lift + l.hoverLift;
    // the roof belongs to the overview only (a shed's too)
    if (this.roof && l === this.levels[this.levels.length - 1]) this.roof.visible = this.focus === null && this.hover === null;
    for (const r of this.annexRoofs) if (this.levels[r.levelIndex] === l) r.group.visible = this.focus === null && this.hover === null;
    const opacity = l.opacity * l.hoverOpacity;
    l.group.visible = opacity > 0.01;
    const fading = opacity < 0.999;
    for (const m of l.materials) {
      const base = (m.userData.baseOpacity ??= m.opacity) as number;
      const baseTransparent = (m.userData.baseTransparent ??= m.transparent) as boolean;
      const baseDepthWrite = (m.userData.baseDepthWrite ??= m.depthWrite) as boolean;
      // three.js compiles opaque materials with alpha forced to 1: switching needs a rebuild
      if (m.transparent !== (fading || baseTransparent)) {
        m.transparent = fading || baseTransparent;
        m.needsUpdate = true;
      }
      m.opacity = base * opacity;
      m.depthWrite = !fading && baseDepthWrite;
    }
    const index = this.levels.indexOf(l);
    this.updateWells(index);
    this.updateWells(index + 1);
  }

  // ----- hover -----

  /**
   * Level under a canvas position (CSS px), or null. While a level is hovered it stays
   * hovered as long as the pointer is anywhere over it, even behind faded levels above,
   * so the highlight doesn't flicker.
   */
  levelAt(x: number, y: number): number | null {
    const ndc = new THREE.Vector2((x / this.size.width) * 2 - 1, -(y / this.size.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    this.aim(ray, ndc);
    const groups = this.levels.filter((l) => this.pickable(l)).map((l) => l.group);
    const hits = ray.intersectObjects(groups, true).filter((h) => h.object.visible && !h.object.userData.outdoor);
    const levelOf = (o: THREE.Object3D | null): number => {
      while (o && !groups.includes(o as THREE.Group)) o = o.parent;
      return o ? this.levels.findIndex((l) => l.group === o) : -1;
    };
    if (this.hover !== null && hits.some((h) => levelOf(h.object) === this.hover)) return this.hover;
    const first = hits.length ? levelOf(hits[0].object) : -1;
    if (first >= 0) return first;
    // where the floors above stood before they slid away: still the hovered floor (else they
    // would come back under the pointer reaching for what they covered)
    return this.hover !== null && this.overStack(this.hover, x, y) ? this.hover : null;
  }

  /** Whether a canvas position (CSS px) is over the screen area of a level and those above it, at rest. */
  private overStack(from: number, x: number, y: number): boolean {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    const v = new THREE.Vector3();
    for (let i = from; i < this.levels.length; i++) {
      const l = this.levels[i];
      for (const [px, pz] of this.levelOutlines[i] ?? [])
        for (const py of [l.baseY + l.lift, l.baseY + l.lift + (this.levelHeights[i] ?? 2.6)]) {
          v.set(px + l.group.position.x, py, pz + l.group.position.z).project(this.camera);
          const sx = ((v.x + 1) / 2) * this.size.width;
          const sy = ((1 - v.y) / 2) * this.size.height;
          [x0, y0, x1, y1] = [Math.min(x0, sx), Math.min(y0, sy), Math.max(x1, sx), Math.max(y1, sy)];
        }
    }
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  }

  get hoveredIndex() {
    return this.hover;
  }

  /** Highlights a level and fades the levels above it; null clears. Resolves when done. */
  setHover(index: number | null): Promise<void> {
    if (index === this.hover) return Promise.resolve();
    this.hover = index;
    this.levels.forEach((l, i) => {
      for (const m of l.tintable) m.emissive.copy(i === index ? HOVER_TINT : new THREE.Color(0));
    });
    const from = this.levels.map((l) => ({ opacity: l.hoverOpacity, lift: l.hoverLift }));
    const to = this.levels.map((_, i) => (index !== null && i > index ? { opacity: HOVER_FADE, lift: this.view.explode * 0.6 + 0.8 } : { opacity: 1, lift: 0 }));
    cancelAnimationFrame(this.hoverAnimation);
    // a hover cut short still ends for whoever waits for it
    this.hoverDone?.();
    return new Promise((resolve) => {
      this.hoverDone = resolve;
      const start = performance.now();
      const frame = (now: number) => {
        const t = Math.min(1, (now - start) / HOVER_MS);
        const e = 1 - (1 - t) ** 3;
        this.levels.forEach((l, i) => {
          l.hoverOpacity = t >= 1 ? to[i].opacity : from[i].opacity + (to[i].opacity - from[i].opacity) * e;
          l.hoverLift = t >= 1 ? to[i].lift : from[i].lift + (to[i].lift - from[i].lift) * e;
          this.applyLevel(l);
        });
        this.draw();
        if (t < 1) this.hoverAnimation = requestAnimationFrame(frame);
        else {
          this.hoverDone = undefined;
          resolve();
        }
      };
      this.hoverAnimation = requestAnimationFrame(frame);
    });
  }

  // ----- interactive camera -----

  /** Turns the camera by the given degrees (dashboard drag) and redraws. */
  orbit(dAzimuth: number, dElevation: number) {
    const o = this.orientation;
    this.orientation = {
      ...o,
      azimuth: (((o.azimuth + dAzimuth) % 360) + 360) % 360,
      elevation: Math.min(90, Math.max(5, o.elevation + dElevation)),
    };
    this.draw();
  }

  zoomBy(factor: number) {
    this.zoom = Math.min(4, Math.max(0.5, this.zoom * factor));
    this.draw();
  }

  /** Moves the view with the fingers by screen pixels (the house follows them); not further than the house is big. */
  panBy(dx: number, dy: number) {
    if (!this.viewDistance || this.walkView) return;
    const perPixel = (2 * this.viewDistance * Math.tan(THREE.MathUtils.degToRad(this.orientation.fov) / 2)) / this.size.height / this.fit.s;
    const limit = this.box.getSize(new THREE.Vector3()).length() / 2;
    const clamp = (v: number) => Math.max(-limit, Math.min(limit, v));
    this.pan = { x: clamp(this.pan.x - dx * perPixel), y: clamp(this.pan.y + dy * perPixel) };
    this.draw();
  }

  /** Where the viewer left the camera, for `restoreCamera` after the house is built again. */
  get cameraLeft() {
    const level = this.focus === null ? null : this.levelIds[this.focus];
    return {
      // what is shown, and the view it starts from
      shown: JSON.stringify([this.model?.id, level, this.closeTo, this.section?.id, this.cameraFor(this.focus)]),
      moving: !!this.focusDone,
      camera: { orientation: this.orientation, zoom: this.zoom, pan: this.pan },
    };
  }

  /** Puts the camera back, unless something else is shown now, its start view changed or it was on its way. */
  restoreCamera(left: HouseRenderer["cameraLeft"]) {
    if (!left.moving && left.shown === this.cameraLeft.shown) Object.assign(this, left.camera);
  }

  /** Animates back to the configured camera of the current focus (all of the floor, if it was close to a room). */
  resetView(): Promise<void> {
    // a section: back to looking across its cut
    if (this.section) return this.setFocus(this.focus).then(() => this.setSection(this.section));
    return this.setFocus(this.focus);
  }

  /** Turns the camera to an angle over a moment (view buttons); the zoom stays. */
  turnTo(azimuth: number, elevation: number, along?: (e: number) => void): Promise<void> {
    const from = { ...this.orientation };
    let to = ((azimuth % 360) + 360) % 360;
    // the short way round
    if (to - from.azimuth > 180) to -= 360;
    if (from.azimuth - to > 180) to += 360;
    cancelAnimationFrame(this.turnFrame);
    const start = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 450);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        this.orientation = { ...from, azimuth: (((from.azimuth + (to - from.azimuth) * e) % 360) + 360) % 360, elevation: from.elevation + (elevation - from.elevation) * e };
        along?.(e);
        this.draw();
        if (t < 1) this.turnFrame = requestAnimationFrame(step);
        else resolve();
      };
      this.turnFrame = requestAnimationFrame(step);
    });
  }

  /**
   * Makes the current angle the start view of what is shown (the whole house, or the
   * focused floor), as reset and the next visit use it. Returns it, for the card to keep.
   */
  keepView(): { azimuth: number; elevation: number } {
    const o = { azimuth: Math.round(this.orientation.azimuth), elevation: Math.round(this.orientation.elevation) };
    if (this.focus === null) this.view = { ...this.view, ...o };
    else this.view = { ...this.view, levels: { ...this.view.levels, [this.levelIds[this.focus]]: { ...this.view.levels[this.levelIds[this.focus]], ...o } } };
    return o;
  }

  // ----- camera -----

  /** Overview camera for null, else the focus camera of that level. */
  private cameraFor(index: number | null): CameraState {
    const o: Orientation =
      index === null
        ? { azimuth: this.view.azimuth, elevation: this.view.elevation, projection: this.view.projection }
        : { ...this.view.focus, ...this.view.levels[this.levelIds[index]] };
    return { azimuth: o.azimuth, elevation: o.elevation, fov: FOV[o.projection ?? "perspective"] ?? FOV.perspective };
  }

  /** Camera axes for an orientation: towards the camera, screen right and screen up. */
  private axes(c: CameraState) {
    const az = THREE.MathUtils.degToRad(c.azimuth);
    const el = THREE.MathUtils.degToRad(Math.min(89.9, Math.max(-89.9, c.elevation)));
    const toCamera = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    // looking (almost) straight down, "up" on screen is the direction away from the camera
    const worldUp = c.elevation > 85 ? new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)) : new THREE.Vector3(0, 1, 0);
    const forward = toCamera.clone().negate();
    const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    return { toCamera, right, up };
  }

  private corners(box: THREE.Box3) {
    const out: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) out.push(new THREE.Vector3(x, y, z));
    return out;
  }

  /** Width / height of a box seen (without perspective) from an orientation. */
  private extent(c: CameraState, box: THREE.Box3) {
    const { right, up } = this.axes(c);
    const xs = this.corners(box).map((p) => p.dot(right));
    const ys = this.corners(box).map((p) => p.dot(up));
    return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys) || 1);
  }

  /** Places the camera so the framed box fills the canvas. */
  private focusDone?: () => void;
  private hoverDone?: () => void;
  private walkView: { levelId: string; at: Vec2; yaw: number; pitch: number } | null = null;

  /**
   * Eye level on a floor: standing at `at` (plan metres), looking `yaw` degrees from the
   * plan's north (clockwise) and `pitch` up. null: back to the house from outside.
   */
  setWalk(view: { levelId: string; at: Vec2; yaw: number; pitch: number } | null) {
    this.walkView = view;
    this.draw();
  }

  get walking() {
    return this.walkView;
  }

  private walkCamera(v: { levelId: string; at: Vec2; yaw: number; pitch: number }) {
    const l = this.levels[this.levelIds.indexOf(v.levelId)];
    const g = l?.group.position ?? new THREE.Vector3();
    const eye = new THREE.Vector3(v.at[0] + g.x, g.y + this.standingAt(v.levelId, v.at) + 1.6, v.at[1] + g.z);
    const yaw = THREE.MathUtils.degToRad(v.yaw);
    const pitch = THREE.MathUtils.degToRad(v.pitch);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    this.camera.fov = 70;
    this.camera.clearViewOffset();
    this.camera.aspect = this.size.width / this.size.height;
    this.camera.near = 0.05;
    this.camera.far = 400;
    this.camera.position.copy(eye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(eye.add(dir));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Where what a focus shows goes, so that the card's buttons don't cover it, seen as it is at first. */
  private fitFor(index: number | null): Fit {
    const key = this.fitKey(index);
    const fit = this.fits.get(key) ?? this.findFit(index);
    this.fits.set(key, fit);
    return fit;
  }

  /** What the place depends on. */
  private fitKey(index: number | null) {
    return JSON.stringify([this.size, this.taken, index, index === this.focus && this.closeTo, this.cameraFor(index), this.section?.id]);
  }

  private findFit(index: number | null): Fit {
    const { width, height } = this.size;
    const { offset } = this.view;
    const [right, down] = [offset].flat().map((n) => Number(n) || 0);
    if (offset !== "auto" && offset !== undefined && !this.section) return { s: 1, x: (width * right) / 100, y: (height * (down ?? 0)) / 100 };
    if (!this.taken.length || !this.model || this.section || !width || !height) return UNMOVED;
    const now = { orientation: this.orientation, box: this.box, zoom: this.zoom, pan: this.pan, fit: this.fit, walkView: this.walkView };
    Object.assign(this, { orientation: this.cameraFor(index), box: this.boxFor(index), zoom: 1, pan: { x: 0, y: 0 }, fit: UNMOVED, walkView: null });
    this.fitCamera();
    const rooms: Vec2[][] = [];
    const gardens: Vec2[][] = [];
    this.model.levels.forEach((level, i) => {
      const l = this.levels[i];
      if (!l || (index !== null && i !== index)) return;
      const { x, z } = l.group.position;
      const seen = (poly: Vec2[], heights: number[]) =>
        hull(poly.flatMap(([px, pz]) => heights.map((h): Vec2 => {
          const v = new THREE.Vector3(px + x, l.baseY + h, pz + z).project(this.camera);
          return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
        })));
      const close = this.closeRooms(i);
      if (close.length) return void rooms.push(...close.map((r) => seen(r.polygon, [r.floorLevel ?? 0, level.height])));
      // (a card of some rooms has no outline)
      const walls = level.outer.length ? [level.outer, ...level.annexesOuter] : level.rooms.filter((r) => r.kind === "room").map((r) => r.polygon);
      rooms.push(...walls.map((p) => seen(p, [0, level.height])));
      if (this.view.showOutdoor) gardens.push(...level.rooms.filter((r) => r.kind === "outdoor").map((r) => seen(r.polygon, [0])));
    });
    Object.assign(this, now);
    // everything clear of the buttons; where that doesn't go, the rooms, and the gardens at least on the card
    const fit = fitAround([...rooms, ...gardens], this.taken, width, height);
    return fit === UNMOVED ? fitAround(rooms, this.taken, width, height, gardens) : fit;
  }

  /** What of the card lies over the house (CSS px): it is drawn beside it. */
  keepClear(taken: Rect[]) {
    this.taken = taken;
  }

  private fitCamera() {
    if (this.walkView) return this.walkCamera(this.walkView);
    const c = this.orientation;
    const { toCamera, right, up } = this.axes(c);
    const center = this.box.getCenter(new THREE.Vector3());
    const pts = this.corners(this.box).map((p) => p.sub(center));
    const xs = pts.map((p) => p.dot(right));
    const ys = pts.map((p) => p.dot(up));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    const target = center.clone().addScaledVector(right, cx + this.pan.x).addScaledVector(up, cy + this.pan.y);
    const margin = 1.04;
    const tanV = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2) / margin;
    const tanH = tanV * (this.size.width / this.size.height);
    let distance = 0;
    pts.forEach((p, i) => {
      const depth = p.dot(toCamera);
      distance = Math.max(distance, depth + Math.abs(xs[i] - cx) / tanH, depth + Math.abs(ys[i] - cy) / tanV);
    });
    distance /= this.zoom;
    this.viewDistance = distance;
    const radius = this.box.getSize(new THREE.Vector3()).length() / 2;
    this.camera.fov = c.fov;
    this.camera.aspect = this.size.width / this.size.height;
    this.camera.near = Math.max(0.05, distance - radius * 2);
    this.camera.far = distance + radius * 2;
    this.camera.position.copy(target).addScaledVector(toCamera, distance);
    this.camera.up.copy(up);
    this.camera.lookAt(target);
    // (as a part of a larger picture: the house looks the same, only elsewhere)
    const { width: w, height: h } = this.size;
    const { s, x, y } = this.fit;
    if ((s === 1 && !x && !y) || !w || !h) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, w / 2 - (w / 2 + x) / s, h / 2 - (h / 2 + y) / s, w / s, h / s);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    // a plan's section: truly straight on (a narrow lens still draws what is nearer larger:
    // a floor cut nearer would sit lower), framed as the lens frames it at the house
    if (this.section && this.view.plan) {
      const h = distance * Math.tan(THREE.MathUtils.degToRad(c.fov) / 2);
      const w = h * this.camera.aspect;
      this.camera.projectionMatrix.makeOrthographic(-w, w, h, -h, this.camera.near, this.camera.far);
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    }
  }

  /** A ray from the camera through a point of the canvas (-1…1); parallel ones in a plan's section. */
  private aim(ray: THREE.Raycaster, ndc: THREE.Vector2) {
    ray.setFromCamera(ndc, this.camera);
    if (this.section && this.view.plan) {
      ray.ray.origin.set(ndc.x, ndc.y, -1).unproject(this.camera);
      ray.ray.direction.set(0, 0, -1).transformDirection(this.camera.matrixWorld);
    }
  }

  /**
   * Light from the real sun: azimuth (degrees from the plan's north, clockwise) and
   * elevation; null goes back to the default light. Below the horizon it is night: dim.
   */
  setSun(azimuth: number | null, elevation: number | null) {
    this.sunAt = azimuth === null || elevation === null ? null : { azimuth, elevation };
    // the night look is night whatever the sun does (it still sets the shadows' direction)
    const e = this.look === "night" || this.look === "blueprint" ? -10 : this.look === "white" ? Math.max(35, this.sunAt?.elevation ?? 45) : (this.sunAt?.elevation ?? 45);
    // day: full light, a little warmer and weaker when the sun is low; night: dim and cool
    const day = Math.max(0, Math.min(1, (e + 4) / 14));
    this.sun.intensity = 2.2 * day;
    this.sun.color.set(e < 15 && day > 0 ? 0xffe2c0 : 0xffffff);
    this.sky.intensity = 0.55 + 0.85 * day;
    this.sky.color.set(day > 0.5 ? 0xffffff : 0xb8c4ff);
    this.ambient.intensity = 0.2 + 0.15 * day;
    if (this.look === "night" || this.look === "blueprint") {
      // darker than a plain night, a little blue, so lamps and outlines carry the picture
      // (a blueprint a little lighter: its surfaces are already dark blue)
      this.sky.intensity = this.look === "blueprint" ? 0.6 : 0.32;
      this.sky.color.set(0x8f9cff);
      this.ambient.intensity = this.look === "blueprint" ? 0.2 : 0.1;
    }
    // the card's choice of a softer or stronger day; the night stays as it is
    const k = 1 + (this.brightness.sun - 1) * day;
    for (const light of [this.sun, this.sky, this.ambient]) light.intensity *= k;
    this.night = 1 - day;
    this.applySpills();
    this.placeSun();
  }

  /** For tests: the light. */
  sunState() {
    return { at: this.sunAt, intensity: this.sun.intensity, sky: this.sky.intensity, position: this.sun.position.clone().sub(this.sun.target.position).normalize().toArray() };
  }

  private placeSun() {
    const box = new THREE.Box3().setFromObject(this.root);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    // the real sun (not lower than 12° for the shadows' sake), else from the south-west, high
    let dir = new THREE.Vector3(-0.5, 1.2, 0.8);
    if (this.sunAt) {
      const a = THREE.MathUtils.degToRad(this.sunAt.azimuth);
      const el = THREE.MathUtils.degToRad(Math.max(12, this.sunAt.elevation));
      dir = new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), -Math.cos(a) * Math.cos(el)).multiplyScalar(1.45);
    }
    this.sun.position.copy(center).add(dir.multiplyScalar(size));
    this.sun.target.position.copy(center);
    const s = this.sun.shadow.camera;
    s.left = s.bottom = -size / 2;
    s.right = s.top = size / 2;
    s.near = 0.1;
    s.far = size * 3;
    s.updateProjectionMatrix();
  }

  /** The room the camera is close to, if it is on this floor, with its other parts there. */
  private closeRooms(index: number | null) {
    const level = index !== null && index === this.focus ? this.model?.levels[index] : undefined;
    const whole = (r: Room) => r.partOf ?? `${level!.id}/${r.id}`;
    const room = level?.rooms.find((r) => r.id === this.closeTo);
    return room ? level!.rooms.filter((r) => whole(r) === whole(room)) : [];
  }

  /**
   * World box of the whole house (index null) or of one level, levels at rest (or lifted
   * by `lifts`), or of the room the camera is close to. A focused level is framed on its rooms and the ground of its outdoor areas; what
   * stands there (a tree) may reach over the edge.
   */
  private boxFor(index: number | null, lifts?: number[]): THREE.Box3 {
    const box = new THREE.Box3();
    const close = this.closeRooms(index);
    if (close.length) {
      const { group, baseY } = this.levels[index!];
      const { x, z } = group.position;
      const height = this.levelHeights[index!];
      return box.setFromPoints(close.flatMap((r) => r.polygon.flatMap(([px, pz]) => [r.floorLevel ?? 0, height].map((y) => new THREE.Vector3(px + x, baseY + y, pz + z)))));
    }
    this.levels.forEach((l, i) => {
      if (index !== null && i !== index) return;
      const y = l.group.position.y;
      l.group.position.y = l.baseY + (lifts?.[i] ?? 0);
      l.group.updateMatrixWorld(true);
      if (index === null) box.expandByObject(l.group);
      else {
        for (const child of l.group.children) if (this.view.plan || child.userData.room || !child.userData.outdoor) box.expandByObject(child);
        // a roof level is all roof (no rooms): frame the roof itself
        if (box.isEmpty()) box.expandByObject(l.group);
      }
      l.group.position.y = y;
      l.group.updateMatrixWorld(true);
    });
    // nothing to frame (an empty level): the whole house, never an empty box (it would turn the camera into NaN)
    return box.isEmpty() && index !== null ? this.boxFor(null) : box;
  }

  // ----- drawing -----

  /** Screen position (CSS px from the canvas' top left) of a plan point on a level. */
  project(levelId: string, [x, y]: Vec2, h = 0): { x: number; y: number } | null {
    const l = this.levels[this.levelIds.indexOf(levelId)];
    if (!l) return null;
    // cut away by the section shown, in a room behind the one it shows, or beyond its depth
    // (drawn faded, nothing to tap)
    if (!this.sectionKeeps(this.levelIds.indexOf(levelId), [x, y])) return null;
    const v = new THREE.Vector3(x + l.group.position.x, l.group.position.y + h, y + l.group.position.z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.width, y: ((1 - v.y) / 2) * this.size.height };
  }

  /** Whether what is at a plan point of a floor is drawn: with only some rooms, what is in them or on their walls. */
  private shows(level: number, p: Vec2): boolean {
    return !this.view.only || !!this.model?.levels[level]?.rooms.some((r) => pointInPolygon(p, r.polygon) || edgeDistance(p, r.polygon) < 0.3);
  }

  /** Whether the section shown (if any) shows what is at a plan point of a floor. */
  private sectionKeeps(level: number, p: Vec2): boolean {
    if (!this.shows(level, p)) return false;
    if (!this.section || !this.sectionPlan) return true;
    return sectionShows(this.sectionColumns[level] ?? [], this.sectionPlan.strips, this.section.depth, this.sectionPlan.rooms[level] ?? [], p);
  }

  /** Where the house is on screen (CSS px): the framed box's corners, projected. */
  screenBounds(): { left: number; right: number; top: number; bottom: number } {
    const b = this.box;
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const x of [b.min.x, b.max.x])
      for (const y of [b.min.y, b.max.y])
        for (const z of [b.min.z, b.max.z]) {
          const v = new THREE.Vector3(x, y, z).project(this.camera);
          const sx = ((v.x + 1) / 2) * this.size.width;
          const sy = ((1 - v.y) / 2) * this.size.height;
          left = Math.min(left, sx);
          right = Math.max(right, sx);
          top = Math.min(top, sy);
          bottom = Math.max(bottom, sy);
        }
    return { left, right, top, bottom };
  }

  /** Screen position of an energy item, or null when it isn't shown. */
  projectEnergy(key: string): { x: number; y: number } | null {
    const p = this.energyPoints.get(key);
    if (!p || !this.pointVisible(p) || (!p.onRoof && !this.sectionKeeps(p.levelIndex, [p.local.x, p.local.z]))) return null;
    const v = this.levels[p.levelIndex].group.localToWorld(p.local.clone()).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.width, y: ((1 - v.y) / 2) * this.size.height };
  }

  /** Sets the canvas size (CSS px) and draws a frame. */
  render(width: number, height: number) {
    this.renderer.setPixelRatio(this.quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.size = { width, height };
    // another size, floor or place for the buttons: the house fits between them anew
    const fitted = this.fitKey(this.focus);
    if (fitted !== this.fitted) this.fit = this.fitFor(this.focus);
    this.fitted = fitted;
    // wide lines are sized in pixels
    for (const f of this.flows) for (const m of [f.line.material, f.pulse, f.glow]) m.resolution.set(width, height);
    for (const l of this.outlines) for (const part of l.children) if (part instanceof LineSegments2) part.material.resolution.set(width, height);
    for (const line of this.planLines) line.material.resolution.set(width, height);
    this.draw();
  }

  /**
   * Gives the pool's lights to the lamps that are on: the brightest, on levels in view
   * (the focused one first), placed under the ceiling where each lamp is.
   */
  /** Which group of lamps each pool light showed last frame (it keeps it while it can). */
  private poolKeys: string[] = [];

  /**
   * The few real lights go to the lamps that are on, grouped: lamps close together on one
   * floor (a row of spots, a strip, two pendants) become one light at their middle, with
   * their brightness added. So switching one lamp never takes the light from another room,
   * and a light keeps its group from frame to frame.
   */
  private placeLights() {
    const groups = new Map<string, { level: number; score: number; pos: THREE.Vector3; rgb: [number, number, number]; weight: number; count: number }>();
    for (const [entity, places] of this.lampPlaces) {
      const base = this.lampLooks.get(entity);
      // (a decorative light is an accent: it lights no room)
      if (!base || this.pieceShines.has(entity)) continue;
      const look = this.shownLook(base, entity);
      for (const p of places) {
        const level = this.levels[p.level];
        if (!level?.group.visible || level.opacity < 0.5) continue;
        // a section's lights are those of the rooms it shows
        if (!this.sectionKeeps(p.level, p.at)) continue;
        const pos = level.group.localToWorld(new THREE.Vector3(p.at[0], this.ceilingAt(p.level, p.at) * (p.high ? 0.92 : 0.78), p.at[1]));
        // about one light per three metres of a room
        const room = (this.levelRooms[p.level] ?? []).findIndex((poly) => pointInPolygon(p.at, poly));
        const key = `${p.level}/${room}/${Math.floor(p.at[0] / 3)}/${Math.floor(p.at[1] / 3)}`;
        const w = look.brightness / Math.sqrt(places.length);
        const g = groups.get(key);
        if (!g) groups.set(key, { level: p.level, score: look.brightness + (this.focus === p.level ? 2 : 0), pos: pos.multiplyScalar(w), rgb: [look.rgb[0] * w, look.rgb[1] * w, look.rgb[2] * w], weight: w, count: 1 });
        else {
          g.score += look.brightness * 0.25;
          g.pos.addScaledVector(pos, w);
          g.rgb = [g.rgb[0] + look.rgb[0] * w, g.rgb[1] + look.rgb[1] * w, g.rgb[2] + look.rgb[2] * w];
          g.weight += w;
          g.count++;
        }
      }
    }
    // the strongest groups; the ones lit last frame first among equals (no jumping around)
    const kept = new Set(this.poolKeys);
    const order = [...groups.entries()].sort(([ka, a], [kb, b]) => b.score + (kept.has(kb) ? 0.5 : 0) - (a.score + (kept.has(ka) ? 0.5 : 0)) || (ka < kb ? -1 : 1));
    const chosen = order.slice(0, this.lightPool.length);
    // a group keeps its pool light where it can
    const slots: (string | undefined)[] = this.lightPool.map((_, i) => (chosen.some(([k]) => k === this.poolKeys[i]) ? this.poolKeys[i] : undefined));
    for (const [k] of chosen) if (!slots.includes(k)) slots[slots.findIndex((x) => x === undefined)] = k;
    this.poolKeys = slots.map((k) => k ?? "");
    this.lightPool.forEach((light, i) => {
      const g = slots[i] ? groups.get(slots[i]!) : undefined;
      if (!g || g.weight <= 0) {
        light.intensity = 0;
        return;
      }
      light.position.copy(g.pos).multiplyScalar(1 / g.weight);
      this.reachOf(i, g.level, light.position);
      const rgb = this.lightRgb([g.rgb[0] / g.weight, g.rgb[1] / g.weight, g.rgb[2] / g.weight]);
      light.color.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
      // stronger at night, when it is what lights the room (by day enough to tell lit rooms at
      // a glance); a group a little more than one lamp
      light.intensity = this.brightness.lamps * (4.1 + 2.1 * this.night) * (0.3 + 0.7 * Math.min(1, g.weight)) * Math.min(1.8, Math.sqrt(g.count));
    });
  }

  /** Where light `i` gets to on its floor: its map, made again when something in its way moved. */
  private reachOf(i: number, index: number, position: THREE.Vector3) {
    const level = this.levels[index];
    // (to ten centimetres: a flickering lamp in a group shifts the group's middle a little)
    const local = level.group.worldToLocal(position.clone()).multiplyScalar(10).round().divideScalar(10);
    let blockers = this.blockers.get(index);
    if (!blockers) this.blockers.set(index, (blockers = this.blockersOf(index)));
    const at: Vec2 = [local.x, local.z];
    const inside = (this.levelRooms[index] ?? []).some((poly) => pointInPolygon(at, poly));
    // down to a garden's ground; up to the ceiling, a lamp outside as high as it reaches
    const [low, high] = [Math.min(-1, this.floorAt(index, at) - 0.1), inside ? this.ceilingAt(index, at) + 0.05 : local.y + LAMP_RANGE];
    const near = blockers.filter((w) => inRange(at, w));
    this.lampReach.set(i, level.group.localToWorld(local.clone()), JSON.stringify([local.toArray(), high, near]), () => reachMap(at, local.y, near, low, high));
  }

  /** For tests: how much lamp light arrives at a plan point of a floor. */
  lampLightAt(levelId: string, at: Vec2): number {
    const g = this.levels[this.levelIds.indexOf(levelId)].group.position;
    return Math.max(...this.lightPool.map((l, i) => (l.intensity > 0 ? this.lampReach.arrives(i, at[0] + g.x, at[1] + g.z) : 0)));
  }

  /** A floor's walls and what light gets through them now. */
  private blockersOf(index: number): Blocker[] {
    return (this.sectionWalls[index] ?? []).filter((w) => w.type !== "open").map((w) => {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
      const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
      const on = (s: number): Vec2 => [w.a[0] + u[0] * s, w.a[1] + u[1] * s];
      const gaps = w.openings.flatMap((o) => this.lightGap(o) ?? []).map((g) => ({ ...g, start: g.start + w.extendStart, end: g.end + w.extendStart }));
      return { a: on(-w.extendStart), b: on(len + w.extendEnd), gaps };
    });
  }

  /** The part of an opening light gets through now: glass, an open door, not behind a closed shutter; null: none. */
  private lightGap(o: WallOpening): Blocker["gaps"][number] | null {
    const closed = Math.max(this.covers.get(o.id)?.closed ?? 0, this.blinds.get(o.id)?.closed ?? 0);
    const gap = { start: o.start, end: o.end, from: o.sill, to: o.sill + o.height * (1 - closed) };
    if (o.type === "door" && !isGlazed(o)) {
      // a door that isn't glass: as far as it is open, first at the side away from its hinge
      const leaves = this.leaves.get(o.id) ?? [];
      // (in tenths: a swinging door makes a new map a few times, not in every frame)
      const shut = (o.end - o.start) * (1 - Math.round(Math.max(0, ...leaves.map((l) => Math.abs(l.now))) * 10) / 10);
      const [left, right] = [leaves.some((l) => l.dir > 0), leaves.some((l) => l.dir < 0)];
      if (left || !right) gap.start += left && right ? shut / 2 : shut;
      if (right) gap.end -= left ? shut / 2 : shut;
    }
    return gap.end - gap.start > 0.02 && gap.to - gap.from > 0.02 ? gap : null;
  }

  /** Something light gets through (or not) moved: the lamps' maps and the patches outside are made again. */
  private lightMoved() {
    this.blockers.clear();
    this.spillsMoved = true;
  }

  /** Draws a frame at the current size and camera. */
  draw(now = performance.now()) {
    this.fitCamera();
    // (a strobe flashes every half second: its flashes stay visible on a slow screen)
    this.effectTime += visibleStep(Math.max(0, now / 1000 - this.lastEffect), 0.5);
    this.lastEffect = now / 1000;
    if (this.lightEffects) this.runEffects();
    if (this.clipSets.length) this.placeClipping();
    if (this.spillsMoved) this.applySpills();
    this.placeLights();
    if (this.flows.length) this.updateFlows(now);
    if (this.devices.size || this.leaves.size) this.spin(now);
    if (this.robots.size) this.glideRobots(now);
    if (this.weatherFx?.falling) this.weatherFx.step(now);
    this.lampReach.use();
    this.applyCuts();
    if (this.occluders.length) this.fadeOccluders();
    this.updateGhosts();
    if (this.section) this.drawSection();
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * A stepped section or one with a depth: each strip drawn on its own into the same picture,
   * then what lies beyond the depth as a faint ghost over it.
   */
  private drawSection() {
    const r = this.renderer;
    const background = this.scene.background;
    this.ghost ??= new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    const visible = this.levels.map((l) => l.group.visible);
    let first = true;
    const pass = (planes: THREE.Plane[]) => {
      r.clippingPlanes = planes;
      r.render(this.scene, this.camera);
      // after the first: no clearing, no background drawn over it
      if (first) {
        first = false;
        r.autoClear = false;
        this.scene.background = null;
      }
    };
    // each floor on its own, each stretch across with its cut; of the floor only what reaches
    // into the stretch (clipping happens per pixel: the rest would cost as much as what shows)
    this.sectionPasses.forEach((passes, i) => {
      this.levels.forEach((l, j) => (l.group.visible = visible[j] && j === i));
      const parts = this.levels[i]?.group.children ?? [];
      const shown = parts.map((o) => o.visible);
      const spans = parts.map((o) => this.acrossSpan(o));
      passes.forEach((planes, k) => {
        const c = this.sectionColumns[i][k];
        parts.forEach((o, m) => (o.visible = shown[m] && spans[m][1] >= c.from - 0.01 && spans[m][0] <= c.to + 0.01));
        pass(planes);
      });
      parts.forEach((o, m) => (o.visible = shown[m]));
    });
    this.levels.forEach((l, j) => (l.group.visible = visible[j]));
    // what lies beyond the depth: a faint ghost over it (of solid things: drawn with the
    // ghost's material, lines, points and sprites would come out as stray squares)
    if (this.sectionGhost.length) {
      const hidden: THREE.Object3D[] = [];
      this.scene.traverseVisible((o) => {
        if (o instanceof LineSegments2 || o instanceof THREE.Points || o instanceof THREE.Sprite || o instanceof THREE.Line) hidden.push(o);
      });
      for (const o of hidden) o.visible = false;
      this.scene.overrideMaterial = this.ghost;
      for (const planes of this.sectionGhost) pass(planes);
      this.scene.overrideMaterial = null;
      for (const o of hidden) o.visible = true;
    }
    if (first) r.render(this.scene, this.camera);
    this.scene.background = background;
    r.autoClear = true;
    r.clippingPlanes = [];
  }

  /**
   * Trees and other tall garden pieces between the camera and the house turn see-through
   * (checked when the camera moves: lines to points across the rooms in view).
   */
  private fadeOccluders() {
    const view = `${this.camera.position.toArray().map((v) => v.toFixed(2))}|${this.box.min.toArray().map((v) => v.toFixed(2))}|${this.box.max.toArray().map((v) => v.toFixed(2))}`;
    if (view === this.occluderView) return;
    this.occluderView = view;
    const eye = this.camera.position;
    // the rooms in view, a metre above their floors (the middle and towards the corners): what a tree may hide
    const targets = [...this.floors.values()]
      .filter((f) => !f.userData.outdoor && f.parent?.visible !== false)
      .flatMap((f) => {
        const b = new THREE.Box3().setFromObject(f);
        const c = b.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, 1, 0));
        const s = b.getSize(new THREE.Vector3()).multiplyScalar(0.35);
        return [c, ...[-1, 1].flatMap((x) => [-1, 1].map((z) => c.clone().add(new THREE.Vector3(x * s.x, 0, z * s.z))))];
      });
    const ray = new THREE.Ray();
    const hit = new THREE.Vector3();
    const box = new THREE.Box3();
    for (const piece of this.occluders) {
      box.setFromObject(piece);
      const inWay =
        !this.walkView &&
        piece.parent?.visible !== false &&
        targets.some((t) => {
          ray.set(eye, t.clone().sub(eye).normalize());
          return !!ray.intersectBox(box, hit) && hit.distanceTo(eye) < t.distanceTo(eye) - 0.5;
        });
      this.setFaded(piece, inWay);
    }
  }

  /** Draws a piece see-through (still there to tap), with its outline if asked, or solid again. */
  private setFaded(piece: THREE.Object3D, faded: boolean, outlined = false) {
    if (!!piece.userData.faded === faded) return;
    piece.userData.faded = faded;
    const swap = (m: THREE.Material) => {
      let ghost = this.ghosts.get(m);
      if (!ghost) {
        ghost = m.clone();
        ghost.transparent = true;
        ghost.opacity = 0.22;
        ghost.depthWrite = false;
        this.ghosts.set(m, ghost);
      }
      return ghost;
    };
    const meshes: THREE.Mesh[] = [];
    piece.traverse((o) => o instanceof THREE.Mesh && meshes.push(o));
    if (outlined) this.edgesOf(piece, meshes, faded);
    for (const o of meshes) {
      if (faded) {
        o.userData.solid ??= o.material;
        o.material = Array.isArray(o.userData.solid) ? (o.userData.solid as THREE.Material[]).map(swap) : swap(o.userData.solid as THREE.Material);
      } else if (o.userData.solid) o.material = o.userData.solid;
    }
  }

  /** Lines along a piece's edges while it is see-through: a white one on a pale floor would be lost. */
  private edgesOf(piece: THREE.Object3D, meshes: THREE.Mesh[], on: boolean) {
    for (const l of (piece.userData.edges as THREE.LineSegments[] | undefined) ?? []) {
      l.removeFromParent();
      l.geometry.dispose();
    }
    piece.userData.edges = !on ? undefined : meshes.filter((m) => m.visible).map((m) => {
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 35), this.edgeMaterial);
      lines.raycast = () => {}; // a tap goes to the piece
      m.add(lines);
      return lines;
    });
  }

  /** See-through copies show what their pieces do: a screen's picture, a lamp's glow. */
  private updateGhosts() {
    for (const [m, ghost] of this.ghosts) {
      if (!(m instanceof THREE.MeshLambertMaterial) || !(ghost instanceof THREE.MeshLambertMaterial)) continue;
      ghost.color.copy(m.color);
      ghost.emissive.copy(m.emissive);
      ghost.emissiveIntensity = m.emissiveIntensity;
      if (ghost.map === m.map && ghost.emissiveMap === m.emissiveMap) continue;
      ghost.map = m.map;
      ghost.emissiveMap = m.emissiveMap;
      ghost.needsUpdate = true;
    }
  }

  /** Back to solid; the next frame fades what is in the way again with fresh copies. */
  private refreshOccluders() {
    for (const piece of [...this.occluders, ...this.hanging.map((h) => h.piece)]) {
      piece.userData.faded = false;
      piece.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.solid) {
          o.material = o.userData.solid;
          delete o.userData.solid;
        }
      });
      this.edgesOf(piece, [], false);
    }
    for (const m of this.ghosts.values()) m.dispose();
    this.ghosts.clear();
    this.occluderView = "";
  }

  /** For tests: how many pieces on cut-down walls are see-through now. */
  get fadedHanging() {
    return this.hanging.filter((h) => h.piece.userData.faded).length;
  }

  /** For tests: the garden pieces that are see-through now. */
  get fadedOccluders() {
    return this.occluders.filter((p) => p.userData.faded).length;
  }

  dispose() {
    this.weatherFx?.dispose();
    this.lampReach.dispose();
    this.stopFinishes();
    this.clear();
    this.renderer.dispose();
  }
}

/** Counter-clockwise copy, as three.js shapes expect consistent winding. */
function normalize(poly: Vec2[]): Vec2[] {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % poly.length];
    area += x0 * y1 - x1 * y0;
  }
  return area < 0 ? [...poly].reverse() : poly;
}

type Hung = Level["rooms"][number]["furniture"][number];

/** Whether a raised piece stands on another one (a lamp on a desk), rather than hanging on the wall behind. */
function standsOn(f: Hung, o: Hung): boolean {
  const a = (o.rotation * Math.PI) / 180;
  const [dx, dy] = [f.at[0] - o.at[0], f.at[1] - o.at[1]];
  const [x, y] = [dx * Math.cos(a) + dy * Math.sin(a), dy * Math.cos(a) - dx * Math.sin(a)];
  return o !== f && Math.abs(x) <= o.size[0] / 2 && Math.abs(y) <= o.size[1] / 2 && Math.abs((o.elevation ?? 0) + o.height - f.elevation!) < 0.15;
}

/** Whether a piece's back is at a wall (either face of it). */
function hangsOn(f: Hung, w: Wall): boolean {
  const a = (f.rotation * Math.PI) / 180;
  const back: Vec2 = [Math.sin(a), -Math.cos(a)];
  const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
  const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
  const d: Vec2 = [f.at[0] + (back[0] * f.size[1]) / 2 - w.a[0], f.at[1] + (back[1] * f.size[1]) / 2 - w.a[1]];
  const along = d[0] * u[0] + d[1] * u[1];
  return Math.abs(back[0] * u[0] + back[1] * u[1]) < 0.3 && along > 0 && along < len && Math.abs(d[1] * u[0] - d[0] * u[1]) < w.thickness / 2 + 0.15;
}

/** Moves every point towards the centroid by `by` metres (rough inset for carriers). */
function shrink(poly: Vec2[], by: number): Vec2[] {
  const [cx, cy] = centroid(poly);
  return poly.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const l = Math.hypot(dx, dy) || 1;
    const k = Math.max(0, l - by) / l;
    return [cx + dx * k, cy + dy * k] as Vec2;
  });
}

function centroid(poly: Vec2[]): Vec2 {
  const s = poly.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1]] as Vec2, [0, 0] as Vec2);
  return [s[0] / poly.length, s[1] / poly.length];
}
