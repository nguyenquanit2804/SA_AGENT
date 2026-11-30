// URD-07: version, ChangeSet lifecycle, phê duyệt, cổng publish, exception, ADR, rollback, audit, migration.
// Kiểu dữ liệu theo R1-IO/URD-07-IO.md §3 và baseline (VERSIONING-AND-CHANGE, GOVERNANCE, DECISION-LOG).
// Hàm thao tác trên một BaselineStore trong bộ nhớ; phần ghi đĩa (loadStore/saveStore) nằm cuối file.
// Vi phạm quy tắc quản trị → ném GovernanceError, store không đổi.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import type { Baseline } from "./load.ts";
import { applyChanges, diffModels, exportModel, type ChangeSet, type DiffRef } from "./model-ops.ts";
import { validate } from "./report.ts";
import { buildCtx, COLLECTIONS, matchEntry, NON_EXCEPTABLE } from "./rules.ts";
import type {
  ArchitectureModel, EntityRef, EntityType, GovernanceException, Relationship, RelationshipRef,
  ValidationFinding, ValidationReport,
} from "./types.ts";
import type { StoredView } from "./view-check.ts";
import { generateViews, modelFingerprint, toArtifact, VIEW_IDS, type ViewArtifact, type ViewId } from "./views.ts";

// ---------------------------------------------------------------- kiểu dữ liệu

// [baseline] R1-IO/00-COMMON-TYPES.md
export type ProjectRole = "project_owner" | "architect" | "reviewer" | "approver" | "model_steward" | "viewer";
export type Permission =
  | "source.read" | "source.ingest" | "model.read" | "model.edit" | "model.validate"
  | "change.propose" | "change.review" | "baseline.approve" | "baseline.publish" | "audit.read";
export type ProjectAccessGrant = {
  id: string; project_id: string; principal_id: string; role: ProjectRole;
  permissions?: Permission[]; granted_by: string; granted_at: string; expires_at?: string;
};
export type ActorKind = "human" | "ai_workflow" | "system";
export type Actor = { id: string; kind: ActorKind };
export type AuditRecord = {
  id: string; project_id: string; actor_id: string; actor_kind: ActorKind; action: string;
  target: { kind: string; id: string }; related_version?: string; rationale?: string; occurred_at: string;
};

// [baseline] VERSIONING-AND-CHANGE §3, GOVERNANCE §4, DECISION-LOG
export type VersionStatus = "draft" | "in_review" | "approved" | "superseded";
export type ArchitectureBaselineVersion = {
  id: string; project_id: string; version: string; parent_version?: string; status: VersionStatus;
  model_checksum?: string; created_by: string; created_at: string;
  approved_by?: string; approved_at?: string; change_set_id?: string;
};
export type ReviewDecision = "accept" | "reject" | "request_changes";
export type ApprovalRecord = {
  id: string; baseline_version: string; decision: ReviewDecision; reviewer_id: string; decided_at: string; rationale?: string;
};
export type DecisionStatus = "proposed" | "accepted" | "superseded" | "rejected";
export type ArchitectureDecision = {
  id: string; title: string; status: DecisionStatus; date?: string; decision_maker?: string;
  context: string; decision: string; rationale: string[]; consequences: string[]; supersedes?: string[];
};
// [baseline] AI-WORKFLOWS: lifecycle của ProposedModelChange (FR-07.05). ArchitectureChange trong ChangeSet
// không có field status nên store giữ trạng thái theo change id.
export type ProposalStatus = "proposed" | "in_review" | "accepted" | "rejected" | "applied" | "superseded";

// [từ FR] FR-07.08, FR-07.10, FR-07.14, FR-07.15
export type PublishGateResult = {
  change_set_id: string;
  validation_report_id: string;
  checks: {
    lifecycle_ok: boolean; no_uncovered_errors: boolean; mandatory_approvals_ok: boolean;
    exceptions_valid: boolean; required_views_synchronized: boolean;
  };
  passed: boolean;
  blocking_findings: string[];
};
export type ConflictReport = {
  change_set_id: string; base_version: string; current_version: string;
  conflicting_refs: (EntityRef | RelationshipRef)[];
};
export type MigrationReport = {
  from_schema_version: string; to_schema_version: string; migrated: boolean;
  errors: ValidationFinding[]; unresolved_refs: (EntityRef | RelationshipRef)[];
};
export type BaselineLink = {
  project_id: string; baseline_version: string; model_version: string;
  validation_report_id: string; decision_ids: string[]; approval_ids: string[];
};

export type BaselineStore = {
  project_id: string;
  grants: ProjectAccessGrant[];
  versions: ArchitectureBaselineVersion[];
  models: Record<string, ArchitectureModel>;     // theo version
  change_sets: ChangeSet[];
  proposal_status: Record<string, ProposalStatus>; // theo ArchitectureChange.id
  approvals: ApprovalRecord[];
  decisions: ArchitectureDecision[];
  exceptions: GovernanceException[];
  links: BaselineLink[];
  audit: AuditRecord[];
};

export type GovernanceErrorCode = "forbidden" | "not_human" | "invalid_state" | "not_found" | "invalid" | "conflict" | "gate_failed";
export class GovernanceError extends Error {
  constructor(public code: GovernanceErrorCode, message: string, public detail?: unknown) { super(message); }
}

// ---------------------------------------------------------------- quyền

// [đề xuất] Baseline chưa định nghĩa quyền mặc định theo role; Model Steward cần chốt.
// Grant có `permissions` thì dùng danh sách đó thay cho mặc định của role.
export const ROLE_PERMISSIONS: Record<ProjectRole, Permission[]> = {
  project_owner: ["source.read", "model.read", "audit.read"],
  architect: ["source.read", "source.ingest", "model.read", "model.edit", "model.validate", "change.propose"],
  reviewer: ["source.read", "model.read", "model.validate", "change.review"],
  approver: ["model.read", "model.validate", "baseline.approve", "baseline.publish", "audit.read"],
  model_steward: ["source.read", "model.read", "model.edit", "model.validate", "change.review", "baseline.publish", "audit.read"],
  viewer: ["model.read"],
};

export function permissionsOf(s: BaselineStore, principal: string, now: Date): Set<Permission> {
  const out = new Set<Permission>();
  for (const g of s.grants) {
    if (g.project_id !== s.project_id || g.principal_id !== principal) continue;
    if (g.expires_at && new Date(g.expires_at) <= now) continue;
    for (const p of g.permissions ?? ROLE_PERMISSIONS[g.role] ?? []) out.add(p);
  }
  return out;
}

export const can = (s: BaselineStore, principal: string, p: Permission, now: Date) => permissionsOf(s, principal, now).has(p);

function require(s: BaselineStore, actor: Actor, p: Permission, now: Date, humanOnly = false) {
  if (humanOnly && actor.kind !== "human") throw new GovernanceError("not_human", `${actor.id} (${actor.kind}) không được thực hiện ${p}: chỉ người có thẩm quyền mới được phê duyệt/publish.`);
  if (!can(s, actor.id, p, now)) throw new GovernanceError("forbidden", `${actor.id} không có quyền ${p} trên project ${s.project_id}.`);
}

// ---------------------------------------------------------------- store + audit

export function initStore(project_id: string, grants: ProjectAccessGrant[] = []): BaselineStore {
  return { project_id, grants, versions: [], models: {}, change_sets: [], proposal_status: {}, approvals: [], decisions: [], exceptions: [], links: [], audit: [] };
}

const seq = (n: number, w = 4) => String(n).padStart(w, "0");

function audit(s: BaselineStore, actor: Actor, action: string, target: AuditRecord["target"], now: Date, extra: { related_version?: string; rationale?: string } = {}) {
  s.audit.push({
    id: `AUD-${seq(s.audit.length + 1)}`, project_id: s.project_id, actor_id: actor.id, actor_kind: actor.kind,
    action, target,
    ...(extra.related_version ? { related_version: extra.related_version } : {}),
    ...(extra.rationale ? { rationale: extra.rationale } : {}),
    occurred_at: now.toISOString(),
  });
}

// FR-07.13: đọc audit cần audit.read.
export function listAudit(s: BaselineStore, actor: Actor, now: Date, f: { action?: string; target_id?: string } = {}): AuditRecord[] {
  require(s, actor, "audit.read", now);
  return s.audit.filter((a) => (!f.action || a.action === f.action) && (!f.target_id || a.target.id === f.target_id));
}

export function getVersion(s: BaselineStore, v: string): ArchitectureBaselineVersion {
  return s.versions.find((x) => x.version === v) ?? fail("not_found", `Không có version ${v}.`);
}
export const currentApproved = (s: BaselineStore) => s.versions.find((v) => v.status === "approved");
const fail = (code: GovernanceErrorCode, msg: string, detail?: unknown): never => { throw new GovernanceError(code, msg, detail); };
const getChangeSet = (s: BaselineStore, id: string) => s.change_sets.find((c) => c.id === id) ?? fail("not_found", `Không có ChangeSet ${id}.`);

// Bản sao để người gọi không sửa được snapshot trong store (FR-07.02).
export function versionModel(s: BaselineStore, v: string): ArchitectureModel {
  getVersion(s, v);
  return structuredClone(s.models[v]);
}

// ---------------------------------------------------------------- FR-07.01 / 07.02 version

// Tạo version draft mới. Không bao giờ sửa version đã có: mọi thay đổi là version n+1 (FR-07.02).
export function createVersion(s: BaselineStore, model: ArchitectureModel, actor: Actor, now: Date,
  opts: VersionOpts = {}): ArchitectureBaselineVersion {
  require(s, actor, "model.edit", now);
  return newVersion(s, model, actor, now, opts);
}
type VersionOpts = { change_set_id?: string; parent_version?: string; rationale?: string; action?: string };
// Không kiểm quyền; người gọi đã kiểm (rollback dùng baseline.publish).
function newVersion(s: BaselineStore, model: ArchitectureModel, actor: Actor, now: Date, opts: VersionOpts): ArchitectureBaselineVersion {
  const n = s.versions.reduce((m, v) => Math.max(m, Number(v.version) || 0), 0) + 1;
  const parent = opts.parent_version ?? currentApproved(s)?.version;
  if (parent) getVersion(s, parent);
  const v: ArchitectureBaselineVersion = {
    id: `ABV-${s.project_id}-${n}`, project_id: s.project_id, version: String(n),
    ...(parent ? { parent_version: parent } : {}), status: "draft",
    model_checksum: modelFingerprint(model), created_by: actor.id, created_at: now.toISOString(),
    ...(opts.change_set_id ? { change_set_id: opts.change_set_id } : {}),
  };
  s.versions.push(v);
  s.models[v.version] = structuredClone(model);
  audit(s, actor, opts.action ?? "version.create", { kind: "ArchitectureBaselineVersion", id: v.id }, now, { related_version: v.version, rationale: opts.rationale });
  return v;
}

// FR-07.07: draft → in_review.
export function submitVersion(s: BaselineStore, version: string, actor: Actor, now: Date): ArchitectureBaselineVersion {
  require(s, actor, "change.propose", now);
  const v = getVersion(s, version);
  if (v.status !== "draft") fail("invalid_state", `Version ${version} đang ${v.status}; chỉ version draft mới gửi review được.`);
  v.status = "in_review";
  audit(s, actor, "version.submit", { kind: "ArchitectureBaselineVersion", id: v.id }, now, { related_version: version });
  return v;
}

// ---------------------------------------------------------------- FR-07.10 conflict

// base_version khác version approved hiện tại → ConflictReport. Không tự merge (VERSIONING §8).
// conflicting_refs = target của change trùng với phần đã đổi giữa base và hiện tại.
export function checkConflict(s: BaselineStore, cs: ChangeSet): ConflictReport | undefined {
  const cur = currentApproved(s);
  if (!cur || cur.version === cs.base_version) return undefined;
  getVersion(s, cs.base_version);
  const changed = new Set(diffModels(s.models[cs.base_version], s.models[cur.version]).items.map((i) => keyOf(i.ref)));
  const refs = cs.changes.filter((c) => changed.has(keyOf(c.target as DiffRef))).map((c) => c.target as EntityRef | RelationshipRef);
  return { change_set_id: cs.id, base_version: cs.base_version, current_version: cur.version, conflicting_refs: refs };
}
const keyOf = (r: DiffRef) => ("type" in r ? `${r.type}:${r.id}` : `Rel:${r.id}`);

// ---------------------------------------------------------------- FR-07.03 / 07.05 / 07.07 ChangeSet

// Đưa ChangeSet vào store, kiểm conflict, áp dụng lên base → version mới in_review.
export function submitChangeSet(s: BaselineStore, input: ChangeSet, actor: Actor, now: Date): { change_set: ChangeSet; version: ArchitectureBaselineVersion } {
  require(s, actor, "change.propose", now);
  require(s, actor, "model.edit", now);
  if (s.change_sets.some((c) => c.id === input.id)) fail("invalid_state", `ChangeSet ${input.id} đã có trong store.`);
  if (input.status && input.status !== "proposed") fail("invalid_state", `ChangeSet mới phải ở proposed, đang ${input.status}.`);
  if (input.project_id && input.project_id !== s.project_id) fail("invalid", `ChangeSet thuộc project ${input.project_id}, không phải ${s.project_id}.`);
  getVersion(s, input.base_version);
  const conflict = checkConflict(s, input);
  if (conflict) fail("conflict", `ChangeSet ${input.id} dựa trên version ${conflict.base_version}, version approved hiện tại là ${conflict.current_version}. Cần reconcile.`, conflict);
  const r = applyChanges(s.models[input.base_version], input.changes);
  if (r.problems.length) fail("invalid", `Không áp dụng được ChangeSet ${input.id}: ${r.problems.map((p) => `${p.change_id} ${p.kind}`).join(", ")}.`, r.problems);
  const cs: ChangeSet = { ...structuredClone(input), project_id: s.project_id, status: "in_review", created_by: input.created_by ?? actor.id, created_at: input.created_at ?? now.toISOString() };
  s.change_sets.push(cs);
  audit(s, actor, "change.propose", { kind: "ChangeSet", id: cs.id }, now, { related_version: cs.base_version });
  for (const c of cs.changes) s.proposal_status[c.id] = "in_review";
  const v = createVersion(s, r.model, actor, now, { change_set_id: cs.id, parent_version: cs.base_version });
  submitVersion(s, v.version, actor, now);
  return { change_set: cs, version: v };
}

// Review ChangeSet (change.review, chỉ người). Quyền này không bao quyền phê duyệt baseline.
export function reviewChangeSet(s: BaselineStore, id: string, decision: "approve" | "reject", actor: Actor, now: Date, rationale?: string): ChangeSet {
  require(s, actor, "change.review", now, true);
  const cs = getChangeSet(s, id);
  if (cs.status !== "in_review") fail("invalid_state", `ChangeSet ${id} đang ${cs.status}; chỉ review được khi in_review.`);
  cs.status = decision === "approve" ? "approved" : "rejected";
  cs.reviewed_by = actor.id;
  if (decision === "approve") cs.approved_by = actor.id;
  for (const c of cs.changes) s.proposal_status[c.id] = decision === "approve" ? "accepted" : "rejected";
  const v = s.versions.find((x) => x.change_set_id === id && x.status === "in_review");
  if (v && decision === "reject") v.status = "draft";
  audit(s, actor, "change.review", { kind: "ChangeSet", id }, now, { related_version: v?.version, rationale: `${decision}${rationale ? `: ${rationale}` : ""}` });
  return cs;
}

// ---------------------------------------------------------------- FR-07.09 approval

export function recordApproval(s: BaselineStore, version: string, decision: ReviewDecision, actor: Actor, now: Date, rationale?: string): ApprovalRecord {
  require(s, actor, "baseline.approve", now, true);
  const v = getVersion(s, version);
  if (v.status !== "in_review") fail("invalid_state", `Version ${version} đang ${v.status}; chỉ phê duyệt được version in_review.`);
  if (decision !== "accept" && !rationale?.trim()) fail("invalid", `Quyết định ${decision} cần rationale.`);
  const a: ApprovalRecord = {
    id: `APR-${s.project_id}-${seq(s.approvals.length + 1, 3)}`, baseline_version: version, decision,
    reviewer_id: actor.id, decided_at: now.toISOString(), ...(rationale ? { rationale } : {}),
  };
  s.approvals.push(a);
  audit(s, actor, "baseline.approve", { kind: "ApprovalRecord", id: a.id }, now, { related_version: version, rationale: `${decision}${rationale ? `: ${rationale}` : ""}` });
  return a;
}

// Quyết định mới nhất của từng reviewer có hiệu lực. Cần ≥1 accept từ người đang giữ baseline.approve
// (kiểm qua audit) và không còn reject / request_changes.
function approvalsOk(s: BaselineStore, version: string, now: Date): { ok: boolean; ids: string[]; reasons: string[] } {
  const latest = new Map<string, ApprovalRecord>();
  for (const a of s.approvals.filter((x) => x.baseline_version === version)) latest.set(a.reviewer_id, a);
  const reasons: string[] = [];
  const valid = [...latest.values()].filter((a) => {
    const rec = s.audit.find((r) => r.target.id === a.id && r.action === "baseline.approve");
    if (rec?.actor_kind !== "human") { reasons.push(`${a.id}: không có bản ghi audit của người phê duyệt.`); return false; }
    if (!can(s, a.reviewer_id, "baseline.approve", now)) { reasons.push(`${a.id}: ${a.reviewer_id} không còn quyền baseline.approve.`); return false; }
    return true;
  });
  for (const a of valid) if (a.decision !== "accept") reasons.push(`${a.id}: ${a.reviewer_id} ${a.decision}${a.rationale ? ` (${a.rationale})` : ""}.`);
  if (!valid.some((a) => a.decision === "accept")) reasons.push(`Version ${version} chưa có ApprovalRecord accept hợp lệ.`);
  return { ok: valid.some((a) => a.decision === "accept") && valid.every((a) => a.decision === "accept"), ids: valid.map((a) => a.id), reasons };
}

// ---------------------------------------------------------------- FR-07.12 exception

export function exceptionProblems(s: BaselineStore, e: Partial<GovernanceException>, now: Date): string[] {
  const p: string[] = [];
  if (!e.id) p.push("thiếu id");
  if (!e.rule_id) p.push("thiếu rule_id");
  else if (NON_EXCEPTABLE.has(e.rule_id)) p.push(`rule ${e.rule_id} không được phép exception (schema, ID, dangling reference)`);
  if (!Array.isArray(e.scope) || !e.scope.length) p.push("thiếu scope");
  if (!e.rationale?.trim()) p.push("thiếu rationale");
  if (!e.risk_assessment?.trim()) p.push("thiếu risk_assessment");
  if (!e.owner?.trim()) p.push("thiếu owner");
  if (!e.approved_by) p.push("thiếu approved_by");
  else if (!can(s, e.approved_by, "baseline.approve", now)) p.push(`${e.approved_by} không có quyền baseline.approve`);
  if (!e.approved_at) p.push("thiếu approved_at");
  if (e.expires_at && e.approved_at && new Date(e.expires_at) <= new Date(e.approved_at)) p.push("expires_at phải sau approved_at");
  return p;
}

// Duyệt một đề nghị exception: người duyệt là actor, status active.
export function addException(s: BaselineStore, draft: Omit<GovernanceException, "approved_by" | "approved_at" | "status"> & Partial<GovernanceException>,
  actor: Actor, now: Date): GovernanceException {
  require(s, actor, "baseline.approve", now, true);
  if (s.exceptions.some((x) => x.id === draft.id)) fail("invalid_state", `Exception ${draft.id} đã có.`);
  const e: GovernanceException = { ...structuredClone(draft), approved_by: actor.id, approved_at: now.toISOString(), status: "active" };
  const p = exceptionProblems(s, e, now);
  if (p.length) fail("invalid", `Exception ${draft.id ?? "?"} không hợp lệ: ${p.join("; ")}.`, p);
  s.exceptions.push(e);
  audit(s, actor, "exception.approve", { kind: "GovernanceException", id: e.id }, now, { rationale: e.rationale });
  return e;
}

export function revokeException(s: BaselineStore, id: string, actor: Actor, now: Date, rationale: string): GovernanceException {
  require(s, actor, "baseline.approve", now, true);
  const e = s.exceptions.find((x) => x.id === id) ?? fail("not_found", `Không có exception ${id}.`);
  if (e.status !== "active") fail("invalid_state", `Exception ${id} đang ${e.status}.`);
  e.status = "revoked";
  audit(s, actor, "exception.revoke", { kind: "GovernanceException", id }, now, { rationale });
  return e;
}

// active → expired khi quá expires_at. Trả id đã chuyển.
export function expireExceptions(s: BaselineStore, now: Date): string[] {
  const out: string[] = [];
  for (const e of s.exceptions) {
    if (e.status === "active" && e.expires_at && new Date(e.expires_at) <= now) {
      e.status = "expired"; out.push(e.id);
      audit(s, { id: "sa-baseline", kind: "system" }, "exception.expire", { kind: "GovernanceException", id: e.id }, now);
    }
  }
  return out;
}

// ---------------------------------------------------------------- FR-07.08 cổng publish

export type GateOptions = {
  baseline: Baseline;
  now: Date;
  // [đề xuất] Baseline chưa liệt kê view bắt buộc; mặc định V01–V06. V05 chỉ bắt buộc khi model có Flow.
  requiredViews?: ViewId[];
  views?: StoredView[];
  // Assertion URD-03 mà change tham chiếu; chỉ để hiển thị, không chặn (GOVERNANCE §5.3).
  assertions?: { id: string; assessment?: string; status?: string }[];
};
export type GateOutcome = {
  result: PublishGateResult;
  report: ValidationReport;
  candidate: ArchitectureModel;
  views: ViewArtifact[];
  reasons: string[];
  approval_ids: string[];
  unresolved_assertions: string[];
};

// Model sẽ publish = snapshot của version với lifecycle approved. Validate profile approved chạy trên đúng model này.
export function publishGate(s: BaselineStore, version: string, o: GateOptions): GateOutcome {
  const v = getVersion(s, version);
  const cs = v.change_set_id ? getChangeSet(s, v.change_set_id) : undefined;
  const candidate = structuredClone(s.models[version]);
  candidate.metadata = { ...candidate.metadata, lifecycle: "approved" };
  const reasons: string[] = [];

  const cur = currentApproved(s);
  let lifecycle_ok = true;
  if (v.status !== "in_review") { lifecycle_ok = false; reasons.push(`Version ${version} đang ${v.status}, cần in_review.`); }
  if (cs && cs.status !== "approved") { lifecycle_ok = false; reasons.push(`ChangeSet ${cs.id} đang ${cs.status}, cần approved.`); }
  if (cur && v.parent_version !== cur.version) { lifecycle_ok = false; reasons.push(`Version ${version} dựa trên ${v.parent_version ?? "(không có)"}, version approved hiện tại là ${cur.version}. Cần reconcile (FR-07.10).`); }

  const active = s.exceptions.filter((e) => e.status === "active");
  const report = validate(candidate, { profile: "approved", baseline: o.baseline, exceptions: active, now: o.now, views: o.views, executedBy: "sa-baseline" });
  const usedExc = new Set(report.findings.map((f) => f.exception_id).filter(Boolean) as string[]);
  const badExc = active.filter((e) => usedExc.has(e.id) && exceptionProblems(s, e, o.now).length);
  for (const e of badExc) reasons.push(`Exception ${e.id} không hợp lệ: ${exceptionProblems(s, e, o.now).join("; ")}.`);
  const badIds = new Set(badExc.map((e) => e.id));
  const blocking = report.findings.filter((f) => f.severity === "ERROR" && (!f.exception_id || badIds.has(f.exception_id)));
  if (blocking.length) reasons.push(`${blocking.length} ERROR chưa được exception hợp lệ bao: ${[...new Set(blocking.map((f) => f.rule_id))].join(", ")}.`);

  const ap = approvalsOk(s, version, o.now);
  if (!ap.ok) reasons.push(...ap.reasons);

  const ctx = buildCtx(candidate, o.baseline.catalogue);
  const views = generateViews(ctx).map((g) => toArtifact(candidate, g, { baseline: o.baseline, profile: "approved", now: o.now, generatedBy: "sa-baseline" }));
  const hasFlow = (candidate.entities?.flows ?? []).length > 0;
  let viewsOk = true;
  for (const id of o.requiredViews ?? VIEW_IDS) {
    const arts = views.filter((a) => a.view_id === id);
    if (!arts.length && !(id === "V05" && !hasFlow)) { viewsOk = false; reasons.push(`View bắt buộc ${id} không sinh được.`); }
    for (const a of arts.filter((x) => x.sync_status !== "synchronized")) { viewsOk = false; reasons.push(`View ${a.id} đang ${a.sync_status} (${a.warnings.length} cảnh báo).`); }
  }
  if (report.findings.some((f) => f.rule_id.startsWith("VIEW-") && f.severity === "ERROR" && !f.exception_id)) viewsOk = false;

  const refIds = new Set((cs?.changes ?? []).flatMap((c) => c.assertion_ids));
  const unresolved = (o.assertions ?? []).filter((a) => refIds.has(a.id)
    && (a.assessment === "assumption" || a.assessment === "unknown" || (a.status && a.status !== "accepted"))).map((a) => a.id);

  const checks = {
    lifecycle_ok, no_uncovered_errors: blocking.length === 0, mandatory_approvals_ok: ap.ok,
    exceptions_valid: badExc.length === 0, required_views_synchronized: viewsOk,
  };
  return {
    result: {
      change_set_id: cs?.id ?? "", validation_report_id: report.id, checks,
      passed: Object.values(checks).every(Boolean), blocking_findings: blocking.map((f) => f.id),
    },
    report, candidate, views, reasons, approval_ids: ap.ids, unresolved_assertions: unresolved,
  };
}

// Publish: chỉ người giữ baseline.publish; cổng phải đạt. Version cũ → superseded; ChangeSet → applied.
export function publish(s: BaselineStore, version: string, actor: Actor, o: GateOptions): { version: ArchitectureBaselineVersion; link: BaselineLink; gate: GateOutcome } {
  require(s, actor, "baseline.publish", o.now, true);
  const gate = publishGate(s, version, o);
  if (!gate.result.passed) fail("gate_failed", `Cổng publish không đạt cho version ${version}: ${gate.reasons.join(" ")}`, gate);
  const v = getVersion(s, version);
  const prev = currentApproved(s);
  if (prev) { prev.status = "superseded"; audit(s, actor, "version.supersede", { kind: "ArchitectureBaselineVersion", id: prev.id }, o.now, { related_version: prev.version }); }
  s.models[version] = gate.candidate;
  const accepts = s.approvals.filter((a) => gate.approval_ids.includes(a.id) && a.decision === "accept");
  Object.assign(v, {
    status: "approved", model_checksum: modelFingerprint(gate.candidate),
    approved_by: accepts.map((a) => a.reviewer_id).join(","), approved_at: o.now.toISOString(),
  });
  if (v.change_set_id) {
    const cs = getChangeSet(s, v.change_set_id);
    cs.status = "applied"; cs.applied_version = version;
    for (const c of cs.changes) s.proposal_status[c.id] = "applied";
  }
  const link: BaselineLink = {
    project_id: s.project_id, baseline_version: version, model_version: gate.candidate.model_version,
    validation_report_id: gate.report.id, decision_ids: s.decisions.filter((d) => d.status === "accepted").map((d) => d.id),
    approval_ids: gate.approval_ids,
  };
  s.links.push(link);
  audit(s, actor, "baseline.publish", { kind: "ArchitectureBaselineVersion", id: v.id }, o.now, { related_version: version });
  return { version: v, link, gate };
}

// ---------------------------------------------------------------- FR-07.11 rollback

// Rollback = version draft mới mang nội dung version cũ; không xoá version nào. Phải qua review + publish lại.
export function rollback(s: BaselineStore, to: string, actor: Actor, now: Date, rationale: string): ArchitectureBaselineVersion {
  require(s, actor, "baseline.publish", now, true);
  if (!rationale?.trim()) fail("invalid", "Rollback cần rationale.");
  const target = getVersion(s, to);
  if (target.status !== "approved" && target.status !== "superseded") fail("invalid_state", `Chỉ rollback về version đã từng approved; ${to} đang ${target.status}.`);
  const cur = currentApproved(s);
  if (cur?.version === to) fail("invalid_state", `Version ${to} đang là baseline approved hiện tại.`);
  const m = structuredClone(s.models[to]);
  m.metadata = { ...m.metadata, lifecycle: "draft" };
  return newVersion(s, m, actor, now, { parent_version: cur?.version, rationale: `rollback về ${to}: ${rationale}`, action: "baseline.rollback" });
}

// ---------------------------------------------------------------- FR-07.06 ADR

const ADR_NEXT: Record<DecisionStatus, DecisionStatus[]> = { proposed: ["accepted", "rejected"], accepted: ["superseded"], rejected: [], superseded: [] };

export function addDecision(s: BaselineStore, adr: ArchitectureDecision, actor: Actor, now: Date): ArchitectureDecision {
  require(s, actor, "model.edit", now);
  const p: string[] = [];
  if (!adr?.id) p.push("thiếu id");
  if (s.decisions.some((d) => d.id === adr?.id)) p.push(`${adr.id} đã có`);
  for (const k of ["title", "context", "decision"] as const) if (!adr?.[k]?.trim?.()) p.push(`thiếu ${k}`);
  if (!Array.isArray(adr?.rationale) || !adr.rationale.length) p.push("thiếu rationale");
  if (!Array.isArray(adr?.consequences)) p.push("thiếu consequences");
  for (const x of adr?.supersedes ?? []) if (!s.decisions.some((d) => d.id === x)) p.push(`supersedes ${x} không tồn tại`);
  if (p.length) fail("invalid", `ADR không hợp lệ: ${p.join("; ")}.`, p);
  const d: ArchitectureDecision = { ...structuredClone(adr), status: "proposed" };
  s.decisions.push(d);
  audit(s, actor, "decision.propose", { kind: "ArchitectureDecision", id: d.id }, now);
  return d;
}

// accepted/rejected là quyết định của người (AI không quyết). Accept ADR có supersedes → ADR cũ superseded.
export function setDecisionStatus(s: BaselineStore, id: string, status: DecisionStatus, actor: Actor, now: Date, rationale?: string): ArchitectureDecision {
  require(s, actor, "model.edit", now, true);
  const d = s.decisions.find((x) => x.id === id) ?? fail("not_found", `Không có ADR ${id}.`);
  if (!ADR_NEXT[d.status].includes(status)) fail("invalid_state", `ADR ${id}: không chuyển được ${d.status} → ${status}.`);
  d.status = status;
  if (status === "accepted") { d.decision_maker ??= actor.id; d.date ??= now.toISOString().slice(0, 10); }
  audit(s, actor, `decision.${status}`, { kind: "ArchitectureDecision", id }, now, { rationale });
  if (status === "accepted") for (const old of d.supersedes ?? []) {
    const o = s.decisions.find((x) => x.id === old);
    if (o?.status === "accepted") { o.status = "superseded"; audit(s, actor, "decision.superseded", { kind: "ArchitectureDecision", id: old }, now, { rationale: `thay bởi ${id}` }); }
  }
  return d;
}

// ---------------------------------------------------------------- FR-07.14 migration v0.1 → v0.2

// [đề xuất] Baseline chưa định nghĩa định dạng v0.1. Giả định để Model Steward xác nhận:
// - Cấu trúc như v0.2 (metadata, entities theo collection, deployment_topology), model_version "0.1".
// - Tham chiếu nhúng: field của entity trùng tên `type` trong relationships.yaml (vd `provides: [CAP-A]`),
//   mỗi phần tử là ID đích hoặc { id, ...attributes }.
// - deployment.targets[].target có thể là tên node thay vì ID.
// - Có thể đã có sẵn `relationships` (giữ nguyên).
export type MigrateResult = { model: ArchitectureModel; report: MigrationReport; changes: string[]; validation: ValidationReport };

export function migrateV01(raw: unknown, o: { baseline: Baseline; now: Date }): MigrateResult {
  const src = structuredClone(raw ?? {}) as Record<string, any>;
  const from = String(src.model_version ?? "unknown");
  const errors: ValidationFinding[] = [];
  const unresolved: (EntityRef | RelationshipRef)[] = [];
  const changes: string[] = [];
  const err = (rule_id: string, message: string, refs: (EntityRef | RelationshipRef)[]) =>
    errors.push({ id: `VF-MIG-${seq(errors.length + 1, 3)}`, rule_id, severity: "ERROR", message, affected_refs: refs, lifecycle: "draft" });

  const relTypes = new Set(o.baseline.catalogue.map((c) => c.type));
  const entities: Record<string, any[]> = {};
  for (const col of Object.keys(COLLECTIONS)) entities[col] = Array.isArray(src.entities?.[col]) ? src.entities[col] : [];
  const typeOf = new Map<string, EntityType>();
  for (const [col, t] of Object.entries(COLLECTIONS)) for (const e of entities[col]) if (e?.id) typeOf.set(e.id, t);

  const rels: Relationship[] = Array.isArray(src.relationships) ? src.relationships : [];
  let n = 0;
  for (const [col, sType] of Object.entries(COLLECTIONS)) {
    for (const e of entities[col]) {
      for (const field of Object.keys(e)) {
        if (!relTypes.has(field)) continue;
        const items = Array.isArray(e[field]) ? e[field] : [e[field]];
        delete e[field];
        for (const it of items) {
          const tid = typeof it === "string" ? it : it?.id;
          const attrs = typeof it === "object" && it ? Object.fromEntries(Object.entries(it).filter(([k]) => k !== "id")) : {};
          const tType = typeOf.get(tid);
          if (!tType) { unresolved.push({ id: `${e.id}.${field}->${tid}` }); err("MOD-REF-001", `${sType} ${e.id}.${field}: không tìm thấy entity ${tid}.`, [{ type: sType, id: e.id }]); continue; }
          const r: Relationship = { id: "", type: field, source: { type: sType, id: e.id }, target: { type: tType, id: tid }, ...(Object.keys(attrs).length ? { attributes: attrs as Relationship["attributes"] } : {}) };
          if (!matchEntry(o.baseline.catalogue, r)) { err("MOD-REL-002", `${e.id} -${field}-> ${tid}: ${sType} → ${tType} không có trong relationships.yaml.`, [r.source, r.target]); continue; }
          if (rels.some((x) => x.type === r.type && x.source.id === r.source.id && x.target.id === r.target.id)) { changes.push(`Bỏ relationship trùng ${e.id} -${field}-> ${tid}.`); continue; }
          do r.id = `REL-MIG-${seq(++n, 3)}`; while (rels.some((x) => x.id === r.id));
          rels.push(r);
          changes.push(`${r.id}: ${e.id}.${field} → relationship ${field} (${e.id} → ${tid}).`);
        }
      }
    }
  }

  const nodes: { id: string; name?: string }[] = src.deployment_topology?.nodes ?? [];
  for (const col of Object.keys(COLLECTIONS)) for (const e of entities[col]) {
    for (const t of e?.deployment?.targets ?? []) {
      if (nodes.some((x) => x.id === t.target)) continue;
      const byName = nodes.filter((x) => x.name === t.target);
      if (byName.length === 1) { changes.push(`${e.id}: deployment target "${t.target}" → ${byName[0].id}.`); t.target = byName[0].id; }
      else { unresolved.push({ type: COLLECTIONS[col], id: e.id }); err("DEP-001", `${e.id}: deployment target "${t.target}" không resolve được (${byName.length} node khớp tên).`, [{ type: COLLECTIONS[col], id: e.id }]); }
    }
  }

  const model: ArchitectureModel = {
    ...(src as object), model_version: "0.2",
    metadata: { ...(src.metadata ?? {}), lifecycle: "draft" },
    entities, relationships: rels,
  } as ArchitectureModel;
  if (src.metadata?.lifecycle && src.metadata.lifecycle !== "draft") changes.push(`metadata.lifecycle ${src.metadata.lifecycle} → draft (migration không tự phê duyệt).`);
  const validation = validate(model, { profile: "draft", baseline: o.baseline, now: o.now, executedBy: "sa-baseline migrate" });
  // Lỗi sau migration (cardinality, trùng, schema…) cũng vào report.
  for (const f of validation.findings.filter((x) => x.severity === "ERROR")) {
    if (!errors.some((e) => e.rule_id === f.rule_id && e.message === f.message)) errors.push({ ...f, id: `VF-MIG-${seq(errors.length + 1, 3)}` });
  }
  if (from !== "0.1") err("MOD-SCH-001", `model_version nguồn là ${from}, migrator chỉ nhận 0.1.`, []);
  return {
    model,
    report: { from_schema_version: from, to_schema_version: "0.2", migrated: errors.length === 0 && unresolved.length === 0, errors, unresolved_refs: unresolved },
    changes, validation,
  };
}

// ---------------------------------------------------------------- ghi đĩa

// [đề xuất] Bố cục store, Model Steward cần chốt:
//   <dir>/store.json          version, ChangeSet, approval, ADR, exception, link, grant
//   <dir>/versions/<n>.yaml   snapshot model của từng version
//   <dir>/audit.jsonl         audit, chỉ ghi thêm
// saveStore từ chối ghi đè snapshot của version đã approved/superseded (FR-07.02) và từ chối sửa audit cũ.
type StoreFile = Omit<BaselineStore, "models" | "audit">;

export function loadStore(dir: string): BaselineStore {
  const meta = JSON.parse(readFileSync(resolve(dir, "store.json"), "utf8")) as StoreFile;
  const models: Record<string, ArchitectureModel> = {};
  for (const v of meta.versions) models[v.version] = parse(readFileSync(resolve(dir, "versions", `${v.version}.yaml`), "utf8"));
  const ap = resolve(dir, "audit.jsonl");
  const audit = existsSync(ap) ? readFileSync(ap, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as AuditRecord) : [];
  return { ...meta, models, audit };
}

export function saveStore(dir: string, s: BaselineStore): void {
  mkdirSync(resolve(dir, "versions"), { recursive: true });
  const metaPath = resolve(dir, "store.json");
  const prev = existsSync(metaPath) ? (JSON.parse(readFileSync(metaPath, "utf8")) as StoreFile) : undefined;
  const ap = resolve(dir, "audit.jsonl");
  const oldAudit = existsSync(ap) ? readFileSync(ap, "utf8").split("\n").filter(Boolean) : [];
  const newAudit = s.audit.map((a) => JSON.stringify(a));
  if (oldAudit.some((l, i) => newAudit[i] !== l)) throw new GovernanceError("invalid_state", "Audit đã ghi không được sửa hay xoá.");
  for (const v of s.versions) {
    const p = resolve(dir, "versions", `${v.version}.yaml`);
    const text = exportModel(s.models[v.version]);
    const was = prev?.versions.find((x) => x.version === v.version)?.status;
    if (existsSync(p) && (was === "approved" || was === "superseded") && readFileSync(p, "utf8") !== text) {
      throw new GovernanceError("invalid_state", `Version ${v.version} đã ${was}, snapshot bất biến (FR-07.02).`);
    }
    if (!existsSync(p) || readFileSync(p, "utf8") !== text) writeFileSync(p, text);
  }
  const { models: _m, audit: _a, ...meta } = s;
  writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n");
  if (newAudit.length > oldAudit.length) appendFileSync(ap, newAudit.slice(oldAudit.length).map((l) => l + "\n").join(""));
}

// Dùng lại cho module khác (URD-06…): cùng cách kiểm quyền và cùng chuỗi audit.
export { require as requirePermission, audit as recordAudit };
