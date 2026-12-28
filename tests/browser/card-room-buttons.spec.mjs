// a button per room, below the house or in a corner, and buttons with an action of one's own: the card's `controls:`
import { test } from "@playwright/test";
import { assert, base, calls, loadFixture, open, setBrowser, shot } from "./helpers.mjs";

const fixture = "dev/fixtures/demo-hass.json";
const rooms = { hide: ["light"], controls: [{ items: ["floors"] }, { position: "below", items: ["rooms"] }] };
/** Icons for areas, and thermostats: one heating, one idle, one gone. */
const heated = (f) => {
  f.areas.kitchen.icon = "mdi:stove";
  f.areas.garden.icon = "mdi:flower";
  f.states["climate.living_room"].attributes.hvac_action = "heating";
  for (const [id, state, attributes] of [["bedroom", "heat", { hvac_action: "idle" }], ["bathroom", "unavailable", {}]]) {
    f.states[`climate.${id}`] = { entity_id: `climate.${id}`, state, attributes };
    f.entities[`climate.${id}`] = { entity_id: `climate.${id}`, area_id: id };
  }
  return f;
};
/** The lines below the house: the floor's name (* the one shown) and its buttons. */
const lines = (page) =>
  page.evaluate(() =>
    [...window.card.shadowRoot.querySelectorAll(".line")].map((l) => {
      const name = l.previousElementSibling;
      return `${name.textContent || "-"}${name.classList.contains("shown") ? "*" : ""}: ${[...l.querySelectorAll("button:not(.lights)")].map((b) => b.querySelector(":scope > .text")?.textContent ?? "").join(", ")}`;
    }),
  );
const room = (page, name) => page.locator("homeslice-card :is(.groups.below, .group.column) :is(.pair, .line > button, .group > button)", { hasText: name });
const opens = (page, name) => page.locator("homeslice-card .groups.below button:not(.lights)", { hasText: name });
const box = (page, sel) => page.evaluate((sel) => window.card.shadowRoot.querySelector(sel).getBoundingClientRect().toJSON(), sel);

test.describe.serial("room buttons", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("a button per room, a line per floor below the house; what the room has and nothing else", async () => {
    const { page, errors } = await open(fixture, rooms, { width: 900, height: 900 }, heated);
    assert((await lines(page)).join(" | ") === "First Floor: Bedroom, Bathroom, Kids Room | Ground Floor: Hall, Kitchen, Living Room, Garden", `floors: ${(await lines(page)).join(" | ")}`);
    const house = await box(page, ".wrap");
    const grid = await box(page, ".groups.below");
    // (as low as the light badges: two lines of 36 px)
    assert(grid.top >= house.bottom - 1 && grid.height <= 80, `below the house: ${JSON.stringify([house, grid])}`);
    const says = (name) => room(page, name).locator("small").evaluateAll((l) => l.map((x) => `${x.className}|${x.title}|${x.textContent}`).join());
    assert((await says("Living Room")) === "heating|Heating|", await says("Living Room"));
    assert((await says("Bedroom")) === "idle|Idle|", await says("Bedroom"));
    assert((await says("Bathroom")) === "unavailable|Unavailable|", await says("Bathroom"));
    assert((await says("Garden")) === "" && !(await room(page, "Garden").locator(".lights").count()), "the garden has neither");
    assert((await room(page, "Garden").locator('ha-icon[icon="mdi:flower"]').count()) === 1 && (await room(page, "Kitchen").locator('ha-icon[icon="mdi:stove"]').count()) === 1, "the areas' icons");
    await shot(page, "card-room-buttons");
    // the floor shown stands out
    await page.locator("homeslice-card nav.levels button", { hasText: "Ground Floor" }).click();
    await page.waitForFunction(() => window.card._level === "ground" && !window.card.transitioning);
    assert((await lines(page))[1].startsWith("Ground Floor*") && !(await lines(page))[0].includes("*"), (await lines(page)).join(" | "));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("floors beside each other where they fit, else below; on a phone one below the other (#135)", async () => {
    for (const [width, rows, beside] of [[1400, 1, true], [700, 2, true], [390, 2, false]]) {
      const { page, errors } = await open(fixture, rooms, { width, height: 900 }, heated);
      const floors = await page.locator("homeslice-card .floor").evaluateAll((l) =>
        l.map((f) => {
          const [f0, name, line] = [f, ...f.children].map((x) => x.getBoundingClientRect());
          return { top: Math.round(f0.top), left: f0.left, right: f0.right, beside: name.right <= line.left && name.bottom > line.top, above: name.bottom <= line.top };
        }),
      );
      const say = `${width} px: ${JSON.stringify(floors)}`;
      assert(floors.length === 2 && new Set(floors.map((f) => f.top)).size === rows, say);
      assert(floors.every((f) => (beside ? f.beside : f.above) && f.left >= 0 && f.right <= width), say);
      if (rows === 1) assert(floors[0].right < floors[1].left, say);
      await shot(page, `card-room-buttons-${width}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("the name opens the room and never switches; the light beside it switches, dims, and opens the room when held", async () => {
    const { page, errors } = await open(fixture, rooms, { width: 900, height: 900 }, heated);
    const popup = page.locator("homeslice-card .popup");
    const before = (await calls(page)).length;
    await opens(page, "Kitchen").click();
    assert((await popup.locator("h2").textContent()) === "Kitchen" && (await calls(page)).length === before, "the name");
    await popup.locator("button.close").click();
    const light = room(page, "Kitchen").locator(".lights");
    const was = /\bon\b/.test(await light.getAttribute("class"));
    await light.click();
    const last = (await calls(page)).at(-1);
    assert(last.domain === "light" && last.service === (was ? "turn_off" : "turn_on") && [last.target.entity_id].flat().join() === "light.kitchen", JSON.stringify(last));
    await page.waitForFunction((was) => [...window.card.shadowRoot.querySelectorAll(".pair")].find((t) => t.textContent.includes("Kitchen")).querySelector(".lights").classList.contains("on") !== was, was);
    // a drag up dims (no long press here, however slow the machine)
    await page.evaluate(() => {
      const usual = (window.usualTimeout = window.setTimeout);
      window.setTimeout = (f, ms, ...rest) => usual(f, ms === 550 ? 600000 : ms, ...rest);
    });
    const b = await room(page, "Living Room").locator(".lights").boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 60, { steps: 5 });
    await page.mouse.up();
    await page.evaluate(() => (window.setTimeout = window.usualTimeout));
    const dim = (await calls(page)).at(-1);
    assert(dim.service === "turn_on" && dim.data.brightness_pct > 0, JSON.stringify(dim));
    const n = (await calls(page)).length;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await popup.waitFor();
    await page.mouse.up();
    assert((await popup.locator("h2").textContent()) === "Living Room" && (await calls(page)).length === n, "held");
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("only some rooms in an order of one's own, without the heating; own names, icons and actions", async () => {
    const own = { name: "Clean", icon: "mdi:broom", tap_action: { action: "perform-action", perform_action: "script.clean" } };
    const items = [{ rooms: ["living", "bedroom", "ground/kitchen"], show: ["light", "temperature"] }, { room: "hall", name: "Entrance", icon: "mdi:door" }, own];
    const { page, errors } = await open(fixture, { controls: [{ position: "below", items }] }, { width: 900, height: 900 }, heated);
    assert((await lines(page)).join(" | ") === "Ground Floor: Living Room, Kitchen, Entrance | First Floor: Bedroom | -: Clean", (await lines(page)).join(" | "));
    assert(!(await page.locator("homeslice-card small ha-icon").count()) && /19[.,]2 °C/.test(await room(page, "Bedroom").textContent()), "the temperature instead of the heating");
    // (rooms of one floor need no name in front)
    await page.evaluate((own) => {
      window.card.setConfig({ ...window.card.baseConfig, controls: [{ position: "below", items: [{ room: "hall", name: "Entrance", icon: "mdi:door" }, { rooms: ["kitchen"] }, own] }] });
      window.card.hass = window.card.hass;
    }, own);
    await page.waitForFunction(() => !window.card.shadowRoot.querySelector(".line-name"));
    assert((await page.locator("homeslice-card .groups.below .group > *").count()) === 3, "one line for one floor");
    await opens(page, "Entrance").click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Hall", "the room renamed");
    await page.locator("homeslice-card .popup button.close").click();
    await page.evaluate(() => window.addEventListener("hass-action", (e) => (window.__action = e.detail)));
    await opens(page, "Clean").click();
    const action = await page.evaluate(() => window.__action);
    assert(action.action === "tap" && action.config.tap_action.perform_action === "script.clean", JSON.stringify(action));
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("a phone: inside the card, the floor's name above its line; rooms in a corner, as a column and a dropdown", async () => {
    const { page } = await open(fixture, { hide: ["light"], controls: [{ position: "bottom_right", layout: "column", items: [{ rooms: ["living", "garden"] }] }, { layout: "dropdown", name: "Rooms", items: ["rooms"] }, { position: "below", items: ["rooms"] }] }, { width: 390, height: 1100 }, heated);
    const boxes = await page.locator("homeslice-card .line > *").evaluateAll((l) => l.map((x) => x.getBoundingClientRect().toJSON()));
    assert(boxes.length === 7 && boxes.every((b) => b.left >= 0 && b.right <= 390 && b.height === 36), `on a phone: ${JSON.stringify(boxes)}`);
    const above = await page.evaluate(() => [...window.card.shadowRoot.querySelectorAll(".line-name")].every((n) => n.getBoundingClientRect().bottom <= n.nextElementSibling.getBoundingClientRect().top));
    assert(above, "the floor's name beside its line");
    assert((await page.locator("homeslice-card .group.column .pair .lights").count()) === 1, "a room's lights in a corner");
    await page.locator("homeslice-card .group-open").click();
    await page.locator("homeslice-card .list button", { hasText: "Bedroom" }).click();
    assert((await page.locator("homeslice-card .popup h2").textContent()) === "Bedroom", "from the dropdown");
    await page.close();
  });

  test("the icon, the name, signs and the lamp as show lists them; a tap beside the lamp opens the room (#136)", async () => {
    const look = async (items, then) => {
      const { page, errors } = await open(fixture, { controls: [{ position: "below", items }] }, { width: 900, height: 900 }, heated);
      // from left to right, as painted
      const all = await page.evaluate(() => {
        const of = (b) => [...b.querySelectorAll(":scope > ha-icon, :scope > .text, :scope > small")].map((x) => ({ x: x.getBoundingClientRect().left, is: x.matches("ha-icon") ? x.getAttribute("icon") : x.matches("small") ? x.querySelector("ha-icon")?.getAttribute("icon") ?? x.textContent.trim() : x.textContent.trim() }));
        const lamp = (b) => [{ x: b.getBoundingClientRect().left, is: "lamp" }];
        return [...window.card.shadowRoot.querySelectorAll(".groups.below .pair, .groups.below .group > button")].map((p) => (p.matches("button") ? of(p) : [...p.children].flatMap((b) => (b.matches(".lights") ? lamp(b) : of(b)))).sort((a, b) => a.x - b.x).map((x) => x.is).join(" "));
      });
      await shot(page, `card-room-icons-${items[0].show?.join("-") ?? "usual"}`);
      await then?.(page);
      assert(!errors.length, errors.join("\n"));
      await page.close();
      return all.join(" | ");
    };
    // the kitchen has lights and an icon, the garden only an icon, the living room heating and lights
    const rooms = ["kitchen", "garden", "living"];
    const is = (seen, wanted) => assert(seen === wanted, seen);
    is(await look([{ rooms }]), "mdi:stove Kitchen lamp | mdi:flower Garden | Living Room mdi:fire lamp");
    is(await look([{ rooms, show: ["light", "heating"] }]), "lamp Kitchen | mdi:flower Garden | lamp Living Room mdi:fire");
    is(await look([{ rooms, show: ["light", "icon", "heating"] }]), "lamp mdi:stove Kitchen | mdi:flower Garden | lamp Living Room mdi:fire");
    is(
      await look([{ rooms, show: ["icon", "light", "heating"] }], async (page) => {
        // the sign on the other side of the lamp is the room's too, but no second stop for the keyboard
        const sign = page.locator("homeslice-card .pair button[tabindex='-1']");
        assert((await sign.count()) === 1 && (await sign.getAttribute("aria-label")) === "Living Room", "the sign's button");
        await sign.click();
        assert((await page.locator("homeslice-card .popup h2").textContent()) === "Living Room", "a tap on the sign");
      }),
      "mdi:stove Kitchen lamp | mdi:flower Garden | Living Room lamp mdi:fire",
    );
    is(await look([{ room: "hall", icon: "mdi:door" }, { room: "kitchen", show: ["light"], icon: "mdi:pot" }]), "mdi:door Hall lamp | mdi:pot Kitchen lamp");
  });

  test("every room but some, by id or area; a list opens without them too (#147)", async () => {
    for (const layout of [undefined, "dropdown"]) {
      const { page, errors } = await open(fixture, { hide: ["light"], controls: [{ position: "below", ...(layout ? { layout } : {}), items: [{ rooms: "all", exclude: ["ground/garden", "bathroom"] }] }] }, { width: 900, height: 900 }, heated);
      if (layout) await page.locator("homeslice-card .group-open").click();
      const names = await page.locator('homeslice-card .groups.below [data-control^="room:"]').evaluateAll((l) => l.map((b) => b.querySelector(".text").textContent).join());
      assert(names === "Bedroom,Kids Room,Hall,Kitchen,Living Room", `${layout}: ${names}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("alerts: a leak and a reading out of its range, where asked for; with the labels hidden and another floor shown (#146)", async () => {
    const wrong = (f) => {
      heated(f);
      const add = (id, area, state, attributes) => {
        f.states[id] = { entity_id: id, state, attributes };
        f.entities[id] = { entity_id: id, area_id: area };
      };
      add("sensor.kitchen_co2", "kitchen", "1700", { device_class: "carbon_dioxide", unit_of_measurement: "ppm" });
      add("sensor.hall_co2", "hall", "600", { device_class: "carbon_dioxide", unit_of_measurement: "ppm" });
      add("binary_sensor.bathroom_leak", "bathroom", "on", { device_class: "moisture" });
      return f;
    };
    for (const [style, show] of [["badges", ["icon", "alerts", "light"]], ["tiles", ["icon", "alerts", "light"]], ["badges", undefined]]) {
      const { page, errors } = await open(fixture, { hide: ["light"], level: "first", room_labels: "hide", values: ["carbon_dioxide"], controls: [{ position: "below", style, items: [{ rooms: "all", ...(show ? { show } : {}) }] }] }, { width: 1000, height: 900 }, wrong, { icons: true });
      const alerts = (name) => room(page, name).locator(".alerts > *").evaluateAll((l) => l.map((x) => `${x.localName}${x.classList.contains("hard") ? "!" : ""} ${x.title}`).join());
      const all = `${style} ${show}: ${await alerts("Kitchen")} | ${await alerts("Bathroom")} | ${await alerts("Hall")}`;
      if (!show) assert(all.endsWith(":  |  | "), all);
      else assert(/: i 1.?700 ppm \| ha-icon! Leak \| $/.test(all), all);
      if (show) await shot(page, `card-room-buttons-alerts-${style}`);
      assert(!errors.length, errors.join("\n"));
      await page.close();
    }
  });

  test("a room that isn't there is told", async () => {
    const { page } = await open(fixture, { controls: [{ position: "below", items: [{ rooms: ["sauna", "hall"] }] }] }, { width: 900, height: 900 });
    await page.locator("homeslice-card .issues", { hasText: 'no room "sauna"' }).waitFor({ timeout: 5000 });
    assert((await page.locator("homeslice-card .groups.below button:not(.lights)").allTextContents()).map((x) => x.trim()).join() === "Hall", "the other room");
    await page.close();
  });

  test("the card's editor: rooms below the house, and what their buttons show", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1400 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", controls: [{ items: ["floors"] }] }), loadFixture(fixture));
    const section = page.locator('homeslice-card-editor details[data-section="controls"]');
    await section.locator("summary").first().click();
    const last = () => page.evaluate(() => JSON.stringify(window.editorConfigs.at(-1).controls));
    await section.locator("[data-add-group]").click();
    const group = section.locator('[data-control-group="1"]');
    await group.locator("summary").click();
    await group.locator('[data-group-field="position"]').selectOption("below");
    await group.locator('[data-chip="rooms"]').click();
    assert((await last()) === '[{"items":["floors"]},{"position":"below","items":["rooms"]}]', await last());
    await group.locator('[data-chip="shows:heating"]').click();
    assert((await last()).includes('{"rooms":"all","show":["icon","light"]}'), await last());
    await group.locator('[data-chip="shows:heating"]').click();
    assert((await last()).endsWith('"items":["rooms"]}]'), await last());
    await group.locator('[data-chip="shows:temperature"]').click();
    assert((await last()).includes('{"rooms":"all","show":["icon","heating","temperature","light"]}'), await last());
    // a room left out, whatever else is chosen; a list of one's own stays one
    await group.locator('[data-chip="room:garden"]').click();
    assert((await last()).includes('{"rooms":"all","exclude":["garden"],"show":["icon","heating","temperature","light"]}'), await last());
    await group.locator('[data-chip="shows:temperature"]').click();
    assert((await last()).includes('"items":[{"rooms":"all","exclude":["garden"]}]'), await last());
    await group.locator('[data-chip="room:garden"]').click();
    assert((await last()).endsWith('"items":["rooms"]}]'), await last());
    await page.evaluate(() => window.cardEditor.setConfig({ ...window.editorConfigs.at(-1), controls: [{ items: ["floors"] }, { position: "below", items: [{ rooms: ["hall", "kitchen"] }] }] }));
    await group.locator('[data-chip="room:hall"]').click();
    await group.locator('[data-chip="room:garden"]').click();
    assert((await last()).includes('"items":[{"rooms":["kitchen","garden"]}]'), await last());
    // an order of one's own stays
    await page.evaluate(() => window.cardEditor.setConfig({ ...window.editorConfigs.at(-1), controls: [{ position: "below", items: [{ rooms: "all", show: ["light", "icon"] }] }] }));
    await section.locator('[data-control-group="0"] summary').click();
    await section.locator('[data-control-group="0"] [data-chip="shows:temperature"]').click();
    assert((await last()).includes('"show":["light","icon","temperature"]'), await last());
    await page.close();
  });
});
