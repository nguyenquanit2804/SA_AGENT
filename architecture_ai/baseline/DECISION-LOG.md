# Architecture Decision Log

## Purpose

Record material architecture and product decisions, including context, chosen option, rationale, consequences, and status.

## Decision Record Format

```typescript
type DecisionStatus =
  | "proposed"
  | "accepted"
  | "superseded"
  | "rejected";

type ArchitectureDecision = {
  id: string;
  title: string;
  status: DecisionStatus;
  date?: string;
  decision_maker?: string;
  context: string;
  decision: string;
  rationale: string[];
  consequences: string[];
  supersedes?: string[];
};
```

## Decisions

### ADR-001 — Canonical Architecture Model

**Status:** Accepted

**Context:** The platform needs one consistent representation for validation, visualization, AI-assisted discovery, and change management.

**Decision:** Use `ArchitectureModel` as the canonical structured representation.

**Rationale:**
- Reduces conflicting representations.
- Enables deterministic validation and version comparison.
- Allows multiple views to be generated from the same model.

**Consequences:** All model changes must follow governed model operations. Views and exports must not silently become alternative sources of truth.

### ADR-002 — Typed Entities and Separate Relationships

**Status:** Accepted

**Context:** Embedding cross-entity references inside entities duplicates relationship information and complicates validation.

**Decision:** Define typed entity schemas and maintain cross-entity connections in a separate canonical `Relationship[]` collection.

**Rationale:**
- Centralizes relationship validation.
- Supports consistent cardinality and endpoint constraints.
- Simplifies impact analysis and model diffs.

**Consequences:** Intrinsic properties remain on entities; cross-entity relationships must not be duplicated as entity fields.

### ADR-003 — Central Relationship Catalogue

**Status:** Accepted

**Context:** Relationships need consistent endpoint types, cardinality, and validation behavior.

**Decision:** Maintain a catalogue of 23 relationship entries, identified by R01–R23, with explicit source and target types, cardinalities, and applicable attributes.

**Rationale:** Enables reusable validation and consistent interpretation across workflows.

**Consequences:** Changes to relationship definitions require catalogue, schema, validation, and test updates. Multiple catalogue entries may share the same relationship type label.

### ADR-004 — Evidence and Discovery Are Separate from the Core Model

**Status:** Accepted

**Context:** Reverse engineering produces facts, inferences, assumptions, and unresolved questions.

**Decision:** Store source artifacts, evidence fragments, discovery assertions, and proposed changes separately from the canonical architecture model.

**Rationale:** Preserves traceability and prevents uncertain findings from being mistaken for approved architecture.

**Consequences:** Model changes should reference relevant assertions and evidence where applicable.

### ADR-005 — AI Proposes; Humans Govern

**Status:** Accepted

**Context:** AI-assisted discovery can be incomplete or incorrect.

**Decision:** AI may propose assertions, model changes, and views, but cannot independently approve or publish an architecture baseline.

**Rationale:** Preserves accountability, quality control, and governance.

**Consequences:** Review, approval authorization, and audit trails are mandatory parts of baseline publication.

### ADR-006 — Lifecycle-Aware Validation

**Status:** Accepted

**Context:** Discovery-stage models are naturally incomplete, while approved baselines require stronger completeness.

**Decision:** Apply validation profiles for `draft`, `review`, and `approved` lifecycles.

**Rationale:** Avoids blocking discovery for missing information while enforcing stronger baseline quality.

**Consequences:** Each rule must define applicable severity and behavior by lifecycle where relevant. Invalid schemas, duplicate IDs, and dangling references remain errors.

### ADR-007 — Approved Baselines Are Immutable

**Status:** Accepted

**Context:** Architecture history must remain auditable and reproducible.

**Decision:** Never modify an approved baseline in place. Apply approved changes by creating a new version.

**Rationale:** Preserves history and supports comparison, audit, and recovery.

**Consequences:** Rollback also creates a new version. Concurrent updates must be detected and reconciled explicitly.

### ADR-008 — Deployment Metadata and Topology Are Separate

**Status:** Accepted

**Context:** Logical architecture elements and infrastructure topology describe different concerns.

**Decision:** Keep deployment targets as metadata on applicable core entities and represent infrastructure nodes and connections in a separate `DeploymentTopology`.

**Rationale:** Avoids unnecessary deployment entities while supporting topology-aware views and validation.

**Consequences:** Deployment targets must resolve to topology nodes. Infrastructure relationships must not be confused with logical service relationships.

### ADR-009 — Pilot Scope: NAPAS Interbank Transfer

**Status:** Accepted

**Context:** The platform requires a realistic but bounded workflow to validate the discovery-to-baseline process.

**Decision:** Use Mobile Banking — NAPAS Interbank Transfer as the pilot, spanning Mobile Banking, ePayment, Core Banking, and NAPAS.

**Rationale:** Exercises multiple systems, services, interfaces, data entities, events, and business flows.

**Consequences:** Actual interactions, APIs, callbacks, and event behavior must be derived from available evidence or marked unknown/inferred. The pilot must not fabricate implementation details.

### ADR-010 — Type-Based Schema Documentation

**Status:** Accepted

**Context:** The architecture model must be understandable to architects and engineers without requiring them to mentally resolve deeply nested references.

**Decision:** Present model contracts in readable `type` or `class` declarations in explanatory documentation. Maintain a machine-readable JSON Schema as the structural contract.

**Rationale:** Balances human readability with automated validation.

**Consequences:** The TypeScript-style documentation and actual JSON Schema must remain semantically aligned. Type declarations are documentation notation, not literal JSON Schema syntax.

## Updating Decisions

- Add a new ADR when a decision materially changes architecture, data contracts, governance, or operating behavior.
- Do not silently rewrite an accepted decision.
- Mark replaced decisions as `superseded` and reference the replacement.
- Record unresolved proposals as `proposed`; do not present them as accepted.
- Link relevant ADRs from `MODEL-SPECIFICATION.md`, `GOVERNANCE.md`, or other affected documents.
