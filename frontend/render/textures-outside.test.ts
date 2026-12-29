import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { isTexture, photoFinish } from "../model/finishes";
import { buildModern, takesTexture } from "./modern";
import { seam } from "./seam";

describe("textures from outside", () => {
  it("are Poly Haven's, or a picture and its width", () => {
    expect(["polyhaven:wood_floor", "photo:rug-0123456789abcdef.jpg@2.4", "photo:rug.png"].every(isTexture)).toBe(true);
    expect(["oak", "photo:rug.svg", "photo:a/b.jpg", "photo:rug.jpg@0", "photo:rug.jpg@", "polyhaven:", undefined].some(isTexture)).toBe(false);
    expect(photoFinish("photo:rug.jpg@2.4")).toEqual({ file: "rug.jpg", width: 2.4 });
    expect(photoFinish("photo:rug.jpg")).toEqual({ file: "rug.jpg", width: 1 });
    expect(photoFinish("polyhaven:wood_floor")).toBeNull();
  });

  it("are offered where they show: not for a car's paint, nor for the glass of a table", () => {
    for (const id of ["sideboard", "sofa", "rug", "rug_round", "curtains", "bed", "kitchen_base", "chair_wood"]) expect(takesTexture(id).finish, id).toBe(true);
    for (const pattern of ["persian", "berber", "shaggy"]) expect(takesTexture("rug", { pattern }).finish, pattern).toBe(true);
    for (const id of ["car_suv", "dining_table_glass"]) expect(takesTexture(id).finish, id).toBe(false);
    expect(takesTexture("kitchen_base").accent).toBe(true);
  });

  it("leave a piece as large as it is", () => {
    const size = (finish?: string) => new THREE.Box3().setFromObject(buildModern("sofa", [2.2, 0.9], 0.8, finish)!).getSize(new THREE.Vector3()).toArray();
    expect(size("polyhaven:brown_leather")).toEqual(size());
  });

  it("a seam is a step at the edge larger than those inside", () => {
    const picture = (at: (x: number) => number) => Uint8ClampedArray.from({ length: 16 * 16 * 4 }, (_, i) => at((i >> 2) % 16));
    const [ramp, wave] = [picture((x) => x * 16), picture((x) => 128 + 100 * Math.sin((x / 16) * Math.PI * 2))].map((d) => seam(d, 16, "x"));
    expect(ramp.edge).toBeGreaterThan(4 * ramp.most);
    expect(wave.edge).toBeLessThanOrEqual(wave.max);
  });
});
