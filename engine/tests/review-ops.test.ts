import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import {
  createVersion, currentApproved, GovernanceError, initStore, publish, recordApproval, reviewChangeSet, submitVersion, versionModel,
  type Actor, type BaselineStore, type GovernanceErrorCode, type ProjectAccessGrant, type ProjectRole,
} from "../src/baseline-ops.ts";
import {
  addChange, candidateDiff, candidateModel, changeStatus, comment, createChangeSet, decide, editChange, listItems, loadCandidate,
  markReady, openCandidate, openEvidence, openItems, requestDiscovery, revalidate, saveCandidate, updateChangeSet, validationFresh,
  type CandidatePackage, type ProposedModelChange, type ReviewCandidate,
} from "../src/review-ops.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-22T00:00:00Z");
const MIN = resolve(here, "fixtures/minimal.yaml");
const load = () => structuredClone(readYaml(MIN) as ArchitectureModel);
const P = "PRJ-R";
const grant = (principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${principal_id}`, project_id: P, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const rev: Actor = { id: "rev", kind: "human" };
const appr: Actor = { id: "appr", kind: "human" };
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const viewer: Actor = { id: "view", kind: "human" };
const o = { baseline, now };
const throwsCode = (fn: () => unknown, code: GovernanceErrorCode) =>
  assert.throws(fn, (e: unknown) => e instanceof GovernanceError && e.code === code);

// v1 = MIN đã publish.
function store(): BaselineStore {
  const s = initStore(P, [grant("arch", "architect"), grant("rev", "reviewer"), grant("appr", "approver"), grant("ai", "reviewer"), grant("view", "viewer")]);
  createVersion(s, load(), arch, now);
  submitVersion(s, "1", arch, now);
  recordApproval(s, "1", "accept", appr, now);
  publish(s, "1", appr, o);
  return s;
}

function pkg(s: BaselineStore): CandidatePackage {
  const m = versionModel(s, "1");
  const pc = (id: string, target: ProposedModelChange["target"], after: unknown, extra: Partial<ProposedModelChange> = {}): ProposedModelChange => ({
    id, project_id: P, target, operation: "update", after, assertion_ids: [], evidence_ids: [], rationale: `AI đề xuất ${id}`,
    validation_findings: [], status: "proposed", created_by: "ai", created_at: now.toISOString(), ...extra,
  });
  const svc = m.entities.services[0], de = m.entities.data_entities[0], fs = m.entities.flow_steps[0], itf = m.entities.interfaces[0];
  const rel = m.relationships.find((r) => r.id === "REL-006")!, tn = m.deployment_topology!.nodes[0];
  return {
    id: "CAND-1", project_id: P, base_version: "1", run_id: "RUN-1",
    assertions: [
      { id: "AS-1", project_id: P, subject: { type: "Service", id: "SVC-A" }, predicate: "name", proposed_value: "Service A2",
        evidence_ids: ["EV-1"], assessment: "inference", confidence: 0.6, status: "proposed", rationale: "README gọi là Service A2", created_at: now.toISOString() },
      { id: "AS-2", project_id: P, subject: { type: "Interface", id: "IF-A" }, predicate: "protocol", proposed_value: "unknown",
        evidence_ids: [], assessment: "unknown", status: "proposed", created_at: now.toISOString() },
    ],
    proposed_changes: [
      pc("PC-SVC", { type: "Service", id: "SVC-A" }, { ...svc, name: "Service A2" }, { before: svc, assertion_ids: ["AS-1"], evidence_ids: ["EV-1"] }),
      pc("PC-REL", { id: "REL-006" }, { ...rel, attributes: { access_mode: "read" } }),
      pc("PC-DE", { type: "DataEntity", id: "DE-A" }, { ...de, name: "Entity A2" }),
      pc("PC-FS", { type: "FlowStep", id: "FS-A-01" }, { ...fs, name: "Gọi capability A" }),
      pc("PC-IF", { type: "Interface", id: "IF-A" }, { ...itf, name: "Interface A2" }, { assertion_ids: ["AS-2"], evidence_ids: ["EV-404"] }),
      pc("PC-TN", { type: "TopologyNode", id: "TN-A" }, { ...tn, name: "Node A2" }),
    ],
    artifacts: [{ id: "SA-1", project_id: P, name: "README.md", source_type: "document", ingested_at: now.toISOString(), classification: "internal" }],
    fragments: [{ id: "EV-1", artifact_id: "SA-1", locator: { type: "section", value: "## Services" }, excerpt: "Service A2 xử lý ..." }],
    issues: [{ id: "ISS-1", run_id: "RUN-1", kind: "conflicting_sources", refs: [{ type: "Service", id: "SVC-A" }], evidence_ids: ["EV-1"], description: "Tên khác nhau giữa README và config" }],
  };
}
const setup = () => { const s = store(); return { s, c: openCandidate(s, pkg(s), arch, now) }; };
const accept = (s: BaselineStore, c: ReviewCandidate, id: string) => decide(s, c, { kind: "proposed_change", id }, "accept", rev, now);

// ---- mở candidate
test("mở candidate: proposed → in_review, không tạo version, gói sai bị chặn", () => {
  const s = store();
  const c = openCandidate(s, pkg(s), arch, now);
  assert.ok(c.proposed_changes.every((p) => p.status === "in_review"));
  assert.equal(c.status, "in_review");
  assert.equal(s.versions.length, 1);
  const bad = pkg(s);
  bad.proposed_changes[0].assertion_ids = ["AS-404"];
  throwsCode(() => openCandidate(s, bad, arch, now), "invalid");
  throwsCode(() => openCandidate(s, { ...pkg(s), base_version: "9" }, arch, now), "not_found");
  throwsCode(() => openCandidate(s, pkg(s), viewer, now), "forbidden");
});

// ---- FR-06.01 / 06.08
test("FR-06.01/06.08: liệt kê đề xuất và lọc theo 6 nhóm", () => {
  const { s, c } = setup();
  assert.equal(listItems(s, c, viewer, now).length, 6);
  const by = (g: Parameters<typeof listItems>[4]) => listItems(s, c, viewer, now, g).map((x) => x.change.id);
  assert.deepEqual(by({ group: "entities" }), ["PC-SVC"]);
  assert.deepEqual(by({ group: "relationships" }), ["PC-REL"]);
  assert.deepEqual(by({ group: "data" }), ["PC-DE"]);
  assert.deepEqual(by({ group: "flows" }), ["PC-FS"]);
  assert.deepEqual(by({ group: "interfaces" }), ["PC-IF"]);
  assert.deepEqual(by({ group: "topology" }), ["PC-TN"]);
  assert.equal(listItems(s, c, viewer, now)[0].assertions[0].id, "AS-1");
});

// ---- FR-06.02
test("FR-06.02: diff candidate với version base; change bị reject không vào diff", () => {
  const { s, c } = setup();
  const d = candidateDiff(s, c, viewer, now);
  assert.equal(d.summary.update, 6);
  assert.ok(d.items.find((i) => i.ref.id === "SVC-A")!.changed_fields!.includes("name"));
  decide(s, c, { kind: "proposed_change", id: "PC-TN" }, "reject", rev, now, "không đúng");
  assert.equal(candidateDiff(s, c, viewer, now).summary.update, 5);
  assert.equal(versionModel(s, "1").entities.services[0].name, "Service A");
});

// ---- FR-06.03 / 06.04
test("FR-06.03/06.04: mở evidence kèm assessment, confidence, rationale, mâu thuẫn; evidence thiếu được báo", () => {
  const { s, c } = setup();
  const e = openEvidence(s, c, "PC-SVC", rev, now);
  assert.equal(e.fragments[0].id, "EV-1");
  assert.equal(e.fragments[0].artifact!.name, "README.md");
  assert.equal(e.assessment, "inference");
  assert.equal(e.confidence, 0.6);
  assert.equal(e.rationale, "AI đề xuất PC-SVC");
  assert.deepEqual(e.conflicts.map((i) => i.id), ["ISS-1"]);
  assert.deepEqual(openEvidence(s, c, "PC-IF", rev, now).missing_evidence_ids, ["EV-404"]);
  assert.equal(openEvidence(s, c, "AS-2", rev, now).assessment, "unknown");
  throwsCode(() => openEvidence(s, c, "PC-SVC", viewer, now), "forbidden");
  assert.ok(s.audit.some((a) => a.action === "evidence.open"));
});

// ---- FR-06.05 + rule
test("FR-06.05: accept/reject/request_changes ánh xạ đúng trạng thái; reject/request_changes cần rationale", () => {
  const { s, c } = setup();
  accept(s, c, "PC-SVC");
  assert.equal(changeStatus(s, c, "PC-SVC"), "accepted");
  decide(s, c, { kind: "proposed_change", id: "PC-DE" }, "reject", rev, now, "sai");
  assert.equal(changeStatus(s, c, "PC-DE"), "rejected");
  decide(s, c, { kind: "proposed_change", id: "PC-FS" }, "request_changes", rev, now, "thiếu bước");
  assert.equal(changeStatus(s, c, "PC-FS"), "in_review");
  decide(s, c, { kind: "assertion", id: "AS-1" }, "accept", rev, now);
  decide(s, c, { kind: "assertion", id: "AS-2" }, "request_changes", rev, now, "protocol?");
  assert.equal(c.assertions[0].status, "accepted");
  assert.equal(c.assertions[1].status, "needs_clarification");
  throwsCode(() => decide(s, c, { kind: "proposed_change", id: "PC-IF" }, "reject", rev, now), "invalid");
  assert.equal(c.decisions.length, 5);
  assert.equal(c.decisions[0].reviewer_id, "rev");
});

test("rule: accept assertion/change không tạo, approve hay publish baseline", () => {
  const { s, c } = setup();
  decide(s, c, { kind: "assertion", id: "AS-1" }, "accept", rev, now);
  accept(s, c, "PC-SVC");
  assert.equal(s.versions.length, 1);
  assert.equal(currentApproved(s)!.version, "1");
  assert.equal(s.approvals.length, 1);
  assert.equal(versionModel(s, "1").entities.services[0].name, "Service A");
});

// ---- FR-06.14 + AI không quyết định
test("FR-06.14: AI workflow không ghi quyết định; viewer/approver không review; reviewer không sửa", () => {
  const { s, c } = setup();
  throwsCode(() => decide(s, c, { kind: "proposed_change", id: "PC-SVC" }, "accept", ai, now), "not_human");
  throwsCode(() => decide(s, c, { kind: "proposed_change", id: "PC-SVC" }, "accept", viewer, now), "forbidden");
  throwsCode(() => decide(s, c, { kind: "proposed_change", id: "PC-SVC" }, "accept", appr, now), "forbidden");
  throwsCode(() => editChange(s, c, "PC-SVC", { rationale: "x" }, rev, now), "forbidden");
  throwsCode(() => createChangeSet(s, c, "CS-1", ["PC-SVC"], rev, o), "forbidden");
  assert.equal(c.decisions.length, 0);
});

// ---- FR-06.06 / 06.07
test("FR-06.06: SA sửa đề xuất AI, lịch sử giữ bản trước, change quay về in_review, validation cũ hết hiệu lực", () => {
  const { s, c } = setup();
  revalidate(s, c, arch, o);
  assert.ok(validationFresh(s, c));
  accept(s, c, "PC-DE");
  const after = { ...(c.proposed_changes[2].after as object), name: "Entity A3" };
  const e = editChange(s, c, "PC-DE", { after }, arch, now, "đổi tên theo glossary");
  assert.equal((e.previous.after as { name: string }).name, "Entity A2");
  assert.equal((e.next.after as { name: string }).name, "Entity A3");
  assert.equal(changeStatus(s, c, "PC-DE"), "in_review");
  assert.equal(c.validation, undefined);
  assert.ok(listItems(s, c, viewer, now).find((x) => x.change.id === "PC-DE")!.edited);
  throwsCode(() => editChange(s, c, "PC-DE", { after: { ...after, id: "DE-X" } }, arch, now), "invalid");
  const added = addChange(s, c, { id: "PC-NEW", target: { type: "Actor", id: "ACT-A" }, operation: "update", after: { id: "ACT-A", name: "Khách hàng", type: "human" }, assertion_ids: [], evidence_ids: [], rationale: "SA bổ sung" }, arch, now);
  assert.equal(added.created_by, "arch");
  throwsCode(() => addChange(s, c, { ...added }, arch, now), "invalid");
});

test("FR-06.07: validation chạy lại sau khi sửa; finding gắn vào change bị ảnh hưởng", () => {
  const { s, c } = setup();
  const v = revalidate(s, c, arch, o);
  assert.ok(v.report.id);
  assert.ok(openItems(s, c).every((i) => i.kind !== "validation_stale"));
  editChange(s, c, "PC-SVC", { after: { ...(c.proposed_changes[0].after as object), name: "Service A3" } }, arch, now);
  assert.ok(openItems(s, c).some((i) => i.kind === "validation_stale"));
  // Change làm model lỗi → finding hiện trên change đó.
  addChange(s, c, { id: "PC-BAD", target: { id: "REL-900" }, operation: "create",
    after: { id: "REL-900", type: "invokes", source: { type: "FlowStep", id: "FS-A-01" }, target: { type: "ServiceCapability", id: "CAP-404" } },
    assertion_ids: [], evidence_ids: [], rationale: "thử" }, arch, now);
  const r = revalidate(s, c, arch, o);
  assert.ok(r.report.findings.some((f) => f.severity === "ERROR"));
  assert.ok(c.proposed_changes.find((p) => p.id === "PC-BAD")!.validation_findings.length >= 1);
  assert.ok(openItems(s, c).some((i) => i.kind === "finding" && i.severity === "ERROR"));
});

// ---- FR-06.09
test("FR-06.09: comment và câu hỏi gắn với mục, comment rỗng bị chặn", () => {
  const { s, c } = setup();
  comment(s, c, { kind: "proposed_change", id: "PC-SVC" }, "question", "Nguồn nào đúng?", rev, now);
  comment(s, c, { kind: "assertion", id: "AS-1" }, "comment", "Đã đối chiếu config", rev, now);
  assert.equal(listItems(s, c, viewer, now)[0].comments[0].kind, "question");
  throwsCode(() => comment(s, c, { kind: "proposed_change", id: "PC-SVC" }, "comment", "  ", rev, now), "invalid");
  throwsCode(() => comment(s, c, { kind: "proposed_change", id: "PC-404" }, "comment", "x", rev, now), "not_found");
});

// ---- FR-06.10
test("FR-06.10: mục mở gồm issue, chưa quyết, cần làm rõ, evidence thiếu, chưa validate", () => {
  const { s, c } = setup();
  decide(s, c, { kind: "assertion", id: "AS-2" }, "request_changes", rev, now, "protocol?");
  decide(s, c, { kind: "proposed_change", id: "PC-FS" }, "request_changes", rev, now, "thiếu bước");
  const kinds = new Set(openItems(s, c).map((i) => i.kind));
  for (const k of ["issue", "undecided", "needs_clarification", "missing_evidence", "validation_stale"] as const) assert.ok(kinds.has(k), k);
});

// ---- FR-06.11 / 06.13 + rule
test("FR-06.11: ChangeSet chỉ nhận change accepted, giữ nguyên assertion_ids/evidence_ids/rationale", () => {
  const { s, c } = setup();
  throwsCode(() => createChangeSet(s, c, "CS-1", ["PC-SVC"], arch, o), "invalid_state");
  accept(s, c, "PC-SVC");
  accept(s, c, "PC-DE");
  const d = createChangeSet(s, c, "CS-1", ["PC-SVC"], arch, o);
  assert.equal(d.change_set.status, "proposed");
  assert.deepEqual(d.change_set.changes[0].assertion_ids, ["AS-1"]);
  assert.deepEqual(d.change_set.changes[0].evidence_ids, ["EV-1"]);
  assert.equal(d.change_set.changes[0].rationale, "AI đề xuất PC-SVC");
  assert.ok(d.validation.report.id);
  updateChangeSet(s, c, "CS-1", ["PC-SVC", "PC-DE"], arch, o);
  assert.equal(c.change_sets[0].change_set.changes.length, 2);
  throwsCode(() => createChangeSet(s, c, "CS-2", ["PC-DE"], arch, o), "invalid_state");
  assert.equal(s.change_sets.length, 0);
});

test("FR-06.13: ready-for-review chặn khi validation cũ hoặc còn mục mở chưa xác nhận; gửi xong ChangeSet in_review, không publish", () => {
  const { s, c } = setup();
  accept(s, c, "PC-SVC");
  createChangeSet(s, c, "CS-1", ["PC-SVC"], arch, o);
  throwsCode(() => markReady(s, c, "CS-1", arch, o), "invalid_state");
  revalidate(s, c, arch, o);
  assert.throws(() => markReady(s, c, "CS-1", arch, o), (e: unknown) => e instanceof GovernanceError && e.code === "invalid_state" && Array.isArray(e.detail));
  const r = markReady(s, c, "CS-1", arch, { ...o, acknowledge: true });
  assert.equal(r.change_set.status, "in_review");
  assert.equal(r.version.status, "in_review");
  assert.ok(r.open_items.length > 0);
  assert.equal(c.status, "ready_for_review");
  assert.equal(currentApproved(s)!.version, "1");
  // Sau khi gửi, trạng thái do URD-07 quyết.
  throwsCode(() => decide(s, c, { kind: "proposed_change", id: "PC-SVC" }, "reject", rev, now, "x"), "invalid_state");
  throwsCode(() => editChange(s, c, "PC-SVC", { rationale: "x" }, arch, now), "invalid_state");
  reviewChangeSet(s, "CS-1", "approve", rev, now);
  assert.equal(changeStatus(s, c, "PC-SVC"), "accepted");
  assert.ok(s.audit.some((a) => a.action === "review.ready"));
});

test("FR-06.13: ChangeSet cũ so với change đã sửa bị chặn gửi", () => {
  const { s, c } = setup();
  accept(s, c, "PC-SVC");
  createChangeSet(s, c, "CS-1", ["PC-SVC"], arch, o);
  editChange(s, c, "PC-SVC", { rationale: "sửa lý do" }, arch, now);
  accept(s, c, "PC-SVC");
  revalidate(s, c, arch, o);
  throwsCode(() => markReady(s, c, "CS-1", arch, { ...o, acknowledge: true }), "invalid_state");
  updateChangeSet(s, c, "CS-1", ["PC-SVC"], arch, o);
  assert.equal(markReady(s, c, "CS-1", arch, { ...o, acknowledge: true }).change_set.changes[0].rationale, "sửa lý do");
});

test("FR-06.13: yêu cầu discovery bổ sung → needs_discovery, cần lý do", () => {
  const { s, c } = setup();
  throwsCode(() => requestDiscovery(s, c, "", [], rev, now), "invalid");
  const r = requestDiscovery(s, c, "Thiếu thông tin protocol của IF-A", [{ type: "Interface", id: "IF-A" }], rev, now);
  assert.equal(r.candidate_id, "CAND-1");
  assert.equal(c.status, "needs_discovery");
});

test("rule: change accepted có thể chưa applied", () => {
  const { s, c } = setup();
  accept(s, c, "PC-SVC");
  assert.equal(changeStatus(s, c, "PC-SVC"), "accepted");
  assert.equal(versionModel(s, "1").entities.services[0].name, "Service A");
  assert.ok(candidateModel(s, c).included.includes("PC-SVC"));
});

// ---- FR-06.12 + rule không xoá dấu vết
test("FR-06.12: audit ghi ai, lúc nào, hành động, lý do", () => {
  const { s, c } = setup();
  decide(s, c, { kind: "proposed_change", id: "PC-DE" }, "reject", rev, now, "sai tên");
  const a = s.audit.find((x) => x.action === "review.decide")!;
  assert.equal(a.actor_id, "rev");
  assert.equal(a.actor_kind, "human");
  assert.equal(a.occurred_at, now.toISOString());
  assert.equal(a.target.id, "PC-DE");
  assert.match(a.rationale!, /reject: sai tên/);
});

test("rule: proposal bị từ chối và lịch sử quyết định không xoá được khi lưu", () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-review-"));
  try {
    const { s, c } = setup();
    decide(s, c, { kind: "proposed_change", id: "PC-DE" }, "reject", rev, now, "sai");
    saveCandidate(dir, c);
    const back = loadCandidate(dir, "CAND-1");
    assert.deepEqual(back, JSON.parse(JSON.stringify(c)));
    assert.equal(back.proposed_changes.find((p) => p.id === "PC-DE")!.status, "rejected");
    const t1 = loadCandidate(dir, "CAND-1");
    t1.proposed_changes = t1.proposed_changes.filter((p) => p.id !== "PC-DE");
    throwsCode(() => saveCandidate(dir, t1), "invalid_state");
    const t2 = loadCandidate(dir, "CAND-1");
    t2.decisions = [];
    throwsCode(() => saveCandidate(dir, t2), "invalid_state");
    throwsCode(() => loadCandidate(dir, "../x"), "invalid");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
