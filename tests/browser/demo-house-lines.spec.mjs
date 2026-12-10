// demo house, pieces along a line: a winding path with a hedge beside it and an LED strip along it
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, pieces along a line", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { look: "night", view: { azimuth: 200, elevation: 40 } }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a rounded path, a hedge along it and a lit strip: each drawn stretch by stretch along its line", async () => {
    await act(page, () =>
      page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        const g = m.levels[0].rooms.find((r) => r.id === "garden");
        const line = [[0.5, 1], [3, 1], [4, 3], [7, 3.5]];
        g.furniture = [
          { type: "garden_path", at: [3.75, 2.25], line, smooth: true, size: [1, 0.9] },
          { type: "hedge", model: "modern:hedge_trimmed", at: [3.75, 1.5], line: line.map(([x, y]) => [x, y - 0.8]), smooth: true, size: [1, 0.5], height: 1 },
        ];
        g.lights = [{ entity: "light.hall", type: "strip", line: line.map(([x, y]) => [x, y + 0.42]), smooth: true, height: 0.05 }];
        window.card.hass.pushModel(m);
        window.card.hass.setState("light.hall", "on", { brightness: 255 });
      }),
    );
    // the path and the hedge: many stretches each (rounded corners), the strip's light glowing
    const scene = await page.evaluate(() => {
      const g = window.card.renderer.levels[0].group;
      const garden = g.children.filter((o) => o.userData.sectionRoom === "garden");
      const glows = (window.card.renderer.lamps.get("light.hall") ?? []).filter((x) => x.visible).length;
      return { pieces: garden.length, glows };
    });
    assert(scene.pieces > 10, `pieces along the lines: ${JSON.stringify(scene)}`);
    assert(scene.glows > 10, `the strip's glow along its line: ${JSON.stringify(scene)}`);
    await shot(page, "demo-path-hedge-strip");
    assert(errors.length === 0, errors.join(" | "));
  });
});
