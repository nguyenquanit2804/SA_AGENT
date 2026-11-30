import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import { validate } from "../src/report.ts";
import { buildCtx, RULES, SCHEMA_RULES } from "../src/rules.ts";
import { checkView, diffStateOnModel, type StoredView } from "../src/view-check.ts";
import { generateOne, generateViews, modelFingerprint, toArtifact, viewFileBase, type GeneratedView } from "../src/views.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-21T00:00:00Z");
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MIN = resolve(here, "fixtures/minimal.yaml");
const load = (p: string) => structuredClone(readYaml(p) as ArchitectureModel);
const ctx = (m: ArchitectureModel) => buildCtx(m, baseline.catalogue);

const stored = (m: ArchitectureModel, g: GeneratedView, content = g.content, artifact?: Record<string, unknown>): StoredView => ({
  name: viewFileBase(g), content, artifact: artifact ?? toArtifact(m, g, { baseline, now }),
});
const viewOf = (m: ArchitectureModel, key: string) => generateViews(ctx(m)).find((g) => g.key === key)!;
const ruleIds = (m: ArchitectureModel, v: StoredView) => checkView(ctx(m), v).map((f) => f.rule_id);

test("phủ 61/61 rule của validation-rules.yaml", () => {
  const done = new Set([...Object.keys(RULES), ...SCHEMA_RULES, "MOD-SCH-001", "MOD-SCH-002",
    "VIEW-001", "VIEW-002", "VIEW-003", "VIEW-004", "VIEW-005"]);
  const all = [...baseline.rules.keys()];
  assert.equal(all.length, 61);
  assert.deepEqual(all.filter((r) => !done.has(r)), []);
});

test("tất định: sinh 2 lần ra cùng Mermaid", () => {
  const a = generateViews(ctx(load(KBM))).map((g) => g.content);
  const b = generateViews(ctx(load(KBM))).map((g) => g.content);
  assert.deepEqual(a, b);
});

test("fingerprint không phụ thuộc thứ tự key", () => {
  const m = load(MIN);
  const { model_version, metadata, ...rest } = m as any;
  assert.equal(modelFingerprint(m), modelFingerprint({ ...rest, metadata, model_version } as ArchitectureModel));
});

test("KBM: sinh đủ V01–V04, V06, 4 flow V05 và 4 V02 theo flow; đúng style MSB", () => {
  const gs = generateViews(ctx(load(KBM)));
  assert.deepEqual(gs.map((g) => g.key), ["V01", "V02", "V02-FL-01", "V02-FL-02", "V02-FL-03", "V02-FL-04", "V03", "V04",
    "V05-FL-01", "V05-FL-02", "V05-FL-03", "V05-FL-04", "V06"]);
  const v02 = gs.find((g) => g.key === "V02")!.content;
  assert.match(v02, /look: neo/);
  assert.match(v02, /classDef msbai\s+fill:#FFFFFF,stroke:#F5A03A/);
  assert.match(v02, /-\.->\|"publishes"\| EVT_UPLOAD_STATUS/);
  const v05 = gs.find((g) => g.key === "V05-FL-01")!.content;
  assert.match(v05, /^sequenceDiagram$/m);
  assert.match(v05, /Note over ACT_USER,/);
  assert.match(v05, /^\s+alt /m);
  assert.doesNotMatch(v05, /\b[1-5]\d\d (OK|Created|Accepted)\b/); // V05 không có HTTP status
});

test("KBM: view vừa sinh chỉ còn cảnh báo VIEW-004 của FS-02-03", () => {
  const m = load(KBM);
  const all = generateViews(ctx(m)).flatMap((g) => checkView(ctx(m), stored(m, g)));
  assert.deepEqual(all.map((f) => f.rule_id), ["VIEW-004"]);
  assert.match(all[0].message, /FS-02-03/);
});

test("minimal: mọi view sạch, artifact synchronized", () => {
  const m = load(MIN);
  for (const g of generateViews(ctx(m))) {
    const a = toArtifact(m, g, { baseline, now });
    assert.equal(a.sync_status, "synchronized", g.key);
    assert.equal(a.generation_mode, "generated");
    assert.deepEqual(ruleIds(m, stored(m, g)), [], g.key);
  }
});

test("VIEW-001: @ref trỏ tới entity không có trong model", () => {
  const m = load(KBM);
  const g = viewOf(m, "V02");
  const bad = g.content.replace("@ref SVC_FILE Service:SVC-FILE", "@ref SVC_FILE Service:SVC-GONE");
  assert.ok(ruleIds(m, stored(m, g, bad)).includes("VIEW-001"));
});

test("VIEW-001: element_refs trỏ tới relationship không có", () => {
  const m = load(MIN);
  const g = viewOf(m, "V02");
  const a = toArtifact(m, g, { baseline, now });
  a.element_refs.push({ id: "REL-999" });
  assert.ok(ruleIds(m, stored(m, g, g.content, a)).includes("VIEW-001"));
});

test("VIEW-002: model đổi sau khi sinh (fingerprint lệch)", () => {
  const m = load(MIN);
  const g = viewOf(m, "V02");
  const a = { ...toArtifact(m, g, { baseline, now }), model_fingerprint: "sha256:cu" };
  assert.deepEqual(ruleIds(m, stored(m, g, g.content, a)), ["VIEW-002"]);
});

test("VIEW-002: sửa tay chỉ đổi trình bày → không VIEW-003", () => {
  const m = load(KBM);
  const g = viewOf(m, "V02");
  const edited = g.content.replace("curve: rounded", "curve: basis");
  assert.deepEqual(ruleIds(m, stored(m, g, edited)), ["VIEW-002"]);
});

test("VIEW-003: sửa tay xoá một cạnh calls", () => {
  const m = load(KBM);
  const g = viewOf(m, "V02");
  const line = g.content.split("\n").find((l) => l.includes("SVC_FILE -->|\"calls"))!;
  const r = ruleIds(m, stored(m, g, g.content.replace(line + "\n", "")));
  assert.ok(r.includes("VIEW-002"));
  assert.ok(r.includes("VIEW-003"));
});

test("VIEW-004: node không có trong bảng ánh xạ", () => {
  const m = load(MIN);
  const g = viewOf(m, "V02");
  const edited = g.content.replace("\n%% ---- sa-view:", '\n  XNODE["Node vẽ tay"]\n%% ---- sa-view:');
  assert.ok(ruleIds(m, stored(m, g, edited)).includes("VIEW-004"));
});

test("VIEW-004: thiếu @view", () => {
  const m = load(MIN);
  const g = viewOf(m, "V02");
  assert.ok(ruleIds(m, stored(m, g, g.content.replace(/%% @view .*\n/, ""), {})).includes("VIEW-004"));
});

test("VIEW-005: trạng thái diff trên entity và trong view", () => {
  const m = load(MIN);
  (m.entities.services[0] as Record<string, unknown>).diff_status = "added";
  assert.equal(diffStateOnModel(ctx(m)).length, 1);
  assert.ok(validate(m, { profile: "draft", baseline, now }).findings.some((f) => f.rule_id === "VIEW-005"));

  const m2 = load(KBM);
  const g = viewOf(m2, "V02");
  assert.ok(ruleIds(m2, stored(m2, g, g.content.replace(":::msbai", ":::added"))).includes("VIEW-005"));
  const diffArtifact = { view_id: "V02", from_version: "1", to_version: "2", elements: [] };
  assert.ok(ruleIds(m2, stored(m2, g, g.content, diffArtifact)).includes("VIEW-005"));
});

test("validate --views: VIEW-* đi vào ValidationReport theo profile", () => {
  const m = load(MIN);
  const g = viewOf(m, "V01");
  const bad = g.content.replace("@ref SVC_A Service:SVC-A", "@ref SVC_A Service:SVC-GONE");
  const r = validate(m, { profile: "draft", baseline, now, views: [stored(m, g, bad)] });
  const f = r.findings.find((x) => x.rule_id === "VIEW-001");
  assert.equal(f?.severity, "ERROR");
  assert.equal(r.passed, false);
});

test("V01: không có dây nối giữa service/component/data store (rule application view)", () => {
  const m = load(KBM);
  const v01 = generateViews(ctx(m)).find((g) => g.key === "V01")!;
  const edges = v01.content.split("\n").filter((l) => /-->|-\.->/.test(l));
  const refs = new Map([...v01.content.matchAll(/^%% @ref (\S+) (\w+):/gm)].map((x) => [x[1], x[2]]));
  for (const l of edges) {
    const [from] = l.trim().split(/\s/);
    assert.equal(refs.get(from), "Actor", `cạnh không xuất phát từ Actor: ${l.trim()}`);
  }
  assert.doesNotMatch(v01.content, /\|"(uses|calls ·|accesses ·)/);
});

test("V01: chia tầng người dùng → Frontend → cụm năng lực theo domain → Data", () => {
  const v = viewOf(load(KBM), "V01").content;
  const at = (s: string) => { const i = v.indexOf(s); assert.ok(i >= 0, `thiếu ${s}`); return i; };
  assert.ok(at("ACT_USER[") < at("subgraph L_FRONTEND"), "người dùng phải đứng đầu");
  assert.ok(at("subgraph L_FRONTEND") < at('["<b>Access Control</b>"]'));
  assert.ok(at('["<b>Access Control</b>"]') < at('["<b>Document Processing</b>"]'));
  assert.ok(at('["<b>Document Processing</b>"]') < at("subgraph L_DATA"));
  const cluster = (label: string) => v.slice(at(`["<b>${label}</b>"]`)).split(/\n\s+subgraph DOMAIN_\d+\[/)[0];
  for (const id of ["SYS_RETRIEVAL_ENGINE", "SYS_INGESTION_ENGINE", "SYS_ANALYST_ENGINE", "SVC_FILE", "SVC_INT"])
    assert.match(cluster("Document Processing"), new RegExp(`${id}\\[`));
  assert.match(cluster("Knowledge"), /SVC_KN\[/);
  assert.match(cluster("Access Control"), /SYS_GATEWAY\[[\s\S]*SVC_IAM\[/);
  assert.match(v, /L_FRONTEND ~~~ DOMAIN_1 ~~~ L_DOMAINS__r1 ~~~ L_DATA/);
});

test("V01: model không có domain thì vẫn sinh dạng cây chứa", () => {
  const v = viewOf(load(MIN), "V01").content;
  assert.doesNotMatch(v, /L_FRONTEND|DOMAIN_\d/);
  assert.match(v, /SVC_A\[/);
});

// Rule user (#45): mỗi V05 có một V02 cùng scope; V02 theo flow chỉ gồm thành phần tham gia flow.
test("V02 theo flow: số V02 theo flow bằng số V05, cùng scope; chỉ gồm thành phần tham gia flow", () => {
  const m = load(KBM);
  const c = ctx(m);
  const gs = generateViews(c);
  const s02 = gs.filter((g) => g.view_id === "V02" && g.scope).map((g) => g.scope);
  const s05 = gs.filter((g) => g.view_id === "V05").map((g) => g.scope);
  assert.deepEqual(s02, s05);
  const full = gs.find((g) => g.key === "V02")!;
  for (const g of gs.filter((x) => x.view_id === "V02" && x.scope)) {
    assert.match(g.content, new RegExp(`%% @view V02 ${g.scope}$`, "m"));
    assert.ok(g.element_refs.some((r) => "type" in r && r.type === "Flow" && r.id === g.scope), g.key);
    assert.ok(g.element_refs.length <= full.element_refs.length + 1, g.key);
    // Kiểm lại từ model: không lệch (VIEW-001..003); chỉ còn cảnh báo đã biết.
    const rs = checkView(c, stored(m, g)).map((f) => f.rule_id).filter((r) => r !== "VIEW-004");
    assert.deepEqual(rs, [], g.key);
  }
  // --flow: chỉ V02/V05 của flow đó.
  assert.deepEqual(generateViews(c, { views: ["V02", "V05"], flow: "FL-01" }).map((g) => g.key), ["V02-FL-01", "V05-FL-01"]);
  // Scope không phải Flow → không sinh được.
  assert.equal(generateOne(c, "V02", "SVC-IAM"), undefined);
});
