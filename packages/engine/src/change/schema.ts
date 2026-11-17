// Evidence layer (EVIDENCE-SPECIFICATION.md §3) and change sets (VERSIONING-AND-CHANGE.md §4,
// AI-WORKFLOWS.md §4). Evidence lives beside the model, never inside it; a change set is the
// only way a proposal reaches the model.
import { z } from "zod";
import { EntityType } from "../schema.js";
import { ChangeItemReview, ReviewRecord } from "../governance/schema.js";

const Id = z.string().min(1);

export const SourceArtifact = z.strictObject({
  id: Id,
  project_id: Id,
  name: z.string().min(1),
  source_type: z.enum([
    "document",
    "diagram",
    "spreadsheet",
    "source_code",
    "configuration",
    "api_specification",
    "database_schema",
    "log",
    "other",
  ]),
  uri: z.string().optional(),
  checksum: z.string().optional(),
  version: z.string().optional(),
  ingested_at: z.string().min(1),
  classification: z.string().optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export const EvidenceFragment = z.strictObject({
  id: Id,
  artifact_id: Id,
  locator: z.strictObject({
    type: z.enum(["page", "section", "sheet_range", "code_location", "diagram_region", "json_path", "text_span", "other"]),
    value: z.string().min(1),
  }),
  excerpt: z.string().optional(),
  content_hash: z.string().optional(),
});

export const Assessment = z.enum(["fact", "inference", "assumption", "unknown"]);

/** Entity or relationship reference. The spec leaves RelationshipRef open; here it is `{ type: Relationship, id }`. */
export const ChangeTarget = z.strictObject({ type: z.union([EntityType, z.literal("Relationship")]), id: Id });

export const DiscoveryAssertion = z.strictObject({
  id: Id,
  project_id: Id,
  subject: ChangeTarget.optional(),
  predicate: z.string().min(1),
  proposed_value: z.unknown(),
  evidence_ids: z.array(Id),
  assessment: Assessment,
  confidence: z.number().min(0).max(1).optional(),
  status: z.enum(["proposed", "accepted", "rejected", "needs_clarification"]),
  rationale: z.string().optional(),
  created_at: z.string().min(1),
});

export const EvidenceBundle = z.strictObject({
  artifacts: z.array(SourceArtifact).default([]),
  fragments: z.array(EvidenceFragment).default([]),
  assertions: z.array(DiscoveryAssertion).default([]),
});

/**
 * One operation on one element. `after` is the whole element (not a patch), `before` the whole
 * element as the proposer saw it: apply refuses when the model no longer matches `before`.
 */
export const ArchitectureChange = z.strictObject({
  id: Id,
  target: ChangeTarget,
  operation: z.enum(["create", "update", "delete"]),
  before: z.unknown().optional(),
  after: z.unknown().optional(),
  assertion_ids: z.array(Id),
  evidence_ids: z.array(Id),
  rationale: z.string().min(1),
});

export const ChangeSet = z.strictObject({
  id: Id,
  project_id: Id,
  /** Model fingerprint (`archi doc` / modelFingerprint) the changes were proposed against. */
  base_version: z.string().min(1),
  changes: z.array(ArchitectureChange).min(1),
  status: z.enum(["proposed", "in_review", "approved", "rejected", "applied"]),
  created_by: z.string().min(1),
  created_at: z.string().min(1),
  reviewed_by: z.string().optional(),
  approved_by: z.string().optional(),
  applied_version: z.string().optional(),
  /** Review decisions, oldest first (GOVERNANCE.md §4). Appended by `archi change review`, never edited. */
  reviews: z.array(ReviewRecord).optional(),
  /** Per-change decisions, oldest first. The latest one whose change_hash matches the change counts. */
  item_reviews: z.array(ChangeItemReview).optional(),
  /** New evidence records introduced by this change set; merged into the evidence store on apply. */
  evidence: EvidenceBundle.optional(),
});

export type SourceArtifact = z.infer<typeof SourceArtifact>;
export type EvidenceFragment = z.infer<typeof EvidenceFragment>;
export type DiscoveryAssertion = z.infer<typeof DiscoveryAssertion>;
export type EvidenceBundle = z.infer<typeof EvidenceBundle>;
export type ChangeTarget = z.infer<typeof ChangeTarget>;
export type ArchitectureChange = z.infer<typeof ArchitectureChange>;
export type ChangeSet = z.infer<typeof ChangeSet>;

/** JSON Schema for change-set files, for producers such as AI skills and extractors. */
export function changeSetJsonSchema(): unknown {
  return z.toJSONSchema(ChangeSet, { target: "draft-2020-12", io: "input" });
}
