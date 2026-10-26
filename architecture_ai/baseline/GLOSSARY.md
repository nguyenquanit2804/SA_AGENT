# Glossary

## 1. Architecture Concepts

| Term | Definition |
|---|---|
| Architecture Model | Structured representation of architecture entities and their relationships |
| Architecture Entity | A typed element in the model, such as Application, Service, or DataStore |
| Relationship | A typed, directed connection between two entities |
| Relationship Catalogue | Canonical definitions of relationship types, valid endpoints, cardinality, and constraints |
| Architecture View | A projection of the canonical model for a particular audience or purpose |
| Deployment Topology | Representation of deployment and infrastructure nodes and their connections |
| Architecture Baseline | An approved, immutable version of an architecture model |
| Architecture Drift | A difference between an approved baseline and a discovered or implemented state |
| Architecture Conformance | Assessment of an architecture against approved standards, constraints, and requirements |
| Architecture Exception | An explicitly approved deviation from a rule or standard |

## 2. Core Model Entities

| Entity | Definition |
|---|---|
| System | A logical boundary representing an internal or external system |
| Application | A software application, such as a mobile app or backend application |
| ApplicationComponent | A deployable or logical component within an application |
| Service | A software service that provides behavior or processes requests |
| ServiceCapability | A business or technical capability provided by a service |
| Interface | A defined interaction boundary or contract exposed by a capability |
| Event | A named occurrence that may be published or consumed |
| DataEntity | A logical data concept with defined attributes |
| DataStore | A logical or physical storage resource |
| Actor | A human, application, or system participating in a use case |
| UseCase | A goal-oriented interaction or business scenario |
| Flow | A sequence or branching path that realizes a use case |
| FlowStep | An individual action, invocation, condition, wait, event, or parallel step within a flow |

## 3. Discovery and Evidence

| Term | Definition |
|---|---|
| Source Artifact | An ingested document, diagram, source file, configuration, API specification, or other source |
| Evidence Fragment | A traceable portion of a source artifact, identified by a locator |
| Discovery Assertion | A proposed statement about the architecture derived from evidence or analysis |
| Fact | A statement directly supported by sufficient evidence |
| Inference | A conclusion derived from evidence but not explicitly stated by the source |
| Assumption | A provisional statement adopted for analysis and requiring confirmation where material |
| Unknown | Information that is unavailable, unresolved, or not sufficiently supported |
| Confidence | An assessment of confidence in an assertion; not a substitute for evidence or approval |

## 4. Change and Governance

| Term | Definition |
|---|---|
| Proposed Change | A suggested create, update, or delete operation against the architecture model |
| ChangeSet | A grouped collection of changes reviewed and applied as a logical unit |
| Validation Finding | A machine-readable result identifying a rule violation, warning, or informational issue |
| Lifecycle Profile | The validation and completeness expectations for draft, review, or approved models |
| Architecture Decision | A recorded decision with rationale, alternatives, and consequences |
| Model Version | The version identifier of a structured architecture model |
| Schema Version | The version of the structural contract defining the model format |
| Rule ID | A stable identifier for a validation rule |
| AI Workflow | A governed sequence of AI-assisted processing steps |
| Human Approval | An explicit decision by an authorized person; AI acceptance alone does not constitute approval |

## 5. Platform Terminology Rules

- **Entity** and **relationship** refer to elements of the canonical model.
- **Evidence** supports a discovery assertion; it is not itself an approved model element.
- **Assertion acceptance** and **baseline approval** are distinct decisions.
- **Validation** checks defined structural and semantic rules; it does not prove that the model perfectly reflects reality.
- **View** is a representation of the model, not an independent source of architectural truth.
- **Deployment metadata** describes deployment targets on core entities; **deployment topology** describes the infrastructure and connectivity context.
- Use the canonical entity names and relationship IDs defined in `MODEL-SPECIFICATION.md` consistently across APIs, code, documentation, and UI.
