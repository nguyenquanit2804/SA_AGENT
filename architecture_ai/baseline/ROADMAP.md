# Architecture AI Platform — Product Roadmap

**Version:** 0.2  
**Status:** Draft for Implementation

## 1. Delivery Strategy

Deliver value incrementally, starting with brownfield architecture discovery and an approved architecture baseline. Validate the end-to-end workflow through a real banking use case before expanding into architecture design, conformance, and enterprise-wide intelligence.

The roadmap defines capability sequencing, not a commitment to implement every URD sequentially.

## 2. Release Plan

### R1 — Architecture Discovery & Baseline

**Objective:** Establish a trustworthy, reviewable architecture baseline from existing systems.

- URD-01: Project & Architecture Workspace Management
- URD-02: Architecture Source Ingestion & Evidence Management
- URD-03: AI-powered Architecture Reverse Engineering
- URD-04: Architecture Model & Relationship Management
- URD-05: Architecture View Generation & Synchronization
- URD-06: AI-assisted Architecture Review Workspace
- URD-07: Architecture Versioning, Decisions & Baseline Governance

**Exit outcome:** An SA-approved architecture baseline can be created from available evidence, validated, visualized, versioned, and maintained.

### R2 — Architecture Design & Intelligence

**Objective:** Support architecture design and reasoning using existing architecture context.

- URD-08: Requirement Ingestion & Analysis
- URD-09: Architecture Context & Capability Discovery
- URD-10: AI-assisted Solution Architecture Design
- URD-11: Architecture Data Modeling & ERD Design
- URD-12: Architecture Assessment & Deliverable Generation

### R3 — Architecture Conformance & Drift

**Objective:** Compare implementation evidence against approved architecture and standards.

- URD-13: Implementation Architecture Discovery
- URD-14: Architecture Conformance & Standards Checking
- URD-15: Architecture Drift, Findings & Exception Management
- URD-16: Architecture Remediation & Change Synchronization

### R4 — Enterprise Architecture Intelligence & Governance

**Objective:** Enable cross-system and portfolio-level architecture intelligence.

- URD-17: Enterprise Architecture Repository & Capability Catalog
- URD-18: Enterprise Architecture Impact & Portfolio Analysis
- URD-19: Architecture Governance, Standards & Metrics

### R5 — Architecture Operating Platform

**Objective:** Extend architecture workflows across organizational roles and AI agents.

- URD-20: AI-native Architecture Operating Workflows

The scope of URD-20 will be refined before implementation and decomposed if necessary.

## 3. Pilot

**Pilot:** Mobile Banking — NAPAS Interbank Transfer.

**Business journey:** Mobile Banking → ePayment → Core Banking → NAPAS.

The pilot will validate source discovery, evidence-based reverse engineering, architecture modeling, SA review, validation, view generation, and baseline governance across the journey.

The actual interaction patterns, system internals, and available evidence must be discovered rather than assumed.

## 4. Delivery Principles

- Complete an end-to-end vertical slice before broadening functionality.
- Prioritize R1 and the pilot; do not implement all roadmap releases upfront.
- Reuse baseline contracts, validation rules, and test fixtures across URDs.
- Gate progression on measurable acceptance criteria.
- Defer capabilities that are not required to prove the pilot outcome.
