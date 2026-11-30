import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createVersion, GovernanceError, initStore, versionModel, type Actor, type BaselineStore, type ProjectAccessGrant, type ProjectRole } from "../src/baseline-ops.ts";
import { loadBaseline, readYaml } from "../src/load.ts";
import { ingestRequirements, type RequirementSet } from "../src/requirement-ops.ts";
import { buildContext, confirmContext, reviewContextItems, type ArchitectureContextPackage } from "../src/context-ops.ts";
import {
  addEntity, addRelation, aiProposeDataModel, checkEntityShape, checkErdSync, createDataModel, dataModelIssues, dataModelStaleness,
  diffDataModel, editEntity, editRelation, erdView, exportDataModel, listDataModels, loadDataModel, markDataModelStale, nextDataModelId,
  proposeFromConcepts, proposeMapping, recordDataDecision, removeEntity, reviewDataItems, saveDataModel, setConcepts, setLayout,
  setPhysicalMapping, startReview, submitDataModel, validateDataModel, workspaceChanges, type DataModelWorkspace, type EntityDraft,
} from "../src/datamodel-ops.ts";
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
const REUSED = ["DE-DOCUMENT", "DE-FILE-OBJECT", "DE-DOCUMENT-CHECKSUM", "DE-DOCUMENT-ANALYST", "DE-DOCUMENT-VERSION"];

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
function setup(o: { withBase?: boolean } = {}) {
  const s = store();
  const set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  const ctx = confirmed(s, set);
  if (o.withBase === false) s.versions[0].status = "draft";
  const ws = createDataModel(s, { id: "DM-001", name: "KBM version note", set, context: ctx }, arch, now);
  return { s, set, ctx, ws };
}
// Entity mới: ghi chú cho từng version tài liệu; fk id_document_version trỏ DE-DOCUMENT-VERSION.
const NOTE: EntityDraft = {
  entity: { id: "DE-VERSION-NOTE", name: "VERSION_NOTE", description: "Ghi chú thay đổi của một version tài liệu",
    attributes: [{ name: "id", role: "pk" }, { name: "id_document_version", role: "fk" }, { name: "content", role: "important" }] },
  mode: "new", requirement_ids: ["REQ-KBM-004"], rationale: "Version cần ghi chú thay đổi.", owner_service: "SVC-FILE",
};
const NOTE_REL = { source: "DE-DOCUMENT-VERSION", target: "DE-VERSION-NOTE", cardinality: "1:N", relation_name: "có ghi chú", requirement_ids: ["REQ-KBM-004"] };
function withNote() {
  const x = setup();
  let ws = addEntity(x.s, x.ws, NOTE, arch, now, { baseline });
  ws = addRelation(x.s, ws, NOTE_REL, arch, now, { baseline });
  return { ...x, ws };
}
const fakeLlm = (text: string): LlmClient => ({ kind: "anthropic" as never, model: "fake", complete: async () => ({ text, model: "fake" }) });
const kinds = (ws: DataModelWorkspace, s: BaselineStore) => dataModelIssues(s, ws, { baseline }).map((i) => `${i.kind}:${i.targets[0]}`);

// ---------------------------------------------------------------- FR-11.01, 11.02

test("FR-11.01: tạo workspace từ requirement set + context confirmed; base là baseline approved", () => {
  const { s, ws } = setup();
  assert.equal(ws.status, "drafting");
  assert.equal(ws.revision, 1);
  assert.equal(ws.base_model.version, s.versions[0].version);
  assert.deepEqual([...ws.scope_requirement_ids].sort(), all);
  assert.equal(ws.physical_mapping_enabled, false);
  assert.ok(s.audit.some((a) => a.action === "datamodel.create"));
});

test("FR-11.01: viewer không tạo được; option chưa selected bị chặn", () => {
  const s = store();
  const set = ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
  const ctx = confirmed(s, set);
  assert.equal(code(() => createDataModel(s, { id: "DM-001", name: "x", set, context: ctx }, view, now)), "forbidden");
  assert.equal(code(() => createDataModel(s, { id: "DM-001", name: "x", set, context: ctx, option: { id: "OPT-01", status: "proposed" } }, arch, now)), "invalid_state");
  const ws = createDataModel(s, { id: "DM-001", name: "x", set, context: ctx, option: { id: "OPT-02", status: "selected" } }, arch, now);
  assert.equal(ws.option_id, "OPT-02");
});

test("FR-11.02: DataEntity trong context được seed dạng reuse, giữ nguyên ID (BR8)", () => {
  const { ws } = setup();
  assert.deepEqual(ws.entities.map((e) => e.entity.id).sort(), [...REUSED].sort());
  assert.ok(ws.entities.every((e) => e.mode === "reuse" && e.origin === "source" && e.status === "proposed"));
  assert.ok(REUSED.every((id) => ws.reusable.some((r) => r.ref.id === id && r.source_version)));
  // Entity reuse không tạo change.
  assert.equal(workspaceChanges(setup().s, ws, ws, () => true, "arch", now.toISOString()).length, 0);
});

test("FR-11.01: greenfield (không có baseline approved) ghi limitation, model nền rỗng", () => {
  const { ws } = setup({ withBase: false });
  assert.equal(ws.base_model.version, undefined);
  assert.ok(ws.limitations.some((l) => l.includes("Chưa có baseline approved")));
  assert.equal(ws.entities.length, 0);
});

// ---------------------------------------------------------------- FR-11.03..11.05, 11.08

test("FR-11.03/11.04: thêm entity mới + attribute pk/fk/important + owner R10", () => {
  const { s, ws } = withNote();
  const e = ws.entities.find((x) => x.entity.id === "DE-VERSION-NOTE")!;
  assert.equal(e.mode, "new");
  assert.equal(e.origin, "manual");
  assert.equal(e.assessment, "fact");
  assert.equal(ws.revision, 3);
  assert.equal(ws.history.length, 2);
  const ch = workspaceChanges(s, ws, ws, () => true, "arch", now.toISOString());
  assert.ok(ch.some((c) => c.operation === "create" && c.target.id === "DE-VERSION-NOTE"));
  assert.ok(ch.some((c) => (c.after as { type?: string }).type === "owns"));
  assert.ok(ch.some((c) => (c.after as { type?: string }).type === "relates-to"));
});

test("BR8: entity mới trùng ID model nền bị chặn; extend entity không có bị chặn", () => {
  const { s, ws } = setup();
  const dup = { ...NOTE, entity: { ...NOTE.entity, id: "DE-DOCUMENT" }, owner_service: undefined };
  assert.equal(code(() => addEntity(s, ws, dup, arch, now, { baseline })), "conflict");
  assert.equal(code(() => addEntity(s, ws, { ...NOTE, mode: "extend", owner_service: undefined }, arch, now, { baseline })), "not_found");
  assert.equal(code(() => addEntity(s, ws, { ...NOTE, owner_service: "SVC-KHONG-CO" }, arch, now, { baseline })), "not_found");
  assert.equal(code(() => addEntity(s, ws, { ...NOTE, requirement_ids: ["REQ-X"] }, arch, now, { baseline })), "invalid");
});

test("BR5: không ghi chi tiết vật lý trong entity/attribute", () => {
  const p = checkEntityShape({ id: "DE-X", name: "X", attributes: [{ name: "id", role: "pk", data_type: "uuid" }], index: ["id"] });
  assert.ok(p.some((x) => x.includes('"data_type"')));
  assert.ok(p.some((x) => x.includes('"index"')));
  const { s, ws } = setup();
  const bad = { ...NOTE, entity: { ...NOTE.entity, attributes: [{ name: "id", role: "pk", nullable: false }] } } as unknown as EntityDraft;
  assert.equal(code(() => addEntity(s, ws, bad, arch, now, { baseline })), "invalid");
});

test("FR-11.05: R23 kiểm cardinality, relation_name, đầu quan hệ", () => {
  const { s, ws } = withNote();
  assert.equal(code(() => addRelation(s, ws, { ...NOTE_REL, cardinality: "nhiều" }, arch, now)), "invalid");
  assert.equal(code(() => addRelation(s, ws, { ...NOTE_REL, target: "DE-KHONG-CO" }, arch, now)), "invalid");
  assert.equal(code(() => addRelation(s, ws, { ...NOTE_REL, id: ws.relations[0].id }, arch, now)), "invalid");
  const w = editRelation(s, ws, ws.relations[0].id, { cardinality: "1:1" }, arch, now);
  assert.equal(w.relations[0].cardinality, "1:1");
});

test("FR-11.08: human sửa entity reuse → extend; AI và viewer không sửa được", () => {
  const { s, ws } = setup();
  const cur = ws.entities.find((e) => e.entity.id === "DE-DOCUMENT-VERSION")!.entity;
  const w = editEntity(s, ws, "DE-DOCUMENT-VERSION", { attributes: [...cur.attributes, { name: "note", description: "Ghi chú ngắn" }] }, arch, now, { baseline });
  const e = w.entities.find((x) => x.entity.id === "DE-DOCUMENT-VERSION")!;
  assert.equal(e.mode, "extend");
  const ch = workspaceChanges(s, w, w, () => true, "arch", now.toISOString());
  assert.equal(ch[0].operation, "update");
  assert.ok(ch[0].before);
  assert.equal(code(() => editEntity(s, ws, "DE-DOCUMENT", { name: "X" }, ai, now)), "not_human");
  assert.equal(code(() => editEntity(s, ws, "DE-DOCUMENT", { name: "X" }, view, now)), "forbidden");
  assert.equal(code(() => addEntity(s, ws, NOTE, view, now)), "forbidden");
});

test("FR-11.08: xoá entity kéo theo quan hệ trỏ tới nó", () => {
  const { s, ws } = withNote();
  const w = removeEntity(s, ws, "DE-VERSION-NOTE", arch, now, { baseline });
  assert.equal(w.relations.length, 0);
  assert.ok(!w.entities.some((e) => e.entity.id === "DE-VERSION-NOTE"));
});

// ---------------------------------------------------------------- FR-11.06

test("FR-11.06: issue fk chưa có R23, thiếu pk, attribute trùng tên", () => {
  const x = setup();
  let ws = addEntity(x.s, x.ws, NOTE, arch, now, { baseline });
  assert.ok(kinds(ws, x.s).includes("fk_unresolved:DE-VERSION-NOTE"));
  ws = addRelation(x.s, ws, NOTE_REL, arch, now, { baseline });
  assert.ok(!kinds(ws, x.s).includes("fk_unresolved:DE-VERSION-NOTE"));
  const draft: EntityDraft = { entity: { id: "DE-LABEL-SET", name: "TAG", attributes: [{ name: "label" }, { name: "label" }] }, mode: "new" };
  ws = addEntity(x.s, ws, draft, arch, now, { baseline });
  const k = kinds(ws, x.s);
  assert.ok(k.includes("missing_pk:DE-LABEL-SET"));
  assert.ok(k.includes("duplicate_attribute:DE-LABEL-SET"));
});

test("FR-11.06: role sai và entity trùng tên hiện thành issue", () => {
  const x = setup();
  const draft = { entity: { id: "DE-DOC-2", name: "DOCUMENTS", attributes: [{ name: "id", role: "primary" }] }, mode: "new" } as unknown as EntityDraft;
  const ws = addEntity(x.s, x.ws, draft, arch, now, { baseline });
  const k = dataModelIssues(x.s, ws, { baseline });
  assert.ok(k.some((i) => i.rule_id === "DATA-001"));
  assert.ok(k.some((i) => i.kind === "duplicate_entity" && i.targets.includes("DE-DOCUMENT")));
});

// ---------------------------------------------------------------- FR-11.07, 11.08 layout, 11.09

test("FR-11.07: ERD V06 sinh từ model của workspace; lọc theo entity / workspace_only", () => {
  const { s, ws } = withNote();
  const full = erdView(s, ws, { baseline });
  assert.equal(full.view_id, "V06");
  assert.ok(full.content.includes("DE-VERSION-NOTE") || full.content.includes("VERSION_NOTE"));
  const only = erdView(s, ws, { baseline, entities: ["DE-VERSION-NOTE", "DE-DOCUMENT-VERSION"] });
  assert.ok(!only.content.includes("DE-FILE-OBJECT") && !only.content.includes("FILE_OBJECT"));
  assert.equal(code(() => erdView(s, ws, { baseline, entities: ["DE-KHONG-CO"] })), "not_found");
  const near = erdView(s, ws, { baseline, workspace_only: true });
  assert.ok(near.content.length <= full.content.length);
});

test("FR-11.08: layout lưu riêng, không đổi revision; hidden bỏ khỏi ERD", () => {
  const { s, ws } = withNote();
  const w = setLayout(s, ws, { positions: { "DE-VERSION-NOTE": { x: 10, y: 20 } }, hidden: ["DE-FILE-OBJECT"] }, arch, now);
  assert.equal(w.revision, ws.revision);
  assert.deepEqual(w.layout.positions["DE-VERSION-NOTE"], { x: 10, y: 20 });
  const erd = erdView(s, w, { baseline });
  assert.ok(!erd.content.includes("FILE_OBJECT"));
  assert.ok(erdView(s, w, { baseline, ignore_layout: true }).content.includes("FILE_OBJECT"));
  assert.equal(code(() => setLayout(s, ws, { hidden: ["DE-KHONG-CO"] }, arch, now)), "invalid");
});

test("FR-11.09: ERD đồng bộ với model; ERD cũ báo model_mismatch", () => {
  const x = setup();
  const old = erdView(x.s, x.ws, { baseline }).content;
  assert.deepEqual(checkErdSync(x.s, x.ws, old, { baseline }), []);
  const ws = addRelation(x.s, addEntity(x.s, x.ws, NOTE, arch, now, { baseline }), NOTE_REL, arch, now, { baseline });
  const diff = checkErdSync(x.s, ws, old, { baseline });
  assert.ok(diff.length > 0);
  assert.ok(diff.every((d) => d.kind === "model_mismatch"));
});

// ---------------------------------------------------------------- FR-11.10, 11.11

test("FR-11.11: mapping vật lý cần bật trước; BR5 chặn key vật lý; R12 khi chuyển", () => {
  const { s, ws } = withNote();
  const m = { entity_id: "DE-VERSION-NOTE", data_store: "DS-KBM-POSTGRES", structure: "version_note" };
  assert.equal(code(() => proposeMapping(s, ws, m, arch, now)), "invalid_state");
  const on = setPhysicalMapping(s, ws, true, arch, now);
  assert.equal(code(() => proposeMapping(s, on, { ...m, partition: "by_month" }, arch, now)), "invalid");
  assert.equal(code(() => proposeMapping(s, on, { ...m, data_store: "DS-KHONG-CO" }, arch, now)), "invalid");
  const w = proposeMapping(s, on, m, arch, now, { baseline });
  assert.equal(w.mappings[0].id, "PM-001");
  assert.equal(w.mappings[0].status, "proposed");
  assert.equal(code(() => proposeMapping(s, w, m, arch, now)), "invalid");
  const ch = workspaceChanges(s, w, w, () => true, "arch", now.toISOString());
  assert.ok(ch.some((c) => (c.after as { type?: string }).type === "stored-in"));
});

// ---------------------------------------------------------------- FR-11.12, 11.13, 11.14

test("FR-11.12: quyết định thiết kế dữ liệu thành ADR proposed, gắn workspace", () => {
  const { s, ws } = withNote();
  const r = recordDataDecision(s, ws, {
    id: "ADR-DM-001", title: "Tách ghi chú version", decision: "Tạo DE-VERSION-NOTE riêng", rationale: ["Ghi chú dài, nhiều bản"], entity_ids: ["DE-VERSION-NOTE"],
  }, arch, now);
  assert.equal(r.decision.status, "proposed");
  assert.ok(r.decision.context.includes("DE-VERSION-NOTE"));
  assert.deepEqual(r.workspace.decision_ids, ["ADR-DM-001"]);
  assert.equal(code(() => recordDataDecision(s, ws, { id: "ADR-DM-002", title: "x", decision: "x", rationale: ["x"], entity_ids: ["DE-KHONG-CO"] }, arch, now)), "not_found");
});

test("FR-11.13: diff với model nền và giữa các revision", () => {
  const { s, ws } = withNote();
  const d = diffDataModel(s, ws, "base");
  assert.deepEqual(d.entities.added, ["DE-VERSION-NOTE"]);
  assert.equal(d.relations.added.length, 1);
  const d2 = diffDataModel(s, ws, 2);
  assert.deepEqual(d2.entities.added, []);
  assert.equal(d2.relations.added.length, 1);
  assert.equal(code(() => diffDataModel(s, ws, 99)), "not_found");
  const w = editEntity(s, ws, "DE-VERSION-NOTE", { attributes: [...NOTE.entity.attributes, { name: "author" }] }, arch, now);
  assert.deepEqual(diffDataModel(s, w, ws.revision).attributes[0].added, ["author"]);
});

test("FR-11.14: export phần data (entity, R10/R12/R23) kèm ERD cùng phạm vi", () => {
  const { s, ws } = withNote();
  const x = exportDataModel(s, ws, { baseline, entities: ["DE-VERSION-NOTE", "DE-DOCUMENT-VERSION"] });
  assert.deepEqual(x.data.data_entities.map((d) => d.id).sort(), ["DE-DOCUMENT-VERSION", "DE-VERSION-NOTE"]);
  const types = new Set(x.data.relationships.map((r) => r.type));
  assert.ok(types.has("relates-to") && types.has("owns"));
  assert.equal(x.erd.view_id, "V06");
  assert.equal(x.workspace.scope, "live");
  const acc = exportDataModel(s, ws, { baseline, scope: "accepted" });
  assert.ok(!acc.data.data_entities.some((d) => d.id === "DE-VERSION-NOTE"));
});

// ---------------------------------------------------------------- AI đề xuất + review

test("FR-11.03: concept chưa có entity → AI đề xuất entity tối thiểu (ai, proposed, assumption)", () => {
  const x = setup();
  const ws = setConcepts(x.s, x.ws, ["Nhãn phân loại", "Document"], arch, now);
  const r = proposeFromConcepts(x.s, ws, ai, now, baseline);
  assert.deepEqual(r.added, ["DE-NHAN-PHAN-LOAI"]);
  assert.ok(r.warnings.some((w) => w.includes("Document")));
  const e = r.workspace.entities.find((y) => y.entity.id === "DE-NHAN-PHAN-LOAI")!;
  assert.equal(e.origin, "ai");
  assert.equal(e.status, "proposed");
  assert.equal(e.assessment, "assumption");
});

test("FR-11.03..11.05: AI đề xuất qua LLM; đề xuất sai bị loại; AI không tự duyệt", async () => {
  const x = setup();
  const out = JSON.stringify({
    entities: [
      { entity: NOTE.entity, mode: "new", requirement_ids: ["REQ-KBM-004", "REQ-X"], rationale: "Ghi chú version" },
      { entity: { id: "DE-BAD", name: "BAD", attributes: [{ name: "id", role: "pk", data_type: "uuid" }] }, mode: "new" },
      { entity: { id: "DE-DOCUMENT", name: "DOCUMENT", attributes: [] }, mode: "new" },
    ],
    relations: [{ ...NOTE_REL, id: "REL-AI-OWN-ID" }],
  });
  const r = await aiProposeDataModel(x.s, x.ws, x.set, ai, now, { llm: fakeLlm(out), baseline });
  assert.deepEqual(r.added[0], "DE-VERSION-NOTE");
  assert.equal(r.added.length, 2, JSON.stringify(r.rejected));
  assert.equal(r.rejected.length, 1, JSON.stringify(r.rejected));
  assert.ok(r.rejected[0].reason.includes("BR5"));
  assert.ok(r.warnings.some((w) => w.includes("DE-DOCUMENT")));
  const e = r.workspace.entities.find((y) => y.entity.id === "DE-VERSION-NOTE")!;
  assert.deepEqual([e.origin, e.status, e.assessment], ["ai", "proposed", "inference"]);
  assert.deepEqual(e.requirement_ids, ["REQ-KBM-004"]);
  assert.ok(r.workspace.relations.every((y) => y.origin === "ai" && y.id !== "REL-AI-OWN-ID"));
  assert.equal(code(() => reviewDataItems(x.s, r.workspace, ["DE-VERSION-NOTE"], "accepted", ai, now)), "not_human");
  assert.equal(code(() => reviewDataItems(x.s, r.workspace, ["DE-VERSION-NOTE"], "accepted", view, now)), "forbidden");
  await assert.rejects(aiProposeDataModel(x.s, x.ws, x.set, ai, now, { llm: fakeLlm("không phải json"), baseline }), (e: unknown) => (e as { code?: string }).code === "bad_response");
  const bad = await aiProposeDataModel(x.s, x.ws, x.set, ai, now, { llm: fakeLlm("[1]"), baseline });
  assert.ok(bad.added.length === 0);
});

test("Review: loại entity mới kéo theo quan hệ; loại cần lý do", () => {
  const { s, ws } = withNote();
  assert.equal(code(() => reviewDataItems(s, ws, ["DE-VERSION-NOTE"], "rejected", rev, now)), "invalid");
  const w = reviewDataItems(s, ws, ["DE-VERSION-NOTE"], "rejected", rev, now, "Chưa cần");
  assert.equal(w.relations[0].status, "rejected");
  assert.equal(code(() => reviewDataItems(s, ws, ["X-1"], "accepted", rev, now)), "not_found");
});

// ---------------------------------------------------------------- FR-11.15

function accepted() {
  const x = withNote();
  const ids = [...x.ws.entities.map((e) => e.entity.id), ...x.ws.relations.map((r) => r.id)];
  const ws = startReview(x.s, reviewDataItems(x.s, x.ws, ids, "accepted", rev, now), arch, now);
  return { ...x, ws };
}

test("FR-11.15: submit cần validate đúng revision; tạo ReviewCandidate, không đụng baseline", () => {
  const { s, ws } = accepted();
  assert.equal(ws.status, "in_review");
  assert.equal(code(() => submitDataModel(s, ws, arch, now)), "invalid_state");
  const v = validateDataModel(s, ws, arch, { baseline, now });
  assert.equal(v.validation.revision, ws.revision);
  const versions = s.versions.length;
  const r = submitDataModel(s, v.workspace, arch, now);
  assert.equal(r.workspace.status, "submitted");
  assert.equal(r.candidate.id, `RC-DM-001-R${ws.revision}`);
  assert.equal(r.workspace.candidate_id, r.candidate.id);
  assert.equal(s.versions.length, versions);
  assert.ok(s.audit.some((a) => a.action === "datamodel.submit"));
  assert.equal(code(() => addEntity(s, r.workspace, { ...NOTE, entity: { ...NOTE.entity, id: "DE-Y" }, owner_service: undefined }, arch, now)), "invalid_state");
});

test("FR-11.15: sửa sau validate → validate cũ mất hiệu lực; AI không submit", () => {
  const { s, ws } = accepted();
  const v = validateDataModel(s, ws, arch, { baseline, now }).workspace;
  const w = editEntity(s, v, "DE-VERSION-NOTE", { description: "Đổi mô tả" }, arch, now);
  assert.equal(w.validation, undefined);
  assert.equal(code(() => submitDataModel(s, w, arch, now)), "invalid_state");
  assert.equal(code(() => submitDataModel(s, v, ai, now)), "not_human");
});

test("FR-11.15: chỉ entity reuse accepted → không có change để chuyển", () => {
  const x = setup();
  const ws = reviewDataItems(x.s, x.ws, REUSED, "accepted", rev, now);
  const v = validateDataModel(x.s, ws, arch, { baseline, now }).workspace;
  assert.equal(code(() => submitDataModel(x.s, v, arch, now)), "invalid_state");
});

test("FR-11.15: greenfield không submit được", () => {
  const x = setup({ withBase: false });
  const ws = reviewDataItems(x.s, addEntity(x.s, x.ws, { ...NOTE, owner_service: undefined, entity: { ...NOTE.entity, attributes: [{ name: "id", role: "pk" }] } }, arch, now), ["DE-VERSION-NOTE"], "accepted", rev, now);
  const v = validateDataModel(x.s, ws, arch, { baseline, now }).workspace;
  assert.equal(code(() => submitDataModel(x.s, v, arch, now)), "invalid_state");
});

// ---------------------------------------------------------------- stale + lưu trữ

test("BR7: baseline approved đổi → stale, không sửa được", () => {
  const { s, set, ctx, ws } = withNote();
  const v = createVersion(s, structuredClone(versionModel(s, s.versions[0].version)), arch, now);
  s.versions[0].status = "superseded" as never;
  v.status = "approved";
  const reasons = dataModelStaleness(s, ws, set, ctx);
  assert.ok(reasons.some((r) => r.includes("baseline approved")));
  const w = markDataModelStale(s, ws, reasons, arch, now);
  assert.equal(w.status, "stale");
  assert.equal(code(() => removeEntity(s, w, "DE-VERSION-NOTE", arch, now)), "invalid_state");
});

test("Lưu trữ: save/load/list/next id; workspace submitted không bị ghi đè nội dung", () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-dm-"));
  try {
    const { s, ws } = accepted();
    assert.equal(nextDataModelId(dir), "DM-001");
    saveDataModel(dir, ws);
    assert.deepEqual(listDataModels(dir), ["DM-001"]);
    assert.equal(nextDataModelId(dir), "DM-002");
    assert.deepEqual(loadDataModel(dir, "DM-001"), ws);
    const v = validateDataModel(s, ws, arch, { baseline, now }).workspace;
    const sub = submitDataModel(s, v, arch, now).workspace;
    saveDataModel(dir, sub);
    assert.equal(code(() => saveDataModel(dir, { ...sub, name: "đổi" })), "invalid_state");
    saveDataModel(dir, { ...sub, status: "stale", stale_reasons: ["x"] });
    assert.equal(code(() => loadDataModel(dir, "DM-009")), "not_found");
    assert.equal(code(() => loadDataModel(dir, "../x")), "invalid");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
