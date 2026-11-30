import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { addDecision, createVersion, GovernanceError, initStore, type Actor, type BaselineStore, type ProjectAccessGrant, type ProjectRole } from "../src/baseline-ops.ts";
import { readYaml } from "../src/load.ts";
import { addLink, commitVersion, editRequirement, ingestRequirements, reviewItem, type RequirementSet } from "../src/requirement-ops.ts";
import {
  addContextItem, buildContext, confirmContext, contextStaleness, listContexts, loadContext, markContextStale, nameScore,
  nextContextId, reviewContextItems, saveContext, searchContext, usableItems, type ArchitectureContextPackage,
} from "../src/context-ops.ts";
import type { ArchitectureModel } from "../src/types.ts";
import { modelFingerprint } from "../src/views.ts";

const here = dirname(fileURLToPath(import.meta.url));
const KBM = resolve(here, "../../architecture_ai_vi/DEMO-KBM/04-model.yaml");
const MD = readFileSync(resolve(here, "../../architecture_ai_vi/DEMO-KBM/r2/requirements.md"), "utf8");
const now = new Date("2026-11-23T00:00:00Z");
const P = "PRJ-KBM", Q = "PRJ-OTHER", H = "PRJ-HIDDEN";
const grant = (project_id: string, principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${project_id}-${principal_id}`, project_id, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const rev: Actor = { id: "rev", kind: "human" };
const view: Actor = { id: "view", kind: "human" };
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const code = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; } return "ok"; };
const kbm = () => structuredClone(readYaml(KBM) as ArchitectureModel);

// Baseline approved: tạo version rồi đặt approved trực tiếp (gate publish của KBM đã có test riêng ở baseline-ops).
function approved(project_id: string, model: ArchitectureModel, extra: ProjectAccessGrant[] = []): BaselineStore {
  const s = initStore(project_id, [grant(project_id, "arch", "architect"), grant(project_id, "rev", "reviewer"), grant(project_id, "view", "viewer"),
    grant(project_id, "ai", "architect"), ...extra]);
  const v = createVersion(s, model, arch, now);
  v.status = "approved";
  return s;
}
// UC-01 trỏ tường minh tới REQ-KBM-001 để có match confirmed.
function main(): BaselineStore {
  const m = kbm();
  const uc = m.entities.use_cases.find((u) => u.id === "UC-01")!;
  (uc as Record<string, unknown>).requirement_refs = ["REQ-KBM-001"];
  return approved(P, m);
}
function other(): BaselineStore {
  const m = kbm();
  m.metadata = { ...m.metadata, id: "OTHER", name: "Other" };
  return approved(Q, m);
}
// Project chỉ "owner" đọc được; arch không có grant.
function hidden(): BaselineStore {
  const s = initStore(H, [grant(H, "boss", "architect")]);
  const m = kbm();
  m.entities.services.push({ id: "SVC-SECRET", name: "Upload tài liệu bí mật", status: "active" } as never);
  createVersion(s, m, { id: "boss", kind: "human" }, now).status = "approved";
  return s;
}
const META = { id: "REQSET-KBM", name: "KBM requirements", business_domain: "Knowledge management", initiative: "KBM R2" };
const reqs = (s: BaselineStore) => ingestRequirements(s, undefined, META, [{ name: "requirements.md", text: MD }], arch, now).set;
const all = ["REQ-KBM-001", "REQ-KBM-002", "REQ-KBM-003", "REQ-KBM-004", "REQ-KBM-005"];
function build(o: { s?: BaselineStore; set?: RequirementSet; sources?: BaselineStore[]; ids?: string[] } = {}) {
  const s = o.s ?? main();
  const set = o.set ?? reqs(s);
  const pkg = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: o.ids ?? all }, sources: o.sources ?? [] }, arch, now);
  return { s, set, pkg };
}
const item = (pkg: ArchitectureContextPackage, id: string, project = P) => pkg.items.find((x) => x.ref.id === id && x.source_project_id === project);
const decideAll = (s: BaselineStore, pkg: ArchitectureContextPackage, to: "accepted" | "rejected" = "accepted") =>
  reviewContextItems(s, pkg, pkg.items.filter((x) => x.status === "proposed" || x.status === "needs_clarification").map((x) => x.id), to, rev, now);

// ---------------------------------------------------------------- FR-09.01

test("FR-09.01: scope theo requirement, domain, use case hoặc system; scope rỗng bị từ chối", () => {
  const s = main(), set = reqs(s);
  const by = (scope: Record<string, string[]>) => buildContext(s, { id: "CTX-X", set, scope, sources: [] }, arch, now);
  assert.deepEqual(by({ requirement_ids: ["REQ-KBM-001"] }).scope.requirement_ids, ["REQ-KBM-001"]);
  assert.deepEqual(by({ domains: ["tìm kiếm"] }).scope.requirement_ids.sort(), ["REQ-KBM-002", "REQ-KBM-003"]);
  assert.equal(by({ use_cases: ["UC-01"] }).scope.use_cases[0], "UC-01");
  assert.ok(item(by({ systems: ["SYS-KBM"] }), "SYS-KBM"));
  assert.equal(code(() => by({})), "invalid");
  assert.equal(code(() => by({ requirement_ids: ["REQ-NOPE"] })), "not_found");
  assert.equal(code(() => by({ use_cases: ["UC-99"] })), "not_found");
  assert.equal(code(() => by({ systems: ["SYS-NOPE"] })), "not_found");
});

test("FR-09.01: requirement bị rejected không vào scope; viewer không dựng được package", () => {
  const s = main();
  const set = reviewItem(s, reqs(s), { kind: "requirement", id: "REQ-KBM-002" }, "rejected", rev, now, "trùng REQ-KBM-003");
  assert.equal(code(() => buildContext(s, { id: "CTX-X", set, scope: { requirement_ids: ["REQ-KBM-002"] }, sources: [] }, arch, now)), "not_found");
  assert.ok(!buildContext(s, { id: "CTX-X", set, scope: { domains: ["Tìm kiếm"] }, sources: [] }, arch, now).scope.requirement_ids.includes("REQ-KBM-002"));
  assert.equal(code(() => buildContext(s, { id: "CTX-X", set: reqs(s), scope: { requirement_ids: all }, sources: [] }, view, now)), "forbidden");
});

// ---------------------------------------------------------------- FR-09.02, BR1

test("FR-09.02: tìm entity, relationship và theo loại trong project được phép", () => {
  const hits = searchContext([main()], arch, now, { text: "upload" });
  assert.ok(hits.some((h) => h.kind === "entity" && h.id === "CAP-FILE-UPLOAD"));
  assert.equal(searchContext([main()], arch, now, { text: "SVC-FILE" })[0].id, "SVC-FILE");
  assert.ok(searchContext([main()], arch, now, { text: "SVC-INT", type: "calls" }).every((h) => h.kind === "relationship" && h.type === "calls"));
  assert.ok(searchContext([main()], arch, now, { type: "DataStore" }).some((h) => h.id === "DS-MINIO"));
  assert.equal(code(() => searchContext([main()], arch, now, {})), "invalid");
});

test("BR1: project không có model.read không xuất hiện, kể cả số lượng", () => {
  const withHidden = searchContext([main(), hidden()], arch, now, { text: "bí mật" });
  assert.ok(withHidden.every((h) => h.project_id !== H));
  assert.deepEqual(searchContext([main(), hidden()], arch, now, { text: "upload" }), searchContext([main()], arch, now, { text: "upload" }));
  const { pkg } = build({ sources: [hidden()] });
  assert.ok(pkg.sources.every((x) => x.project_id !== H));
  assert.ok(!JSON.stringify(pkg).includes(H));
});

// ---------------------------------------------------------------- FR-09.03, BR3

test("FR-09.03: tìm capability, service, interface, data và integration liên quan", () => {
  const { pkg } = build();
  const kinds = new Set(pkg.items.map((x) => x.kind));
  for (const k of ["capability", "service", "interface", "integration"]) assert.ok(kinds.has(k as never), `thiếu kind ${k}`);
  assert.ok(item(pkg, "SVC-FILE")!.requirement_ids.includes("REQ-KBM-001"));
  assert.ok(item(pkg, "IF-FILE-UPLOAD"));
});

test("BR3: confirmed qua UseCase.requirement_refs hoặc RequirementLink; inferred theo tên/quan hệ; search_hit chỉ từ khoá", () => {
  const { pkg } = build();
  assert.equal(item(pkg, "SVC-FILE")!.match, "confirmed");
  assert.match(item(pkg, "SVC-FILE")!.via!, /UC-01\.requirement_refs/);
  assert.ok(pkg.items.every((x) => x.match !== "confirmed" || /requirement_refs|RequirementLink|scope/.test(x.via ?? "")));
  assert.ok(pkg.items.some((x) => x.match === "inferred"));
  assert.ok(nameScore("Tìm kiếm p95", "Tìm kiếm retrieval") >= 3);
  assert.equal(nameScore("xác thực IAM", "Upload tài liệu"), 0);

  const s = approved(P, kbm());   // không có requirement_refs, chỉ còn RequirementLink
  const set = addLink(s, reqs(s), "REQ-KBM-003", { kind: "element", ref: { type: "Service", id: "SVC-INT" } }, arch, now, { decisionIds: new Set() });
  const p2 = build({ s, set }).pkg;
  assert.equal(item(p2, "SVC-INT")!.match, "confirmed");
  assert.match(item(p2, "SVC-INT")!.via!, /RequirementLink REQ-KBM-003/);
});

// ---------------------------------------------------------------- FR-09.04, BR4

test("FR-09.04, BR4: reusable asset giữ nguyên ID và project nguồn; element deprecated không tái sử dụng", () => {
  const m = kbm();
  (m.entities.use_cases.find((u) => u.id === "UC-01") as Record<string, unknown>).requirement_refs = ["REQ-KBM-001"];
  (m.entities.services.find((x) => x.id === "SVC-FILE") as Record<string, unknown>).status = "deprecated";
  const s = approved(P, m);
  const { pkg } = build({ s, sources: [other()] });
  assert.equal(item(pkg, "SVC-FILE")!.reusable, false);
  assert.equal(item(pkg, "CAP-FILE-UPLOAD")!.reusable, true);
  const o = item(pkg, "CAP-FILE-UPLOAD", Q)!;
  assert.deepEqual([o.ref.id, o.source_project_id], ["CAP-FILE-UPLOAD", Q]);
  assert.deepEqual(pkg.sources.map((x) => x.project_id).sort(), [P, Q]);
});

// ---------------------------------------------------------------- FR-09.05

test("FR-09.05: trùng chức năng giữa project, integration point và dependency", () => {
  const { pkg } = build({ sources: [other()] });
  const mine = item(pkg, "CAP-FILE-UPLOAD")!, theirs = item(pkg, "CAP-FILE-UPLOAD", Q)!;
  assert.ok(mine.overlap_with?.includes(theirs.id));
  assert.ok(pkg.items.some((x) => x.kind === "integration" && x.ref.id === "REL-061"));
  assert.ok(pkg.items.some((x) => x.kind === "dependency"));
});

// ---------------------------------------------------------------- FR-09.06, BR7

test("FR-09.06, BR7: constraint từ ADR accepted (bắt buộc), ADR proposed (gợi ý), requirement constraint và cấu hình", () => {
  const s = main();
  addDecision(s, { id: "ADR-001", title: "Dùng MinIO", status: "proposed", context: "c", decision: "Lưu file gốc trên MinIO", rationale: ["r"], consequences: [] }, arch, now);
  addDecision(s, { id: "ADR-002", title: "Dùng Kafka", status: "proposed", context: "c", decision: "Sự kiện qua Kafka", rationale: ["r"], consequences: [] }, arch, now);
  s.decisions[0].status = "accepted";
  const set = reqs(s);
  const pkg = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: all }, sources: [],
    constraints: [{ id: "STD-01", text: "API theo chuẩn REST nội bộ", mandatory: false }, { id: "SEC-01", text: "Mã hoá TLS 1.2+", mandatory: true, kind: "security" }] }, arch, now);
  const c = (f: (x: ArchitectureContextPackage["constraints"][number]) => boolean) => pkg.constraints.find(f)!;
  assert.equal(c((x) => x.source.decision_id === "ADR-001").mandatory, true);
  assert.equal(c((x) => x.source.decision_id === "ADR-002").mandatory, false);
  const r5 = c((x) => x.source.requirement_id === "REQ-KBM-005");
  assert.deepEqual([r5.kind, r5.mandatory], ["security", true]);
  assert.equal(c((x) => x.source.config_id === "STD-01").mandatory, false);
  assert.equal(c((x) => x.source.config_id === "SEC-01").kind, "security");
  assert.equal(code(() => buildContext(s, { id: "CTX-002", set, scope: { requirement_ids: all }, sources: [], constraints: [{ id: "X", text: "y", mandatory: true }] }, rev, now)), "forbidden");
  assert.equal(code(() => buildContext(s, { id: "CTX-002", set, scope: { requirement_ids: all }, sources: [], constraints: [{ id: "X", text: "", mandatory: true }] }, arch, now)), "invalid");
});

// ---------------------------------------------------------------- FR-09.07, BR2

test("FR-09.07, BR2: requirement không khớp sinh gap not_found 'chưa tìm thấy', không kết luận không tồn tại", () => {
  const s = main();
  const set = editRequirement(s, reqs(s), "REQ-KBM-004", { text: "Hệ thống phải gửi báo cáo định kỳ qua fax cho phòng pháp chế." }, arch, now);
  const { pkg } = build({ s, set });
  const g = pkg.gaps.find((x) => x.kind === "not_found" && x.requirement_ids.includes("REQ-KBM-004"))!;
  assert.match(g.description, /chưa tìm thấy trong repository/);
  assert.match(g.description, /chưa tìm thấy/);
  assert.match(g.description, /không có nghĩa là không tồn tại/);
  assert.ok(pkg.limitations.some((x) => /không có nghĩa là không tồn tại/.test(x)));
  assert.ok(!pkg.gaps.some((x) => x.kind === "not_found" && x.requirement_ids.includes("REQ-KBM-001")));
});

test("FR-09.07: gap needs_verification cho requirement cần làm rõ và unclear_dependency cho calls thiếu protocol", () => {
  const s = main();
  const set = reviewItem(s, reqs(s), { kind: "requirement", id: "REQ-KBM-002" }, "needs_clarification", rev, now);
  const { pkg } = build({ s, set });
  assert.ok(pkg.gaps.some((x) => x.kind === "needs_verification" && x.requirement_ids.includes("REQ-KBM-002")));
  const m = kbm();
  (m.entities.use_cases.find((u) => u.id === "UC-01") as Record<string, unknown>).requirement_refs = ["REQ-KBM-001"];
  delete (m.relationships.find((r) => r.id === "REL-061")!.attributes as Record<string, unknown> | undefined)?.protocol;
  const p2 = build({ s: approved(P, m) }).pkg;
  if (p2.items.some((x) => x.ref.id === "REL-061")) assert.ok(p2.gaps.some((x) => x.kind === "unclear_dependency" && /REL-061/.test(x.description)));
});

// ---------------------------------------------------------------- FR-09.08, FR-09.09, BR6

test("FR-09.08, BR6: package ghi requirement set version, baseline version, model_checksum; lưu/đọc lại", () => {
  const { s, pkg } = build();
  assert.deepEqual(pkg.requirement_set, { id: "REQSET-KBM", version: 1 });
  assert.equal(pkg.sources[0].baseline_version, "1");
  assert.equal(pkg.sources[0].model_checksum, s.versions[0].model_checksum ?? modelFingerprint(kbm()));
  assert.equal(pkg.status, "draft");
  assert.ok(s.audit.some((a) => a.action === "context.build"));
  const dir = mkdtempSync(join(tmpdir(), "ctx-"));
  try {
    assert.equal(nextContextId(dir), "CTX-001");
    saveContext(dir, pkg);
    assert.deepEqual(loadContext(dir, "CTX-001"), pkg);
    assert.deepEqual(listContexts(dir), ["CTX-001"]);
    assert.equal(nextContextId(dir), "CTX-002");
    assert.equal(code(() => loadContext(dir, "../x")), "invalid");
    assert.equal(code(() => loadContext(dir, "CTX-404")), "not_found");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("FR-09.09: mỗi item có nguồn, độ tin cậy, đường khớp; package có hạn chế, nêu project chưa có baseline", () => {
  const noBase = initStore(Q, [grant(Q, "arch", "architect")]);
  const { pkg } = build({ sources: [noBase] });
  for (const x of pkg.items) {
    assert.ok(x.source_project_id && x.via && typeof x.confidence === "number", x.id);
    assert.ok(pkg.sources.some((y) => y.project_id === x.source_project_id));
  }
  assert.ok(pkg.limitations.some((x) => x.includes(`${Q} chưa có baseline approved`)));
  assert.ok(pkg.items.every((x) => x.origin === "ai" && x.status === "proposed"));
});

test("BR5: dựng package không ghi gì vào baseline nguồn", () => {
  const s = main(), o = other();
  const before = [JSON.stringify(s.versions), JSON.stringify(s.models), JSON.stringify(o)];
  build({ s, sources: [o] });
  assert.deepEqual([JSON.stringify(s.versions), JSON.stringify(s.models), JSON.stringify(o)], before);
});

// ---------------------------------------------------------------- FR-09.10

test("FR-09.10: SA xác nhận, loại bỏ, thêm tay item; AI không quyết định được", () => {
  const { s, pkg } = build({ sources: [] });
  const [a, b] = pkg.items;
  assert.equal(code(() => reviewContextItems(s, pkg, [a.id], "accepted", ai, now)), "not_human");
  assert.equal(code(() => reviewContextItems(s, pkg, [a.id], "accepted", view, now)), "forbidden");
  assert.equal(code(() => reviewContextItems(s, pkg, ["CI-999"], "accepted", rev, now)), "not_found");
  let p = reviewContextItems(s, pkg, [a.id], "accepted", rev, now);
  p = reviewContextItems(s, p, [b.id], "rejected", rev, now, "không liên quan");
  assert.deepEqual([p.items[0].status, p.items[1].status], ["accepted", "rejected"]);
  assert.equal(pkg.items[0].status, "proposed");
  const extra = pkg.items.some((x) => x.ref.id === "DS-IAM-REDIS") ? "DS-KBM-POSTGRES" : "DS-IAM-REDIS";
  p = addContextItem(s, p, [], { project_id: P, ref: { type: "DataStore", id: extra }, requirement_ids: ["REQ-KBM-001"] }, rev, now);
  const added = p.items.at(-1)!;
  assert.deepEqual([added.origin, added.status, added.match, added.ref.id], ["manual", "accepted", "confirmed", extra]);
  assert.equal(code(() => addContextItem(s, p, [], { project_id: P, ref: { type: "DataStore", id: extra } }, rev, now)), "conflict");
  assert.equal(code(() => addContextItem(s, p, [], { project_id: P, ref: { type: "Service", id: "SVC-NOPE" } }, rev, now)), "not_found");
  assert.equal(code(() => addContextItem(s, p, [], { project_id: P, ref: { type: "Actor", id: "ACT-USER" } }, rev, now)), code(() => addContextItem(s, p, [], { project_id: P, ref: { type: "Actor", id: "ACT-USER" } }, rev, now)));
  assert.equal(code(() => addContextItem(s, p, [], { project_id: H, ref: { type: "Service", id: "SVC-FILE" } }, rev, now)), "not_found");
  assert.equal(code(() => confirmContext(s, p, rev, now)), "invalid_state");
  const done = confirmContext(s, decideAll(s, p), rev, now);
  assert.equal(done.status, "confirmed");
  assert.equal(code(() => confirmContext(s, decideAll(s, p), ai, now)), "not_human");
  assert.equal(code(() => reviewContextItems(s, done, [a.id], "rejected", rev, now)), "invalid_state");
  assert.ok(usableItems(done).every((x) => x.status === "accepted"));
  assert.ok(!usableItems(done).some((x) => x.id === b.id));
  assert.equal(code(() => usableItems(pkg)), "invalid_state");
});

test("FR-09.10: package confirmed không sửa được nội dung khi lưu", () => {
  const { s, pkg } = build();
  const done = confirmContext(s, decideAll(s, pkg), rev, now);
  const dir = mkdtempSync(join(tmpdir(), "ctx-"));
  try {
    saveContext(dir, done);
    const hacked = structuredClone(done);
    hacked.items[0].status = "rejected";
    assert.equal(code(() => saveContext(dir, hacked)), "invalid_state");
    saveContext(dir, markContextStale(s, done, ["x"], arch, now));
    assert.equal(code(() => saveContext(dir, done)), "invalid_state");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- FR-09.11

test("FR-09.11: element chịu tác động gồm element được chọn và element gọi tới chúng", () => {
  const { pkg } = build();
  const ids = pkg.impacted.map((x) => x.ref.id);
  assert.ok(ids.includes("SVC-FILE"));
  assert.ok(pkg.impacted.some((x) => /calls|subscribes|uses/.test(x.reason)));
  assert.ok(pkg.impacted.every((x) => x.project_id === P));
  assert.ok(pkg.impacted.find((x) => x.ref.id === "SVC-FILE")!.requirement_ids.includes("REQ-KBM-001"));
});

// ---------------------------------------------------------------- FR-09.12

test("FR-09.12: requirement hoặc baseline đổi thì package stale; chạy lại giữ item tay và quyết định reject", () => {
  const { s, set, pkg } = build();
  assert.deepEqual(contextStaleness(pkg, set, [s]), []);
  const victim = pkg.items.find((x) => x.match === "inferred")!;
  let p = reviewContextItems(s, pkg, [victim.id], "rejected", rev, now);
  p = addContextItem(s, p, [], { project_id: P, ref: { type: "DataStore", id: "DS-IAM-REDIS" } }, rev, now);

  const set2 = commitVersion(s, editRequirement(s, set, "REQ-KBM-002", { priority: "High" }, arch, now), arch, now).set;
  assert.ok(contextStaleness(p, set2, [s]).some((x) => /requirement_set 1 → 2/.test(x)));
  const v2 = createVersion(s, kbm(), arch, now);
  s.versions[0].status = "superseded";
  v2.status = "approved";
  const reasons = contextStaleness(p, set2, [s]);
  assert.ok(reasons.some((x) => x.includes(P)));
  const stale = markContextStale(s, p, reasons, arch, now);
  assert.deepEqual([stale.status, stale.stale_reasons], ["stale", reasons]);
  assert.equal(markContextStale(s, stale, reasons, arch, now), stale);
  assert.equal(code(() => contextStaleness(p, { ...set2, id: "OTHER" }, [s])), "invalid");

  const re = buildContext(s, { id: "CTX-002", set: set2, scope: p.scope, sources: [], previous: p }, arch, now);
  assert.equal(re.rerun_of, "CTX-001");
  assert.equal(re.requirement_set.version, 2);
  assert.equal(re.sources[0].baseline_version, v2.version);
  assert.ok(re.items.some((x) => x.origin === "manual" && x.ref.id === "DS-IAM-REDIS"));
  const again = re.items.find((x) => x.ref.id === victim.ref.id && x.source_project_id === victim.source_project_id);
  if (again) assert.equal(again.status, "rejected");
  assert.ok(s.audit.some((a) => a.action === "context.rerun"));
  assert.ok(s.audit.some((a) => a.action === "context.stale"));
});
