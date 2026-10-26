# Architecture Governance

## 1. Purpose

Define ownership, decision rights, review gates, and quality requirements for architecture models and generated artifacts.

## 2. Governance Principles

- The semantic architecture model is the source of truth for accepted architecture facts.
- The relationship collection is the canonical source for cross-entity relationships.
- Evidence supports model decisions but is managed separately.
- AI-generated content remains a proposal until reviewed.
- Approved baselines are immutable; changes produce a new version.
- Exceptions must be explicit, justified, and traceable.

## 3. Roles and Responsibilities

| Role | Responsibilities |
|---|---|
| Project Owner | Owns project scope, participants, and delivery priorities |
| Solution Architect (SA) | Reviews architecture facts, relationships, decisions, and proposed changes |
| Architecture Approver | Approves baselines according to organizational authority |
| Model Steward | Maintains schema quality, terminology, IDs, and repository consistency |
| Platform Administrator | Manages platform configuration, integrations, and access controls |
| AI Workflow | Discovers, proposes, validates, and reports; cannot self-approve |

One person may hold multiple roles if permitted by organizational policy. Approval authority must be explicit.

## 4. Baseline Lifecycle

```typescript
type BaselineLifecycle =
  | "draft"
  | "review"
  | "approved";

type ReviewDecision =
  | "accept"
  | "reject"
  | "request_changes";

type ApprovalRecord = {
  id: string;
  baseline_version: string;
  decision: ReviewDecision;
  reviewer_id: string;
  decided_at: string;
  rationale?: string;
};
```

### Draft

- Discovery and editing are permitted.
- Incomplete information is allowed.
- Schema violations, invalid references, and invalid relationship endpoint types remain errors.

### Review

- Model consistency and completeness are evaluated.
- Findings must be resolved or handled through an authorized exception.
- Proposed changes and evidence must be available to reviewers.

### Approved

- The baseline satisfies the applicable validation profile.
- Required approvals and exception records exist.
- The baseline is read-only; further changes create a new version.

## 5. Review Gates

Before approval, verify:

1. Required entities and relationships are present.
2. IDs, references, endpoint types, and cardinalities are valid.
3. Evidence and unresolved assumptions are visible.
4. Validation findings are resolved or covered by authorized exceptions.
5. Required architecture views are generated and consistent.
6. Security and data classification requirements are satisfied.
7. Approval and decision records are complete.

## 6. Exceptions

```typescript
type GovernanceException = {
  id: string;
  rule_id: string;
  scope: EntityRef[];
  rationale: string;
  risk_assessment: string;
  compensating_controls?: string[];
  owner: string;
  approved_by: string;
  approved_at: string;
  expires_at?: string;
  status: "active" | "expired" | "revoked";
};
```

Exceptions must be scoped, justified, approved by an authorized role, and reviewed at expiry. They must not disable unrelated validation rules.

Exceptions cannot override fundamental schema integrity, unauthorized access restrictions, or mandatory legal requirements.

## 7. Decision Records

Significant architecture decisions should be recorded in `DECISION-LOG.md`, including:

- Decision ID and title.
- Context and problem.
- Options considered.
- Decision and rationale.
- Consequences and affected elements.
- Owner, date, and status.
- Related evidence, changes, and baseline version.

## 8. Auditability

Record material governance actions, including:

- Model and relationship changes.
- Review and approval decisions.
- Exception creation and closure.
- Validation runs and results.
- Baseline publication and rollback.
- Access-policy changes where supported.

Audit records must identify the actor, action, timestamp, target, and relevant version.

## 9. Acceptance Criteria

- Each project has identifiable ownership and approval authority.
- Only authorized roles can approve a baseline.
- Approved baselines cannot be silently overwritten.
- Exceptions and decisions are traceable.
- All approval gates are enforced by the platform, not merely documented as guidance.
