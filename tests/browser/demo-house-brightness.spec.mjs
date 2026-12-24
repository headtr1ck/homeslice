// demo house, how strong lamps and daylight are (#86)
import { test } from "@playwright/test";
import { act, assert, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("demo house, brightness", () => {
  let page, errors;
  const sunAt = (elevation) => ({ entity_id: "sun.sun", state: elevation > 0 ? "above_horizon" : "below_horizon", attributes: { azimuth: 200, elevation } });
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", {}, undefined, (f) => ({ ...f, states: { ...f.states, "sun.sun": sunAt(45) } })));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  /** Sets the card's options and reads the lights drawn with them. */
  const lights = async (options, elevation = 45) => {
    await act(page, () =>
      page.evaluate(
        ([options, sun]) => {
          const { lamp_brightness, sun_brightness, ...config } = window.card.baseConfig;
          window.card.setConfig({ ...config, ...options });
          window.card.hass = { ...window.card.hass, states: { ...window.card.hass.states, "sun.sun": sun } };
        },
        [options, sunAt(elevation)],
      ),
    );
    return page.evaluate(() => {
      const r = window.card.renderer;
      return { lamps: r.lightPool.reduce((sum, l) => sum + l.intensity, 0), floors: [...r.floors.values()].reduce((sum, f) => sum + f.material.emissive.r, 0), sun: r.sunState().intensity, sky: r.sunState().sky };
    });
  };
  const near = (a, b) => Math.abs(a - b) < 0.01 * b;

  test("lamps and daylight get stronger and softer, each on its own", async () => {
    const plain = await lights({});
    assert(plain.lamps > 0 && plain.floors > 0, `no lamp on: ${JSON.stringify(plain)}`);
    const lamps = await lights({ lamp_brightness: 1.5 });
    assert(near(lamps.lamps, 1.5 * plain.lamps) && lamps.floors > plain.floors && lamps.sun === plain.sun, `lamps: ${JSON.stringify([plain, lamps])}`);
    const soft = await lights({ sun_brightness: 0.7 });
    assert(near(soft.sun, 0.7 * plain.sun) && near(soft.sky, 0.7 * plain.sky) && near(soft.lamps, plain.lamps), `daylight: ${JSON.stringify([plain, soft])}`);
    await shot(page, "demo-soft-daylight");
  });

  test("a softer daylight leaves the night as it is", async () => {
    const [night, soft] = [await lights({}, -20), await lights({ sun_brightness: 0.5 }, -20)];
    assert(near(soft.sky, night.sky) && soft.sun === 0, `night: ${JSON.stringify([night, soft])}`);
    assert(errors.length === 0, errors.join(" | "));
  });
});
