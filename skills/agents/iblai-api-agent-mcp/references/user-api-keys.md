# Per-user API keys and auth state (reference)

> Complements the parent `/iblai-api-agent-mcp` skill: what each server row
> says about the caller's credentials, how a user adds their own API key, and
> how chat asks for one.

## Auth state on a server row

Every MCP server row carries the **caller's** state: the server list and
detail reads, and the `mcp_servers` rows inside agent list, detail and
settings responses. It is decided the way chat resolves credentials, so it
follows an agent's scope override when an agent is in context.

| Field | Values |
|---|---|
| `auth_status` | `not_required` (no auth), `connected`, `missing_user_auth` (the caller must connect), `missing_shared_auth` (an admin must set the shared credentials), `expired` (an OAuth grant that can no longer refresh) |
| `is_authenticated` | `true` for `not_required` and `connected` |
| `requires_user_input` | `"oauth"` or `"token"` when the caller supplies the credentials themselves (effective scope `user`), else `null`. Set whatever the status, so a connected user can still be offered *Replace* |

Picking the call to action:

- `requires_user_input: "token"` → a key form that saves the user's own
  connection (below).
- `requires_user_input: "oauth"` → the sign-in flow.
- `null` with `missing_shared_auth` → only an administrator can fix it.

At `user` scope only the caller's own connection counts; at `mentor` scope
the caller's or the agent's. The wider connections and the server's own key
are not used, which is why a `token` server at `user` scope reports
`missing_user_auth` for everyone until each user saves a key.

## An agent's servers first

With `mentor_unique_id` (plus `include_global=true` to include the
organization's servers) or `mentor_id`, the servers that agent has enabled
come first, then the usual order, and each row carries `is_mentor_enabled`.
Without an agent the order is unchanged and the field is absent.

## A user's own API key

Any member may create, replace and delete their **own** `user`-scoped
connection. `mentor`- and `platform`-scoped connections, and changing a
connection's scope, need an administrator (`403`).

- **POST** `…/users/{username}/mcp-server-connections/`
  ```json
  { "server": 9, "scope": "user", "auth_type": "token",
    "credentials": "my-api-key", "authorization_scheme": "Bearer" }
  ```
- **PATCH** `…/users/{username}/mcp-server-connections/{id}/` with
  `{"credentials": "new-api-key"}` rotates it.
- **DELETE** `…/users/{username}/mcp-server-connections/{id}/` removes it.

The key is checked as it is saved: the platform lists the server's tools
once with it. A key the server refuses (401/403) is a `400` on `credentials`
(`"<server> refused this token (HTTP 401). Check the token and try again."`)
and nothing is stored. A server that cannot be reached does not block the
save. Reads return the key masked.

## In-chat key prompt

For a `token` server at effective scope `user`, a signed-in user with no key
is asked on the chat socket, **if the client opts in**: send
`"capabilities": ["mcp_token_prompt"]` in the chat payload (alongside any
others, such as `interrupts`). A client that does not is never made to wait:
the server is skipped and named in the `warning`.

1. The backend emits `token_required` and polls every 10s, up to 300s.
2. The client shows a key form and saves it with the POST above. The key
   never goes over the chat socket. On a `400`, show the message and keep
   the form open.
3. The backend emits `token_connection_resolved` and the turn continues with
   the server's tools.

```json
{"type": "token_required", "server_id": 9, "server_name": "Apify",
 "authorization_scheme": "Bearer",
 "message": "Add your API key for 'Apify' to use its tools."}
```

- A key not added in time ends the turn with `oauth_authentication_timeout`
  (the frame OAuth uses). A key saved later works on the next message.
- If the server refuses a saved key during a turn, `token_required` is sent
  once more with `reason` (e.g. `token_invalid`); PATCH the connection with
  the new key. Skipping that prompt leaves the server out of the turn, named
  in the `warning`.
- Runs with nobody to prompt (scheduled agents, workflows, evaluations,
  channel conversations, calls) and clients without the capability are not
  asked. The server is skipped and the
  `warning` names it with `reason: "no_credentials"` and `actor: "user"`
  (the caller can connect it) or `"tenant_admin"`.
