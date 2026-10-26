# Versioning and Change Management

## 1. Purpose

Define how architecture models are versioned, compared, reviewed, approved, published, and restored.

## 2. Core Principles

- An approved baseline is immutable.
- Every approved change creates a new baseline version.
- Entity IDs and relationship IDs remain stable across versions unless an authorized migration requires otherwise.
- AI-generated changes are proposals, not direct baseline modifications.
- Model changes and generated-view changes must remain traceable.
- Rollback creates a new version based on a previous baseline; it does not erase history.

## 3. Version Schema

```typescript
type VersionStatus =
  | "draft"
  | "in_review"
  | "approved"
  | "superseded";

type ArchitectureBaselineVersion = {
  id: string;
  project_id: string;
  version: string;
  parent_version?: string;
  status: VersionStatus;
  model_checksum?: string;
  created_by: string;
  created_at: string;
  approved_by?: string;
  approved_at?: string;
  change_set_id?: string;
};
```

Version numbers should be ordered and immutable. A simple project-local sequence such as `1`, `2`, `3` is sufficient for baseline history; semantic versioning may be adopted if compatibility requirements justify it.

## 4. Change Set Schema

```typescript
type ChangeOperation =
  | "create"
  | "update"
  | "delete";

type ArchitectureChange = {
  id: string;
  target: EntityRef | RelationshipRef;
  operation: ChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
};

type ChangeSet = {
  id: string;
  project_id: string;
  base_version: string;
  changes: ArchitectureChange[];
  status:
    | "proposed"
    | "in_review"
    | "approved"
    | "rejected"
    | "applied";
  created_by: string;
  created_at: string;
  reviewed_by?: string;
  approved_by?: string;
  applied_version?: string;
};
```

`EntityRef` and `RelationshipRef` are defined in the model specification.

## 5. Standard Change Lifecycle

1. Create a change set against a specific baseline version.
2. Record the proposed operations and before/after values.
3. Attach supporting evidence and rationale.
4. Run validation and impact analysis.
5. Review the changes and findings.
6. Approve or reject the change set.
7. Apply approved changes to create a new baseline version.
8. Regenerate affected views and artifacts.
9. Record the published version and audit trail.

A change set must not be applied to an unexpected baseline without checking for conflicts.

## 6. Change Types

| Change | Required handling |
|---|---|
| Entity creation | Validate schema, ID uniqueness, and required relationships |
| Entity update | Preserve ID; compare old and new values |
| Entity deletion | Check dependent relationships, references, and views |
| Relationship creation | Validate type, endpoints, cardinality, and duplicates |
| Relationship update | Record changed attributes and assess impact |
| Relationship deletion | Check structural constraints and resulting model completeness |
| Schema migration | Use an explicit migration plan and compatibility checks |
| View-only update | Reconcile with the semantic model if meaning changes |

Deleting an entity must not silently cascade-delete relationships or other entities. Required removals must be explicit in the change set.

## 7. Comparison and Impact Analysis

A version comparison should classify changes as:

- Added.
- Modified.
- Removed.
- Unchanged.

Impact analysis should identify affected entities, relationships, architecture views, validation results, and downstream artifacts.

Diff status belongs to the comparison result, not as permanent attributes on model entities.

## 8. Concurrency and Conflict Handling

Every change set references its base version.

Before applying it, the platform must verify that the relevant baseline has not changed incompatibly. Conflicting updates must be surfaced for reconciliation rather than silently overwriting newer changes.

## 9. Rollback and Recovery

Rollback restores the content of a selected prior baseline as a new version, subject to validation and approval requirements.

The platform must preserve the original versions and the rollback decision for auditability.

## 10. Migration from v0.1 to v0.2

Migration must:

- Preserve existing entity IDs where possible.
- Convert embedded cross-entity references into canonical relationship records.
- Map relationships according to the approved relationship catalogue.
- Preserve intrinsic fields such as `FlowStep.source`, `condition`, and `wait_for`.
- Resolve deployment targets against topology node IDs.
- Detect duplicate relationships, unresolved references, and invalid cardinalities.
- Produce a migration report with resolved issues and outstanding exceptions.
- Validate the migrated model before review and approval.

Migration must never auto-approve the resulting baseline.

## 11. Acceptance Criteria

- Every baseline version is immutable and identifiable.
- Every change set identifies its base version and its changes.
- Changes are evidence-linked and validated before approval.
- Conflicts are detected before applying changes.
- Generated views can be traced to their source baseline.
- Rollback and migration preserve history and require appropriate validation.
