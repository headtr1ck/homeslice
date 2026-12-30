// one room without the rest of the house, on request: homeslice.show and a tap in another card with `isolate`
import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { parse } from "yaml";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const size = { width: 1000, height: 900 };
/** The terraced house, the hall and the landing one room over two floors. */
const terraced = (f) => {
  f.model = parse(readFileSync("examples/houses/terraced.yaml", "utf8"));
  const landing = f.model.levels[1].rooms.find((r) => r.id === "landing");
  Object.assign(landing, { part_of: "ground/hall", area_id: undefined });
  for (const l of f.model.levels) for (const o of l.openings ?? []) for (const k of ["contact", "lock", "cover", "blind"]) if (!f.states[o[k]]) delete o[k];
  return f;
};
const settled = async (page) => {
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !window.card.transitioning && !window.card._loading, null, { timeout: 30000 });
  await page.evaluate(() => window.card.updateComplete);
};
const show = async (page, data) => {
  await page.evaluate((d) => window.card.hass.show(d), data);
  await settled(page);
};
const over = async (page) => {
  await page.evaluate(() => { window.card.lastTouch = 0; return window.card.endEvent(); });
  await settled(page);
};
const tap = async (page, homeslice) => {
  await page.evaluate((homeslice) => window.dispatchEvent(new CustomEvent("ll-custom", { detail: { action: "fire-dom-event", homeslice } })), homeslice);
  await settled(page);
};
/** The rooms drawn, the floor, and the names on them. */
const drawn = (page) => page.evaluate(() => window.card.renderer.model.levels.flatMap((l) => l.rooms.map((r) => `${l.id}/${r.id}`)).join());
const state = (page) => page.evaluate(() => `${window.card._level ?? "all"} ${window.card._labels.map((l) => l.name).join()}`);
const names = (page) => page.evaluate(() => window.card._labels.map((l) => l.name).join());
const opacity = (page) => page.evaluate(() => getComputedStyle(window.card.shadowRoot.querySelector("canvas")).opacity);
const camera = (page) => page.evaluate(() => JSON.stringify(window.card.renderer.camera.matrixWorld.elements.map((x) => +x.toFixed(4))));
const chip = "homeslice-card [data-leave-only]";

test.describe.serial("one room on its own", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("homeslice.show with isolate: only the room, then the house again; the rest of the card goes on", async () => {
    const { page, errors } = await open(fixture, { controls: [{ items: ["floors"] }, { position: "below", items: ["rooms"] }] }, size, terraced, { icons: true });
    const all = await drawn(page);
    await page.evaluate(() => window.card.renderer.modelsReady());
    await page.evaluate(() => window.card.selectLevel(null));
    const house = await camera(page);
    await show(page, { area_id: "bathroom", isolate: true, seconds: 600 });
    assert((await drawn(page)) === "first/bath" && (await state(page)) === "first Bathroom", `bath: ${await drawn(page)}, ${await state(page)}`);
    assert((await opacity(page)) === "1", "faded in again");
    assert((await page.locator("homeslice-card .event").innerText()).trim() === "Bathroom", "its name, once");
    assert(await page.evaluate(() => window.card.renderer.cuttables.some((c) => !c.mesh.visible)), "its wall towards the viewer is low");
    await shot(page, "isolate-bath");
    // the card still knows the house: every room's button, every floor's, another room's popup
    assert((await page.evaluate(() => window.card.roomChoices().length)) > 6, "room buttons");
    assert((await page.locator("homeslice-card nav.levels button").count()) === 4, "floor buttons");
    await page.evaluate(() => window.card.openPopup("ground/kitchen"));
    assert((await page.evaluate(() => window.card._popup.name)) === "Kitchen", "the kitchen's popup");
    await page.evaluate(() => window.card.closePopup());
    // built again (an edit): still only the room
    await page.evaluate(() => { const c = window.card; c.loadedFor = undefined; c.hass = c.hass; });
    await settled(page);
    assert((await drawn(page)) === "first/bath", "built again");
    // the time is up
    await over(page);
    assert((await drawn(page)) === all && (await state(page)).startsWith("all ") && (await camera(page)) === house && !(await page.locator(chip).count()), `back at the house: ${await drawn(page)} ${await state(page)}\n${house}\n${await camera(page)}`);
    // from one room to another, and home
    await show(page, { area_id: "bathroom", isolate: true, seconds: 600 });
    await show(page, { area_id: "kitchen", isolate: true, seconds: 600 });
    assert((await drawn(page)) === "ground/kitchen", `the kitchen: ${await drawn(page)}`);
    await show(page, { area_id: "kitchen", seconds: 600 });
    assert((await drawn(page)) === all, "asked without isolate: the house around it");
    await show(page, { area_id: "kitchen", isolate: true, seconds: 600 });
    await show(page, { home: true });
    assert((await drawn(page)) === all && (await camera(page)) === house, "home");
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("a staircase over two floors; a floor's button, the × and a double tap bring the house back", async () => {
    const { page, errors } = await open(fixture, { controls: [{ items: ["floors"] }], interactive: true }, size, terraced, { icons: true });
    const all = await drawn(page);
    const stairs = "ground/hall,first/landing";
    await show(page, { area_id: "hall", isolate: true, seconds: 600 });
    assert((await drawn(page)) === stairs && (await state(page)) === "all Hall", `stairs: ${await drawn(page)}, ${await state(page)}`);
    await shot(page, "isolate-stairs");
    await over(page);
    assert((await drawn(page)) === all, "over, from the whole house to it");
    await tap(page, { room: "hall", isolate: true });
    assert((await drawn(page)) === stairs && !(await page.evaluate(() => window.card._popup)), "a tap: only the room, no panel");
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await settled(page);
    assert((await drawn(page)) === all && (await page.evaluate(() => window.card._level)) === "first", "the floor's button");
    // from the first floor: the × goes back to it, and so does the same tap again
    await tap(page, { room: "bath", isolate: true });
    assert((await drawn(page)) === "first/bath", "the bath");
    await page.locator(chip).click();
    await settled(page);
    assert((await drawn(page)) === all && (await page.evaluate(() => [window.card._level, window.card.closeTo].join())) === "first,", "the ×");
    await tap(page, { room: "kitchen", isolate: true });
    await tap(page, { room: "kitchen", isolate: true });
    assert((await drawn(page)) === all && (await page.evaluate(() => window.card._level)) === "first", "the same tap again");
    // two at once: one of them shows, nothing hangs
    await page.evaluate(() => { for (const room of ["kitchen", "bath"]) window.dispatchEvent(new CustomEvent("ll-custom", { detail: { homeslice: { room, isolate: true } } })); });
    await settled(page);
    await page.waitForTimeout(1500);
    await settled(page);
    assert(["first/bath", "ground/kitchen"].includes(await drawn(page)) && (await opacity(page)) === "1", `two at once: ${await drawn(page)}`);
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await settled(page);
    assert((await drawn(page)) === all, "and back");
    await tap(page, { room: "bath", isolate: true });
    await page.locator("homeslice-card canvas").dblclick({ position: { x: 500, y: 700 } });
    await settled(page);
    assert((await drawn(page)) === all, "a double tap");
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("never blank in between: a still of what was shown stays until the new picture is there", async () => {
    const { page, errors } = await open(fixture, {}, size, terraced);
    // every frame: the most solid of the pictures, and whether the still shows anything
    await page.evaluate(() => {
      const seen = (window.seen = { solid: 1, stills: new Set(), empty: 0, labels: 0 });
      const frame = () => {
        const all = [...window.card.shadowRoot.querySelectorAll("canvas")];
        seen.solid = Math.min(seen.solid, Math.max(...all.map((c) => +getComputedStyle(c).opacity)));
        const still = all.find((c) => c.className === "still");
        if (still) seen.labels = Math.max(seen.labels, window.card._labels.length);
        if (still && !seen.stills.has(still)) {
          seen.stills.add(still);
          if (!still.getContext("2d").getImageData(0, 0, still.width, still.height).data.some((x) => x)) seen.empty++;
        }
        requestAnimationFrame(frame);
      };
      frame();
    });
    const seen = () => page.evaluate(() => ({ ...window.seen, stills: window.seen.stills.size, left: window.card.shadowRoot.querySelectorAll("canvas").length }));
    await show(page, { area_id: "bathroom", isolate: true, seconds: 600 });
    await show(page, { area_id: "kitchen", isolate: true, seconds: 600 });
    await show(page, { home: true });
    const s = await seen();
    // in, back to the house and into the kitchen, back
    assert(s.solid === 1 && s.stills === 4 && s.empty === 0 && s.labels === 0 && s.left === 1, JSON.stringify(s));
    assert((await opacity(page)) === "1", "the house shows");
    assert(errors.length === 0, errors.join(" | "));
    await page.close();
  });

  test("on the plan, in another mode for a while, and nothing in the side view", async () => {
    const { page, errors } = await open(fixture, { mode: "plan" }, size, terraced, { icons: true });
    const all = await drawn(page);
    await show(page, { area_id: "hall", isolate: true, seconds: 600 });
    assert((await drawn(page)).includes("ground/hall") && !(await drawn(page)).includes("kitchen") && (await state(page)) === "ground Hall", `plan: ${await drawn(page)}, ${await state(page)}`);
    await shot(page, "isolate-plan");
    await over(page);
    assert((await drawn(page)) === all, "the plan again");
    await page.close();
    const d3 = await open(fixture, {}, size, terraced);
    await show(d3.page, { area_id: "bathroom", isolate: true, mode: "plan", look: "night", seconds: 600 });
    assert((await drawn(d3.page)) === "first/bath" && (await d3.page.evaluate(() => window.card.config.mode)) === "plan", "the plan of the bath");
    await over(d3.page);
    assert((await drawn(d3.page)) === all && (await d3.page.evaluate(() => window.card.config.mode ?? "3d")) === "3d", "3D again, the whole house");
    await show(d3.page, { area_id: "bathroom", isolate: true, look: "night", seconds: 600 });
    assert((await drawn(d3.page)) === "first/bath", "with a look only");
    await over(d3.page);
    assert((await drawn(d3.page)) === all, "over");
    await d3.page.close();
    const side = await open(fixture, { mode: "side" }, size, terraced);
    await show(side.page, { area_id: "bathroom", isolate: true, seconds: 600 });
    assert((await drawn(side.page)) === all && !(await side.page.locator(chip).count()), "the side view shows every room");
    await side.page.close();
    assert(errors.concat(d3.errors, side.errors).length === 0, errors.concat(d3.errors, side.errors).join(" | "));
  });
});
