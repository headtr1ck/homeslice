// card: snow lying on the house and garden, as deep as a snow-depth sensor says
import { test } from "@playwright/test";
import { act, assert, browser, open, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("card, snow", () => {
  let page, errors;
  const depth = (cm) =>
    act(page, () =>
      page.evaluate((cm) => {
        window.card.hass.setState("sensor.snow_depth", String(cm), { unit_of_measurement: "cm", friendly_name: "Snow depth" });
      }, cm),
    );
  const lying = () => page.evaluate(() => window.card.renderer.snow.value);

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { feedback: false, snow_depth: "sensor.snow_depth", view: { azimuth: 200, elevation: 45, roof: true } }, undefined, (f) => ({
      ...f,
      states: { ...f.states, "sensor.snow_depth": { entity_id: "sensor.snow_depth", state: "0", attributes: { unit_of_measurement: "cm", friendly_name: "Snow depth" } } },
    })));
    await page.evaluate(() => window.card.renderer.modelsReady());
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("no snow while the sensor says none", async () => {
    assert((await lying()) === 0, `snow: ${await lying()}`);
    // no mounds over the garden's lamps and beds either
    assert(await page.evaluate(() => window.card.renderer.snowMounds.length > 0 && window.card.renderer.snowMounds.every((m) => !m.mesh.visible)), "a mound of snow without snow");
  });

  test("a dusting, then deep snow on the roofs and the garden, as the sensor reports it", async () => {
    await depth(3);
    const dusting = await lying();
    assert(dusting > 0 && dusting < 0.5, `3 cm: ${dusting}`);
    await shot(page, "card-snow-dusting");
    await depth(30);
    assert((await lying()) === 1, `30 cm: ${await lying()}`);
    // what snow settles on: the roofs, the garden's ground (not the floors inside)
    const snowy = await page.evaluate(() => {
      let roofs = 0;
      let inside = 0;
      window.card.renderer.scene.traverse((o) => {
        if (!o.isMesh || !o.material?.userData?.snowy) return;
        if (o.userData.outdoor === false) inside++;
        else roofs++;
      });
      return { roofs, inside };
    });
    assert(snowy.roofs > 0 && snowy.inside === 0, `snowy meshes: ${JSON.stringify(snowy)}`);
    assert(await page.evaluate(() => window.card.renderer.roofVisible()), "roof not shown");
    await shot(page, "card-snow");
    // deep snow: a layer that thick on the garden and the roofs
    await depth(50);
    const layers = await page.evaluate(() => window.card.renderer.snowLayers.filter((l) => l.mesh.visible).map((l) => Math.round(l.built * 1000) / 1000));
    assert(layers.length > 0 && Math.max(...layers) === 0.5, `layers at 50 cm: ${JSON.stringify(layers)}`);
    // a mound over what the snow buries (the raised beds)
    assert(await page.evaluate(() => window.card.renderer.snowMounds.some((m) => m.mesh.visible)), "no mound over anything buried");
    await shot(page, "card-snow-50cm");
    await depth(100);
    await shot(page, "card-snow-1m");
    // at most a metre
    await depth(250);
    assert((await page.evaluate(() => Math.max(...window.card.renderer.snowLayers.map((l) => l.built)))) === 1, "deeper than a metre");
    await depth("unavailable");
    assert((await lying()) === 0, "snow stays when the sensor is unavailable");
    assert(errors.length === 0, errors.join(" | "));
  });
});
