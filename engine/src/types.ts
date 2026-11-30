// Kiểu dữ liệu theo baseline/architecture.schema.md (v0.2) và R1-IO/00-COMMON-TYPES.md.
// Tên type, field, enum giữ nguyên tiếng Anh, khớp baseline.

export type EntityType =
  | "System" | "Application" | "ApplicationComponent" | "Service" | "ServiceCapability"
  | "Interface" | "Event" | "DataEntity" | "DataStore" | "Actor" | "UseCase" | "Flow" | "FlowStep";

export type EntityRef = { type: EntityType; id: string };
export type RelationshipRef = { id: string; catalogue_id?: string };

export type Severity = "ERROR" | "WARNING" | "INFO";
export type LifecycleProfile = "draft" | "review" | "approved";

// Model chỉ được mô tả lỏng ở đây; cấu trúc chặt do JSON Schema kiểm.
export type AnyEntity = { id: string; name?: string; [k: string]: unknown };

export type Relationship = {
  id: string;
  type: string;
  source: EntityRef;
  target: EntityRef;
  attributes?: Record<string, string | number | boolean>;
};

export type TopologyNode = { id: string; name: string; type: string; parent?: string; description?: string };
export type TopologyConnection = { from: string; to: string; type: string; description?: string };

export type ArchitectureModel = {
  model_version: string;
  metadata: { id: string; name: string; lifecycle: LifecycleProfile; [k: string]: unknown };
  entities: Record<string, AnyEntity[]>;
  relationships: Relationship[];
  deployment_topology?: { nodes: TopologyNode[]; connections: TopologyConnection[] };
};

// relationships.yaml
export type CatalogueAttribute = { type: string; required?: boolean };
export type CatalogueEntry = {
  id: string; // R01..R23
  type: string;
  name: string;
  source: EntityType | EntityType[];
  target: EntityType | EntityType[];
  cardinality: { source: string; target: string };
  attributes?: Record<string, CatalogueAttribute>;
};

// validation-rules.yaml
export type RuleDefinition = {
  id: string;
  name: string;
  description: string;
  severity: Record<LifecycleProfile, Severity>;
};

export type ValidationFinding = {
  id: string;
  rule_id: string;
  severity: Severity;
  message: string;
  affected_refs: (EntityRef | RelationshipRef)[];
  lifecycle: LifecycleProfile;
  exception_id?: string;
  evidence_ids?: string[];
};

export type ValidationReport = {
  id: string;
  project_id: string;
  model_ref: { model_version?: string; change_set_id?: string; model_checksum?: string };
  profile: LifecycleProfile;
  schema_version: string;
  rules_version: string;
  findings: ValidationFinding[];
  passed: boolean;
  executed_at: string;
  executed_by: string;
};

export type GovernanceException = {
  id: string;
  rule_id: string;
  scope: EntityRef[];
  rationale: string;
  risk_assessment: string;
  compensating_controls?: string[];
  owner: string;
  approved_by: string;
  approved_at: string;
  expires_at?: string;
  status: "active" | "expired" | "revoked";
};

// Finding thô do rule sinh ra, trước khi gán id, severity và exception.
export type RawFinding = {
  rule_id: string;
  message: string;
  affected_refs: (EntityRef | RelationshipRef)[];
};

// ---- Input của URD-06 do URD-02/03 sinh ra. Chép nguyên văn R1-IO/URD-02-IO.md, URD-03-IO.md §3.
// [baseline] EVIDENCE-SPECIFICATION.md §3
export type DataClassification = "public" | "internal" | "confidential" | "restricted";
export type SourceArtifact = {
  id: string; project_id: string; name: string;
  source_type: "document" | "diagram" | "spreadsheet" | "source_code" | "configuration" | "api_specification" | "database_schema" | "log" | "other";
  uri?: string; checksum?: string; version?: string; ingested_at: string;
  classification?: DataClassification; metadata?: Record<string, unknown>;
};
export type EvidenceFragment = {
  id: string; artifact_id: string;
  locator: { type: "page" | "section" | "sheet_range" | "code_location" | "diagram_region" | "json_path" | "text_span" | "other"; value: string };
  excerpt?: string; content_hash?: string;
};
export type AssertionStatus = "proposed" | "accepted" | "rejected" | "needs_clarification";
export type DiscoveryAssertion = {
  id: string; project_id: string; subject?: EntityRef; predicate: string; proposed_value: unknown;
  evidence_ids: string[]; assessment: "fact" | "inference" | "assumption" | "unknown"; confidence?: number;
  status: AssertionStatus; rationale?: string; created_at: string;
};
// [baseline] AI-WORKFLOWS.md §4. target nhận thêm TopologyNode như ArchitectureChange của engine.
export type ProposedModelChange = {
  id: string; project_id: string;
  target: EntityRef | RelationshipRef | { type: "TopologyNode"; id: string };
  operation: "create" | "update" | "delete"; before?: unknown; after?: unknown;
  assertion_ids: string[]; evidence_ids: string[]; rationale: string;
  validation_findings: ValidationFinding[];
  status: "proposed" | "in_review" | "accepted" | "rejected" | "applied" | "superseded";
  created_by: string; created_at: string;
};
// [từ FR] FR-03.08 + FR-03.09
export type DiscoveryIssue = {
  id: string; run_id: string;
  kind: "conflicting_sources" | "duplicate_description" | "unclear_relationship"
    | "missing_owner" | "unclear_endpoint" | "missing_flow_step" | "missing_interface_info";
  refs: (EntityRef | RelationshipRef)[]; evidence_ids: string[]; description: string;
};
