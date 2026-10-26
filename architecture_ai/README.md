# Architecture Operating Platform

**AI-native Architecture Engineering & Governance Platform**

An AI-native platform that helps solution architects discover existing architectures, design target architectures, validate implementations against approved baselines, and govern architecture changes through evidence, deterministic validation, and human approval.

> **Product principle:** The Architecture Model is the semantic source of truth. Diagrams and documents are generated views of the model. AI proposes; deterministic engines validate; authorized humans approve.

## 1. Product Vision

Architecture work in a large bank is distributed across documents, diagrams, source code, configuration, repositories, and individual knowledge. These artifacts are often inconsistent, difficult to maintain, and disconnected from actual implementation.

Architecture Operating Platform aims to establish a governed architecture lifecycle in which architecture information can be discovered, structured, designed, validated, and continuously maintained.

The platform is designed to:

- Reverse-engineer existing architecture from available evidence.
- Maintain a canonical, versioned Architecture Model.
- Generate and synchronize architecture views and deliverables.
- Support requirements analysis, solution design, and data modeling.
- Discover implementation architecture and assess conformance.
- Detect architecture drift and manage findings, exceptions, and remediation.
- Establish traceability from requirements and evidence through architecture decisions to implementation verification.

### Target users

- Solution Architects
- Application and Platform Architects
- Enterprise Architects
- Architecture Governance and Model Stewards
- Implementation teams participating in architecture conformance and remediation

### Initial pilot

**Mobile Banking — NAPAS Interbank Transfer**

The pilot focuses on reverse-engineering and governing an existing transaction flow across Mobile Banking, ePayment, Core Banking, and NAPAS. Actual interactions, APIs, callbacks, events, and data mappings must be supported by evidence or explicitly marked as unknown or inferred.

## 2. Product Principles

1. **Model-first:** The canonical Architecture Model is the semantic source of truth.
2. **Evidence-backed:** Architecture assertions should be traceable to their sources wherever evidence is available.
3. **AI-assisted, human-governed:** AI produces candidates and recommendations; it does not approve architecture baselines or exceptions.
4. **Deterministic validation:** Structural integrity, relationship constraints, and configured standards are checked by deterministic rules wherever possible.
5. **Immutable approved baselines:** Approved baselines are never silently overwritten. Changes create new versions.
6. **Explicit uncertainty:** Facts, inferences, assumptions, and unknowns must remain distinguishable.
7. **Controlled synchronization:** Changes to models, views, documents, and implementation are managed through explicit workflows.
8. **Progressive delivery:** Deliver useful capabilities incrementally without requiring the entire operating platform to exist in the first release.
9. **Technology independence:** Keep the semantic model, validation rules, and governance lifecycle independent of a particular AI model, vendor, or diagram renderer.
10. **Bank-grade governance:** Apply access control, classification, auditability, approval authority, and traceability throughout the lifecycle.

## 3. Release Roadmap

| Release | Name | Primary outcome |
|---|---|---|
| R1 | Architecture Discovery & Baseline | Discover existing architecture, review evidence, manage the canonical model, generate views, and publish governed baselines. |
| R2 | Architecture Design & Intelligence | Analyze requirements, discover architecture context, design solution options, model data, assess architecture, and generate deliverables. |
| R3 | Architecture Conformance & Drift | Discover implementation architecture, check standards, detect drift, manage findings and exceptions, and verify remediation. |
| R4 | Enterprise Architecture Intelligence & Governance | Build enterprise-level architecture intelligence, capability and portfolio views, impact analysis, governance, and metrics. |
| R5 | Architecture Operating Platform | Orchestrate AI-native architecture workflows across the architecture lifecycle and integrate with organizational operating processes. |

The roadmap describes the intended product direction. Release scope and acceptance remain subject to the relevant URDs and approved delivery plans.

## 4. Requirements Index

### R1 — Architecture Discovery & Baseline

| ID | URD | Purpose |
|---|---|---|
| URD-01 | Project & Architecture Workspace Management | Manage architecture projects, scope, members, and workspace state. |
| URD-02 | Architecture Source Ingestion & Evidence Management | Ingest source artifacts and manage traceable evidence. |
| URD-03 | AI-powered Architecture Reverse Engineering | Discover candidate architecture entities, relationships, and flows. |
| URD-04 | Architecture Model & Relationship Management | Manage the canonical model and enforce structural and semantic rules. |
| URD-05 | Architecture View Generation & Synchronization | Generate model-backed architecture views and track synchronization. |
| URD-06 | AI-assisted Architecture Review Workspace | Review evidence, proposals, diffs, and validation findings. |
| URD-07 | Architecture Versioning, Decisions & Baseline Governance | Manage architecture decisions, versioning, approvals, and immutable baselines. |

### R2 — Architecture Design & Intelligence

| ID | URD | Purpose |
|---|---|---|
| URD-08 | Requirement Ingestion & Analysis | Structure requirements, identify ambiguity and conflicts, and maintain traceability. |
| URD-09 | Architecture Context & Capability Discovery | Discover relevant capabilities, reusable assets, systems, standards, and constraints. |
| URD-10 | AI-assisted Solution Architecture Design | Generate and compare solution options and candidate architecture models. |
| URD-11 | Architecture Data Modeling & ERD Design | Design logical data models and generate consistent ERDs. |
| URD-12 | Architecture Assessment & Deliverable Generation | Assess architecture coverage and standards, then generate traceable deliverables. |

### R3 — Architecture Conformance & Drift

| ID | URD | Purpose |
|---|---|---|
| URD-13 | Implementation Architecture Discovery | Discover implementation architecture from source, configuration, deployment, and authorized runtime evidence. |
| URD-14 | Architecture Conformance & Standards Checking | Evaluate architecture against approved baselines and versioned standards. |
| URD-15 | Architecture Drift, Findings & Exception Management | Classify drift, manage findings and exceptions, and track ownership and closure. |
| URD-16 | Architecture Remediation & Change Synchronization | Propose remediation, govern model changes, synchronize artifacts, and verify outcomes. |

### R4 and R5

Detailed requirements are maintained in `ROADMAP.md` and the corresponding URDs as they are defined and approved.

## 5. High-Level Architecture

The platform separates the semantic model, AI workflows, deterministic engines, and governance controls.

```mermaid
flowchart TB
    Sources["Architecture Sources<br/>Documents, Diagrams, Code,<br/>Configuration, Requirements"]
    Discovery["AI Discovery & Design Workflows"]
    Evidence["Evidence & Assertions"]
    Model["Canonical Architecture Model"]
    Engine["Deterministic Engines<br/>Schema, Relationships, Validation"]
    Views["Views & Deliverables<br/>Mermaid, ERD, SAD"]
    Governance["Review, Decisions,<br/>Approval & Versioning"]
    Implementation["Implementation Sources<br/>CI/CD, IaC, Runtime Inventory"]
    Conformance["Conformance & Drift Engine"]
    Findings["Findings, Exceptions<br/>& Remediation"]

    Sources --> Discovery
    Discovery --> Evidence
    Evidence --> Model
    Model --> Engine
    Engine --> Views
    Model --> Governance
    Implementation --> Conformance
    Model --> Conformance
    Conformance --> Findings
    Findings --> Governance
    Governance -->|"Approved changes"| Model
```

This diagram is conceptual. It does not prescribe a specific deployment topology, programming language, database, AI provider, or workflow engine.

### Core logical components

- **Project and workspace management:** Organizes architecture scope and access.
- **Source and evidence management:** Preserves provenance, source versions, and evidence locators.
- **AI workflow layer:** Supports discovery, analysis, design, assessment, and remediation proposals.
- **Canonical model service:** Manages typed entities and canonical relationships.
- **Deterministic engine:** Validates schema, references, relationship constraints, lifecycle rules, and configured standards.
- **View and deliverable generation:** Generates model-backed diagrams, ERDs, architecture documents, and traceability matrices.
- **Governance and versioning:** Controls review, approval, baseline publication, decisions, and exceptions.
- **Implementation discovery and conformance:** Builds implementation snapshots and compares them with approved baselines.
- **Integration layer:** Connects authorized repositories, source systems, engineering tools, and organizational workflows.

These are logical responsibilities, not necessarily separate deployable services in the initial implementation.

## 6. Canonical Architecture Model

The current model baseline is **v0.2**, comprising 13 entity types and 23 canonical relationship catalogue entries.

### 6.1 Entity types

| # | Entity type | Purpose |
|---:|---|---|
| 1 | `System` | Internal or external systems and platforms. |
| 2 | `Application` | Applications such as mobile, web, and backend applications. |
| 3 | `ApplicationComponent` | Application modules, frontend shells, micro-frontends, and shared libraries. |
| 4 | `Service` | Services that provide or consume capabilities. |
| 5 | `ServiceCapability` | A capability exposed by a service. |
| 6 | `Interface` | An API, event interface, messaging interface, or other service contract. |
| 7 | `Event` | Domain, integration, or system events. |
| 8 | `DataEntity` | A logical data concept and its attributes. |
| 9 | `DataStore` | A logical representation of a data storage resource. |
| 10 | `Actor` | A human, application, or system participating in a use case. |
| 11 | `UseCase` | A business or system use case. |
| 12 | `Flow` | A main, alternate, or exception process flow associated with a use case. |
| 13 | `FlowStep` | A step in a flow, including actions, invocations, conditions, events, and waits. |

### 6.2 Canonical relationship catalogue

The 23 relationship entries are grouped below for readability. The individual relationship definitions, endpoint types, cardinalities, and attributes are governed by `relationships.yaml`.

| IDs | Relationship | Meaning |
|---|---|---|
| R01–R04, R17 | `contains` | Structural containment of applications, services, data stores, components, and flow steps. |
| R05 | `uses` | An application component uses a service. |
| R06 | `depends-on` | An application component depends on another component. |
| R07 | `provides` | A service provides a service capability. |
| R08 | `exposed-by` | A service capability is exposed through an interface. |
| R09 | `calls` | A service calls another service or system. |
| R10 | `owns` | A service owns a logical data entity. |
| R11 | `accesses` | A service accesses a data store. |
| R12 | `stored-in` | A logical data entity is stored in a data store. |
| R13 | `publishes` | A service or system publishes an event. |
| R14 | `subscribes` | A service or system subscribes to an event. |
| R15 | `participates-in` | An actor participates in a use case. |
| R16 | `realized-by` | A use case is realized by one or more flows. |
| R18 | `invokes` | A flow step invokes a service capability. |
| R19 | `triggers` | A flow step triggers an event. |
| R20 | `reads` | A flow step reads a logical data entity. |
| R21 | `writes` | A flow step writes a logical data entity. |
| R22 | `transitions-to` | A flow step transitions to another step in the same flow. |
| R23 | `relates-to` | A logical data entity relates to another logical data entity. |

**Modeling rules:**

- Cross-entity relationships belong in the canonical `Relationship[]` collection, not duplicated in entity fields.
- Intrinsic flow-step attributes, such as conditions and wait behavior, belong on `FlowStep`.
- Deployment metadata and deployment topology are separate from the 13 core entity types.
- `DataEntity` represents a logical data concept; `DataStore` represents storage.
- Missing information must remain explicitly unknown or unresolved rather than being invented.

## 7. Evidence, Validation & Governance

### Evidence and discovery

The discovery workflow follows:

`Source Artifact → Evidence Fragment → Discovery Assertion → Proposed Model Change`

Assertions distinguish `fact`, `inference`, `assumption`, and `unknown`. Proposals must retain relevant evidence references, rationale, and provenance.

### Validation lifecycle

The model supports three validation profiles:

- **`draft`:** Incomplete discovery is allowed, but schema errors, invalid enums, duplicate IDs, dangling references, and invalid endpoint types are not.
- **`review`:** The model must meet stronger consistency and completeness requirements before review can progress.
- **`approved`:** The model must meet baseline completeness requirements, with only explicitly authorized exceptions where policy permits.

The actual checks and severities are defined in the validation rules, not improvised by an AI workflow.

### Approval and baseline management

- AI-generated proposals cannot approve or publish a baseline.
- A proposal being accepted does not automatically mean the baseline is approved.
- Approved baselines are immutable; changes create new versions.
- Rollback creates a new version rather than deleting history.
- Findings, exceptions, and decisions must retain their audit trail.

### R3 conformance lifecycle

`Approved Baseline → Implementation Snapshot → Conformance Assessment → Drift Finding → Exception or Remediation → Verification`

A lack of evidence must not be interpreted as proof of conformance. An approved exception does not erase the original finding.

## 8. Repository Structure

The repository is organized around product requirements, the canonical model, AI workflows, deterministic engines, and generated views.

```text
.
├── README.md
├── baseline/
│   ├── PRODUCT.md
│   ├── ROADMAP.md
│   ├── SCOPE.md
│   ├── URD-INDEX.md
│   ├── ARCHITECTURE.md
│   ├── MODEL-SPECIFICATION.md
│   ├── architecture.schema.json
│   ├── relationships.yaml
│   ├── validation-rules.yaml
│   ├── VIEW-SPECIFICATIONS.md
│   ├── EVIDENCE-SPECIFICATION.md
│   ├── AI-WORKFLOWS.md
│   ├── GOVERNANCE.md
│   ├── SECURITY-AND-DATA-GOVERNANCE.md
│   ├── VERSIONING-AND-CHANGE.md
│   ├── ENGINEERING-STANDARDS.md
│   ├── NFR.md
│   ├── TEST-STRATEGY.md
│   ├── GLOSSARY.md
│   ├── DECISION-LOG.md
├── urds/
│   ├── r1
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-01.md
│   │   ├── ...
│   │   ├── URD-07.md
│   ├── r2
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-08.md
│   │   ├── ...
│   │   ├── URD-12.md
│   ├── r3
│   │   ├── Cross-URD Requirements.md
│   │   ├── URD-13.md
│   │   ├── ...
│   │   └── URD-16.md
├── model/
├── skills/
├── workflows/
├── engine/
├── views/
├── examples/
└── tests/
```

This is the intended logical structure. Individual directories and URD files should be created as implementation and documentation are organized; their presence must not be assumed solely from this listing.

### Key documents

| Document | Responsibility |
|---|---|
| `PRODUCT.md` | Product vision, principles, and intended users. |
| `ROADMAP.md` | Release roadmap and delivery sequencing. |
| `SCOPE.md` | In-scope, out-of-scope, and release boundaries. |
| `URD-INDEX.md` | Index of URDs and their release mapping. |
| `ARCHITECTURE.md` | Logical architecture and major design decisions. |
| `MODEL-SPECIFICATION.md` | Canonical model semantics and entity definitions. |
| `architecture.schema.json` | Machine-readable schema for model validation. |
| `relationships.yaml` | Canonical relationship definitions and constraints. |
| `validation-rules.yaml` | Deterministic validation rules and lifecycle profiles. |
| `VIEW-SPECIFICATIONS.md` | Supported views and generation/synchronization rules. |
| `EVIDENCE-SPECIFICATION.md` | Source artifacts, evidence fragments, and provenance. |
| `AI-WORKFLOWS.md` | AI-assisted workflows and proposal boundaries. |
| `GOVERNANCE.md` | Review, approval, baseline, and exception governance. |
| `SECURITY-AND-DATA-GOVERNANCE.md` | Access control, classification, privacy, and audit requirements. |
| `VERSIONING-AND-CHANGE.md` | Versioning, ChangeSets, conflict handling, and migration. |
| `ENGINEERING-STANDARDS.md` | Engineering conventions and implementation quality. |
| `NFR.md` | Non-functional requirements and measurable targets. |
| `TEST-STRATEGY.md` | Unit, integration, validation, workflow, and acceptance testing. |
| `GLOSSARY.md` | Canonical terminology. |
| `DECISION-LOG.md` | Architecture and product decisions with rationale. |

## 9. Engineering and Quality Principles

### AI and deterministic responsibilities

Use AI where interpretation, synthesis, or reasoning is needed:

- Extracting architecture information from unstructured sources.
- Proposing candidate entities, relationships, and flows.
- Analyzing requirements and comparing solution options.
- Explaining findings and proposing remediation.

Use deterministic logic wherever correctness can be expressed as explicit rules:

- Schema and relationship validation.
- ID and reference integrity.
- Cardinality and lifecycle constraints.
- Version diffs and ChangeSet application.
- Approval authorization and baseline immutability.
- Rule execution and reproducible assessment metadata.

AI output must pass structural validation before entering the governed review workflow.

### Testing

The test strategy should include:

- Schema and relationship rule tests.
- Valid and invalid model fixtures for every enabled validation rule.
- Evidence traceability and provenance tests.
- AI workflow tests for uncertainty, contradictions, and unsupported claims.
- Approval and authorization tests, including attempts to bypass governance.
- Versioning, conflict, and migration tests.
- View generation and stale-view detection tests.
- R3 conformance, exception, remediation, and verification lifecycle tests.
- End-to-end acceptance tests for the NAPAS interbank transfer pilot.

### Non-functional requirements

Performance, scale, availability, recovery, and concurrency targets are specified in `NFR.md`. Targets remain provisional until they are measured, reviewed, and approved. Performance claims must be backed by repeatable tests and recorded test conditions.

## 10. Getting Started

This repository initially serves as the product specification and engineering baseline. Application runtime, installation, deployment, and test commands should be documented when the corresponding implementation and toolchain are established.

Recommended onboarding sequence:

1. Read `PRODUCT.md`, `ROADMAP.md`, and `SCOPE.md`.
2. Review `URD-INDEX.md` and the URDs for the target release.
3. Understand `MODEL-SPECIFICATION.md`, `architecture.schema.json`, and `relationships.yaml`.
4. Review `validation-rules.yaml` and `EVIDENCE-SPECIFICATION.md`.
5. Read `AI-WORKFLOWS.md`, `GOVERNANCE.md`, and `VERSIONING-AND-CHANGE.md`.
6. Review `TEST-STRATEGY.md` and `NFR.md` before implementation.
7. Use the Mobile Banking — NAPAS Interbank Transfer pilot to verify the end-to-end workflow.

Do not assume that the repository can be installed or executed until implementation prerequisites and runnable commands are explicitly documented.

## 11. Current Status

The product specification is being developed incrementally around the R1–R5 roadmap.

- **R1:** Architecture discovery, canonical modeling, view generation, review, and baseline governance.
- **R2:** Requirement analysis, context discovery, solution design, data modeling, assessment, and deliverable generation.
- **R3:** Implementation discovery, conformance checking, drift management, exceptions, and remediation verification.
- **R4–R5:** Enterprise intelligence, governance, and architecture operating workflows.

Release completion must be determined by approved acceptance criteria and test evidence, not by the existence of documentation alone.

## 12. Related Documentation

Start with:

- `PRODUCT.md` — product vision and principles.
- `ROADMAP.md` — release sequence.
- `URD-INDEX.md` — functional requirements.
- `MODEL-SPECIFICATION.md` — canonical model.
- `ARCHITECTURE.md` — platform architecture.
- `GOVERNANCE.md` — approval and baseline controls.
- `TEST-STRATEGY.md` — verification approach.
- `DECISION-LOG.md` — recorded decisions.

