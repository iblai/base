#!/usr/bin/env node
// pnpm qa:check — every finding of every QA pass (`specs/<feature>/qa/Q<n>-<date>.md`) is answered
// once, the feature's spec tags the answer `Q<n>/<ID>`, and every journey that answers one heads an
// e2e test title ("<ID> · …") under e2e/. Written by /speckit-qa; no dependencies.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// A journey in a spec, its whole line: `12. **AUTH-12** — … _[Q1/APP-8]_`.
const JOURNEY = /^\d+\. \*\*([A-Z][A-Z0-9]*-\d+)\*\* —.*$/gm;
// A QA pass: `Q1-2026-11-25.md`.
const QA_FILE = /^(Q\d+)-.+\.md$/;
// Where a spec answers a finding: `Q1/APP-4`.
const QA_TAG = /\bQ\d+\/[A-Z][A-Z0-9]*-\d+\b/g;
// A finding's answer: journeys (`→ SET-21, SET-25`), or Waiting, Follow-up, Intended or Gone.
const ANSWER =
  /^→\s*(?:(?:Waiting|Follow-up|Intended|Gone):|([A-Z][A-Z0-9]*-\d+(?:,\s*[A-Z][A-Z0-9]*-\d+)*)(?![\w-]))/;
// A test's title, as test(), test.fixme(), test.skip() or test.only() write it.
const TEST = /\btest(?:\.fixme|\.skip|\.only)?\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
// A title starts with the journey it proves: "<ID> · …".
const NAMED = /^([A-Z][A-Z0-9]*-\d+) · /;
const ID = /^[A-Z][A-Z0-9]*-\d+$/;

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.name === "node_modules" ? [] : e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];
const tagsIn = (text) => new Set(text.match(QA_TAG));

/** The journey IDs that head a test title under e2e/. */
function testedIds(root) {
  const ids = new Set();
  for (const file of walk(join(root, "e2e")).filter((f) => /\.[cm]?[jt]sx?$/.test(f)))
    for (const m of readFileSync(file, "utf8").matchAll(TEST)) {
      const id = NAMED.exec(m[2])?.[1];
      if (id) ids.add(id);
    }
  return ids;
}

/** Everything pnpm qa:check prints, as data: the errors and the counts. */
export function check(root) {
  const errors = [];
  let passes = 0;
  let findings = 0;
  const tested = testedIds(root);
  const features = existsSync(join(root, "specs")) ? readdirSync(join(root, "specs")).sort() : [];
  for (const feature of features) {
    const dir = `specs/${feature}/qa`;
    const spec = `specs/${feature}/spec.md`;
    const hasPasses = existsSync(join(root, dir));
    if (!existsSync(join(root, spec))) {
      if (hasPasses) errors.push(`${dir} has no ${spec} to answer in`);
      continue;
    }
    const text = readFileSync(join(root, spec), "utf8");
    const lineOf = new Map([...text.matchAll(JOURNEY)].map((m) => [m[1], m[0]]));
    const listed = new Set();
    // Answered by a list entry or a decision, so tagged somewhere in the spec.
    const loose = new Set();
    for (const file of hasPasses ? readdirSync(join(root, dir)).sort() : []) {
      const pass = QA_FILE.exec(file)?.[1];
      if (!pass) {
        errors.push(`${dir}/${file} is not a QA pass (Q<n>-<date>.md)`);
        continue;
      }
      passes++;
      for (const row of readFileSync(join(root, dir, file), "utf8").split("\n")) {
        const cells = row.trim().startsWith("|")
          ? row
              .split("|")
              .slice(1, -1)
              .map((c) => c.trim())
          : [];
        if (!ID.test(cells[0] ?? "")) continue;
        const tag = `${pass}/${cells[0]}`;
        if (listed.has(tag)) errors.push(`${tag} is listed twice`);
        listed.add(tag);
        const answer = ANSWER.exec(cells.at(-1));
        if (!answer) errors.push(`${tag} has no answer (→ journeys, Waiting:, Follow-up:, Intended: or Gone:)`);
        else if (!answer[1]) loose.add(tag);
        else
          for (const id of answer[1].split(/,\s*/)) {
            if (!lineOf.has(id)) {
              errors.push(`${tag} answers ${id}, which is not a journey in ${spec}`);
              continue;
            }
            if (!tagsIn(lineOf.get(id)).has(tag)) errors.push(`${id} answers ${tag} but doesn't carry the tag`);
            if (!tested.has(id)) errors.push(`${id} answers ${tag}, but no test under e2e/ is titled "${id} · …"`);
          }
      }
    }
    findings += listed.size;
    const tagged = tagsIn(text);
    for (const tag of loose) if (!tagged.has(tag)) errors.push(`${tag} is answered, but ${spec} never tags it`);
    for (const tag of tagged) if (!listed.has(tag)) errors.push(`${tag} in ${spec} names no QA finding`);
  }
  return { errors, passes, findings };
}

export function main(root = process.cwd()) {
  const r = check(root);
  console.log(r.passes ? `QA passes ${r.passes} · findings ${r.findings}` : "no QA passes yet");
  for (const e of r.errors) console.error(`  ✗ ${e}`);
  return r.errors.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
