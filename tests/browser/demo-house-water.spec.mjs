// demo house, water of its own shape: a rounded pond with reeds, a brook along a line into it,
// an in-ground pool of its own outline and a gravel garden
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, water of its own shape", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { look: "day", view: { azimuth: 200, elevation: 45, furniture: "detailed" } }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a pond, a stream, a pool and gravel: each drawn to its own shape", async () => {
    await act(page, () =>
      page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        const g = m.levels[0].rooms.find((r) => r.id === "garden");
        g.furniture = [
          { type: "water", model: "modern:pond", at: [2, 2], area: [[0.6, 1.2], [2.4, 0.8], [3.4, 1.8], [2.6, 3.2], [1, 2.8]], smooth: true, options: { edge: "reeds" } },
          { type: "water", model: "modern:stream", at: [5, 1.5], line: [[3.2, 1.8], [5, 0.8], [7, 1.6]], smooth: true, size: [1, 0.7], options: { style: "brook" } },
          { type: "water", model: "modern:pool_inground", at: [6, 4], area: [[4.5, 3], [7.5, 3], [7.8, 4.2], [6.5, 5], [4.5, 5]], smooth: true, height: 0.05 },
          { type: "garden_path", model: "modern:path_paving", options: { surface: "gravel" }, at: [1.8, 4.5], area: [[0.6, 3.8], [3, 3.9], [2.8, 5.2], [0.8, 5.1]] },
        ];
        window.card.hass.pushModel(m);
      }),
    );
    await page.evaluate(() => window.card.renderer.modelsReady());
    // each piece drawn in detail, as one piece, where its shape is
    const drawn = await page.evaluate(() => {
      const g = window.card.renderer.levels[0].group;
      const garden = g.children.filter((o) => o.userData.sectionRoom === "garden");
      return { pieces: garden.length, detailed: garden.filter((o) => o.children.some((c) => c.userData.detailed)).length };
    });
    assert(drawn.pieces === 4 && drawn.detailed === 4, `pieces: ${JSON.stringify(drawn)}`);
    await shot(page, "demo-water-own-shape");
    assert(errors.length === 0, errors.join(" | "));
  });
});
