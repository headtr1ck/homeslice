// What the scheduled issue and pull-request run has to do, without a model reading anything:
// open issues triage hasn't seen, `needs-info` issues the reporter answered since, issues
// waiting for a fix (`reproduced` or `fix`), and contributors' pull requests whose latest
// commit has no review yet. Prints one line each ("triage #N", "fix #N", "review #N"), or
// "nothing to do". Usage: node scripts/issues-pending.mjs   (needs `gh`, logged in)
import { execFileSync } from "node:child_process";

const MAINTAINER = "headtr1ck";
/** Authors whose pull requests get no automatic review: the maintainer's own (and the fixes the runner opens), and dependency updates (CI checks those). */
const NO_REVIEW = new Set([MAINTAINER, "dependabot", "app/dependabot", "dependabot[bot]"]);
const gh = (...args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8" }) || "[]");
const list = (search, fields = "number,title") => gh("issue", "list", "--state", "open", "--limit", "100", "--search", search, "--json", fields);

const lines = [];
for (const i of list(`-label:triaged -author:${MAINTAINER}`)) lines.push(`triage #${i.number} ${i.title}`);
// the reporter answered: the last comment is not the maintainer's (triage writes as that account)
for (const i of list("label:needs-info", "number,title,comments")) {
  const last = i.comments.at(-1);
  if (last && last.author?.login !== MAINTAINER) lines.push(`triage #${i.number} ${i.title} (answered)`);
}
for (const i of list("label:reproduced,fix")) lines.push(`fix #${i.number} ${i.title}`);
// pull requests: the review comment ends with the commit it saw
for (const p of gh("pr", "list", "--state", "open", "--limit", "100", "--json", "number,title,author,isDraft,headRefOid,comments")) {
  if (p.isDraft || NO_REVIEW.has(p.author?.login)) continue;
  const seen = p.comments
    .filter((c) => c.author?.login === MAINTAINER)
    .map((c) => /<!-- homeslice-review sha=([0-9a-f]{7,40}) -->/.exec(c.body)?.[1])
    .filter(Boolean);
  if (!seen.some((sha) => p.headRefOid.startsWith(sha))) lines.push(`review #${p.number} ${p.title}${seen.length ? " (new commits)" : ""}`);
}
console.log(lines.length ? lines.join("\n") : "nothing to do");
