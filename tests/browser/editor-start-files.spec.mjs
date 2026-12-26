// the start screen's files: what it reads, each a tile with what comes in; a CAD drawing
// (DXF) picked on its tile becomes the house's rooms; a file dropped on the tiles is read too;
// an iPhone room scan (RoomPlan's USDZ, or its JSON) becomes a room with its door and furniture
import { test } from "@playwright/test";
import { strToU8, zipSync } from "three/examples/jsm/libs/fflate.module.js";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

// a scanned room 4 × 3 m inside: four walls, a door, a sofa, as RoomPlan's parametric USDZ has them
const part = (name, [w, h, d], [x, y, z], turn = 0) => {
  const p = [-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2];
  const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `(${p[i & 1 ? 3 : 0]}, ${p[i & 2 ? 4 : 1]}, ${p[i & 4 ? 5 : 2]})`).join(", ");
  return `def Xform "${name}" {
    double3 xformOp:translate = (${x}, ${y}, ${z})
    float xformOp:rotateY = ${turn}
    uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateY"]
    def Mesh "${name}_mesh" {
      point3f[] points = [${pts}]
      int[] faceVertexCounts = [4, 4, 4, 4, 4, 4]
      int[] faceVertexIndices = [0, 2, 3, 1, 4, 5, 7, 6, 0, 1, 5, 4, 2, 6, 7, 3, 0, 4, 6, 2, 1, 3, 7, 5]
    }
  }`;
};
const USDA = `#usda 1.0
def Xform "Room" {
  ${part("Wall0", [4, 2.4, 0.01], [2, 1.2, 0])}
  ${part("Wall1", [4, 2.4, 0.01], [2, 1.2, 3])}
  ${part("Wall2", [3, 2.4, 0.01], [0, 1.2, 1.5], 90)}
  ${part("Wall3", [3, 2.4, 0.01], [4, 1.2, 1.5], 90)}
  ${part("Door0", [0.9, 2, 0.01], [1, 1, 3])}
  ${part("Sofa0", [2, 0.8, 0.9], [2, 0.4, 0.6])}
}`;
const USDZ = Buffer.from(zipSync({ "Room.usda": strToU8(USDA) }));

// a 10 × 8 m flat in millimetres: 360 mm outside walls, 120 mm between kitchen and living room
const pair = (code, value) => `${code}\n${value}`;
const poly = (pts) => [pair(0, "LWPOLYLINE"), pair(70, 1), ...pts.flatMap(([x, y]) => [pair(10, x), pair(20, y)])].join("\n");
const text = (x, y, t) => [pair(0, "TEXT"), pair(10, x), pair(20, y), pair(1, t)].join("\n");
const DXF = [pair(0, "SECTION"), pair(2, "HEADER"), pair(9, "$INSUNITS"), pair(70, 4), pair(0, "ENDSEC"), pair(0, "SECTION"), pair(2, "ENTITIES"),
  poly([[0, 0], [10000, 0], [10000, 8000], [0, 8000]]),
  poly([[360, 360], [4940, 360], [4940, 7640], [360, 7640]]), poly([[5060, 360], [9640, 360], [9640, 7640], [5060, 7640]]),
  text(2000, 4000, "Kitchen"), text(7000, 4000, "Living room"), pair(0, "ENDSEC"), pair(0, "EOF")].join("\n");

test.describe.serial("editor, the start screen's files", () => {
  let page, errors;
  const box = () => page.locator('homeslice-panel section[data-start="file"]');
  const fresh = async () => {
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const fixture = loadFixture("dev/fixtures/demo-hass.json");
    fixture.model = null;
    await page.evaluate((f) => window.setupPanel(f), fixture);
    await box().waitFor();
  };
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await fresh();
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("closed: what it reads as chips; open: a tile per kind of file, saying what comes in", async () => {
    const chips = await box().locator(".file-chips span").allTextContents();
    assert(JSON.stringify(chips) === JSON.stringify(["Homeslice backup", "House file", "Sweet Home 3D", "iPhone room scan", "CAD drawing", "SVG floor plan", "Another floor-plan card"]), `chips: ${chips}`);
    await box().locator("button.start-head").click();
    const tiles = box().locator(".file-kind");
    assert((await tiles.count()) === 7, `tiles: ${await tiles.count()}`);
    assert((await box().locator(".file-chips").count()) === 0, "chips still shown under the tiles");
    const dxf = box().locator('[data-file-kind="dxf"]');
    assert((await dxf.textContent()).includes("Save a DWG as DXF first"), `dxf tile: ${await dxf.textContent()}`);
    assert((await dxf.locator("input").getAttribute("accept")) === ".dxf", "the DXF tile picks other files");
    assert((await box().locator("input[data-start-file]").getAttribute("accept")).includes(".dxf"), "the general picker misses DXF");
    await shot(page, "editor-start-files");
  });

  test("a CAD drawing picked on its tile: the house's rooms, named by their labels", async () => {
    await box().locator('[data-file-kind="dxf"] input').setInputFiles({ name: "plan.dxf", mimeType: "application/dxf", buffer: Buffer.from(DXF) });
    await page.waitForFunction(() => window.panel._model?.levels?.[0]?.rooms?.length === 2, null, { timeout: 30000 });
    const names = await page.evaluate(() => window.panel._model.levels[0].rooms.map((r) => r.name));
    assert(JSON.stringify(names) === '["Kitchen","Living room"]', `rooms: ${names}`);
  });

  test("a file dropped on the tiles is read too", async () => {
    await fresh();
    await box().locator("button.start-head").click();
    await box().locator(".file-kinds").evaluate((el, dxf) => {
      const dt = new DataTransfer();
      dt.items.add(new File([dxf], "flat.dxf"));
      el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, DXF);
    await page.waitForFunction(() => window.panel._model?.levels?.[0]?.rooms?.length === 2, null, { timeout: 30000 });
    assert(errors.length === 0, errors.join("\n"));
  });

  test("an iPhone room scan picked on its tile: the room, its door and its sofa", async () => {
    await fresh();
    await box().locator("button.start-head").click();
    await box().locator('[data-file-kind="scan"] input').setInputFiles({ name: "Room.usdz", mimeType: "model/vnd.usdz+zip", buffer: USDZ });
    await page.waitForFunction(() => window.panel._model?.levels?.[0]?.rooms?.length === 1, null, { timeout: 30000 });
    const level = await page.evaluate(() => window.panel._model.levels[0]);
    assert(level.openings?.length === 1 && level.openings[0].type === "door", `door: ${JSON.stringify(level.openings)}`);
    assert(level.rooms[0].furniture?.[0]?.type === "sofa", `sofa: ${JSON.stringify(level.rooms[0].furniture)}`);
    await shot(page, "editor-start-scan");
    assert(errors.length === 0, errors.join("\n"));
  });
});
