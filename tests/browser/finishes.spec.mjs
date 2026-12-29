// the finishes' textures (frontend/render/finishes.ts) repeat over floors and walls: no seam may show
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "@playwright/test";
import { build } from "vite";
import { assert, root } from "./helpers.mjs";

// finishes with a joint on the texture's edge, as they have them inside (between tiles, boards, slats; birch bark's marks):
// left-right, top-bottom
const TILES = ["tile", "tile_white", "tile_black", "tile_checker", "tile_cement", "tile_subway", "tile_zellige", "slate", "travertine", "paving", "parquet_squares", "sisal"];
const JOINTS = {
  x: [...TILES, "oak_herringbone", "oak_chevron", "wallpaper_stripes", "acoustic_oak", "acoustic_walnut", "acoustic_black", "pine_boards", "beadboard", "wood", "roof_metal", "roof_concrete", "roof_slate", "roof_shingles"],
  y: [...TILES, "wood", "oak_light", "walnut", "oak_grey", "pine", "oak_dark", "oak_white", "teak", "bamboo", "decking", "wood_cladding", "bark_birch", "roof_clay", "roof_clay_dark", "roof_concrete", "roof_slate", "roof_shingles"],
};
// slabs of the texture's size: their only joint is the edge
const SLABS = ["concrete_polished"];

test("every finish repeats without a seam", async ({ page }) => {
  const out = mkdtempSync(join(tmpdir(), "homeslice-finishes-"));
  await build({ root, logLevel: "warn", configFile: false, publicDir: false, build: { outDir: out, emptyOutDir: true, lib: { entry: join(root, "dev/finishes.ts"), formats: ["es"], fileName: () => "finishes.js" } } });
  const script = readFileSync(join(out, "finishes.js"), "utf8");
  rmSync(out, { recursive: true });
  await page.addScriptTag({ content: script, type: "module" });
  await page.waitForFunction(() => window.seams);
  const seams = await page.evaluate(() => window.seams());
  assert(Object.keys(seams).length >= 70, `only ${Object.keys(seams).length} textures`);
  const seen = [];
  for (const [id, both] of Object.entries(seams).filter(([id]) => !SLABS.includes(id)))
    for (const [axis, { edge, most, max }] of Object.entries(both)) {
      // the edge is no more of a step than those inside (+ 1 of 765: nobody sees that)
      const allowed = 1.25 * (JOINTS[axis].includes(id) ? max : most) + 1;
      if (edge > allowed) seen.push(`${id} ${axis === "x" ? "left-right" : "top-bottom"}: ${edge.toFixed(1)}, at most ${allowed.toFixed(1)}`);
    }
  assert(!seen.length, `a seam shows where these repeat:\n${seen.join("\n")}`);
});
