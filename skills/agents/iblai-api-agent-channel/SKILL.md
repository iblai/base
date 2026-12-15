---
name: iblai-api-agent-channel
description: Put an ibl.ai agent on Microsoft Teams, Slack, WhatsApp, Telegram or Twilio SMS via the platform API — the channel catalog (credential fields, setup steps, logos), the organization's provider credentials (create, verify, mask/unmask, webhook URL), connecting an agent to a channel (dm_policy pairing / allowlist / open, native or sandbox transport), the allowlist and pairing requests, a user linking their chat account with a pairing code (preview, redeem, unlink), the user's "chat on Telegram / WhatsApp" links, and the on/off switches for the whole organization (/v1/channels/settings) and one agent (disable_channels), with active and inactive_reason on every channel. Use when connecting an agent to a chat app, a bot doesn't answer, setting up a Slack app or Twilio number for an agent, or managing who may message the bot.
metadata:
  kind: api
---

# iblai-api-agent-channel

Let people chat with an agent from a messaging app instead of the browser. Four
objects make one working channel:

1. **Credential** — the organization's account with the provider (a Slack bot
   token, a Twilio account, a Telegram bot…). It has a `webhook_url` you enter in
   the provider's settings, so the provider delivers messages to the platform.
2. **Agent channel** — connects one agent to one credential. Shared credentials
   (WhatsApp, Twilio) also name the agent's own number in `address`.
3. **Who may write** — `dm_policy` plus the channel's allowlist. A sender the
   platform doesn't know gets a **pairing code**.
4. **Identity** — a chat account linked to a user, by redeeming that pairing
   code (or automatically by email on Teams and Google Chat). A linked sender
   chats as that user, with that user's permissions and history.

Each provider's console steps are in
[references/provider-setup.md](references/provider-setup.md).

## Auth & conventions

- **Base URL:** `https://api.iblai.app/dm/v1`. These are native `/v1` routes:
  no trailing slash, and the org and user travel in headers, not the path.
- **Headers:** `Authorization: Api-Token $IBLAI_API_KEY`, and `iblai-org: $IBLAI_ORG`
  (optional for a Platform API Token, which must then match its own org, else
  `403`).
- **Path vars:** `{agent_id}` = the agent's unique id; `{channel}` = one of
  `msteams`, `slack`, `whatsapp`, `telegram`, `twilio`, `googlechat`, `email`.
- **Lists** take `page` / `page_size` and return
  `{"count", "next_page", "previous_page", "results"}` (page numbers, not URLs).
  Lists of credentials, agent channels, pairings and identities also take a
  date window on `created_at`: `date_filter` (`today`, `7d`, `30d`, `90d`,
  `all_time`, `custom`) or `start_date` + `end_date` together.
- **Who may call what.** Org admins hold everything. The agent's owner can list,
  read, edit and disconnect the agent's channels and manage its allowlist and
  pairings, but attaching a credential, changing its credential, address or
  transport, re-enabling a channel, or opening it to anonymous guests needs the
  org-level `Ibl.Mentor/AgentChannelRouting/action`. A user manages only their
  own linked accounts. Denials are `403`; an agent or row the caller can't see
  is `404`.
- Not connected yet? Run **`/iblai-api-login`** first to populate `IBLAI_ORG`,
  `IBLAI_USERNAME`, and `IBLAI_API_KEY`.
- Deleting a credential, disconnecting a channel, unlinking an account and the
  organization switch are destructive or outward-facing: confirm with the user
  first.

## Why a channel isn't answering

Every agent channel row carries `active` and `inactive_reason`. The reason is
the widest switch that is off:

| `inactive_reason` | Meaning | Fix |
|---|---|---|
| `instance_off` | Channels are off for the whole deployment | ibl.ai support (or the self-hosted operator's `ENABLE_AGENT_CHANNELS`) |
| `tenant_off` | The organization turned channels off | `PATCH /channels/settings` `{"enabled": true}` |
| `agent_off` | The agent's `disable_channels` setting is `true` | agent settings `disable_channels: false` (`/iblai-api-agent-setting`) |
| `channel_off` | This channel's `enabled` is `false` | `PATCH` the agent channel `{"enabled": true}` |
| `null` | Active | — |

A channel can be `enabled: true` and still inactive because a wider switch is
off. While inactive, messages are acknowledged and dropped (never replayed
later), pairing codes are refused, and the channel leaves the user's chat links.
Configuration is kept and stays editable. If `active` is `true` and the bot is
still silent, check the credential's `verified` / `verification_error`, then the
provider side ([references/provider-setup.md](references/provider-setup.md#when-nothing-arrives)).

## Reads

### Catalog

- **GET** `https://api.iblai.app/dm/v1/channels` — every channel, the same for
  every org. Per entry: `channel`, `name`, `logo_url`, `available` (offer only
  `true` ones: a credential for an unavailable channel saves but nothing
  replies), `credential_schema`, `address_label` (what `address` holds on a
  shared credential, `null` where the credential is the bot), `auto_link_email`,
  `verifiable`, `setup_steps` (human-readable strings).
  `credential_schema` is `{field: {"type": "string", "is_sensitive", "system_managed"?, "optional"?, "pattern"?, "pattern_hint"?}}`.
  Never send a `system_managed` field (the server generates it). `pattern` is an
  anchored regex the whole value must match; `pattern_hint` finishes the
  sentence "<field> must be …".

### Organization switch

- **GET** `https://api.iblai.app/dm/v1/channels/settings` → `{"enabled": true}`.
  On until someone turns it off. Needs `Ibl.Mentor/ChannelSettings/read` (org
  admins).

### Credentials

- **GET** `https://api.iblai.app/dm/v1/channels/credentials` — the org's
  credentials, optional `?channel=`. Needs `Ibl.Mentor/ChannelCredentials/list`.
- **GET** `https://api.iblai.app/dm/v1/channels/credentials/{credential_id}` —
  one credential; `?unmask=true` returns raw secrets and additionally needs
  `Ibl.Mentor/ChannelCredentialsUnmask/action`.

  Credential shape:
  ```json
  {
    "credential_id": 12,
    "channel": "slack",
    "label": "Support workspace",
    "value": {"botToken": "xoxb-****", "signingSecret": "****"},
    "webhook_id": "k7Rq…",
    "webhook_url": "https://…/v1/webhooks/channels/k7Rq…",
    "verified": true,
    "verified_at": "2026-12-14T10:02:11Z",
    "verification_error": "",
    "created_by": "admin-user",
    "created_at": "…",
    "updated_at": "…"
  }
  ```
  `verified` is `true` only when the provider accepted the value on the last
  save. A rejection is stored, not raised: the save returns `201`/`200` with
  `verified: false` and the provider's reason in `verification_error`.

### An agent's channels

- **GET** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels` — the
  channels the caller can read, by `channel`. Needs `Ibl.Mentor/AgentChannels/list`.
- **GET** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}` — one.

  Agent channel shape:
  ```json
  {
    "channel": "twilio",
    "credential_id": 13,
    "credential_label": "SMS line",
    "address": "+15551234567",
    "enabled": true,
    "active": false,
    "inactive_reason": "agent_off",
    "dm_policy": "pairing",
    "effective_dm_policy": "pairing",
    "transport": "native",
    "sandbox_path": null,
    "error": "",
    "verified_at": "…",
    "created_by": "admin-user",
    "created_at": "…",
    "updated_at": "…"
  }
  ```
  `effective_dm_policy` is what senders really get: `open` reads as `pairing`
  once the agent stops allowing anonymous users. `sandbox_path` is set only for
  `transport: "claw"`; see [Sandbox transport](#sandbox-transport).

### Allowlist and pairing requests

- **GET** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}/allow-entries`
  — newest first. Entry: `entry_id`, `external_id`, `source` (`admin`,
  `pairing`, `auto_email`), `added_by`, `created_at`. Needs
  `Ibl.Mentor/AgentChannelAccess/list`.
- **GET** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}/pairings`
  — pending requests by default; `?status=` `pending`, `redeemed`, `dismissed`
  or `expired`. Row: `pairing_id`, `external_id`, `status`, `expires_at`,
  `resolved_at`, `created_at`. The code itself is never returned: only the
  sender can redeem it.

### A user's linked chat accounts

- **GET** `https://api.iblai.app/dm/v1/channels/identities` — the caller's
  linked accounts, newest first, optional `?channel=`. Row: `identity_id`,
  `channel`, `external_id`, `linked_via` (`pairing`, `auto_email`), `created_at`,
  `last_seen_at`. `iblai-user: <username>` reads another user's (admins).

### Where a user can chat with an agent

- **GET** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/links` — the
  agent's active channels on a verified credential, for whoever may chat with
  the agent in the browser. Row: `channel`, `name`, `logo_url`, `chat_url`,
  `linked`. `chat_url` opens a chat with the bot (`https://t.me/…`,
  `https://wa.me/…`, Teams and Slack `https://` links, `sms:` for Twilio,
  `slack://` when the Slack token can't read its app id); `null` until the
  credential is verified again. `linked: false` means the user's first message
  will get a pairing code. An allowlist-only channel is listed only if one of
  the user's linked accounts is on its allowlist. Empty while the organization
  or agent switch is off. The caller's own view: `iblai-user` may only name the
  caller, and a service account gets `403`.

## Writes

### Organization switch

- **PATCH** `https://api.iblai.app/dm/v1/channels/settings` — `{"enabled": false}`
  stops every agent of the organization answering on every channel;
  `{"enabled": true}` resumes. Returns `{"enabled": …}`. Needs
  `Ibl.Mentor/ChannelSettings/write` (org admins only, delegated to no member
  role). Confirm with the user first.

### Agent switch

Not a channels route: it's the agent setting `disable_channels` on the agent
settings `PUT` (`/iblai-api-agent-setting`). `true` turns the agent's channels
off; `false` or unset is on. It can also be sent at creation
(`/iblai-api-agent-create`).

### Credentials

- **POST** `https://api.iblai.app/dm/v1/channels/credentials` — `201`. Needs
  `Ibl.Mentor/ChannelCredentials/action`.
  ```json
  {"channel": "slack", "label": "Support workspace",
   "value": {"botToken": "xoxb-…", "signingSecret": "…"}}
  ```
  `value` keys are the catalog's `credential_schema` names. The server checks
  the value with the provider (and for Telegram and WhatsApp registers the
  webhook itself), then returns the credential with its `webhook_url`.
  `label` is unique per channel in the org (`400` otherwise).
- **PATCH** `https://api.iblai.app/dm/v1/channels/credentials/{credential_id}` —
  `label` and/or `value`. `value` holds **only the fields to change**; the rest
  are kept. Never send a masked value back. An empty string clears an optional
  field. `channel` can't change (`400`). A new value is verified again.
- **DELETE** `https://api.iblai.app/dm/v1/channels/credentials/{credential_id}` —
  `204`; `409` while an agent channel uses it (disconnect first). Confirm with
  the user first.

### Connect an agent

- **POST** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels` — `201`.
  Needs `Ibl.Mentor/AgentChannels/action` and `Ibl.Mentor/AgentChannelRouting/action`.
  ```json
  {"channel": "twilio", "credential_id": 13, "address": "+15551234567",
   "enabled": true, "dm_policy": "pairing", "transport": "native"}
  ```
  - `credential_id` — a credential of the same channel in the org.
  - `address` — the agent's bot on a shared credential: WhatsApp phone number
    id, Twilio number (E.164) or inbound email address. Blank for Teams, Slack,
    Google Chat and Telegram, where the credential is the bot (one agent per
    credential there).
  - `dm_policy` — `pairing` (default: anyone, once their account is linked by a
    code), `allowlist` (only senders on the allowlist), `open` (anyone, as an
    anonymous guest; the agent must allow anonymous users, else `400`).
  - `transport` — `native` (default: the platform receives messages) or
    `claw` (the agent's sandbox serves the channel; Teams, Slack, Telegram or
    SMS on an agent with a sandbox).
  - An agent has at most one channel of each kind.
- **PATCH** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}` —
  any of `credential_id`, `address`, `enabled`, `dm_policy`, `transport`
  (at least one). `channel` never changes. See *Who may call what* for the
  fields that need routing access.
- **DELETE** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}` —
  `204`. Removes the channel with its allowlist, pairing requests and channel
  conversations; the credential stays. Confirm with the user first.

### Allowlist and pairing requests

- **POST** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}/allow-entries`
  — `{"external_id": "…"}`; `201`. Needs `Ibl.Mentor/AgentChannelAccess/action`.
  The id is normalised to the channel's form: Teams
  `<Entra tenant id>:<user object id>`, Slack `<team id>:<user id>`, Google
  Chat `users/<id>`, WhatsApp and SMS an E.164 number, Telegram the numeric
  user id, email the address. `200` (not `201`) when the sender was already
  allowed by pairing or email: the entry becomes an admin's, which unlinking
  keeps. `400` for an invalid or already-admin-allowed sender. Allowing a
  sender doesn't link them to a user.
- **DELETE** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}/allow-entries/{entry_id}`
  — `204`.
- **DELETE** `https://api.iblai.app/dm/v1/agents/{agent_id}/channels/{channel}/pairings/{pairing_id}`
  — dismiss a pending request so its code can't be redeemed; `409` if it's no
  longer pending. There is no approve: only the sender's user can link, by
  redeeming the code.

### Link a chat account (the user's side)

When an unknown sender writes to a `pairing` channel, the bot replies with an
8-character code valid for **1 hour** (a newer code replaces older ones). The
user signs in to the app and redeems it. These calls act for the **caller
only**: call them with the user's own sign-in token, not a Platform API Token,
which would link the account to the token's owner. Service accounts get `403`.

- **POST** `https://api.iblai.app/dm/v1/channels/identities/preview` —
  `{"code": "ABCD2345"}` → `{"channel", "external_id", "agent_id", "agent_name"}`,
  changing nothing. Show it and ask the user to confirm the account is theirs.
  Only phone numbers and emails are recognisable; on other channels also say
  "only enter a code the bot sent to you, never one someone gave you". A POST
  so the code stays out of URLs and logs.
- **POST** `https://api.iblai.app/dm/v1/channels/identities` — same body; `201`
  with the identity. Their messages on that channel now run as them. `400` for a
  wrong or expired code, or one for an agent whose channels are off. Preview and
  redeem share a limit of **10 attempts an hour** (`429`).
- **DELETE** `https://api.iblai.app/dm/v1/channels/identities/{identity_id}` —
  `204`. The account stops acting as the user and leaves the allowlists it
  joined by pairing or email; admin entries stay. Confirm with the user first.

Teams, Google Chat and email link senders automatically when the provider's
verified email matches a user of the organization (`auto_link_email: true` in
the catalog), so no code is needed there.

### Sandbox transport

With `transport: "claw"`, the agent's sandbox receives the provider's messages
instead of the platform: point the provider at the sandbox's URL plus
`sandbox_path` (the Teams messaging endpoint, the Slack request URL, the Twilio
number's webhook), not at the credential's `webhook_url`. Telegram polls, so its
`sandbox_path` is `null`. The platform keeps the sandbox's channel config in
step whenever a channel, allowlist entry, identity or switch changes.

## Example

Connect an agent to Slack, then check it answers:

```bash
H=(-H "Authorization: Api-Token $IBLAI_API_KEY" -H "iblai-org: $IBLAI_ORG" -H "Content-Type: application/json")
read -rsp "Slack bot token: " BOT; echo; read -rsp "Signing secret: " SIG; echo
export BOT SIG   # jq reads them from the environment, not its arguments

CRED=$(jq -n '{channel: "slack", label: "Support workspace", value: {botToken: env.BOT, signingSecret: env.SIG}}' \
  | curl -s "${H[@]}" -X POST https://api.iblai.app/dm/v1/channels/credentials -d @-)
unset BOT SIG
echo "$CRED" | jq '{credential_id, verified, verification_error, webhook_url}'
# Put webhook_url in the Slack app: Event Subscriptions > Request URL.

jq -n --argjson c "$(echo "$CRED" | jq .credential_id)" \
  '{channel: "slack", credential_id: $c, dm_policy: "pairing"}' \
  | curl -s "${H[@]}" -X POST "https://api.iblai.app/dm/v1/agents/$AGENT_ID/channels" -d @- \
  | jq '{channel, enabled, active, inactive_reason}'
```

## Notes

- Read secrets with `read -rsp` and pipe the body through `jq`, as above, so a
  token never lands on a command line, in shell history or in a kept file.
- Messages sent while a channel is inactive are not replayed when it comes back.
- A WhatsApp agent can only reply freely within 24 hours of the user's last
  message; after that the credential's optional `reengagementTemplate` (an
  approved template with no parameters) is sent instead.
- Changing a credential's `value` re-verifies it and, for Telegram and
  WhatsApp, re-points the provider's webhook; the previous account is unhooked
  on a best-effort basis.
- The webhook itself (`webhook_url`) needs no ibl.ai auth: the provider's
  signature authenticates it, and an unknown id is `404`. For Twilio the
  signature covers the exact URL, so enter `webhook_url` unchanged.

## Reference material

- [references/provider-setup.md](references/provider-setup.md) — step by step
  for Slack, Twilio SMS, Teams, Telegram and WhatsApp, and what to check when
  nothing arrives.
