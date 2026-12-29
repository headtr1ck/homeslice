// textures from outside on furniture: the "+" beside a piece's finishes, Poly Haven's and pictures of one's own
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, textures from outside", () => {
  let page, errors, picture;
  const inspector = (what) => page.locator(`homeslice-panel .inspector ${what}`);
  const piece = (index) => page.evaluate((i) => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[i], index);
  const select = async (index) => {
    await page.evaluate((index) => (window.panel._furn = { room: "living", index }), index);
    await inspector("[data-finish-name]").first().waitFor({ timeout: 30000 });
  };

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    // a picture whose edges don't meet: dark on the left, light on the right, twice as wide as high
    picture = Buffer.from(
      await page.evaluate(() => {
        const c = Object.assign(document.createElement("canvas"), { width: 128, height: 64 });
        const g = c.getContext("2d");
        const to = g.createLinearGradient(0, 0, 128, 0);
        to.addColorStop(0, "#204060");
        to.addColorStop(1, "#f0c040");
        g.fillStyle = to;
        g.fillRect(0, 0, 128, 64);
        return c.toDataURL("image/png").split(",")[1];
      }),
      "base64",
    );
    const image = (route) => route.fulfill({ contentType: "image/png", body: picture });
    await page.route("**/api/homeslice/photos/**", image);
    await page.route("https://cdn.polyhaven.com/**", image);
    await page.route("**/homeslice_assets/textures/**", (route) => (route.request().url().endsWith("info.json") ? route.fulfill({ json: { size: [3, 3] } }) : image(route)));
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.model.levels[0].rooms.find((r) => r.id === "living").furniture = [
      { type: "shelf", model: "modern:sideboard", at: [2.4, 0.4], size: [1.6, 0.45], height: 0.8 },
      { type: "rug", model: "modern:rug", at: [3, 4], size: [2.4, 1.2] },
      { type: "car", model: "modern:car_suv", at: [6, 5] },
    ];
    await page.evaluate((f) => window.setupPanel(f), fixture);
    await page.waitForTimeout(600);
    await page.locator("homeslice-panel .hint-bar .close").click().catch(() => {});
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("the finish's name shows beside its dots, and that of the one under the mouse", async () => {
    await select(0);
    const name = inspector('[data-finish-name="finish"]');
    assert((await name.textContent()) === "Oak", await name.textContent());
    await inspector('[data-finish="teak"]').hover();
    assert((await name.textContent()) === "Teak", await name.textContent());
    await page.mouse.move(5, 5);
    assert((await name.textContent()) === "Oak", await name.textContent());
    await inspector('[data-finish="walnut"]').click();
    await page.mouse.move(5, 5);
    assert((await name.textContent()) === "Walnut" && (await piece(0)).finish === "walnut", await name.textContent());
  });

  test("a texture of Poly Haven's on a sideboard", async () => {
    await inspector('[data-texture-add="finish"]').click();
    const list = inspector(".texture-panel [data-finish]");
    await list.first().waitFor();
    // wood first for a piece of wood
    assert((await list.first().getAttribute("data-finish")) === "polyhaven:wood_floor", await list.first().getAttribute("data-finish"));
    await list.first().click();
    await page.waitForFunction(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[0].finish === "polyhaven:wood_floor");
    assert(await page.evaluate(() => window.panel.hass.fetched.includes("texture:wood_floor")), "not downloaded");
    assert((await inspector('[data-finish-name="finish"]').textContent()) === "Poly Haven · Wood Floor", await inspector('[data-finish-name="finish"]').textContent());
    assert(await inspector('.finishes [data-finish="polyhaven:wood_floor"].active').count(), "no dot of its own");
    // a built-in finish again, by its dot
    await inspector('.finishes [data-finish="oak"]').click();
    assert((await piece(0)).finish === undefined, JSON.stringify(await piece(0)));
  });

  test("a picture of one's own: uploaded, as wide as it is, offered for other pieces", async () => {
    await inspector('.texture-panel [data-finish-source="custom"]').click();
    await inspector(".texture-upload input").setInputFiles({ name: "Old oak.png", mimeType: "image/png", buffer: picture });
    await page.waitForFunction(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[0].finish?.startsWith("photo:"));
    const file = (await piece(0)).finish.slice(6).split("@")[0];
    assert((await piece(0)).finish === `photo:${file}@1` && file.startsWith("old-oak-"), (await piece(0)).finish);
    assert((await inspector('[data-finish-name="finish"]').textContent()) === "Old oak", await inspector('[data-finish-name="finish"]').textContent());
    const width = inspector("[data-texture-width]");
    await width.fill("0.6");
    await width.blur();
    assert((await piece(0)).finish === `photo:${file}@0.6`, (await piece(0)).finish);
    // drawn at that size, half as high; mirrored, as its edges don't meet
    const drawn = () =>
      page.evaluate(() => {
        let found = null;
        window.panel.renderer?.object.traverse((o) => {
          for (const m of [o.material].flat()) if (m?.map?.image instanceof HTMLImageElement) found = { repeat: m.map.repeat.toArray().map((x) => Math.round(x * 100) / 100), wrap: m.map.wrapS };
        });
        return found;
      });
    let is = null;
    for (let i = 0; i < 40 && !is; i++) (await page.waitForTimeout(250), (is = await drawn()));
    assert(is && is.repeat[0] === 1.67 && is.repeat[1] === 3.33 && is.wrap === 1002, `drawn: ${JSON.stringify(is)}`);
    await shot(page, "editor-own-texture");
    // a rug: the picture is offered, and a new one is as wide as the rug
    await select(1);
    await inspector('[data-texture-add="finish"]').click();
    await inspector(`.texture-panel [data-finish="photo:${file}@0.6"]`).click();
    assert((await piece(1)).finish === `photo:${file}@0.6`, JSON.stringify(await piece(1)));
    await inspector(".texture-upload input").setInputFiles({ name: "rug.png", mimeType: "image/png", buffer: picture });
    await page.waitForFunction(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living").furniture[1].finish?.startsWith("photo:rug-"));
    assert((await piece(1)).finish.endsWith("@2.4"), (await piece(1)).finish);
  });

  test("a floor takes a picture, too; a car, painted its own way, no texture", async () => {
    await select(2);
    assert((await inspector("[data-texture-add]").count()) === 0, "a texture offered for a car's paint");
    await page.evaluate(() => ((window.panel._furn = null), (window.panel._room = "living")));
    const floor = inspector('.finish-picker[data-surface="floor"]');
    await floor.locator("summary").click();
    await floor.locator('[data-finish-source="custom"]').click();
    await floor.locator('[data-finish^="photo:old-oak"]').click();
    const room = await page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "living"));
    assert(room.floor?.startsWith("photo:old-oak-"), room.floor);
    assert(errors.length === 0, errors.join(" | "));
  });
});
