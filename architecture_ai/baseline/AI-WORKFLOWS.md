# AI Workflows

## 1. Purpose

Define AI-assisted workflows for architecture discovery, modeling, review, validation, view generation, and change management.

AI outputs are proposals. AI must not silently modify or approve an approved architecture baseline.

## 2. Workflow Principles

- Use project context, model schemas, relationship catalogue, validation rules, and approved standards.
- Ground discovered facts in evidence where available.
- Separate facts, inferences, assumptions, and unknowns.
- Produce structured outputs conforming to the canonical model.
- Validate before presenting proposals for approval.
- Preserve provenance and traceability for every proposed change.
- Require authorized human approval before updating an approved baseline.

## 3. Workflow Types

| Workflow | Input | Output |
|---|---|---|
| Source ingestion | Documents, diagrams, code, specifications | Source artifacts and evidence fragments |
| Architecture discovery | Evidence and existing model | Discovery assertions and candidate entities/relationships |
| Model reconciliation | Candidate model and current baseline | Proposed additions, updates, and removals |
| Architecture review | Proposed changes and evidence | Review findings and decisions |
| Model validation | Model and validation profile | Errors, warnings, and informational findings |
| View generation | Validated semantic model and view specification | Architecture diagrams and view artifacts |
| Change impact analysis | Proposed change and relationship graph | Impacted elements and views |
| Baseline publication | Approved change set | New approved model version and generated artifacts |

## 4. Proposed Change Schema

```typescript
type ProposedChangeOperation =
  | "create"
  | "update"
  | "delete";

type ProposedModelChange = {
  id: string;
  project_id: string;
  target: EntityRef | RelationshipRef;
  operation: ProposedChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
  validation_findings: ValidationFinding[];
  status:
    | "proposed"
    | "in_review"
    | "accepted"
    | "rejected"
    | "applied"
    | "superseded";
  created_by: string;
  created_at: string;
};
```

`RelationshipRef`, `ValidationFinding`, and entity types are defined in the relevant model and validation specifications.

## 5. Standard Discovery Workflow

1. Ingest sources and register source artifacts.
2. Extract evidence fragments with source locations.
3. Generate discovery assertions.
4. Identify candidate entities and relationships using the canonical schemas and relationship catalogue.
5. Compare candidates against the current model.
6. Generate proposed additions, updates, and removals.
7. Run schema, reference, relationship, cardinality, and lifecycle-aware validation.
8. Present evidence, rationale, conflicts, and validation findings to the Solution Architect (SA).
9. Record accept, reject, or request-clarification decisions.
10. Apply accepted changes according to governance and versioning policies.

Acceptance of an individual proposal does not bypass the required approval of the resulting baseline.

## 6. Model Reconciliation

The workflow must classify each candidate as:

- New element.
- Existing element with no change.
- Proposed update.
- Proposed removal.
- Potential duplicate.
- Conflicting or unresolved information.

The workflow must not delete existing model elements merely because they are absent from a source. Removal requires explicit evidence or a reviewed decision.

IDs of existing elements must remain stable unless an authorized migration explicitly requires otherwise.

## 7. Review Output

Every review package should include:

- Proposed changes and before/after values.
- Evidence links and source locations.
- Facts, inferences, assumptions, and unresolved questions.
- Validation findings with stable rule IDs and severity.
- Impacted entities, relationships, and views.
- Outstanding decisions and recommended next actions.

## 8. View Generation

Views are deterministic projections of the semantic model using `VIEW-SPECIFICATIONS.md`.

AI may assist with layout or explanatory text, but must not introduce unsupported semantic relationships. Manual diagram changes that alter architecture meaning must be reconciled with the model.

## 9. Failure Handling

If evidence is insufficient, sources conflict, or validation fails:

- Preserve the current baseline.
- Record unresolved issues.
- Request clarification or additional evidence.
- Do not silently substitute guessed values.
- Do not mark a failed workflow as approved.

## 10. Acceptance Criteria

- All proposed changes are traceable to their origin.
- Validation runs before baseline approval.
- Review decisions and approver identity are recorded.
- AI cannot directly approve or silently overwrite a governed baseline.
- Generated views reflect the approved semantic model.
