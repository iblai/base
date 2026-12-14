# Workflows REST API

The endpoints behind the `workflowsApiSlice` hooks that `/iblai-vibe-workflow`
uses, for a host that calls the API from its own UI or a server route. The
hooks and their types are in [`exports.md`](exports.md).

All endpoints are under `${dmUrl}/api/ai-mentor/orgs/{org}/workflows/`
where `dmUrl` is `${NEXT_PUBLIC_API_BASE_URL}/dm` (the starter's
`config.dmUrl()`) — without the `/dm` prefix every path answers 404.

| Method | Path | Purpose |
|---|---|---|
| GET | `workflows/` | List. Params `search`, `is_active`, `is_template`, `created_by`, `sort`, `limit`, `offset`, and `agent_id` (a run agent's `unique_id`: only the workflow it runs; `400` when not a UUID) |
| POST | `workflows/` | Create `{ name, description?, definition? }` |
| GET / PUT / PATCH / DELETE | `workflows/{unique_id}/` | One workflow; PATCH any of `name`, `description`, `definition`, `chat_name`, `chat_proactive_response`. The record carries `published_at` and `has_unpublished_changes` |
| POST | `workflows/{unique_id}/validate/` | `{ is_valid, errors[], warnings[] }`, plus `error_details[]` / `warning_details[]` — the same lines as `{ message, node_id, edge_id }`. Backend 6.1.0 and later add `notices[]` / `notice_details[]` in the same shape: the steps no path from Start reaches. Only `errors` make `is_valid` false |
| POST | `workflows/{unique_id}/publish/` · `unpublish/` | Publish saves (optional `{ definition }`), validates and makes the workflow Active, answering the validation shape; a failed validation is a `400` with the same shape. `unpublish/` is an alias of `deactivate/` |
| POST | `workflows/{unique_id}/activate/` · `deactivate/` | Activate validates and answers the validation shape (`400` when it finds errors) |
| POST | `workflows/{unique_id}/classifier-test/` | Runs one **saved** Classifier step: `{ node_id, input (≤ 20,000 characters), variables? }` → `{ answer, confidence, probabilities, route, uncertain, output, model }`. A billed model call: `402` no credits, `429` spend limit, `502` model failed or not enabled, `400` with `errors[]` for settings that cannot run |
| POST | `workflows/{unique_id}/chat/` | **Not on hosted ibl.ai**: it answers `404`, and the live schema leaves it out. Where a deployment serves it, `{ message }` → `{ response, workflow_id, session_id }`, and an inactive workflow gets `400 {"detail": "This workflow isn't active."}`. People chat with a workflow through its run agent (`entry_mentor_id`) |
| GET | `workflows/node-types/` | The step catalogue: `{ node_types: { [id]: { label, category, executable, status?, description, required_fields, optional_fields, config_schema?, handles?, connections? } }, categories, connection_rules? }`; `status: "planned"` marks a step that cannot run yet |

## What publishing checks

- Only `errors` refuse publish and activate; `warnings` and `notices` never
  do.
- A step that no path from Start reaches never runs. From backend 6.1.0
  it is not checked either: each such step gets one notice instead of its own errors
  and warnings (`'Draft step' isn't connected to the workflow.`); Start,
  End and Notes get none. Earlier backends send no `notices`; they check
  every step, warn about each one with no connection at all, and warn that
  each Agent step's agent is checked at run time.
- Backend 6.1.0 and later refuse a connection into Start (`'Check answer' can't
  connect to Start.`) or out of End (`'End step' can't connect to another
  step.`).
- A connected step whose type is `planned` is refused.
- Backend 6.1.0 and later word each message in the builder's labels, starting one
  about a step with its name: `Research step: No agent selected.`,
  `Classifier step: Category 2 needs a name.`, and about the whole
  workflow `Add an End step. The workflow replies when it reaches End.`

## Step connections

From backend 6.1.0 each `node_types` entry has a `connections` block:

```json
{ "while": { "connections": { "incoming": true, "outputs": [
  { "handle": "continue", "label": "Loop" },
  { "handle": "done", "label": "Done" }
] } } }
```

- `incoming`: whether other steps can connect to it; false for Start,
  Notes and the `planned` step types.
- `outputs`: each output's `handle` (the `sourceHandle` a connection saves)
  and its label. End has none. If / Else lists `condition-{n}`, one per
  condition, then `else`. A Classifier has `outputs_by_answer_type`
  instead: `choice` one per category id then `fallback`; `noul` `true`,
  `false`, `fallback`; `score` `next`, `fallback`.
- Start, Agent, Transform, Set State and File Search have one output
  (`handle: null`): every output point the canvas draws for them is that
  one output, and it leads to one step.

`connection_rules` lists the rules that span the workflow, as sentences:

```json
["Each output connects to one step.",
 "A connection can lead to any step that takes incoming connections.",
 "Every loop passes through a While step's Loop output, which limits it.",
 "Steps that can't run yet, and Notes, can't be connected."]
```

In `@iblai/iblai-js/data-layer`, `NodeTypeInfo` and `NodeTypesResponse` do
not type `connections` or `connection_rules` yet; read them with a cast.

## A run, step by step

While a workflow runs in chat (Preview, or a chat with its run agent,
`entry_mentor_id`), the chat WebSocket sends a `workflow_status` message for
each step it runs, with `node_id`, `node_type` and the step's update to the
workflow's state in `detail`, plus start and finish messages with `node_type: "lifecycle"` and
a sentence in `detail`. End's reply arrives as normal chat text, never as a
`workflow_status`. The SDK's chat keeps the latest one as the chat phase:
`selectChatPhase` from `@iblai/iblai-js/web-utils` gives `{ kind:
"workflow", detail, nodeType }` while it runs.
