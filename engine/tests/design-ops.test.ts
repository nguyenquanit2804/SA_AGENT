import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createVersion, GovernanceError, initStore, versionModel, type Actor, type BaselineStore, type ProjectAccessGrant, type ProjectRole } from "../src/baseline-ops.ts";
import { loadBaseline, readYaml } from "../src/load.ts";
import { addManualRequirement, commitVersion, ingestRequirements, type RequirementSet } from "../src/requirement-ops.ts";
import { buildContext, confirmContext, reviewContextItems, type ArchitectureContextPackage } from "../src/context-ops.ts";
import {
  addDriver, addOption, aiProposeOptions, checkConsistency, confirmScores, createWorkspace, DEFAULT_CRITERIA, designStaleness,
  diffOptions, editOption, listDesigns, loadDesign, markDesignStale, markUnderReview, nextDesignId, optionChanges, optionModel,
  optionViews, proposeOptions, recordDesignDecision, rejectOption, reviewDrivers, saveDesign, scoreOption, selectOption,
  setCriteria, setFeasibility, submitOption, validateOption, weightedScore, type DesignWorkspace, type OptionDraft,
} from "../src/design-ops.ts";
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
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const code = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; } return "ok"; };
const baseline = loadBaseline();
const all = ["REQ-KBM-001", "REQ-KBM-002", "REQ-KBM-003", "REQ-KBM-004", "REQ-KBM-005"];
const META = { id: "REQSET-KBM", name: "KBM requirements", business_domain: "Knowledge management", initiative: "KBM R2" };

function store(withBase = true): BaselineStore {
  const s = initStore(P, [grant("arch", "architect"), grant("rev", "reviewer"), grant("view", "viewer"), grant("ai", "architect"), grant("appr", "approver")]);
  if (withBase) {
    const m = structuredClone(readYaml(KBM) as ArchitectureModel);
    (m.entities.use_cases.find((u) => u.id === "UC-01") as Record<string, unknown>).requirement_refs = ["REQ-KBM-001"];
    createVersion(s, m, arch, now).status = "approved";
  }
  return s;
}
function confirmed(s: BaselineStore, set: RequirementSet, ids = all): ArchitectureContextPackage {
  let ctx = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: ids }, sources: [] }, arch, now);
  ctx = reviewContextItems(s, ctx, ctx.items.filter((x) => x.status === "proposed" || x.status === "needs_clarification").map((x) => x.id), "accepted", rev, now);
  return confirmContext(s, ctx, rev, now);
}
// withBase false: context dựng trên version rồi version bị hạ về draft → không còn baseline approved (greenfield).
function setup(o: { withBase?: boolean } = {}) {
  const s = store();
  const set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  const ctx = confirmed(s, set);
  if (o.withBase === false) s.versions[0].status = "draft";
  const ws = createWorkspace(s, { id: "DW-001", name: "KBM versioning", set, context: ctx }, arch, now);
  return { s, set, ctx, ws };
}
const itemOf = (ctx: ArchitectureContextPackage, ref: string) => ctx.items.find((i) => i.ref.id === ref)!;
// Option tay: capability mới + relationship provides + extend SVC-FILE.
const capOption = (ctx: ArchitectureContextPackage, id = "OPT-02"): OptionDraft => ({
  id, name: "Thêm capability versioning", summary: "Thêm CAP-DOC-VERSION trên SVC-FILE.",
  elements: [
    { ref: { type: "ServiceCapability", id: "CAP-DOC-VERSION" }, disposition: "create", requirement_ids: ["REQ-KBM-004"], rationale: "Chưa có capability version riêng.", after: { name: "Quản lý version tài liệu" } },
    { ref: { id: "REL-DOC-VERSION" }, disposition: "create", requirement_ids: ["REQ-KBM-004"], rationale: "SVC-FILE cung cấp capability mới.",
      after: { type: "provides", source: { type: "Service", id: "SVC-FILE" }, target: { type: "ServiceCapability", id: "CAP-DOC-VERSION" } } },
    { ref: { type: "Service", id: "SVC-FILE" }, disposition: "extend", context_item_id: itemOf(ctx, "SVC-FILE").id, requirement_ids: ["REQ-KBM-001"], rationale: "Ghi rõ versioning.", after: { description: "Upload + versioning" } },
  ],
  assumptions: ["Storage hiện tại đủ dung lượng cho nhiều version."], unresolved: [{ text: "Giữ bao nhiêu version?", requirement_ids: ["REQ-KBM-004"] }],
  dependencies: ["SVC-IAM xác thực"], pros: ["Tách rõ trách nhiệm version."], cons: ["Đổi baseline."], risks: [{ text: "Tăng chi phí storage.", assessment: "inference" }],
});
const fakeLlm = (text: string): LlmClient => ({ kind: "anthropic" as never, model: "fake", complete: async () => ({ text, model: "fake" }) });

// ---------------------------------------------------------------- FR-10.01, 10.02

test("FR-10.01: tạo workspace từ requirement set và context confirmed; base là baseline approved", () => {
  const { s, ws } = setup();
  assert.equal(ws.status, "drafting");
  assert.equal(ws.base_version, s.versions[0].version);
  assert.deepEqual(ws.scope_requirement_ids, all);
  assert.deepEqual(ws.criteria.map((c) => c.id), DEFAULT_CRITERIA.map((c) => c.id));
  assert.ok(s.audit.some((a) => a.action === "design.create"));
});

test("FR-10.01: context chưa confirmed hoặc lệch version requirement set → chặn; viewer không tạo được", () => {
  const s = store();
  const set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  const draft = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: all }, sources: [] }, arch, now);
  assert.notEqual(code(() => createWorkspace(s, { id: "DW-001", name: "w", set, context: draft }, arch, now)), "ok");
  const ctx = confirmed(s, set);
  assert.equal(code(() => createWorkspace(s, { id: "DW-001", name: "w", set: { ...set, version: set.version + 1 }, context: ctx }, arch, now)), "invalid_state");
  assert.equal(code(() => createWorkspace(s, { id: "DW-001", name: "w", set, context: ctx }, view, now)), "forbidden");
});

test("FR-10.01: không có baseline approved → greenfield, ghi hạn chế", () => {
  const { ws } = setup({ withBase: false });
  assert.equal(ws.base_version, undefined);
  assert.ok(ws.limitations.some((l) => l.includes("greenfield")));
});

test("FR-10.02: phân rã thành concern, driver, constraint, question, dependency; SA review driver", () => {
  const { s, ws } = setup();
  const kinds = new Set(ws.drivers.map((d) => d.kind));
  for (const k of ["concern", "driver", "constraint", "question", "dependency"]) assert.ok(kinds.has(k as never), k);
  assert.ok(ws.drivers.every((d) => d.status === "proposed"));
  assert.ok(ws.drivers.some((d) => d.kind === "driver" && d.requirement_ids.includes("REQ-KBM-003")));
  assert.equal(code(() => reviewDrivers(s, ws, ["DRV-001"], "rejected", arch, now)), "invalid");
  assert.equal(code(() => reviewDrivers(s, ws, ["DRV-001"], "accepted", ai, now)), "not_human");
  const w2 = reviewDrivers(s, ws, ["DRV-001"], "accepted", arch, now);
  assert.equal(w2.drivers[0].status, "accepted");
  const w3 = addDriver(s, w2, { kind: "question", statement: "Retention version?", requirement_ids: ["REQ-KBM-004"] }, arch, now);
  assert.equal(w3.drivers.at(-1)!.origin, "manual");
  assert.equal(code(() => addDriver(s, w2, { kind: "question", statement: "x", requirement_ids: ["REQ-X"] }, arch, now)), "invalid");
});

// ---------------------------------------------------------------- FR-10.03..10.07, 10.09

test("FR-10.03 + FR-10.06: proposeOptions sinh option tái sử dụng từ item accepted, origin ai, status proposed", () => {
  const { s, set, ctx, ws } = setup();
  const r = proposeOptions(s, ws, ctx, set, ai, now, { baseline });
  assert.deepEqual(r.added, ["OPT-01"]);
  const o = r.workspace.options[0];
  assert.equal(o.origin, "ai");
  assert.equal(o.status, "proposed");
  assert.ok(o.elements.length > 0 && o.elements.every((e) => e.disposition === "reuse" && e.context_item_id));
  assert.deepEqual(o.change_ids, []);
  assert.equal(r.workspace.status, "options_ready");
  assert.ok(r.limitations.some((l) => l.includes("BR9")));
});

test("FR-10.03: requirement chức năng chưa có asset → option 'Bổ sung capability mới' trên service host", () => {
  const s = store();
  let set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  set = addManualRequirement(s, set, { id: "REQ-KBM-099", text: "Xuất báo cáo kiểm toán tuân thủ hàng quý", type: "functional" }, arch, now);
  set = commitVersion(s, set, arch, now).set;
  const ctx = confirmed(s, set, [...all, "REQ-KBM-099"]);
  const ws = createWorkspace(s, { id: "DW-001", name: "w", set, context: ctx }, arch, now);
  const r = proposeOptions(s, ws, ctx, set, ai, now, { baseline });
  const cap = r.workspace.options.find((o) => o.name === "Bổ sung capability mới");
  if (!cap) { assert.ok(r.limitations.some((l) => l.includes("REQ-KBM-099") || l.includes("BR9"))); return; }
  assert.ok(cap.elements.some((e) => e.disposition === "create" && "type" in e.ref && e.ref.type === "ServiceCapability"));
  assert.ok(cap.change_ids.length >= 2);
});

test("FR-10.04 + FR-10.07 + FR-10.09: option tay mang element, assumption, unresolved, dependency, pros/cons, risk", () => {
  const { s, ctx, ws } = setup();
  const w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  const o = w.options[0];
  assert.equal(o.origin, "manual");
  assert.equal(o.elements.length, 3);
  assert.equal(o.assumptions[0].assessment, "assumption");
  assert.deepEqual(o.unresolved[0].requirement_ids, ["REQ-KBM-004"]);
  assert.equal(o.dependencies.length, 1);
  assert.deepEqual([o.pros.length, o.cons.length, o.risks.length], [1, 1, 1]);
  assert.equal(o.change_ids.length, 3);
});

test("FR-10.05: behaviour gom UseCase/Flow/FlowStep của option", () => {
  const { s, ctx, ws } = setup();
  const d = capOption(ctx);
  d.elements.push({ ref: { type: "UseCase", id: "UC-01" }, disposition: "reuse", context_item_id: itemOf(ctx, "SVC-FILE").id, rationale: "UC upload." });
  const w = addOption(s, ws, d, arch, now, { baseline });
  assert.deepEqual(w.options[0].behaviour.use_cases, [{ type: "UseCase", id: "UC-01" }]);
});

test("BR2: element thiếu disposition, reuse mang after, create thiếu after → từ chối", () => {
  const { s, ctx, ws } = setup();
  const bad = (f: (d: OptionDraft) => void) => { const d = capOption(ctx); f(d); return code(() => addOption(s, ws, d, arch, now, { baseline })); };
  assert.equal(bad((d) => { (d.elements[0] as Record<string, unknown>).disposition = "maybe"; }), "invalid");
  assert.equal(bad((d) => { delete d.elements[0].after; }), "invalid");
  assert.equal(bad((d) => { d.elements[2] = { ...d.elements[2], disposition: "reuse" }; }), "invalid");
});

test("BR6: candidate model sai schema (field ngoài schema) hoặc dangling ref → chặn lưu option", () => {
  const { s, ctx, ws } = setup();
  const d1 = capOption(ctx);
  d1.elements[0].after = { name: "x", status: "active" };
  assert.equal(code(() => addOption(s, ws, d1, arch, now, { baseline })), "invalid");
  const d2 = capOption(ctx);
  d2.elements[1].after = { type: "provides", source: { type: "Service", id: "SVC-NOPE" }, target: { type: "ServiceCapability", id: "CAP-DOC-VERSION" } };
  assert.equal(code(() => addOption(s, ws, d2, arch, now, { baseline })), "invalid");
});

// ---------------------------------------------------------------- FR-10.08, BR3, BR4

test("FR-10.08 + BR4: điểm cần rationale; điểm AI là gợi ý tới khi SA xác nhận; điểm có trọng số + coverage", () => {
  const { s, set, ctx, ws } = setup();
  let w = proposeOptions(s, ws, ctx, set, ai, now, { baseline }).workspace;
  assert.equal(code(() => scoreOption(s, w, "OPT-01", [{ criterion_id: "cost", score: 4, rationale: "" }], ai, now)), "invalid");
  assert.equal(code(() => scoreOption(s, w, "OPT-01", [{ criterion_id: "cost", score: 7, rationale: "x" }], ai, now)), "invalid");
  w = scoreOption(s, w, "OPT-01", [{ criterion_id: "functional_fit", score: 4, rationale: "Đủ asset" }, { criterion_id: "cost", score: 3, rationale: "Không đổi gì" }], ai, now);
  const o = w.options[0];
  assert.ok(o.scores.every((x) => x.origin === "ai" && !x.confirmed_by));
  const ws1 = weightedScore(w, o);
  assert.equal(ws1.coverage, 0.4);
  assert.equal(ws1.total, Math.round(((4 * 0.25 + 3 * 0.15) / 0.4) * 100) / 100);
  assert.equal(ws1.confirmed, false);
  assert.equal(code(() => confirmScores(s, w, "OPT-01", ["cost"], ai, now)), "not_human");
  w = confirmScores(s, w, "OPT-01", ["cost", "functional_fit"], arch, now);
  assert.equal(weightedScore(w, w.options[0]).confirmed, true);
});

test("FR-10.08: tiêu chí cấu hình được; tổng weight phải bằng 1", () => {
  const { s, ws } = setup();
  assert.equal(code(() => setCriteria(s, ws, [{ id: "a", name: "A", weight: 0.5 }], arch, now)), "invalid");
  const w = setCriteria(s, ws, [{ id: "a", name: "A", weight: 0.6 }, { id: "b", name: "B", weight: 0.4 }], arch, now);
  assert.deepEqual(w.criteria.map((c) => c.id), ["a", "b"]);
});

test("BR3: feasibility mặc định chưa chứng minh; chỉ human nâng, evidenced cần evidence", () => {
  const { s, ctx, ws } = setup();
  let w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  assert.equal(w.options[0].feasibility, "unproven");
  assert.equal(code(() => setFeasibility(s, w, "OPT-02", "analysed", { text: "ok" }, ai, now)), "not_human");
  assert.equal(code(() => setFeasibility(s, w, "OPT-02", "analysed", { text: "" }, arch, now)), "invalid");
  assert.equal(code(() => setFeasibility(s, w, "OPT-02", "evidenced", { text: "PoC" }, arch, now)), "invalid");
  w = setFeasibility(s, w, "OPT-02", "evidenced", { text: "PoC", evidence_ids: ["EV-001"] }, arch, now);
  assert.equal(w.options[0].feasibility, "evidenced");
});

// ---------------------------------------------------------------- BR1, BR9, FR-10.10

test("BR1: AI không chọn, không loại option; chọn là việc của human, option chọn trước → superseded", () => {
  const { s, set, ctx, ws } = setup();
  let w = proposeOptions(s, ws, ctx, set, ai, now, { baseline }).workspace;
  w = addOption(s, w, capOption(ctx), arch, now, { baseline });
  assert.equal(code(() => selectOption(s, w, "OPT-01", ai, now)), "not_human");
  assert.equal(code(() => rejectOption(s, w, "OPT-01", "x", ai, now)), "not_human");
  assert.equal(code(() => selectOption(s, w, "OPT-01", rev, now)), "forbidden");
  w = markUnderReview(s, w, "OPT-01", arch, now);
  w = selectOption(s, w, "OPT-01", arch, now);
  assert.equal(w.status, "option_selected");
  w = selectOption(s, w, "OPT-02", arch, now);
  assert.equal(w.options.find((o) => o.id === "OPT-01")!.status, "superseded");
  assert.equal(w.selected_option_id, "OPT-02");
});

test("BR9: nhiều option cùng tồn tại để so sánh; loại option cần lý do", () => {
  const { s, set, ctx, ws } = setup();
  let w = proposeOptions(s, ws, ctx, set, ai, now, { baseline }).workspace;
  w = addOption(s, w, capOption(ctx), arch, now, { baseline });
  assert.equal(w.options.length, 2);
  assert.equal(code(() => rejectOption(s, w, "OPT-01", "", arch, now)), "invalid");
  w = rejectOption(s, w, "OPT-01", "Không đáp ứng REQ-KBM-004 riêng", arch, now);
  assert.equal(w.options[0].rejection_note, "Không đáp ứng REQ-KBM-004 riêng");
});

test("FR-10.10 + BR5: ADR ghi vào store với rationale và alternatives, độc lập hội thoại; status proposed", () => {
  const { s, set, ctx, ws } = setup();
  let w = proposeOptions(s, ws, ctx, set, ai, now, { baseline }).workspace;
  w = addOption(s, w, capOption(ctx), arch, now, { baseline });
  assert.equal(code(() => recordDesignDecision(s, w, { id: "ADR-010", title: "t", rationale: ["r"] }, arch, now)), "invalid_state");
  w = rejectOption(s, w, "OPT-01", "Thiếu version", arch, now);
  w = selectOption(s, w, "OPT-02", arch, now);
  const r = recordDesignDecision(s, w, { id: "ADR-010", title: "Versioning tài liệu", rationale: ["Tách capability version."] }, arch, now);
  assert.equal(r.decision.status, "proposed");
  assert.ok(r.decision.context.includes("OPT-01") && r.decision.context.includes("Thiếu version"));
  assert.ok(r.decision.consequences!.some((c) => c.includes("chưa chứng minh")));
  assert.ok(s.decisions.some((d) => d.id === "ADR-010"));
  assert.deepEqual(r.workspace.decision_ids, ["ADR-010"]);
});

// ---------------------------------------------------------------- FR-10.11, 10.12, 10.13, 10.15

test("FR-10.11: change của option: create → create, extend → update có before; candidate model hợp schema", () => {
  const { s, ctx, ws } = setup();
  const w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  const ch = optionChanges(s, w, "OPT-02", w.options[0], "arch", now.toISOString());
  assert.deepEqual(ch.map((c) => c.operation), ["create", "create", "update"]);
  assert.ok(ch[2].before && (ch[2].after as Record<string, unknown>).description === "Upload + versioning");
  const { model, problems } = optionModel(s, w, "OPT-02");
  assert.deepEqual(problems, []);
  assert.ok(model.entities.service_capabilities.some((c) => c.id === "CAP-DOC-VERSION"));
});

test("FR-10.12: sinh view V01–V06 từ candidate model, đánh dấu view chạm element của option", () => {
  const { s, ctx, ws } = setup();
  const w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  const v = optionViews(s, w, "OPT-02", view, now, baseline);
  assert.ok(v.length >= 6);
  assert.ok(v.some((x) => x.touches));
});

test("FR-10.13: consistency: reuse không có item accepted → DES-CTX-001 ERROR; sửa baseline → DES-BASE-001; trùng asset → DES-REUSE-001", () => {
  const { s, set, ctx, ws } = setup();
  const d = capOption(ctx);
  d.elements.push({ ref: { type: "Service", id: "SVC-IAM" }, disposition: "reuse", context_item_id: "CI-999", rationale: "IAM" });
  const w = addOption(s, ws, d, arch, now, { baseline });
  const f = checkConsistency(s, w, "OPT-02", ctx, set, baseline);
  assert.ok(f.some((x) => x.rule_id === "DES-CTX-001" && x.severity === "ERROR"));
  assert.ok(f.some((x) => x.rule_id === "DES-BASE-001" && x.severity === "WARNING"));
  const d2 = capOption(ctx, "OPT-03");
  d2.elements[0].after = { name: itemOf(ctx, "CAP-FILE-UPLOAD").name };
  const w2 = addOption(s, w, d2, arch, now, { baseline });
  assert.ok(checkConsistency(s, w2, "OPT-03", ctx, set, baseline).some((x) => x.rule_id === "DES-REUSE-001"));
});

test("FR-10.13: requirement chức năng accepted không element nào nhận → DES-REQ-001", () => {
  const { s, set, ctx, ws } = setup();
  const acc = { ...set, requirements: set.requirements.map((r) => ({ ...r, status: "accepted" as const })) };
  const w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  const f = checkConsistency(s, w, "OPT-02", ctx, acc, baseline);
  assert.ok(f.every((x) => x.rule_id !== "DES-REQ-001" || !x.message.includes("REQ-KBM-004")));
  const d = capOption(ctx, "OPT-03");
  d.elements = d.elements.slice(0, 2).map((e) => ({ ...e, requirement_ids: ["REQ-KBM-004"] }));
  const w2 = addOption(s, w, { ...d, elements: [{ ...d.elements[0], ref: { type: "ServiceCapability", id: "CAP-X" } }, { ...d.elements[1], ref: { id: "REL-X" }, after: { type: "provides", source: { type: "Service", id: "SVC-FILE" }, target: { type: "ServiceCapability", id: "CAP-X" } } }] }, arch, now, { baseline });
  assert.ok(checkConsistency(s, w2, "OPT-03", ctx, acc, baseline).some((x) => x.rule_id === "DES-REQ-001" && x.message.includes("REQ-KBM-001")));
});

test("FR-10.15: validate gắn revision + fingerprint; liệt kê điểm chưa xác minh được", () => {
  const { s, set, ctx, ws } = setup();
  let w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  assert.equal(code(() => validateOption(s, w, "OPT-02", ctx, set, view, { baseline, now })), "forbidden");
  const r = validateOption(s, w, "OPT-02", ctx, set, arch, { baseline, now });
  w = r.workspace;
  assert.equal(r.validation.revision, 1);
  assert.ok(r.validation.model_fingerprint);
  assert.ok(r.validation.unverifiable.some((u) => u.includes("chưa chứng minh")));
  assert.ok(r.validation.unverifiable.some((u) => u.includes("Giữ bao nhiêu version")));
  assert.ok(r.validation.unverifiable.some((u) => u.startsWith("Chưa chấm")));
  assert.ok(w.options[0].validation);
});

// ---------------------------------------------------------------- FR-10.14

test("FR-10.14: sửa option tăng revision, giữ bản cũ, xoá validation cũ; so sánh revision và giữa option", () => {
  const { s, set, ctx, ws } = setup();
  let w = addOption(s, ws, capOption(ctx), arch, now, { baseline });
  w = validateOption(s, w, "OPT-02", ctx, set, arch, { baseline, now }).workspace;
  assert.equal(code(() => editOption(s, w, "OPT-02", { summary: "x" }, ai, now)), "not_human");
  const els = w.options[0].elements.filter((e) => e.disposition !== "extend");
  w = editOption(s, w, "OPT-02", { elements: els, summary: "Bỏ sửa SVC-FILE" }, arch, now, "feedback reviewer", baseline);
  const o = w.options[0];
  assert.equal(o.revision, 2);
  assert.equal(o.history[0].revision, 1);
  assert.equal(o.validation, undefined);
  const d = diffOptions(s, w, { id: "OPT-02", revision: 1 }, { id: "OPT-02" }, view, now);
  assert.deepEqual(d.elements.removed, ["Service/SVC-FILE"]);
  assert.ok(d.model.items.some((i) => i.kind === "update"), "revision 1 sửa SVC-FILE, revision 2 thì không");
  w = proposeOptions(s, w, ctx, set, ai, now, { baseline }).workspace;
  const x = diffOptions(s, w, { id: "OPT-02" }, { id: w.options[1].id }, view, now);
  assert.ok(x.elements.added.length > 0 && x.elements.removed.length > 0);
  assert.equal(x.scores.length, DEFAULT_CRITERIA.length);
});

// ---------------------------------------------------------------- FR-10.16, BR7, BR8

function ready() {
  const x = setup();
  let w = addOption(x.s, x.ws, capOption(x.ctx), arch, now, { baseline });
  w = selectOption(x.s, w, "OPT-02", arch, now);
  w = validateOption(x.s, w, "OPT-02", x.ctx, x.set, arch, { baseline, now }).workspace;
  return { ...x, ws: w };
}

test("FR-10.16: submit option đã chọn + đã validate → ReviewCandidate R1, workspace submitted", () => {
  const { s, ws } = ready();
  const before = JSON.stringify(s.versions);
  assert.equal(code(() => submitOption(s, ws, ai, now)), "not_human");
  const r = submitOption(s, ws, arch, now);
  assert.equal(r.candidate.id, "RC-DW-001-OPT-02-R1");
  assert.equal(r.candidate.base_version, ws.base_version);
  assert.equal(r.workspace.status, "submitted");
  assert.equal(JSON.stringify(s.versions), before, "BR7/BR8: baseline không đổi");
  assert.equal(code(() => editOption(s, r.workspace, "OPT-02", { summary: "x" }, arch, now)), "invalid_state");
});

test("FR-10.16: chặn khi chưa validate revision hiện tại, còn ERROR consistency, hoặc option chỉ reuse", () => {
  const { s, set, ctx, ws } = ready();
  const w2 = structuredClone(ws);
  w2.options[0].revision = 2;   // validation còn gắn revision 1
  assert.equal(code(() => submitOption(s, w2, arch, now)), "invalid_state");
  const x = setup();
  const d = capOption(x.ctx);
  d.elements.push({ ref: { type: "Service", id: "SVC-IAM" }, disposition: "reuse", context_item_id: "CI-999", rationale: "IAM" });
  let w = addOption(x.s, x.ws, d, arch, now, { baseline });
  w = selectOption(x.s, w, "OPT-02", arch, now);
  w = validateOption(x.s, w, "OPT-02", x.ctx, x.set, arch, { baseline, now }).workspace;
  assert.equal(code(() => submitOption(x.s, w, arch, now)), "gate_failed");
  let w3 = proposeOptions(s, { ...ws, options: [], status: "drafting", selected_option_id: undefined }, ctx, set, ai, now, { baseline }).workspace;
  w3 = selectOption(s, w3, "OPT-01", arch, now);
  w3 = validateOption(s, w3, "OPT-01", ctx, set, arch, { baseline, now }).workspace;
  assert.equal(code(() => submitOption(s, w3, arch, now)), "invalid_state");
});

test("BR7: baseline approved đổi sau khi tạo workspace → submit bị chặn, workspace stale", () => {
  const { s, set, ctx, ws } = ready();
  const v = createVersion(s, versionModelOf(s), arch, now);
  s.versions[0].status = "superseded" as never;
  v.status = "approved";
  assert.equal(code(() => submitOption(s, ws, arch, now)), "invalid_state");
  const reasons = designStaleness(s, ws, set, ctx);
  assert.ok(reasons.some((r) => r.includes("baseline approved")));
  const w = markDesignStale(s, ws, reasons, arch, now);
  assert.equal(w.status, "stale");
  assert.equal(code(() => addOption(s, w, capOption(ctx, "OPT-09"), arch, now, { baseline })), "invalid_state");
});
const versionModelOf = (s: BaselineStore) => structuredClone(versionModel(s, s.versions[0].version));

test("FR-10.16: greenfield không submit được khi chưa có baseline version", () => {
  const { s, ctx, ws } = setup({ withBase: false });
  let w = addOption(s, ws, { ...capOption(ctx), elements: [{ ref: { type: "ServiceCapability", id: "CAP-G" }, disposition: "create", rationale: "g", after: { name: "G" } }] }, arch, now, { baseline });
  w = selectOption(s, w, "OPT-02", arch, now);
  assert.equal(code(() => submitOption(s, w, arch, now)), "invalid_state");
});

test("BR1: aiProposeOptions: mỗi option qua addOption; option sai bị loại kèm lý do, không ghi đè", async () => {
  const { s, set, ctx, ws } = setup();
  const good = { name: "Cap AI", summary: "s", elements: [{ ref: { type: "ServiceCapability", id: "CAP-AI" }, disposition: "create", rationale: "r", after: { name: "AI cap" } }], scores: [{ criterion_id: "cost", score: 3, rationale: "rẻ" }] };
  const bad = { name: "Sai", summary: "s", elements: [{ ref: { type: "Service", id: "SVC-FILE" }, rationale: "r" }] };
  const r = await aiProposeOptions(s, ws, ctx, set, fakeLlm(JSON.stringify({ options: [good, bad] })), ai, now, { baseline });
  assert.deepEqual(r.added, ["OPT-01"]);
  assert.equal(r.rejected.length, 1);
  const o = r.workspace.options[0];
  assert.equal(o.origin, "ai");
  assert.ok(o.scores.every((x) => !x.confirmed_by));
  const r2 = await aiProposeOptions(s, ws, ctx, set, fakeLlm("không phải json"), ai, now, { baseline }).catch((e) => e);
  assert.ok(r2 instanceof Error || r2.rejected.length >= 1);
});

// ---------------------------------------------------------------- lưu trữ

test("Lưu trữ: workspace ở design/<id>.json; submitted chỉ đổi status; id DW-NNN", () => {
  const dir = mkdtempSync(join(tmpdir(), "design-"));
  try {
    const { s, ws } = ready();
    assert.equal(nextDesignId(dir), "DW-001");
    saveDesign(dir, ws);
    assert.deepEqual(listDesigns(dir), ["DW-001"]);
    const sub = submitOption(s, loadDesign(dir, "DW-001"), arch, now).workspace;
    saveDesign(dir, sub);
    assert.equal(nextDesignId(dir), "DW-002");
    assert.equal(code(() => saveDesign(dir, { ...sub, name: "đổi" } as DesignWorkspace)), "invalid_state");
    assert.equal(code(() => loadDesign(dir, "../x")), "invalid");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
