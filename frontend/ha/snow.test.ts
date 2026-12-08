import { describe, expect, it } from "vitest";
import { snowMetres } from "./snow";

describe("snow depth from a sensor", () => {
  it("reads its state in its own unit", () => {
    expect(snowMetres({ state: "12", attributes: { unit_of_measurement: "cm" } })).toBeCloseTo(0.12);
    expect(snowMetres({ state: "40", attributes: { unit_of_measurement: "mm" } })).toBeCloseTo(0.04);
    expect(snowMetres({ state: "0.3", attributes: { unit_of_measurement: "m" } })).toBeCloseTo(0.3);
    expect(snowMetres({ state: "6", attributes: { unit_of_measurement: "in" } })).toBeCloseTo(0.1524);
    // a sensor naming no unit: centimetres, as snow depth is usually reported
    expect(snowMetres({ state: "5" })).toBeCloseTo(0.05);
  });

  it("says nothing for an unknown state or unit", () => {
    expect(snowMetres({ state: "unavailable", attributes: { unit_of_measurement: "cm" } })).toBeNull();
    expect(snowMetres({ state: "3", attributes: { unit_of_measurement: "furlong" } })).toBeNull();
    expect(snowMetres({ state: "-2", attributes: { unit_of_measurement: "cm" } })).toBeNull();
    expect(snowMetres(undefined)).toBeNull();
  });
});
