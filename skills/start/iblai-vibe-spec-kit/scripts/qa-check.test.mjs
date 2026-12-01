// Tests for assets/qa-check.mjs, the gate /iblai-vibe-spec-kit installs as `pnpm qa:check`.
// Run: node --test skills/start/iblai-vibe-spec-kit/scripts/qa-check.test.mjs

import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { check, main } from "../assets/qa-check.mjs";

const SPEC = "specs/001-app/spec.md";
const QA = "specs/001-app/qa";
const NO_ANSWER = "has no answer (→ journeys, Waiting:, Follow-up:, Intended: or Gone:)";

const roots = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

/** A project directory holding `files` (path → content). */
function tree(files) {
  const root = mkdtempSync(join(tmpdir(), "qa-check-"));
  roots.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

// One pass whose findings a tagged, tested journey and a tagged Waiting entry answer.
const passing = {
  [SPEC]: [
    "1. **HOME-01** — **Given** someone, **When** they open home, **Then** it shows. _[Q1/APP-1; Q1/OK-1]_",
    "2. **HOME-02** — **Given** someone, **Then** something else happens.",
    "",
    "### Waiting on the Platform",
    "",
    "- **Logo** — the platform answers its own logo (Q1/SHARED-8).",
    "",
  ].join("\n"),
  [`${QA}/Q1-2026-12-02.md`]: [
    "| ID | Category | Severity | Seen | Finding | Answer |",
    "| -- | -------- | -------- | ---- | ------- | ------ |",
    "| APP-1 | Functional | High | Confirmed live | Home breaks. | → HOME-01 — fixed there |",
    "| SHARED-8 | UX | Low | Confirmed live | The logo is ibl.ai's. | → Waiting: Logo |",
    "",
    "| ID | Check | Answer |",
    "| -- | ----- | ------ |",
    "| OK-1 | Home opens. | → HOME-01 |",
  ].join("\n"),
  "e2e/journeys/home.journey.spec.ts": [
    "test('HOME-01 · home shows', async () => {});",
    'test.fixme("HOME-02 · something else", async () => {});',
  ].join("\n"),
};

test("passes findings answered by a tagged, tested journey or a tagged list entry", () => {
  const r = check(tree(passing));
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.passes, r.findings], [1, 3]);
});

test("names every finding left unanswered, untagged, untested or tagged wrongly", () => {
  const r = check(
    tree({
      ...passing,
      [SPEC]: `${passing[SPEC]}3. **HOME-03** — **Given** someone, **Then** a third thing. _[Q2/APP-5]_\n- A stray tag: Q2/APP-9.\n`,
      [`${QA}/notes.md`]: "scratch\n",
      [`${QA}/Q2-2026-12-03.md`]: [
        "| APP-1 | Functional | High | Code only | No answer yet. | — |",
        "| APP-2 | UX | Low | Code only | A journey that doesn't exist. | → HOME-09 |",
        "| APP-3 | UX | Low | Code only | A journey without the tag. | → HOME-02 |",
        "| APP-4 | UX | Low | Code only | A decision nobody recorded. | → Intended: kept |",
        "| APP-4 | UX | Low | Code only | The same finding again. | → Intended: kept |",
        "| APP-5 | UX | Low | Code only | A journey no test proves. | → HOME-03 |",
      ].join("\n"),
    }),
  );
  assert.deepEqual(
    r.errors.sort(),
    [
      `${QA}/notes.md is not a QA pass (Q<n>-<date>.md)`,
      `Q2/APP-1 ${NO_ANSWER}`,
      `Q2/APP-2 answers HOME-09, which is not a journey in ${SPEC}`,
      "HOME-02 answers Q2/APP-3 but doesn't carry the tag",
      "Q2/APP-4 is listed twice",
      `Q2/APP-4 is answered, but ${SPEC} never tags it`,
      'HOME-03 answers Q2/APP-5, but no test under e2e/ is titled "HOME-03 · …"',
      `Q2/APP-9 in ${SPEC} names no QA finding`,
    ].sort(),
  );
});

test("keeps each feature's findings and tags apart", () => {
  const r = check(tree({ ...passing, "specs/002-more/spec.md": "- The logo again (Q1/SHARED-8).\n" }));
  assert.deepEqual(r.errors, ["Q1/SHARED-8 in specs/002-more/spec.md names no QA finding"]);
});

test("fails loudly on QA passes with no spec beside them", () => {
  const r = check(tree({ "specs/002-more/qa/Q1-2026-12-02.md": "| APP-1 | UX | Low | Seen | x | → Gone: removed |\n" }));
  assert.deepEqual(r.errors, ["specs/002-more/qa has no specs/002-more/spec.md to answer in"]);
});

test("an unfilled copy of the shipped template fails on its example row", () => {
  const template = readFileSync(new URL("../assets/qa-template.md", import.meta.url), "utf8");
  const r = check(tree({ [SPEC]: "", [`${QA}/Q1-2026-12-02.md`]: template }));
  assert.deepEqual(r.errors, [`Q1/OK-1 ${NO_ANSWER}`]);
});

test("prints the counts or each error, and exits with 1 on an error", (t) => {
  const log = t.mock.method(console, "log", () => {});
  const error = t.mock.method(console, "error", () => {});
  assert.equal(main(tree(passing)), 0);
  assert.equal(main(tree({})), 0);
  assert.deepEqual(
    log.mock.calls.map((c) => c.arguments[0]),
    ["QA passes 1 · findings 3", "no QA passes yet"],
  );
  assert.equal(main(tree({ ...passing, [`${QA}/notes.md`]: "" })), 1);
  assert.equal(error.mock.calls[0].arguments[0], `  ✗ ${QA}/notes.md is not a QA pass (Q<n>-<date>.md)`);
});
