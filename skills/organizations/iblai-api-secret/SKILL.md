---
name: iblai-api-secret
description: Store, rotate and read back an organization's secrets via the platform API — named values kept encrypted in the secrets vault, owned by the organization, by one agent, or by one user, optionally readable back with every read audited. Use when registering an API key or other secret for an organization or agent, giving an agent's virtual machine a key by name, rotating a key, or reading one back. For the environment variables that expose a secret to a virtual machine see /iblai-vibe-virtual-machine; for integration and LLM keys see /iblai-api-integration.
metadata:
  kind: api
---

# iblai-api-secret

The secrets vault: named values stored encrypted, registered once and used by
name. A secret has one of three scopes:

| `scope` | Belongs to | Who manages it by default |
|---|---|---|
| `platform` | the organization | org admins |
| `agent` | one agent (`agent_id`) | org admins and the agent's owner |
| `user` | the caller | the user alone, never anyone else, admins included |

No response carries a value except `GET /v1/secrets/{secret_id}/value`, and
only for a secret stored as `retrievable`. A secret reaches an agent's virtual
machine through an environment variable that points at it (`secret_id`, see
`/iblai-vibe-virtual-machine`).

## Auth & conventions

- **Base URL:** `https://api.iblai.app/dm/v1/secrets`
- **Header:** `Authorization: Api-Token $IBLAI_API_KEY` on every request.
- **`iblai-org`** header: the org key. Optional for a token that belongs to an
  organization (it must match the token's, else `403`); required for a service
  account (`400` without it).
- Run **`/iblai-api-login`** first to populate `IBLAI_ORG`, `IBLAI_USERNAME`
  and `IBLAI_API_KEY`.
- Deletes and rotations are destructive: confirm with the user first.

## Concepts

- **Write-only by default.** `retrievable` is `false` unless set at creation.
  A write-only secret can be used (by an environment variable) but its value
  is never returned. Turning `retrievable` on later requires a new `value` in
  the same request, so a value stored as write-only can never be read back.
- **Every value read is audited** as a `secret_value_read` event (who, when,
  which secret; never the value) in the organization's audit log. A read
  whose audit entry can't be saved is refused with `503`.
- **Permissions** (RBAC actions):
  - `Ibl.Mentor/Secrets/{list,action,read,write,delete}` on
    `/platforms/{pk}/secrets/` (organization secrets) and
    `/platforms/{pk}/mentors/{pk}/secrets/` (an agent's).
  - `Ibl.Mentor/SecretsUnmask/action` to read a value.
  - `Ibl.Mentor/UserSecrets/*` and `Ibl.Mentor/UserSecretsUnmask/action` on
    `/platforms/{pk}/user-secrets/`: every member holds these, for their own
    secrets only.
  - Org admins hold everything through the organization root. An agent's
    owner manages every secret on that agent but reads back only the values
    they stored; any other value needs an explicit `SecretsUnmask` grant.
- **Unreadable is missing.** A secret the caller can't read is `404`, as if it
  didn't exist; one they can read but not change is `403`. Another user's
  secret is always `404`.

## Reads

- **GET** `https://api.iblai.app/dm/v1/secrets` — list one scope's secrets,
  newest first, with the stock page envelope
  `{ count, next_page, previous_page, results }`.
  - `scope` — `platform` (default), `agent` or `user`.
  - `agent_id` — the agent's `unique_id`; required with `scope=agent`. An
    agent the caller can't list is `404`.
  - `search` — matches name or description.
  - `page`, `page_size`.
  - `date_filter` — `today`, `7d`, `30d`, `90d`, `all_time`, or `custom` with
    `start_date` + `end_date` (`YYYY-MM-DD`), on the creation date.
    `start_date` + `end_date` alone also apply.
- **GET** `https://api.iblai.app/dm/v1/secrets/{secret_id}` — one secret:

  ```json
  {
    "id": 5,
    "name": "acme",
    "description": "Acme API key",
    "scope": "platform",
    "agent_id": null,
    "retrievable": false,
    "environment_variables": ["ACME_API_KEY"],
    "created_by": "admin@example.com",
    "value_changed_at": "2026-12-07T09:32:52Z",
    "created_at": "2026-12-07T09:30:11Z",
    "updated_at": "2026-12-07T09:32:52Z"
  }
  ```

  `environment_variables` lists the virtual machine variables that take their
  value from this secret.
- **GET** `https://api.iblai.app/dm/v1/secrets/{secret_id}/value` — the value,
  `{ "id": 5, "value": "…" }`, with `Cache-Control: no-store`. Needs read
  access plus the unmask action, and a `retrievable` secret. Write-only or no
  unmask action → `403`; audit unavailable → `503`. Treat the value as a
  credential: never log it or show it beyond what the user asked for.

## Writes

- **POST** `https://api.iblai.app/dm/v1/secrets` — create; `201` with the
  read shape (no value):

  ```json
  {
    "name": "acme (required, unique within its scope, ≤ 255 characters)",
    "value": "the secret (required)",
    "description": "optional",
    "retrievable": false,
    "scope": "platform | agent | user (default platform)",
    "agent_id": "the agent's unique_id, with scope=agent"
  }
  ```

  A name already used in the same scope → `400`. A service account can't
  create a `user` secret (`400`).
- **PATCH** `https://api.iblai.app/dm/v1/secrets/{secret_id}` — change any of
  `name`, `description`, `value` (rotate), `retrievable`. Send only what
  changes. Confirm a rotation with the user first: environment variables using
  the secret send the new value from the next virtual machine on.
- **DELETE** `https://api.iblai.app/dm/v1/secrets/{secret_id}` — `204`.
  Confirm with the user first. While environment variables still use it →
  `409` with `{ "detail": "…", "environment_variables": ["ACME_API_KEY"] }`;
  point them elsewhere or delete them first.

### Use a secret in an agent's virtual machine

Create an environment variable that takes its value from the secret, then turn
it on for the agent (`/iblai-vibe-agent-virtual-machine`):

- **POST** `https://api.iblai.app/dm/api/ai-account/orgs/{org}/virtual-machine-secret/`
  with `{ "name": "Acme", "env_var": "ACME_API_KEY", "allow_hosts": ["api.acme.com:443"], "secret_id": 5 }`.
  `secret_id` replaces `value` and `source_credential_id` (exactly one of the
  three). The secret must be the organization's or an agent's, readable by the
  caller, and at least 8 characters; otherwise `400`. A `user` secret can't
  back an environment variable.
- An agent's secret can only back a variable turned on for that agent; the
  agent settings call refuses any other agent with `400`.

## Example

```bash
# Store a write-only key, then expose it to agents' virtual machines as ACME_API_KEY.
SECRET_ID=$(curl -sS -X POST "$API/dm/v1/secrets" \
  -H "Authorization: Api-Token $IBLAI_API_KEY" -H "Content-Type: application/json" \
  -d "{\"name\": \"acme\", \"value\": \"$ACME_KEY\", \"description\": \"Acme API key\"}" \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')

curl -sS -X POST "$API/dm/api/ai-account/orgs/$IBLAI_ORG/virtual-machine-secret/" \
  -H "Authorization: Api-Token $IBLAI_API_KEY" -H "Content-Type: application/json" \
  -d "{\"name\": \"Acme\", \"env_var\": \"ACME_API_KEY\", \"allow_hosts\": [\"api.acme.com:443\"], \"secret_id\": $SECRET_ID}"
```

## Notes

- **Read the value from the environment, not the command line.** Pass keys
  through variables (`$ACME_KEY`) so they stay out of shell history and logs.
- **A rotation needs no other change.** Environment variables resolve the
  secret when a virtual machine starts.
- **Scope is one organization.** Another organization's secret id is `404`.
- **Personal secrets** (`scope=user`) are stored, managed and readable by
  their owner, but can't back a virtual machine environment variable.
- **`403` on your own secrets** after an upgrade means the organization's
  member role hasn't been reseeded yet; an org admin can ask ibl.ai support.
- Integration and LLM keys keep their own endpoints (`/iblai-api-integration`).
