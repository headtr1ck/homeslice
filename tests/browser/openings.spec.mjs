// doors and windows: every kind opens to its side, left and right; designs, colours and shutters in the editor
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
/** The kinds with leaves of one side: turned or folded towards their hinges, or slid away from them. */
const HINGED = [["single", "bar", 1], ["glass", "bands", 1], ["entrance_sidelight", undefined, 1.4], ["dutch", "panels_4", 0.9], ["folding", "slim", 3], ["folding", "louvers", 1.4], ["sidelights", "craftsman", 1.7], ["pivot", "slats", 1.4]];
const SLIDING = [["sliding", "fluted", 1], ["sliding_glass", undefined, 1.8], ["sliding_glass", "shoji", 1.8], ["lift_slide", "slim", 2.4], ["sliding_triple", "fluted", 1.8], ["barn", "braced", 1]];

/** A long room with these doors in its north wall (left is west), each with a contact. */
const doors = (hinge) => (f) => {
  let x = 1.5;
  const openings = [...HINGED, ...SLIDING].map(([style, design, width], i) => {
    const contact = `binary_sensor.door_${i}`;
    f.states[contact] = { entity_id: contact, state: "off", attributes: { device_class: "door" } };
    const o = { id: `d${i}`, room: "a", side: "north", at: Math.round(x * 100) / 100, width, type: "door", style, ...(design ? { design } : {}), hinge, contact };
    x += width + 1.4;
    return o;
  });
  f.model = { schema: 2, id: f.model.id, name: "Doors", levels: [{ id: "ground", name: "Ground", elevation: 0, height: 2.8, outline: { rect: [0, 0, x, 4] }, rooms: [{ id: "a", name: "A", rect: [0, 0, x, 4] }], openings }] };
  return f;
};

test.describe.serial("doors and windows", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("every kind of door opens to its side, left and right", async () => {
    for (const hinge of ["left", "right"]) {
      const { page, errors } = await open(fixture, { labels: false, level: "ground", view: { focus: { elevation: 24, azimuth: 180 } } }, { width: 1500, height: 500 }, doors(hinge));
      const count = HINGED.length + SLIDING.length;
      const boxes = () => page.evaluate((n) => Array.from({ length: n }, (_, i) => window.card.renderer.leafState(`d${i}`).map((l) => [l.box.min.x, l.box.max.x, l.box.min.z, l.box.max.z])), count);
      const closed = await boxes();
      await page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.card.hass.setState(`binary_sensor.door_${i}`, "on", { device_class: "door" });
      }, count);
      await page.waitForFunction((n) => Array.from({ length: n }, (_, i) => window.card.renderer.leafState(`d${i}`)).every((l) => l.every((x) => x.open === 1)), count, { timeout: 30000 });
      const opened = await boxes();
      [...HINGED, ...SLIDING].forEach(([style, design, width], i) => {
        const span = (l) => [Math.min(...l.map((b) => b[0])), Math.max(...l.map((b) => b[1]))];
        const [was, is] = [span(closed[i]), span(opened[i])];
        const say = `${style} ${design} ${hinge}: ${was} → ${is}`;
        const slides = i >= HINGED.length;
        // where the leaves are, from the side the hinges are on (0) to the other (1)
        const at = (x) => (hinge === "left" ? x - was[0] : was[1] - x) / (was[1] - was[0]);
        const [near, far] = [at(is[0]), at(is[1])].sort((a, b) => a - b);
        if (slides) assert(near > 0.45, `${say}: it doesn't slide away`);
        // (leaves folded together, and what a pivot leaves on its hinges' side, take some room)
        else assert(near > -0.25 && far < 0.45, `${say}: it isn't open on its hinges' side`);
        const deep = Math.max(...opened[i].map((b) => b[3])) - Math.min(...opened[i].map((b) => b[2]));
        assert(slides ? deep < 0.4 : deep > Math.min(0.6, width * 0.5), `${say}: ${deep} deep`);
      });
      await shot(page, `doors-open-${hinge}`);
      assert(errors.length === 0, errors.join(" | "));
      await page.close();
    }
  });

  test("the editor: a door from another part of the world, its design, top, colour and side; a window's shutters", async () => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    const f = loadFixture(fixture);
    f.model.levels[0].openings.push({ room: "living", side: "west", at: 0.6, width: 1, type: "door" });
    await page.evaluate((f) => window.setupPanel(f), f);
    await page.waitForTimeout(600);
    await page.locator("homeslice-panel .hint-bar .close").click().catch(() => {});
    // the library: groups by where they are from, each preset with its picture
    await page.locator('homeslice-panel aside.tools button[data-group="openings"]').click();
    await page.locator('homeslice-panel .sub-tools button[data-sub-tool="opening"]').click();
    const pictures = await page.locator("homeslice-panel .library.openings .opening-icon").evaluateAll((l) => l.map((x) => x.children.length));
    assert(pictures.length > 75 && pictures.every((n) => n > 0), `pictures: ${pictures}`);
    await shot(page, "editor-openings-library");
    const index = f.model.levels[0].openings.length - 1;
    const door = () => page.evaluate((i) => window.panel._model.levels[0].openings[i], index);
    await page.evaluate((index) => (window.panel._opening = { src: { kind: "level", index }, room: "living" }), index);
    const inspector = page.locator("homeslice-panel .inspector");
    // the group it is in is open, the others one click away
    assert(await inspector.locator('.opening-kinds button[data-preset="door"]').isVisible(), "its own group is folded");
    await inspector.locator("details", { has: page.locator('button[data-preset="door_georgian"]') }).locator("summary").click();
    await inspector.locator('button[data-preset="door_georgian"]').click();
    let o = await door();
    assert(o.design === "panels_6" && o.head === "fanlight" && o.color === "black" && o.width === 1.05, `georgian: ${JSON.stringify(o)}`);
    await inspector.locator('button[data-design="slats"]').click();
    await inspector.locator('select[data-opening="head"]').selectOption("transom");
    await inspector.locator('button[data-color="walnut"]').click();
    await inspector.locator("button[data-side]").click();
    o = await door();
    assert(o.design === "slats" && o.head === "transom" && o.color === "walnut" && o.hinge === "right", `made one's own: ${JSON.stringify(o)}`);
    assert((await inspector.locator("[data-design-name]").textContent()) === "Slats", "the design's name");
    assert((await inspector.locator('[data-finish-name="opening"]').textContent()) === "Walnut", "the colour's name");
    await page.waitForTimeout(500);
    await shot(page, "editor-opening-design");
    // its design's own colour isn't written
    await inspector.locator('button[data-color="oak"]').click();
    assert((await door()).color === undefined, `oak slats: ${JSON.stringify(await door())}`);
    // a sliding one says which way
    await inspector.locator("details", { has: page.locator('button[data-preset="door_barn"]') }).locator("summary").click();
    await inspector.locator('button[data-preset="door_barn"]').click();
    assert(/Slides to the left/.test(await inspector.locator("button[data-side]").textContent()), "which way it slides");
    // a window's shutters
    await inspector.locator("details", { has: page.locator('button[data-preset="window_bars"]') }).locator("summary").click();
    await inspector.locator('button[data-preset="window_bars"]').click();
    await inspector.locator('select[data-opening="shutters"]').selectOption("green");
    o = await door();
    assert(o.design === "cross" && o.shutters === "green" && o.type === undefined, `shutters: ${JSON.stringify(o)}`);
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });
});
