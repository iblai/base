---
name: "speckit-qa"
description: "Run a QA pass on the current feature, or file a QA report you are given, as specs/<feature>/qa/Q<n>-<date>.md, then answer every finding in the feature's spec so /speckit-converge turns the answers into tasks."
compatibility: "Requires spec-kit project structure with .specify/ directory"
metadata:
  author: "iblai"
  source: "iblai-vibe-spec-kit assets/speckit-qa.md"
user-invocable: true
disable-model-invocation: false
---

## User Input

```text
$ARGUMENTS
```

You **MUST** consider the user input before proceeding (if not empty). It is a QA report to file
(a path, or the text itself), or what to test (a route, a story, "the whole app"). Empty: test
what the current feature changed.

## What a pass checks

Every finding sits in one of eight categories:

| Category | What holds |
|---|---|
| Functional | Each control does what its label says. A save reads back after a reload, a form opens on the stored values, a cleared value stays cleared, and an endpoint that merges is sent the whole value. One write per intent (Enter then blur sends once). Every view of the data refreshes after a write. Drafts survive a tab switch, or leaving asks first. An irreversible step asks the same way from every path (button, menu, drag). Filters do what their label says. Lists page or say what they left out; totals never mix currencies or units; counts and empty states are true. Data stays in this organization and is about the person the page names. |
| Data entry and validation | Each field's limits match the platform's (length, range, required, format), and each problem shows beside its field, in the user's language. An end comes after its start; cleared means empty, not 0. Nothing is silently clamped or trimmed. Duplicates are flagged. Accents, CJK, emoji and 300 characters work, and a pasted value equals a typed one. |
| Permissions and security | Each role and mode sees only what it may do, a deep link to a page it may not see sends it away, and the platform refuses the write when that role's account sends it (the UI only hides). Nothing public writes tokens from the URL. Signed out, only public data is readable. |
| Copy / translation / leftover names | Every string is in every shipped locale, the platform's messages, codes, statuses, plurals and dialog chrome included, in one register per language. No copy from another product or template, no internal names or raw keys. Help text promises only what exists, and its links resolve. |
| UX | Every action gives feedback; destructive ones confirm. No duplicate controls; labels don't truncate at 1440 px with the sidebar open; each empty state fits its cause; every page has its own title; nothing leaves the app (a checkout) without saying so first. |
| Accessibility | axe, colour contrast included, passes on every page, tab and dialog. Every control has a name that contains its visible text; a label points at a real id; lists and landmarks are valid; a row that opens something is a link; everything works by keyboard; nothing is hover-only; text is cut in whole characters. |
| Mobile | At 412 px: no sideways scroll, every control reachable by touch, dialogs and sheets fit and close plainly. |
| Platform configuration or server errors | A feature the organization turned off says which, never "no permission". A failed request (5xx, CORS, timeout) is named, with a retry. The platform's errors never show raw: no status codes, field keys or exception text. First load is timed. |

## Steps

1. **The feature.** From the repository root run
   `.specify/scripts/bash/check-prerequisites.sh --json --paths-only` and parse `FEATURE_DIR`
   and `FEATURE_SPEC`. This pass is `Q<n>`: one above the highest `Q<n>-*.md` in
   `FEATURE_DIR/qa/`, or `Q1`.
2. **The findings.**
   - **A report given:** keep each finding's ID, severity and how it was seen, and the
     category its heading names. The report and its screenshots stay where they are; the pass
     names them in its Source line.
   - **Otherwise, run the pass** live with `/iblai-vibe-ops-test`'s touch test: its browser tool
     and its rules (never a password, never a second dev server, ask before an invite, an email,
     a payment or deleting data). Cover what the feature changed plus the shared shell (sidebar,
     top bar, menus, command palette):
     - each role and mode: admin in Admin mode and in User mode, member, and signed out where a
       route is public (a vibe-starter app has the two accounts `pnpm e2e:accounts` creates);
     - desktop (1440 px, sidebar open) and phone (412 px, touch);
     - each locale in `messages/*.json`;
     - the states: empty, one, more than a page, long text, an unknown id or URL, a 500
       (`page.route`), and a feature the organization turned off;
     - the table above, category by category.

     Number the findings `AREA-<n>` (AREA names the part of the app; `SHARED` for the shell and
     the SDK). A role or state the pass could not reach (no account, no data) is named in How.
     Screenshots are evidence for the user, never committed.
3. **The pass file.** Run `.specify/scripts/bash/resolve-template.sh qa-template --json`, fill
   `TEMPLATE_CONTENT`, and write `FEATURE_DIR/qa/Q<n>-<YYYY-MM-DD>.md`: one row per finding, and a
   Checked and Fine row per check that held. No real platform, person, key or email.
4. **Answer every finding** in `FEATURE_SPEC` with the tag `Q<n>/<ID>`, and write the answer in
   the row's last cell:
   - **A fix in the app** → `→ AREA-12`: a journey in the story it belongs to,
     `N. **AREA-12** — **Given** …, **When** …, **Then** … _[Q<n>/<ID>]_`, or the tag added to the
     journey that already says it. Its e2e test is titled `AREA-12 · …` and fails before the fix;
     run it once to see it fail.
   - **A fix outside the app** (the platform, the SDK) → `→ Waiting: <entry>`, the entry under
     Waiting on the Platform saying what the app shows meanwhile: the real reason, never a
     stand-in that fakes it.
   - **Work for another feature or app** → `→ Follow-up: <entry>`, under Follow-ups Outside This
     Feature.
   - **Intended** → ask the user; record the answer under Clarifications with the tag, and write
     `→ Intended: <why>`.
   - **No longer in the spec** → `→ Gone: <where>`, saying so there with the tag.

   A Checked and Fine row is answered by the journey that keeps it checked; add one if none does.
5. **The gate.** `pnpm qa:check` (`node .specify/scripts/qa-check.mjs`) must pass; fix what it
   names.
6. **Hand back.** Report the pass in a few lines: the findings by severity and by answer, and
   the spec sections changed. Then `/speckit-converge` turns the new journeys and entries into
   tasks and `/speckit-implement` builds them; repeat until converged, then `pnpm test:e2e` and
   `pnpm qa:check`.
