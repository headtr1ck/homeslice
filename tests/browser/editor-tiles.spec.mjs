// light tiles laid out as they hang on the wall: tapped on and off, the piece as large as its tiles; their lamp's colour on the wall
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("light tiles", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("tapped on and off in the editor: those there are stay where they hang", async () => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.model.levels[0].rooms.find((r) => r.id === "living").furniture = [
      { type: "wall_lamp", model: "modern:light_tiles", mount: "wall", at: [3, 0.2], size: [0.3, 0.03], height: 0.15, elevation: 1.4, options: { shape: "squares" }, tiles: [[0, 0], [1, 0]] },
    ];
    await page.evaluate((f) => window.setupPanel(f), fixture);
    await page.waitForTimeout(600);
    await page.locator("homeslice-panel .hint-bar .close").click().catch(() => {});
    await page.evaluate(() => (window.panel._furn = { room: "living", index: 0 }));
    const tile = (id) => page.locator(`homeslice-panel .inspector [data-tile="${id}"]`);
    const piece = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[0]);
    await tile("0,0").waitFor({ timeout: 30000 });
    assert((await page.locator("homeslice-panel .inspector .tile.on").count()) === 2, "not the tiles it has");
    // one to the left: wider by a tile, its middle half a tile to the left; one below: lower by a tile
    await tile("-1,0").click();
    let f = await piece();
    assert(f.tiles.length === 3 && f.size[0] === 0.45 && f.at[0] === 2.925 && f.elevation === 1.4, JSON.stringify(f));
    await tile("1,-1").click();
    f = await piece();
    assert(f.tiles.length === 4 && f.height === 0.3 && f.elevation === 1.25 && f.at[0] === 2.925, JSON.stringify(f));
    await shot(page, "editor-light-tiles");
    await tile("1,-1").click();
    f = await piece();
    assert(f.tiles.length === 3 && f.height === 0.15 && f.elevation === 1.4, JSON.stringify(f));
    // turned: as high as it was wide; another shape: its own first figure
    await page.locator('homeslice-panel .inspector [data-option="turn"] [data-value="upright"]').click();
    f = await piece();
    assert(f.size[0] === 0.15 && f.height === 0.45, JSON.stringify(f));
    await page.locator('homeslice-panel .inspector [data-option="shape"] [data-value="lines"]').click();
    f = await piece();
    assert(!f.tiles && (await page.locator("homeslice-panel .inspector .tile.on").count()) === 12, JSON.stringify(f));
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("they shine on the wall in their lamp's colour, and light no room", async () => {
    const edit = (f) => {
      f.states["light.tiles"] = { entity_id: "light.tiles", state: "on", attributes: { friendly_name: "Tiles", rgb_color: [40, 90, 255], brightness: 255, color_mode: "rgb", supported_color_modes: ["rgb"] } };
      // (no other lamp is on)
      for (const [id, s] of Object.entries(f.states)) if (id.startsWith("light.") && id !== "light.tiles") s.state = "off";
      f.model.levels[0].rooms.find((r) => r.id === "living").furniture = [{ type: "wall_lamp", model: "modern:light_tiles", mount: "wall", at: [3, 0.2], size: [0.8, 0.03], height: 0.4, elevation: 1.4, entity: "light.tiles" }];
      return f;
    };
    const { page, errors } = await open("dev/fixtures/demo-hass.json", { level: "ground" }, { width: 900, height: 700 }, edit);
    const shine = () =>
      page.evaluate(() => {
        const r = window.card.renderer;
        const m = r.pieceShines.get("light.tiles")?.[0];
        return m && { visible: m.visible, blue: m.color.b > 2 * m.color.r, pool: (r.lamps.get("light.tiles") ?? []).some((x) => x.visible), floor: r.floors.get("ground/living").material.emissive.getHex() };
      });
    let s;
    for (let i = 0; i < 60 && !s?.visible; i++) (await page.waitForTimeout(250), (s = await shine()));
    assert(s?.visible && s.blue && !s.pool && !s.floor, JSON.stringify(s));
    await page.evaluate(() => {
      const hass = window.card.hass;
      window.card.hass = { ...hass, states: { ...hass.states, "light.tiles": { ...hass.states["light.tiles"], state: "off", attributes: { friendly_name: "Tiles" } } } };
    });
    await page.waitForFunction(() => !window.card.renderer.pieceShines.get("light.tiles")[0].visible, null, { timeout: 15000 });
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("a neon sign says what one types, as wide as the words", async () => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.model.levels[0].rooms.find((r) => r.id === "living").furniture = [{ type: "wall_lamp", model: "modern:neon_sign", mount: "wall", at: [3, 0.2], size: [0.8, 0.04], height: 0.36, elevation: 1.4, options: { sign: "text" } }];
    await page.evaluate((f) => window.setupPanel(f), fixture);
    await page.waitForTimeout(600);
    await page.locator("homeslice-panel .hint-bar .close").click().catch(() => {});
    await page.evaluate(() => (window.panel._furn = { room: "living", index: 0 }));
    const field = page.locator("homeslice-panel .inspector [data-sign-text]");
    const piece = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[0]);
    await field.fill("Game over, 你好");
    await field.blur();
    const long = await piece();
    assert(long.text === "Game over, 你好" && long.size[0] > 1.2 && long.height === 0.36, JSON.stringify(long));
    await field.fill("");
    await field.blur();
    const none = await piece();
    assert(none.text === undefined && Math.abs(none.size[0] - 0.8) < 0.03, JSON.stringify(none));
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });
});
