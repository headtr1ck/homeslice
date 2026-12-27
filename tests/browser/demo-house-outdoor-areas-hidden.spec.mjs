// demo house, outdoor areas hidden
import { test } from "@playwright/test";
import { join } from "node:path";
import { assert, browser, labelNames, open, out, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, outdoor areas hidden", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { view: { show_outdoor: false } }));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("nothing left standing where the garden was; what hangs on the house stays", async () => {
    // (a bin with a note over it, and a wallbox)
    const furnish = (f) => {
      f.model.levels[0].rooms.find((r) => r.id === "garden").furniture.push({ type: "item", model: "modern:wheelie_bin", at: [1, 1], entity: "sensor.bin" }, { type: "item", model: "modern:wallbox", mount: "wall", at: [3.8, 0.1] });
      f.states["sensor.bin"] = { entity_id: "sensor.bin", state: "today", attributes: { friendly_name: "Bin" } };
      return f;
    };
    const of = async (config) => {
      const { page, errors } = await open("dev/fixtures/demo-hass.json", { level: "ground", ...config }, { width: 1000, height: 800 }, furnish);
      await page.waitForTimeout(1500);
      const seen = await page.evaluate(() => {
        const r = window.card.renderer;
        const outside = r.levels[0].group.children.filter((c) => c.userData.furniturePiece && c.position.z > 9.9);
        return { standing: outside.filter((c) => c.position.z > 10.5).length, hanging: outside.filter((c) => c.position.z <= 10.5).length, devices: window.card.devices.includes("sensor.bin") };
      });
      await shot(page, `demo-outdoor-${config.view ? "hidden" : "shown"}`);
      assert(errors.length === 0, errors.join(" | "));
      await page.close();
      return seen;
    };
    const [shown, hidden] = [await of({}), await of({ view: { show_outdoor: false } })];
    assert(shown.standing >= 5 && shown.hanging === 1 && shown.devices, `shown: ${JSON.stringify(shown)}`);
    assert(hidden.standing === 0 && hidden.hanging === 1 && !hidden.devices, `hidden: ${JSON.stringify(hidden)}`);
  });

  test("show_outdoor: false leaves out gardens and their labels", async () => {
    const names = await labelNames(page);
    assert(!names.includes("Garden") && names.includes("Living Room"), `labels: ${names.join(", ")}`);
    assert(errors.length === 0, errors.join(" | "));
  });
});
