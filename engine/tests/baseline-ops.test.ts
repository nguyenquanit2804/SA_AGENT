import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import {
  addDecision, addException, can, createVersion, currentApproved, expireExceptions, GovernanceError, initStore,
  listAudit, loadStore, migrateV01, publish, publishGate, recordApproval, reviewChangeSet, revokeException,
  rollback, saveStore, setDecisionStatus, submitChangeSet, submitVersion, versionModel,
  type Actor, type BaselineStore, type GovernanceErrorCode, type ProjectAccessGrant, type ProjectRole,
} from "../src/baseline-ops.ts";
import type { ArchitectureChange, ChangeSet } from "../src/model-ops.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-21T00:00:00Z");
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MIN = resolve(here, "fixtures/minimal.yaml");
const load = (p: string) => structuredClone(readYaml(p) as ArchitectureModel);
const ch = (x: Partial<ArchitectureChange> & Pick<ArchitectureChange, "id" | "target" | "operation">): ArchitectureChange =>
  ({ assertion_ids: [], evidence_ids: [], rationale: "test", ...x });

const P = "PRJ-T";
const grant = (principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${principal_id}`, project_id: P, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const rev: Actor = { id: "rev", kind: "human" };
const appr: Actor = { id: "appr", kind: "human" };
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const fresh = () => initStore(P, [grant("arch", "architect"), grant("rev", "reviewer"), grant("appr", "approver"), grant("ai", "approver")]);
const gate = { baseline, now };

const throwsCode = (fn: () => unknown, code: GovernanceErrorCode) =>
  assert.throws(fn, (e: unknown) => e instanceof GovernanceError && e.code === code);

// v1 = MIN đã publish.
function published(): BaselineStore {
  const s = fresh();
  const v = createVersion(s, load(MIN), arch, now);
  submitVersion(s, v.version, arch, now);
  recordApproval(s, v.version, "accept", appr, now);
  publish(s, v.version, appr, gate);
  return s;
}
const renameSvc = (s: BaselineStore, id: string, name: string, base = "1"): ChangeSet => {
  const before = versionModel(s, base).entities.services[0];
  return {
    id, project_id: P, base_version: base, status: "proposed", created_by: "arch", created_at: now.toISOString(),
    changes: [ch({ id: `${id}-C1`, target: { type: "Service", id: "SVC-A" }, operation: "update", before, after: { ...before, name } })],
  };
};

// ---- FR-07.01 / 07.02
test("version: tạo draft có ID, metadata, checksum; snapshot trả bản sao", () => {
  const s = fresh();
  const v = createVersion(s, load(MIN), arch, now);
  assert.equal(v.version, "1");
  assert.equal(v.status, "draft");
  assert.equal(v.id, `ABV-${P}-1`);
  assert.ok(v.model_checksum);
  const m = versionModel(s, "1");
  m.entities.services[0].name = "sửa";
  assert.equal(versionModel(s, "1").entities.services[0].name, "Service A");
});

test("publish: MIN qua cổng; version approved, lifecycle approved, có BaselineLink", () => {
  const s = published();
  const v = currentApproved(s)!;
  assert.equal(v.version, "1");
  assert.equal(v.approved_by, "appr");
  assert.equal(versionModel(s, "1").metadata.lifecycle, "approved");
  assert.equal(s.links.length, 1);
  assert.equal(s.links[0].baseline_version, "1");
  assert.ok(s.links[0].validation_report_id);
  assert.equal(s.links[0].approval_ids.length, 1);
});

// ---- FR-07.03 / 07.05 / 07.07 / 07.04
test("ChangeSet: propose → review → approve → publish; version cũ superseded, proposal applied", () => {
  const s = published();
  const { change_set, version } = submitChangeSet(s, renameSvc(s, "CS-1", "Service A2"), arch, now);
  assert.equal(change_set.status, "in_review");
  assert.equal(version.status, "in_review");
  assert.equal(version.parent_version, "1");
  assert.equal(s.proposal_status["CS-1-C1"], "in_review");
  throwsCode(() => publish(s, version.version, appr, gate), "gate_failed");
  reviewChangeSet(s, "CS-1", "approve", rev, now);
  assert.equal(s.proposal_status["CS-1-C1"], "accepted");
  recordApproval(s, version.version, "accept", appr, now);
  publish(s, version.version, appr, gate);
  assert.equal(s.versions.find((x) => x.version === "1")!.status, "superseded");
  assert.equal(currentApproved(s)!.version, "2");
  assert.equal(s.change_sets[0].status, "applied");
  assert.equal(s.change_sets[0].applied_version, "2");
  assert.equal(s.proposal_status["CS-1-C1"], "applied");
  assert.equal(versionModel(s, "2").entities.services[0].name, "Service A2");
  assert.equal(versionModel(s, "1").entities.services[0].name, "Service A");
});

test("ChangeSet không áp dụng được → invalid, store không thêm gì", () => {
  const s = published();
  const cs = renameSvc(s, "CS-X", "x");
  cs.changes[0].before = { id: "SVC-A", name: "cũ" };
  throwsCode(() => submitChangeSet(s, cs, arch, now), "invalid");
  assert.equal(s.change_sets.length, 0);
  assert.equal(s.versions.length, 1);
});

// ---- business rule: AI không phê duyệt; quyền review ≠ quyền approve
test("quyền: AI workflow bị chặn approve/publish dù có grant; reviewer không approve được baseline", () => {
  const s = fresh();
  const v = createVersion(s, load(MIN), arch, now);
  submitVersion(s, v.version, arch, now);
  assert.ok(can(s, "ai", "baseline.approve", now));
  throwsCode(() => recordApproval(s, "1", "accept", ai, now), "not_human");
  throwsCode(() => publish(s, "1", ai, gate), "not_human");
  throwsCode(() => recordApproval(s, "1", "accept", rev, now), "forbidden");
  throwsCode(() => createVersion(s, load(MIN), rev, now), "forbidden");
  throwsCode(() => recordApproval(s, "1", "reject", appr, now), "invalid");
});

test("cổng: thiếu approval hoặc có request_changes → không publish", () => {
  const s = fresh();
  const v = createVersion(s, load(MIN), arch, now);
  submitVersion(s, v.version, arch, now);
  const g = publishGate(s, "1", gate);
  assert.equal(g.result.checks.mandatory_approvals_ok, false);
  assert.equal(g.result.passed, false);
  recordApproval(s, "1", "request_changes", appr, now, "thiếu NFR");
  assert.equal(publishGate(s, "1", gate).result.checks.mandatory_approvals_ok, false);
  recordApproval(s, "1", "accept", appr, now);
  assert.equal(publishGate(s, "1", gate).result.passed, true);
});

test("cổng: grant hết hạn sau khi duyệt → approval không còn hợp lệ", () => {
  const s = fresh();
  createVersion(s, load(MIN), arch, now);
  submitVersion(s, "1", arch, now);
  recordApproval(s, "1", "accept", appr, now);
  s.grants.find((g) => g.principal_id === "appr")!.expires_at = "2026-11-22T00:00:00Z";
  assert.equal(publishGate(s, "1", { baseline, now: new Date("2026-11-23T00:00:00Z") }).result.checks.mandatory_approvals_ok, false);
});

// ---- FR-07.08 / 07.12
test("cổng: KBM có ERROR chưa exception → fail; view outdated bị báo", () => {
  const s = fresh();
  createVersion(s, load(KBM), arch, now);
  submitVersion(s, "1", arch, now);
  recordApproval(s, "1", "accept", appr, now);
  const g = publishGate(s, "1", gate);
  assert.equal(g.result.passed, false);
  assert.equal(g.result.checks.no_uncovered_errors, false);
  assert.ok(g.result.blocking_findings.length >= 1);
  assert.equal(g.result.checks.required_views_synchronized, false);
  throwsCode(() => publish(s, "1", appr, gate), "gate_failed");
  assert.equal(currentApproved(s), undefined);
});

test("exception: chặn rule NON_EXCEPTABLE, thiếu rationale/scope; exception hợp lệ bao được ERROR", () => {
  const s = fresh();
  createVersion(s, load(KBM), arch, now);
  submitVersion(s, "1", arch, now);
  const base = { id: "EXC-1", rule_id: "MOD-ID-001", scope: [{ type: "Service" as const, id: "X" }], rationale: "r", risk_assessment: "low", owner: "arch" };
  throwsCode(() => addException(s, base, appr, now), "invalid");
  throwsCode(() => addException(s, { ...base, rule_id: "FLOW-002", rationale: "" }, appr, now), "invalid");
  throwsCode(() => addException(s, { ...base, rule_id: "FLOW-002", scope: [] }, appr, now), "invalid");
  throwsCode(() => addException(s, { ...base, rule_id: "FLOW-002" }, ai, now), "not_human");
  assert.equal(s.exceptions.length, 0);

  const err = publishGate(s, "1", gate).report.findings.find((f) => f.severity === "ERROR" && !["MOD-ID-001"].includes(f.rule_id))!;
  const scope = err.affected_refs.filter((r) => "type" in r) as { type: never; id: string }[];
  const e = addException(s, { ...base, id: "EXC-2", rule_id: err.rule_id, scope }, appr, now);
  assert.equal(e.status, "active");
  assert.equal(e.approved_by, "appr");
  const after = publishGate(s, "1", gate).report.findings.find((f) => f.id === err.id || (f.rule_id === err.rule_id && f.message === err.message))!;
  assert.equal(after.exception_id, "EXC-2");

  revokeException(s, "EXC-2", appr, now, "hết lý do");
  assert.equal(s.exceptions[0].status, "revoked");
  throwsCode(() => revokeException(s, "EXC-2", appr, now, "x"), "invalid_state");
});

test("exception: quá expires_at → expired", () => {
  const s = fresh();
  addException(s, { id: "EXC-1", rule_id: "FLOW-002", scope: [{ type: "FlowStep", id: "FS-1" }], rationale: "r", risk_assessment: "low", owner: "arch", expires_at: "2026-12-01T00:00:00Z" }, appr, now);
  assert.deepEqual(expireExceptions(s, new Date("2026-11-30T00:00:00Z")), []);
  assert.deepEqual(expireExceptions(s, new Date("2026-12-02T00:00:00Z")), ["EXC-1"]);
  assert.equal(s.exceptions[0].status, "expired");
});

// ---- FR-07.10
test("conflict: ChangeSet dựa trên version đã bị thay → ConflictReport, không ghi đè", () => {
  const s = published();
  const a = renameSvc(s, "CS-A", "A");
  const b = renameSvc(s, "CS-B", "B");
  const { version } = submitChangeSet(s, a, arch, now);
  reviewChangeSet(s, "CS-A", "approve", rev, now);
  recordApproval(s, version.version, "accept", appr, now);
  publish(s, version.version, appr, gate);
  assert.throws(() => submitChangeSet(s, b, arch, now), (e: unknown) => {
    const g = e as GovernanceError;
    const d = g.detail as { base_version: string; current_version: string; conflicting_refs: { id: string }[] };
    return g.code === "conflict" && d.base_version === "1" && d.current_version === "2" && d.conflicting_refs.some((r) => r.id === "SVC-A");
  });
  assert.equal(versionModel(s, "2").entities.services[0].name, "A");
});

test("conflict: version in_review dựa trên baseline cũ không publish được", () => {
  const s = published();
  const { version: va } = submitChangeSet(s, renameSvc(s, "CS-A", "A"), arch, now);
  const { version: vb } = submitChangeSet(s, renameSvc(s, "CS-B", "B"), arch, now);
  for (const [id, v] of [["CS-A", va], ["CS-B", vb]] as const) { reviewChangeSet(s, id, "approve", rev, now); recordApproval(s, v.version, "accept", appr, now); }
  publish(s, va.version, appr, gate);
  const g = publishGate(s, vb.version, gate);
  assert.equal(g.result.checks.lifecycle_ok, false);
  assert.ok(g.reasons.some((r) => /reconcile/.test(r)));
});

// ---- FR-07.11
test("rollback: tạo version mới mang nội dung cũ, không xoá version nào", () => {
  const s = published();
  const { version } = submitChangeSet(s, renameSvc(s, "CS-1", "A2"), arch, now);
  reviewChangeSet(s, "CS-1", "approve", rev, now);
  recordApproval(s, version.version, "accept", appr, now);
  publish(s, version.version, appr, gate);
  throwsCode(() => rollback(s, "1", appr, now, ""), "invalid");
  throwsCode(() => rollback(s, "2", appr, now, "x"), "invalid_state");
  throwsCode(() => rollback(s, "1", ai, now, "x"), "not_human");
  const r = rollback(s, "1", appr, now, "A2 lỗi");
  assert.equal(r.version, "3");
  assert.equal(r.status, "draft");
  assert.equal(r.parent_version, "2");
  assert.equal(s.versions.length, 3);
  assert.equal(versionModel(s, "3").entities.services[0].name, "Service A");
  assert.equal(versionModel(s, "3").metadata.lifecycle, "draft");
  assert.equal(currentApproved(s)!.version, "2");
  assert.ok(s.audit.some((a) => a.action === "baseline.rollback" && /A2 lỗi/.test(a.rationale ?? "")));
});

// ---- FR-07.06
test("ADR: proposed → accepted; ADR mới supersedes ADR cũ; chuyển trạng thái sai bị chặn", () => {
  const s = published();
  const adr = (id: string, supersedes?: string[]) => ({ id, title: "T", status: "accepted" as const, context: "c", decision: "d", rationale: ["r"], consequences: [], ...(supersedes ? { supersedes } : {}) });
  assert.equal(addDecision(s, adr("ADR-001"), arch, now).status, "proposed");
  throwsCode(() => addDecision(s, { ...adr("ADR-009"), rationale: [] }, arch, now), "invalid");
  throwsCode(() => addDecision(s, adr("ADR-009", ["ADR-404"]), arch, now), "invalid");
  setDecisionStatus(s, "ADR-001", "accepted", arch, now);
  assert.equal(s.decisions[0].decision_maker, "arch");
  addDecision(s, adr("ADR-002", ["ADR-001"]), arch, now);
  setDecisionStatus(s, "ADR-002", "accepted", arch, now);
  assert.equal(s.decisions[0].status, "superseded");
  throwsCode(() => setDecisionStatus(s, "ADR-001", "accepted", arch, now), "invalid_state");
  s.grants.push(grant("ai2", "architect"));
  addDecision(s, adr("ADR-003"), { id: "ai2", kind: "ai_workflow" }, now);
  throwsCode(() => setDecisionStatus(s, "ADR-003", "accepted", { id: "ai2", kind: "ai_workflow" }, now), "not_human");
});

// ---- FR-07.13
test("audit: ghi đủ hành động, đọc cần audit.read", () => {
  const s = published();
  const actions = listAudit(s, appr, now).map((a) => a.action);
  assert.deepEqual(actions, ["version.create", "version.submit", "baseline.approve", "baseline.publish"]);
  assert.ok(listAudit(s, appr, now, { action: "baseline.approve" }).every((a) => a.actor_kind === "human" && a.actor_id === "appr"));
  throwsCode(() => listAudit(s, rev, now), "forbidden");
});

// ---- FR-07.14
test("migration v0.1: tham chiếu nhúng → relationship, lifecycle về draft, không tự phê duyệt", () => {
  const raw = load(MIN) as ArchitectureModel & Record<string, any>;
  raw.model_version = "0.1";
  raw.metadata.lifecycle = "approved";
  raw.relationships = raw.relationships.filter((r) => r.id !== "REL-003");
  raw.entities.services[0].provides = ["CAP-A"];
  const r = migrateV01(raw, { baseline, now });
  assert.equal(r.model.model_version, "0.2");
  assert.equal(r.model.metadata.lifecycle, "draft");
  assert.ok(r.model.relationships.some((x) => x.type === "provides" && x.source.id === "SVC-A" && x.target.id === "CAP-A"));
  assert.equal("provides" in r.model.entities.services[0], false);
  assert.deepEqual(r.report.errors, []);
  assert.equal(r.report.migrated, true);
  assert.ok(r.changes.some((c) => /lifecycle approved → draft/.test(c)));
});

test("migration v0.1: tham chiếu không resolve → unresolved_refs, migrated=false", () => {
  const raw = load(MIN) as ArchitectureModel & Record<string, any>;
  raw.model_version = "0.1";
  raw.entities.services[0].provides = ["CAP-X"];
  (raw.entities.services[0] as any).deployment.targets[0].target = "không có";
  const r = migrateV01(raw, { baseline, now });
  assert.equal(r.report.migrated, false);
  assert.equal(r.report.unresolved_refs.length, 2);
  assert.ok(r.report.errors.some((e) => e.rule_id === "MOD-REF-001"));
  assert.ok(r.report.errors.some((e) => e.rule_id === "DEP-001"));
});

// ---- ghi đĩa
test("store: save/load round-trip; snapshot approved và audit cũ không sửa được", () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-baseline-"));
  try {
    const s = published();
    saveStore(dir, s);
    const back = loadStore(dir);
    assert.deepEqual(back, s);
    saveStore(dir, back);

    const tampered = loadStore(dir);
    tampered.models["1"].entities.services[0].name = "sửa lén";
    throwsCode(() => saveStore(dir, tampered), "invalid_state");

    const t2 = loadStore(dir);
    t2.audit[0].actor_id = "ai";
    throwsCode(() => saveStore(dir, t2), "invalid_state");

    const ok = loadStore(dir);
    createVersion(ok, load(MIN), arch, now);
    saveStore(dir, ok);
    assert.equal(readFileSync(join(dir, "audit.jsonl"), "utf8").trim().split("\n").length, ok.audit.length);
    assert.equal(loadStore(dir).versions.length, 2);
    writeFileSync(join(dir, "x"), "");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
