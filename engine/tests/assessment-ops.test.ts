import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createVersion, GovernanceError, initStore, versionModel, type Actor, type BaselineStore, type ProjectAccessGrant, type ProjectRole } from "../src/baseline-ops.ts";
import { loadBaseline, readYaml } from "../src/load.ts";
import { addRelation as addReqRelation, commitVersion, editRequirement, ingestRequirements, type RequirementSet } from "../src/requirement-ops.ts";
import { buildContext, confirmContext, reviewContextItems, type ArchitectureContextPackage } from "../src/context-ops.ts";
import { addOption, createWorkspace, recordDesignDecision, selectOption, submitOption, validateOption, type OptionDraft } from "../src/design-ops.ts";
import {
  addManualFinding, addRemediation, aiAssess, approveDeliverable, assessmentExists, assessmentReport, assessmentStaleness, DEFAULT_ASSESSMENT_CRITERIA,
  deliverableStaleness, effectiveSeverity, exportDeliverable, generateDeliverable, listAssessments, listDeliverables, loadAssessment, loadCriteria,
  loadDeliverable, markAssessmentStale, markDeliverableStale, nextAssessmentId, nextDeliverableId, regenerateDeliverable, rerunAssessment, reviewFinding,
  runAssessment, saveAssessment, saveDeliverable, SCOPE_NOTE, setCriteria, setManualSection, submitDeliverable, type AssessmentRun,
} from "../src/assessment-ops.ts";
import { modelFingerprint } from "../src/views.ts";
import type { LlmClient } from "../src/llm-provider.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MD = readFileSync(resolve(here, "../../architecture_ai_vi/DEMO-KBM/r2/requirements.md"), "utf8");
const now = new Date("2026-11-23T00:00:00Z");
const P = "PRJ-KBM";
const grant = (principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${principal_id}`, project_id: P, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const rev: Actor = { id: "rev", kind: "human" };
const view: Actor = { id: "view", kind: "human" };
const appr: Actor = { id: "appr", kind: "human" };
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const code = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; } return "ok"; };
const baseline = loadBaseline();
const all = ["REQ-KBM-001", "REQ-KBM-002", "REQ-KBM-003", "REQ-KBM-004", "REQ-KBM-005"];
const META = { id: "REQSET-KBM", name: "KBM requirements", business_domain: "Knowledge management", initiative: "KBM R2" };

function store(): BaselineStore {
  const s = initStore(P, [grant("arch", "architect"), grant("rev", "reviewer"), grant("view", "viewer"), grant("ai", "architect"), grant("appr", "approver")]);
  const m = structuredClone(readYaml(KBM) as ArchitectureModel);
  (m.entities.use_cases.find((u) => u.id === "UC-01") as Record<string, unknown>).requirement_refs = ["REQ-KBM-001"];
  createVersion(s, m, arch, now).status = "approved";
  return s;
}
function confirmed(s: BaselineStore, set: RequirementSet): ArchitectureContextPackage {
  let ctx = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: all }, sources: [] }, arch, now);
  ctx = reviewContextItems(s, ctx, ctx.items.filter((x) => x.status === "proposed" || x.status === "needs_clarification").map((x) => x.id), "accepted", rev, now);
  return confirmContext(s, ctx, rev, now);
}
function setup() {
  const s = store();
  const set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  const ctx = confirmed(s, set);
  const V = s.versions[0].version;
  return { s, set, ctx, V };
}
const itemOf = (ctx: ArchitectureContextPackage, ref: string) => ctx.items.find((i) => i.ref.id === ref)!;
const capOption = (ctx: ArchitectureContextPackage): OptionDraft => ({
  id: "OPT-02", name: "Thêm capability versioning", summary: "Thêm CAP-DOC-VERSION trên SVC-FILE.",
  elements: [
    { ref: { type: "ServiceCapability", id: "CAP-DOC-VERSION" }, disposition: "create", requirement_ids: ["REQ-KBM-004"], rationale: "Chưa có capability version riêng.", after: { name: "Quản lý version tài liệu" } },
    { ref: { id: "REL-DOC-VERSION" }, disposition: "create", requirement_ids: ["REQ-KBM-004"], rationale: "SVC-FILE cung cấp capability mới.",
      after: { type: "provides", source: { type: "Service", id: "SVC-FILE" }, target: { type: "ServiceCapability", id: "CAP-DOC-VERSION" } } },
    { ref: { type: "Service", id: "SVC-FILE" }, disposition: "extend", context_item_id: itemOf(ctx, "SVC-FILE").id, requirement_ids: ["REQ-KBM-001"], rationale: "Ghi rõ versioning.", after: { description: "Upload + versioning" } },
  ],
  assumptions: ["Storage đủ."], unresolved: [], dependencies: [], pros: ["Tách rõ."], cons: ["Đổi baseline."], risks: [],
});
function withCandidate() {
  const x = setup();
  let w = createWorkspace(x.s, { id: "DW-001", name: "KBM versioning", set: x.set, context: x.ctx }, arch, now);
  w = addOption(x.s, w, capOption(x.ctx), arch, now, { baseline });
  w = selectOption(x.s, w, "OPT-02", arch, now);
  w = validateOption(x.s, w, "OPT-02", x.ctx, x.set, arch, { baseline, now }).workspace;
  w = recordDesignDecision(x.s, w, { id: "ADR-010", title: "Versioning tài liệu", rationale: ["Tách capability version."] }, arch, now).workspace;
  const r = submitOption(x.s, w, arch, now);
  return { ...x, ws: r.workspace, cand: r.candidate };
}
const fakeLlm = (text: string): LlmClient => ({ kind: "anthropic" as never, model: "fake", complete: async () => ({ text, model: "fake" }) });
const run1 = (x: ReturnType<typeof setup>, o: Partial<Parameters<typeof runAssessment>[1]> = {}) =>
  runAssessment(x.s, { id: "ASM-001", target: { kind: "version", id: x.V }, set: x.set, context: x.ctx, ...o }, arch, now, { baseline });
const byRule = (r: AssessmentRun, id: string) => r.findings.filter((f) => f.rule_id === id);

// ---------------------------------------------------------------- FR-12.01, 12.02

test("FR-12.01: chạy assessment trên version; viewer bị chặn; id/criteria sai bị chặn", () => {
  const x = setup();
  assert.equal(code(() => runAssessment(x.s, { id: "ASM-001", target: { kind: "version", id: x.V }, set: x.set }, view, now, { baseline })), "forbidden");
  assert.equal(code(() => run1(x, { id: "bad id" })), "invalid");
  assert.equal(code(() => run1(x, { criteria: [{ id: "X", dimension: "nope" as never, text: "", kind: "rule", severity: "INFO" }] })), "invalid");
  assert.equal(code(() => run1(x, { decision_ids: ["ADR-404"] })), "not_found");
  const r = run1(x);
  assert.equal(r.status, "completed");
  assert.equal(r.target.kind, "version");
  assert.equal(r.target.model_fingerprint, modelFingerprint(versionModel(x.s, x.V)));
  assert.deepEqual(r.requirement_set, { id: x.set.id, version: x.set.version });
  assert.ok(r.findings.every((f) => f.origin === "rule" && f.status === "confirmed" && /^AF-\d{3}$/.test(f.id)));
  assert.ok(x.s.audit.some((a) => a.action === "assessment.run"));
});

test("FR-12.02/BR4: coverage — UC-01 covered qua requirement_refs, requirement không có link là unknown", () => {
  const r = run1(setup());
  const c = new Map(r.coverage.map((k) => [k.requirement_id, k]));
  assert.equal(c.get("REQ-KBM-001")!.status, "covered");
  assert.equal(c.get("REQ-KBM-001")!.via, "use_case_refs");
  assert.equal(c.get("REQ-KBM-004")!.status, "unknown");
  assert.equal(c.get("REQ-KBM-004")!.via, "none");
  assert.ok(r.limitations.some((l) => l.includes("unknown") && l.includes("REQ-KBM-004")));
  // functional unknown → INFO + assessment unknown, không phải WARNING
  const f = byRule(r, "ASM-FUNC-001").find((k) => k.requirement_ids.includes("REQ-KBM-004"))!;
  assert.equal(f.severity, "INFO");
  assert.equal(f.assessment, "unknown");
});

test("FR-12.02: link tới element không tồn tại → not_covered + ASM-TRACE-001", () => {
  const x = setup();
  x.set.links.push({ requirement_id: "REQ-KBM-004", target: { kind: "element", ref: { type: "Service", id: "SVC-GHOST" } }, created_by: "arch" });
  const r = run1(x);
  assert.equal(r.coverage.find((k) => k.requirement_id === "REQ-KBM-004")!.status, "not_covered");
  assert.ok(byRule(r, "ASM-TRACE-001").some((f) => f.requirement_ids.includes("REQ-KBM-004")));
  assert.ok(byRule(r, "ASM-FUNC-001").some((f) => f.requirement_ids.includes("REQ-KBM-004") && f.severity === "WARNING"));
});

// ---------------------------------------------------------------- FR-12.03..12.05

test("FR-12.04: finding từ rule R1 (validate review) giữ rule_id, dimension theo nhóm rule", () => {
  const r = run1(setup());
  const d4 = byRule(r, "DATA-004");
  assert.equal(d4.length, 4);
  assert.ok(d4.every((f) => f.dimension === "data" && f.severity === "WARNING" && f.assessment === "fact"));
  assert.ok(byRule(r, "FLOW-002").every((f) => f.dimension === "functional" && f.severity === "ERROR"));
  assert.ok(byRule(r, "REL-OWN-006").every((f) => f.dimension === "integration"));
});

test("FR-12.03: NFR chưa định lượng → WARNING; NFR chưa có thiết kế → INFO unknown", () => {
  const r = run1(setup());
  assert.ok(r.findings.some((f) => f.requirement_ids.includes("REQ-KBM-002") && f.severity === "WARNING" && /chưa định lượng/.test(f.rationale)));
  const p = r.findings.filter((f) => f.requirement_ids.includes("REQ-KBM-003") && f.dimension === "performance");
  assert.ok(p.some((f) => f.rule_id === "ASM-PERF-001" && f.severity === "INFO" && f.assessment === "unknown"));
  assert.ok(!p.some((f) => /chưa định lượng/.test(f.rationale)));
});

test("FR-12.03/12.05: constraint bắt buộc, gap context, calls thiếu Interface", () => {
  const x = setup();
  const r = run1(x);
  const comp = byRule(r, "ASM-COMP-001");
  for (const k of x.ctx.constraints.filter((c) => c.mandatory)) assert.ok(comp.some((f) => f.rationale.startsWith(k.id)), k.id);
  for (const g of x.ctx.gaps) assert.ok(r.findings.some((f) => f.rationale.startsWith(g.id)), g.id);
  const intf = byRule(r, "ASM-INT-001").filter((f) => f.targets.some((t) => "type" in t && t.type === "System"));
  assert.ok(intf.length > 0);
  assert.ok(intf.every((f) => f.targets[0].id.startsWith("REL-")));
  assert.equal(byRule(r, "ASM-OPS-001").length, 0);   // KBM có deployment topology
});

test("FR-12.05: conflicts_with mà cả hai requirement cùng covered → ASM-TRACE-001 inference", () => {
  const x = setup();
  x.set.links.push({ requirement_id: "REQ-KBM-004", target: { kind: "use_case", id: "UC-01" }, created_by: "arch" });
  x.set = addReqRelation(x.s, x.set, { from: "REQ-KBM-001", to: "REQ-KBM-004", type: "conflicts_with" }, arch, now);
  const r = run1(x);
  const f = byRule(r, "ASM-TRACE-001").find((k) => k.requirement_ids.length === 2)!;
  assert.ok(f);
  assert.equal(f.assessment, "inference");
});

test("BR1: dimension không có criterion bị bỏ qua và ghi vào limitations; SCOPE_NOTE luôn có", () => {
  const x = setup();
  const r = run1(x);
  assert.deepEqual(r.dimensions_skipped.map((d) => d.dimension), ["resilience"]);
  assert.ok(r.limitations.includes(SCOPE_NOTE));
  assert.ok(r.limitations.some((l) => l.startsWith("Chưa đánh giá: resilience")));
  // chỉ cấu hình data → các dimension khác không sinh finding
  const only = run1(x, { id: "ASM-002", criteria: DEFAULT_ASSESSMENT_CRITERIA.filter((c) => c.dimension === "data") });
  assert.ok(only.findings.length > 0 && only.findings.every((f) => f.dimension === "data"));
  assert.equal(only.dimensions_skipped.length, 9);
});

test("FR-12.01: không có context → limitation; context của requirement set khác → invalid", () => {
  const x = setup();
  const r = runAssessment(x.s, { id: "ASM-001", target: { kind: "version", id: x.V }, set: x.set }, arch, now, { baseline });
  assert.ok(r.limitations.some((l) => l.startsWith("Không có context package")));
  const other = { ...x.ctx, requirement_set: { ...x.ctx.requirement_set, id: "REQSET-OTHER" } };
  assert.equal(code(() => run1(x, { context: other })), "invalid");
});

test("FR-12.01: đánh giá candidate — cần candidate khớp; coverage tính cả element của option", () => {
  const x = withCandidate();
  assert.equal(code(() => runAssessment(x.s, { id: "ASM-001", target: { kind: "candidate", id: x.cand.id }, set: x.set }, arch, now, { baseline })), "invalid");
  const r = runAssessment(x.s, { id: "ASM-001", target: { kind: "candidate", id: x.cand.id }, set: x.set, context: x.ctx, design: x.ws, candidate: x.cand }, arch, now, { baseline });
  assert.equal(r.target.kind, "candidate");
  const c = r.coverage.find((k) => k.requirement_id === "REQ-KBM-004")!;
  assert.equal(c.status, "covered");
  assert.equal(c.via, "option_element");
  assert.ok(r.decision_ids.includes("ADR-010"));
  assert.equal(r.design_workspace_id, "DW-001");
});

// ---------------------------------------------------------------- AI / manual finding

test("FR-12.06: aiAssess — finding hợp lệ vào proposed/ai, finding sai bị loại kèm lý do", async () => {
  const x = setup();
  const r = run1(x);
  const out = JSON.stringify({ findings: [
    { dimension: "security", severity: "WARNING", rationale: "SVC-IAM chưa mô tả MFA.", requirement_ids: ["REQ-KBM-005"], assessment: "inference", targets: [{ type: "Service", id: "SVC-IAM" }] },
    { dimension: "resilience", severity: "INFO", rationale: "x", requirement_ids: [], assessment: "inference" },
    { dimension: "security", severity: "WARNING", rationale: "y", requirement_ids: ["REQ-404"], assessment: "inference" },
    { dimension: "security", severity: "WARNING", rationale: "z", requirement_ids: [], assessment: "fact" },
    { dimension: "security", severity: "WARNING", rationale: "w", requirement_ids: [], assessment: "inference", targets: [{ type: "Service", id: "SVC-GHOST" }] },
  ] });
  const model = readYaml(KBM) as ArchitectureModel;
  const res = await aiAssess(x.s, r, fakeLlm(out), ai, now, { set: x.set, model, baseline });
  assert.equal(res.added.length, 1);
  assert.equal(res.rejected.length, 4);
  const f = res.run.findings.find((k) => k.id === res.added[0])!;
  assert.equal(f.origin, "ai");
  assert.equal(f.status, "proposed");
  assert.equal(f.rule_id, "ASM-SEC-001");
  assert.ok(x.s.audit.some((a) => a.action === "assessment.ai"));
});

test("FR-12.06: aiAssess — output không phải JSON thì lỗi, không có findings thì ghi rejected", async () => {
  const x = setup();
  const r = run1(x);
  const model = readYaml(KBM) as ArchitectureModel;
  await assert.rejects(aiAssess(x.s, r, fakeLlm("không phải json"), ai, now, { set: x.set, model, baseline }));
  const res = await aiAssess(x.s, r, fakeLlm("{}"), ai, now, { set: x.set, model, baseline });
  assert.equal(res.added.length, 0);
  assert.equal(res.rejected[0].index, -1);
});

test("FR-12.06: finding thủ công — human ghi origin manual, status proposed; viewer bị chặn", () => {
  const x = setup();
  const r = run1(x);
  assert.equal(code(() => addManualFinding(x.s, r, { dimension: "security", severity: "INFO", rationale: "r" }, view, now, { set: x.set })), "forbidden");
  const out = addManualFinding(x.s, r, { dimension: "operability", severity: "INFO", rationale: "Chưa có runbook." }, arch, now, { set: x.set });
  const f = out.findings.at(-1)!;
  assert.equal(f.origin, "manual");
  assert.equal(f.status, "proposed");
  assert.equal(f.rule_id, "ASM-OPS-001");
  assert.equal(f.id, `AF-${String(out.findings.length).padStart(3, "0")}`);
});

// ---------------------------------------------------------------- FR-12.09

test("FR-12.09: review finding — chỉ human có change.review; reject/needs_expert cần note; adjust đổi severity", () => {
  const x = setup();
  let r = run1(x);
  const id = r.findings[0].id;
  assert.equal(code(() => reviewFinding(x.s, r, id, { action: "confirm" }, ai, now)), "not_human");
  assert.equal(code(() => reviewFinding(x.s, r, id, { action: "confirm" }, arch, now)), "forbidden");
  assert.equal(code(() => reviewFinding(x.s, r, id, { action: "reject" }, rev, now)), "invalid");
  assert.equal(code(() => reviewFinding(x.s, r, id, { action: "adjust" }, rev, now)), "invalid");
  assert.equal(code(() => reviewFinding(x.s, r, "AF-999", { action: "confirm" }, rev, now)), "not_found");
  r = reviewFinding(x.s, r, id, { action: "adjust", severity: "INFO", note: "Chấp nhận tạm." }, rev, now);
  const f = r.findings[0];
  assert.equal(f.status, "adjusted");
  assert.equal(effectiveSeverity(f), "INFO");
  assert.equal(f.reviewer, "rev");
  const id2 = r.findings[1].id;
  r = reviewFinding(x.s, r, id2, { action: "reject", note: "Không áp dụng." }, rev, now);
  assert.equal(code(() => reviewFinding(x.s, r, id2, { action: "confirm" }, rev, now)), "invalid_state");
  assert.ok(x.s.audit.some((a) => a.action === "assessment.finding.review"));
});

// ---------------------------------------------------------------- FR-12.08

test("FR-12.08: remediation — gắn ProposedModelChange có thật; change id lạ/không candidate bị chặn", () => {
  const x = withCandidate();
  const r = runAssessment(x.s, { id: "ASM-001", target: { kind: "candidate", id: x.cand.id }, set: x.set, context: x.ctx, design: x.ws, candidate: x.cand }, arch, now, { baseline });
  const fid = r.findings[0].id;
  const pc = x.cand.proposed_changes[0].id;
  assert.equal(code(() => addRemediation(x.s, r, fid, { description: "d", change_ids: [pc] }, arch, now)), "invalid");
  assert.equal(code(() => addRemediation(x.s, r, fid, { description: "d", change_ids: ["PMC-404"] }, arch, now, x.cand)), "not_found");
  assert.equal(code(() => addRemediation(x.s, r, fid, { description: " " }, arch, now)), "invalid");
  assert.equal(code(() => addRemediation(x.s, r, fid, { description: "d" }, view, now)), "forbidden");
  const out = addRemediation(x.s, r, fid, { description: "Áp change của option.", change_ids: [pc] }, arch, now, x.cand);
  const rem = out.findings[0].remediation[0];
  assert.equal(rem.id, `${fid}-R1`);
  assert.deepEqual(rem.change_ids, [pc]);
  assert.equal(rem.origin, "manual");
});

// ---------------------------------------------------------------- FR-12.13, 12.16

test("FR-12.13/12.16: requirement set đổi version → stale; stale chặn sửa; rerun giữ kết quả review", () => {
  const x = setup();
  let r = run1(x);
  const fp = r.target.model_fingerprint;
  assert.deepEqual(assessmentStaleness(r, { model_fingerprint: fp, set: x.set }), []);
  r = reviewFinding(x.s, r, r.findings[0].id, { action: "needs_expert", note: "Hỏi DBA." }, rev, now);
  let set = editRequirement(x.s, x.set, "REQ-KBM-002", { text: "Tìm kiếm phản hồi trong 1 giây." }, arch, now);
  set = commitVersion(x.s, set, arch, now).set;
  const reasons = assessmentStaleness(r, { model_fingerprint: fp, set });
  assert.ok(reasons.some((k) => k.startsWith(`requirement_set ${x.set.version} → ${set.version}`)));
  assert.ok(assessmentStaleness(r, { model_fingerprint: "other", set: x.set }).some((k) => k.includes("fingerprint")));
  const st = markAssessmentStale(x.s, r, reasons, view, now);
  assert.equal(st.status, "stale");
  assert.equal(code(() => reviewFinding(x.s, st, st.findings[0].id, { action: "confirm" }, rev, now)), "invalid_state");
  const again = rerunAssessment(x.s, st, { id: "ASM-002", target: { kind: "version", id: x.V }, set: x.set, context: x.ctx }, arch, now, { baseline });
  assert.equal(again.rerun_of, "ASM-001");
  assert.equal(again.findings[0].status, "needs_expert");
  assert.equal(again.findings[0].review_note, "Hỏi DBA.");
  assert.ok(x.s.audit.some((a) => a.action === "assessment.rerun"));
});

test("FR-12.07: báo cáo assessment markdown có coverage, finding, limitations", () => {
  const md = assessmentReport(run1(setup()));
  assert.ok(md.includes("ASM-001"));
  assert.ok(md.includes("REQ-KBM-001"));
  assert.ok(md.includes("DATA-004"));
  assert.ok(md.includes(SCOPE_NOTE));
});

// ---------------------------------------------------------------- FR-12.10..12.12 deliverable

test("FR-12.10/BR6: SAD — đủ section, phần thiếu ghi \"chưa có thông tin\", không bịa", () => {
  const x = setup();
  const r = run1(x);
  const d = generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: { kind: "version", id: x.V }, set: x.set, run: r, context: x.ctx }, view, now, { baseline });
  assert.deepEqual(d.sections.map((k) => k.key), ["scope", "context", "options", "components", "interactions", "data", "deployment", "nfr", "assessment", "decisions", "limitations"]);
  assert.equal(d.status, "draft");
  assert.equal(d.revision, 1);
  assert.equal(d.template_id, "TPL-SAD-v1");
  const sec = (k: string) => d.sections.find((s) => s.key === k)!;
  assert.deepEqual(sec("options").gaps, ["chưa có thông tin: solution option (URD-10)"]);
  assert.deepEqual(sec("decisions").gaps, ["chưa có thông tin: architecture decision"]);
  assert.ok(sec("nfr").gaps.some((g) => g.includes("REQ-KBM-003")));
  assert.ok(sec("components").sources.some((s) => s.id === "SVC-FILE"));
  assert.ok(sec("assessment").content.includes("Chưa đánh giá: resilience"));
  assert.equal(d.inputs.assessment_run_id, "ASM-001");
  assert.ok(d.sections.every((k) => k.origin === "generated"));
});

test("FR-12.11: export md có header nguồn + SCOPE_NOTE + nhãn sinh tự động", () => {
  const x = setup();
  const d = generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: { kind: "version", id: x.V }, set: x.set }, arch, now, { baseline });
  const md = exportDeliverable(x.s, d, view, now, "md");
  assert.ok(md.includes(d.inputs.model.fingerprint));
  assert.ok(md.includes(`${x.set.id}`));
  assert.ok(md.includes(SCOPE_NOTE));
  assert.ok(md.includes("sinh tự động"));
  assert.ok(md.includes("chưa có thông tin: assessment run"));
  assert.equal(code(() => exportDeliverable(x.s, d, view, now, "csv")), "invalid");
  assert.equal(code(() => exportDeliverable(x.s, d, view, now, "mmd")), "invalid");
});

test("FR-12.12: RTM có bảng 9 cột, xuất csv; diagrams xuất mmd; data_model lấy V06", () => {
  const x = setup();
  const t = { kind: "version" as const, id: x.V };
  const rtm = generateDeliverable(x.s, { id: "DLV-001", kind: "rtm", target: t, set: x.set }, arch, now, { baseline });
  const tab = rtm.sections[0].table!;
  assert.equal(tab[0].length, 9);
  assert.equal(tab.length, 1 + all.length);
  assert.equal(tab.find((r) => r[0] === "REQ-KBM-001")![3], "UC-01");
  const csv = exportDeliverable(x.s, rtm, view, now, "csv");
  assert.ok(csv.split("\n")[0].includes("Coverage"));
  const dia = generateDeliverable(x.s, { id: "DLV-002", kind: "diagrams", target: t, set: x.set }, arch, now, { baseline });
  assert.ok(dia.sections.length >= 5 && dia.sections.every((k) => k.format === "mermaid"));
  assert.ok(exportDeliverable(x.s, dia, view, now, "mmd").length > 0);
  const dm = generateDeliverable(x.s, { id: "DLV-003", kind: "data_model", target: t, set: x.set }, arch, now, { baseline });
  assert.equal(dm.sections[0].key, "erd");
  assert.ok(dm.sections[0].content.includes("erDiagram"));
});

test("FR-12.12: decision log — mỗi decision một section; không có decision thì ghi gap", () => {
  const x = setup();
  const t = { kind: "version" as const, id: x.V };
  const empty = generateDeliverable(x.s, { id: "DLV-001", kind: "decision_log", target: t, set: x.set }, arch, now, { baseline });
  assert.deepEqual(empty.sections[0].gaps, ["chưa có thông tin: architecture decision"]);
  const y = withCandidate();
  const d = generateDeliverable(y.s, { id: "DLV-001", kind: "decision_log", target: { kind: "version", id: y.V }, set: y.set }, arch, now, { baseline });
  assert.ok(d.sections.some((k) => k.key === "ADR-010" && k.content.includes("Tách capability version.")));
});

test("FR-12.11: deliverable từ run đánh giá target khác hoặc run stale bị chặn", () => {
  const x = withCandidate();
  const r = run1(x);
  assert.equal(code(() => generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: { kind: "candidate", id: x.cand.id }, set: x.set, candidate: x.cand, run: r }, arch, now, { baseline })), "invalid");
  const st = markAssessmentStale(x.s, r, ["x"], arch, now);
  assert.equal(code(() => generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: { kind: "version", id: x.V }, set: x.set, run: st }, arch, now, { baseline })), "invalid_state");
});

// ---------------------------------------------------------------- FR-12.15, 12.16, BR7, BR8, BR10

test("FR-12.15/BR7/BR8: sửa tay section — giữ khi tái sinh, cảnh báo khi phần sinh đổi", () => {
  const x = setup();
  const t = { kind: "version" as const, id: x.V };
  let d = generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: t, set: x.set }, arch, now, { baseline });
  assert.equal(code(() => setManualSection(x.s, d, "scope", { content: "x" }, ai, now)), "not_human");
  assert.equal(code(() => setManualSection(x.s, d, "scope", { content: " " }, arch, now)), "invalid");
  d = setManualSection(x.s, d, "scope", { content: "Phạm vi do SA viết." }, arch, now);
  d = setManualSection(x.s, d, "extra", { content: "Ghi chú thêm.", title: "Phụ lục" }, arch, now);
  assert.equal(d.sections.find((k) => k.key === "scope")!.origin, "manual");
  // không đổi đầu vào → không cảnh báo cho scope; extra không có trong template → cảnh báo
  let g = regenerateDeliverable(x.s, d, { target: t, set: x.set }, arch, now, { baseline });
  assert.equal(g.deliverable.revision, 2);
  assert.equal(g.deliverable.history.length, 1);
  assert.equal(g.deliverable.sections.find((k) => k.key === "scope")!.content, "Phạm vi do SA viết.");
  assert.deepEqual(g.warnings.map((w) => w.section_key), ["extra"]);
  // đổi requirement → nội dung sinh của scope đổi → cảnh báo
  const set = editRequirement(x.s, x.set, "REQ-KBM-002", { text: "Tìm kiếm phản hồi trong 1 giây." }, arch, now);
  g = regenerateDeliverable(x.s, d, { target: t, set }, arch, now, { baseline });
  assert.ok(g.warnings.some((w) => w.section_key === "scope"));
  assert.ok(exportDeliverable(x.s, g.deliverable, view, now, "md").includes("thủ công"));
});

test("FR-12.14/BR10: submit → in_review; chỉ human có baseline.approve được duyệt; không sửa khi in_review", () => {
  const x = setup();
  let d = generateDeliverable(x.s, { id: "DLV-001", kind: "rtm", target: { kind: "version", id: x.V }, set: x.set }, arch, now, { baseline });
  assert.equal(code(() => approveDeliverable(x.s, d, appr, now)), "invalid_state");
  assert.equal(code(() => submitDeliverable(x.s, d, view, now)), "forbidden");
  d = submitDeliverable(x.s, d, arch, now);
  assert.equal(d.status, "in_review");
  assert.equal(code(() => setManualSection(x.s, d, "rtm", { content: "x" }, arch, now)), "invalid_state");
  assert.equal(code(() => approveDeliverable(x.s, d, ai, now)), "not_human");
  assert.equal(code(() => approveDeliverable(x.s, d, arch, now)), "forbidden");
  d = approveDeliverable(x.s, d, appr, now, "OK");
  assert.equal(d.status, "approved");
  assert.equal(d.approved_by, "appr");
});

test("FR-12.16: deliverable stale khi model/requirement/assessment đổi", () => {
  const x = setup();
  const r = run1(x);
  const d = generateDeliverable(x.s, { id: "DLV-001", kind: "sad", target: { kind: "version", id: x.V }, set: x.set, run: r }, arch, now, { baseline });
  const fp = d.inputs.model.fingerprint;
  assert.deepEqual(deliverableStaleness(d, { model_fingerprint: fp, set: x.set, run: r }), []);
  const set = commitVersion(x.s, editRequirement(x.s, x.set, "REQ-KBM-002", { text: "Nhanh hơn 1s." }, arch, now), arch, now).set;
  assert.ok(deliverableStaleness(d, { model_fingerprint: "zzz", set, run: { ...r, status: "stale" } }).length >= 2);
  const st = markDeliverableStale(x.s, d, ["requirement đổi"], view, now);
  assert.equal(st.status, "stale");
  assert.equal(code(() => submitDeliverable(x.s, st, arch, now)), "invalid_state");
  assert.ok(x.s.audit.some((a) => a.action === "deliverable.stale"));
});

// ---------------------------------------------------------------- storage + criteria

test("Storage: lưu/đọc assessment, deliverable, criteria", () => {
  const dir = mkdtempSync(join(tmpdir(), "asm-"));
  try {
    const x = setup();
    assert.equal(nextAssessmentId(dir), "ASM-001");
    const r = run1(x);
    saveAssessment(dir, r);
    assert.ok(assessmentExists(dir, "ASM-001"));
    assert.deepEqual(loadAssessment(dir, "ASM-001"), r);
    assert.deepEqual(listAssessments(dir), ["ASM-001"]);
    assert.equal(nextAssessmentId(dir), "ASM-002");
    const d = generateDeliverable(x.s, { id: nextDeliverableId(dir), kind: "rtm", target: { kind: "version", id: x.V }, set: x.set }, arch, now, { baseline });
    saveDeliverable(dir, d);
    assert.deepEqual(loadDeliverable(dir, "DLV-001"), d);
    assert.deepEqual(listDeliverables(dir), ["DLV-001"]);
    assert.deepEqual(loadCriteria(dir), DEFAULT_ASSESSMENT_CRITERIA);
    assert.equal(code(() => setCriteria(x.s, dir, DEFAULT_ASSESSMENT_CRITERIA, ai, now)), "not_human");
    assert.equal(code(() => setCriteria(x.s, dir, [{ id: "X", dimension: "data", text: "", kind: "rule", severity: "INFO" }], arch, now)), "invalid");
    const list = [...DEFAULT_ASSESSMENT_CRITERIA, { id: "ASM-RES-001", dimension: "resilience" as const, text: "Có phương án HA/DR.", kind: "checklist" as const, severity: "WARNING" as const }];
    setCriteria(x.s, dir, list, arch, now);
    assert.equal(loadCriteria(dir).length, 10);
    const full = run1(x, { id: "ASM-002", criteria: loadCriteria(dir) });
    assert.equal(full.dimensions_skipped.length, 0);
    assert.ok(!full.limitations.some((l) => l.startsWith("Chưa đánh giá")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
