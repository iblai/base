# An ibl.ai official app, in pictures

What the checklist in `SKILL.md` looks like when it is done. Every picture is
os.ibl.ai, the app every official app copies, captured on 2026-12-09 with an
admin and a member of one organization (names replaced with "Acme Demo").
Build the same screens with the same components; where your app differs,
it is the OS that is right.

## The sign-in page

Everyone starts here. The page is ibl.ai's (`login.<domain>`), not your app's;
your app only sends people to it and takes them back.

![The sign-in page for one organization](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-1-sign-in.png)

With nothing set (or with no organization in the address) it shows ibl.ai's own
text:

![The default sign-in page](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-14-sign-in-default.png)

**Changing its text.** An admin edits it in the account dialog: **Advanced →
Authentication Interface**. No code, no deploy; it shows on the next visit.

![Advanced → Authentication Interface](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-2-sign-in-editor.png)

| On the page | Field | Saved as |
|---|---|---|
| The big headline ("Acme Demo") | Display Title | `display_title_info` |
| The line under it | Display Description | `display_description_info` |
| The browser tab's title | Display Meta Title | `title` |
| The logo above the headline; the tab icon | Display Logo, Display Favicon | `display_logo`, `favicon` |
| The pictures on the right | Display images (each with alt text) | `display_images` |
| "Powered in New York, NY" | Footer credit (`{{logo}}` draws the ibl.ai logo) | `footer_credit` |
| Terms of Use, Privacy Policy | the two links | `terms_of_use_url`, `privacy_policy_url` |
| Apple, Google, Microsoft buttons | **Single Sign-On (SSO)** switch: off = password only | `authorize_only_password_login` |

They live in the organization's metadata under `auth_web_<app>`, picked by the
`app=` your app sends. Only `mentor` (the OS), `skills`, `analytics` and `crm`
have their own copy; **any other `app=` shows the OS's** (`auth_web_mentorai`),
so changing the SIS's or Base's sign-in text changes the OS's for that
organization too. From a script: `/iblai-vibe-auth` Step 2 (GET, merge, PUT —
never a bare PUT).

Before the page can send anyone back, every address your app runs on
(localhost, the deployed URL, the desktop scheme) must be in the
organization's allowed redirect origins; otherwise sign-in never returns.

## The default components

| Component | Where | Who sees it | Skill |
|---|---|---|---|
| Left sidebar: New Chat, Agents, Search, Recents, Projects; at the bottom Notifications and Support. An admin in Admin mode also gets Workflows, Analytics and the admin group (Invites, Management, API, Secrets, Memory, Advanced) | every page | everyone; the admin items only to an admin in Admin mode | `/iblai-vibe-agent-chat-sidebar` |
| Top bar: model and agent pickers, **User / Admin** switch, Assistant, notifications, the avatar | every page | the model picker and the switch only to an admin | `/iblai-vibe-navbar`, `/iblai-vibe-admin` |
| Profile menu (the avatar): Profile, the organization's name, **Organizations**, Help, Log Out | top right | everyone; the organization's name to an admin and to anyone in another organization besides `main` | `/iblai-vibe-profile` |
| Organizations chooser | its own tab, on the sign-in app | everyone; the current organization is marked, admin roles tagged | `/iblai-vibe-auth` → "Going multi-org" |
| Account dialog (Organization, Management, Invites, Onboarding, Apps, API, Secrets, Network, Billing, Memory, Advanced) | the organization's name in the profile menu | admins | `/iblai-vibe-account` |
| Credit badge and the account dialog's **Billing** | top bar | admins, on an organization with a paywall (the one pictured has none, so neither shows); the badge only in Admin mode, and to a `main`-only user too | `/iblai-vibe-credit`, `/iblai-vibe-billing` |
| Out-of-credits popups | over the page | everyone, each their own | `/iblai-vibe-credit-exhaustion` |

## An admin signs in

Admin mode is the default: the full sidebar, the model picker, the switch.

![An admin's Home, Admin mode](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-3-admin-shell.png)

The profile menu. The organization's name opens the account dialog;
**Organizations** opens the chooser.

![The admin's profile menu](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-4-admin-menu.png)

The chooser opens in its own tab. Picking an organization closes it and brings
the first tab to that organization's Home.

![The Organizations chooser](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-5-organizations.png)

The account dialog, from the organization's name:

![The account dialog's Organization tab](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-6-account-organization.png)

**User** mode shows the app as a member sees it: the admin group and the model
picker are gone; the organization's name still opens settings.

![The same admin in User mode](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-7-admin-user-mode.png)

The profile menu in User mode is unchanged:

![The admin's profile menu in User mode](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-13-admin-user-mode-menu.png)

Out of credits, an admin gets **Change Your Plan** on the page, their plan
marked, with **Add One-Time Credits**:

![Change Your Plan](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/billing/iblai-vibe-credit-exhaustion/iblai-vibe-credit-exhaustion-1-plan-picker.png)

## A member signs in

No switch, no model picker, a short sidebar.

![A member's Home](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-8-member-shell.png)

The same menu. This member is in other organizations too, so the
organization's name is shown, but clicking it opens nothing.

![The member's profile menu](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-9-member-menu.png)

The member's own chooser: their organizations, `main` among them.

![The member's Organizations chooser](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-10-member-organizations.png)

Out of credits, a member gets **Your organization has run out of credits**
with **Contact Now** (a mail draft to the organization's support address), never a
price. No picture yet: the OS cannot be made to show it on demand; prove it in
your app with the console line in `/iblai-vibe-credit-exhaustion` → Verify.

## A user on `main` (the free trial)

The same member after picking `main` in the chooser: the admin group is back,
because on `main` it is the way in to an organization of their own.

![A user on main](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-11-main-trial.png)

Every admin item opens **Choose Your Plan** ("You're on a free trial"); **Choose
Free** is the $0 checkout that creates their own organization and returns them as
its admin. The same picker shows when a trial user runs out of credits.

![Choose Your Plan, from an admin item on main](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/skills/start/iblai-vibe-start/iblai-vibe-start-12-main-choose-plan.png)
