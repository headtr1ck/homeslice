// card: Home Assistant's to-do items and calendar events, on the plan where they belong
import { test } from "@playwright/test";
import { join } from "node:path";
import { act, assert, browser, calls, open, out, setBrowser } from "./helpers.mjs";

const day = (offset) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test.describe.serial("card, what needs doing", () => {
  let page, errors;
  const panel = () => page.locator("homeslice-card .popup");
  const badge = (text) => page.locator("homeslice-card .piece-badge.todo-badge", { hasText: text });
  const close = async () => {
    await page.locator("homeslice-card .popup button.close").click();
    await page.waitForFunction(() => !document.querySelector("homeslice-card").shadowRoot.querySelector(".popup"));
  };

  test.beforeAll(async ({ browser: b }) => {
    setBrowser(b);
    // what Home Assistant has: a to-do list (made by the app, automations, an assistant) and a calendar
    const lists = (f) => ({
      ...f,
      todo: {
        "todo.chores": [
          { uid: "1", summary: "Winterize: close the main water shutoff", status: "needs_action", due: "2020-11-01" },
          { uid: "2", summary: "Clean the filter", description: "climate.living_room", status: "needs_action" },
          { uid: "3", summary: "Vacuum the living room", status: "needs_action" },
          { uid: "4", summary: "Buy milk", status: "needs_action" },
          { uid: "5", summary: "Oil the main water shutoff", status: "completed" },
        ],
      },
      calendar: { "calendar.house": [{ summary: "Chimney sweep in the living room", start: { date: day(0) }, end: { date: day(1) } }] },
    });
    ({ page, errors } = await open("dev/fixtures/demo-hass.json", { feedback: false, todo: ["todo.chores"], calendar: ["calendar.house"] }, undefined, lists, { icons: true }));
    await act(page, async () => {
      await page.evaluate(() => {
        const m = structuredClone(window.__demoModel);
        m.levels[0].rooms.find((r) => r.id === "living").furniture = [
          { type: "shelf", at: [1, 2], info: { name: "Main water shutoff", note: "Behind the boiler." } },
          { type: "item", model: "modern:ac_outdoor", at: [4, 0.6], entity: "climate.living_room" },
        ];
        window.card.hass.pushModel(m);
      });
      await page.evaluate(() => window.card.renderer.modelsReady());
    });
    await badge("Winterize").waitFor();
  });
  test.afterAll(async () => {
    await page?.close();
  });

  test("items show where they name a place: a piece, a linked entity, a room; the rest nowhere", async () => {
    const texts = await page.locator("homeslice-card .piece-badge.todo-badge").allTextContents();
    assert(texts.length === 3, `badges: ${JSON.stringify(texts)}`);
    assert(await badge("Winterize").evaluate((b) => b.classList.contains("urgent")), "an overdue item isn't red");
    assert(!(await badge("Clean the filter").evaluate((b) => b.classList.contains("urgent"))), "an item without a date is red");
    // the room's item and the calendar's event share the room's note
    assert((await badge("Vacuum the living room").textContent()).includes("+1"), "the room's note doesn't count both");
    assert(!texts.some((t) => t.includes("Buy milk") || t.includes("Oil the")), "an item naming no place, or a done one, is on the plan");
  });

  test("on a piece with a house-book entry: on top of it; Done completes it in Home Assistant", async () => {
    await badge("Winterize").click();
    const todo = panel().locator(".todo");
    await todo.waitFor();
    assert((await panel().locator("header h2").textContent()) === "Main water shutoff", "not the piece's entry");
    assert(await todo.locator("li").first().evaluate((li) => li.classList.contains("pressing")), "the overdue item isn't marked");
    assert((await todo.locator(".when").first().textContent()).includes("overdue since"), "it doesn't say since when");
    await panel().screenshot({ path: join(out, "card-todo.png") });
    await todo.locator("button.todo-done").click();
    const last = (await calls(page)).at(-1);
    assert(last.domain === "todo" && last.service === "update_item" && last.data.item === "1" && last.data.status === "completed" && last.target.entity_id === "todo.chores", `call: ${JSON.stringify(last)}`);
    await page.waitForFunction(() => !document.querySelector("homeslice-card").shadowRoot.querySelector(".popup .todo"));
    await close();
    assert(!(await badge("Winterize").count()), "the note stayed after Done");
  });

  test("on a piece without one: a panel of its own; the line naming the entity isn't shown", async () => {
    await badge("Clean the filter").click();
    const todo = panel().locator(".todo");
    await todo.waitFor();
    assert(!(await todo.textContent()).includes("climate.living_room"), "the entity id shows");
    await close();
  });

  test("a room's panel: everything to do in the room on top, a calendar event without Done", async () => {
    await badge("Vacuum the living room").click();
    const todo = panel().locator(".todo");
    await todo.waitFor();
    const items = await todo.locator("li strong").allTextContents();
    // everything to do in the room: at the room and at its pieces
    assert(JSON.stringify([...items].sort()) === JSON.stringify(["Chimney sweep in the living room", "Clean the filter", "Vacuum the living room"]), `items: ${JSON.stringify(items)}`);
    assert((await todo.locator("li", { hasText: "Chimney sweep" }).locator("button.todo-done").count()) === 0, "a calendar event can be done");
    await close();
    assert(errors.length === 0, errors.join(" | "));
  });
});
