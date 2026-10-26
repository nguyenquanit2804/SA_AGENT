# Architecture AI Platform — Product Scope

**Version:** 0.2  
**Status:** Draft for Implementation

## 1. Scope of the Initial Release

R1 focuses on discovering existing architecture, establishing a trusted baseline, and enabling SA-controlled maintenance.

### In Scope

- Project and architecture workspace management.
- Ingestion of available source code, architecture documents, diagrams, API specifications, configuration files, and other relevant evidence.
- AI-assisted extraction of architectural facts and inference of architecture elements and relationships.
- A structured, machine-readable architecture model with explicit schema, relationship definitions, and validation rules.
- Evidence traceability, confidence, and distinction between facts, inferences, and unknowns.
- SA review and editing of proposed architecture changes.
- Architecture validation, diff, versioning, approval, and baseline management.
- Deterministic generation and controlled synchronization of architecture views.
- CLI, skills, and workflow commands usable by mainstream coding agents.
- Architecture context retrieval for supported entities and scopes.

### Out of Scope for R1

- Full enterprise-wide architecture inventory and portfolio analytics.
- Continuous runtime discovery and automated production monitoring.
- Comprehensive implementation conformance and drift management.
- Full greenfield architecture design automation.
- Autonomous application or production changes.
- A mandatory centralized database or web UI unless justified by validated requirements.
- Replacement of source repositories, API catalogs, CMDBs, or existing systems of record.

These capabilities may be introduced in later releases as defined in the roadmap.

## 2. Pilot Scope

**Use case:** NAPAS interbank transfer.

**Systems in scope:**
1. Mobile Banking
2. ePayment
3. Core Banking
4. NAPAS

The pilot covers the business journey across these systems, including relevant applications, components, services, capabilities, interfaces, events, data, stores, flows, and deployment information where supported by evidence.

### Pilot Deliverables

- Evidence inventory and traceability.
- Proposed architecture model with explicit uncertainties.
- SA-reviewed and approved architecture baseline.
- Applicable architecture views, including integration, sequence, deployment, and logical data views where evidence permits.
- Validation results, review findings, and model/view diffs.
- Versioned artifacts suitable for Git and coding-agent consumption.
- Automated tests demonstrating the end-to-end workflow.

## 3. Scope Constraints

- System names define the pilot boundary, not the complete set of entities that must be modeled.
- Actual architecture and interaction patterns must be derived from available evidence and SA confirmation.
- Missing access or evidence must be reported explicitly.
- External-system internals must not be invented.
- Only authorized evidence may be ingested and processed.
- The pilot is not complete merely because diagrams can be generated; the resulting baseline must be reviewable, traceable, and validated.

## 4. Expansion Criteria

Expand beyond R1 when the pilot demonstrates reliable discovery, manageable SA review effort, consistent model and view maintenance, and reproducible validation.
