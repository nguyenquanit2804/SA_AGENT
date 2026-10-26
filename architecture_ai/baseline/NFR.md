# Non-Functional Requirements (NFR)

## 1. Purpose

Define the quality attributes and operational requirements of the Architecture Operating Platform.

## 2. Initial Targets

The following are **proposed initial targets** for the pilot, to be confirmed against actual workload and infrastructure.

| Area | Requirement |
|---|---|
| Availability | Target 99.5% monthly availability for core platform services, excluding approved maintenance |
| Interactive response | P95 ≤ 3 seconds for ordinary model queries and navigation |
| Validation | P95 ≤ 5 seconds for models up to 5,000 entities and 20,000 relationships |
| Model scale | Initial target: 10,000 entities and 50,000 relationships per architecture model |
| Concurrency | Support at least 50 concurrent interactive users in the pilot |
| Recovery Point Objective | Target RPO ≤ 24 hours |
| Recovery Time Objective | Target RTO ≤ 8 hours |
| Security | Enforce authentication, role-based authorization, least privilege, and auditability |
| Data integrity | No silent loss or overwrite of approved baselines |
| Traceability | Every accepted discovered fact must retain its evidence traceability where applicable |
| Observability | Centralized logs, metrics, traces, health checks, and actionable alerts |
| Maintainability | Versioned schemas, rules, workflows, APIs, and migration procedures |

These targets are not production commitments until load testing, architecture review, and business approval are complete.

## 3. Functional Quality Requirements

### Performance and scalability
- Separate interactive operations from long-running AI and ingestion workflows.
- Execute expensive processing asynchronously where appropriate.
- Support pagination and incremental model updates.
- Measure latency, throughput, queue depth, and resource utilization.

### Reliability and recovery
- Use retries with bounded limits and backoff for transient failures.
- Make retryable workflow steps idempotent where practical.
- Preserve workflow state and report partial failures.
- Back up model baselines, evidence metadata, decisions, and audit records according to retention policy.
- Test restoration and recovery procedures.

### Security and privacy
- Enforce project-level access boundaries and least privilege.
- Protect source artifacts, evidence, models, exports, and credentials.
- Apply classification-aware access, retention, and export policies.
- Record security-sensitive operations in tamper-resistant audit logs where supported.
- Prevent unauthorized AI workflows from accessing restricted data.

### Data integrity and governance
- Approved baselines are immutable.
- Changes to an approved baseline create a new version.
- Enforce optimistic concurrency or equivalent conflict detection.
- Preserve entity IDs during compatible updates and migrations.
- Require explicit approval for exceptions to mandatory validation rules.

### Usability and accessibility
- Clearly distinguish facts, inferences, assumptions, unknowns, and unresolved conflicts.
- Explain validation findings and link them to affected model elements.
- Provide understandable diffs before applying changes.
- Support keyboard navigation and accessible interface patterns.

### Interoperability and portability
- Use documented APIs and standard structured formats where practical.
- Avoid coupling the core model to one AI provider, storage engine, or diagramming tool.
- Support export and import with schema-version identification.
- Provide explicit handling for unsupported or lossy transformations.

## 4. Measurement and Acceptance

- NFRs must be verified through automated tests, load tests, security assessments, and operational exercises as applicable.
- Report target, measured result, test conditions, and pass/fail status.
- Revisit targets before production rollout and after significant workload changes.
