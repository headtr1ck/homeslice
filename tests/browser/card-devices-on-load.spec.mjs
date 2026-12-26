// card: what a linked piece does is drawn from the start, not only after its state changes
import { test } from "@playwright/test";
import { assert, open, setBrowser, shot } from "./helpers.mjs";

test("fans already on when the card loads turn right away, one that is off doesn't", async ({ browser }) => {
  setBrowser(browser);
  const { page, errors } = await open("dev/fixtures/demo-hass.json", { feedback: false }, undefined, (f) => {
    const s = (id, state, attributes = {}) => ({ entity_id: id, state, attributes: { friendly_name: id, ...attributes } });
    return {
      ...f,
      // nothing else that moves, which would keep the picture going
      model: {
        schema: 2,
        id: "fans",
        name: "Fans",
        outline: { rect: [0, 0, 6, 5] },
        levels: [
          {
            id: "ground",
            rooms: [
              {
                id: "studio",
                rect: [0, 0, 6, 5],
                furniture: [
                  { type: "ceiling_fan", at: [2, 2], entity: "fan.ceiling" },
                  { type: "item", model: "modern:fan_standing", at: [4.5, 1], entity: "switch.standing" },
                  { type: "item", model: "modern:fan_standing", at: [4.5, 4], entity: "switch.other" },
                ],
              },
            ],
          },
        ],
      },
      states: { "fan.ceiling": s("fan.ceiling", "on", { percentage: 100 }), "switch.standing": s("switch.standing", "on"), "switch.other": s("switch.other", "off") },
    };
  });
  const turn = (id) => page.evaluate((id) => window.card.renderer.deviceState(id)?.turn[0], id);
  await page.waitForFunction(() => ["fan.ceiling", "switch.standing", "switch.other"].every((id) => window.card.renderer.deviceState(id)?.turn.length));
  // (the redraws of loading pass first: they turn the blades a step, too)
  await page.waitForTimeout(500);
  const before = [await turn("fan.ceiling"), await turn("switch.standing"), await turn("switch.other")];
  // (however long the next picture takes)
  await page.waitForFunction((b) => ["fan.ceiling", "switch.standing"].every((id, i) => window.card.renderer.deviceState(id).turn[0] > b[i]), before, { timeout: 30000 }).catch(() => {});
  const after = [await turn("fan.ceiling"), await turn("switch.standing"), await turn("switch.other")];
  await shot(page, "card-devices-on-load");
  assert(after[0] > before[0] && after[1] > before[1], `standing still: ${JSON.stringify({ before, after })}`);
  assert(after[2] === before[2], `turning while off: ${JSON.stringify({ before, after })}`);
  assert(errors.length === 0, errors.join(" | "));
  await page.close();
});
