import { describe, expect, it } from "vitest";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";
import type * as THREE from "three";
import { scanFromJson, scanFromObject, scanToHouse, type Scan } from "./roomplan";
import { expandHouse } from "../model/expand";
import type { Vec2 } from "../model/types";

// a bedroom 5 × 4 m inside, 2.5 m high, scanned turned 20° (RoomPlan's frame is the phone's, not the compass)
const TURN = (20 * Math.PI) / 180;
const rot = ([x, z]: Vec2): Vec2 => [x * Math.cos(TURN) - z * Math.sin(TURN), x * Math.sin(TURN) + z * Math.cos(TURN)];
/** A RoomPlan transform (column-major, flat) for a part at (x, y, z) whose x points `yaw` from the room's x. */
const transform = (x: number, y: number, z: number, yaw: number) => {
  const [wx, wz] = rot([x, z]);
  const a = yaw + TURN;
  return [Math.cos(a), 0, Math.sin(a), 0, 0, 1, 0, 0, -Math.sin(a), 0, Math.cos(a), 0, wx, y, wz, 1];
};
const room = {
  walls: [
    { dimensions: [5, 2.5, 0], transform: transform(2.5, 1.25, 0, 0) },
    { dimensions: [5, 2.5, 0], transform: transform(2.5, 1.25, 4, 0) },
    { dimensions: [4, 2.5, 0], transform: transform(0, 1.25, 2, Math.PI / 2) },
    { dimensions: [4, 2.5, 0], transform: transform(5, 1.25, 2, Math.PI / 2) },
  ],
  doors: [{ dimensions: [0.9, 2.05, 0], transform: transform(1, 1.025, 4, 0), category: { door: { isOpen: false } } }],
  windows: [{ dimensions: [1.2, 1.3, 0], transform: transform(5, 1.55, 2, Math.PI / 2) }],
  openings: [],
  objects: [
    { category: { bed: {} }, dimensions: [1.8, 0.5, 2.1], transform: transform(2.5, 0.25, 1.2, 0) },
    { category: { storage: {} }, dimensions: [1.5, 2.1, 0.6], transform: transform(4.2, 1.05, 3.6, Math.PI) },
    { category: { stairs: {} }, dimensions: [1, 1, 3], transform: transform(1, 0.5, 2, 0) },
  ],
  sections: [{ label: "bedroom", center: [...rot([2.5, 2]).slice(0, 1), 0, rot([2.5, 2])[1]] }],
};

function check(scan: Scan, named: boolean) {
  const found = scanToHouse(scan);
  expect([found.rooms, found.openings, found.furniture]).toEqual([1, 2, 2]);
  const { house, issues } = expandHouse(found.house);
  expect(issues.filter((i) => i.severity === "error")).toEqual([]);
  const r = house!.levels[0].rooms[0];
  if (named) expect(r.name).toBe("Bedroom");
  // turned square: on the wall centres, a 36 cm outside wall's half round the 5 × 4 m inside
  const b = r.polygon.reduce((m, [x, y]) => ({ x0: Math.min(m.x0, x), x1: Math.max(m.x1, x), y0: Math.min(m.y0, y), y1: Math.max(m.y1, y) }), { x0: 99, x1: -99, y0: 99, y1: -99 });
  expect(b.x1 - b.x0).toBeCloseTo(5.36, 1);
  expect(b.y1 - b.y0).toBeCloseTo(4.36, 1);
  expect(house!.levels[0].height).toBeCloseTo(2.5);
  const level = found.house.levels[0];
  const door = level.openings!.find((o) => o.type === "door")!;
  const window = level.openings!.find((o) => !o.type)!;
  expect([door.width, door.height]).toEqual([0.9, 2.05]);
  expect([window.width, window.sill]).toEqual([1.2, 0.9]);
  expect(door.side === "north" || door.side === "south").toBe(true);
  expect(window.side === "east" || window.side === "west").toBe(true);
  const pieces = level.rooms[0].furniture!;
  expect(pieces.map((p) => p.type)).toEqual(["bed", "wardrobe"]);
  // square to the walls once the scan is turned
  for (const p of pieces) expect([undefined, 90, 180, 270]).toContain(p.rotation);
}

describe("room scans (RoomPlan)", () => {
  it("from its JSON: the room named as scanned, its door, window and furniture, turned square", () => {
    check(scanFromJson(room), true);
    expect(() => scanFromJson({ objects: [] })).toThrow(/no walls/);
  });

  it("from its USDZ model: parts known by their names (Wall0, Door0, Bed0…)", () => {
    // each part a box mesh under a turned and moved Xform, as RoomPlan's parametric export writes them
    const box = (name: string, [w, h, d]: number[], [x, y, z]: number[], yaw: number) => {
      const [wx, wz] = rot([x, z]);
      const p = [-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2];
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `(${p[i & 1 ? 3 : 0]}, ${p[i & 2 ? 4 : 1]}, ${p[i & 4 ? 5 : 2]})`).join(", ");
      return `def Xform "${name}" {
        double3 xformOp:translate = (${wx}, ${y}, ${wz})
        float xformOp:rotateY = ${(-(yaw + TURN) * 180) / Math.PI}
        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]
        def Mesh "${name}_mesh" {
          point3f[] points = [${pts}]
          int[] faceVertexCounts = [4, 4, 4, 4, 4, 4]
          int[] faceVertexIndices = [0, 2, 3, 1, 4, 5, 7, 6, 0, 1, 5, 4, 2, 6, 7, 3, 0, 4, 6, 2, 1, 3, 7, 5]
        }
      }`;
    };
    const usda = `#usda 1.0
def Xform "Room" {
  def Xform "Wall_grp" {
    ${box("Wall0", [5, 2.5, 0.01], [2.5, 1.25, 0], 0)}
    ${box("Wall1", [5, 2.5, 0.01], [2.5, 1.25, 4], 0)}
    ${box("Wall2", [4, 2.5, 0.01], [0, 1.25, 2], Math.PI / 2)}
    ${box("Wall3", [4, 2.5, 0.01], [5, 1.25, 2], Math.PI / 2)}
  }
  ${box("Door0", [0.9, 2.05, 0.01], [1, 1.025, 4], 0)}
  ${box("Window0", [1.2, 1.3, 0.01], [5, 1.55, 2], Math.PI / 2)}
  def Xform "Object_grp" {
    ${box("Bed0", [1.8, 0.5, 2.1], [2.5, 0.25, 1.2], 0)}
    ${box("Storage0", [1.5, 2.1, 0.6], [4.2, 1.05, 3.6], Math.PI)}
  }
}`;
    const root = new USDLoader().parse(usda) as THREE.Object3D;
    const scan = scanFromObject(root);
    expect(scan.parts.map((p) => p.kind + (p.category ? `:${p.category}` : ""))).toEqual(["wall", "wall", "wall", "wall", "door", "window", "object:bed", "object:storage"]);
    check(scan, false);
  });
});
