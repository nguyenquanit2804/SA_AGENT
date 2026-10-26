# Architecture View Specifications

**Version:** 0.2  
**Status:** Draft for Implementation

## 1. Purpose

Define standard architecture views as deterministic projections of the canonical architecture model. A view presents selected architecture semantics; it does not become a second source of truth for those semantics.

## 2. Canonical Views

| ID | View | Purpose |
|---|---|---|
| V01 | Application View | Show actors, system boundaries, applications, components, backend services, and relevant data stores and external systems. |
| V02 | Component Integration View | Show architecturally significant component and service interactions within a defined scope. |
| V03 | Service Capability View | Show services, their capabilities, and service grouping by domain. |
| V04 | Deployment View | Show deployment topology, production/DR placement, targets, replicas, and versions where available. |
| V05 | Sequence View | Show interactions and control flow for a specific Use Case and Flow. |
| V06 | Logical ERD | Show logical Data Entities, key attributes, relationships, and cardinalities. |

## 3. Projection Rules

- Each view has an explicit scope, entity selection, relationship selection, layout conventions, and rendering format.
- Projection and diagram generation must be deterministic for identical model, view specification, and theme inputs.
- Views must not invent relationships or implementation details.
- Unsupported or unavailable information must be omitted or explicitly marked as unknown, as appropriate.
- Sequence views represent logical interactions, not API method signatures, DTOs, or HTTP status codes.
- Logical ERDs must not imply physical database schemas or implementation constraints that are absent from the model.

## 4. Model and Presentation Lifecycle

1. Generate a view from the architecture model.
2. Allow an SA to refine the view presentation.
3. Preserve approved manual presentation changes during subsequent updates.
4. When the model changes, update the existing view rather than blindly regenerating over manual refinements.
5. Detect and report semantic inconsistencies between the view and the model.
6. Require explicit approval for proposed semantic model changes.

The model remains authoritative for architecture semantics. A refined Mermaid file is authoritative for the presentation of its individual view, within the approved synchronization policy.

## 5. Rendering

The engine must support Mermaid source generation, syntax validation, SVG/PNG rendering, stable element identifiers, and consistent themes.

Diff views should distinguish added, changed, removed, and unchanged elements without permanently storing change status on core architecture entities.

## 6. Pilot Application

Apply relevant views to the Mobile Banking — ePayment — Core Banking — NAPAS transfer journey. Generate a view only when the required evidence and model elements are available.
