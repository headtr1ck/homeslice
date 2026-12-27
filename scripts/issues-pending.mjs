// What the scheduled issue and pull-request run has to do, without a model reading anything:
// open issues triage hasn't seen, `needs-info` issues the reporter answered since, issues
// waiting for a fix (`reproduced` or `fix`), and contributors' pull requests whose latest
// commit has no review yet. Prints one line each ("triage #N", "fix #N", "review #N"), or
// "nothing to do"; a fix or review that needs the stronger model ends in "[opus]": a bug
// labelled `hard`, a big pull request, or one that changes the automation.
// Usage: node scripts/issues-pending.mjs   (needs `gh`, logged in)
import { execFileSync } from "node:child_process";

const MAINTAINER = "headtr1ck";
/** Authors whose pull requests get no automatic review: the maintainer's own (and the fixes the runner opens), and dependency updates (CI checks those). */
const NO_REVIEW = new Set([MAINTAINER, "dependabot", "app/dependabot", "dependabot[bot]"]);
/** Files that steer the maintainer's tools and assistants: a change to them gets the closer look. */
const AUTOMATION = /^(\.claude\/|\.github\/|AGENTS\.md$|CLAUDE\.md$|scripts\/issues-pending\.mjs$)/;
const gh = (...args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8" }) || "[]");
const list = (search, fields = "number,title") => gh("issue", "list", "--state", "open", "--limit", "100", "--search", search, "--json", fields);

const lines = [];
// the open pull requests that close an issue: triage only labels it then
const closing = gh("pr", "list", "--state", "open", "--limit", "100", "--json", "number,closingIssuesReferences");
const underWay = (issue) => closing.filter((p) => p.closingIssuesReferences.some((r) => r.number === issue)).map((p) => ` (pull request #${p.number} open: labels only)`).join("");
for (const i of list(`-label:triaged -author:${MAINTAINER}`)) lines.push(`triage #${i.number} ${i.title}${underWay(i.number)}`);
// the reporter answered: the last comment is not the maintainer's (triage writes as that account)
for (const i of list("label:needs-info", "number,title,comments")) {
  const last = i.comments.at(-1);
  if (last && last.author?.login !== MAINTAINER) lines.push(`triage #${i.number} ${i.title} (answered)${underWay(i.number)}`);
}
for (const i of list("label:reproduced,fix", "number,title,labels")) lines.push(`fix #${i.number} ${i.title}${i.labels.some((l) => l.name === "hard") ? " [opus]" : ""}`);
// pull requests: the review comment ends with the commit it saw
for (const p of gh("pr", "list", "--state", "open", "--limit", "100", "--json", "number,title,author,isDraft,headRefOid,comments,additions,deletions,files")) {
  if (p.isDraft || NO_REVIEW.has(p.author?.login)) continue;
  const seen = p.comments
    .filter((c) => c.author?.login === MAINTAINER)
    .map((c) => /<!-- homeslice-review sha=([0-9a-f]{7,40}) -->/.exec(c.body)?.[1])
    .filter(Boolean);
  if (seen.some((sha) => p.headRefOid.startsWith(sha))) continue;
  const big = p.additions + p.deletions > 400 || p.files.some((f) => AUTOMATION.test(f.path));
  lines.push(`review #${p.number} ${p.title}${seen.length ? " (new commits)" : ""}${big ? " [opus]" : ""}`);
}
console.log(lines.length ? lines.join("\n") : "nothing to do");
