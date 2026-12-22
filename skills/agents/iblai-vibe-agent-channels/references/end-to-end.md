# Agent channels, end to end

The whole path from "no bot" to "a user chats with the agent in Telegram",
then the same for WhatsApp and the other channels, the switches that stop
an agent answering, and the REST contract under every screen. The screens
are in [SKILL.md](../SKILL.md); this page is what happens behind them.

Every call goes to the DM API (`https://api.iblai.app/dm` on hosted ibl.ai)
with the `iblai-org: <org>` header and `Authorization: Token <dm_token>` (the
signed-in user, as the SDK sends it). A server can send `Api-Token
<IBLAI_API_KEY>` instead, except to link an account: `POST
/v1/channels/identities` and `…/identities/preview` answer `403` to an
`Api-Token`, because the link belongs to the signed-in user. Lists answer `{count, next_page, previous_page, results}`, where
`next_page` and `previous_page` are page numbers (`?page=`, `?page_size=`,
50 by default).

## 1. Telegram, from nothing to a chat

| # | Who | Where | What happens | Request |
|---|---|---|---|---|
| 1 | Admin | Telegram, @BotFather | `/newbot`, a name, a username ending in `bot`; BotFather sends a token like `123456:ABC-DEF…` | — |
| 2 | Admin | Organization › Channels › **Add Channel Account** | Channel **Telegram**, a **Name**, the token in **Access Token**; Save checks it with Telegram | `POST /v1/channels/credentials` `{channel:"telegram", label, value:{botToken}}` → `201`, `verified` |
| 3 | Admin | The agent's **Channels** tab | Telegram's switch connects at once with the organization's one Verified Telegram account, as **Users in Your Organization**; the gear changes who can message. With several accounts it opens **Connect Telegram** to pick one | `POST /v1/agents/{agent_id}/channels` `{channel:"telegram", credential_id}` (no `dm_policy`: the default `pairing` applies) |
| 4 | — | Platform | Registers the bot's webhook with Telegram (nothing to paste) | — |
| 5 | User | Telegram, the bot | Sends any message. Not linked yet, so the agent answers with a code. A sender gets at most one code an hour: messages in between get no reply | creates a link request (`pending`, one hour) |
| 6 | User | Your app › **Channels** › **Link Account** | Types the code; the app shows which account and agent it links | `POST /v1/channels/identities/preview` `{code}` → `{channel, external_id, agent_id, agent_name}` |
| 7 | User | **Link Your Telegram Account?** › **Link Account** | The Telegram account is now this user | `POST /v1/channels/identities` `{code}` → `201` |
| 8 | User | Telegram | Sends the message again; the agent answers, knowing who is writing. `/new` starts a new conversation | — |

With **Only Users You Allow**, step 5 answers only users on **Allowed
Users**; linking (step 7) adds the user there by itself (`source: pairing`).
With **Anyone**, no code is asked for: guests chat without an account, which
is why choosing it turns on the agent's **Allow Chat Without Signing In**.

## 2. WhatsApp

| # | Who | What | Request |
|---|---|---|---|
| 1 | Admin, Meta for Developers | An app with the WhatsApp product; a **system user access token** (the temporary one on API Setup stops after a day); the **App Secret** (App Settings › Basic); the **WhatsApp Business Account ID** (WhatsApp › API Setup) | — |
| 2 | Admin, **Add Channel Account** | Business Account ID, Access Token, App Secret; optional **Advanced** › Reengagement Template, Template Language | `POST /v1/channels/credentials` `{channel:"whatsapp", label, value:{businessAccountId, accessToken, appSecret}}` |
| 3 | Admin, **One More Step** / **Copy to WhatsApp** | Paste the **Webhook URL** into Callback URL and the **Verify Token** into Verify token in the app's WhatsApp webhook settings; subscribe to `messages`. Saving also subscribes the app to the business account | — |
| 4 | Admin, the agent's tab | The switch opens **Connect WhatsApp** (a number is always needed): one of the account's **Phone Number IDs** (digits), who can message. Several agents can share the account, each with its own number | `POST /v1/agents/{agent_id}/channels` `{channel:"whatsapp", credential_id, address:"<phone number id>", dm_policy}` |
| 5–8 | User | As Telegram: message the number, get a code, link, chat | as above |

When the user last wrote more than 24 hours ago, the **Reengagement
Template** (an approved template with no variables) is sent instead of the
reply, if the account has one.

## 3. The other channels

| Channel (`channel`) | Account fields (`value`) | Per-agent address | Paste back | Links by work email |
|---|---|---|---|---|
| Telegram (`telegram`) | `botToken` | none | nothing | no |
| WhatsApp (`whatsapp`) | `businessAccountId`, `accessToken`, `appSecret`; optional `reengagementTemplate`, `templateLanguage` | Phone Number ID | Webhook URL + Verify Token | no |
| Microsoft Teams (`msteams`) | `appId`, `appPassword` (the client secret's value), `tenantId` (the directory ID) | none | Webhook URL as the bot's messaging endpoint | yes |
| Slack (`slack`) | `botToken` (`xoxb-…`, scopes `chat:write`, `im:history`, and `users:read` for the web link), `signingSecret` | none | Webhook URL as the Event Subscriptions Request URL, event `message.im` | no |
| Twilio SMS (`twilio`) | `accountSid` (`AC…`), `authToken` | the number, E.164 (`+14155550123`) | Webhook URL under each number's "A message comes in" (HTTP POST) | no |

Fields the backend makes (`webhookSecret`, `verifyToken`) are
`system_managed`: never sent, shown to copy. `GET /v1/channels` is the source
of truth: each entry's `credential_schema` lists the fields in order with
`is_sensitive`, `optional`, `pattern` and `pattern_hint`, plus
`address_label`, `auto_link_email`, `verifiable`, `available` and
`setup_steps`. Email and Google Chat are in the catalog with
`available: false` today; the tab shows only available channels.

On a channel that links by work email (Teams today), the user is linked
through their work email when they message, with no code (`linked_via:
auto_email`); unlinked, it links again by itself on their next message.

## 4. Who can message

`dm_policy` is what the admin chose; `effective_dm_policy` is what applies.

| `dm_policy` | Label | Unknown sender | Known sender |
|---|---|---|---|
| `pairing` | Users in Your Organization | gets a code (one hour) | chats |
| `allowlist` | Only Users You Allow | gets a code only if on Allowed Users | chats if on Allowed Users |
| `open` | Anyone | chats as a guest | chats |

`effective_dm_policy` is `pairing` while `dm_policy` is `open` and the agent
does not allow anonymous users. The tab then says so: "This agent no longer
allows chat without signing in, so users must link their account first."
Over REST, sending `open` is a `400` until the agent allows anonymous chat
(the tab asks to turn that on first), and `transport: "claw"` refuses
`pairing`: pick `allowlist` or `open` for it.

## 5. What stops an agent answering

From the widest switch to the narrowest. An agent channel's `active` says
whether it answers now, and `inactive_reason` names the widest switch that is
off.

| `inactive_reason` | Switch | Where | Request |
|---|---|---|---|
| `instance_off` | The platform's | ibl.ai | — ("Contact ibl.ai support.") |
| `tenant_off` | **Channels for All Agents** | The organization's Channels page | `PATCH /v1/channels/settings` `{enabled}` |
| `agent_off` | **All Channels** | The agent's tab banner | `PUT /api/ai-mentor/orgs/{org}/users/{username}/mentors/{agent_id}/settings/` `{disable_channels}` |
| `channel_off` | The channel's switch | The agent's tab row | `PATCH /v1/agents/{agent_id}/channels/{channel}` `{enabled}` |

A **Not Verified** account (`verified: false`, the provider's reason in
`verification_error`) never answers: fix its details in **Edit Channel
Account** and save, which checks it again.

## 6. REST contract

### Catalog and organization

| Method and path | Body / query | Answers |
|---|---|---|
| `GET /v1/channels` | — | the catalog (§3) |
| `GET /v1/channels/settings` | — | `{enabled}` |
| `PATCH /v1/channels/settings` | `{enabled}` | `{enabled}` |
| `GET /v1/channels/credentials` | `?channel=`, `?date_filter=` (`today`, `7d`, `30d`, `90d`, `all_time`, `custom` with `start_date` + `end_date`) | accounts, secrets masked |
| `POST /v1/channels/credentials` | `{channel, label, value}` (leave optional fields out; blank is refused) | `201` account; `400` with field errors |
| `GET /v1/channels/credentials/{credential_id}` | `?unmask=true` for the real values | the account |
| `PATCH /v1/channels/credentials/{credential_id}` | `{label?, value?}` | the account, checked again |
| `DELETE /v1/channels/credentials/{credential_id}` | — | `204`; `409` while an agent uses it |

`ChannelCredential`: `credential_id`, `channel`, `label`, `value`,
`webhook_id`, `webhook_url`, `verified`, `verified_at`,
`verification_error`, `created_by`, `created_at`, `updated_at`.

### One agent

`{agent_id}` is the agent's UUID (`unique_id`), not its number.

| Method and path | Body / query | Answers |
|---|---|---|
| `GET /v1/agents/{agent_id}/channels` | date window | the agent's channels |
| `POST /v1/agents/{agent_id}/channels` | `{channel, credential_id, address?, enabled?, dm_policy?, transport?}`; `dm_policy` defaults to `pairing` | `201`; `400` when a Telegram, Teams or Slack account is taken, the address is refused, `dm_policy` is `open` while the agent does not allow anonymous chat, or `transport` is `claw` with `pairing` |
| `GET /v1/agents/{agent_id}/channels/{channel}` | — | one channel |
| `PATCH /v1/agents/{agent_id}/channels/{channel}` | only what changed (an empty body is a `400`) | the channel |
| `DELETE /v1/agents/{agent_id}/channels/{channel}` | — | `204`; deletes its allowed users, link requests and conversations |
| `GET …/channels/{channel}/allow-entries` | date window | Allowed Users |
| `POST …/channels/{channel}/allow-entries` | `{external_id}` | `201`; `400` when the ID is not in the channel's form |
| `DELETE …/allow-entries/{entry_id}` | — | `204` |
| `GET …/channels/{channel}/pairings` | `?status=` one of `pending` (the default), `redeemed`, `dismissed`, `expired`; there is no "all" | Link Requests |
| `DELETE …/pairings/{pairing_id}` | — | `204`; `409` when already used or expired |
| `GET /v1/agents/{agent_id}/channels/links` | — | the signed-in user's chat links |

`AgentChannel`: `channel`, `credential_id`, `credential_label`, `address`
(`''` when none), `enabled`, `dm_policy`, `effective_dm_policy`, `transport`
(`native`, or `claw` to deliver through the agent's sandbox, which needs a
sandbox and a Teams, Slack, Telegram or Twilio SMS channel), `sandbox_path`,
`active`, `inactive_reason`, `created_by`, `created_at`, `updated_at`.
Telegram, Teams and Slack refuse an `address`; WhatsApp needs its Phone
Number ID and Twilio SMS its number.

`ChannelAllowEntry`: `entry_id`, `external_id`, `source` (`admin`,
`pairing`, `auto_email`), `added_by`, `created_at`.
`ChannelPairingRequest`: `pairing_id`, `external_id`, `status`,
`expires_at`, `resolved_at`, `created_at`.
`AgentChannelLink`: `channel`, `name`, `logo_url`, `chat_url` (`https://t.me/…`,
`https://wa.me/…`, a Teams or Slack link, `sms:+1…`, or `null`), `linked`.

### The signed-in user

These also take the `iblai-user: <username>` header. Linking (`preview` and
`POST`) needs the user's own session token; an `Api-Token` gets `403`.

| Method and path | Body / query | Answers |
|---|---|---|
| `GET /v1/channels/identities` | `?channel=`, date window | linked accounts |
| `POST /v1/channels/identities/preview` | `{code}` (session token only) | `{channel, external_id, agent_id, agent_name}`; `400` bad or expired code; `403` with an `Api-Token`; `429` too many tries |
| `POST /v1/channels/identities` | `{code}` (session token only) | `201` linked account; `400`, `403`, `429` |
| `DELETE /v1/channels/identities/{identity_id}` | — | `204` |

`ChannelIdentity`: `identity_id`, `channel`, `external_id`, `linked_via`
(`pairing`, `auto_email`), `created_at`, `last_seen_at`.

## 7. The data layer

From `@iblai/iblai-js/data-layer`; every argument object carries `org`.

| Area | Hooks |
|---|---|
| Catalog | `useListChannelsQuery({ org })` |
| Organization switch | `useGetChannelSettingsQuery({ org })`, `useUpdateChannelSettingsMutation` (`{ org, body: { enabled } }`) |
| Accounts | `useListChannelCredentialsQuery`, `useGetChannelCredentialQuery({ org, credentialId })`, `useGetUnmaskedChannelCredentialMutation`, `useCreateChannelCredentialMutation`, `useUpdateChannelCredentialMutation`, `useDeleteChannelCredentialMutation` |
| An agent's channels | `useListAgentChannelsQuery({ org, agentId })`, `useGetAgentChannelQuery`, `useCreateAgentChannelMutation`, `useUpdateAgentChannelMutation({ org, agentId, channel, body })`, `useDeleteAgentChannelMutation` |
| Allowed Users | `useListChannelAllowEntriesQuery`, `useCreateChannelAllowEntryMutation`, `useDeleteChannelAllowEntryMutation` |
| Link Requests | `useListChannelPairingsQuery`, `useDeleteChannelPairingMutation` |
| Linked accounts | `useListChannelIdentitiesQuery`, `usePreviewChannelIdentityMutation`, `useCreateChannelIdentityMutation`, `useDeleteChannelIdentityMutation` |
| Chat links | `useListAgentChannelLinksQuery({ org, agentId })` |

Failures come back as returned errors with their status and body, not
thrown: read them with `getChannelsErrorStatus`, `getChannelsErrorDetail`
and `getChannelsFieldErrors` (a `400`'s messages by field).
`containsMaskedChannelValue` catches a masked value pasted back,
`isChannelPairingExpired` a code past `expires_at`, and
`isChannelsWriteUnconfirmed` a save that timed out but may have landed (a
check with the provider can outlast the request). Lazy forms
(`useLazyListChannelsQuery` and the like) exist for the reads.

## 8. When it doesn't work

| Symptom | Look at |
|---|---|
| Account stays **Not Verified** | `verification_error`; Teams' Tenant ID is the directory ID (a GUID, not a URL); Slack needs `chat:write`; WhatsApp's App Secret is 32 hex characters |
| The bot never answers | The row's switch, **All Channels**, **Channels for All Agents**, the account's status; on WhatsApp, Teams, Slack and Twilio the Webhook URL pasted on the provider's side |
| "… already connected to another agent" | A Telegram, Teams or Slack account serves one agent: add another bot. WhatsApp and Twilio accounts can be shared, each agent with its own number |
| The user never gets a code | **Only Users You Allow** without them on the list; or a code was already sent in the last hour (one per sender an hour) |
| "This code didn't work" | Codes last an hour and belong to one organization: message the agent again once the hour since the last code is up |
| No **Channels** row in the chat | `showChannelLinks` not passed, signed out, an embed or project page, or no channel with a link for this user |
