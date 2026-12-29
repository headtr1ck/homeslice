// card: the house book, what to know about a piece, a door/window or a room
import { test } from "@playwright/test";
import { join } from "node:path";
import { act, assert, browser, calls, open, out, setBrowser } from "./helpers.mjs";

test.describe.serial("card, the house book", () => {
  let page, errors;
  const panel = () => page.locator("homeslice-card .popup");
  // where a piece in the living room is on screen, once the card finds it there (under load
  // its pieces take a moment after the house is drawn)
  const at = async (index, height = 0.4) => {
    const spot = ([index, height]) => {
      const f = window.card.house.levels[0].rooms.find((r) => r.id === "living").furniture[index];
      const p = window.card.renderer.project("ground", f.at, height);
      const found = window.card.renderer.pickPiece(p.x, p.y);
      const r = window.card.renderer.renderer.domElement.getBoundingClientRect();
      return found && found.info === f.info ? { x: r.left + p.x, y: r.top + p.y } : null;
    };
    await page.waitForFunction(spot, [index, height], { timeout: 30000 });
    return page.evaluate(spot, [index, height]);
  };
  const close = async () => {
    await page.locator("homeslice-card .popup button.close").click();
    await page.waitForFunction(() => !document.querySelector("homeslice-card").shadowRoot.querySelector(".popup"));
  };

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { feedback: false }, undefined, undefined, { icons: true }));
    // the house book's photos as Home Assistant would serve them: a picture for any name
    await page.route("**/api/homeslice/photos/*?authSig=fake", (route) => route.fulfill({ path: "dev/fixtures/picture.png", contentType: "image/png" }));
    await act(page, async () => {
      await page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        const level = m.levels[0];
        const living = level.rooms.find((r) => r.id === "living");
        living.info = { note: "Paint: **Farrow & Ball** No. 2005", facts: { floor: "oak" } };
        living.furniture = [
          {
            type: "shelf",
            at: [1, 2],
            info: {
              name: "Main water shutoff",
              note: "Behind the boiler, left of the pipe.",
              notes: [
                // the kitchen's motion sensor (on) stands in for a leak sensor
                { text: "**Leak!** Turn the yellow handles across the pipe.", when: "binary_sensor.kitchen_motion" },
                { title: "For the plumber", text: "22 mm copper pipe" },
              ],
              facts: { model: "X200", installed: "2019-04" },
              tasks: [{ task: "Winterize the spigots", every: "11-01", steps: "Close the valve, then **drain** the spigot." }, { task: "Check for drips", every: "6mo" }],
              links: [{ title: "Manual", url: "https://example.com/valve.pdf" }],
              photos: ["main-valve-0000000000000001.jpg", "main-valve-0000000000000002.jpg"],
            },
          },
          { type: "tv", at: [4, 0.6], entity: "media_player.living_room_tv", info: { name: "TV corner", note: "The remote is in the drawer." } },
          // (in a corner: the room's label, over its middle, would take the tap)
          { type: "shelf", at: [6.5, 4.8], info: { name: "Alarm panel", note: "Code 1234", private: true } },
        ];
        const door = level.openings.findIndex((o) => o.room === "living" && o.type === "door");
        level.openings[door].info = { name: "Patio door", note: "Spare key: with the neighbours." };
        window.card.hass.pushModel(m);
      });
      await page.evaluate(() => window.card.renderer.modelsReady());
    });
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a tap on a piece with only an entry shows it: the live note first, facts, tasks, links", async () => {
    const p = await at(0);
    await page.mouse.click(p.x, p.y);
    const book = panel().locator(".house-book");
    await book.waitFor();
    assert((await panel().locator("header h2").textContent()) === "Main water shutoff", "wrong title");
    const notes = book.locator("section.book-note");
    assert(await notes.first().evaluate((n) => n.classList.contains("live")), "the live note isn't first");
    assert((await notes.first().locator("strong").textContent()) === "Leak!", "the note's Markdown isn't drawn");
    assert((await notes.nth(1).textContent()).includes("Behind the boiler"), "the plain note isn't second");
    assert((await notes.nth(2).locator("h3").textContent()).includes("For the plumber"), "the titled note is missing");
    assert((await book.locator(".facts dd").first().textContent()) === "X200", "no facts");
    // (the date as the language writes it: "November 1" in the harness's English)
    const task = (await book.locator(".tasks li").first().textContent()).replace(/\s+/g, " ");
    assert(task.includes("Winterize the spigots") && /every year on (1 November|November 1)/.test(task) && task.includes("next:"), `task: ${task}`);
    assert((await book.locator(".tasks li").nth(1).textContent()).includes("every 6 months"), "the interval isn't in words");
    assert((await book.locator(".tasks li strong").nth(1).textContent()) === "drain", "steps aren't Markdown");
    assert((await book.locator('.links a[href="https://example.com/valve.pdf"]').textContent()).includes("Manual"), "no link");
    const srcs = await book.locator(".photos img").evaluateAll((imgs) => imgs.map((i) => i.getAttribute("src")));
    assert(JSON.stringify(srcs) === JSON.stringify(["/api/homeslice/photos/main-valve-0000000000000001.jpg?authSig=fake", "/api/homeslice/photos/main-valve-0000000000000002.jpg?authSig=fake"]), `photos: ${JSON.stringify(srcs)}`);
    await panel().screenshot({ path: join(out, "card-house-book.png") });
    await close();
  });

  test("a room's panel shows its entry and what in it has one; from there, back again", async () => {
    // (as a tap on the room's floor does)
    await page.evaluate(() => window.card.openPopup("ground/living"));
    const about = panel().locator("section.about");
    await about.waitFor();
    assert((await about.locator("strong").textContent()) === "Farrow & Ball", "the room's note isn't there");
    await panel().screenshot({ path: join(out, "card-house-book-room.png") });
    const items = await panel().locator(".described-item span").allTextContents();
    // the private entry isn't listed for someone who isn't an admin
    assert(JSON.stringify(items) === JSON.stringify(["Main water shutoff", "TV corner", "Patio door"]), `listed: ${JSON.stringify(items)}`);
    await panel().locator(".described-item", { hasText: "Patio door" }).click();
    assert((await panel().locator("header h2").textContent()) === "Patio door", "the door's entry didn't open");
    assert((await panel().locator(".house-book").textContent()).includes("Spare key"), "the door's note is missing");
    await panel().screenshot({ path: join(out, "card-house-book-door.png") });
    await panel().locator("button.back").click();
    await about.waitFor();
    await close();
  });

  test("a linked piece keeps its tap; a long press shows its entry with a way to HA's details", async () => {
    const p = await at(1, 0.6);
    // a right click is a long press
    await page.mouse.click(p.x, p.y, { button: "right" });
    await panel().locator(".house-book").waitFor();
    assert((await panel().locator("header h2").textContent()) === "TV corner", "wrong entry");
    await page.evaluate(() => {
      window.moreInfo = [];
      window.addEventListener("hass-more-info", (e) => window.moreInfo.push(e.detail.entityId));
    });
    await panel().locator(".info-entity button").click();
    assert((await page.evaluate(() => window.moreInfo)).includes("media_player.living_room_tv"), "HA's details didn't open");
    if (await panel().count()) await close();
  });

  test("a private entry: nothing for someone who isn't an admin, all of it for an admin", async () => {
    const p = await at(2);
    await page.mouse.click(p.x, p.y);
    // the tap goes to the room instead
    await panel().waitFor();
    assert((await panel().locator("header h2").textContent()) !== "Alarm panel", "a private entry opened for someone who isn't an admin");
    await close();
    await page.evaluate(() => (window.card.hass.user = { is_admin: true }));
    await page.mouse.click(p.x, p.y);
    await panel().locator(".house-book").waitFor();
    assert((await panel().locator("header h2").textContent()) === "Alarm panel", "the admin doesn't get the private entry");
    assert((await panel().locator(".house-book .private").count()) === 1, "it isn't marked as private");
    await close();
    await page.evaluate(() => delete window.card.hass.user);
  });

  test("a door with an entry is tappable even without an entity", async () => {
    const tappable = await page.evaluate(() => window.card.renderer.described.some((o) => o.userData.opening && o.userData.info?.name === "Patio door" && !o.userData.entity));
    assert(tappable, "the door has no tap target");
    assert((await calls(page)).length === 0, "something was switched");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("search: what the house book knows, then there; a room on another floor; nothing private", async () => {
    const field = page.locator("homeslice-card .search input");
    const results = page.locator("homeslice-card .search-results button");
    await page.locator("homeslice-card .search-open").click();
    await field.waitFor();
    assert(await field.evaluate((i) => i === i.getRootNode().activeElement), "the field isn't focused");
    await field.fill("plumber");
    assert((await results.first().locator(".found-name").textContent()) === "Main water shutoff", "the valve isn't found by its note");
    assert((await results.first().locator(".found-snippet").textContent()) === "For the plumber", "no matching words under it");
    await page.locator("homeslice-card .search").screenshot({ path: join(out, "card-search.png") });
    await field.press("Enter");
    await panel().locator(".house-book").waitFor();
    assert((await panel().locator("header h2").textContent()) === "Main water shutoff", "Enter didn't open the valve");
    await close();
    // a room on the first floor: that floor, then its panel
    await page.locator("homeslice-card .search-open").click();
    await field.fill("bedroom");
    await results.first().click();
    await panel().waitFor();
    assert((await panel().locator("header h2").textContent()) === "Bedroom", "the room's panel didn't open");
    assert((await page.evaluate(() => window.card._level)) === "first", `floor: ${await page.evaluate(() => window.card._level)}`);
    await close();
    // the arrow keys pick; a private entry isn't found by someone who isn't an admin
    await page.locator("homeslice-card .search-open").click();
    await field.fill("o");
    await field.press("ArrowDown");
    assert(await results.nth(1).evaluate((b) => b.classList.contains("active")), "the arrow key didn't pick the next one");
    await field.fill("alarm");
    assert(!(await results.count()), "a private entry was found");
    await field.fill("zebra");
    assert((await page.locator("homeslice-card .search-none").count()) === 1, "no 'nothing found'");
    await field.press("Escape");
    assert(!(await page.locator("homeslice-card .search").count()), "Escape didn't close the search");
    assert(errors.length === 0, errors.join(" | "));
  });
});
