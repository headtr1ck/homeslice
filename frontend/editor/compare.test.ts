import { describe, expect, it } from "vitest";
import { compareHouses } from "./compare";
import type { HouseInput } from "../model/types";

const house = (): HouseInput => ({
  schema: 2,
  id: "home",
  levels: [
    {
      id: "ground",
      rooms: [
        { id: "living", rect: [0, 0, 6, 4], furniture: [{ type: "sofa", at: [1, 1] }, { type: "table", at: [3, 2] }] },
        { id: "kitchen", rect: [6, 0, 4, 4] },
      ],
      openings: [{ room: "living", side: "south", at: 1, width: 1 }],
    },
  ],
} as HouseInput);

describe("comparing versions", () => {
  it("the same house: nothing", () => {
    expect(compareHouses(house(), house())).toEqual([]);
  });

  it("rooms grown, added and taken away; furniture added, moved and taken away; doors and windows", () => {
    const now = house();
    const ground = now.levels[0];
    ground.rooms[0] = { ...ground.rooms[0], rect: [0, 0, 7, 4], furniture: [{ type: "sofa", at: [2, 1] }, { type: "bed", at: [1, 3] }] };
    ground.rooms = [ground.rooms[0], { id: "study", rect: [7, 0, 3, 4] }];
    ground.openings = [...ground.openings!, { room: "study", side: "north", at: 1, width: 1.2 }];
    expect(compareHouses(house(), now)).toEqual([
      { key: "room_resized", level: "ground", room: "living", from: 24, to: 28 },
      { key: "furniture", level: "ground", room: "living", added: 1, removed: 1, moved: 1 },
      { key: "room_added", level: "ground", room: "study" },
      { key: "room_removed", level: "ground", room: "kitchen" },
      { key: "openings", level: "ground", added: 1, removed: 0, moved: 0 },
    ]);
  });

  it("a room moved or reshaped at the same size, a room's finish, floors and the roof", () => {
    const now = house();
    now.levels[0].rooms[1] = { id: "kitchen", rect: [6, 1, 4, 4], floor: "tile" } as never;
    now.levels.push({ id: "first", rooms: [] });
    now.roof = { shape: "gable" } as never;
    expect(compareHouses(house(), now)).toEqual([
      { key: "room_reshaped", level: "ground", room: "kitchen" },
      { key: "room_changed", level: "ground", room: "kitchen" },
      { key: "floor_added", level: "first" },
      { key: "roof" },
    ]);
    expect(compareHouses(now, house()).map((c) => c.key)).toEqual(["room_reshaped", "room_changed", "floor_removed", "roof"]);
  });

  it("anything else is said once", () => {
    expect(compareHouses(house(), { ...house(), name: "Our home" })).toEqual([{ key: "other" }]);
  });
});
