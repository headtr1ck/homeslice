// what a tap (left click) and a long press (right click) on a room do: on its floor, its name and its button
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 1000, height: 1000 };
const controls = [{ items: ["floors"] }, { position: "below", items: ["rooms"] }];
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
/** Which room is on its own, and whose panel is open. */
const now = (page) => page.evaluate(() => `${window.card._only ?? "-"} ${window.card._popup?.key ?? "-"}`);
const is = async (page, expected, what) => {
  await settled(page);
  assert((await now(page)) === expected, `${what}: ${await now(page)}`);
};
/** A spot on a room's floor with no piece of furniture that has details of its own. */
const spot = (page, key) =>
  page.evaluate((key) => {
    const c = window.card;
    const box = c.shadowRoot.querySelector("canvas").getBoundingClientRect();
    const r = c.rooms.find((x) => x.key === key);
    const xs = r.room.polygon.map((p) => p[0]), ys = r.room.polygon.map((p) => p[1]);
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 12; j++) {
        const at = [Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 12, Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 12];
        const p = c.renderer.project(r.levelId, at, 0);
        if (!p || c.renderer.pickPiece(p.x, p.y) || c.renderer.pick(p.x, p.y) !== key) continue;
        const [x, y] = [box.x + p.x, box.y + p.y];
        if (c.shadowRoot.elementFromPoint(x, y)?.tagName === "CANVAS") return [x, y];
      }
    return null;
  }, key);
const name = (page, text) => page.locator("homeslice-card .label button.name", { hasText: text });
const button = (page, text) => page.locator('homeslice-card [data-control^="room:"]', { hasText: text }).first();

test.describe.serial("a tap and a long press on a room", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a tap opens the panel; a right click or a long press shows only the room, again: the house", async () => {
    const { page, errors } = await open(fixture, { controls, interactive: true, level: "ground" }, size, undefined, { icons: true });
    await settled(page);
    const floor = await spot(page, "ground/kitchen");
    assert(floor, "a free spot of the kitchen's floor");
    await page.mouse.click(...floor);
    await is(page, "- ground/kitchen", "a tap on the floor");
    await page.evaluate(() => window.card.closePopup());
    await page.mouse.click(...floor, { button: "right" });
    await is(page, "ground/kitchen -", "a right click on the floor");
    await page.mouse.click(...(await spot(page, "ground/kitchen")), { button: "right" });
    await is(page, "- -", "again");
    // the left button held on the floor is for turning the house, however slowly
    const [x, y] = await spot(page, "ground/kitchen");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.up();
    await is(page, "- -", "a drag");
    await page.evaluate(() => window.card.resetView());
    await settled(page);
    // its name, and its button below the house (then the name of the room shown alone)
    await name(page, "Kitchen").click({ button: "right" });
    await is(page, "ground/kitchen -", "a right click on the name");
    await name(page, "Kitchen").click({ delay: 700 });
    await is(page, "- -", "a long press on the name");
    await name(page, "Kitchen").click();
    await is(page, "- ground/kitchen", "a tap on the name");
    await page.evaluate(() => window.card.closePopup());
    await button(page, "Bedroom").click({ button: "right" });
    await is(page, "first/bedroom -", "a right click on a button");
    await button(page, "Living Room").click({ delay: 700 });
    await is(page, "ground/living -", "a long press on another room's");
    await button(page, "Living Room").click();
    await is(page, "ground/living ground/living", "a tap on it");
    await page.evaluate(() => window.card.closePopup());
    // a phone's long press sends a right click as well: once is enough
    await page.evaluate(() => { window.card.roomAct("ground/living", "hold"); window.card.roomAct("ground/living", "hold"); });
    await is(page, "- -", "both at once");
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("with a finger: a long press on the floor and on the name shows only the room, a pinch doesn't", async () => {
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 420, height: 800 } });
    const { page, errors } = await open(fixture, { controls, interactive: true, level: "ground" }, null, undefined, {}, context);
    await settled(page);
    const cdp = await context.newCDPSession(page);
    const touch = (type, ...points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const hold = async (p) => {
      await touch("touchStart", p);
      await page.waitForTimeout(900);
      await touch("touchEnd");
    };
    await hold(await spot(page, "ground/kitchen"));
    await is(page, "ground/kitchen -", "a long press on the floor");
    await hold(await spot(page, "ground/kitchen"));
    await is(page, "- -", "again");
    const box = await name(page, "Kitchen").boundingBox();
    await hold([box.x + box.width / 2, box.y + box.height / 2]);
    await is(page, "ground/kitchen -", "a long press on the name");
    await page.locator("homeslice-card [data-leave-only]").tap();
    await is(page, "- -", "the ×");
    const [x, y] = await spot(page, "ground/kitchen");
    await touch("touchStart", [x, y], [x + 60, y]);
    for (let d = 5; d <= 30; d += 5) await touch("touchMove", [x - d, y], [x + 60 + d, y]);
    await page.waitForTimeout(700);
    await touch("touchEnd");
    await is(page, "- -", "a pinch");
    assert(errors.length === 0, errors.join(" | "));
    await context.close();
  });

  test("a lamp or a piece keeps its details; the light's button opens the panel", async () => {
    const { page } = await open(fixture, { controls, level: "ground" }, size);
    await settled(page);
    await page.locator('homeslice-card .label button.lamp[aria-label$="Kitchen"]').click({ button: "right" });
    await is(page, "- ground/kitchen", "the light above the name");
    await page.close();
  });

  test("swapped, or nothing, as the card says; room_panel: false leaves rooms alone", async () => {
    const start = async (config) => {
      const o = await open(fixture, { controls, level: "ground", ...config }, size);
      await settled(o.page);
      return o.page;
    };
    let page = await start({ room_tap: "isolate", room_hold: "panel" });
    await name(page, "Kitchen").click();
    await is(page, "ground/kitchen -", "a tap shows only the room");
    await name(page, "Kitchen").click({ button: "right" });
    await is(page, "ground/kitchen ground/kitchen", "a right click opens the panel");
    await page.close();
    // close to it, the house round it stays; again: back to where it was
    page = await start({ room_tap: "highlight", level: undefined });
    const at = () => page.evaluate(() => [window.card._level, window.card.closeTo, window.card._only, window.card.renderer.model.levels.flatMap((l) => l.rooms).length].join());
    const house = await at();
    const count = house.split(",").at(-1);
    await name(page, "Kitchen").click();
    await is(page, "- -", "close to the kitchen");
    assert((await at()) === `ground,kitchen,,${count}`, `close to it: ${await at()}`);
    await button(page, "Bedroom").click();
    await settled(page);
    assert((await at()) === `first,bedroom,,${count}`, `then another: ${await at()}`);
    await button(page, "Bedroom").click({ button: "right" });
    await is(page, "first/bedroom -", "only it");
    await button(page, "Bedroom").click();
    await settled(page);
    assert((await at()) === `first,bedroom,,${count}`, `the house round it again: ${await at()}`);
    await button(page, "Bedroom").click();
    await settled(page);
    assert((await at()) === house, `again: ${await at()}, before ${house}`);
    await page.close();
    // from a floor back to it, and on a plan of all floors
    page = await start({ room_tap: "highlight", mode: "plan" });
    await name(page, "Kitchen").click();
    await settled(page);
    assert((await at()).startsWith("ground,kitchen,"), `on a plan: ${await at()}`);
    await name(page, "Kitchen").click();
    await settled(page);
    assert((await at()).startsWith("ground,,"), `all of the floor: ${await at()}`);
    await page.close();
    page = await start({ room_tap: "highlight", mode: "plan", floors: "all", level: undefined });
    await button(page, "Bedroom").click();
    await settled(page);
    assert((await at()).startsWith("first,bedroom,"), `on a plan of all floors: ${await at()}`);
    await button(page, "Bedroom").click();
    await settled(page);
    assert((await at()).startsWith(",,"), `all floors: ${await at()}`);
    await page.close();
    page = await start({ room_tap: "none", room_hold: "none" });
    await name(page, "Kitchen").click();
    await name(page, "Kitchen").click({ button: "right" });
    await is(page, "- -", "nothing");
    // another card can still ask for it
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("ll-custom", { detail: { homeslice: { room: "kitchen" } } })));
    await is(page, "- ground/kitchen", "asked by another card");
    await page.close();
    page = await start({ room_panel: false });
    await name(page, "Kitchen").click();
    await name(page, "Kitchen").click({ button: "right" });
    await is(page, "- -", "room_panel: false");
    await page.close();
    // one room on its own already: nothing to hide
    page = await start({ rooms: ["kitchen"] });
    await name(page, "Kitchen").click({ button: "right" });
    await is(page, "- -", "a card of one room");
    await page.close();
  });

  test("the card's editor has both", async () => {
    const page = await browser.newPage({ viewport: { width: 560, height: 1100 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", room_panel: false }), loadFixture(fixture));
    const select = (kind) => page.locator(`homeslice-card-editor select[data-room-action=${kind}]`);
    await page.locator('homeslice-card-editor details[data-section="controls"]').evaluate((d) => (d.open = true));
    assert((await select("room_tap").inputValue()) === "none" && (await select("room_hold").inputValue()) === "none", "room_panel: false: nothing");
    const config = () => page.evaluate(() => { const { room_tap, room_hold, room_panel } = window.editorConfigs.at(-1); return JSON.stringify([room_tap ?? null, room_hold ?? null, room_panel ?? null]); });
    await select("room_tap").selectOption("panel");
    assert((await config()) === '[null,"none",null]', `a tap opens the panel: ${await config()}`);
    await select("room_hold").selectOption("isolate");
    assert((await config()) === "[null,null,null]", `as usual: ${await config()}`);
    await select("room_tap").selectOption("isolate");
    assert((await config()) === '["isolate",null,null]', `a tap isolates: ${await config()}`);
    await select("room_tap").scrollIntoViewIfNeeded();
    await shot(page, "editor-room-actions");
    await page.close();
  });
});
