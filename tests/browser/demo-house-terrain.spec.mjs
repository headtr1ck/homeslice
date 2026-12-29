// demo house, a garden's terrain: the garden falling away to the south with a mound; its pieces
// stand on the ground, the house's plinth reaches down to it
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, a garden's terrain", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { look: "day", view: { azimuth: 110, elevation: 15 } }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("the garden slopes, a mound on it, every piece on the ground", async () => {
    const flat = await page.evaluate(() => {
      const g = window.card.renderer.levels[0].group;
      return g.children.filter((o) => o.userData.sectionRoom === "garden").map((o) => o.position.y);
    });
    await act(page, () =>
      page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        const g = m.levels[0].rooms.find((r) => r.id === "garden");
        const n = g.rect ? 4 : g.polygon.length;
        g.ground = { corners: Array.from({ length: n }, (_, i) => (i === 1 || i === 2 ? -1.2 : 0)), points: [{ at: [2, 2.5], height: 0.6, reach: 1.6 }] };
        window.card.hass.pushModel(m);
      }),
    );
    const now = await page.evaluate(() => {
      const g = window.card.renderer.levels[0].group;
      return g.children.filter((o) => o.userData.sectionRoom === "garden").map((o) => o.position.y);
    });
    // the pieces are where they were, each at the ground's height there: lower on the slope
    assert(now.length === flat.length && now.some((y, i) => y < flat[i] - 0.05), `heights: ${JSON.stringify(flat)} → ${JSON.stringify(now)}`);
    await shot(page, "demo-garden-terrain");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a pool lies level on the slope, the ground flat round it; a path bends along the slope; snow lies on it", async () => {
    await act(page, () =>
      page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        const g = m.levels[0].rooms.find((r) => r.id === "garden");
        const n = g.rect ? 4 : g.polygon.length;
        g.ground = { corners: Array.from({ length: n }, (_, i) => (i === 1 || i === 2 ? -1.5 : 0)) };
        g.furniture = [
          { type: "water", model: "modern:pool", options: { style: "frame_pool" }, at: [5, 2.5], size: [2, 1.5] },
          { type: "garden_path", model: "modern:path_paving", at: [3, 4], line: [[0.5, 4], [7.5, 4]], size: [1, 0.8] },
        ];
        window.card.hass.pushModel(m);
      }),
    );
    const got = await page.evaluate(() => {
      const r = window.card.renderer;
      const level = r.model.levels[0];
      const garden = level.rooms.find((x) => x.id === "garden");
      const pool = garden.furniture[0];
      // the ground under the pool, at its corners and middle: all the same
      const under = [[-0.9, -0.7], [0.9, -0.7], [0.9, 0.7], [-0.9, 0.7], [0, 0]].map(([x, y]) => r.groundY(level, [pool.at[0] + x, pool.at[1] + y]));
      // the path's stretch: its meshes reach from high to low along the slope
      const piece = r.levels[0].group.children.filter((o) => o.userData.sectionRoom === "garden")[1];
      let lo = Infinity;
      let hi = -Infinity;
      piece.updateMatrixWorld(true);
      piece.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 7) {
          const y = pos.getY(i);
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
      });
      return { under, rise: hi - lo };
    });
    assert(Math.max(...got.under) - Math.min(...got.under) < 0.001, `the ground under the pool: ${JSON.stringify(got.under)}`);
    assert(got.rise > 0.5, `the path along the slope: ${JSON.stringify(got)}`);
    await page.evaluate(() => window.card.renderer.setSnow(0.3));
    await shot(page, "demo-garden-terrain-snow");
    assert(errors.length === 0, errors.join(" | "));
  });
});
