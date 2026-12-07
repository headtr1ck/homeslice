import { describe, expect, it } from "vitest";
import { checkInfo, isDate, isEvery, isYearDay } from "./info";
import { expandHouse } from "./expand";

const house = (): any => ({
  schema: 2,
  outline: "auto",
  levels: [
    {
      id: "g",
      rooms: [{ id: "hall", rect: [0, 0, 4, 4], info: { note: "Paint: white" }, furniture: [{ type: "shelf", at: [1, 1], info: { name: "Main water shutoff" } }] }],
      openings: [{ room: "hall", side: "south", at: 1, width: 1, type: "door", info: { name: "Front door" } }],
    },
  ],
});

describe("the house book's info", () => {
  it("knows how often and when", () => {
    expect(["1y", "6mo", "2w", "10d", "11-01", "02-29"].every(isEvery)).toBe(true);
    expect(["0y", "1 y", "yearly", "13-01", "02-30", "1m", 12].some(isEvery)).toBe(false);
    expect(isYearDay("12-31")).toBe(true);
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("2027-02-29")).toBe(false);
    expect(isDate("1900-02-29")).toBe(false);
    expect(isDate("2000-02-29")).toBe(true);
    expect(isDate("27-05-01")).toBe(false);
  });

  it("keeps what's given and leaves out what's empty", () => {
    expect(checkInfo({ name: "Valve", note: " ", photos: [], links: [], facts: {}, tasks: [], private: false }, "x")).toEqual({ info: { name: "Valve" } });
    expect(checkInfo({ note: "", private: false }, "x")).toEqual({});
    expect(checkInfo(undefined, "x")).toEqual({});
    expect(checkInfo({ private: true }, "x")).toEqual({ info: { private: true } });
  });

  it("reports the first thing wrong, inside its owner's path", () => {
    expect(checkInfo({ tasks: [{ task: "Ok", every: "1y" }, { task: "Bad" }] }, "levels.g.rooms.a")).toEqual({
      error: { path: "levels.g.rooms.a.info.tasks[1]", message: "A task needs either every (how often) or date (once)." },
    });
  });

  it("reaches the expanded house on pieces, rooms and doors", () => {
    const { house: h } = expandHouse(house());
    const level = h!.levels[0];
    expect(level.rooms[0].info).toEqual({ note: "Paint: white" });
    expect(level.rooms[0].furniture[0].info).toEqual({ name: "Main water shutoff" });
    expect(level.openings[0].info).toEqual({ name: "Front door" });
  });

  it("a broken one is one error about the info, nothing about its owner", () => {
    const broken = house();
    broken.levels[0].rooms[0].furniture[0].info = { links: [{ url: "nowhere" }] };
    const { issues } = expandHouse(broken);
    expect(issues.filter((i) => i.severity === "error").map((i) => i.path)).toEqual(["levels.g.rooms.hall.furniture.0.info.links[0]"]);
  });
});
