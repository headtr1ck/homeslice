import { describe, expect, it } from "vitest";
import { expandHouse } from "../model/expand";
import { hasEntries, searchHouse, type SearchNames } from "./search";

const { house } = expandHouse({
  schema: 2,
  outline: "auto",
  levels: [
    {
      id: "basement",
      rooms: [
        {
          id: "utility",
          name: "Utility room",
          rect: [0, 0, 4, 4],
          furniture: [
            { type: "shelf", at: [1, 1], info: { name: "Main water shutoff", note: "Behind the **boiler**.", notes: [{ title: "For the plumber", text: "22 mm copper pipe" }], facts: { model: "X200" }, tasks: [{ task: "Winterize the spigots", every: "11-01" }] } },
            { type: "shelf", at: [2, 2], info: { name: "Alarm panel", note: "Code 1234", private: true } },
          ],
        },
      ],
      openings: [{ room: "utility", side: "south", at: 1, width: 1, type: "door", info: { note: "Spare key: with the neighbours" } }],
    },
    { id: "ground", rooms: [{ id: "living", name: "Living room", rect: [0, 0, 4, 4], info: { note: "Paint: Farrow & Ball" } }] },
  ],
});
const names: SearchNames = {
  room: (_l, r) => ({ utility: "Utility room", living: "Living room" })[r] ?? r,
  level: (l) => ({ basement: "Basement", ground: "Ground floor" })[l] ?? l,
  item: (info, type) => info.name ?? ({ door: "Door", shelf: "Shelf" })[type] ?? type,
};

describe("the card's search", () => {
  it("finds a piece by its name, before what only mentions it", () => {
    const found = searchHouse(house!, "water", names, false);
    expect(found[0]).toMatchObject({ kind: "piece", name: "Main water shutoff", where: "Utility room · Basement", snippet: "" });
  });

  it("finds by notes, facts and tasks, with the words that matched", () => {
    expect(searchHouse(house!, "plumber", names, false)[0]).toMatchObject({ name: "Main water shutoff", snippet: "For the plumber" });
    expect(searchHouse(house!, "boiler", names, false)[0].snippet).toBe("Behind the boiler.");
    expect(searchHouse(house!, "x200", names, false)[0].snippet).toBe("model: X200");
    expect(searchHouse(house!, "spigot", names, false)[0].name).toBe("Main water shutoff");
    expect(searchHouse(house!, "spare key", names, false)[0]).toMatchObject({ kind: "opening", name: "Door", snippet: "Spare key: with the neighbours" });
  });

  it("finds rooms by name and by their own entry; accents and typos don't matter", () => {
    expect(searchHouse(house!, "living", names, false)[0]).toMatchObject({ kind: "room", roomId: "living", where: "Ground floor" });
    expect(searchHouse(house!, "farrow", names, false)[0].roomId).toBe("living");
    expect(searchHouse(house!, "wäter shutof", names, false)[0].name).toBe("Main water shutoff");
    expect(searchHouse(house!, "", names, false)).toEqual([]);
    expect(searchHouse(house!, "zebra", names, false)).toEqual([]);
  });

  it("finds private entries only for admins", () => {
    expect(searchHouse(house!, "alarm", names, false)).toEqual([]);
    expect(searchHouse(house!, "alarm", names, true)[0].name).toBe("Alarm panel");
  });

  it("knows whether there is anything to find", () => {
    expect(hasEntries(house!)).toBe(true);
    expect(hasEntries(expandHouse({ schema: 2, outline: "auto", levels: [{ id: "g", rooms: [{ id: "a", rect: [0, 0, 4, 4] }] }] }).house!)).toBe(false);
  });
});
