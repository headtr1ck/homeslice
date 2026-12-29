import { describe, expect, it } from "vitest";
import { FIRST_TILES, TILE_SHAPES, freeTiles, layTiles, tileLayout, tileSize, type Tile } from "./tiles";

describe("light tiles", () => {
  it("each has the places round it: three for a triangle, six for a hexagon, four for a square", () => {
    expect(freeTiles("triangles", [[0, 0]])).toHaveLength(3);
    expect(freeTiles("triangles", [[1, 0]])).toHaveLength(3);
    expect(freeTiles("hexagons", [[0, 0]])).toHaveLength(6);
    expect(freeTiles("hexagons", [[0, 1]])).toHaveLength(6);
    expect(freeTiles("squares", [[0, 0]])).toHaveLength(4);
    // a bar: five more at each of its joints, two of which meet across it
    expect(freeTiles("lines", [[0, 0]])).toHaveLength(10);
  });

  it("the first figures hang together", () => {
    for (const shape of TILE_SHAPES) {
      const [first, ...rest] = FIRST_TILES[shape];
      const have: Tile[] = [first];
      const left = new Set(rest.map(String));
      for (let more = true; more; ) {
        const next = freeTiles(shape, have).filter((t) => left.delete(String(t)));
        have.push(...next);
        more = next.length > 0;
      }
      expect([...left], shape).toEqual([]);
    }
  });

  it("turned they are as high as they were wide", () => {
    for (const shape of TILE_SHAPES) {
      const [w, h] = tileSize(tileLayout(shape, FIRST_TILES[shape]));
      const [tw, th] = tileSize(tileLayout(shape, FIRST_TILES[shape], true));
      expect([tw, th].map((x) => x.toFixed(4)), shape).toEqual([h, w].map((x) => x.toFixed(4)));
    }
  });

  it("another tile leaves the others where they hang, on any wall", () => {
    const [was, next] = [tileLayout("squares", [[0, 0]]), tileLayout("squares", [[0, 0], [1, 0]])];
    const lay = (rotation: number, mirror = false) => layTiles({ type: "wall_lamp", at: [2, 1], rotation, mirror }, [0.15, 0.03], 1.4, was, next);
    expect(lay(0)).toEqual({ at: [2.075, 1], size: [0.3, 0.03], height: 0.15, elevation: 1.4 });
    expect(lay(90).at).toEqual([2, 1.075]);
    expect(lay(180).at).toEqual([1.925, 1]);
    expect(lay(0, true).at).toEqual([1.925, 1]);
  });
});
