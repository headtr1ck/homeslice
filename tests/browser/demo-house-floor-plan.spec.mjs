// demo house, floor plan
import { test } from "@playwright/test";
import { join } from "node:path";
import { act, assert, browser, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, floor plan", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { mode: "plan" }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("plan mode: one floor at a time from straight above, starting on the entrance floor", async () => {
    await page.waitForFunction(() => window.card.renderer.orientation.elevation === 90, null, { timeout: 30000 }).catch(() => {});
    let o = await page.evaluate(() => window.card.renderer.orientation);
    assert(o.elevation === 90 && o.azimuth === 180 && o.fov === 3, `camera ${JSON.stringify(o)}`);
    const floors = await page.locator("homeslice-card nav.levels button").allTextContents();
    assert(floors.some((f) => f.includes("All floors")), `floor buttons: ${floors}`);
    assert((await page.locator("homeslice-card nav.levels button.active").textContent()).includes("Ground Floor"), "not on the entrance floor");
    assert(!(await page.evaluate(() => window.card.renderer.roofVisible())), "a plan has no roof");
    assert((await page.evaluate(() => window.card.renderer.swingMaterials.length)) === 2, "a door swing per door on the plan");
    // hinged on the left seen from the room, as the editor draws them (#81): the hall's door
    // (north wall, seen facing north) at its west end, the living room's (south wall) at its east end
    const swings = await page.evaluate(() => {
      const r = window.card.renderer;
      return r.planLines
        .filter((l) => r.swingMaterials.includes(l.material))
        .map((l) => {
          const s = l.geometry.attributes.instanceStart;
          const w = (i) => l.localToWorld(new l.position.constructor(s.getX(i), s.getY(i), s.getZ(i)));
          const [hinge, closed] = [w(0), w(1)];
          return { z: hinge.z, hingeX: hinge.x, otherX: closed.x };
        })
        .sort((a, b) => a.z - b.z);
    });
    assert(swings.length === 2 && swings[0].hingeX < swings[0].otherX && swings[1].hingeX > swings[1].otherX, `door hinges: ${JSON.stringify(swings)}`);
    // and every window its mark on the wall
    assert((await page.evaluate(() => [...window.card.renderer.openingLines.values()].filter((e) => e.marks.length).length)) >= 2, "window marks on the plan");
    await shot(page, "demo-plan");
    await act(page, () => page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click());
    await page.waitForFunction(() => window.card.renderer.focusedIndex === 1, null, { timeout: 30000 });
    // clicking the shown floor again keeps it
    await page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click();
    await page.waitForTimeout(300);
    assert((await page.evaluate(() => window.card.renderer.focusedIndex)) === 1, "the plan left its floor");
    const names = await page.locator("homeslice-card .label button.name").allTextContents();
    assert(names.some((n) => n.includes("Bedroom")) && !names.some((n) => n.includes("Kitchen")), `labels: ${names}`);
    o = await page.evaluate(() => window.card.renderer.orientation);
    assert(o.elevation === 90 && o.azimuth === 180, `camera on the first floor ${JSON.stringify(o)}`);
    await shot(page, "demo-plan-first");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a plan's All floors: every floor side by side; a floor again shows that one", async () => {
    const layout = () => page.evaluate(() => ({ level: window.card._level, xs: window.card.renderer.levels.map((l) => l.group.position.x), o: window.card.renderer.orientation, sections: window.card.shadowRoot.querySelectorAll("nav.levels button.section").length }));
    await act(page, () => page.locator("homeslice-card nav.levels button", { hasText: "All floors" }).click());
    await page.waitForFunction(() => window.card.renderer.levels[1].group.position.x > window.card.renderer.levels[0].group.position.x + 7, null, { timeout: 30000 });
    let r = await layout();
    assert(r.level === null && r.o.elevation === 90, `all floors: ${JSON.stringify(r)}`);
    assert((await page.locator("homeslice-card nav.levels button.active").textContent()).includes("All floors"), "All floors not marked");
    await shot(page, "demo-plan-all-from-buttons");
    await act(page, () => page.locator("homeslice-card nav.levels button", { hasText: "First Floor" }).click());
    await page.waitForFunction(() => window.card.renderer.focusedIndex === 1 && window.card.renderer.levels[1].group.position.x === window.card.renderer.levels[0].group.position.x, null, { timeout: 30000 });
    r = await layout();
    assert(r.level === "first" && r.o.elevation === 90, `back to a floor: ${JSON.stringify(r)}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a section on a plan: flat, straight from the side, cut walls and slabs in the plan's colour; back to the floor after", async () => {
    await act(page, () =>
      page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        m.sections = [
          { id: "stepped", name: "Hall and stairs", line: [[-1, 2], [4, 2], [4, 5], [9, 5]], look: "north" },
          { id: "front", name: "Living and kids", line: [[-1, 8], [9, 8]], look: "north" },
        ];
        // the living room's west window: a contact
        m.levels[0].openings.find((o) => o.room === "living" && o.side === "west").contact = "binary_sensor.living_window";
        // furniture: a sofa against the garden wall, a table in the room, a shelf at its back
        // wall (from the room's corner at y 4; the sofa faces into the room)
        const living = m.levels[0].rooms.find((r) => r.id === "living");
        living.furniture = [
          { type: "sofa", at: [2.5, 5.45], rotation: 180 },
          { type: "coffee_table", at: [2.5, 4] },
          { type: "shelf", at: [2, 2.2] },
        ];
        window.card.hass.pushModel(m);
        window.card.hass.setState("light.bedroom", "on", { brightness: 255 });
      }),
    );
    // where the real lights are (plan points of the lamps lit)
    const lit = () =>
      page.evaluate(() => {
        const r = window.card.renderer;
        const g = r.levels[0].group.position;
        return r.lightPool.filter((l) => l.intensity > 0).map((l) => [Math.round((l.position.x - g.x) * 10) / 10, Math.round((l.position.z - g.z) * 10) / 10]);
      });
    // (the bedroom's lamp, at its middle, lights the first floor's plan)
    let lights = await lit();
    assert(lights.some(([, y]) => y < 6), `lights on the plan: ${JSON.stringify(lights)}`);
    const button = page.locator("homeslice-card button[data-section=stepped]");
    // (the first section builds its materials' shaders: on a busy test machine that takes a while)
    await button.click();
    await page.waitForFunction(() => window.card._section === "stepped" && !window.card.transitioning, null, { timeout: 30000 });
    await page.waitForTimeout(700);
    const state = await page.evaluate(() => ({
      o: window.card.renderer.orientation,
      floors: window.card.renderer.levels.map((l) => [l.group.position.y, l.opacity]),
      real: window.card.house.levels.map((l) => l.elevation),
      labels: window.card._labels.map((l) => l.key),
    }));
    // straight from the side, no perspective; every floor, where it really is
    assert(state.o.elevation === 0 && state.o.azimuth === 180 && state.o.fov === 3, `camera ${JSON.stringify(state.o)}`);
    assert(state.floors.every(([y, o], i) => Math.abs(y - state.real[i]) < 1e-6 && o === 1), `floors ${JSON.stringify(state.floors)}`);
    assert(state.labels.includes("ground/hall") && state.labels.includes("first/bedroom"), JSON.stringify(state.labels));
    await shot(page, "demo-plan-section");
    await act(page, () => page.locator("homeslice-card button[data-section=front]").click());
    await page.waitForTimeout(700);
    // the living room's windows: in the removed front wall an outline, in the west wall a sign;
    // both tappable, the sign in the colours of the window's state
    let marks = await page.evaluate(() => window.card.renderer.sectionMarkList());
    // (the window, west of the garden door)
    const south = marks.filter((m) => m.kind === "front" && m.y > 500).sort((a, b) => a.x - b.x)[0];
    const west = marks.find((m) => m.kind === "side");
    assert(south && west, `marks: ${JSON.stringify(marks)}`);
    const tap = (m) => page.evaluate(([x, y]) => window.card.renderer.pickPiece(x, y)?.entity, [m.x, m.y]);
    assert((await tap(south)) === "cover.living_room", `the front window: ${await tap(south)}`);
    assert((await tap(west)) === "binary_sensor.living_window", `the side window: ${await tap(west)}`);
    await act(page, () => page.evaluate(() => window.card.hass.setState("binary_sensor.living_window", "on", { device_class: "window" })));
    marks = await page.evaluate(() => window.card.renderer.sectionMarkList());
    assert(marks.find((m) => m.kind === "side").color === "#ffb05c", `open: ${JSON.stringify(marks)}`);
    // furniture: the sofa against the removed garden wall an outline (tappable where it is), the
    // table and the shelf as they are
    const pieces = await page.evaluate(() => {
      const g = window.card.renderer.levels[0].group;
      return g.children.filter((o) => o.userData.sectionRoom === "living").map((o) => ({ x: Math.round(o.position.x * 10) / 10, z: Math.round(o.position.z * 100) / 100, visible: o.visible, outline: !!o.userData.sectionOutline }));
    });
    const piece = (z) => pieces.find((p) => p.z === z);
    assert(piece(9.45) && !piece(9.45).visible && piece(9.45).outline, `the sofa: ${JSON.stringify(pieces)}`);
    assert(piece(8)?.visible && piece(6.2)?.visible, `table and shelf: ${JSON.stringify(pieces)}`);
    // a room is tapped where it shows (its floor is seen edge on)
    const room = await page.evaluate(() => {
      const p = window.card.renderer.project("ground", [4, 9], 1.2);
      return p && window.card.renderer.pick(p.x, p.y);
    });
    assert(room === "ground/living", `room: ${room}`);
    // lamps and notes: those of the rooms shown; the bedroom behind the kids' room lights
    // nothing, and nothing of it is placed on the picture
    lights = await lit();
    assert(lights.length && lights.every(([, y]) => y > 6), `lights in the section: ${JSON.stringify(lights)}`);
    const spots = await page.evaluate(() => [window.card.renderer.project("first", [2.5, 3], 1), window.card.renderer.project("first", [4, 8], 1)]);
    assert(spots[0] === null && spots[1] !== null, `bedroom, kids' room: ${JSON.stringify(spots)}`);
    await shot(page, "demo-plan-section-front");
    // again: the plan of the floor it showed
    await act(page, () => page.locator("homeslice-card button[data-section=front]").click());
    await page.waitForTimeout(700);
    const back = await page.evaluate(() => ({ o: window.card.renderer.orientation, focus: window.card.renderer.focusedIndex, level: window.card._level }));
    assert(back.o.elevation === 90 && back.focus === 1 && back.level === "first", `back: ${JSON.stringify(back)}`);
    await act(page, () =>
      page.evaluate(() => {
        window.card.hass.pushModel(window.__demoModel);
        window.card.hass.setState("light.bedroom", "off", {});
      }),
    );
    assert(errors.length === 0, errors.join(" | "));
  });
});
