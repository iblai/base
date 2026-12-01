# QA Pass Q[N]: [WHAT WAS TESTED]

**Pass**: Q[N] · **Date**: [YYYY-MM-DD] · **Build**: [repo@commit, or the address and version tested]

**How**: [live in headless Chrome, or a report filed as given; the roles, widths, languages and
states covered]

**Source**: [where the raw report and its screenshots are kept, outside this repository]

Each finding keeps the pass's own ID. **Category** is one of Functional, Data entry and
validation, Permissions and security, Copy / translation / leftover names, UX, Accessibility,
Mobile, or Platform configuration or server errors. **Severity** is High (data lost or wrong, a
role sees or does what it must not, a main path unusable), Medium (a wrong result with a
workaround, a misleading or untranslated message on a main path, a list that drops rows, an
accessibility failure that blocks a task) or Low (copy, layout, a dead option). **Seen** says how
the pass knew: Confirmed live, Confirmed live + code, Partly confirmed, or Code only (a code-only
finding is "(inferred)" until confirmed). **Answer** is one of:

- journeys — `→ AREA-12` or `→ AREA-12, AREA-15` — each carrying `Q[N]/<ID>` in the spec and
  failing before the fix;
- `→ Waiting: <entry>` or `→ Follow-up: <entry>`, the entry under Waiting on the Platform or
  Follow-ups Outside This Feature carrying `Q[N]/<ID>`;
- `→ Intended: <why>`, the Clarification that decided it carrying `Q[N]/<ID>`;
- `→ Gone: <where>`, for something the spec no longer has, the row or entry saying so carrying
  `Q[N]/<ID>`.

`pnpm qa:check` fails on a finding without an answer, an answer naming a journey that doesn't
carry the tag or that no e2e test is titled after, and a tag that names no finding. No real
platform, person, key or email: the platform the pass used is "the QA platform".

## Findings

| ID       | Category   | Severity | Seen   | Finding                      | Answer         |
| -------- | ---------- | -------- | ------ | ---------------------------- | -------------- |
| [AREA-1] | [Category] | [High]   | [Seen] | [What happens, in one line.] | [→ JOURNEY-ID] |

## Checked and Fine

| ID   | Check                                    | Answer         |
| ---- | ---------------------------------------- | -------------- |
| OK-1 | [What the pass tried and found working.] | [→ JOURNEY-ID] |
