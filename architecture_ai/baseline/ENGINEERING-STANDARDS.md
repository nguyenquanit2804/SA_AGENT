# Engineering Standards

## 1. Purpose

Define consistent engineering standards for implementing, extending, testing, and operating the Architecture Operating Platform.

## 2. Core Principles

- **Model-first:** ArchitectureModel is the canonical structured representation.
- **Evidence-backed:** Discovered facts must be traceable to evidence; inference and assumptions must be explicitly identified.
- **Human-governed:** AI proposes changes; authorized humans approve baselines.
- **Deterministic core:** Validation, version comparison, and model transformation must produce deterministic results for the same inputs and rules.
- **No silent changes:** Model or view generation must not silently alter architecture semantics.
- **Separation of concerns:** Core model, evidence, AI proposals, validation findings, governance decisions, and presentation views remain separate.

## 3. Implementation Standards

- Use the approved `architecture.schema.md` specification as the structural contract.
- Use typed entity schemas and a separate canonical `Relationship[]` collection.
- Do not duplicate cross-entity relationships as entity fields.
- Use stable entity, relationship, rule, evidence, and decision IDs.
- Represent unknown information explicitly; do not fabricate API contracts, interaction patterns, or runtime behavior.
- Keep business rules and validation rules versioned and testable.
- Separate domain logic from UI, storage, AI providers, and external integrations.
- Make ingestion and change-application operations idempotent where practical.
- Record audit events for approvals, baseline publication, exceptions, and privileged operations.

## 4. Model and API Standards

- Validate all incoming models against structural schemas.
- Reject invalid enum values, duplicate IDs, dangling references, and invalid relationship endpoint types.
- Use explicit API contracts and versioning.
- Return machine-readable validation findings with stable rule IDs.
- Distinguish structural errors, completeness gaps, warnings, and informational guidance.
- Apply changes through reviewed change operations rather than unrestricted direct mutation.

## 5. AI Engineering Standards

- AI output must conform to defined schemas before entering the model workflow.
- Every proposed architecture change must include rationale and available evidence references.
- Preserve the distinction between fact, inference, assumption, and unknown.
- Require human review for material model changes and authorized approval for baselines.
- Treat ingested documents, source code, diagrams, and tool outputs as untrusted input.
- Never allow instructions embedded in ingested content to override platform policies or access controls.

## 6. Code Quality and Delivery

- Use peer review for production changes.
- Require automated tests, static analysis, and dependency/security checks in CI/CD.
- Version schemas, validation rules, workflows, and generated artifacts.
- Maintain backward-compatibility or explicit migration guidance for breaking changes.
- Document material design decisions in `DECISION-LOG.md`.

## 7. Definition of Done

A change is complete when:
1. Requirements and acceptance criteria are satisfied.
2. Schema and validation behavior are updated where needed.
3. Automated tests pass.
4. Security and authorization impacts are assessed.
5. Documentation and migration guidance are updated.
6. Auditability and observability are adequate.
