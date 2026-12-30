// walls in one piece: no fine lines where their parts meet (beside, above and below a window, at the height near walls are cut, in corners)
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

/** One room with a window in its north wall, a wall across it, nothing else to see. */
const room = (f) => {
  f.model = { schema: 2, id: f.model.id, name: "Walls", levels: [{ id: "g", name: "Ground", height: 2.6, outline: { rect: [0, 0, 9, 4] }, rooms: [{ id: "a", rect: [0, 0, 6, 4] }, { id: "b", rect: [6, 0, 3, 4] }], openings: [{ room: "a", side: "north", at: 2, width: 1.6, sill: 0.9, height: 1.1 }] }] };
  return f;
};

test("no lines on a wall where its parts meet", async ({ browser }) => {
  setBrowser(browser);
  const { page, errors } = await open("dev/fixtures/demo-hass.json", { labels: false, controls: [], hide: ["light"], view: { azimuth: 200, elevation: 40 } }, { width: 1300, height: 900 }, room);
  await page.waitForTimeout(500);
  // patches of the wall's inside face and of the tops of the walls, each of one colour: [from, to] as [x, y, height]
  const patches = {
    "left of the window, above it": [[1.7, 0.2, 2.1], [2.3, 0.2, 2.5]],
    "right of the window, above it": [[3.3, 0.2, 2.1], [3.9, 0.2, 2.5]],
    "at the height it is cut": [[0.8, 0.2, 0.3], [1.6, 0.2, 0.6]],
    "the top beside the window": [[1.7, -0.1, 2.6], [3.9, 0.1, 2.6]],
    "the top where a wall meets it": [[5.7, -0.1, 2.6], [6.3, 0.1, 2.6]],
  };
  const image = (await page.screenshot()).toString("base64");
  const seen = await page.evaluate(
    async ([image, patches]) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      const box = window.card.shadowRoot.querySelector("canvas").getBoundingClientRect();
      return Object.entries(patches).map(([name, [a, b]]) => {
        const colours = new Map();
        const n = 160;
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n / 4; j++) {
            const [u, v] = [i / n, (j * 4) / n];
            // (along the wall, and up it or across its top)
            const p = window.card.renderer.project("g", [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * v], a[2] + (b[2] - a[2]) * v);
            const c = ctx.getImageData(Math.floor(box.x + p.x), Math.floor(box.y + p.y), 1, 1).data;
            const grey = c[0] + c[1] + c[2];
            colours.set(grey, (colours.get(grey) ?? 0) + 1);
          }
        const usual = [...colours].sort((x, y) => y[1] - x[1])[0][0];
        return [name, usual, Math.max(...[...colours.keys()].map((g) => Math.abs(g - usual)))];
      });
    },
    [image, patches],
  );
  await shot(page, "wall-seams");
  for (const [name, usual, off] of seen) assert(usual > 300 && off <= 9, `a line ${name}: ${JSON.stringify(seen)}`);
  assert(errors.length === 0, errors.join(" | "));
  await page.close();
});
