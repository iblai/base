---
name: iblai-vibe-start
description: The first conversation for anything on ibl.ai — four questions that decide the whole shape of the work before any file is touched (new project or existing codebase; single-organization app, multi-organization app, or headless server-to-server; who signs in — members, the public, or nobody; which of users, memories, agents, and organizations the app is about), recorded in iblai.env and the project CLAUDE.md, then routed to the right skills. Use when the user says "start", "I want to build", "new app", "integrate ibl.ai into", "add ibl.ai to my project", "which skills do I need", "where do I start", or describes an app with users, agents, organizations, or memories without saying which. For scaffolding see /iblai-vibe-ops-init; for adding sign-in to an existing app see /iblai-vibe-auth; for headless work see /iblai-api-login.
globs:
alwaysApply: false
metadata:
  kind: guide
---

# /iblai-vibe-start

Ask four questions, write the answers down, route. Every later skill reads
the answers instead of asking again. Takes two minutes; prevents the two
expensive mistakes (building a single-org app that needed to be multi-org,
and wiring SSO into something that only needed a server token).

> Words: [docs/glossary.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/glossary.md).
> Sign-in mechanics and the three architectures in full: [docs/auth-model.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/auth-model.md).
> The entities every app is built on: [docs/domain-model.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/domain-model.md).

## An ibl.ai official app: the checklist

Only when the user says the app is an **ibl.ai official app** (the OS, the CRM,
the SIS, Recruit, Base — not a customer's app or a demo; when in doubt, ask).
Its answers are fixed: `PROJECT=new`, `ARCHITECTURE=multi-org`,
`ACCESS=members`. Show the user this list, build it in order, and call the app
done only when every line passes its check. Each line in pictures:
[`references/official-app.md`](references/official-app.md).

![os.ibl.ai as an admin: the sidebar, the top bar, the profile menu](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-4-admin-menu.png)

| # | What it must do | Skill | Done when |
|---|---|---|---|
| 1 | **The organization is in the URL.** Every page under `/platform/<org>/…`, on the house shell (SDK sidebar, top bar, account dialog), looking like the OS | `/iblai-vibe-auth` → "Going multi-org", `/iblai-vibe-component` | `/platform/<your-org>` shows it; edges line up with the OS's |
| 2 | **The sign-in page** (ibl.ai's) carries the organization's text (**Advanced → Authentication Interface**, shared with the OS); every app address is an allowed redirect origin | `/iblai-vibe-auth` Step 2 | Signed out, `/` reaches it and sign-in returns, locally and deployed |
| 3 | **Sign-in lands on the user's own organization**; a user with only `main` lands on `main` | `/iblai-vibe-auth`, `/iblai-vibe-house-journeys` | Never a blank page or a sign-in loop |
| 4 | **The organization switcher.** **Organizations** in the profile menu, for everyone, opens the sign-in app's chooser in its own tab; this tab follows the pick | `/iblai-vibe-auth` → move 3, `/iblai-vibe-profile` | Pick another organization: this tab is on its Home |
| 5 | **Other tabs follow a switch** once idle; one with unsaved work holds with "You switched to … in another tab." and **Go** | `/iblai-vibe-auth` → move 3 | Two tabs: switch in one, the other follows or holds |
| 6 | **The organization's name**, shown to admins and anyone in another organization besides `main`, opens settings for admins only (`enableRbac` + `rbacPermissions`) | `/iblai-vibe-auth` → move 3, `/iblai-vibe-profile` | A member's click on it opens nothing |
| 7 | **A user on `main` (free trial).** Sample data, read-only; admin items open **Choose Your Plan**, whose **Choose Free** creates their organization | `/iblai-vibe-house-journeys` | Nothing reaches the platform; Choose Free → their own organization |
| 8 | **A visitor on another organization's link** gets a preview: its logo and name, **Join**, **Create your own organization**, **Back to my organization** | `/iblai-vibe-house-journeys` | The preview, not an error |
| 9 | **First run.** An admin's first visit opens the setup flow (name → sector → invite); a member gets the organization's onboarding form, if any | `/iblai-vibe-house-journeys` | A new admin sees setup once; a member the form once |
| 10 | **Credits and plans.** The top bar's credit badge and the account dialog's **Billing**, on an organization with a paywall (`show_paywall`); the SDK runs checkout | `/iblai-vibe-credit`, `/iblai-vibe-billing`, `/iblai-vibe-house-journeys` | An admin in Admin mode and a `main`-only user see the badge; a member doesn't |
| 11 | **Out of credits.** Admin: the plan picker on the page (**Change Your Plan**, **Add One-Time Credits**). Trial user: **Choose Your Plan**. Others: **Contact Now** | `/iblai-vibe-credit-exhaustion` | Each case, dispatched from the console (the skill's Verify), shows its screen |
| 12 | **User and Admin mode.** Admin screens open only in Admin mode; an admin can view the app as a member | `/iblai-vibe-admin` | In User mode no admin screen opens |
| 13 | **Words and languages.** "platform", never `tenant`, on screen; every string in `en`, `es`, `fr`, `zh` unless the constitution says English only | `/iblai-vibe-component` | No `tenant` on screen; all locales present |
| 14 | **Proof.** Spec Kit for every feature; an e2e checkpoint per line; a touch test in a real browser | `/iblai-vibe-spec-kit`, `/iblai-vibe-ops-test` | The PR names the e2e run covering 1–13 |

**Locked to one organization.** A desktop or phone build made with
`IBL_TENANT=<org>` (`/iblai-vibe-ops-build`) changes these rows; the web build
is never locked.

| # | On a locked build |
|---|---|
| 3 | Sign-in and links to other organizations land on the locked one |
| 4–6 | No **Organizations**, no organization name in the menu; admins open settings from the sidebar |
| 7, 8 | No free trial; anyone outside the organization gets the preview with **Join** only |
| 11 | No free-trial picker |
| 14 | The e2e run stubs the lock (`get_locked_tenant`) |

## A single-organization app: the checklist

When `ARCHITECTURE=single-org` (most apps; vibe-starter as shipped), the app is
done when every line passes its check.

| # | What it must do | Skill | Done when |
|---|---|---|---|
| 1 | **One organization**, from `NEXT_PUBLIC_MAIN_TENANT_KEY`; never `main`, never the URL | `/iblai-vibe-ops-init` | Every page works on that organization |
| 2 | **Sign-in** on ibl.ai's page, always into that organization; outsiders refused (or join, where allowed); another organization's session signed back in | `/iblai-vibe-auth` | Sign-in returns to the app, locally and deployed; an outsider never gets in |
| 3 | **No switcher.** No **Organizations** in the profile menu; the organization's name shows to admins only and opens settings | `/iblai-vibe-profile` | A member's menu has neither |
| 4 | **First run.** Until an agent is chosen, an admin's Home offers **Set up** (`/setup`) to pick or create it | `/iblai-vibe-ops-init` | A new admin goes from Home through `/setup` to a chat |
| 5 | **Admin mode.** `/admin/*` and the credit badge (on an organization with a paywall) only for an admin in Admin mode | `/iblai-vibe-admin`, `/iblai-vibe-credit` | In User mode `/admin/users` goes Home; a member sees no badge |
| 6 | **Out of credits.** Admin: the plan picker on the page. Everyone else: **Contact Now**. No free-trial picker: `main`-only users never sign in | `/iblai-vibe-credit-exhaustion` | Both cases, dispatched from the console, show their screens |
| 7 | **Proof.** Spec Kit for a new app's features; an e2e checkpoint per line; a touch test in a real browser | `/iblai-vibe-spec-kit`, `/iblai-vibe-ops-test` | The PR names the e2e run covering 1–6 |

## Step 0: Skip what is already answered

Read `iblai.env` if it exists. These keys are the record of this conversation;
any that are present are settled — ask only the missing ones:

```
PROJECT=new | existing
ARCHITECTURE=single-org | multi-org | headless
ACCESS=members | public | none
DOMAIN_FOCUS=users,memories,agents,organizations   # comma-separated subset
```

If all four are present, say so in one line and go to **Step 5**.

## Step 1: New or existing?

> Is this a **new project**, or am I adding ibl.ai to an **existing** codebase?

- Look before asking: no `package.json` → new. A `package.json` with `next` →
  existing Next.js app. Anything else (Vite, Remix, Expo, a Python backend) →
  existing, and note the framework — the `ui` skills target Next.js; the `api`
  skills work anywhere.

## Step 2: One organization, many, or none?

> Who is this for?
> - **One organization** — mine, or one customer I deploy it to. Members sign in; the app is pinned to that org. *(most apps)*
> - **Many organizations** — one deployment, users move between orgs, like os.ibl.ai.
> - **No sign-in at all** — a script, a CI job, or my own backend calling the platform.

Map to `ARCHITECTURE=single-org | multi-org | headless`. Explain in one
sentence why it matters: single-org pins the org key and uses one
server-to-server token; multi-org puts the org in the URL and re-authenticates
per org; headless never touches SSO. Recommend **single-org** when unsure —
everything carries over to multi-org later.

## Step 3: Who signs in?

Skip when `ARCHITECTURE=headless` (`ACCESS=none`).

> Who reaches the app?
> - **Members only** — people who belong to the organization (invited, or self-joined). *(default)*
> - **The public too** — at least one agent is reachable without an account (a public assistant, a lead-capture bot, a demo).

Map to `ACCESS=members | public`. `public` means: mark that agent
`allow_anonymous` and leave its route out of `AuthProvider`'s protection
(docs/auth-model.md §4).

## Step 4: What is it about?

> Which of these does the app revolve around? Pick all that apply:
> - **Users** — profiles, per-user settings, roles and admins
> - **Memories** — the app remembers things about each person; agents personalize
> - **Agents** — creating or configuring agents, not just chatting with one
> - **Organizations** — org-level settings, branding, billing, many customers

Map to `DOMAIN_FOCUS=…`. Most apps say "users and agents"; that is fine.

## Step 5: Record and route

1. Write the four keys to `iblai.env` (create the file from
   `iblai.env.example` when missing; keep existing lines).
2. If a project `CLAUDE.md` / `AGENTS.md` exists, add or replace a
   `## Decisions` block:

   ```markdown
   ## Decisions (from /iblai-vibe-start)
   - Project: new | existing (<framework>)
   - Architecture: single-org | multi-org | headless — <one line why>
   - Access: members | public (<which agent is public>) | none
   - Focus: users, memories, agents, organizations
   ```

3. Credentials: run `/iblai-vibe-connect` (browser round trip; falls back to
   manual questions). Skip it when `iblai.env` already holds a real `PLATFORM`
   and `TOKEN`, or the host exports `IBLAI_API_KEY`.

4. Next steps — tell the user the whole path as a short numbered list (their
   row below, then build, test, see it), then open step 1. A new app always has
   Spec Kit; leave it out of an existing or headless project's list when
   `iblai.env` has `USE_SPEC_KIT=false`. When the host exports
   `IBLAI_PLATFORM_KEY` (the ibl.ai desktop app keeps its own flow), skip the
   list and open step 1.

| Answers | Steps before building |
|---|---|
| `new` + `single-org` | 1. `/iblai-vibe-ops-init` — vibe-starter already is this architecture (pinned org, `/setup`, admin area, user + org settings). 2. `/iblai-vibe-spec-kit` (required): the user describes the app, and Spec Kit builds it from that description |
| `new` + `multi-org` | 1. `/iblai-vibe-ops-init`. 2. `/iblai-vibe-spec-kit` (required), whose first plan starts with `/iblai-vibe-auth` → "Going multi-org" (the OS pattern: org in the URL, the **Organizations** chooser with other tabs following, per-agent anonymous rule) |
| `existing` Next.js + `single-org` / `multi-org` | 1. `/iblai-vibe-spec-kit` (recommended), whose first feature is adding ibl.ai through `/iblai-vibe-auth` (providers, store, SSO callback); without it, `/iblai-vibe-auth` directly |
| `existing` non-Next.js, any `ACCESS` | 1. `/iblai-vibe-spec-kit` (recommended), whose first feature is adding ibl.ai through the `api` family: `/iblai-api-login`, then `/iblai-vibe-api`'s server-route pattern adapted to the framework (the SDK's React components need Next.js); without it, those directly |
| `headless` | 1. `/iblai-api-login`. 2. `/iblai-vibe-spec-kit` (recommended) for what the scripts do; `tutorials/` for end-to-end recipes |
| `ACCESS=public` (any) | add `/iblai-vibe-agent-setting` (`allow_anonymous`) and `docs/auth-model.md` §4 |

Then, for every project:

- **Build.** With Spec Kit, each feature goes `/speckit-specify` →
  `/speckit-clarify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`
  → `/speckit-converge`, and each plan picks the focus skills below. Without it,
  open the focus skills directly (headless: the `iblai-api-*` skill per family).
- **Out of credits.** Every app spends the organization's credits, so it needs
  an answer for when they run out: `/iblai-vibe-credit-exhaustion`. An admin
  gets the plan picker on the page (**Change Your Plan**, their plan marked,
  **Add One-Time Credits** → Billing), a free-trial user on `main` the four
  plans (multi-org apps only), everyone else a contact-your-admin notice.
  vibe-starter ships it; an existing app adds it after `/iblai-vibe-auth`; a
  headless project gets the 402 itself (`/iblai-api-billing`).
- **Expired sessions.** The platform answers a dead session 403 on most reads,
  not 401, so after a 403 the app checks once and, if the session is dead,
  signs in again and returns to the same page. vibe-starter ships it; an
  existing app adds it with `/iblai-vibe-auth`.
- **Test.** `/iblai-vibe-ops-test` — build, tests and its touch test in a real
  browser — before showing work or calling it done (an official or
  single-organization app: when its checklist above passes); a headless project
  runs against the organization and its output is checked.
- **See it** (apps, any time after the first step). Offer the three ways and do
  the one the user picks:
  - on this computer: start the preview yourself, never ask the user to run
    it: `pnpm dev` in the background unless one is running (an existing app
    runs its own dev script), then give them the URL it prints —
    `http://localhost:3000` unless the port is busy;
  - at a public URL to share: `/iblai-vibe-ops-deploy`;
  - as a desktop or phone app (macOS, Windows, iOS, Android): `/iblai-vibe-ops-build`.

  Each place the app runs (localhost, the deployed URL, the native app) must be in
  the organization's allowed redirect origins, or sign-in never returns. In a
  vibe-starter app the first admin picks or creates the agent from Home's
  **Set up** (`/setup`).

For `new` + `single-org`, the message reads:

> Next steps:
> 1. Set up the app from the starter (`/iblai-vibe-ops-init`): sign-in, chat with your agent, users and an admin area.
> 2. Describe your app, what it does and who it's for; Spec Kit turns that into a spec, a plan and tasks you approve before any code (`/iblai-vibe-spec-kit`).
> 3. Build it one feature at a time (`/speckit-specify` → … → `/speckit-converge`) and test it (`/iblai-vibe-ops-test`).
> 4. See it whenever you like — say which and I'll set it up:
>    - on this computer: a preview at http://localhost:3000
>    - at a public URL you can share (`/iblai-vibe-ops-deploy`)
>    - as a desktop or phone app (`/iblai-vibe-ops-build`)
>
> Starting with step 1.

5. The focus skills (what each plan picks, or what to open without Spec Kit):

| Focus | Skills |
|---|---|
| users | `/iblai-vibe-profile` ★, `/iblai-vibe-user-metadata` ★, `/iblai-vibe-admin` |
| memories | `/iblai-vibe-memory-guide` ★ |
| agents | `/iblai-vibe-agent-create` ★ → `/iblai-vibe-agent-setting` ★ → `/iblai-vibe-agent` |
| organizations | `/iblai-vibe-org-metadata` ★, `/iblai-vibe-account`, `/iblai-vibe-pricing`, `/iblai-vibe-credit-exhaustion` |

## Notes

- Never ask for a password, and never for the Platform API Token before
  `/iblai-vibe-ops-init` or `/iblai-api-login` needs it (they say where it
  comes from).
- The answers are not permanent: re-run this skill to change them; the
  record in `iblai.env` is the source of truth for later skills.
- Installed skills are a copy — if `.claude/skills/iblai-vibe/SKILL.md` is
  older than two weeks, suggest `/iblai-vibe-ops-upgrade` first.
