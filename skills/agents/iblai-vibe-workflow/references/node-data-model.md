# Workflow node data model

What `WorkflowEditor` writes into `definition.nodes[].data` for each step,
and what the backend's validator and compiler read. The API types
`definition.nodes` / `edges` as `unknown[]`; these shapes are the
`NodeConfig` type and definition helpers exported from
`@iblai/iblai-js/web-containers`, mirrored by the backend's workflow
compiler. **The backend ignores keys it does not
know** — a misnamed field does not fail, it silently turns the step into a
no-op.

## Node and edge

```ts
// definition.nodes[]
{
  id: string;                 // step id — what step_results['<id>'] and {{steps.<id>}} refer to
  type: string;               // 'start' | 'mentor' | 'end' | 'note' | 'classifier' | 'if-else'
                              // (API alias 'conditional') | 'while' | 'transform' | 'set-state'
                              // | 'file-search' (offered on backend 6.1.0 and later) — and, not
                              // offered for new steps: 'guardrails' | 'mcp' | 'user-approval'
  position: { x: number; y: number };
  data: NodeConfig;           // below
  width?: number; height?: number;      // notes keep their size
  draggable?: boolean; selectable?: boolean; connectable?: boolean;
}

// definition.edges[]
{
  id: string;                 // `e-<source>-<handle>-<target>`; condition edges are re-indexed on save
  source: string;
  target: string;
  sourceHandle?: string;      // a side ('left' | 'right' | 'top' | 'bottom') or a branch handle
  targetHandle?: string;
}
```

Branch handles:

| Step | Handles |
|---|---|
| If / Else | `condition-0`, `condition-1`, …, `else` |
| While | `continue` (**Loop**), `done` (**Done**) |
| Classifier, Pick a Category | each category's `id`, then `fallback` |
| Classifier, Yes or No | `true` (**Yes**), `false` (**No**), `fallback` |
| Classifier, Rate on a Scale | `next` (**Next**), `fallback` |
| User Approval | **Approve** / **Reject** |
| Start, Agent, Transform, Set State, File Search | one output: whichever side handle the edge starts from, it leads to one step |
| End | none: the canvas draws no output points on it |

Start accepts no incoming edge; a Note accepts none and is never executed.
Backend 6.1.0 and later refuse, at publish, an edge into Start or out of End, and
list each type's inputs and outputs in `node-types` (see
[`rest-api.md`](rest-api.md#step-connections)).
`CLASSIFIER_HANDLES` and `classifierBranches(data)` give the Classifier's
handles in card order; publish refuses an edge on an answer the step no
longer has, which is why `reconcileClassifierEdges` moves a renamed
category's edge and drops a removed one.

## A new workflow

`WorkflowsList` creates every workflow with three steps and two edges.
Backend 6.1.0 and later report no errors, warnings or notices for it; earlier ones
only warn that the Agent step's agent is checked at run time.

| `id` | `type` | `position` | `data` |
|---|---|---|---|
| `start` | `start` | `{ x: 100, y: 250 }` | `{ label: 'Start' }` |
| `mentor-1` | `mentor` | `{ x: 350, y: 250 }` | `{ label: 'Agent', subtitle: 'Agent', mentor_id: <the list's mentorId> }` |
| `end-1` | `end` | `{ x: 700, y: 250 }` | `{ label: 'End' }` |

```ts
// definition.edges of a new workflow (no handles)
[
  { id: 'e-start-mentor-1', source: 'start', target: 'mentor-1' },
  { id: 'e-mentor-1-end-1', source: 'mentor-1', target: 'end-1' },
]
```

A step added on the canvas gets the id `<type>-<timestamp>`.

## `NodeConfig`

```ts
interface NodeConfig {
  // Common
  label: string;
  subtitle?: string;
  color?: string;
  content?: string;                       // Note text

  // Start
  stateVariables?: Variable[];            // { id, name, type, defaultValue? }

  // Agent ('mentor') — the run reads mentor_id, instructions,
  // output_variable and outputSchema; the rest is editor state. Model is
  // read-only in the panel and the Tools switches write the agent's own
  // settings, not this step.
  entry_mentor_id?: string;
  mentor_id?: string;
  instructions?: string;                  // added to the user's message; takes placeholders
  output_variable?: string;               // Agent and Classifier; left out when unset
  outputSchema?: Record<string, unknown>; // ask for JSON of this shape; the variable holds its fields
  includeChatHistory?: boolean;
  model?: string;
  reasoningEffort?: string;
  tools?: { id: string; type: string; name: string; config?: unknown }[];
  outputFormat?: string;
  verbosity?: string;
  displayResponseInChat?: boolean;
  showSearchSources?: boolean;
  continueOnError?: boolean;
  writeToHistory?: boolean;

  // Classifier (also model, instructions and output_variable)
  answer_type?: 'choice' | 'noul' | 'score'; // Pick a Category | Yes or No | Rate on a Scale
  input?: string;                         // the text judged; empty = the user's message
  categories?: { id: string; label: string; description?: string }[];  // 2–20
  levels?: { label: string; description?: string }[];                  // 2–10, lowest first
  examples?: { category: string; text: string }[]; // a category id, 'true' / 'false', or a level label
  true_means?: string;
  false_means?: string;
  include_history?: { enabled: boolean; turns?: number };  // 1–10, default 3
  confidence_threshold?: number;          // 0–1, default 0.6
  when_unsure?: 'fallback' | 'best_and_flag';

  // If / else
  conditionCount?: number;
  conditions?: Condition[];               // { id, caseName, expression }

  // While
  condition?: string;
  maxIterations?: number;                 // default 10, at most 100

  // Transform
  expressions?: TransformExpression[];    // { id, target, expression }

  // Set state
  assignments?: SetStateAssignment[];     // { id, variable, expression }

  // File search (offered on backend 6.1.0 and later)
  datasetId?: string;                     // one of the workflow's own agent's documents; unset = all of them
  datasetName?: string;                   // shown in the panel; the run ignores it
  maxResults?: number;                    // 1–20; the panel shows 10 until changed, and an unset value runs as 10
  fileSearchQuery?: string;               // takes placeholders; unset or blank = '{{input}}', the user's message

  // Not offered for new steps
  userApprovalMessage?: string;           // User approval
  mcpConnectors?: McpConnector[];         // MCP — { id, name, icon? }
}
```

A File Search step's result, in `step_results['<id>']`, is
`{ output, results }`: `output` is the passages found, joined by blank
lines, and is what `{{steps.<id>}}` gives; each `results` item is
`{ text, doc_id, page, relevance }` (`page` a string such as `"3"`; a
higher `relevance` is a closer match). End never replies with it; an Agent
step that names it, or a Transform whose Key is `output`, does. Publish
refuses a `datasetId` that is not one of the workflow's own agent's
documents.

A new Classifier is `newClassifierData(label, [first, second])`:
`answer_type: 'choice'`, `model: 'iblai'` (`IBLAI_DECISION_MODEL`, the
organization's default decision model), empty instructions and two
categories. A category's `id` follows its label in the backend's form
(`^[a-z][a-z0-9_]*$`, at most 40 characters): `categoryIdFor` lowercases
it, turns everything else into `_`, prefixes `category_` when it would not
start with a letter, adds `_answer` to `fallback`, `next`, `true` and
`false`, and `_2`, `_3`, … to a duplicate.

## Variables, placeholders and expressions

- A variable name matches `^[a-zA-Z][a-zA-Z0-9_]*$`; the backend skips
  names that do not.
- A Start variable's `defaultValue` is parsed by its `type`
  (`parseVariableDefault`): numbers must parse, objects and lists must be
  valid JSON, booleans are `true` / `false`.
- **Placeholders** (`instructions`, a Classifier's `input`, a File Search's
  `fileSearchQuery`) are text the backend fills in before the step runs:
  `{{input}}` (`INPUT_PLACEHOLDER`), `{{variables.<name>}}`
  (`variablePlaceholder`), `{{steps.<id>}}` (`stepPlaceholder`), which
  gives a result object's `output`. `placeholderSources(nodeId, nodes,
  edges)` lists what a step can name: Start's variables and what steps
  that run before it set. Publish refuses a placeholder that is always
  empty at that step.
- **Expressions** (conditions, values) evaluate **subscript** access only:
  - `variables['attempts'] < 3` (While condition)
  - `variables['counter'] + 1` (Set state value)
  - `step_results['mentor-1']['output']` (an earlier step's reply). Agent,
    Classifier, Transform, Set state and While steps write `step_results`
    (`stepHasResult`, which the builder's lists follow), and so does File
    Search on backend 6.1.0 and later, though `stepHasResult` leaves it out.
  - `variables['items'][0]`, `variables['items'][-1]` (first, last item)
  - `variables.counter` fails validation and evaluates to nothing.
- `collectWorkflowVariables(nodes)` = Start's variables, names any Set
  state step assigns, and every Agent or Classifier `output_variable`.
  `collectVariableUsages(nodes)` lists, per variable, the steps that assign
  or read it (assignments, Transform expressions, If / else conditions, the
  While condition, placeholders, Output Variables). The panel refuses to
  delete a Start variable with usages. A pasted step whose
  `output_variable` is taken gets a free name.
- A Classifier try sends `startVariableDefaults(nodes)` as `variables`.

## Migrations applied on open (`migrateWorkflowDefinition`)

Older definitions are converted for display and the editor shows
**Unsaved** until the next save:

| Old | Now |
|---|---|
| `whileExpression`, `expression` | `condition` (While) |
| `transformMode`, `transformExpressions[{ key, value }]` | `expressions[{ target, expression }]` |
| `setStateAssignments[{ variable, value }]` | `assignments[{ variable, expression }]` |
| rows still holding the prototype default `input.foo + 1` | dropped — it never meant anything and fails validation |
| two-way If / else connections (`true` / `false`) | `condition-0` / `else` |
| old While connections | `continue` / `done` |
| connections into a Note | dropped (the backend cannot compile them) |
| duplicate edge ids | renamed with a `-n` suffix only where they collide |

The editor also drops an Agent step's `instructions` when they are only
the agent's own prompt or the old builder's default, "You are a helpful
assistant." (`isAuthoredInstructions`): earlier builds saved those, and the
backend never sends them.

A published workflow keeps running unchanged until someone edits and saves
it — opening alone never writes.

## Validation messages

The editor shows `errors`, `warnings` and `notices` as the backend sends
them; it no longer rewrites any into its own wording or drops any. Each
line is linked to its step by the `node_id` of the entry at the same place
in `error_details` / `warning_details` / `notice_details` (an entry whose
`message` differs is ignored), and the same words about the same step show
once. Opening a linked line centres, selects and opens the step; it no
longer focuses a field. A Classifier **Try** likewise lists the backend's
own `errors[]`, under its `detail` sentence when one is sent.

Backend 6.1.0 and later word every message in the builder's labels, starting one
about a step with its name (`Research step: No agent selected.`), and give
each step that no path from Start reaches one notice (`'Draft step' isn't
connected to the workflow.`) instead of checking it; Start, End and Notes
get none. Earlier backends send no notices; they check every step, warn
about each one with no connection at all, and warn that each Agent step's
agent is checked at run time. The editor shows those as sent too.

`withoutNoteConnectivityWarnings` is deprecated and no longer called: the
backend no longer warns that a Note is not connected. It is still exported
so existing imports keep compiling.
