import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { loadBaseline, readYaml } from "../src/load.ts";
import {
  analyzeImpact, applyChanges, diffModels, exportModel, findEntities, importModel, neighborhood,
  type ArchitectureChange,
} from "../src/model-ops.ts";
import { buildCtx } from "../src/rules.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-21T00:00:00Z");
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MIN = resolve(here, "fixtures/minimal.yaml");
const load = (p: string) => structuredClone(readYaml(p) as ArchitectureModel);
const ch = (x: Partial<ArchitectureChange> & Pick<ArchitectureChange, "id" | "target" | "operation">): ArchitectureChange =>
  ({ assertion_ids: [], evidence_ids: [], rationale: "test", ...x });

// ---- FR-04.14 diff
test("diff: model với chính nó không có thay đổi", () => {
  const d = diffModels(load(KBM), load(KBM));
  assert.equal(d.items.length, 0);
  assert.ok(d.summary.unchanged > 0);
});

test("diff: phân loại create / update / delete, có changed_fields", () => {
  const a = load(MIN), b = load(MIN);
  b.entities.services[0].name = "Service A2";
  b.entities.actors = [];
  b.relationships = b.relationships.filter((r) => r.id !== "REL-008");
  b.entities.systems.push({ id: "SYS-B", name: "System B", type: "external", category: "business", status: "active" });
  const d = diffModels(a, b);
  const got = d.items.map((i) => `${i.kind}:${"type" in i.ref ? i.ref.type : "Rel"}:${i.ref.id}`).sort();
  assert.deepEqual(got, ["create:System:SYS-B", "delete:Actor:ACT-A", "delete:Rel:REL-008", "update:Service:SVC-A"]);
  assert.deepEqual(d.items.find((i) => i.kind === "update")!.changed_fields, ["name"]);
  assert.deepEqual(d.summary, { ...d.summary, create: 1, update: 1, delete: 2 });
});

test("diff: không ghi trạng thái diff lên model (VIEW-005)", () => {
  const a = load(MIN), b = load(MIN);
  b.entities.services[0].name = "x";
  diffModels(a, b);
  assert.equal("diff_status" in b.entities.services[0], false);
  assert.equal(b.entities.services[0].name, "x");
});

// ---- FR-04.05 change operation
test("apply: create + update + delete tường minh, không sửa model gốc", () => {
  const m = load(MIN);
  const r = applyChanges(m, [
    ch({ id: "C1", target: { type: "Actor", id: "ACT-B" }, operation: "create", after: { name: "Actor B", type: "human" } }),
    ch({ id: "C2", target: { type: "Service", id: "SVC-A" }, operation: "update", before: m.entities.services[0], after: { ...m.entities.services[0], name: "Renamed" } }),
    ch({ id: "C3", target: { id: "REL-008" }, operation: "delete" }),
  ]);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.applied, ["C1", "C2", "C3"]);
  assert.equal(r.model.entities.services[0].name, "Renamed");
  assert.equal(r.model.entities.services[0].id, "SVC-A");
  assert.ok(r.model.entities.actors.some((a) => a.id === "ACT-B"));
  assert.equal(m.entities.services[0].name, "Service A");
  assert.ok(m.relationships.some((x) => x.id === "REL-008"));
});

test("apply: before không khớp → conflict, không áp dụng gì", () => {
  const m = load(MIN);
  const r = applyChanges(m, [
    ch({ id: "C1", target: { type: "Actor", id: "ACT-B" }, operation: "create", after: { name: "B", type: "human" } }),
    ch({ id: "C2", target: { type: "Service", id: "SVC-A" }, operation: "update", before: { id: "SVC-A", name: "cũ" }, after: { name: "x", status: "active" } }),
  ]);
  assert.deepEqual(r.problems.map((p) => p.kind), ["conflict"]);
  assert.deepEqual(r.applied, []);
  assert.ok(!r.model.entities.actors.some((a) => a.id === "ACT-B"));
});

test("apply: xoá entity còn relationship → cascade, phải xoá tường minh", () => {
  const m = load(MIN);
  const bad = applyChanges(m, [ch({ id: "C1", target: { type: "Actor", id: "ACT-A" }, operation: "delete" })]);
  assert.equal(bad.problems[0].kind, "cascade");
  assert.match(bad.problems[0].message, /REL-008/);
  const ok = applyChanges(m, [
    ch({ id: "C1", target: { type: "Actor", id: "ACT-A" }, operation: "delete" }),
    ch({ id: "C2", target: { id: "REL-008" }, operation: "delete" }),
  ]);
  assert.deepEqual(ok.problems, []);
});

test("apply: chặn create trùng ID, đổi ID, thiếu rationale", () => {
  const m = load(MIN);
  const r = applyChanges(m, [
    ch({ id: "C1", target: { type: "Actor", id: "SVC-A" }, operation: "create", after: { name: "x", type: "human" } }),
    ch({ id: "C2", target: { type: "Service", id: "SVC-A" }, operation: "update", after: { id: "SVC-Z", name: "x", status: "active" } }),
    ch({ id: "C3", target: { type: "Actor", id: "ACT-C" }, operation: "create", after: { name: "x", type: "human" }, rationale: "" }),
  ]);
  assert.deepEqual(r.problems.map((p) => p.kind), ["exists", "invalid", "invalid"]);
});

test("apply: xoá topology node còn deployment trỏ tới → cascade", () => {
  const r = applyChanges(load(MIN), [ch({ id: "C1", target: { type: "TopologyNode", id: "TN-A" }, operation: "delete" })]);
  assert.equal(r.problems[0].kind, "cascade");
  assert.match(r.problems[0].message, /SVC-A/);
});

// ---- FR-04.11 impact
test("impact: thêm R18 cho FS-02-03 (KBM) giải FLOW-002, view V05-FL-02 bị ảnh hưởng", () => {
  const m = load(KBM);
  const caps = m.entities.service_capabilities.map((c) => c.id);
  const target = caps.find((id) => !m.relationships.some((r) => r.type === "invokes" && r.target.id === id)) ?? caps[0];
  const r = analyzeImpact(m, [ch({
    id: "C1", target: { id: "REL-T01" }, operation: "create",
    after: { type: "invokes", source: { type: "FlowStep", id: "FS-02-03" }, target: { type: "ServiceCapability", id: target } },
  })], { baseline, profile: "review", now });
  assert.deepEqual(r.apply.problems, []);
  assert.equal(r.before_passed, false);
  assert.ok(r.impact.affected_entities.some((e) => e.id === "FS-02-03"));
  assert.deepEqual(r.impact.affected_relationships.find((x) => x.id === "REL-T01"), { id: "REL-T01", catalogue_id: "R18" });
  assert.ok(r.impact.affected_views.includes("VA-MDL-KBM-V05-FL-02"));
  assert.ok(r.impact.resolved_findings.length >= 1);
  assert.ok(!r.impact.new_findings.some((f) => f.rule_id === "FLOW-002" && f.affected_refs.some((x) => x.id === "FS-02-03")));
});

test("impact: relationship sai endpoint → finding mới MOD-REL-002", () => {
  const r = analyzeImpact(load(MIN), [ch({
    id: "C1", target: { id: "REL-X" }, operation: "create",
    after: { type: "owns", source: { type: "Actor", id: "ACT-A" }, target: { type: "DataEntity", id: "DE-A" } },
  })], { baseline, profile: "draft", now });
  assert.ok(r.impact.new_findings.some((f) => f.rule_id.startsWith("MOD-REL")));
  assert.equal(r.after_passed, false);
});

// ---- FR-04.13 import / export
test("import: KBM accepted; field lạ bị liệt kê; version lạ bị từ chối", () => {
  assert.equal(importModel(load(KBM), { baseline, now }).accepted, true);
  const m = load(MIN) as ArchitectureModel & Record<string, unknown>;
  (m.entities.services[0] as Record<string, unknown>).owner_team = "x";
  m.extra = 1;
  const r = importModel(m, { baseline, now });
  assert.equal(r.accepted, false);
  assert.deepEqual(r.unsupported_fields, ["/entities/services/0/owner_team", "/extra"]);
  const v = load(MIN); v.model_version = "0.1";
  const rv = importModel(v, { baseline, now });
  assert.equal(rv.accepted, false);
  assert.match(rv.findings[0].message, /0\.1/);
});

test("export: tất định, round-trip không đổi nội dung", () => {
  const m = load(KBM);
  const y = exportModel(m);
  assert.equal(y, exportModel(load(KBM)));
  assert.equal(diffModels(m, parse(y)).items.length, 0);
  assert.equal(diffModels(m, JSON.parse(exportModel(m, "json"))).items.length, 0);
  const bad = load(MIN) as ArchitectureModel & Record<string, unknown>; bad.extra = 1;
  assert.throws(() => exportModel(bad));
});

// ---- FR-04.03 / FR-04.04 tra cứu
test("find: lọc theo type, tên, phân trang", () => {
  const c = buildCtx(load(KBM), baseline.catalogue);
  const all = findEntities(c, { type: "Service" });
  assert.ok(all.total > 0 && all.items.every((h) => h.type === "Service"));
  const page = findEntities(c, { type: "Service", offset: 1, limit: 1 });
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].id, all.items[1].id);
  assert.equal(findEntities(c, { name: "khongtontai-xyz" }).total, 0);
});

test("neighbors: quan hệ vào/ra của SVC-A", () => {
  const n = neighborhood(buildCtx(load(MIN), baseline.catalogue), "SVC-A")!;
  assert.deepEqual(n.incoming.map((r) => r.id), ["REL-001"]);
  assert.deepEqual(n.outgoing.map((r) => r.id).sort(), ["REL-003", "REL-005", "REL-006"]);
  assert.equal(neighborhood(buildCtx(load(MIN), baseline.catalogue), "NOPE"), undefined);
});
