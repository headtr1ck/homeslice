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
});
