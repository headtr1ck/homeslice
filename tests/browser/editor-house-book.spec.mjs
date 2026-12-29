// editor, the house book: what to know about a piece, a room or a door/window
import { test } from "@playwright/test";
import { assert, base, browser, loadFixture, setBrowser, shot } from "./helpers.mjs";

test.describe.serial("editor, the house book", () => {
  let page, errors;
  const book = () => page.locator("homeslice-panel .inspector details.info");
  // a field saves when it changes: typed, then left
  const type = async (locator, text) => {
    await locator.fill(text);
    await locator.press("Tab");
  };
  const add = async (kind, ...values) => {
    const row = book().locator(`[data-info-add="${kind}"]`);
    for (const [i, v] of values.entries()) await row.locator("input").nth(i).fill(v);
    await row.locator("button").click();
  };
  const level = () => page.evaluate(() => window.panel._model.levels[0]);

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    // the house book's photos as Home Assistant would serve them: a picture for any name
    await page.route("**/api/homeslice/photos/*?authSig=fake", (route) => route.fulfill({ path: "dev/fixtures/picture.png", contentType: "image/png" }));
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupPanel(f), loadFixture("dev/fixtures/demo-hass.json"));
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("a piece: its name, a note, a link, a fact and tasks; private for admins only", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "garden", index: 0 }));
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    await type(book().locator('[data-info="name"]'), "Outdoor spigot");
    await type(book().locator('[data-info="note"]'), "Shutoff in the basement, behind the boiler.\nTurn the yellow handle across the pipe to close.");
    await add("link", "Manual", "https://example.com/spigot.pdf");
    // a link that isn't on the web isn't added
    await add("link", "Nowhere", "ftp://example.com");
    await add("fact", "model", "X200");
    // "yearly" isn't a when: nothing is added; a day of the year and a date are
    await add("task", "Winterize", "yearly");
    assert(!(await level()).rooms.find((r) => r.id === "garden").furniture[0].info.tasks, "a task with an unknown when was added");
    await add("task", "Winterize", "11-01");
    await add("task", "Warranty ends", "2027-05-01");
    await type(book().locator('[data-info-task="0"] input.steps'), "Close the shutoff, then open the spigot to drain.");
    await book().locator('[data-info="private"]').check();
    let info = (await level()).rooms.find((r) => r.id === "garden").furniture[0].info;
    assert(
      JSON.stringify(info) ===
        JSON.stringify({
          name: "Outdoor spigot",
          note: "Shutoff in the basement, behind the boiler.\nTurn the yellow handle across the pipe to close.",
          links: [{ title: "Manual", url: "https://example.com/spigot.pdf" }],
          facts: { model: "X200" },
          tasks: [
            { task: "Winterize", every: "11-01", steps: "Close the shutoff, then open the spigot to drain." },
            { task: "Warranty ends", date: "2027-05-01" },
          ],
          private: true,
        }),
      `info: ${JSON.stringify(info)}`,
    );
    assert((await book().locator("summary").textContent()).includes("(6)"), `summary: ${await book().locator("summary").textContent()}`);
    await shot(page, "editor-house-book");
    // taking things away again leaves no empty parts behind
    await book().locator('[data-info-link="0"] button').click();
    await book().locator('[data-info-fact="model"] button').click();
    await book().locator('[data-info="private"]').uncheck();
    info = (await level()).rooms.find((r) => r.id === "garden").furniture[0].info;
    assert(!("links" in info) && !("facts" in info) && !("private" in info) && info.tasks.length === 2, `after removing: ${JSON.stringify(info)}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a room and a door have one too; an empty one leaves nothing in the house", async () => {
    await page.evaluate(() => {
      window.panel._furn = null;
      window.panel._room = "living";
    });
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    // a room has its own name already
    assert(!(await book().locator('[data-info="name"]').count()), "a room's house book asks for a name");
    await type(book().locator('[data-info="note"]'), "Paint: Farrow & Ball No. 2005");
    assert((await level()).rooms.find((r) => r.id === "living").info?.note === "Paint: Farrow & Ball No. 2005", "room note not saved");
    await type(book().locator('[data-info="note"]'), "");
    assert(!("info" in (await level()).rooms.find((r) => r.id === "living")), "an emptied house book stays in the house");
    await page.evaluate(() => {
      window.panel._room = null;
      window.panel._opening = { src: { kind: "level", index: 0 }, room: "hall" };
    });
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    await type(book().locator('[data-info="name"]'), "Front door");
    assert((await level()).openings[0].info?.name === "Front door", `door info: ${JSON.stringify((await level()).openings[0].info)}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("a note in Markdown: the preview shows it as the card will, pictures only from Home Assistant", async () => {
    await page.evaluate(() => {
      window.panel._opening = null;
      window.panel._furn = { room: "garden", index: 1 };
    });
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    await type(book().locator('[data-info="note"]'), "**Behind** the boiler.\n\n- Close it\n- Drain\n\n![The valve](/local/valve.jpg)\n\n![Elsewhere](https://example.com/valve.jpg)");
    const preview = book().locator(".info-preview");
    await preview.waitFor();
    assert((await preview.locator("strong").textContent()) === "Behind", "no bold in the preview");
    assert((await preview.locator("li").count()) === 2, "no list in the preview");
    assert((await preview.locator('img[src="/local/valve.jpg"]').count()) === 1, "Home Assistant's own picture isn't shown");
    assert((await preview.locator("figcaption").textContent()) === "The valve", "the picture has no caption");
    // a picture on another site is a link, never loaded
    assert(!(await preview.locator('img[src^="https:"]').count()), "a picture from another site was loaded");
    assert((await preview.locator('a[href="https://example.com/valve.jpg"]').textContent()) === "Elsewhere", "the outside picture isn't a link");
    await shot(page, "editor-house-book-markdown");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("notes for an occasion: while a sensor is on, in a season, for admins only", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "garden", index: 2 }));
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    const notes = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "garden").furniture[2].info?.notes);
    const add = book().locator('[data-info-add="note"]');
    await add.locator("textarea").fill("**Leak!** Close the main valve.");
    await add.locator("button").click();
    await add.locator("textarea").fill("Drain the spigot.");
    await add.locator("button").click();
    const note = (i) => book().locator(`[data-info-note="${i}"]`);
    await note(0).locator("label", { hasText: "Only shown while on" }).locator("select").selectOption("binary_sensor.kitchen_motion");
    await type(note(1).locator("input.note-title"), "Before the frost");
    await note(1).locator("label", { hasText: "Only shown during" }).locator("select").selectOption("winter");
    await note(1).locator("input.note-private").check();
    let list = await notes();
    assert(
      JSON.stringify(list) ===
        JSON.stringify([
          { text: "**Leak!** Close the main valve.", when: "binary_sensor.kitchen_motion" },
          { text: "Drain the spigot.", title: "Before the frost", during: "winter", private: true },
        ]),
      `notes: ${JSON.stringify(list)}`,
    );
    assert((await note(0).locator(".info-preview strong").textContent()) === "Leak!", "the note has no preview");
    await shot(page, "editor-house-book-notes");
    // conditions taken away leave no empty keys; a removed note is gone
    await note(1).locator("input.note-private").uncheck();
    await note(1).locator("label", { hasText: "Only shown during" }).locator("select").selectOption("");
    await note(0).locator("button.icon").click();
    list = await notes();
    assert(JSON.stringify(list) === JSON.stringify([{ text: "Drain the spigot.", title: "Before the frost" }]), `after: ${JSON.stringify(list)}`);
    assert(errors.length === 0, errors.join(" | "));
  });

  test("photos: uploaded from the inspector, shown small, into the note", async () => {
    await page.evaluate(() => (window.panel._furn = { room: "garden", index: 3 }));
    await book().waitFor();
    if (!(await book().evaluate((d) => d.open))) await book().locator("summary").click();
    // a tiny PNG, twice: as two files
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await book().locator(".info-upload input").setInputFiles([
      { name: "Main valve.png", mimeType: "image/png", buffer: png },
      { name: "Spigot.png", mimeType: "image/png", buffer: png },
    ]);
    const photos = () => page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "garden").furniture[3].info?.photos);
    await page.waitForFunction(() => window.panel._model.levels[0].rooms.find((r) => r.id === "garden").furniture[3].info?.photos?.length === 2);
    const files = await photos();
    assert(/^main-valve-\d{16}\.jpg$/.test(files[0]) && files[1].startsWith("spigot-"), `photos: ${JSON.stringify(files)}`);
    assert((await book().locator(".info-photos img").first().getAttribute("src")) === `/api/homeslice/photos/${files[0]}?authSig=fake`, "no thumbnail");
    // into the note: the photo by its name, drawn in the preview
    await book().locator('[data-info-photo="0"] button').first().click();
    const note = await page.evaluate(() => window.panel._model.levels[0].rooms.find((r) => r.id === "garden").furniture[3].info.note);
    assert(note === `![](${files[0]})`, `note: ${note}`);
    assert((await book().locator(".info-preview img").getAttribute("src")) === `/api/homeslice/photos/${files[0]}?authSig=fake`, "the photo isn't in the preview");
    await book().locator('[data-info-photo="1"] button').nth(1).click();
    assert(JSON.stringify(await photos()) === JSON.stringify([files[0]]), "the photo wasn't removed");
    assert(errors.length === 0, errors.join(" | "));
  });

  test("the printable house book: a plan per floor with the entries numbered, each with what is chosen", async () => {
    // one entry private: left out unless asked for
    await page.evaluate(() => {
      const m = structuredClone(window.panel._model);
      m.levels[0].rooms.find((r) => r.id === "living").info = { note: "Code for the alarm: 1234", private: true };
      // and a note for an occasion: the book says when it applies
      const garden = m.levels[0].rooms.find((r) => r.id === "garden");
      garden.furniture[2].info.notes = [{ title: "Before the frost", text: "Drain the spigot.", when: "binary_sensor.kitchen_motion", during: "winter" }];
      window.panel.commit(m);
      window.panel._furn = null;
      window.panel._room = null;
      window.panel._opening = null;
    });
    await page.locator("homeslice-panel header button[aria-label='House settings']").click();
    // (photos as Home Assistant would serve them, for the book's page too)
    await page.context().route("**/api/homeslice/photos/*?authSig=fake", (route) => route.fulfill({ path: "dev/fixtures/picture.png", contentType: "image/png" }));
    const open = async () => {
      const [book] = await Promise.all([page.waitForEvent("popup"), page.locator("homeslice-panel button[data-book-open]").click()]);
      // (the plans are drawn first: the page says so meanwhile)
      await book.locator("h1").waitFor({ timeout: 30000 });
      return book;
    };
    let book = await open();
    assert((await book.locator("h1").textContent()).includes("House book"), "no title");
    const names = await book.locator(".entry h3").allTextContents();
    assert(names.some((n) => n.includes("Outdoor spigot")) && names.some((n) => n.includes("Patio door") || n.includes("Front door")), `entries: ${JSON.stringify(names)}`);
    assert(!(await book.content()).includes("1234"), "a private entry is in the book");
    // the plan: the card's 2D plan of the floor, a numbered dot per entry on it
    assert((await book.locator(".plan-picture img").getAttribute("src")).startsWith("data:image/png"), "no drawn plan");
    assert((await book.locator(".plan-picture .marker").count()) === names.length, "the plan doesn't number every entry");
    assert((await book.locator(".entry strong", { hasText: "Behind" }).count()) >= 1, "a note's Markdown isn't drawn");
    const occasion = await book.locator(".note h4", { hasText: "Before the frost" }).textContent();
    assert(occasion.includes("while Kitchen motion is on") && occasion.includes("during Winter"), `occasion: ${occasion}`);
    assert((await book.locator('.photos img[src^="/api/homeslice/photos/"][src$="?authSig=fake"]').count()) >= 1, "no photos");
    assert((await book.locator(".tasks li", { hasText: "Winterize" }).count()) === 1, "no tasks");
    await book.screenshot({ path: "test-results/editor-house-book-print.png", fullPage: true });
    await book.close();
    // private too, and without photos and plans
    await page.locator('homeslice-panel [data-chip="private"]').click();
    await page.locator('homeslice-panel [data-chip="photos"]').click();
    await page.locator('homeslice-panel [data-chip="plans"]').click();
    book = await open();
    assert((await book.content()).includes("1234"), "the private entry is missing when asked for");
    assert(!(await book.locator(".photos img").count()) && !(await book.locator(".plan-picture, svg.plan").count()), "photos or plans that weren't chosen");
    await book.close();
    assert(errors.length === 0, errors.join(" | "));
  });
});
