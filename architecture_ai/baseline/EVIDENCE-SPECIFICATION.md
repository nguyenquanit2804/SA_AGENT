# Evidence Specification

## 1. Purpose

Define how architecture source materials are ingested, referenced, and converted into evidence-backed architecture assertions.

The architecture model is the source of truth for accepted architecture facts. Evidence supports those facts but does not automatically make them true.

## 2. Core Principles

- Every discovered architecture fact should reference evidence when evidence is available.
- Distinguish source facts, AI inferences, and unresolved assumptions.
- Never invent APIs, events, callbacks, interactions, deployment details, or data relationships.
- Missing evidence must remain explicitly unknown.
- Evidence and discovery assertions are separate from the canonical architecture model.
- Only approved changes may update an approved baseline.

## 3. Evidence Types

```typescript
type SourceArtifact = {
  id: string;
  project_id: string;
  name: string;
  source_type:
    | "document"
    | "diagram"
    | "spreadsheet"
    | "source_code"
    | "configuration"
    | "api_specification"
    | "database_schema"
    | "log"
    | "other";
  uri?: string;
  checksum?: string;
  version?: string;
  ingested_at: string;
  classification?: string;
  metadata?: Record<string, string>;
};

type EvidenceFragment = {
  id: string;
  artifact_id: string;
  locator: {
    type:
      | "page"
      | "section"
      | "sheet_range"
      | "code_location"
      | "diagram_region"
      | "json_path"
      | "text_span"
      | "other";
    value: string;
  };
  excerpt?: string;
  content_hash?: string;
};

type DiscoveryAssertion = {
  id: string;
  project_id: string;
  subject?: EntityRef;
  predicate: string;
  proposed_value: unknown;
  evidence_ids: string[];
  assessment: "fact" | "inference" | "assumption" | "unknown";
  confidence?: number;
  status:
    | "proposed"
    | "accepted"
    | "rejected"
    | "needs_clarification";
  rationale?: string;
  created_at: string;
};
```

`EntityRef` is defined in `MODEL-SPECIFICATION.md`.

## 4. Evidence Requirements

### 4.1 Source ingestion

For each ingested artifact:

- Assign a stable artifact ID.
- Record its source, version where available, checksum where applicable, and ingestion time.
- Preserve the original artifact or a governed reference to it.
- Apply access controls and data classification.
- Detect duplicate content where practical.

### 4.2 Evidence location

Evidence should identify the smallest practical source location that supports an assertion, such as a document section, code location, API path, spreadsheet range, or diagram region.

Store only the excerpt necessary for review. Avoid duplicating sensitive source content unnecessarily.

### 4.3 Assertion classification

| Assessment | Meaning |
|---|---|
| `fact` | Directly supported by the cited evidence |
| `inference` | Derived from evidence but not explicitly stated |
| `assumption` | Proposed to fill a gap and requires confirmation |
| `unknown` | Insufficient information to determine the value |

Confidence is a prioritization signal, not proof of correctness or approval.

### 4.4 Acceptance

An assertion may be accepted when its evidence and interpretation have been reviewed according to the project's governance policy.

Acceptance of an assertion does not automatically approve an architecture model change.

## 5. Evidence Coverage

The discovery workflow should identify:

- Model entities and relationships supported by evidence.
- Entities or relationships with incomplete evidence.
- Conflicting assertions from different sources.
- Inferences and assumptions requiring SA review.
- Unresolved references and unsupported details.

Conflicting evidence must be surfaced for resolution, not silently overwritten.

## 6. Traceability

Every proposed model change should link to its supporting assertion IDs and evidence IDs.

The system should support navigation:

`Model element → Proposed change → Assertion → Evidence fragment → Source artifact`

Where no evidence exists, the element must be explicitly marked as inferred, assumed, or unresolved in the discovery layer.

## 7. Retention and Security

Evidence retention, source access, excerpt storage, and deletion follow `SECURITY-AND-DATA-GOVERNANCE.md` and applicable organizational policies.

The architecture model must not expose source content to users who are not authorized to access it.

## 8. Acceptance Criteria

- Every evidence fragment references an existing source artifact.
- Every assertion references existing evidence IDs, when supplied.
- Conflicting assertions are detectable.
- Evidence locations are traceable to source material.
- Evidence acceptance and model approval are separate operations.
- Inferences and unknowns are not presented as confirmed architecture facts.
