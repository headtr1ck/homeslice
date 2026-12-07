import { describe, expect, it } from "vitest";
import { checkInfo, isDate, isEvery, isYearDay, nextDue, notesNow, taskWhen } from "./info";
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

  it("shows the notes that apply now, the most pressing first; private ones only to admins", () => {
    const info = {
      note: "Behind the boiler.",
      notes: [
        { title: "For the plumber", text: "22 mm pipe" },
        { title: "Before the frost", text: "Drain the spigot.", during: "10-15/11-15" },
        { text: "**Leak!** Close the valve.", when: "binary_sensor.leak" },
        { text: "Code 1234", private: true },
        { text: "In spring", during: "03-01/03-31" },
      ],
    };
    const at = (leak: boolean, admin = false) => ({ isOn: (e: string) => leak && e === "binary_sensor.leak", now: new Date(Date.UTC(2026, 10, 1, 12)), south: false, admin });
    expect(notesNow(info, at(true)).map((n) => [n.title ?? n.text, n.live])).toEqual([
      ["**Leak!** Close the valve.", true],
      ["Before the frost", false],
      ["Behind the boiler.", false],
      ["For the plumber", false],
    ]);
    // no leak: no leak note; an admin sees the private one too
    expect(notesNow(info, at(false, true)).map((n) => n.title ?? n.text)).toEqual(["Before the frost", "Behind the boiler.", "For the plumber", "Code 1234"]);
    expect(notesNow({ ...info, private: true }, at(true))).toEqual([]);
    expect(notesNow(undefined, at(true))).toEqual([]);
  });

  it("knows how often a task is and when it is due next", () => {
    expect(taskWhen({ task: "Filter", every: "6mo" })).toEqual({ every: 6, unit: "mo" });
    expect(taskWhen({ task: "Winterize", every: "11-01" })).toEqual({ yearly: [11, 1] });
    expect(taskWhen({ task: "Warranty", date: "2027-05-01" })).toEqual({ once: [2027, 5, 1] });
    const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 12)).toISOString().slice(0, 10);
    const now = new Date(Date.UTC(2026, 11, 7, 9));
    // a day of the year: this year if it's still to come (today counts), else next year
    expect(nextDue({ task: "a", every: "12-24" }, now)!.toISOString().slice(0, 10)).toBe(day(2026, 12, 24));
    expect(nextDue({ task: "a", every: "12-07" }, now)!.toISOString().slice(0, 10)).toBe(day(2026, 12, 7));
    expect(nextDue({ task: "a", every: "11-01" }, now)!.toISOString().slice(0, 10)).toBe(day(2027, 11, 1));
    // 29 February comes as the 28th in other years
    expect(nextDue({ task: "a", every: "02-29" }, now)!.toISOString().slice(0, 10)).toBe(day(2027, 2, 28));
    expect(nextDue({ task: "a", date: "2027-05-01" }, now)!.toISOString().slice(0, 10)).toBe(day(2027, 5, 1));
    // an interval counts from when it was last done: not known yet
    expect(nextDue({ task: "a", every: "1y" }, now)).toBeNull();
  });
});
