// demo house, where the lamps' light gets to: through open doors and windows, not through walls
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, lamp light", () => {
  let page, errors;
  const contact = (id, on) => ({ entity_id: id, state: on ? "on" : "off", attributes: { device_class: "door" } });
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    // night, only the living room's lamp on; its doors to the kitchen and the garden have a contact
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { level: "ground" }, undefined, (f) => {
      const states = { ...f.states, "sun.sun": { entity_id: "sun.sun", state: "below_horizon", attributes: { azimuth: 300, elevation: -20 } } };
      for (const id of Object.keys(states)) if (id.startsWith("light.")) states[id] = { ...states[id], state: id === "light.living_room" ? "on" : "off" };
      states["binary_sensor.kitchen_door"] = contact("binary_sensor.kitchen_door", false);
      states["binary_sensor.garden_door"] = contact("binary_sensor.garden_door", false);
      const model = structuredClone(f.model);
      const { openings } = model.levels[0];
      openings.push({ room: "kitchen", side: "south", at: 0.5, width: 0.9, type: "door", contact: "binary_sensor.kitchen_door" });
      openings.find((o) => o.room === "living" && o.type === "door").contact = "binary_sensor.garden_door";
      return { ...f, states, model };
    }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  const set = async (states) => {
    await act(page, () => page.evaluate((states) => (window.card.hass = { ...window.card.hass, states: { ...window.card.hass.states, ...states } }), states));
    // the door has swung
    await page.waitForFunction(() => !window.card.renderer.leavesMoving);
    await page.evaluate(() => window.card.renderer.draw());
  };
  const at = (x, y) => page.evaluate((p) => window.card.renderer.lampLightAt("ground", p), [x, y]);
  // just behind the kitchen's door, in the kitchen
  const behindDoor = () => at(3.95, 3.6);

  test("a wall and a closed door stop it, an open door lets it through", async () => {
    assert((await at(4, 6)) === 1, "the lamp's own room is dark");
    assert((await behindDoor()) === 0, "light through the closed door");
    await set({ "binary_sensor.kitchen_door": contact("binary_sensor.kitchen_door", true) });
    assert((await behindDoor()) > 0.9, `no light through the open door: ${await behindDoor()}`);
    assert((await at(7, 2)) === 0, "light through the kitchen's wall");
    await shot(page, "demo-lamp-light");
    await set({ "binary_sensor.kitchen_door": contact("binary_sensor.kitchen_door", false) });
    assert((await behindDoor()) === 0, "light through the door closed again");
  });

  test("onto the garden: through the window until its shutter is down, through the door once it is open", async () => {
    const lit = () => page.evaluate(() => window.card.renderer.spillState("ground", "living").filter((x) => x > 0.01).length);
    const shutter = (position) => ({ "cover.living_room": { entity_id: "cover.living_room", state: position ? "open" : "closed", attributes: { current_position: position } } });
    await set(shutter(0));
    const closed = await lit();
    await set(shutter(100));
    assert((await lit()) === closed + 1, "the window's light doesn't follow its shutter");
    await set({ "binary_sensor.garden_door": contact("binary_sensor.garden_door", true) });
    assert((await lit()) === closed + 2, "no light through the open garden door");
    assert(errors.length === 0, errors.join(" | "));
  });
});
