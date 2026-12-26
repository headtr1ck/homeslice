// The browser test files no group in .github/workflows/ci.yml names: CI's last browser job runs
// them, so a new spec file is never left out.   npx playwright test $(node scripts/rest-specs.mjs)
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";

const groups = parse(readFileSync(".github/workflows/ci.yml", "utf8")).jobs.browser.strategy.matrix.include;
// (as Playwright reads them: patterns for the file's path)
const named = groups.flatMap((g) => (g.files ?? "").split(" ").filter(Boolean)).map((f) => new RegExp(f));
const rest = readdirSync("tests/browser").filter((f) => f.endsWith(".spec.mjs")).map((f) => `tests/browser/${f}`);
console.log(rest.filter((f) => !named.some((n) => n.test(f))).join(" "));
