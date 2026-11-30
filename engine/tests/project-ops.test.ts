import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBaseline, readYaml } from "../src/load.ts";
import {
  createVersion, currentApproved, GovernanceError, listAudit, loadStore, publish, recordApproval, saveStore, submitVersion,
  type Actor, type BaselineStore,
} from "../src/baseline-ops.ts";
import {
  addMember, checkTemplate, createProject, linkIssues, listMembers, loadProject, revokeMember, saveProject, setScope, setStatus,
  templateFrom, updateProject, viewProject, workspaceSummary, type ProjectFile,
} from "../src/project-ops.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const MIN = resolve(here, "fixtures/minimal.yaml");
const now = new Date("2026-11-22T00:00:00Z");
const po: Actor = { id: "po", kind: "human" };
const arch: Actor = { id: "arch", kind: "human" };
const appr: Actor = { id: "appr", kind: "human" };
const view: Actor = { id: "view", kind: "human" };
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const code = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; } return "ok"; };

const base = () => createProject({
  id: "PRJ-NAPAS", name: "Chuyển khoản NAPAS", business_domain: "payments", objectives: ["baseline R1"],
  scope: { systems: ["Mobile Banking", "NAPAS"], environments: ["prod"], limits: ["không khảo sát nội bộ NAPAS"] },
  members: [{ principal_id: "arch", role: "architect" }, { principal_id: "appr", role: "approver" }, { principal_id: "view", role: "viewer" }],
}, po, now);

// ---- FR-01.01, 01.02
test("tạo project: có ID, owner, trạng thái active, owner được cấp project_owner, ghi audit", () => {
  const { store: s, file: f } = base();
  assert.equal(s.project_id, "PRJ-NAPAS");
  assert.deepEqual({ ...f.project }, { id: "PRJ-NAPAS", name: "Chuyển khoản NAPAS", business_domain: "payments", owner: "po", status: "active", objectives: ["baseline R1"] });
  assert.ok(s.grants.some((g) => g.principal_id === "po" && g.role === "project_owner"));
  assert.deepEqual(s.audit.map((a) => a.action), ["project.create", "project.member.add", "project.member.add", "project.member.add", "project.member.add"]);
});

test("tạo project: thiếu name/domain, ID sai, AI tạo đều bị chặn", () => {
  assert.equal(code(() => createProject({ id: "P1", name: "", business_domain: "x", scope: { systems: ["A"] } }, po, now)), "invalid");
  assert.equal(code(() => createProject({ id: "P1", name: "n", business_domain: "", scope: { systems: ["A"] } }, po, now)), "invalid");
  assert.equal(code(() => createProject({ id: "bad id/..", name: "n", business_domain: "x", scope: { systems: ["A"] } }, po, now)), "invalid");
  assert.equal(code(() => createProject({ id: "P1", name: "n", business_domain: "x", scope: { systems: ["A"] } }, ai, now)), "not_human");
});

test("xem project cần model.read; người ngoài project không xem được", () => {
  const { store: s, file: f } = base();
  assert.equal(viewProject(s, f, view, now).project.id, "PRJ-NAPAS");
  assert.equal(code(() => viewProject(s, f, { id: "stranger", kind: "human" }, now)), "forbidden");
});

test("cập nhật thông tin: chỉ project_owner; không đổi id/status qua update; ghi audit", () => {
  const { store: s, file: f } = base();
  updateProject(s, f, { name: "NAPAS R1", description: "pilot" }, po, now, "đổi tên");
  assert.equal(f.project.name, "NAPAS R1");
  assert.equal(s.audit.at(-1)!.action, "project.update");
  assert.equal(code(() => updateProject(s, f, { name: "x" }, arch, now)), "forbidden");
  assert.equal(code(() => updateProject(s, f, { id: "Y" } as never, po, now)), "invalid");
  assert.equal(code(() => updateProject(s, f, { status: "archived" } as never, po, now)), "invalid");
});

test("đổi owner: owner mới phải có grant project_owner trước", () => {
  const { store: s, file: f } = base();
  assert.equal(code(() => updateProject(s, f, { owner: "arch" }, po, now)), "invalid");
  addMember(s, f, { principal_id: "po2", role: "project_owner" }, po, now);
  updateProject(s, f, { owner: "po2" }, po, now);
  assert.equal(f.project.owner, "po2");
});

// ---- FR-01.03
test("scope: lưu 5 nhóm ranh giới, bỏ trùng; không tạo entity trong model", () => {
  const { store: s, file: f } = base();
  assert.deepEqual(f.scope.systems, ["Mobile Banking", "NAPAS"]);
  setScope(s, f, { applications: ["MB App", "MB App"], business_flows: ["Chuyển khoản liên ngân hàng"] }, arch, now);
  assert.deepEqual(f.scope.applications, ["MB App"]);
  assert.deepEqual(f.scope.systems, ["Mobile Banking", "NAPAS"]);
  assert.equal(s.versions.length, 0);
  assert.equal(Object.keys(s.models).length, 0);
  assert.equal(s.audit.at(-1)!.action, "project.scope.update");
});

test("scope: cần ít nhất một ranh giới; field lạ bị từ chối; viewer/AI không sửa được", () => {
  const { store: s, file: f } = base();
  assert.equal(code(() => createProject({ id: "P2", name: "n", business_domain: "x", scope: { limits: ["chỉ giới hạn"] } }, po, now)), "invalid");
  assert.equal(code(() => setScope(s, f, { systems: [], environments: [] }, po, now)), "invalid");
  assert.equal(code(() => setScope(s, f, { hosts: ["x"] } as never, po, now)), "invalid");
  assert.equal(code(() => setScope(s, f, { systems: ["A"] }, view, now)), "forbidden");
  addMember(s, f, { principal_id: "ai", role: "architect", principal_kind: "ai_workflow" }, po, now);
  assert.equal(code(() => setScope(s, f, { systems: ["A"] }, ai, now)), "not_human");
});

// ---- FR-01.04
test("thành viên: thêm role, permission riêng, thời hạn; trùng role bị từ chối", () => {
  const { store: s, file: f } = base();
  const g = addMember(s, f, { principal_id: "rev", role: "reviewer", permissions: ["model.read"], expires_at: "2027-01-01T00:00:00Z" }, po, now);
  assert.deepEqual(g.permissions, ["model.read"]);
  assert.equal(listMembers(s, view, now).find((m) => m.id === g.id)!.effective_permissions.join(), "model.read");
  assert.equal(code(() => addMember(s, f, { principal_id: "rev", role: "reviewer" }, po, now)), "conflict");
  assert.equal(code(() => addMember(s, f, { principal_id: "x", role: "boss" as never }, po, now)), "invalid");
  assert.equal(code(() => addMember(s, f, { principal_id: "x", role: "viewer", permissions: ["root" as never] }, po, now)), "invalid");
  assert.equal(code(() => addMember(s, f, { principal_id: "x", role: "viewer" }, arch, now)), "forbidden");
});

test("thành viên: AI workflow không được nhận baseline.approve/publish", () => {
  const { store: s, file: f } = base();
  assert.equal(code(() => addMember(s, f, { principal_id: "ai", role: "approver", principal_kind: "ai_workflow" }, po, now)), "not_human");
  assert.equal(code(() => addMember(s, f, { principal_id: "ai", role: "viewer", permissions: ["baseline.publish"], principal_kind: "ai_workflow" }, po, now)), "not_human");
  assert.equal(addMember(s, f, { principal_id: "ai", role: "architect", principal_kind: "ai_workflow" }, po, now).role, "architect");
});

test("thu hồi: giữ grant để truy vết, mất quyền ngay; cần rationale; phải còn một project_owner", () => {
  const { store: s, file: f } = base();
  const g = s.grants.find((x) => x.principal_id === "view")!;
  assert.equal(code(() => revokeMember(s, f, g.id, po, now, "")), "invalid");
  revokeMember(s, f, g.id, po, now, "rời dự án");
  assert.ok(s.grants.includes(g));
  assert.equal(code(() => viewProject(s, f, view, new Date(now.getTime() + 1))), "forbidden");
  assert.equal(listMembers(s, po, now, true).find((m) => m.id === g.id)!.active, false);
  const own = s.grants.find((x) => x.role === "project_owner")!;
  assert.equal(code(() => revokeMember(s, f, own.id, po, now, "x")), "invalid_state");
  assert.equal(s.audit.at(-1)!.action, "project.member.revoke");
});

// ---- Rule: đổi thành viên không đổi trạng thái phê duyệt
test("đổi thành viên không đổi version, approval, trạng thái baseline", () => {
  const { store: s, file: f } = base();
  const v = createVersion(s, structuredClone(readYaml(MIN) as ArchitectureModel), arch, now);
  submitVersion(s, v.version, arch, now);
  recordApproval(s, v.version, "accept", appr, now);
  publish(s, v.version, appr, { baseline, now });
  const before = JSON.stringify({ versions: s.versions, approvals: s.approvals, links: s.links });
  revokeMember(s, f, s.grants.find((x) => x.principal_id === "appr")!.id, po, now, "approver nghỉ");
  addMember(s, f, { principal_id: "appr2", role: "approver" }, po, now);
  assert.equal(JSON.stringify({ versions: s.versions, approvals: s.approvals, links: s.links }), before);
  assert.equal(currentApproved(s)!.version, "1");
});

// ---- FR-01.07 + rule
test("trạng thái: active → on-hold ↔ active → completed → archived; chuyển sai bị chặn", () => {
  const { store: s, file: f } = base();
  setStatus(s, f, "on-hold", po, now);
  setStatus(s, f, "active", po, now);
  assert.equal(code(() => setStatus(s, f, "archived", po, now)), "invalid_state");
  setStatus(s, f, "completed", po, now, "xong pilot");
  assert.equal(code(() => setStatus(s, f, "active", po, now)), "invalid_state");
  setStatus(s, f, "archived", po, now);
  assert.equal(code(() => setStatus(s, f, "active", po, now)), "invalid_state");
  assert.equal(code(() => setStatus(s, f, "paused" as never, po, now)), "invalid");
  assert.equal(code(() => setStatus(s, f, "on-hold", arch, now)), "forbidden");
  assert.deepEqual(s.audit.filter((a) => a.action === "project.status").map((a) => a.rationale), ["active → on-hold", "on-hold → active", "active → completed: xong pilot","completed → archived"]);
});

test("archived chỉ còn đọc; lịch sử, audit, baseline giữ nguyên; trạng thái project tách khỏi model", () => {
  const { store: s, file: f } = base();
  const v = createVersion(s, structuredClone(readYaml(MIN) as ArchitectureModel), arch, now);
  const vs = JSON.stringify(s.versions);
  const n = s.audit.length;
  setStatus(s, f, "completed", po, now);
  setStatus(s, f, "archived", po, now);
  assert.equal(JSON.stringify(s.versions), vs);
  assert.equal(s.versions[0].status, "draft");
  assert.equal(v.status, "draft");
  assert.equal(s.audit.length, n + 2);
  assert.equal(code(() => updateProject(s, f, { name: "x" }, po, now)), "invalid_state");
  assert.equal(code(() => setScope(s, f, { systems: ["X"] }, po, now)), "invalid_state");
  assert.equal(code(() => addMember(s, f, { principal_id: "x", role: "viewer" }, po, now)), "invalid_state");
  assert.equal(viewProject(s, f, view, now).project.status, "archived");
});

// ---- FR-01.08
test("audit thao tác quản trị truy xuất được qua audit.read", () => {
  const { store: s, file: f } = base();
  setStatus(s, f, "on-hold", po, now, "chờ dữ liệu");
  const rows = listAudit(s, po, now, { target_id: "PRJ-NAPAS" });
  assert.deepEqual(rows.map((r) => r.action), ["project.create", "project.status"]);
  assert.equal(rows[1].actor_id, "po");
  assert.equal(code(() => listAudit(s, arch, now)), "forbidden");
});

// ---- FR-01.09
test("template: tạo template từ project và tạo project mới từ template, input ghi đè template", () => {
  const { file: f } = base();
  const t = checkTemplate(templateFrom(f, "TPL-PAY", "Thanh toán"));
  const { file: g } = createProject({ id: "PRJ-2", name: "Dự án 2", business_domain: undefined as never, scope: { systems: ["Core Banking"] } }, po, now, t);
  assert.equal(g.project.template_id, "TPL-PAY");
  assert.equal(g.project.business_domain, "payments");
  assert.deepEqual(g.project.objectives, ["baseline R1"]);
  assert.deepEqual(g.scope.systems, ["Core Banking"]);
  assert.deepEqual(g.scope.environments, ["prod"]);
  assert.equal(code(() => checkTemplate({ id: "T", name: "x", scope: { hosts: [] } })), "invalid");
});

// ---- FR-01.05, 01.06 (đĩa)
function onDisk(): { dir: string; s: BaselineStore; f: ProjectFile } {
  const dir = mkdtempSync(join(tmpdir(), "prj-"));
  const { store: s, file: f } = base();
  saveStore(dir, s);
  saveProject(dir, s, f);
  return { dir, s: loadStore(dir), f: loadProject(dir, loadStore(dir)) };
}

test("workspace tổng hợp nguồn, discovery, model, validation, review, baseline", () => {
  const { dir, s } = onDisk();
  try {
    writeFileSync(join(dir, "evidence.json"), JSON.stringify({
      project_id: "PRJ-NAPAS", revisions: [], fragments: [], flags: [], duplicates: [], impacts: [],
      artifacts: [{ id: "SA-1", project_id: "PRJ-NAPAS", name: "a.md", source_type: "document", ingested_at: now.toISOString() }],
      jobs: [{ id: "IJ-1", project_id: "PRJ-NAPAS", artifact_ids: ["SA-1"], status: "completed", errors: [] }],
    }));
    mkdirSync(join(dir, "discovery", "candidates"), { recursive: true });
    writeFileSync(join(dir, "discovery", "DR-0001.json"), JSON.stringify({ id: "DR-0001", project_id: "PRJ-NAPAS", started_at: now.toISOString() }));
    writeFileSync(join(dir, "discovery", "candidates", "CAND-1.json"), JSON.stringify({
      id: "CAND-1", project_id: "PRJ-NAPAS", base_version: "",
      assertions: [{ id: "DA-1", project_id: "PRJ-NAPAS", status: "proposed" }, { id: "DA-2", project_id: "PRJ-NAPAS", status: "accepted" }],
      proposed_changes: [{ id: "PMC-1", project_id: "PRJ-NAPAS", status: "proposed" }],
    }));
    createVersion(s, structuredClone(readYaml(MIN) as ArchitectureModel), arch, now);
    const w = workspaceSummary(dir, s, view, now);
    assert.deepEqual(w.sources, { total: 1, by_ingest_status: { completed: 1 } });
    assert.equal(w.discovery.last_run_id, "DR-0001");
    assert.equal(w.discovery.open_assertions, 1);
    assert.equal(w.model.current_version, "1");
    assert.equal(w.review.pending_items, 1);
    assert.equal(w.baseline.latest_approved_version, undefined);
    assert.deepEqual(w.linked.artifact_ids, ["SA-1"]);
    assert.deepEqual(w.linked.assertion_ids, ["DA-1", "DA-2"]);
    assert.deepEqual(w.linked.change_ids, ["PMC-1"]);
    assert.deepEqual(w.linked.model_versions, ["1"]);
    assert.deepEqual(linkIssues(dir, s, view, now), []);
    assert.equal(code(() => workspaceSummary(dir, s, { id: "stranger", kind: "human" }, now)), "forbidden");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("liên kết: tài nguyên mang project_id khác bị báo; project.json không đổi được id", () => {
  const { dir, s, f } = onDisk();
  try {
    mkdirSync(join(dir, "discovery"), { recursive: true });
    writeFileSync(join(dir, "discovery", "DR-0001.json"), JSON.stringify({ id: "DR-0001", project_id: "OTHER", started_at: now.toISOString() }));
    assert.deepEqual(linkIssues(dir, s, view, now), [{ kind: "DiscoveryRun", id: "DR-0001", project_id: "OTHER" }]);
    assert.equal(code(() => saveProject(dir, s, { ...f, project: { ...f.project, id: "X" } })), "invalid");
    assert.equal(loadProject(dir, s).project.id, "PRJ-NAPAS");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
