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
  compensating_controls?: string;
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
