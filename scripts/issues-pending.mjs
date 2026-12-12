// What the scheduled issue run has to do, without a model reading any issue: open issues
// triage hasn't seen, `needs-info` issues the reporter answered since, and issues waiting for
// a fix (`reproduced` or `fix`). Prints one line each, or "nothing to do".
// Usage: node scripts/issues-pending.mjs   (needs `gh`, logged in)
import { execFileSync } from "node:child_process";

const MAINTAINER = "headtr1ck";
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
console.log(lines.length ? lines.join("\n") : "nothing to do");
