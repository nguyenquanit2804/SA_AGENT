# Test Strategy

## 1. Purpose

Ensure the platform produces structurally valid, semantically consistent, evidence-traceable, secure, and governable architecture models.

## 2. Test Levels

| Level | Scope |
|---|---|
| Unit | Schema handling, relationship rules, model transformations, ID generation, diff logic |
| Contract | API contracts, schema compatibility, integration boundaries |
| Integration | Database, object storage, identity provider, AI provider, ingestion pipelines |
| End-to-end | Source ingestion → discovery → review → validation → approval → baseline publication |
| Security | Authentication, authorization, isolation, prompt injection, secrets exposure, audit |
| Performance | Model loading, validation, comparison, ingestion, concurrent users, AI workflow throughput |
| Recovery | Backup restoration, interrupted workflows, retries, concurrent changes |
| User acceptance | Solution Architect review, correction, approval, and view-generation usability |

## 3. Model Validation Test Requirements

Every enabled validation rule must have:
- A stable rule ID.
- At least one valid fixture that passes.
- At least one invalid fixture that produces the expected finding.
- Expected severity by lifecycle where applicable.
- Expected affected entity or relationship references.
- Regression coverage for previously fixed defects.

Example:

```typescript
type ValidationTestCase = {
  id: string;
  rule_id: string;
  lifecycle: "draft" | "review" | "approved";
  input_fixture: string;
  expected_result: "pass" | "finding";
  expected_severity?: "error" | "warning" | "info";
};
```

## 4. Core Test Scenarios

### Schema and relationships
- Required fields, enum values, and unique IDs are enforced.
- All references resolve and relationship endpoint types are correct.
- Cardinality, ownership, and self-reference rules behave as specified.
- Draft, review, and approved lifecycle profiles produce the correct findings.
- Missing information is not incorrectly treated as a proven fact.

### Evidence and AI discovery
- Every proposed assertion references valid evidence where evidence is required.
- Fact, inference, assumption, and unknown remain distinguishable.
- Conflicting sources are surfaced rather than silently reconciled.
- Unsupported AI output is rejected or routed for clarification.
- Malicious instructions in source artifacts do not bypass platform controls.

### Change management
- Diffs correctly represent create, update, and delete operations.
- Rejected proposals do not change the canonical model.
- Unauthorized users cannot approve or publish baselines.
- Concurrent changes are detected and reconciled explicitly.
- Rollback creates a new version instead of mutating history.

### Views
- Generated views reference valid model elements.
- View generation does not change model semantics.
- Unsupported or unresolved elements are reported.
- Manually maintained views can be checked for drift.

### Deployment topology
- Topology references resolve.
- Parent relationships are acyclic.
- Connections have valid endpoints.
- Deployment targets reference existing topology nodes.

## 5. Test Data and Environments

- Maintain synthetic fixtures that cover valid, invalid, incomplete, and conflicting models.
- Do not place production secrets or sensitive source content in test fixtures.
- Keep unit tests deterministic and independent of live AI services.
- Use controlled integration tests for external providers.
- Separate development, test, staging, and production configurations.

## 6. CI/CD Gates

A release candidate must pass:
1. Schema and migration checks.
2. Unit and contract tests.
3. Validation-rule regression suite.
4. Security and dependency checks.
5. Relevant integration and end-to-end tests.
6. Performance checks against agreed NFRs.
7. Documentation and version compatibility checks.

Critical security defects, data-integrity failures, or unauthorized baseline changes block release.

## 7. Test Reporting

Each test run records:
- Build and schema versions.
- Test suite and environment.
- Pass/fail counts and failure details.
- Performance measurements where relevant.
- Known exceptions and release decision.
