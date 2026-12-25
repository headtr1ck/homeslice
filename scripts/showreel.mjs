// The README's animation (docs/images/showreel.webp): the demo house going through its
// looks and views — 3D by day, lights coming on, shutters and a door, night, the white
// model and the blueprint, one floor, a cut through the house, the tilted and the flat plan.
// Run `npm run build` first; `node scripts/showreel.mjs [out-file]`.
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { base, browser, fixture, icons, root, server, showcase } from "./demo-house.mjs";
import { SECTIONS } from "./demo-model.mjs";

const out = process.argv[2] ?? join(root, "docs/images/showreel.webp");
const frames = mkdtempSync(join(tmpdir(), "showreel-"));
const FPS = 8;
// degrees a second the house turns, the same in every 3D scene
const TURN = 7.5;
// (turned so that the cut, which is seen from 180°, starts where the house has turned to by then, after 13.55 s)
const START = 180 - 13.55 * TURN;
let n = 0;
let lit = 0;

const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
// the page's time only moves on from frame to frame, so that a slow picture doesn't make it stutter
await page.clock.install();
await page.addInitScript((i) => (window.__icons = i), icons);
await page.goto(`${base}/dev/harness.html`);
await page.waitForFunction(() => window.ready);
const f = showcase(fixture());
// start dark inside: the lights come on in the reel
for (const id of Object.keys(f.states)) if (id.startsWith("light.")) f.states[id] = { ...f.states[id], state: "off" };
f.states["sun.sun"] = { entity_id: "sun.sun", state: "above_horizon", attributes: { azimuth: 200, elevation: 35 } };
f.states["binary_sensor.terrace_door"] = { entity_id: "binary_sensor.terrace_door", state: "off", attributes: { device_class: "door", friendly_name: "Terrace door" } };
f.config = { latitude: 48.4, longitude: 10.9 };
// the living room's garden door opens with its contact
const living = f.model.levels[0];
for (const o of living.openings ?? []) if (o.room === "living" && o.type === "door") o.contact = "binary_sensor.terrace_door";
f.model.sections = SECTIONS.filter((s) => s.id === "living");
await page.evaluate((m) => (window.__demoModel = m), f.model);
const base3d = { height: 560, view: { azimuth: START, elevation: 38, furniture: "detailed" } };
await page.evaluate(([fx, c]) => window.setup(fx, c), [f, base3d]);
await page.waitForTimeout(500);
await page.evaluate(() => window.card.renderer.modelsReady());
await page.waitForTimeout(1200);
// a caption over the card
await page.evaluate(() => {
  const c = document.createElement("div");
  c.id = "caption";
  Object.assign(c.style, { position: "fixed", left: "50%", bottom: "18px", transform: "translateX(-50%)", padding: "6px 16px", borderRadius: "16px", background: "rgba(20,24,28,.78)", color: "#fff", font: "600 17px system-ui, sans-serif", zIndex: 99, letterSpacing: ".02em" });
  document.body.appendChild(c);
});

const caption = (text) => page.evaluate((t) => (document.getElementById("caption").textContent = t), text);
const config = (patch) => page.evaluate((p) => window.card.setConfig({ ...window.card.config, ...p }), patch);
/** A new mode: the card builds the house again. */
const rebuild = (patch) =>
  page.evaluate((p) => {
    window.card.setConfig({ ...window.card.config, ...p });
    window.card.loadedFor = undefined;
    window.card._level = null;
    window.card.hass = window.card.hass;
  }, patch);
const call = (domain, service, entity) => page.evaluate(([d, s, e]) => window.card.hass.callService(d, s, {}, { entity_id: e }), [domain, service, entity]);
const state = (id, s, attributes) => page.evaluate(([id, s, a]) => window.card.hass.setState(id, s, a), [id, s, attributes ?? {}]);
const button = (text) => page.locator("homeslice-card nav.levels button", { hasText: text }).click();
/** Lets a change finish before the next picture. */
async function settle(ms = 1500) {
  for (let t = 0; t < ms; t += 100) {
    await page.clock.runFor(100);
    await page.waitForTimeout(30);
  }
}
async function shoot(seconds, { turn = TURN, each = async () => {} } = {}) {
  for (let i = 0; i < Math.round(seconds * FPS); i++) {
    await each(i / FPS);
    if (turn)
      await page.evaluate((d) => {
        window.card.renderer.orbit(d, 0);
        // the labels go with it (while the view changes there are none)
        if (!window.card.transitioning) window.card.placeLabels();
      }, turn / FPS);
    await page.clock.runFor(1000 / FPS);
    await page.screenshot({ path: join(frames, `f${String(n++).padStart(4, "0")}.png`) });
  }
}
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

await caption("3D — your home, live");
await shoot(1.625);
await caption("Lights in their colours");
// (the garden's stay off: they would drown the light from the windows at night)
const lights = await page.evaluate(() => Object.keys(window.card.hass.states).filter((id) => id.startsWith("light.") && id !== "light.garden"));
await shoot(2.25, { each: async (t) => t >= lit * 0.35 && lights[lit] && call("light", "turn_on", lights[lit++]) });
await caption("Shutters and doors follow their sensors");
await call("cover", "close_cover", "cover.living_room");
await state("binary_sensor.terrace_door", "on");
await shoot(1.625);
await caption("Night");
await state("sun.sun", "below_horizon", { azimuth: 300, elevation: -15 });
await config({ look: "night" });
await settle();
await shoot(2.25);
await caption("White model");
await config({ look: "white" });
await settle();
await shoot(1.25);
await caption("Blueprint");
await config({ look: "blueprint" });
await settle();
await shoot(1.25);
// (a state after its settings changed: the card builds the house again, seen from the start)
const turned = await page.evaluate(() => window.card.renderer.orientation.azimuth);
await state("sun.sun", "above_horizon", { azimuth: 200, elevation: 35 });
await config({ look: "day" });
await caption("One floor at a time");
await settle();
// the views the card goes to, on the way round: one floor, all of them again (0.6 s each), the cut at 180°
await page.evaluate(
  ([now, floor, all]) => {
    const r = window.card.renderer;
    r.orbit(now - r.orientation.azimuth, 0);
    r.view = { ...r.view, azimuth: all, levels: { ground: { azimuth: floor } } };
  },
  [turned, turned + 0.6 * TURN, turned + 2.85 * TURN],
);
await button("Ground Floor");
await shoot(2.25);
await caption("Sections — cut through the house");
await button("Living and kids");
await shoot(3.25, { turn: 0 });
await button("All floors");
await settle();
await caption("2.5D — a tilted plan");
await rebuild({ mode: "tilted" });
await settle();
await shoot(2, { turn: 0 });
await caption("2D — a floor plan");
await rebuild({ mode: "plan" });
await settle();
await shoot(2, { turn: 0 });

await browser.close();
server.close();
// an animated WebP: small, sharp, loops (below quality 85, softly lit walls turn blocky)
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%04d.png"), "-vf", "scale=860:-1:flags=lanczos", "-loop", "0", "-c:v", "libwebp_anim", "-quality", "85", "-compression_level", "6", out]);
console.log(`${readdirSync(frames).length} frames → ${out}`);
if (!process.env.KEEP_FRAMES) rmSync(frames, { recursive: true, force: true });
else console.log(`frames kept in ${frames}`);
