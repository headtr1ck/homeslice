// rooms on their own floor height (floor_level): drawn, labelled and edited
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const model = {
  schema: 2,
  id: "demo",
  name: "Split",
  outline: "auto",
  levels: [
    {
      id: "ground",
      rooms: [
        { id: "kitchen", area_id: "kitchen", rect: [0, 0, 5, 4], floor: "tile_white" },
        { id: "living", area_id: "living_room", rect: [5, 0, 6, 7], floor_level: -0.45, lights: [{ entity: "light.living_room", at: [3, 3.5] }], furniture: [{ type: "sofa", at: [3, 5] }] },
        { id: "study", rect: [0, 4, 5, 3], floor_level: 0.5, furniture: [{ type: "desk", at: [1.5, 0.7] }] },
      ],
      walls: [{ between: ["kitchen", "living"], type: "open" }],
      openings: [{ room: "living", side: "south", at: 1.5, width: 2.4, type: "door", style: "sliding_glass" }],
    },
  ],
};

test.describe.serial("rooms on their own floor height", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("furniture stands on the room's floor, below or above the others", async () => {
    const { page, errors } = await open("dev/fixtures/demo-hass.json", {}, undefined, (f) => ({ ...f, model }));
    const heights = await page.evaluate(() =>
      Object.fromEntries(window.card.renderer.levels[0].group.children.filter((c) => c.userData.sectionRoom).map((c) => [c.userData.sectionRoom, Math.round(c.position.y * 100) / 100])),
    );
    assert(heights.living === -0.45 && heights.study === 0.5, JSON.stringify(heights));
    assert((await page.evaluate(() => window.card._issues.length)) === 0, "problems in the house");
    await shot(page, "card-floor-heights");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the editor sets it, and the plan shows it", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), { ...loadFixture("dev/fixtures/demo-hass.json"), model });
    await page.evaluate(() => (window.panel._room = "kitchen"));
    const field = page.locator("homeslice-panel input[data-floor-level]");
    await field.fill("-9");
    await field.press("Tab");
    // as low as it goes
    await page.waitForFunction(() => window.panel._model.levels[0].rooms[0].floor_level === -3);
    await field.fill("-0.3");
    await field.press("Tab");
    await page.locator("homeslice-panel text.room-area", { hasText: "↓ 0.30 m" }).waitFor();
    await shot(page, "editor-floor-height");
    // outside there is no such thing
    await page.locator("homeslice-panel select").filter({ has: page.locator('option[value="outdoor"]') }).first().selectOption("outdoor");
    await page.waitForFunction(() => !("floor_level" in window.panel._model.levels[0].rooms[0]) || window.panel._model.levels[0].rooms[0].floor_level === undefined);
    await page.close();
  });

  test("steps to the higher room: walking goes up them", async () => {
    const steps = { ...model, vertical: [{ id: "steps", rect: [5, 1, 0.6, 2], from: "ground", to: "ground" }] };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", {}, undefined, (f) => ({ ...f, model: steps }));
    const eyes = await page.evaluate(() =>
      [6.5, 5.45, 5.15, 4.5].map((x) => {
        window.card.renderer.setWalk({ levelId: "ground", at: [x, 2], yaw: 270, pitch: 0 });
        return Math.round((window.card.renderer.camera.position.y - window.card.renderer.levels[0].group.position.y) * 100) / 100;
      }),
    );
    assert(eyes.join() === "1.15,1.3,1.45,1.6", `eyes at ${eyes}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the editor: a short stair at the edge becomes steps, with their height and number", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), { ...loadFixture("dev/fixtures/demo-hass.json"), model });
    await page.locator('homeslice-panel aside.tools button[data-tool="opening"], homeslice-panel aside.tools button[data-tool="stairs"]').first().waitFor();
    await page.keyboard.press("s");
    const at = (x, y) =>
      page.evaluate(([x, y]) => {
        const svg = window.panel.shadowRoot.querySelector("svg.plan").getBoundingClientRect();
        const [a, b] = window.panel.toScreen([x, y]);
        return [svg.left + a, svg.top + b];
      }, [x, y]);
    await page.mouse.move(...(await at(5, 1)));
    await page.mouse.down();
    await page.mouse.move(...(await at(5.3, 2)), { steps: 4 });
    await page.mouse.move(...(await at(5.6, 3)), { steps: 4 });
    await page.mouse.up();
    await page.locator("homeslice-panel [data-steps-climb]", { hasText: "0.45 m up in 3 steps" }).waitFor();
    assert((await page.evaluate(() => window.panel._model.vertical[0].to)) === "ground", "stairs to another floor");
    const count = page.locator("homeslice-panel input[data-stair-steps]");
    await count.fill("4");
    await count.press("Tab");
    await page.locator("homeslice-panel [data-steps-climb]", { hasText: "4 steps" }).waitFor();
    await shot(page, "editor-steps");
    // wider by its corner, no deeper than it was
    await page.mouse.move(...(await at(5.6, 3)));
    await page.mouse.down();
    await page.mouse.move(...(await at(5.6, 3.3)), { steps: 3 });
    await page.mouse.move(...(await at(5.4, 3.8)), { steps: 4 });
    await page.mouse.up();
    const [, , depth, width] = await page.evaluate(() => window.panel._model.vertical[0].rect);
    assert(depth < 0.55 && width > 2.5, `steps ${depth} deep, ${width} wide`);
    await page.close();
  });
});
