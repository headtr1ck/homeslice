// What the browser tests share: the card or editor opened on the harness page with a fixture
// house and a pretend Home Assistant, and small helpers. The harness is served by
// tests/browser/serve.mjs (playwright.config.mjs starts it); screenshots go to test-results/.
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import * as mdi from "@mdi/js";
import { parse } from "yaml";

export const root = resolve(import.meta.dirname, "../..");
export const out = join(root, "test-results");
mkdirSync(out, { recursive: true });
export const base = process.env.BT_BASE ?? `http://127.0.0.1:${process.env.BT_PORT ?? 4317}`;

export const loadFixture = (file) => {
  const f = JSON.parse(readFileSync(join(root, file), "utf8"));
  f.model = parse(readFileSync(join(root, f.model), "utf8"));
  return f;
};

/** The worker's browser (each spec sets it in its beforeAll). */
export let browser = null;
export const setBrowser = (b) => (browser = b);

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** The real icons the frontend names (the harness draws them instead of their names), made once. */
let iconMap = null;
function icons() {
  if (iconMap) return iconMap;
  const names = new Set();
  const scan = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) scan(join(dir, e.name));
      else if (/\.ts$/.test(e.name)) for (const m of readFileSync(join(dir, e.name), "utf8").matchAll(/mdi:([a-z0-9-]+)/g)) names.add(m[1]);
    }
  };
  scan(join(root, "frontend"));
  const camel = (name) => `mdi${name.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())}`;
  return (iconMap = Object.fromEntries([...names].filter((n) => mdi[camel(n)]).map((n) => [n, mdi[camel(n)]])));
}

/** `options.icons`: draw real icons (for pictures where their size matters), not their names. `context`: a browser context of one's own (touch). */
export async function open(fixtureFile, config = {}, viewport = { width: 1632, height: 1000 }, edit = (fixture) => fixture, options = {}, context = null) {
  const page = await (context ? context.newPage() : browser.newPage({ viewport }));
  if (options.icons) await page.addInitScript((i) => (window.__icons = i), icons());
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}/dev/harness.html`);
  await page.waitForFunction(() => window.ready);
  const fixture = edit(loadFixture(fixtureFile));
  await page.evaluate((m) => (window.__demoModel = m), fixture.model);
  await page.evaluate(([f, c]) => window.setup(f, c), [fixture, config]);
  // the first size measurement triggers one more redraw; let it pass before acting
  await page.waitForTimeout(250);
  return { page, errors };
}

export const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
export const calls = (page) => page.evaluate(() => window.card.hass.calls);
export const state = (page, id) => page.evaluate((id) => window.card.hass.states[id]?.state, id);
export const labelNames = (page) => page.locator("homeslice-card .label span.name").allTextContents();
export const triangles = (page) => page.evaluate(() => window.card.renderer.renderer.info.render.triangles);
/** Resolves after the card's next redraw; start it before the action that triggers it. */
export const nextRender = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        window.card.addEventListener("homeslice-rendered", resolve, { once: true });
        setTimeout(() => reject(new Error("the card did not redraw within 25 s")), 25000);
      }),
  );
export async function act(page, action) {
  const rendered = nextRender(page);
  await action();
  await rendered;
  // a floor change animates: done when the card has arrived (on a busy machine that takes a while)
  await page.waitForFunction(() => !window.card?.transitioning, null, { timeout: 30000 });
}
export const lamp = (page, label) => page.locator(`homeslice-card button.lamp[aria-label$="lights in ${label}"]`);

/** Picks where the editor's furniture comes from: in the furniture tool's flyout (opened if it isn't). */
/** A model on its way in (upload, Sketchfab): its detail dialog, kept as it suggests. */
export async function keepImport(page) {
  const keep = page.locator("homeslice-panel .model-import button[data-import-keep]");
  await keep.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => !window.panel.shadowRoot.querySelector(".model-import button[data-import-keep]")?.disabled);
  await keep.click();
  await page.locator("homeslice-panel .model-import").waitFor({ state: "detached" });
}

export async function librarySource(page, source) {
  if (!(await page.locator("homeslice-panel .flyout").count())) await page.locator('homeslice-panel aside.tools button[data-tool="furniture"]').click();
  await page.locator(`homeslice-panel .flyout button[data-source="${source}"]`).click();
}
