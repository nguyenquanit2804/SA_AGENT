// URD-06: không gian review candidate do AI đề xuất.
// Kiểu dữ liệu theo R1-IO/URD-06-IO.md §3 (+ DiscoveryAssertion/ProposedModelChange của URD-03, EvidenceFragment của URD-02).
// Candidate dựa trên một version trong BaselineStore (URD-07); quyền, audit và ChangeSet đi qua baseline-ops để
// cùng một chuỗi kiểm soát. Review không bao giờ tạo/approve/publish baseline: chỉ đưa ChangeSet sang in_review.
// Vi phạm → GovernanceError, candidate không đổi.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  currentApproved, getVersion, GovernanceError, recordAudit, requirePermission, submitChangeSet, versionModel,
  type Actor, type BaselineStore, type GovernanceErrorCode, type ProposalStatus, type ReviewDecision,
} from "./baseline-ops.ts";
import type { Baseline } from "./load.ts";
import { applyChanges, checkChangeShape, diffModels, type ArchitectureChange, type ChangeProblem, type ChangeSet, type ModelDiff } from "./model-ops.ts";
import { validate } from "./report.ts";
import type { ArchitectureModel, EntityRef, EntityType, LifecycleProfile, RelationshipRef, ValidationFinding, ValidationReport } from "./types.ts";
import { modelFingerprint, type DataClassification } from "./views.ts";

// ---------------------------------------------------------------- kiểu dữ liệu

type Target = ArchitectureChange["target"];

// [baseline] EVIDENCE-SPECIFICATION §3 (R1-IO/URD-02-IO)
export type SourceArtifact = {
  id: string; project_id: string; name: string;
  source_type: "document" | "diagram" | "spreadsheet" | "source_code" | "configuration" | "api_specification" | "database_schema" | "log" | "other";
  uri?: string; checksum?: string; version?: string; ingested_at: string; classification?: DataClassification; metadata?: Record<string, unknown>;
};
export type EvidenceFragment = {
  id: string; artifact_id: string;
  locator: { type: "page" | "section" | "sheet_range" | "code_location" | "diagram_region" | "json_path" | "text_span" | "other"; value: string };
  excerpt?: string; content_hash?: string;
};

// [baseline] EVIDENCE-SPECIFICATION §3, AI-WORKFLOWS §4 (R1-IO/URD-03-IO)
export type AssertionStatus = "proposed" | "accepted" | "rejected" | "needs_clarification";
export type DiscoveryAssertion = {
  id: string; project_id: string; subject?: EntityRef; predicate: string; proposed_value: unknown; evidence_ids: string[];
  assessment: "fact" | "inference" | "assumption" | "unknown"; confidence?: number; status: AssertionStatus; rationale?: string; created_at: string;
};
export type ProposedModelChange = Omit<ArchitectureChange, "target"> & {
  project_id: string; target: Target; validation_findings: ValidationFinding[];
  status: ProposalStatus; created_by: string; created_at: string;
};
// [từ FR] FR-03.08/03.09
export type DiscoveryIssue = {
  id: string; run_id: string;
  kind: "conflicting_sources" | "duplicate_description" | "unclear_relationship" | "missing_owner" | "unclear_endpoint" | "missing_flow_step" | "missing_interface_info";
  refs: (EntityRef | RelationshipRef)[]; evidence_ids: string[]; description: string;
};

// [đề xuất] Gói đầu vào của review. Khi URD-02/03 chưa có store, gói này được nạp từ file YAML/JSON.
export type CandidatePackage = {
  id: string; project_id: string; base_version: string; run_id?: string;
  assertions: DiscoveryAssertion[]; proposed_changes: ProposedModelChange[];
  artifacts?: SourceArtifact[]; fragments?: EvidenceFragment[]; issues?: DiscoveryIssue[];
};

// [từ FR] FR-06.05, 06.09, 06.12 (R1-IO/URD-06-IO §3)
export type ReviewItem = { kind: "assertion" | "proposed_change"; id: string };
export type ReviewItemDecision = {
  id: string; project_id: string; item: ReviewItem; decision: ReviewDecision; rationale?: string; reviewer_id: string; decided_at: string;
};
export type ReviewComment = {
  id: string; project_id: string; item: { kind: ReviewItem["kind"] | "finding" | "change_set"; id: string };
  kind: "comment" | "question"; text: string; author_id: string; created_at: string;
};
// [đề xuất] FR-06.06 + business rule "lưu lịch sử khi sửa đề xuất AI".
export type ProposalEdit = {
  id: string; change_id: string; previous: { after?: unknown; before?: unknown; rationale: string }; next: { after?: unknown; before?: unknown; rationale: string };
  edited_by: string; edited_at: string; note?: string;
};
// [đề xuất] FR-06.13 yêu cầu discovery bổ sung.
export type DiscoveryRequest = { id: string; candidate_id: string; reason: string; refs: Target[]; requested_by: string; requested_at: string };
// [đề xuất] trạng thái của candidate trong review (tách khỏi lifecycle model và status ChangeSet).
export type CandidateStatus = "in_review" | "ready_for_review" | "needs_discovery";
// Kết quả validation gắn với đúng nội dung đã validate (FR-06.07).
export type CandidateValidation = { report: ValidationReport; model_fingerprint: string };
export type DraftChangeSet = { change_set: ChangeSet; validation: CandidateValidation; submitted: boolean };

export type ReviewCandidate = CandidatePackage & {
  status: CandidateStatus; created_by: string; created_at: string;
  decisions: ReviewItemDecision[]; comments: ReviewComment[]; edits: ProposalEdit[];
  discovery_requests: DiscoveryRequest[]; change_sets: DraftChangeSet[];
  validation?: CandidateValidation;
};

export type ReviewGroup = "entities" | "relationships" | "data" | "flows" | "interfaces" | "topology";
export const REVIEW_GROUPS: ReviewGroup[] = ["entities", "relationships", "data", "flows", "interfaces", "topology"];

export type OpenItem = {
  kind: "finding" | "issue" | "undecided" | "needs_clarification" | "apply_problem" | "missing_evidence" | "base_outdated" | "validation_stale";
  ref?: string; message: string; severity?: ValidationFinding["severity"];
};

// ---------------------------------------------------------------- tiện ích

const fail = (code: GovernanceErrorCode, msg: string, detail?: unknown): never => { throw new GovernanceError(code, msg, detail); };
const seq = (p: string, n: number) => `${p}-${String(n).padStart(4, "0")}`;
const refKey = (t: Target | RelationshipRef) => ("type" in t ? `${t.type}:${t.id}` : `Rel:${t.id}`);

export function groupOf(t: Target): ReviewGroup {
  if (!("type" in t)) return "relationships";
  const g: Partial<Record<EntityType | "TopologyNode", ReviewGroup>> = {
    DataEntity: "data", DataStore: "data", UseCase: "flows", Flow: "flows", FlowStep: "flows",
    Interface: "interfaces", Event: "interfaces", TopologyNode: "topology",
  };
  return g[t.type] ?? "entities";
}

const getChange = (c: ReviewCandidate, id: string) => c.proposed_changes.find((x) => x.id === id) ?? fail("not_found", `Không có proposed change ${id}.`);
const getAssertion = (c: ReviewCandidate, id: string) => c.assertions.find((x) => x.id === id) ?? fail("not_found", `Không có assertion ${id}.`);
const toArchChange = (p: ProposedModelChange): ArchitectureChange => ({
  id: p.id, target: p.target, operation: p.operation,
  ...(p.before !== undefined ? { before: structuredClone(p.before) } : {}), ...(p.after !== undefined ? { after: structuredClone(p.after) } : {}),
  assertion_ids: [...p.assertion_ids], evidence_ids: [...p.evidence_ids], rationale: p.rationale,
});
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Trạng thái hiệu lực: sau khi vào ChangeSet, URD-07 giữ trạng thái (in_review/accepted/applied/rejected) trong proposal_status.
export function changeStatus(s: BaselineStore, c: ReviewCandidate, id: string): ProposalStatus {
  const sub = c.change_sets.some((d) => d.submitted && d.change_set.changes.some((x) => x.id === id));
  return (sub && s.proposal_status[id]) || getChange(c, id).status;
}

// ---------------------------------------------------------------- mở candidate

// Tạo workspace review từ gói đề xuất. Không đụng model/baseline. proposed → in_review khi vào workspace.
export function openCandidate(s: BaselineStore, pkg: CandidatePackage, actor: Actor, now: Date): ReviewCandidate {
  requirePermission(s, actor, "change.propose", now);
  if (pkg.project_id && pkg.project_id !== s.project_id) fail("invalid", `Candidate thuộc project ${pkg.project_id}, không phải ${s.project_id}.`);
  getVersion(s, pkg.base_version);
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const p of pkg.proposed_changes ?? []) {
    if (seen.has(p.id)) problems.push(`${p.id}: id trùng`);
    seen.add(p.id);
    for (const e of checkChangeShape(toArchChange(p))) problems.push(`${p.id}: ${e}`);
    for (const a of p.assertion_ids ?? []) if (!pkg.assertions?.some((x) => x.id === a)) problems.push(`${p.id}: assertion ${a} không có trong gói`);
  }
  if (problems.length) fail("invalid", `Gói candidate ${pkg.id} không hợp lệ: ${problems.join("; ")}.`, problems);
  const c: ReviewCandidate = {
    ...structuredClone(pkg), project_id: s.project_id,
    assertions: structuredClone(pkg.assertions ?? []),
    proposed_changes: (pkg.proposed_changes ?? []).map((p) => ({ ...structuredClone(p), project_id: s.project_id, status: p.status === "proposed" || !p.status ? "in_review" : p.status })),
    status: "in_review", created_by: actor.id, created_at: now.toISOString(),
    decisions: [], comments: [], edits: [], discovery_requests: [], change_sets: [],
  };
  recordAudit(s, actor, "review.open", { kind: "ReviewCandidate", id: c.id }, now, { related_version: c.base_version });
  return c;
}

// ---------------------------------------------------------------- FR-06.01 / 06.02 / 06.08 xem candidate

// Model candidate = base + mọi change chưa bị từ chối. Change mâu thuẫn nhau → problems, model = base.
export function candidateModel(s: BaselineStore, c: ReviewCandidate): { model: ArchitectureModel; problems: ChangeProblem[]; included: string[] } {
  const base = versionModel(s, c.base_version);
  const live = c.proposed_changes.filter((p) => changeStatus(s, c, p.id) !== "rejected" && p.status !== "superseded");
  const r = applyChanges(base, live.map(toArchChange));
  return { model: r.model, problems: r.problems, included: r.problems.length ? [] : live.map((p) => p.id) };
}

export function candidateDiff(s: BaselineStore, c: ReviewCandidate, actor: Actor, now: Date): ModelDiff {
  requirePermission(s, actor, "model.read", now);
  return diffModels(versionModel(s, c.base_version), candidateModel(s, c).model, { from: { baseline_version: c.base_version }, to: { change_set_id: c.id } });
}

export type ReviewItemView = {
  change: ProposedModelChange; status: ProposalStatus; group: ReviewGroup;
  assertions: DiscoveryAssertion[]; edited: boolean; decisions: ReviewItemDecision[]; comments: ReviewComment[];
};
export function listItems(s: BaselineStore, c: ReviewCandidate, actor: Actor, now: Date, f: { group?: ReviewGroup; status?: ProposalStatus } = {}): ReviewItemView[] {
  requirePermission(s, actor, "model.read", now);
  return c.proposed_changes
    .map((p) => ({
      change: p, status: changeStatus(s, c, p.id), group: groupOf(p.target),
      assertions: c.assertions.filter((a) => p.assertion_ids.includes(a.id)),
      edited: c.edits.some((e) => e.change_id === p.id),
      decisions: c.decisions.filter((d) => d.item.id === p.id),
      comments: c.comments.filter((m) => m.item.id === p.id),
    }))
    .filter((v) => (!f.group || v.group === f.group) && (!f.status || v.status === f.status));
}

// ---------------------------------------------------------------- FR-06.03 / 06.04 evidence

export type EvidenceView = {
  item: ReviewItem;
  assessment?: DiscoveryAssertion["assessment"]; confidence?: number; rationale?: string;
  fragments: (EvidenceFragment & { artifact?: SourceArtifact })[];
  missing_evidence_ids: string[];
  conflicts: DiscoveryIssue[];
};
// Mở evidence nguồn của một assertion hoặc proposed change (cần source.read). Confidence chỉ để tham khảo (FR-03.07).
export function openEvidence(s: BaselineStore, c: ReviewCandidate, itemId: string, actor: Actor, now: Date): EvidenceView {
  requirePermission(s, actor, "source.read", now);
  const a = c.assertions.find((x) => x.id === itemId);
  const p = a ? undefined : getChange(c, itemId);
  const linked = a ? [a] : c.assertions.filter((x) => p!.assertion_ids.includes(x.id));
  const ids = [...new Set([...(a?.evidence_ids ?? p!.evidence_ids), ...linked.flatMap((x) => x.evidence_ids)])];
  const frags = ids.map((id) => c.fragments?.find((f) => f.id === id)).filter((f): f is EvidenceFragment => !!f)
    .map((f) => ({ ...f, artifact: c.artifacts?.find((x) => x.id === f.artifact_id) }));
  const refs = new Set([...(p ? [refKey(p.target)] : []), ...linked.filter((x) => x.subject).map((x) => refKey(x.subject!))]);
  const conflicts = (c.issues ?? []).filter((i) => i.kind === "conflicting_sources"
    && (i.refs.some((r) => refs.has(refKey(r))) || i.evidence_ids.some((e) => ids.includes(e))));
  const main = a ?? linked[0];
  recordAudit(s, actor, "evidence.open", { kind: a ? "DiscoveryAssertion" : "ProposedModelChange", id: itemId }, now);
  return {
    item: { kind: a ? "assertion" : "proposed_change", id: itemId },
    ...(main ? { assessment: main.assessment, ...(main.confidence !== undefined ? { confidence: main.confidence } : {}) } : {}),
    ...((a ? a.rationale : p!.rationale) !== undefined ? { rationale: a ? a.rationale : p!.rationale } : {}),
    fragments: frags, missing_evidence_ids: ids.filter((id) => !frags.some((f) => f.id === id)), conflicts,
  };
}

// ---------------------------------------------------------------- FR-06.05 / 06.09 / 06.12 quyết định + comment

const NEXT_CHANGE: Record<ReviewDecision, ProposalStatus> = { accept: "accepted", reject: "rejected", request_changes: "in_review" };
const NEXT_ASSERTION: Record<ReviewDecision, AssertionStatus> = { accept: "accepted", reject: "rejected", request_changes: "needs_clarification" };

// Chỉ người có change.review. Lịch sử quyết định chỉ ghi thêm; proposal bị từ chối vẫn giữ trong candidate.
// Chấp nhận ở đây không tạo/approve version nào (accept assertion ≠ approve baseline).
export function decide(s: BaselineStore, c: ReviewCandidate, item: ReviewItem, decision: ReviewDecision, actor: Actor, now: Date, rationale?: string): ReviewItemDecision {
  requirePermission(s, actor, "change.review", now, true);
  if (!["accept", "reject", "request_changes"].includes(decision)) fail("invalid", `Quyết định không hợp lệ: ${decision}.`);
  if (decision !== "accept" && !rationale?.trim()) fail("invalid", `${decision} cần rationale.`);
  if (item.kind === "assertion") getAssertion(c, item.id).status = NEXT_ASSERTION[decision];
  else {
    const p = getChange(c, item.id);
    if (c.change_sets.some((d) => d.submitted && d.change_set.changes.some((x) => x.id === p.id))) {
      fail("invalid_state", `${p.id} đã nằm trong ChangeSet gửi URD-07; quyết định tiếp theo do quy trình governance.`);
    }
    if (p.status === "applied" || p.status === "superseded") fail("invalid_state", `${p.id} đang ${p.status}.`);
    p.status = NEXT_CHANGE[decision];
  }
  const d: ReviewItemDecision = {
    id: seq("RD", c.decisions.length + 1), project_id: c.project_id, item: { ...item }, decision,
    ...(rationale ? { rationale } : {}), reviewer_id: actor.id, decided_at: now.toISOString(),
  };
  c.decisions.push(d);
  recordAudit(s, actor, "review.decide", { kind: item.kind === "assertion" ? "DiscoveryAssertion" : "ProposedModelChange", id: item.id }, now,
    { related_version: c.base_version, rationale: `${decision}${rationale ? `: ${rationale}` : ""}` });
  return d;
}

export function comment(s: BaselineStore, c: ReviewCandidate, item: ReviewComment["item"], kind: ReviewComment["kind"], text: string, actor: Actor, now: Date): ReviewComment {
  requirePermission(s, actor, "change.review", now);
  if (!text?.trim()) fail("invalid", "Comment rỗng.");
  if (item.kind === "assertion") getAssertion(c, item.id);
  if (item.kind === "proposed_change") getChange(c, item.id);
  const m: ReviewComment = { id: seq("RC", c.comments.length + 1), project_id: c.project_id, item: { ...item }, kind, text, author_id: actor.id, created_at: now.toISOString() };
  c.comments.push(m);
  recordAudit(s, actor, `review.${kind}`, { kind: item.kind, id: item.id }, now);
  return m;
}

// ---------------------------------------------------------------- FR-06.06 chỉnh candidate

// SA sửa after/before/rationale của một change (thuộc tính entity, relationship, flow step). Lưu bản trước để audit.
// Change đã sửa quay về in_review: cần quyết định lại trên nội dung mới. Validation cũ hết hiệu lực.
export function editChange(s: BaselineStore, c: ReviewCandidate, id: string, patch: { after?: unknown; before?: unknown; rationale?: string },
  actor: Actor, now: Date, note?: string): ProposalEdit {
  requirePermission(s, actor, "model.edit", now, true);
  const p = getChange(c, id);
  if (c.change_sets.some((d) => d.submitted && d.change_set.changes.some((x) => x.id === id))) fail("invalid_state", `${id} đã gửi URD-07, không sửa trong review được. Tạo change mới.`);
  const next = { ...p, ...(patch.after !== undefined ? { after: patch.after } : {}), ...(patch.before !== undefined ? { before: patch.before } : {}), rationale: patch.rationale ?? p.rationale };
  const errs = checkChangeShape(toArchChange(next));
  if (errs.length) fail("invalid", `Sửa ${id} không hợp lệ: ${errs.join("; ")}.`, errs);
  const e: ProposalEdit = {
    id: seq("PE", c.edits.length + 1), change_id: id,
    previous: { after: structuredClone(p.after), before: structuredClone(p.before), rationale: p.rationale },
    next: { after: structuredClone(next.after), before: structuredClone(next.before), rationale: next.rationale },
    edited_by: actor.id, edited_at: now.toISOString(), ...(note ? { note } : {}),
  };
  Object.assign(p, { after: next.after, before: next.before, rationale: next.rationale, status: "in_review" as ProposalStatus });
  c.edits.push(e);
  c.validation = undefined;
  recordAudit(s, actor, "review.edit", { kind: "ProposedModelChange", id }, now, { rationale: note });
  return e;
}

// SA thêm change tự viết (vd. bổ sung relationship, flow step). assertion_ids/evidence_ids có thể rỗng.
export function addChange(s: BaselineStore, c: ReviewCandidate, ch: ArchitectureChange, actor: Actor, now: Date): ProposedModelChange {
  requirePermission(s, actor, "model.edit", now, true);
  if (c.proposed_changes.some((x) => x.id === ch.id)) fail("invalid", `Change ${ch.id} đã có.`);
  const errs = checkChangeShape(ch);
  if (errs.length) fail("invalid", `Change ${ch.id} không hợp lệ: ${errs.join("; ")}.`, errs);
  const p: ProposedModelChange = { ...structuredClone(ch), project_id: c.project_id, validation_findings: [], status: "in_review", created_by: actor.id, created_at: now.toISOString() };
  c.proposed_changes.push(p);
  c.validation = undefined;
  recordAudit(s, actor, "review.add_change", { kind: "ProposedModelChange", id: p.id }, now);
  return p;
}

// ---------------------------------------------------------------- FR-06.07 / 06.10 validation + mục chưa xử lý

export type ReviewValidateOptions = { baseline: Baseline; now: Date; profile?: LifecycleProfile };
const activeExceptions = (s: BaselineStore) => s.exceptions.filter((e) => e.status === "active");

function runValidation(s: BaselineStore, model: ArchitectureModel, o: ReviewValidateOptions, by: string): CandidateValidation {
  const report = validate(model, { profile: o.profile ?? "review", baseline: o.baseline, now: o.now, exceptions: activeExceptions(s), executedBy: by });
  return { report, model_fingerprint: modelFingerprint(model) };
}

// Chạy lại validation trên model candidate; cập nhật validation_findings của từng change theo affected_refs.
export function revalidate(s: BaselineStore, c: ReviewCandidate, actor: Actor, o: ReviewValidateOptions): CandidateValidation {
  requirePermission(s, actor, "model.validate", o.now);
  const { model } = candidateModel(s, c);
  c.validation = runValidation(s, model, o, actor.id);
  for (const p of c.proposed_changes) {
    p.validation_findings = c.validation.report.findings.filter((f) => f.affected_refs.some((r) => refKey(r) === refKey(p.target)));
  }
  recordAudit(s, actor, "review.validate", { kind: "ReviewCandidate", id: c.id }, o.now, { rationale: c.validation.report.id });
  return c.validation;
}

export const validationFresh = (s: BaselineStore, c: ReviewCandidate) =>
  !!c.validation && c.validation.model_fingerprint === modelFingerprint(candidateModel(s, c).model);

// Mục phải hiển thị trước khi chuyển bước: finding chưa có exception, issue, item chưa quyết, cần làm rõ, xung đột áp dụng, base cũ.
export function openItems(s: BaselineStore, c: ReviewCandidate): OpenItem[] {
  const out: OpenItem[] = [];
  const cur = currentApproved(s);
  if (cur && cur.version !== c.base_version) out.push({ kind: "base_outdated", message: `Candidate dựa trên version ${c.base_version}, version approved hiện tại là ${cur.version}.` });
  const { problems } = candidateModel(s, c);
  for (const p of problems) out.push({ kind: "apply_problem", ref: p.change_id, message: `${p.kind}: ${p.message}` });
  if (!c.validation) out.push({ kind: "validation_stale", message: "Chưa chạy validation trên nội dung hiện tại." });
  else if (!validationFresh(s, c)) out.push({ kind: "validation_stale", message: "Candidate đã đổi sau lần validation cuối; chạy lại." });
  for (const f of c.validation?.report.findings ?? []) {
    if (f.exception_id || f.severity === "INFO") continue;
    out.push({ kind: "finding", ref: f.rule_id, severity: f.severity, message: f.message });
  }
  for (const i of c.issues ?? []) out.push({ kind: "issue", ref: i.id, message: `${i.kind}: ${i.description}` });
  for (const p of c.proposed_changes) {
    const st = changeStatus(s, c, p.id);
    if (st === "in_review" || st === "proposed") {
      const last = c.decisions.filter((d) => d.item.id === p.id).at(-1);
      out.push(last?.decision === "request_changes"
        ? { kind: "needs_clarification", ref: p.id, message: `${p.id} đang chờ làm rõ: ${last.rationale ?? ""}` }
        : { kind: "undecided", ref: p.id, message: `${p.id} chưa có quyết định.` });
    }
    const known = new Set((c.fragments ?? []).map((f) => f.id));
    const miss = p.evidence_ids.filter((e) => !known.has(e));
    if (c.fragments && miss.length) out.push({ kind: "missing_evidence", ref: p.id, message: `${p.id}: không mở được evidence ${miss.join(", ")}.` });
  }
  for (const a of c.assertions) if (a.status === "needs_clarification") out.push({ kind: "needs_clarification", ref: a.id, message: `Assertion ${a.id} cần làm rõ.` });
  return out;
}

// ---------------------------------------------------------------- FR-06.11 / 06.13 ChangeSet + chuyển bước

// Tạo ChangeSet nháp (proposed) từ change đã accepted. Tự validate base + các change đã chọn (FR-06.07, không bỏ qua được).
export function createChangeSet(s: BaselineStore, c: ReviewCandidate, id: string, changeIds: string[], actor: Actor, o: ReviewValidateOptions): DraftChangeSet {
  requirePermission(s, actor, "change.propose", o.now);
  if (c.change_sets.some((d) => d.change_set.id === id) || s.change_sets.some((x) => x.id === id)) fail("invalid", `ChangeSet ${id} đã có.`);
  const d: DraftChangeSet = { change_set: { id, project_id: c.project_id, base_version: c.base_version, changes: [], status: "proposed", created_by: actor.id, created_at: o.now.toISOString() }, validation: undefined as never, submitted: false };
  fillChangeSet(s, c, d, changeIds, o, actor.id);
  c.change_sets.push(d);
  recordAudit(s, actor, "review.changeset_create", { kind: "ChangeSet", id }, o.now, { related_version: c.base_version, rationale: changeIds.join(",") });
  return d;
}

export function updateChangeSet(s: BaselineStore, c: ReviewCandidate, id: string, changeIds: string[], actor: Actor, o: ReviewValidateOptions): DraftChangeSet {
  requirePermission(s, actor, "change.propose", o.now);
  const d = getDraft(c, id);
  if (d.submitted) fail("invalid_state", `ChangeSet ${id} đã gửi URD-07, không sửa trong review.`);
  fillChangeSet(s, c, d, changeIds, o, actor.id);
  recordAudit(s, actor, "review.changeset_update", { kind: "ChangeSet", id }, o.now, { rationale: changeIds.join(",") });
  return d;
}

const getDraft = (c: ReviewCandidate, id: string) => c.change_sets.find((d) => d.change_set.id === id) ?? fail("not_found", `Không có ChangeSet ${id} trong candidate ${c.id}.`);

function fillChangeSet(s: BaselineStore, c: ReviewCandidate, d: DraftChangeSet, changeIds: string[], o: ReviewValidateOptions, by: string) {
  if (!changeIds.length) fail("invalid", "ChangeSet cần ít nhất một change.");
  const picked = changeIds.map((id) => getChange(c, id));
  const notAccepted = picked.filter((p) => p.status !== "accepted");
  if (notAccepted.length) fail("invalid_state", `Chỉ change đã accepted mới vào ChangeSet: ${notAccepted.map((p) => `${p.id} (${p.status})`).join(", ")}.`);
  const other = c.change_sets.filter((x) => x !== d && x.change_set.changes.some((ch) => changeIds.includes(ch.id)));
  if (other.length) fail("invalid_state", `Change đã nằm trong ChangeSet khác: ${other.map((x) => x.change_set.id).join(", ")}.`);
  const changes = picked.map(toArchChange);
  // Change accepted nhưng phụ thuộc change khác chưa chọn → không áp dụng được, giữ accepted, không vào ChangeSet.
  const r = applyChanges(versionModel(s, c.base_version), changes);
  if (r.problems.length) fail("invalid", `ChangeSet không áp dụng được lên version ${c.base_version}: ${r.problems.map((p) => `${p.change_id} ${p.kind}: ${p.message}`).join("; ")}.`, r.problems);
  d.change_set.changes = changes;
  d.validation = runValidation(s, r.model, o, by);
}

// FR-06.13: gửi ChangeSet sang URD-07 (in_review). Cần: ChangeSet khớp nội dung change hiện tại, validation candidate còn hiệu lực,
// và người gửi xác nhận đã xem các mục chưa xử lý. Không tạo approval, không publish.
export function markReady(s: BaselineStore, c: ReviewCandidate, changeSetId: string, actor: Actor, o: ReviewValidateOptions & { acknowledge?: boolean }) {
  requirePermission(s, actor, "change.propose", o.now);
  const d = getDraft(c, changeSetId);
  if (d.submitted) fail("invalid_state", `ChangeSet ${changeSetId} đã gửi.`);
  const stale = d.change_set.changes.filter((ch) => !same(ch, toArchChange(getChange(c, ch.id))) || getChange(c, ch.id).status !== "accepted");
  if (stale.length) fail("invalid_state", `ChangeSet ${changeSetId} không còn khớp change hiện tại (${stale.map((x) => x.id).join(", ")}); cập nhật ChangeSet.`);
  if (!validationFresh(s, c)) fail("invalid_state", "Validation của candidate chưa chạy hoặc đã cũ; chạy lại trước khi chuyển bước (FR-06.07).");
  const open = openItems(s, c);
  if (open.length && !o.acknowledge) fail("invalid_state", `Còn ${open.length} mục chưa xử lý; xem và xác nhận trước khi chuyển bước.`, open);
  const r = submitChangeSet(s, structuredClone(d.change_set), actor, o.now);
  d.change_set = structuredClone(r.change_set);
  d.submitted = true;
  for (const ch of r.change_set.changes) getChange(c, ch.id).status = "in_review";
  c.status = "ready_for_review";
  recordAudit(s, actor, "review.ready", { kind: "ReviewCandidate", id: c.id }, o.now,
    { related_version: r.version.version, rationale: `ChangeSet ${changeSetId}${open.length ? `; ${open.length} mục mở đã xác nhận` : ""}` });
  return { ...r, open_items: open };
}

// FR-06.13: yêu cầu discovery bổ sung. Candidate chuyển needs_discovery; URD-03 tạo DiscoveryRun mới từ yêu cầu này.
export function requestDiscovery(s: BaselineStore, c: ReviewCandidate, reason: string, refs: Target[], actor: Actor, now: Date): DiscoveryRequest {
  requirePermission(s, actor, "change.review", now);
  if (!reason?.trim()) fail("invalid", "Cần lý do yêu cầu discovery.");
  const r: DiscoveryRequest = { id: seq("DRQ", c.discovery_requests.length + 1), candidate_id: c.id, reason, refs: structuredClone(refs), requested_by: actor.id, requested_at: now.toISOString() };
  c.discovery_requests.push(r);
  c.status = "needs_discovery";
  recordAudit(s, actor, "review.request_discovery", { kind: "ReviewCandidate", id: c.id }, now, { rationale: reason });
  return r;
}

// ---------------------------------------------------------------- ghi đĩa
// <store>/reviews/<candidate id>.json. Quyết định, comment, lịch sử sửa, yêu cầu discovery chỉ ghi thêm;
// assertion/proposed change không được xoá khỏi candidate (giữ dấu vết proposal bị từ chối).

const reviewPath = (dir: string, id: string) => {
  if (!/^[A-Za-z0-9._-]+$/.test(id)) fail("invalid", `Candidate id không hợp lệ cho tên file: ${id}`);
  return resolve(dir, "reviews", `${id}.json`);
};
export const candidateExists = (dir: string, id: string) => existsSync(reviewPath(dir, id));
export function loadCandidate(dir: string, id: string): ReviewCandidate {
  const p = reviewPath(dir, id);
  if (!existsSync(p)) fail("not_found", `Không có candidate ${id} trong ${dir}.`);
  return JSON.parse(readFileSync(p, "utf8")) as ReviewCandidate;
}
export function saveCandidate(dir: string, c: ReviewCandidate): void {
  const p = reviewPath(dir, c.id);
  if (existsSync(p)) {
    const old = JSON.parse(readFileSync(p, "utf8")) as ReviewCandidate;
    for (const k of ["decisions", "comments", "edits", "discovery_requests"] as const) {
      const a = old[k] as unknown[], b = c[k] as unknown[];
      if (a.some((x, i) => !same(x, b[i]))) fail("invalid_state", `Lịch sử ${k} của candidate ${c.id} đã ghi không được sửa hay xoá.`);
    }
    for (const k of ["assertions", "proposed_changes"] as const) {
      const gone = (old[k] as { id: string }[]).filter((x) => !(c[k] as { id: string }[]).some((y) => y.id === x.id));
      if (gone.length) fail("invalid_state", `Không được xoá ${k} khỏi candidate: ${gone.map((x) => x.id).join(", ")}.`);
    }
  }
  mkdirSync(resolve(dir, "reviews"), { recursive: true });
  writeFileSync(p, JSON.stringify(c, null, 2) + "\n");
}
