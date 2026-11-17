// Governance records (GOVERNANCE.md §3–4, §8; VERSIONING-AND-CHANGE.md §3): who may approve,
// review decisions on change sets, published baselines and the audit trail. All of them live in
// the workspace beside the model: governance.yaml, audit.jsonl, baselines/<version>.json.
import { z } from "zod";

const Id = z.string().min(1);

/** MODEL-SPECIFICATION ProjectRole. `architect` is the SA role. */
export const ROLES = ["project_owner", "architect", "reviewer", "approver", "model_steward", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/** MODEL-SPECIFICATION Permission. */
export const PERMISSIONS = [
  "source.read",
  "source.ingest",
  "model.read",
  "model.edit",
  "model.validate",
  "change.propose",
  "change.review",
  "baseline.approve",
  "baseline.publish",
  "audit.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** One ProjectAccessGrant: roles plus optional extra permissions, optionally time-limited. */
export const Member = z.strictObject({
  id: Id,
  roles: z.array(z.enum(ROLES)).min(1),
  /** Extra permissions on top of what the roles give. */
  permissions: z.array(z.enum(PERMISSIONS)).optional(),
  /** ISO date or date-time; after it the grant gives nothing. */
  expires_at: z.string().min(1).optional(),
  granted_by: Id.optional(),
});
export type Member = z.infer<typeof Member>;

/**
 * `<workspace>/governance.yaml`. Without it nobody can approve or publish. With `members`, access
 * is role-based and deny-by-default; without it only the approver checks apply (as before).
 * At least one approver (in `approvers` or a member with role `approver`) is required; that is
 * checked in loadGovernance.
 */
export const Governance = z.strictObject({
  /** Actor IDs allowed to approve change sets and publish baselines (Architecture Approver). */
  approvers: z.array(Id).default([]),
  members: z.array(Member).optional(),
  project_owner: Id.optional(),
  /** GOVERNANCE.md §3: one person may hold several roles only if policy allows. Default: no self-approval. */
  allow_self_approval: z.boolean().default(false),
});

export const REVIEW_ACTIONS = ["submit", "approve", "reject", "request_changes"] as const;
export const ReviewAction = z.enum(REVIEW_ACTIONS);

/** One decision on a change set, kept in the change set's `reviews` list; never removed. */
export const ReviewRecord = z.strictObject({
  id: Id,
  action: ReviewAction,
  actor: Id,
  at: z.string().min(1),
  rationale: z.string().optional(),
  /** Hash of the change set content (changes + evidence) the decision was made on. */
  content_hash: z.string().optional(),
  /** Model fingerprint the approval was checked against. */
  model_version: z.string().optional(),
});

export const ITEM_VERDICTS = ["accept", "reject", "clarify"] as const;
export const ItemVerdict = z.enum(ITEM_VERDICTS);

/**
 * One reviewer decision on a single change of a change set (URD-06 FR-06.05). Kept in the change
 * set's `item_reviews`, never removed. `change_hash` binds the verdict to the change as it was seen:
 * editing that change afterwards makes the verdict stop counting.
 */
export const ChangeItemReview = z.strictObject({
  id: Id,
  change_id: Id,
  verdict: ItemVerdict,
  actor: Id,
  at: z.string().min(1),
  rationale: z.string().optional(),
  change_hash: z.string().min(1),
});

export const BaselineRecord = z.strictObject({
  id: Id,
  project_id: Id,
  version: z.number().int().positive(),
  parent_version: z.number().int().positive().optional(),
  status: z.literal("approved"),
  /** fingerprintOf(model): the same value change sets use as base_version. */
  model_fingerprint: z.string().min(1),
  /** sha256 of the canonical JSON of the stored model. */
  model_checksum: z.string().min(1),
  created_by: Id,
  created_at: z.string().min(1),
  approved_by: Id,
  approved_at: z.string().min(1),
  rationale: z.string().min(1),
  /** Change sets applied since the parent baseline, in order. */
  change_set_ids: z.array(Id),
  /** Accepted architecture decisions at publish time (FR-07.15). Absent on baselines published before ADRs existed. */
  decision_ids: z.array(Id).optional(),
  validation: z.strictObject({ profile: z.literal("approved"), errors: z.number(), warnings: z.number() }),
  catalog: z.strictObject({ relationships_version: z.string(), rules_version: z.string() }),
});

export const BaselineFile = z.strictObject({ record: BaselineRecord, model: z.unknown() });

export type Governance = z.infer<typeof Governance>;
export type ReviewAction = z.infer<typeof ReviewAction>;
export type ReviewRecord = z.infer<typeof ReviewRecord>;
export type BaselineRecord = z.infer<typeof BaselineRecord>;
export type ItemVerdict = z.infer<typeof ItemVerdict>;
export type ChangeItemReview = z.infer<typeof ChangeItemReview>;
export type BaselineFile = z.infer<typeof BaselineFile>;

/** Actor IDs of tools and AI workflows. They may propose and submit, never decide. */
export const NON_HUMAN_ACTOR = /^(archi|skill|ai|agent|bot|llm)[:/]/i;
