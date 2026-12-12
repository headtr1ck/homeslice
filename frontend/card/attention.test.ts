import { describe, expect, it } from "vitest";
import { placeOf, urgency, type Item, type Place } from "./attention";

const places: Place[] = [
  { key: "ground/utility", kind: "room", levelId: "ground", roomId: "utility", names: ["Utility room"], entities: [] },
  { key: "ground/utility/0", kind: "piece", levelId: "ground", roomId: "utility", names: ["Main water shutoff"], entities: [] },
  { key: "ground/utility/1", kind: "piece", levelId: "ground", roomId: "utility", names: [], entities: ["sensor.washer_state", "switch.washer"] },
  { key: "ground/hall/door", kind: "opening", levelId: "ground", roomId: "hall", names: ["Back door"], entities: ["lock.back_door"] },
];
const item = (summary: string, description?: string): Item => ({ source: "todo", list: "todo.chores", summary, description });

describe("what needs doing, on the plan", () => {
  it("belongs where it names a linked entity", () => {
    expect(placeOf(item("Empty the washer", "sensor.washer_state"), places)?.key).toBe("ground/utility/1");
    expect(placeOf(item("Oil the lock (lock.back_door)"), places)?.key).toBe("ground/hall/door");
    // not part of a longer id
    expect(placeOf(item("x", "sensor.washer_state_2"), places)).toBeNull();
    // an id is matched as it is written, whatever is in it
    const odd: Place[] = [{ ...places[0], entities: ["sensor.a(b"] }];
    expect(placeOf(item("x", "sensor.a(b"), odd)?.key).toBe(places[0].key);
    expect(placeOf(item("x", "sensorXa(b"), odd)).toBeNull();
  });

  it("else where it names a piece, a door or a room; the more precise one wins", () => {
    expect(placeOf(item("Winterize: close the main water shutoff"), places)?.key).toBe("ground/utility/0");
    expect(placeOf(item("Main water shutoff in the utility room: check"), places)?.key).toBe("ground/utility/0");
    expect(placeOf(item("Tidy the utility room"), places)?.key).toBe("ground/utility");
    expect(placeOf(item("Paint the BACK DOOR"), places)?.key).toBe("ground/hall/door");
    // whole words only
    expect(placeOf(item("Back doorstep"), places)).toBeNull();
    expect(placeOf(item("Buy milk"), places)).toBeNull();
  });

  it("knows how pressing it is", () => {
    const today = "2026-12-07";
    expect(urgency({ ...item("a"), due: "2026-12-01" }, today)).toBe("overdue");
    expect(urgency({ ...item("a"), due: "2026-12-07T18:00:00+01:00" }, today)).toBe("today");
    expect(urgency({ ...item("a"), due: "2026-12-09" }, today)).toBe("coming");
    expect(urgency(item("a"), today)).toBe("whenever");
    expect(urgency({ source: "calendar", list: "calendar.house", summary: "Bins", start: "2026-12-07" }, today)).toBe("today");
  });
});
