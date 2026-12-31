---
name: iblai-api-agent-mcp
description: MCP connectors for ibl.ai agents, end to end — register MCP servers (featured cross-organization sharing, enable/disable, OAuth service linkage), manage credential connections with the auth_type × scope matrix (org / agent / per-user), wire servers onto an agent, run the OAuth connected-service lifecycle, handle per-user in-chat OAuth (the oauth_required / oauth_connection_resolved chat events), set how a server signs in for one agent (mentor-auth-scope), make a server mandatory or let users turn it off for themselves or for one chat (user_can_disable, preference, session-preference), store the organization's own OAuth app for a server (credentials, with client id, secret, redirect URI and scopes) when oauth-find cannot register one, read the MCP directory (registry), verify a server, and debug MCP auth failures (401s, missing OAuth prompts, agents ignoring servers). Use when wiring an agent to MCP servers, letting users switch connectors per chat, or designing/troubleshooting MCP auth.
metadata:
  kind: api
---

# iblai-api-agent-mcp

Configure external MCP tool access for agents. The platform models MCP with
three objects, and a working integration always requires all three:

1. **MCP server** — metadata for the external MCP endpoint (name, URL,
   transport, `auth_type`, `auth_scope`).
2. **MCP server connection** — the credential binding (a static token, or a
   reference to an OAuth connected service), at `platform`, `mentor` (agent),
   or `user` scope.
3. **Agent wiring** — the agent must have the `mcp` tool (MCP's on/off for
   the agent; it has no `capability_*` flag) AND the server id in `mcp_servers`.

A missing step 3 is the most common failure mode: server and connection exist
but the agent never calls them. Always finish by re-reading the agent's
settings.

Three smaller records hang off a server: the **per-agent sign-in scope**
(`mentor-auth-scope/`), the **user's choices** (`preference/`,
`session-preference/`; refused when `user_can_disable` is false), and the
**organization's own OAuth app** (`credentials/`).

## Auth & conventions

- **Base URL:** `https://api.iblai.app/dm` — the **`/dm` prefix is
  required**. MCP endpoints live under
  `/api/ai-mentor/orgs/{org}/users/{username}/...` and OAuth connector
  endpoints under `/api/ai-account/...`, appended to it. (`…` in the endpoint
  lists below abbreviates `https://api.iblai.app/dm/api/ai-mentor/orgs/{org}`.)
- The backend also accepts an `agent`-spelled twin of every agent route
  (`/api/ai-agent/...`, `agents/` for `mentors/`); `mentor` is canonical here.
- **Header:** `Authorization: Api-Token $IBLAI_API_KEY` on every request.
- **Path vars:** `{org}` = `$IBLAI_ORG`, `{username}` = `$IBLAI_USERNAME`,
  `{mentor}` = the agent's unique id (UUID, e.g.
  `d17dc729-60fd-4363-81a0-f67d9318b03e`).
- **On the wire the agent noun is `mentor`**: body fields (`mentor`,
  `mentor_unique_id`) and the scope enum value `mentor` refer to an agent.
- DELETE / destructive calls: confirm with the user first. Never echo
  credentials or tokens into chat or files.
- Not connected yet? Run **`/iblai-api-login`** first to populate
  `IBLAI_ORG`, `IBLAI_USERNAME`, and `IBLAI_API_KEY`.

## Choosing the auth pattern

The `auth_type` × `auth_scope` decision on the **server** drives everything
downstream. `auth_type` = *how* credentials go on the wire (`none | token |
oauth2`). `auth_scope` = *whose* credentials are used (`platform | mentor |
user`). They are orthogonal.

| Pattern | Server fields | Connection setup | End user prompted? |
|---|---|---|---|
| No auth | `auth_type=none` | connection with no credentials | No |
| Shared key for the whole org | `auth_type=token`, `auth_scope=platform` | one platform-scoped connection holding the key | No |
| Per-agent key | `auth_type=token`, `auth_scope=mentor` | one `mentor`-scoped connection per agent | No |
| Pre-provisioned per-user | `auth_scope=user` | admin creates user-scoped connections up front | No |
| **In-chat API key** (each user adds their own key) | `auth_type=token` **and** `auth_scope=user` | none up front; each user saves their own user-scoped connection, from the server list or when chat asks | **Yes** |
| **In-chat OAuth** (each user connects their own account) | `auth_type=oauth2` **and** `auth_scope=user` | none up front — created automatically when the user completes OAuth mid-chat | **Yes** |

Facts to keep straight:

- `auth_type="oauth2"` + `auth_scope="user"` is the **only** combination that
  triggers the in-chat OAuth prompt; `oauth2` alone is not enough.
- `auth_type="token"` + `auth_scope="user"` triggers the in-chat API key
  prompt (`token_required`). The server's own key is **not** used at `user`
  scope, so until a user saves a key the server has no tools for them.
- Any `oauth2` connection (at any scope) **requires** a `connected_service`
  id — an existing OAuth grant (see the connected-service lifecycle below).
- In-chat OAuth servers must also link an `oauth_service` (an OAuth service
  record id) on the server.

## Runtime credential resolution

When an agent invokes an MCP server, credentials resolve in this order —
first match wins:

1. User-scoped connection for (server, user)
2. Agent-scoped (`mentor`) connection for (server, agent)
3. Platform-scoped connection for (server, org)
4. Featured-server global fallback
5. No connection → the server is left out of the turn and named in a
   `warning` (`reason: "no_credentials"`) — **or** an in-chat prompt fires
   if the effective scope is `user`: OAuth for `auth_type="oauth2"`, API key
   for `auth_type="token"`

At `user` scope only step 1 applies, and at `mentor` scope steps 1 and 2:
the wider connections and the server's own credentials are not used. Each
server row reports the outcome for the caller as `auth_status` (see Reads).

OAuth-backed connections auto-refresh access tokens server-side.

## OAuth connected services (lifecycle)

Terminology: an **OAuth provider** is the vendor (`google`); an **OAuth
service** is one surface of it (`drive`); a **connected service** is a
user's token grant for one service — unique on (user, provider, org, service).

Prerequisite: the org must have a credential named `auth_{provider}`
(containing `client_id`, `client_secret`, `redirect_uri`) in the credential
store before any flow can start — `400 "No credentials found"` on the start
call means it is missing (install it via the integration-credential
endpoints, see `/iblai-api-integration`).

Flow: **discover** enabled services → **start** (returns an `auth_url`; open
it in a new tab — providers block iframes; the flow's state entry expires
after **1 hour**) → the vendor redirects the user's browser to the
**callback**, which exchanges the code and returns the connected service →
use its `id` as `connected_service` on an MCP connection. If a grant already
existed for the same (user, provider, org, service), it is updated in place.

## Reads

- **GET** `…/users/{username}/mcp-servers/?mentor_unique_id={mentor}&include_global=true&is_featured={true|false}&is_enabled=true&registry={true|false}&auth_type={none|token|oauth2}&auth_scope={platform|mentor|user}&search={q}&transport={…}&session_id={chat}&page={n}&page_size=12`
  — list MCP servers (paged). Without params: every server the caller may
  see; `mentor_unique_id` alone: that agent's own servers; with
  `include_global=true`: the organization-wide ones too (the OS lists a tab
  that way, `is_featured=true` for Featured, `false` for Directory).
  `is_enabled`, `registry`, `auth_type`, `auth_scope`, `search` and
  `transport` narrow it. Each row carries `is_enabled`, `user_can_disable`,
  `user_enabled` (whether chat uses it for the caller; with `session_id`,
  after that chat's choice), `mentor_auth_scope` (only with
  `mentor_unique_id`), `effective_auth_scope` (on every row; the server's
  own scope when no agent is in context), `oauth_service_data`, and `registry`
  (the MCP directory entry a global server comes from, `null` otherwise;
  `registry.source == "registry"` marks one the organization cannot edit).

  **Auth state, for the caller** (on every row here, on the detail read, and
  on the `mcp_servers` rows inside agent list, detail and settings
  responses), decided the way chat resolves credentials:

  | Field | Values |
  |---|---|
  | `auth_status` | `not_required` (no auth), `connected`, `missing_user_auth` (the caller must connect), `missing_shared_auth` (an admin must set the shared credentials), `expired` (an OAuth grant that can no longer refresh) |
  | `is_authenticated` | `true` for `not_required` and `connected` |
  | `requires_user_input` | `"oauth"` or `"token"` when the caller supplies the credentials themselves (effective scope `user`), else `null`. Set whatever the status, so a connected user can still be offered *Replace* |

  Use `requires_user_input` to pick the call to action: `"token"` → a key
  form that POSTs a user-scoped connection, `"oauth"` → the sign-in flow,
  `null` with `missing_shared_auth` → "ask an admin".

  **An agent's servers first:** with `mentor_unique_id` or `mentor_id`, the
  servers that agent has enabled come first (then the usual order) and each
  row carries `is_mentor_enabled`. Without an agent the order is unchanged
  and the field is absent. The auth state and `mcp_server_connections` then
  follow that agent's scope override.
- **GET** `…/users/{username}/mcp-server-connections/` — list connections:
  scope, `is_active`, `server_name`, `platform_key`, the owning `user`
  (username) with `user_email` and `user_full_name`, masked `credentials`
  (e.g. `sup****key`), masked `extra_headers`, `connected_service_summary`
  (`{id, provider, service, user, platform_key}`). A server row likewise
  carries `owner` (username) plus `owner_email` and `owner_full_name`; all six
  are read-only and `null` when the row has no user.
- **GET** `…/users/{username}/mentors/{mentor}/settings/` — the agent's tools
  as `mentor_tools[]` (MCP is on when one has `slug: "mcp"`), `mcp_servers`
  (serialized server objects), and `can_use_tools`.
- **GET** `…/users/{username}/mcp-servers/{id}/mentor-auth-scope/?mentor={mentor}`
  — the agent's override `auth_scope` (`null` when unset), `server_auth_scope`, `effective_auth_scope`.
- **GET** `…/users/{username}/mcp-servers/{id}/preference/` — the caller's
  lasting choice: `is_enabled` (`null` = never chosen), `user_can_disable`, `effective_is_enabled`.
- **GET** `…/users/{username}/mcp-servers/{id}/session-preference/?session_id={chat}`
  — the caller's choice for one chat: `is_enabled`, `user_is_enabled` (the
  lasting choice), `user_can_disable`, `effective_is_enabled`.
- **GET** `…/users/{username}/mcp-servers/{id}/credentials/` — the
  organization's own app or key for the server, masked. Organization
  admins or the Platform API Token only; others get 403 "MCP server
  credentials are limited to platform admins." (the same on `PUT`,
  `DELETE` and `verify/`):
  `configured`, `shared_client_allowed` (a client shared by ibl.ai already
  signs users in), `source` (`dcr | manual | legacy_backfill`), `client_id`,
  `client_secret` (masked; `""` public), `redirect_uri`, `scopes`,
  `token_endpoint_auth_method`, `authorization_params`, `token_params`,
  `authorization_url` / `token_url` (`""` = discovered); for a token
  server `api_key` (masked), `authorization_scheme`, `header_name`.
- **GET** `https://api.iblai.app/dm/api/ai-account/orgs/{org}/oauth-services/`
  — enabled OAuth services: `id`, `oauth_provider`, `name`, `display_name`,
  `description`, `scope`, `image`, `created_at`, `updated_at`.
- **GET** `https://api.iblai.app/dm/api/ai-account/orgs/{org}/oauth-services/{service_name}/scopes/`
  — the scopes a service requests.
- **GET** `https://api.iblai.app/dm/api/ai-account/connected-services/orgs/{org}/users/{username}/`
  — the user's connected services (token grants).
- **GET** `https://api.iblai.app/dm/api/ai-account/connected-services/orgs/{org}/users/{username}/{provider}/{service}/`
  — start an OAuth flow; returns `{ "auth_url": "..." }`. The state entry it
  primes expires after 1 hour.
- **GET** `https://api.iblai.app/dm/api/ai-account/connected-services/callback/?code=...&state=...`
  — the OAuth callback. Hit by the user's browser after provider consent —
  relay the vendor's query params unmodified (never decode or alter `state`);
  do not call it directly with fabricated values. Success returns the
  connected service (`id`, `provider`, `service`, `expires_at`, `scope`
  (raw scope string), `scope_names` (canonical ids, e.g. `["drive"]`),
  `scopes` (full scope strings), `token_type`, `service_info`
  (`{id, name, display_name, logo}`), `username`, `user_email`,
  `user_full_name`) — the same `ConnectedServiceSerializer` the
  connected-services list read returns.

## Writes

### MCP servers

- **POST** `…/users/{username}/mcp-servers/` — register a server (JSON, or
  `multipart/form-data` with `image`):
  ```json
  {
    "name": "Google Drive MCP",
    "url": "https://drive-mcp.example.com",
    "transport": "sse|streamable_http",
    "auth_type": "none|token|oauth2",
    "auth_scope": "platform|mentor|user",
    "description": "string",
    "mentor": "uuid|null",
    "credentials": "string",
    "extra_headers": { "x-custom": "value" },
    "oauth_service": "number|null",
    "is_enabled": true,
    "user_can_disable": true,
    "is_featured": false,
    "clean_output": true,
    "image": "File"
  }
  ```
  - `name`, `url`, `transport`, `auth_type` are required; `auth_scope`
    defaults to `platform`. `transport` accepts `sse` and `streamable_http`
    only: `websocket`, still offered in the SDK's MCP connector dialog,
    answers 400.
  - Server-level `credentials` must be the **full authorization value**
    (`<scheme> <credentials>`); it takes priority over `extra_headers`.
  - `is_featured=true` makes the server available to **other orgs** to
    create their own connections against (multi-organization sharing); the owning
    org keeps control of the metadata.
  - `is_enabled=false` is a hard off-switch — disabled servers are skipped
    at runtime, whatever an agent or user chose.
  - `user_can_disable` (default true) lets users turn the server off for
    themselves or for one chat (the preference endpoints below). `false`
    makes it mandatory wherever it is enabled: the chat shows a locked
    switch and the preference writes are refused.
  - `oauth_service` links the OAuth service and is required for in-chat
    OAuth servers.
  - `clean_output` (default true) strips HTML from server responses;
    disable it for documentation servers whose formatting must survive.
  - Capture the returned `id` — the connection and the agent wiring both
    need it.
- **PATCH | PUT** `…/users/{username}/mcp-servers/{id}/` — edit a server (e.g. flip an
  existing server to in-chat OAuth with
  `{"auth_scope": "user", "auth_type": "oauth2", "oauth_service": 12}`).
- **DELETE** `…/users/{username}/mcp-servers/{id}/` — delete a server. Destructive — confirm
  with the user first. Featured servers of other organizations and
  directory servers (`registry` set) are not the caller's to edit or
  delete (`PATCH` / `DELETE` answer 404, `user_can_disable` included — only
  the owning organization can make one mandatory); their per-agent sign-in
  scope (below) is the one thing another organization sets.

### Per-agent sign-in scope

- **PUT** `…/users/{username}/mcp-servers/{id}/mentor-auth-scope/` — one
  agent's override of the server's `auth_scope`. Organization admins (or
  the Platform API Token) only: anyone else gets 403 "A mentor's MCP
  connection mode is set by platform admins."; 404 "This mentor does not
  use this MCP server." until the server is in the agent's `mcp_servers`:
  ```json
  { "mentor": "<agent unique id>", "auth_scope": "mentor" }
  ```
  `auth_scope: null` restores the server's own. Returns `auth_scope`,
  `server_auth_scope`, `effective_auth_scope` (the list read reports them
  with `mentor_unique_id`). An override to `mentor` or `platform` needs a
  connection at that scope before the server works for the agent.

### User and per-chat preferences

A user's own on/off for a server. `user_can_disable: false` forces the
server on and makes both writes fail; the chat's choice wins over the
lasting one.

- **PUT** `…/users/{username}/mcp-servers/{id}/preference/` —
  `{ "is_enabled": false }`: the caller's lasting choice (same fields back).
- **PUT** `…/users/{username}/mcp-servers/{id}/session-preference/` —
  `{ "session_id": "<chat session>", "is_enabled": false }`: for one chat
  only, applied from the next message (same fields back as its GET). The
  chat composer's MCP panel writes this.

For one chat turn: `is_enabled` → the agent's `mcp_servers` → the user's
lasting choice → the chat's choice (`null` falls through).

### The organization's own OAuth app (`credentials/`)

When a service neither registers a sign-in app by itself nor is covered by
the client ibl.ai shares (`oauth-find` fails at `client_registration` or
`authorization_server_metadata`), or the organization already has an app
(`tenant_client_configured`), store the organization's own app:

- **PUT** `…/users/{username}/mcp-servers/{id}/credentials/` (OAuth server):
  `{ "client_id", "client_secret", "redirect_uri", "scopes": [...],
  "token_endpoint_auth_method", "authorization_params": {}, "token_params": {},
  "authorization_url", "token_url" }`. `client_id` and `redirect_uri` are
  required; `client_secret` is required on the first save, omitted to keep
  the stored one, `""` for a public client. `token_endpoint_auth_method`:
  `client_secret_post` (default) | `client_secret_basic` | `none`. The two
  URLs only for a server that publishes no sign-in settings (both or
  neither; `""` returns to the discovered ones). `redirect_uri` is the page
  the app returns users to, registered word for word at the service. Token
  server: `{ "api_key", "authorization_scheme", "header_name" }`.
- **DELETE** `…/users/{username}/mcp-servers/{id}/credentials/` — remove
  the app; everyone who signed in through it signs in again. Destructive —
  confirm with the user first.

### Finding a service's sign-in settings (`oauth-find`)

- **POST** `…/users/{username}/mcp-servers/oauth-find/` —
  `{ "url": "https://api.example.com/mcp", "name": "Example", "callback_url": "https://app.example.com/google-oauth-callback/" }`
  discovers the server's OAuth settings, registers a client where the
  service allows it, and returns (or reuses) the OAuth service record
  (`id`, `oauth_provider`, `name`, `display_name`, …) for the server's
  `oauth_service`. With `client_id` (then `callback_url` is required too;
  `client_secret`, `""` public; optional `scopes`,
  `token_endpoint_auth_method`, and both `https://` URLs only when the
  server publishes none) it uses and stores the organization's own app
  instead. A `400` carries `error` and a `diagnostic`: `succeeded`,
  `failed_step` (`mcp_server_url` | `authorization_server_metadata` |
  `client_registration` | `provider_name_conflict` |
  `tenant_client_configured` | `manual_client` | `internal_error`),
  `hint`, `timed_out`, `discovered` (endpoints, `scopes_supported`, auth
  methods) and `attempts[]`; `manual_client` means the app sent was refused
  (`hint` names the field).

### Verify a server

- **POST** `…/users/{username}/mcp-servers/{id}/verify/` — checks the
  organization's setup without writing credentials: the discovery
  diagnostic, an authorize-URL preview and the server's `tools/list`; the
  caller's expired OAuth token is refreshed, as chat would.

### MCP server connections

- **POST** `…/users/{username}/mcp-server-connections/` — create a
  connection. Common fields: `server` (id, required), `scope`
  (`platform|mentor|user`, default `user`), `auth_type` (`none|token|oauth2`),
  `credentials`, `authorization_scheme`, `extra_headers`,
  `connected_service` (id), `mentor` (agent unique id).

  **Platform scope (token):**
  ```json
  { "server": 9, "scope": "platform", "auth_type": "token",
    "credentials": "super-secret-api-key", "authorization_scheme": "Bearer",
    "extra_headers": { "x-mcp-client": "agent-ui" } }
  ```
  **Mentor (agent) scope (token):** add `"mentor": "<agent unique id>"` and
  `"scope": "mentor"` — different agents can present different credentials
  to the same server (e.g. read/write vs read-only keys).

  **User scope (OAuth2)** — finalizes an OAuth connection after the
  connected-service flow:
  ```json
  { "server": 9, "scope": "user", "auth_type": "oauth2", "connected_service": 77 }
  ```

  Validation rules the API enforces (per-field error messages):
  - `platform` and `user` are **read-only**: the org comes from the request
    context (`"Connections must be created for the current platform
    context."` when they clash) and the user from the caller — do not send
    them in the body.
  - `scope=platform` — `mentor` is forbidden; the connection's org must
    match the server's org **unless the server is featured**.
  - `scope=mentor` — `mentor` is required and must belong to the same org
    as the connection.
  - `scope=user` — `mentor` is forbidden; requires the calling user or a
    `connected_service`.
  - `auth_type=oauth2` — always requires `connected_service`
    (`"OAuth2 connections require a connected service."`), at every scope,
    and the connected service must belong to the same org.
  - `auth_type=token` — requires `credentials`
    (`"Token based connections must include credentials."`).
  - A **user-scoped token** is checked as it is saved: the platform lists
    the server's tools once with it, and a key the server refuses (401/403)
    is a `400` on `credentials` (`"<server> refused this token (HTTP 401).
    Check the token and try again."`). A server that cannot be reached does
    not block the save.

  **Who may write:** any member may create, replace (`PUT`/`PATCH`) and
  delete their **own** `user`-scoped connection; that is how a user adds or
  rotates their API key. `mentor`- and `platform`-scoped connections, and
  changing a connection's scope, need an administrator.

  **User scope (API key)** — a user's own key for a `token` server:
  ```json
  { "server": 9, "scope": "user", "auth_type": "token",
    "credentials": "my-api-key", "authorization_scheme": "Bearer" }
  ```

  Credential handling:
  - `authorization_scheme` becomes the header prefix
    (`Authorization: Bearer <credentials>`); omit it to send the raw value.
  - `extra_headers` is merged into every outbound request; explicit
    credentials override clashing headers.
  - `credentials` and `extra_headers` are **masked on read** — when
    PATCHing, only send `credentials` if actually rotating the secret;
    never send a masked value back.
- **PATCH** `…/users/{username}/mcp-server-connections/{id}/` — update; prefer
  `{"is_active": false}` over DELETE if the credential may return.
- **DELETE** `…/users/{username}/mcp-server-connections/{id}/` — delete a connection.
  Destructive — confirm with the user first.

### Agent wiring

- **PUT** `…/users/{username}/mentors/{mentor}/settings/` (JSON; there is no
  PATCH) — turn MCP on or off for the agent and attach connectors:
  ```json
  { "tool_slugs": ["web-search", "mcp"], "mcp_servers": [3, 9],
    "can_use_tools": true }
  ```
  MCP is on while `mcp` is in the agent's tools; a list without it turns MCP
  off and leaves `mcp_servers` attached. **Both lists are replaced, not
  merged:** omitting a field leaves it untouched, and `[]` clears it (JSON
  only: multipart drops an empty list). `tool_slugs` also sets every
  tool-backed capability, so `{"tool_slugs": ["mcp"]}` strips every other tool
  and turns those capabilities off. **GET** the settings first and build both
  lists from that read (slugs from `mentor_tools`, ids from `mcp_servers`).
  Send `can_use_tools: true` only when the agent has it `false`, never
  `false` (it clears every tool). `400 MCP is not supported with the model
  <llm>`: the agent's model cannot run MCP. More in `/iblai-api-agent-tool`.

### OAuth connected services

- **DELETE** `https://api.iblai.app/dm/api/ai-account/connected-services/orgs/{org}/users/{username}/{id}/`
  — revoke a user's OAuth grant / disconnect the service (`204`).
  Destructive — confirm with the user first.

## In-chat OAuth (per-user consent at chat time)

For servers with `auth_type="oauth2"` + `auth_scope="user"`, the platform
prompts each user inside the chat stream the first time the agent needs the
tool. Events arrive as JSON on the **existing** chat WebSocket/SSE
connection — parse and switch on `type`; never close or refresh the
connection while waiting, resolution arrives on the same socket.

**Trigger conditions** (all must hold): server `auth_type="oauth2"`,
effective scope `user`, no valid connection for the current user + server,
an authenticated (non-anonymous) chat user. **Setup before any prompt can
fire:** the OAuth provider and service records exist (or `oauth-find`
created them), the server is `is_enabled=true` with a linked
`oauth_service`, and it is attached to the agent (`tool_slugs` +
`mcp_servers`).

**Handshake:** the user sends a message → the backend fails to resolve a
user connection → it emits `oauth_required` (with `auth_url`) and polls
every 10s → the client opens `auth_url`; the user consents; the **backend**
callback creates the connected service + connection automatically (the
client does not process the callback) → the backend emits
`oauth_connection_resolved` and resumes the turn. After 300s without a
sign-in it emits `oauth_authentication_timeout` and the turn ends. A user
who finishes OAuth *after* the timeout succeeds automatically on their
**next message**, so offer a retry.

**Event reference:**

| Event `type` | Key fields | Client action |
|---|---|---|
| `oauth_required` | `server_id`, `server_name`, `auth_url`, `message` | The turn **pauses** (up to 300s; polled every 10s). Show a card keyed by `server_id`: *Sign in* opens `auth_url` (the backend creates the connection itself), and *Skip in this conversation* (not for mandatory servers) sets the session preference off. |
| `oauth_connection_resolved` | `server_id`, `server_name`, `message` | Dismiss the card; the reply follows. |
| `oauth_authentication_timeout` | `message`, `status_code: 401` | The turn ends. Offer *Sign in* and *Retry*; a late sign-in works on the next message. |
| `mcp_tools_retrieved` | `session_id`, `mentor_id` | Informational: the tools loaded. |
| `warning` | `message`, `code: 503`, `servers` (`name`, `reason`, `actor`, `message` per skipped server), optional `developer_error` | One server failed to connect, authorize or list its tools within 15s, or has no credentials to send (`reason: "no_credentials"`; `actor` is `user` when the caller can connect it themselves, `tenant_admin` otherwise). It is **skipped alone**, and `message` names it; the others still work. Show `message`, and only log `developer_error`. |
| *(no `type`)* `{error, status_code: 400}` | | The turn ends. `Could not build OAuth URL…` means the server isn't set up (offer *turn off for this conversation*). A connection with no connected service means reconnect. |

Fuller per-frame notes: [`references/in-chat-events.md`](references/in-chat-events.md).

## In-chat API key (per-user key at chat time)

For servers with `auth_type="token"` and effective scope `user`, chat asks a
signed-in user who has no key of their own, on the same socket:

1. The backend emits `token_required` and polls every 10s (up to 300s).
2. The client shows a key form and saves it with **POST**
   `…/mcp-server-connections/` (`scope: "user"`, `auth_type: "token"`). The
   key never goes over the chat socket. A `400` on `credentials` means the
   server refused the key: show the message and keep the form open.
3. The backend emits `token_connection_resolved` and the turn continues with
   the server's tools.

A key not added in time ends the turn with `oauth_authentication_timeout`
(the same frame OAuth uses); a key saved later works on the next message.
If the server refuses a saved key during a turn, `token_required` is sent
once more with `reason` set; **PATCH** the user's connection with the new
`credentials`. Skipping that prompt leaves the server out of the turn, named
in a `warning`.

| Event `type` | Key fields | Client action |
|---|---|---|
| `token_required` | `server_id`, `server_name`, `authorization_scheme` (suggested, `Bearer`), `message`, optional `reason` (e.g. `token_invalid` when a saved key was refused) | The turn **pauses**. Show a key form keyed by `server_id`; save through the connections API (POST, or PATCH when `reason` is set). |
| `token_connection_resolved` | `server_id`, `server_name`, `message` | Dismiss the form; the reply follows. |

Runs with nobody to prompt (scheduled agents, workflows, evaluations,
channel conversations) are not asked: the server is skipped and named in
the `warning` with `reason: "no_credentials"`.

## Example

Register a platform-token server, bind the shared key, and enable it on an
agent (settings read-merge-write elided):

```bash
BASE="https://api.iblai.app/dm/api/ai-mentor/orgs/$IBLAI_ORG/users/$IBLAI_USERNAME"
AUTH="Authorization: Api-Token $IBLAI_API_KEY"

curl -s -X POST "$BASE/mcp-servers/" -H "$AUTH" -H "Content-Type: application/json" \
  -d '{"name":"Workflow MCP","url":"https://wf.example.com/mcp","transport":"streamable_http",
       "auth_type":"token","auth_scope":"platform","is_enabled":true}'
# → capture "id": 9

curl -s -X POST "$BASE/mcp-server-connections/" -H "$AUTH" -H "Content-Type: application/json" \
  -d "{\"server\":9,\"scope\":\"platform\",\"auth_type\":\"token\",
       \"credentials\":\"$MCP_KEY\",\"authorization_scheme\":\"Bearer\"}"
```

## Notes

- **Troubleshooting quick map:**
  - `400 OAuth2 connections require a connected service.` — complete the
    connected-service flow first; pass the resulting id.
  - `400` cross-org server on a platform connection — use a server owned by
    this org, or mark the source server `is_featured=true`.
  - `400 No credentials found` on OAuth start — install the
    `auth_{provider}` credential (client_id, client_secret, redirect_uri).
  - Agent never calls the server — `mcp` missing from `mentor_tools` or
    the server id missing from `mcp_servers`; these lists are replaced, not
    merged, so a careless settings write (or `can_use_tools: false`) may have
    stripped them.
  - A `token` server at `user` scope has no tools — the server's own key is
    not used at `user` scope; each user saves their own (`auth_status` is
    `missing_user_auth` until they do).
  - No OAuth prompt on a per-user server — needs **both**
    `auth_scope="user"` and `auth_type="oauth2"`, plus a linked
    `oauth_service`, plus an authenticated (non-anonymous) chat session.
  - Prompt fires every message even after auth — the connected service
    belongs to a different user or org than the chat user.
  - Connection unexpectedly falls back to platform creds — check the user
    connection's `is_active` and that the connected service's user matches
    the chat user.
  - Callback `Invalid state` — the round-trip spanned browser contexts or
    the 1-hour window; redo it in one session. `Could not exchange auth
    token` — the provider rejected the code; check the redirect URI.
  - Tool call fails silently — a `warning` (503) frame was ignored; surface
    it; `verify/` shows what the platform sees.
  - `preference/` or `session-preference/` refused — the server has
    `user_can_disable: false` (fixed by the platform for some featured and
    directory servers).
  - A directory or another organization's featured server refuses
    `PATCH` / `DELETE` — not the caller's record; set `mentor-auth-scope/`
    for the agent instead.
  - `oauth-find` fails at `client_registration` or
    `authorization_server_metadata` — store the organization's own app
    (`credentials/`, or resend `oauth-find` with `client_id`).
  - A `mentor`- or `platform`-scope sign-in never prompts in chat — an
    administrator makes that connection up front; only `user` scope asks
    each person.
- **Scope enum is `platform | mentor | user`** on both `MCPServer.auth_scope`
  and connection `scope` — `mentor` means agent-wide, `platform` means
  org-wide. (There is no `agent` or `tenant` value on the wire.)
- The chat events above ride the runtime chat connection (see
  `/iblai-api-agent-chat` for wiring live chat); everything else in this
  skill is plain REST.

## Reference material

The endpoint and event facts stay above; `references/` adds:

- [`references/concepts.md`](references/concepts.md) — the backend model and
  design "why": runtime resolution, OAuth state and tokens, validation, access.
- [`references/integration.md`](references/integration.md) — client notes for
  the setup forms: fields per `auth_type` and scope, the connected-service
  picker, per-field errors, the browser OAuth start/callback.
- [`references/in-chat-events.md`](references/in-chat-events.md) — per-frame
  event fields, the three `error` variants and client gotchas.
- ibl.ai's own MCP servers (`@iblai/mcp`, the hosted `iblai-agent-chat`) are
  not ones this skill wires: [docs/mcp-servers.md](https://raw.githubusercontent.com/iblai/vibe/refs/heads/main/docs/mcp-servers.md).
