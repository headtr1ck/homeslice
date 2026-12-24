// demo house, pieces on walls: see-through while the card cuts their wall down
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, pieces on walls", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    // on the living room's south wall: a TV, and a lamp standing on a board (it hangs on nothing)
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { level: "ground", view: { furniture: "detailed", focus: { azimuth: 180, elevation: 45 } } }, undefined, (f) => {
      const model = structuredClone(f.model);
      // (its awning would hide the wall)
      for (const r of model.levels[0].rooms) delete r.awning;
      model.levels[0].rooms.find((r) => r.id === "living").furniture = [
        { type: "tv", model: "modern:tv_wall", at: [4.2, 5.75], rotation: 180, size: [1.2, 0.08], height: 0.7, elevation: 1, mount: "wall", entity: "media_player.living_room_tv" },
        { type: "shelf", at: [6.8, 5.6], rotation: 180, size: [1.2, 0.4], height: 0.75 },
        { type: "table_lamp", at: [6.8, 5.65], rotation: 180, size: [0.25, 0.25], height: 0.4, elevation: 0.75, mount: "wall" },
      ];
      return { ...f, model };
    }));
    await page.evaluate(() => window.card.renderer.modelsReady());
  });
  test.afterAll(async () => {
    await page?.close();
  });

  /** The view from a side (degrees): the pieces see-through, their outlines, how the TV's parts are drawn. */
  const from = (azimuth) =>
    page.evaluate((azimuth) => {
      const r = window.card.renderer;
      r.orientation = { ...r.orientation, azimuth };
      r.draw();
      const tv = r.linked.find((o) => o.userData.entity === "media_player.living_room_tv");
      const opacity = [];
      tv.traverse((o) => o.isMesh && opacity.push(o.material.opacity));
      return { faded: r.fadedHanging, hanging: r.hanging.length, edges: tv.userData.edges?.length ?? 0, least: Math.min(...opacity), most: Math.max(...opacity) };
    }, azimuth);

  test("a TV on the wall turned to the viewer is see-through with an outline, on the far wall solid", async () => {
    const near = await from(180);
    assert(near.hanging === 1, `hanging on a wall: ${JSON.stringify(near)}`);
    assert(near.faded === 1 && near.edges > 0 && near.most < 0.3, `on the cut wall: ${JSON.stringify(near)}`);
    await shot(page, "demo-hanging");
    const far = await from(0);
    assert(far.faded === 0 && far.edges === 0 && far.most === 1, `on the wall behind: ${JSON.stringify(far)}`);
    assert(errors.length === 0, errors.join(" | "));
  });
});
