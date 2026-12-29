#!/usr/bin/env node
// Keeps houses as this release writes them in tests/frozen/<version>/: the examples, one
// with every built-in piece and every choice, one with every door and window, one with every part of the house book. Every
// later release must keep opening them (frontend/model/frozen.test.ts, tests/test_validate.py).
// Run when making a release: node scripts/freeze.mjs 0.3.0
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "vite";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error("Usage: node scripts/freeze.mjs <version>, e.g. 0.3.0");
  process.exit(1);
}
const root = resolve(import.meta.dirname, "..");
const dir = join(root, "tests/frozen", version);
if (existsSync(dir)) {
  console.error(`${dir} exists already: a release's houses are kept as they were`);
  process.exit(1);
}
const out = join(root, "node_modules/.cache/freeze");
await build({
  root,
  logLevel: "warn",
  configFile: false,
  publicDir: false,
  build: { outDir: out, emptyOutDir: true, ssr: true, rollupOptions: { input: join(root, "dev/freeze-entry.ts"), output: { entryFileNames: "entry.mjs", format: "es" } } },
});
const { piecesHouse, openingsHouse } = await import(join(out, "entry.mjs"));
mkdirSync(dir, { recursive: true });
for (const f of ["demo.yaml", "showcase.yaml"]) copyFileSync(join(root, "examples", f), join(dir, f));
for (const f of readdirSync(join(root, "examples/houses")).filter((f) => f.endsWith(".yaml"))) copyFileSync(join(root, "examples/houses", f), join(dir, f));
copyFileSync(join(root, "dev/fixtures/house-book.yaml"), join(dir, "house-book.yaml"));
writeFileSync(join(dir, "pieces.yaml"), piecesHouse(version));
writeFileSync(join(dir, "openings.yaml"), openingsHouse(version));
console.log(`tests/frozen/${version}: ${readdirSync(dir).join(", ")}`);
