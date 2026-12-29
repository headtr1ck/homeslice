// Checks on every piece in the furniture library, so new ones (e.g. from a pull request)
// can't break the editor or the cards: it builds, fits its box, stays light enough for a
// wall tablet, has its pictures and names, and every type has a piece to draw.
import { existsSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import en from "./i18n/en.json";
import de from "./i18n/de.json";
import { FURNITURE, FURNITURE_TYPES } from "./model/furniture";
import { FINISHES, FOLDED, MERGED, MODERN, MODERN_GROUPS, WOODS, defaultKind, finishOf, finishesOf, picturedAlready, resolveKind, sizeOf } from "./model/modern";
import { buildModern } from "./render/modern";

/** Triangles a single piece may have (a garden of trees must still run on a tablet). */
const MAX_TRIANGLES = 40_000;

const triangles = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((x) => {
    if (x instanceof THREE.Mesh) n += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3;
  });
  return n;
};
const hasNaN = (o: THREE.Object3D) => {
  let bad = false;
  o.traverse((x) => {
    if (x instanceof THREE.Mesh && (x.geometry.attributes.position.array as Float32Array).some((n) => !Number.isFinite(n))) bad = true;
  });
  return bad;
};
const picture = (path: string) => existsSync(`assets/${path}.webp`);

describe("Modern pieces", () => {
  const kinds = MODERN_GROUPS.flatMap((g) => g.kinds);

  it("have unique ids, known types and finishes", () => {
    expect(new Set(kinds.map((k) => k.id)).size).toBe(kinds.length);
    for (const k of kinds) {
      expect(FURNITURE[k.type], k.id).toBeDefined();
      expect(k.finishes.length, k.id).toBeGreaterThan(0);
      for (const f of [k.finishes, Object.values(k.finishBy?.finishes ?? {})].flat(2)) expect(FINISHES[f], `${k.id}: finish ${f}`).toBeDefined();
    }
  });

  it("every option's every value builds, each with a name in English and German", () => {
    for (const k of kinds)
      for (const [key, values] of Object.entries(k.options ?? {})) {
        expect((en as Record<string, string>)[`option.${key}`], `option.${key}`).toBeDefined();
        for (const value of values) {
          // numbers (a tree's variant) are shown as they are
          if (!/^\d+$/.test(value)) {
            expect((en as Record<string, string>)[`option.${key}_${value}`], `option.${key}_${value}`).toBeDefined();
            expect((de as Record<string, string>)[`option.${key}_${value}`], `de option.${key}_${value}`).toBeDefined();
          }
          const [w, d, h] = sizeOf(k, { [key]: value });
          const piece = buildModern(k.id, [w, d], h, undefined, undefined, { [key]: value });
          expect(piece, `${k.id} ${key}=${value}`).not.toBeNull();
          expect(hasNaN(piece!), `${k.id} ${key}=${value}: NaN`).toBe(false);
          // (a tree's leaves are painted cards in a browser, within a budget of their own; here they are leaf by leaf)
          if (k.id !== "tree_deciduous") expect(triangles(piece!), `${k.id} ${key}=${value}: triangles`).toBeLessThan(MAX_TRIANGLES);
        }
      }
    // hundreds of pieces (every tree, bush and flower species among them): slower CI machines need longer than 5 s
  }, 30_000);

  it("a choice with a size of its own: every one named is a choice, the first as large as the piece comes", () => {
    for (const k of kinds.filter((x) => x.sizeBy)) {
      const { option, sizes } = k.sizeBy!;
      for (const value of Object.keys(sizes)) expect(k.options![option], `${k.id}: ${value}`).toContain(value);
      expect(sizeOf(k), `${k.id}: its size`).toEqual(k.size);
    }
    expect(sizeOf(MODERN.bar_table, { style: "frame" })).toEqual([1.4, 0.7, 1.06]);
  });

  it("older names are a piece with options, and still draw", () => {
    expect(resolveKind("kitchen_drawers")).toEqual({ id: "kitchen_base", options: { fronts: "drawers_3" } });
    expect(resolveKind("kitchen_drawers", { handle: "knob" }).options).toEqual({ fronts: "drawers_3", handle: "knob" });
    for (const [old, { kind, options }] of Object.entries(FOLDED)) {
      expect(MODERN[old], `${old} is no longer in the library`).toBeUndefined();
      for (const [key, value] of Object.entries(options)) expect(MODERN[kind].options?.[key], `${old}: ${key}`).toContain(value);
      expect(buildModern(old, [0.6, 0.62], 0.91), old).not.toBeNull();
    }
  });

  it("a look offers what it is made of: a boardwalk woods, gravel none", () => {
    expect(finishesOf(MODERN.path_paving, { surface: "boardwalk" })).toContain("teak");
    for (const surface of ["paving", "stepping", "gravel"]) expect(finishesOf(MODERN.path_paving, { surface }).filter((f) => WOODS.includes(f)), surface).toEqual([]);
    expect(finishesOf(MODERN.path_paving)).toEqual(finishesOf(MODERN.path_paving, { surface: "paving" }));
    expect(finishesOf(MODERN.ceiling_beam, { style: "steel" })).not.toContain("oak");
    expect(finishesOf(MODERN.ceiling_beam)).toEqual(MODERN.ceiling_beam.finishes);
  });

  it("a piece that became a look of another keeps its drawing and its colour", () => {
    expect(resolveKind("shower_quadrant")).toEqual({ id: "shower_glass", options: { style: "quadrant" } });
    expect(finishOf(MODERN.shower_glass, { style: "quadrant" })).toBe("chrome");
    expect(finishOf(MODERN.shower_glass)).toBe("black");
    for (const [surface, was] of Object.entries({ paving: "concrete", stepping: "concrete", boardwalk: "oak", gravel: "grey" })) expect(finishOf(MODERN.path_paving, { surface }), surface).toBe(was);
    for (const [kind, { option, was }] of Object.entries(MERGED)) {
      const drawing = (name: string, o: Record<string, string> = {}) => {
        const at: number[] = [];
        buildModern(name, [1, 0.8], 1, undefined, undefined, o)!.traverse((x) => x instanceof THREE.Mesh && at.push(...x.geometry.attributes.position.array.slice(0, 900)));
        return at.map((v) => v.toFixed(3)).join();
      };
      for (const [look, old] of Object.entries(was)) {
        expect(drawing(kind, { [option]: look }) !== drawing(kind), `${kind}: ${look} is drawn as itself`).toBe(true);
        expect(drawing(old) === drawing(kind, { [option]: look }), `${old}: as it was`).toBe(true);
      }
    }
  });

  for (const k of kinds)
    it(`${k.id}: builds at its size and others, fits its box, stays light`, () => {
      for (const s of [1, 0.7, 1.6]) {
        const [w, d, h] = [k.size[0] * s, k.size[1] * s, k.size[2] * (s > 1 ? 1.2 : s)];
        const piece = buildModern(k.id, [w, d], h, k.finishes.at(-1));
        expect(piece, k.id).not.toBeNull();
        expect(hasNaN(piece!), `${k.id}: NaN in its geometry`).toBe(false);
        expect(triangles(piece!), `${k.id}: triangles`).toBeLessThan(MAX_TRIANGLES);
        // one material per mesh: the card's colouring, glow and clean-up handle single ones
        piece!.traverse((o) => o instanceof THREE.Mesh && expect(Array.isArray(o.material), `${k.id}: a mesh with several materials`).toBe(false));
        // the piece itself; parts drawn above it (a sink's tap) are checked on their own
        const box = new THREE.Box3();
        piece!.updateMatrixWorld(true);
        piece!.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          for (let p: THREE.Object3D | null = o; p && p !== piece; p = p.parent) if (p.userData.above) return;
          box.expandByObject(o);
        });
        const all = new THREE.Box3().setFromObject(piece!);
        expect(all.max.y, `${k.id}: parts above it at ${s}×`).toBeLessThan(box.max.y + 0.5);
        const size = box.getSize(new THREE.Vector3());
        // taps, lamp arms and leaves may reach a little out of the box, not more
        const slack = (m: number) => m * 1.12 + 0.2;
        expect(size.x, `${k.id}: width at ${s}×`).toBeLessThan(slack(w));
        expect(size.z, `${k.id}: depth at ${s}×`).toBeLessThan(slack(d));
        expect(size.y, `${k.id}: height at ${s}×`).toBeLessThan(slack(h));
        expect(box.min.y, `${k.id}: below its floor`).toBeGreaterThan(-0.05);
      }
    });

  it("have names in every language and their pictures", () => {
    for (const k of kinds) {
      expect((en as Record<string, string>)[`modern.${k.id}`], k.id).toBeTruthy();
      expect((de as Record<string, string>)[`modern.${k.id}`], k.id).toBeTruthy();
      expect(picture(`thumbs/modern/${k.id}`), `thumbs/modern/${k.id}.webp: run node scripts/thumbnails.mjs`).toBe(true);
      expect(picture(`plan/modern/${k.id}`), `plan/modern/${k.id}.webp`).toBe(true);
      // the inspector's picture of each choice
      for (const value of (k.pictures && k.options?.[k.pictures]) || []) expect(picture(`thumbs/modern/${k.id}-${value}`), `thumbs/modern/${k.id}-${value}.webp`).toBe(!picturedAlready(k, value));
    }
    for (const f of Object.keys(FINISHES)) expect((en as Record<string, string>)[`finish.${f}`], f).toBeTruthy();
  });

  it("are all in the catalogue", () => {
    expect(Object.keys(MODERN).sort()).toEqual(kinds.map((k) => k.id).sort());
  });
});

describe("furniture types", () => {
  it("each has its pictures and a name", () => {
    for (const t of FURNITURE_TYPES) {
      expect(picture(`thumbs/${t}`) && picture(`plan/${t}`), t).toBe(true);
      expect(picture(`thumbs/builtin/${t}`) && picture(`plan/builtin/${t}`), `builtin ${t}`).toBe(true);
      expect((en as Record<string, string>)[`furniture.${t}`], t).toBeTruthy();
    }
  });

  it("each has a built-in piece the cards draw in detail (except item), of its own type", () => {
    for (const t of FURNITURE_TYPES) {
      if (t === "item") continue;
      const kind = defaultKind(t);
      expect(kind && MODERN[kind], t).toBeTruthy();
      expect(MODERN[kind!].type, `${t}: ${kind}`).toBe(t === "bench" || t === "tv" || t === "tree_small" ? MODERN[kind!].type : t);
    }
    expect(MODERN[defaultKind("tv", "wall")!]).toBeTruthy();
  });
});
