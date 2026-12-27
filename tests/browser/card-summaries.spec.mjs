// card: summaries (entities as badges in Home Assistant's style)
import { test } from "@playwright/test";
import { act, assert, browser, calls, open, setBrowser, shot, state } from "./helpers.mjs";

const badge = (page, name) => page.locator(`homeslice-card .badge[aria-label^="${name}:"]`);
// a badge's name and state are in its label, also where it shows only the name
const names = (page, where) => page.locator(`homeslice-card ${where} .badge`).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label").split(": ")[0]));

test.describe.serial("card summaries", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", {
      hide: ["light"],
      summaries: [{ type: "light" }, { type: "cover", show: "count", top: "16px", right: "16px" }],
    }, undefined, undefined, { icons: true }));
    await page.locator("homeslice-card .summaries-below .badge").first().waitFor();
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("lights: a badge per room in a strip below the house, the covers counted over it", async () => {
    const below = await names(page, ".summaries-below");
    for (const room of ["Kitchen", "Living Room", "Bedroom"]) assert(below.includes(room), `no badge for ${room} (got ${below.join(", ")})`);
    // the bulb says on or off: a light's badge shows just the room, its state is in the label
    const kitchen = badge(page, "Kitchen");
    assert((await kitchen.locator(".info").textContent()).trim() === "Kitchen", `kitchen badge says ${await kitchen.locator(".info").textContent()}`);
    assert(/^Kitchen: (Off|\d+ %)$/.test(await kitchen.getAttribute("aria-label")), `label ${await kitchen.getAttribute("aria-label")}`);
    // the strip is below the house, not over it
    const house = await page.locator("homeslice-card .wrap").boundingBox();
    const strip = await page.locator("homeslice-card .summaries-below").boundingBox();
    assert(strip.y >= house.y + house.height - 1, `strip at ${strip.y}, house ends at ${house.y + house.height}`);
    const covers = page.locator('homeslice-card .wrap .summary .badge[data-badge="count:cover"]');
    assert((await covers.locator(".badge-name").textContent()) === "Covers", "no covers badge over the house");
    assert(/\d+ open|All closed/.test(await covers.locator(".badge-state").textContent()), `covers say ${await covers.locator(".badge-state").textContent()}`);
    await shot(page, "summaries");
  });

  test("a tap on a room's badge switches its lights; the badge follows", async () => {
    const before = await state(page, "light.kitchen");
    await act(page, () => badge(page, "Kitchen").click());
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && last.service === (before === "on" ? "turn_off" : "turn_on"), `unexpected call ${JSON.stringify(last)}`);
    await page.waitForFunction((was) => window.card.hass.states["light.kitchen"].state !== was, before);
    const on = (await state(page, "light.kitchen")) === "on";
    await page.waitForFunction((on) => document.querySelector("homeslice-card").shadowRoot.querySelector('.badge[aria-label^="Kitchen:"]').classList.contains("active") === on, on);
  });

  test("a drag up dims the room's lights", async () => {
    const box = await badge(page, "Living Room").boundingBox();
    // (on a busy machine the first move can come later than a long press, which opens the room: no long press here)
    await page.evaluate(() => {
      const usual = (window.usualTimeout = window.setTimeout);
      window.setTimeout = (f, ms, ...rest) => usual(f, ms === 550 ? 600000 : ms, ...rest);
    });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y - 60, { steps: 6 });
    await page.mouse.up();
    await page.evaluate(() => (window.setTimeout = window.usualTimeout));
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && last.service === "turn_on" && last.data.brightness_pct > 0, `unexpected call ${JSON.stringify(last)}`);
  });

  test("a floor picked: only its rooms", async () => {
    await act(page, () => page.locator("homeslice-card nav button", { hasText: "First Floor" }).click());
    const below = await names(page, ".summaries-below");
    assert(below.includes("Bedroom") && !below.includes("Kitchen"), `first floor badges: ${below.join(", ")}`);
    await act(page, () => page.locator("homeslice-card nav button", { hasText: "All floors" }).click());
  });

  test("icons only, in a column over the house", async () => {
    await act(page, () => page.evaluate(() => window.card.setConfig({ ...window.card.config, summaries: [{ type: "light", style: "icons", direction: "column", top: "16px", right: "16px" }] })));
    await page.locator("homeslice-card .wrap .summary.icons.column .badge").first().waitFor();
    assert(!(await page.locator("homeslice-card .summaries-below").count()), "the strip stayed");
    assert(!(await page.locator("homeslice-card .summary.icons .badge .info").count()), "icons show their names");
    await shot(page, "summaries-icons");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("other types: covers per room and each, sensors, locks, media, climate, readings and a count", async () => {
    await page.evaluate(() => {
      window.card.hass.setState("lock.front", "unlocked", { friendly_name: "Front door" });
      window.card.hass.setState("lock.back", "locked", { friendly_name: "Back door" });
    });
    await act(page, () =>
      page.evaluate(() =>
        window.card.setConfig({
          ...window.card.config,
          summaries: [
            { type: "cover", show: "rooms" },
            { type: "cover" },
            { entities: ["binary_sensor.kitchen_motion", "binary_sensor.kids_room_leak", "lock.front", "lock.back", "media_player.living_room_tv", "climate.living_room"] },
            { entities: ["sensor.living_room_temperature", "sensor.living_room_humidity", "sensor.living_room_co2"], top: "16px", right: "16px", direction: "column" },
            { entities: ["lock.front", "lock.back"], show: "count", bottom: "16px", right: "16px" },
          ],
        }),
      ),
    );
    await page.locator('homeslice-card .badge[data-badge="count:lock"]').waitFor();
    // three groups below the house, each on its own line
    assert((await page.locator("homeslice-card .summaries-below .summary").count()) === 3, "not three groups below the house");
    const below = await names(page, ".summaries-below");
    for (const n of ["Kitchen", "Bedroom", "Front door", "Back door"]) assert(below.includes(n), `no badge for ${n} (got ${below.join(", ")})`);
    // the icon says open or closed, locked or not; a reading and a count say more
    const front = page.locator('homeslice-card .badge[data-badge="lock.front"]');
    assert((await front.locator(".info").textContent()).trim() === "Front door", "the lock's badge says more than its name");
    assert((await front.getAttribute("style")).includes("--state-lock-unlocked-color"), "an unlocked lock isn't red");
    const temperature = page.locator('homeslice-card .badge[data-badge="sensor.living_room_temperature"] .badge-state');
    assert((await temperature.textContent()).includes("21.4"), `temperature says ${await temperature.textContent()}`);
    assert((await page.locator('homeslice-card .badge[data-badge="sensor.living_room_temperature"]').getAttribute("style")).includes("--state-icon-color"), "a reading is coloured as if it were on");
    assert((await page.locator('homeslice-card .badge[data-badge="climate.living_room"]').getAttribute("style")).includes("--state-climate-heat-color"), "a heating thermostat isn't orange");
    assert((await page.locator('homeslice-card .badge[data-badge="count:lock"] .badge-state').textContent()) === "1 unlocked", "the lock count is wrong");
    await shot(page, "summaries-types");
    // a tap on a lock shows its details, it doesn't unlock
    const before = (await calls(page)).length;
    await page.evaluate(() => {
      window.moreInfo = [];
      window.addEventListener("hass-more-info", (e) => window.moreInfo.push(e.detail.entityId));
    });
    await front.click();
    assert((await calls(page)).length === before, "a tap on a lock called a service");
    assert((await page.evaluate(() => window.moreInfo)).includes("lock.front"), "the lock's details didn't open");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a card without a place goes below the house with the summaries; with one, over it", async () => {
    await act(page, () =>
      page.evaluate(() =>
        window.card.setConfig({
          ...window.card.config,
          summaries: [{ type: "light" }],
          overlays: [{ card: { type: "tile", entity: "light.kitchen" } }, { card: { type: "tile", entity: "climate.living_room" }, top: "16px", right: "16px" }],
        }),
      ),
    );
    await page.locator("homeslice-card .summaries-below .below-cards .card-overlay .fake-card").waitFor();
    assert((await page.locator("homeslice-card .summaries-below .below-cards .card-overlay").getAttribute("data-overlay")) === "0", "the first card isn't below the house");
    // (cards are made one after another)
    await page.locator('homeslice-card .wrap .card-overlay[data-overlay="1"] .fake-card').waitFor();
    assert(errors.length === 0, errors.join(" | "));
  });
});

test.describe.serial("card summaries, phone", () => {
  let page, errors;
  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { hide: ["light"], summaries: [{ type: "light" }] }, { width: 390, height: 800 }, undefined, { icons: true }));
    await page.locator("homeslice-card .summaries-below .badge").first().waitFor();
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("on a narrow card the strip wraps onto more lines, and the house leaves room for it", async () => {
    const strip = page.locator("homeslice-card .summaries-below .summary");
    const { scroll, width } = await strip.evaluate((el) => ({ scroll: el.scrollWidth, width: el.clientWidth }));
    assert(scroll <= width, `strip ${scroll} wide in ${width}: not wrapped`);
    const tops = new Set(await strip.locator(".badge").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top))));
    assert(tops.size >= 2, `the badges are on ${tops.size} line(s)`);
    const card = await page.locator("homeslice-card ha-card").boundingBox();
    assert(card.y + card.height <= 800, `the card ends at ${card.y + card.height}, below the screen`);
    await shot(page, "summaries-phone");
    assert(errors.length === 0, errors.join(" | "));
  });
});
