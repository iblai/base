# Workflow exports

What `/iblai-vibe-workflow` mounts is two components; this is everything
else the SDK exports for workflows, for a host that composes its own editor
or calls the API from its own UI.

## Lower-level pieces

- From `/next`: `WorkflowCanvas` (`initialNodes` / `initialEdges` /
  `onStateChange`, `onDraggedItem` / `onClickedItem`, `previewMode`, `org` /
  `defaultMentorId` / `username`, `onOpenAgentSettings`, `agentSettings`,
  `classifierModels`, `onTryClassifier`, `focusRequest`), `NodeConfigPanel`
  (`nodeId`, `nodeType`, `nodeData`, `onUpdateNode`, `onDeleteNode`,
  `workflowVariables`, `stepReferences`, `placeholderVariables`,
  `placeholderSteps`, `classifierModels`, `onTryClassifier`, `focusField`,
  …), `WorkflowPreviewChat`, and their `*Props` types.
- From `@iblai/iblai-js/web-containers`: `WorkflowSidebar` (`onDragStart`,
  `onItemClick`, `nodeTypes?`, `className?`), `CreateWorkflowModal`,
  `DeleteWorkflowModal`, `ConnectorManagementDialog`, `ToolDialogs`, and the
  definition helpers — `NodeConfig`, `collectWorkflowVariables`,
  `collectVariableUsages`, `placeholderSources`, `migrateWorkflowDefinition`,
  `isValidVariableName`, `classifierBranches`, `categoryIdFor`,
  `reconcileClassifierEdges`, `startVariableDefaults`, `CLASSIFIER_HANDLES`,
  `CLASSIFIER_LIMITS`, `IBLAI_DECISION_MODEL`, `WHILE_MAX_ITERATIONS`,
  `INPUT_PLACEHOLDER`, `variablePlaceholder`, `stepPlaceholder`,
  `stepHasResult` (the step types the builder lists as having a result;
  File Search is not one of them yet), and the `ClassifierTryOutcome` type
  that `onTryClassifier` resolves to: `{ ok: true, output, model }` or
  `{ ok: false, reason, message?, errors? }`, where `message` is the
  backend's own sentence, shown in place of the reason's copy, and
  `errors` its lines about what to fix.
- `withoutNoteConnectivityWarnings` is deprecated: the editor no longer
  calls it, since the backend no longer warns that a Note is not
  connected. It is still exported so existing imports keep compiling.

The node data model (every `NodeConfig` field per step, the handles, the
migrations) is in [`node-data-model.md`](node-data-model.md); the REST
endpoints are in [`rest-api.md`](rest-api.md).

## Data-layer hooks

From `@iblai/iblai-js/data-layer` (`workflowsApiSlice`):

- `useGetWorkflowsQuery` / `useLazyGetWorkflowsQuery` — `{ org, params?: {
  search, is_active, is_template, created_by, sort, limit, offset } }` →
  `PaginatedWorkflowList`
- `useGetWorkflowQuery`, `useCreateWorkflowMutation` (`{ org, data: { name,
  description?, definition? } }`), `usePatchWorkflowMutation` (`{ org,
  uniqueId, data: { name?, description?, definition?, chat_name?,
  chat_proactive_response? } }`), `useUpdateWorkflowMutation`,
  `useDeleteWorkflowMutation`
- `useValidateWorkflowMutation`, `usePublishWorkflowMutation` (`{ org,
  uniqueId, data?: { definition? } }`) and `useActivateWorkflowMutation`
  answer `WorkflowValidationResponse` `{ is_valid, errors, warnings,
  notices?, error_details?, warning_details?, notice_details?, workflow? }`.
  `notices` / `notice_details` come from backend 6.1.0 and later: the steps no path
  from Start reaches, which runs skip. Only `errors` stop publishing.
  `useUnpublishWorkflowMutation` and `useDeactivateWorkflowMutation` answer
  `{ workflow }`.
- `useTestWorkflowClassifierMutation` (`{ org, uniqueId, data: { node_id,
  input, variables? } }` → `ClassifierTestResponse`)
- `useChatWithWorkflowMutation` (`{ org, uniqueId, message }` →
  `{ response, workflow_id, session_id }`) calls `chat/`, which hosted
  ibl.ai does not serve (`404`); chat through the run agent instead
  ([`rest-api.md`](rest-api.md)).
- `useGetNodeTypesQuery` →
  `{ node_types: Record<id, NodeTypeInfo>, categories }`. Backend 6.1.0 and
  later also send each type's `connections` and a top-level `connection_rules`,
  which `NodeTypeInfo` / `NodeTypesResponse` do not type yet
  ([`rest-api.md`](rest-api.md#step-connections)).
- Types: `Workflow` (`unique_id`, `name`, `definition`, `is_active`,
  `entry_mentor_id`, `published_at`, `has_unpublished_changes`,
  `node_count`, `edge_count`, `updated_at`, …), `WorkflowDefinition`,
  `WorkflowValidationResponse`, `WorkflowValidationIssue` (`{ message,
  node_id, edge_id }`, for errors, warnings and notices alike),
  `NodeTypeInfo`, `NodeFieldSchema`, `ClassifierTestArgs`,
  `ClassifierTestResponse`.
