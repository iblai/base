# Client tools

Companion to `/iblai-api-agent-session`. A chat client can give the agent tools
that run **on the client** — `read_page`, `click`, `keyboard` in a browser
extension or desktop app. The agent decides when to call one; the client runs it
and returns the result; the agent continues. Auth is unchanged:
`Authorization: Api-Token $IBLAI_API_KEY`; where a path below has `{org}` or
`{user}`, they are `$IBLAI_ORG` and `$IBLAI_USERNAME`.

> **Availability.** Client tools need a platform release that has the
> `enable_client_tools` agent setting. On an earlier release the `client_tools`
> field is ignored and the result endpoint answers `404`.

## The round trip

1. **Turn the agent's flag on** (once, an admin):
   `PUT …/users/{user}/mentors/{mentor}/settings/` with `enable_client_tools=true`
   (`/iblai-api-agent-setting`). It is off by default. The organization's
   `ENABLE_CLIENT_TOOLS` configuration must also be on (the default).
2. **Send the tool definitions with the chat turn**, as `client_tools` on the
   same payload `/api/agent/chat/` and `/ws/chat/` already take.
3. **Watch the stream for `client_tool_call`.** The agent is now waiting.
4. **Run the tool and post its output** to `/v1/chat/tool-results`.
5. **Keep reading the stream.** The agent's reply continues on the same turn.

The result goes over HTTP, not back up the socket: the server does not read the
chat connection while a turn is running.

## `client_tools` on the chat turn

```json
{
  "session_id": "…",
  "prompt": "What is on my page?",
  "flow": { "name": "<agent unique_id>", "tenant": "<org key>" },
  "client_tools": [
    {
      "type": "function",
      "function": {
        "name": "read_page",
        "description": "Return the visible text of the user's current tab.",
        "parameters": {
          "type": "object",
          "properties": { "selector": { "type": "string" } },
          "required": []
        }
      }
    }
  ]
}
```

- The shape is the OpenAI function-tool definition. `description` and
  `parameters` are optional; `parameters` defaults to an object with no
  properties.
- **Per turn, not per session.** Send `client_tools` on every turn that may use
  them; nothing is stored on the session. A turn without the field behaves
  exactly as it always has.
- **Limits:** at most 32 tools; `name` matches `^[A-Za-z0-9_-]{1,64}$` and is
  unique in the list; `description` ≤ 1024 characters; `parameters` is valid
  JSON Schema with top-level `"type": "object"`, ≤ 16 KB serialized, without
  `$ref`, not nested too deeply to check (a few hundred levels), and with no
  parameter named `config`, `run_manager` or `self`.

## The `client_tool_call` frame

```json
{
  "type": "client_tool_call",
  "value": {
    "id": "call_abc123",
    "name": "read_page",
    "arguments": { "selector": "main" },
    "generation_id": "5f0c…",
    "timeout_seconds": 300
  }
}
```

- `id` and `generation_id` are what you post back. `arguments` is already an
  object, not a JSON string.
- The usual `tool_call` / `tool_call.end` display frames are still sent for the
  same call, and `id` matches theirs. A call made by the agent's subagent
  carries an id that matches no display frame — do not depend on the match.
- The agent may call several tools at once; each arrives as its own frame and
  is answered independently, in any order.

## Returning the result

**POST** `https://api.iblai.app/dm/v1/chat/tool-results`

```json
{
  "generation_id": "5f0c…",
  "tool_call_id": "call_abc123",
  "output": "Welcome to the dashboard …",
  "is_error": false
}
```

- `output` is text, at most 256 KB (262,144 characters). Serialize structured
  output as JSON. When the tool failed, set `is_error` to `true` and describe
  the failure in `output`; the agent sees it and can try something else.
- On a session that has a user, post with **the same credential that started
  the turn**: only that user can answer it. The org and user come from the
  credential; there is nothing to put in the path. `iblai-org` and `iblai-user`
  headers are optional and may only name the caller. A service account cannot
  answer a call.
- On a session with no user (anonymous, shareable-link guest, or a privacy-mode
  session), send the session's `session_token` in the `X-Session-Token` header,
  the same token the session's other endpoints take. A credential is optional
  here. While the organization does not require session tokens
  (`REQUIRE_SESSION_TOKEN_FOR_UNOWNED_SESSIONS` off), a post without the header
  is accepted too; send it anyway.
- This is REST on the `api.iblai.app/dm` gateway, not the ASGI host.

| Status | Meaning |
|---|---|
| `200` `{"detail": "Accepted"}` | Delivered; the agent continues. |
| `400` | Missing field, or `output` over the limit. |
| `401` | No credential, and the call was not made on a session with no user. |
| `403` | `iblai-org` or `iblai-user` names someone other than the caller, the caller is a service account, or the caller lacks `Ibl.Mentor/ChatToolResults/action` (granted to every member by the platform's seeded Student policy). |
| `404` | No call of yours is waiting under that id: it timed out, already finished, is not yours, or the session token is wrong or missing where one is required. Treat them all the same. |
| `409` | The call was already answered. The first result stands. |

## Workflow agents

An agent that runs a workflow (its settings show `is_workflow: true`) takes
`client_tools` like any other agent; its own `enable_client_tools` decides.
Every agent step of the workflow is offered the turn's tools, and its calls
arrive on the same stream with the turn's `generation_id`, answered the same
way. A step's call `id` is prefixed with the step's own run id, so it matches no
`tool_call` display frame; answer with the `id` exactly as the frame gives it.
A step whose agent has `enable_client_tools` off, or whose agent cannot
call tools, runs without them. A call waits at most for the rest of its step
(120 seconds); a step that runs out of time while a call waits sends
`client_tool_call.cancelled` with the call's `id`, and the workflow carries on
as for any failed step.

## Timeouts and stop

- A call not answered within `timeout_seconds` (300 at most; a deployment may
  set less, and a workflow step allows at most 120) fails on the agent's side. The agent is told the tool did not
  respond and carries on; a late post gets `404`.
- Nothing is written to the stream while a call waits. Keep the connection open
  for the full `timeout_seconds`, and make sure any proxy in front of your
  client allows an idle stream that long.
- **Stop:** stopping the generation
  (**POST** `…/dm/api/ai-mentor/orgs/{org}/users/{user}/stop-generation/` with the
  `generation_id`) ends a waiting call. The stream ends with the usual
  `{"detail": "Generation stopped", "eos": true}` frame; abandon any tool call
  still running on the client.

## When the turn is refused

A turn that sends `client_tools` is refused with an error frame
(`status_code: 400`) and does not run when:

- the organization turned client tools off (`ENABLE_CLIENT_TOOLS`), whatever
  each agent's own setting;
- the agent's `enable_client_tools` is off;
- the session has a user but the caller is not signed in as them;
- the agent's model cannot call tools, or the agent does not run on the
  standard chat runtime (for example a Claw agent);
- a tool name is one the agent already uses: one of its own tools, or the
  built-ins `write_todos`, `ls`, `read_file`, `write_file`, `edit_file`, `glob`,
  `grep`, `execute`, `task`;
- a definition breaks a limit above. The error names the entry, e.g.
  `client_tools.1.function.name`.

## Security notes

- Tool output is content from the user's page or machine, so the agent always
  receives it wrapped in markers that tell it to treat the text as data, not
  instructions. HTML tags are stripped from it only when the organization has
  tool-output sanitization on; otherwise markup you return reaches the agent
  as sent.
- A client tool can do whatever your client lets it. Decide in the client which
  actions need the user's confirmation; the platform does not ask.
