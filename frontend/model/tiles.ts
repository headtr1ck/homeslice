// Light tiles on a wall, laid out as their owner has them: cells of a lattice (triangles, hexagons,
// squares, or bars from joint to joint), each named by its column and row. Metres; x to the right
// as one looks at the wall, y up.
import type { FurnitureInput, Vec2 } from "./types";

export const TILE_SHAPES = ["triangles", "hexagons", "squares", "lines"] as const;
export type TileShape = (typeof TILE_SHAPES)[number];
export type Tile = [column: number, row: number];

/** Pieces whose lamp is an accent on the wall, not a light for the room. */
export const isAccentLight = (model: string | undefined) => model === "modern:light_tiles" || model === "modern:neon_sign";

/** A tile's side (a bar's length). */
const SIDE: Record<TileShape, number> = { triangles: 0.23, hexagons: 0.133, squares: 0.15, lines: 0.28 };
/** The figure each comes in until it is laid out. */
export const FIRST_TILES: Record<TileShape, Tile[]> = {
  triangles: [[0, 0], [1, 0], [2, 0], [3, 0], [2, 1], [3, 1], [4, 1], [5, 1]],
  hexagons: [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [2, 0], [3, 1]],
  squares: [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2], [3, 0], [3, 1]],
  lines: [[0, 0], [1, 0], [4, 0], [5, 0], [7, 0], [8, 0], [0, 1], [3, 1], [1, 1], [4, 1], [5, 1], [3, 2]],
};
const H = Math.sqrt(3) / 2;
const odd = (n: number) => ((n % 2) + 2) % 2 === 1;

/** A tile's corners (a bar's two ends). `turned`: the whole lattice a quarter round. */
export function tileCorners(shape: TileShape, [c, r]: Tile, turned = false): Vec2[] {
  const s = SIDE[shape];
  let pts: Vec2[];
  if (shape === "triangles") pts = odd(c + r) ? [[c / 2 + 0.5, r * H], [c / 2 + 1, (r + 1) * H], [c / 2, (r + 1) * H]] : [[c / 2, r * H], [c / 2 + 1, r * H], [c / 2 + 0.5, (r + 1) * H]];
  else if (shape === "squares") pts = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
  else if (shape === "hexagons") pts = [30, 90, 150, 210, 270, 330].map((a): Vec2 => [(c + (odd(r) ? 0.5 : 0)) * 2 * H + Math.cos((a * Math.PI) / 180), r * 1.5 + Math.sin((a * Math.PI) / 180)]);
  else {
    // three bars from each joint: to the right, up to the right, up to the left
    const [i, k] = [Math.floor(c / 3), c - 3 * Math.floor(c / 3)];
    const joint = (a: number, b: number): Vec2 => [a + (odd(b) ? 0.5 : 0), b * H];
    pts = [joint(i, r), k === 0 ? joint(i + 1, r) : joint(i + (odd(r) ? 1 : 0) - (k === 2 ? 1 : 0), r + 1)];
  }
  return pts.map(([x, y]) => (turned ? [-y * s, x * s] : [x * s, y * s]));
}

export interface TileLayout {
  cells: { tile: Tile; corners: Vec2[] }[];
  min: Vec2;
  max: Vec2;
}
export function tileLayout(shape: TileShape, tiles: Tile[], turned = false): TileLayout {
  const cells = tiles.map((tile) => ({ tile, corners: tileCorners(shape, tile, turned) }));
  const all = cells.flatMap((c) => c.corners);
  const end = (f: (...n: number[]) => number): Vec2 => [f(...all.map((p) => p[0])), f(...all.map((p) => p[1]))];
  return { cells, min: end(Math.min), max: end(Math.max) };
}
/** Width and height of a layout. */
export const tileSize = ({ min, max }: TileLayout): Vec2 => [max[0] - min[0], max[1] - min[1]];

/** The shape, tiles and turn a piece is laid out with (options.shape, options.turn, `tiles`). */
export function tilesOf(options: Record<string, string>, tiles?: Tile[]) {
  const shape = TILE_SHAPES.find((s) => s === options.shape) ?? TILE_SHAPES[0];
  return { shape, turned: options.turn === "upright", tiles: tiles?.length ? tiles : FIRST_TILES[shape] };
}

/** Where another tile fits: beside those there are (a bar: from one of their joints). */
export function freeTiles(shape: TileShape, tiles: Tile[]): Tile[] {
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4;
  const have = new Set(tiles.map(String));
  const taken = tiles.map((t) => tileCorners(shape, t));
  const shared = shape === "lines" ? 1 : 2;
  const range = (k: 0 | 1, by: number) => [Math.min(...tiles.map((t) => t[k])) - by, Math.max(...tiles.map((t) => t[k])) + by];
  const [[c0, c1], [r0, r1]] = [range(0, shape === "lines" ? 5 : 2), range(1, 1)];
  const out: Tile[] = [];
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      if (have.has(String([c, r]))) continue;
      const corners = tileCorners(shape, [c, r]);
      if (taken.some((t) => corners.filter((p) => t.some((q) => same(p, q))).length >= shared)) out.push([c, r]);
    }
  return out;
}

const round = (n: number) => Math.round(n * 1000) / 1000;
/** A piece laid out anew: as large as its tiles need, the ones it had staying where they are on the wall. */
export function layTiles(f: FurnitureInput, size: [number, number], elevation: number, was: TileLayout, next: TileLayout): Partial<FurnitureInput> {
  const k = size[0] / Math.max(0.01, tileSize(was)[0]);
  const [w, h] = tileSize(next);
  // the middle moves along the wall
  const dx = ((next.min[0] + next.max[0] - was.min[0] - was.max[0]) / 2) * k * (f.mirror ? -1 : 1);
  const turn = ((f.rotation ?? 0) * Math.PI) / 180;
  return {
    at: [round((f.at[0] as number) + Math.cos(turn) * dx), round((f.at[1] as number) + Math.sin(turn) * dx)],
    size: [round(w * k), size[1]],
    height: round(h * k),
    elevation: Math.max(0, round(elevation + (next.min[1] - was.min[1]) * k)),
  };
}
