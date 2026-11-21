import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import { countBySeverity, validate } from "../src/report.ts";
import type { ArchitectureModel, GovernanceException, LifecycleProfile } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-21T00:00:00Z");
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MIN = resolve(here, "fixtures/minimal.yaml");

const load = (p: string) => readYaml(p) as ArchitectureModel;
const minimal = () => structuredClone(load(MIN));
const run = (m: ArchitectureModel, profile: LifecycleProfile = "review", exceptions: GovernanceException[] = []) =>
  validate(m, { profile, baseline, exceptions, now });
const rules = (m: ArchitectureModel, profile: LifecycleProfile = "review") => run(m, profile).findings.map((f) => f.rule_id);

// ---- Hồi quy trên model KBM: khớp DEMO-KBM/05-validation-report.md ----
for (const [profile, e, w, i, passed] of [
  ["draft", 0, 3, 7, true],
  ["review", 1, 6, 3, false],
  ["approved", 3, 4, 3, false],
] as const) {
  test(`KBM ${profile}: ${e} ERROR / ${w} WARNING / ${i} INFO`, () => {
    const r = run(load(KBM), profile);
    assert.deepEqual(countBySeverity(r), { ERROR: e, WARNING: w, INFO: i, excepted: 0 });
    assert.equal(r.passed, passed);
  });
}

test("KBM: đúng tập finding đã kiểm tay", () => {
  const ids = run(load(KBM)).findings.map((f) => `${f.rule_id}:${f.affected_refs.map((r) => r.id).join("+")}`).sort();
  assert.deepEqual(ids, [
    "DATA-004:DE-ACCESS-LOG", "DATA-004:DE-AGENT-KB", "DATA-004:DE-CHUNK", "DATA-004:DE-KNOWLEDGE-BASE",
    "DATA-005:DS-KBM-POSTGRES", "DATA-005:SVC-INT",
    "FLOW-002:FS-02-03", "FLOW-011:FL-01+FL-03",
    "REL-OWN-006:DE-CHUNK", "REL-OWN-006:DE-ROLE",
  ]);
});

// ---- Fixture tối thiểu: sạch ở mọi profile ----
test("minimal: không có finding ở cả 3 profile", () => {
  for (const p of ["draft", "review", "approved"] as const) assert.deepEqual(rules(minimal(), p), [], p);
});

// ---- Từng rule: làm hỏng fixture một chỗ ----
test("MOD-ID-001: entity ID trùng", () => {
  const m = minimal();
  m.entities.actors.push({ id: "SVC-A", name: "Trùng", type: "human" });
  assert.ok(rules(m).includes("MOD-ID-001"));
});

test("MOD-ID-002: entity thiếu name (từ schema)", () => {
  const m = minimal();
  delete m.entities.use_cases[0].name;
  assert.ok(rules(m).includes("MOD-ID-002"));
});

test("MOD-SCH-001: field lạ trên entity", () => {
  const m = minimal();
  (m.entities.systems[0] as Record<string, unknown>).owner_email = "x";
  assert.ok(rules(m).includes("MOD-SCH-001"));
});

test("MOD-SCH-002: enum sai trên entity; DATA-001: role attribute sai", () => {
  const m = minimal();
  m.entities.data_stores[0].type = "spreadsheet";
  (m.entities.data_entities[0].attributes as { role: string }[])[0].role = "primary";
  const r = rules(m);
  assert.ok(r.includes("MOD-SCH-002"));
  assert.ok(r.includes("DATA-001"));
});

test("MOD-SCH-002: access_mode sai enum của catalogue R11", () => {
  const m = minimal();
  m.relationships[5].attributes = { access_mode: "admin" };
  assert.ok(rules(m).includes("MOD-SCH-002"));
});

test("MOD-REF-001: relationship trỏ tới entity không tồn tại", () => {
  const m = minimal();
  m.relationships[4].target.id = "DE-KHONG-CO";
  assert.ok(rules(m).includes("MOD-REF-001"));
});

test("MOD-REL-002: source/target không khớp catalogue", () => {
  const m = minimal();
  m.relationships.push({ id: "REL-099", type: "owns", source: { type: "System", id: "SYS-A" }, target: { type: "DataEntity", id: "DE-A" } });
  assert.ok(rules(m).includes("MOD-REL-002"));
});

test("REL-CARD-001: DataEntity có 2 owner (R10 target 0..1)", () => {
  const m = minimal();
  m.entities.services.push({ id: "SVC-B", name: "Service B", status: "active" });
  m.relationships.push(
    { id: "REL-020", type: "contains", source: { type: "System", id: "SYS-A" }, target: { type: "Service", id: "SVC-B" } },
    { id: "REL-021", type: "owns", source: { type: "Service", id: "SVC-B" }, target: { type: "DataEntity", id: "DE-A" } },
  );
  assert.ok(rules(m).includes("REL-CARD-001"));
});

test("FLOW-002: step invoke không có R18", () => {
  const m = minimal();
  m.relationships = m.relationships.filter((r) => r.type !== "invokes");
  assert.ok(rules(m).includes("FLOW-002"));
});

test("REL-OWN-006: DataEntity không có owner", () => {
  const m = minimal();
  m.relationships = m.relationships.filter((r) => r.type !== "owns");
  assert.ok(rules(m).includes("REL-OWN-006"));
});

test("DATA-004: fk không có R23 khớp", () => {
  const m = minimal();
  (m.entities.data_entities[0].attributes as unknown[]).push({ name: "parent_id", role: "fk" });
  assert.ok(rules(m).includes("DATA-004"));
});

test("DEP-001: deployment target không phải topology node", () => {
  const m = minimal();
  m.deployment_topology!.nodes = [];
  assert.ok(rules(m).includes("DEP-001"));
});

test("severity đổi theo profile: FLOW-002 không phải ERROR ở draft, là ERROR ở review", () => {
  const m = minimal();
  m.relationships = m.relationships.filter((r) => r.type !== "invokes");
  const sev = (p: LifecycleProfile) => run(m, p).findings.find((f) => f.rule_id === "FLOW-002")?.severity;
  assert.notEqual(sev("draft"), "ERROR");
  assert.equal(sev("review"), "ERROR");
});

// ---- GovernanceException ----
const exc = (rule_id: string, scope: GovernanceException["scope"], extra: Partial<GovernanceException> = {}): GovernanceException => ({
  id: "GEX-001", rule_id, scope, rationale: "test", risk_assessment: "thấp", owner: "SA",
  approved_by: "SA lead", approved_at: "2026-11-01", status: "active", ...extra,
});

test("exception active che đúng finding trong scope, report pass", () => {
  const m = minimal();
  m.relationships = m.relationships.filter((r) => r.type !== "invokes");
  const r = run(m, "review", [exc("FLOW-002", [{ type: "FlowStep", id: "FS-A-01" }])]);
  assert.equal(r.findings.find((f) => f.rule_id === "FLOW-002")?.exception_id, "GEX-001");
  assert.equal(r.passed, true);
});

test("exception không che finding ngoài scope, đã hết hạn hoặc bị revoke", () => {
  const m = minimal();
  m.relationships = m.relationships.filter((r) => r.type !== "invokes");
  for (const e of [
    exc("FLOW-002", [{ type: "FlowStep", id: "FS-KHAC" }]),
    exc("FLOW-002", [{ type: "FlowStep", id: "FS-A-01" }], { expires_at: "2026-01-01" }),
    exc("FLOW-002", [{ type: "FlowStep", id: "FS-A-01" }], { status: "revoked" }),
  ]) assert.equal(run(m, "review", [e]).passed, false);
});

test("exception không che MOD-SCH và MOD-REF", () => {
  const m = minimal();
  m.relationships[4].target.id = "DE-KHONG-CO";
  m.entities.data_stores[0].type = "spreadsheet";
  const r = run(m, "review", [
    exc("MOD-REF-001", [{ type: "Service", id: "SVC-A" }]),
    exc("MOD-SCH-002", [{ type: "DataStore", id: "DS-A" }]),
  ]);
  for (const f of r.findings.filter((f) => f.rule_id.startsWith("MOD-"))) assert.equal(f.exception_id, undefined, f.rule_id);
  assert.equal(r.passed, false);
});
