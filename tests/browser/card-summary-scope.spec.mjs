// card: a summary with scope: house keeps the whole house's badges while one floor is shown
import { test } from "@playwright/test";
import { assert, base, loadFixture, open, setBrowser } from "./helpers.mjs";

const names = (page, where) => page.locator(`homeslice-card ${where} .badge`).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label").split(": ")[0]));

test.describe.serial("summary scope", () => {
  test.beforeAll(({ browser: b }) => setBrowser(b));

  test("by default a summary follows the floor; with scope: house it keeps every room, in the same order", async () => {
    const { page, errors } = await open("dev/fixtures/demo-hass.json", {
      hide: ["light"],
      summaries: [{ type: "light" }, { type: "light", scope: "house", top: "16px", right: "16px" }],
    });
    await page.locator("homeslice-card .summaries-below .badge").first().waitFor();
    const all = await names(page, ".summaries-below");
    assert(all.includes("Kitchen") && all.includes("Bedroom"), `the overview: ${all}`);
    const house = await names(page, ".wrap .summary");
    assert(house.join() === all.join(), `the same rooms in the overview: ${house} / ${all}`);
    // the first floor: the plain summary shrinks to its rooms, the house-wide one stays
    await page.evaluate(() => window.card.selectLevel("first"));
    await page.waitForFunction(() => !window.card.shadowRoot.querySelector('.summaries-below .badge[aria-label^="Kitchen:"]'));
    const floor = await names(page, ".summaries-below");
    assert(floor.includes("Bedroom") && !floor.includes("Kitchen"), `a floor's: ${floor}`);
    assert((await names(page, ".wrap .summary")).join() === all.join(), `the house's, unchanged: ${await names(page, ".wrap .summary")}`);
    assert(!errors.length, errors.join("\n"));
    await page.close();
  });

  test("the card's editor: which rooms a summary counts", async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await page.goto(`${base}/dev/harness.html`);
    await page.waitForFunction(() => window.ready);
    await page.evaluate((f) => window.setupCardEditor(f, { type: "custom:homeslice-card", house: "demo", summaries: [{ type: "light" }] }), loadFixture("dev/fixtures/demo-hass.json"));
    const scope = page.locator("homeslice-card-editor select[data-summary-scope]");
    // the row fits the panel, its remove button too (also in a narrow one)
    for (const width of ["", "300px"]) {
      const over = await scope.evaluate((el, w) => {
        const host = el.getRootNode().host;
        if (w) host.style.cssText = `display:block;width:${w}`;
        return Math.max(...[...el.parentElement.children].map((x) => x.getBoundingClientRect().right)) - host.getBoundingClientRect().right;
      }, width);
      assert(over <= 0, `${over} px wider than the panel (${width || "usual width"})`);
    }
    await scope.selectOption("house");
    assert((await page.evaluate(() => window.editorConfigs.at(-1).summaries[0].scope)) === "house", "scope written");
    await scope.selectOption("floor");
    assert((await page.evaluate(() => "scope" in window.editorConfigs.at(-1).summaries[0])) === false, "the usual written down");
    await page.close();
  });
});
