# Architecture AI Platform — URD Index

**Version:** 0.2  
**Status:** Draft for Implementation  
**Total URDs:** 20  
**Initial Pilot:** Mobile Banking — NAPAS Interbank Transfer

## 1. Purpose

This index is the authoritative catalogue of User Requirements Documents (URDs). Each URD defines the requirements, user interactions, business rules, acceptance criteria, dependencies, and traceability for a specific capability.

Baseline documents define shared product and engineering contracts. URDs must comply with these contracts and must not redefine them independently.

## 2. URD Catalogue

| ID | Release | URD Title |
|---|---|---|
| URD-01 | R1 | Project & Architecture Workspace Management |
| URD-02 | R1 | Architecture Source Ingestion & Evidence Management |
| URD-03 | R1 | AI-powered Architecture Reverse Engineering |
| URD-04 | R1 | Architecture Model & Relationship Management |
| URD-05 | R1 | Architecture View Generation & Synchronization |
| URD-06 | R1 | AI-assisted Architecture Review Workspace |
| URD-07 | R1 | Architecture Versioning, Decisions & Baseline Governance |
| URD-08 | R2 | Requirement Ingestion & Analysis |
| URD-09 | R2 | Architecture Context & Capability Discovery |
| URD-10 | R2 | AI-assisted Solution Architecture Design |
| URD-11 | R2 | Architecture Data Modeling & ERD Design |
| URD-12 | R2 | Architecture Assessment & Deliverable Generation |
| URD-13 | R3 | Implementation Architecture Discovery |
| URD-14 | R3 | Architecture Conformance & Standards Checking |
| URD-15 | R3 | Architecture Drift, Findings & Exception Management |
| URD-16 | R3 | Architecture Remediation & Change Synchronization |
| URD-17 | R4 | Enterprise Architecture Repository & Capability Catalog |
| URD-18 | R4 | Enterprise Architecture Impact & Portfolio Analysis |
| URD-19 | R4 | Architecture Governance, Standards & Metrics |
| URD-20 | R5 | AI-native Architecture Operating Workflows |

## 3. Release Objectives

- **R1 — Discovery & Baseline:** Reverse-engineer existing architecture, enable SA review, validate models, generate views, and govern approved baselines.
- **R2 — Design & Intelligence:** Support requirements analysis, architecture design, data modeling, and assessment.
- **R3 — Conformance & Drift:** Discover implementation architecture, detect violations and drift, and support remediation.
- **R4 — Enterprise Intelligence:** Enable enterprise architecture discovery, portfolio impact analysis, and governance.
- **R5 — Operating Platform:** Orchestrate architecture workflows across organizational roles and AI agents.

## 4. Initial Delivery Priority

R1 is the first implementation target. The pilot spans Mobile Banking, ePayment, Core Banking, and NAPAS for the NAPAS interbank transfer use case.

The first end-to-end delivery should prioritize the capabilities required to:

1. Establish a project workspace and ingest available evidence.
2. Propose a structured architecture model with traceable evidence.
3. Validate the model against the schema, relationships, and validation rules.
4. Enable SA review, correction, and approval.
5. Generate and maintain architecture views.
6. Version the approved baseline and verify the workflow through automated tests.

URD-01 through URD-07 are the R1 capability set, but implementation may proceed in dependency-aware vertical slices rather than strictly by URD number.

## 5. URD Requirements

Every URD must include:

- Purpose, scope, and out-of-scope items.
- Actors, use cases, and workflows.
- Functional requirements with stable IDs and priorities.
- Business rules and validation-rule references.
- Inputs, outputs, state transitions, and error handling.
- Security, authorization, audit, and data-handling requirements where applicable.
- Dependencies on other URDs and baseline contracts.
- Acceptance criteria and test scenarios.
- Traceability to product outcomes and relevant baseline documents.

## 6. Change Control

Changes to URD scope, dependencies, or acceptance criteria must be version-controlled. Changes affecting shared architecture contracts, schemas, relationships, or validation rules must also update the relevant baseline documents and regression tests.

The index tracks URD identity, release assignment, and status. Detailed requirements belong in their respective URD files.
