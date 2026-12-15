# Provider setup for agent channels

Each provider follows the same four steps:

1. Set up the bot or number in the provider's console and copy its secrets.
2. Create the credential (`POST /v1/channels/credentials`). The response gives
   `verified` and the `webhook_url`.
3. Enter `webhook_url` in the provider's console, exactly as returned.
4. Connect the agent (`POST /v1/agents/{agent_id}/channels`), message the bot,
   redeem the pairing code, message again.

The credential field names below are the `value` keys; `GET /v1/channels`
returns the same list in `credential_schema` with the current patterns.

## Slack

The bot answers **direct messages only**. Messages in channels, edits and other
bots' messages are ignored. A free Slack workspace works.

1. Go to https://api.slack.com/apps → **Create New App** → **From a manifest**,
   pick the workspace, choose **YAML**, and paste:
   ```yaml
   display_information:
     name: My Agent
     description: Chat with an ibl.ai agent
   features:
     app_home:
       home_tab_enabled: false
       messages_tab_enabled: true
       messages_tab_read_only_enabled: false   # lets users DM the bot
     bot_user:
       display_name: My Agent
       always_online: true
   oauth_config:
     scopes:
       bot:
         - chat:write    # replies; the credential is rejected without it
         - im:history    # receive DMs (message.im events)
         - users:read    # optional: lets chat links open the bot directly
   settings:
     org_deploy_enabled: false
     socket_mode_enabled: false
     token_rotation_enabled: false
   ```
   Leave event subscriptions out for now: Slack checks the request URL as soon
   as it is saved, and the URL doesn't exist until step 3.
2. **Install App** → **Install to Workspace** → **Allow**. Copy the **Bot User
   OAuth Token** (`xoxb-…`, OAuth & Permissions) and the **Signing Secret**
   (Basic Information → App Credentials).
3. Create the credential with `botToken` and `signingSecret`. Saving checks the
   token with Slack (`auth.test`).
4. In the Slack app, **Event Subscriptions** → **Enable Events** → paste
   `webhook_url` as the **Request URL** and wait for **Verified**. Under
   **Subscribe to bot events** add `message.im`, **Save Changes**, and reinstall
   the app if Slack asks.
5. Connect the agent with `{"channel": "slack", "credential_id": …}` (no
   `address`; one agent per Slack app).
6. DM the bot from the app's **Messages** tab, redeem the code, DM again.

## Twilio SMS

1. Sign in at https://console.twilio.com. Copy the **Account SID** (`AC…`) and
   **Auth Token** from **Account Info**.
2. Have a number with **SMS** capability (**Phone Numbers → Manage → Buy a
   number**, or an existing one under **Active numbers**). Don't take over a
   number whose "A message comes in" webhook already points somewhere else.
3. Create the credential with `accountSid` and `authToken`. Saving checks them
   against Twilio's Accounts API. One credential serves every number on the
   account.
4. **Active numbers** → the number → **Messaging Configuration** → **A message
   comes in**: **Webhook**, `webhook_url`, **HTTP POST**, save. If the page
   shows a **Messaging Service** instead, set the webhook on that service's
   integration settings.
5. Connect the agent with `{"channel": "twilio", "credential_id": …, "address": "+1XXXXXXXXXX"}`
   (E.164). To move an agent to another number, `PATCH` its `address`: an agent
   has one SMS channel.
6. Text the number, redeem the code, text again.

Things that block SMS before it reaches the platform:

- **Toll-free numbers** (800, 833, 844, 855, 866, 877, 888) only receive texts
  from US and Canadian phones, and replies to US phones fail (error 30032)
  until Twilio's **Toll-Free Verification** is approved.
- **Local US numbers** need A2P 10DLC registration before carriers deliver
  replies to US phones. Texts from other countries to a US number are not
  guaranteed to arrive.
- **Geo permissions** (**Messaging → Settings → Geo permissions**) must allow
  the country of the phone the agent replies to.
- **Trial accounts** can only text verified numbers, and prefix every reply
  with "Sent from your Twilio trial account".
- Twilio answers `STOP`, `START` and `HELP` itself; the agent ignores them.

## Microsoft Teams

1. Register a bot in **Azure Bot Service** (or the Teams Developer Portal),
   single tenant. Create a client secret for the bot's Microsoft Entra app.
2. Create the credential with `appId`, `appPassword` (the client secret) and
   `tenantId`, the GUID Azure shows as "Directory (tenant) ID", not a domain name: a domain
   would silently stop every sender from linking by email.
3. Set the bot's **messaging endpoint** to `webhook_url`, and enable the
   Microsoft Teams channel on the bot.
4. Build a Teams app for the bot with `bots[0].scopes: ["personal"]`. An empty
   scopes list makes Teams say "This app is not available" and publishing fail.
   Publish it to the organization (a Teams admin approves it).
5. Connect the agent with `{"channel": "msteams", "credential_id": …}`.

Teams senders link automatically when their Teams email matches a user of the
organization; anyone else gets a pairing code.

## Telegram

1. Message **@BotFather**, `/newbot`, and copy the token (`123456:ABC-…`).
2. Create the credential with `botToken`. The webhook secret is generated.
3. Connect the agent with `{"channel": "telegram", "credential_id": …}`. The
   platform registers the webhook with Telegram itself once the channel is
   enabled, so there's nothing to paste.

## WhatsApp (Meta Cloud API)

1. Create a Meta app with the **WhatsApp** product and a **system user access
   token** with WhatsApp permissions.
2. Create the credential with `businessAccountId` (digits), `accessToken`,
   `appSecret` (32 hex characters, Basic settings), and optionally
   `reengagementTemplate` + `templateLanguage` (default `en_US`). The
   `verifyToken` is generated: read it back with `?unmask=true`.
3. In the Meta app's WhatsApp **Configuration**, set the callback URL to
   `webhook_url` and the verify token to `verifyToken`, and subscribe to the
   `messages` field. Saving the credential subscribes the app to the business
   account.
4. Connect each agent with `{"channel": "whatsapp", "credential_id": …, "address": "<phone number id>"}`:
   the **phone number id** from WhatsApp → API Setup, not the phone number.

## When nothing arrives

Work outward from the platform:

1. `GET /v1/agents/{agent_id}/channels/{channel}`: `active` must be `true`. If
   not, `inactive_reason` says which switch to turn on.
2. `GET /v1/channels/credentials/{credential_id}`: `verified` must be `true`. If
   not, fix the value named in `verification_error` with a `PATCH`.
3. The provider's console:
   - Twilio **Monitor → Logs → Messaging / Errors**. No inbound message listed
     means it never reached Twilio (toll-free or country limits, or the webhook
     isn't on that number). Error **11200** means the webhook didn't answer
     `200`; with a `403`, the URL in Twilio isn't exactly `webhook_url`.
   - Slack: the Request URL must show **Verified** and `message.im` must be
     subscribed.
   - Teams: the bot's messaging endpoint must be `webhook_url`.
4. The pairing code never arrived but the message reached the platform: the
   channel's `dm_policy` may be `allowlist` (no codes are sent), or the sender
   already redeemed a code and is linked.
