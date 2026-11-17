// Request schemas shared by the controllers. Parsing happens here, before any service call.
import { z } from "zod";
import { LIFECYCLES } from "@sa-agent/engine";
import { SAFE_ID } from "../domain/workspace.js";

export const Id = z.string().regex(SAFE_ID, "chỉ gồm chữ, số, '-' và '_'");

export const WorkspaceParams = z.object({ ws: Id });

export const ChangeSetParams = z.object({ ws: Id, id: Id });

export const ViewParams = z.object({ ws: Id, viewId: z.string() });

export const Profile = z.enum(LIFECYCLES);

/** Body for validate, check, apply and docs/generate. */
export const ProfileBody = z.strictObject({ profile: Profile.optional() });

export const DiscoverBody = z.strictObject({
  sources: z.array(z.string().min(1)).min(1).max(20),
  changeSetId: Id.optional(),
  profile: Profile.optional(),
  /** Use the server's configured AI provider instead of the deterministic analysers. */
  ai: z.boolean().optional(),
});

/** Quick RE: sources (folders, repo URLs, BRD/URD folders) and whether to use the configured AI. */
export const QuickReBody = z.strictObject({
  sources: z.array(z.string().min(1)).min(1).max(20),
  ai: z.boolean().optional(),
});

/**
 * Actor IDs as typed by the reviewer. There is no authentication yet (the server binds to loopback),
 * so this is a declared identity, recorded as-is in the change set and audit log.
 */
export const Actor = z.string().trim().min(1).max(128).regex(/^[\w.@:/-]+$/, "chỉ gồm chữ, số và . @ : / - _");

export const ApplyBody = z.strictObject({ profile: Profile.optional(), actor: Actor.optional() });

export const ReviewBody = z.strictObject({
  action: z.enum(["submit", "approve", "reject", "request_changes"]),
  actor: Actor,
  rationale: z.string().max(4000).optional(),
  profile: Profile.optional(),
});

export const ItemReviewBody = z.strictObject({
  changeId: z.string().min(1).max(128),
  verdict: z.enum(["accept", "reject", "clarify"]),
  actor: Actor,
  rationale: z.string().max(4000).optional(),
});

export const PublishBody = z.strictObject({ actor: Actor, rationale: z.string().trim().min(1).max(4000) });

export const BaselineParams = z.object({ ws: Id, version: z.coerce.number().int().positive() });

/** ADR IDs (engine DECISION_ID): letters, digits and . _ -. */
export const DecisionParams = z.object({ ws: Id, id: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/, "mã quyết định không hợp lệ") });

const Text = z.string().trim().min(1).max(8000);
const Ids = z.array(z.string().trim().min(1).max(128)).max(200);

export const ProposeDecisionBody = z.strictObject({
  actor: Actor,
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/).optional(),
  title: z.string().trim().min(1).max(300),
  context: Text,
  decision: Text,
  options_considered: z.array(z.strictObject({ name: z.string().trim().min(1).max(300), summary: z.string().max(4000).optional() })).max(20).optional(),
  rationale: z.array(Text).max(50).optional(),
  consequences: z.array(Text).max(50).optional(),
  affected_elements: Ids.optional(),
  supersedes: Ids.optional(),
  related_change_sets: Ids.optional(),
  evidence_ids: Ids.optional(),
});

export const DecideBody = z.strictObject({ action: z.enum(["accept", "reject"]), actor: Actor, rationale: z.string().max(4000).optional() });

const ProjectStatus = z.enum(["active", "on-hold", "completed", "archived"]);
const Short = z.string().trim().min(1).max(300);
const Line = z.string().trim().min(1).max(2000);
const ScopeBody = z.strictObject({
  systems: Ids.optional(),
  applications: Ids.optional(),
  flows: Ids.optional(),
  environments: z.array(Short).max(20).optional(),
  constraints: z.array(Line).max(50).optional(),
});
/** Editable project fields (engine ProjectPatch), as in project.yaml (snake_case). */
const ProjectFields = {
  name: Short.optional(),
  description: z.string().max(8000).optional(),
  business_domain: Short.optional(),
  owner: Actor.optional(),
  objectives: z.array(Line).max(50).optional(),
  status: ProjectStatus.optional(),
  scope: ScopeBody.optional(),
};
export const CreateProjectBody = z.strictObject({ ...ProjectFields, actor: Actor, rationale: z.string().max(4000).optional(), id: Id, name: Short, owner: Actor });
export const UpdateProjectBody = z.strictObject({ ...ProjectFields, actor: Actor, rationale: z.string().max(4000).optional() });
