// Cross-URD: luồng R1 đầu-cuối theo Definition of Done.
// tạo project + scope → ingest → discovery tạo candidate → sửa + validate → sinh view → review + ChangeSet
// → approve + publish → trace. Kiểm thêm: baseline không đổi được khi không có thẩm quyền; mỗi lifecycle có trạng thái riêng.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createVersion, currentApproved, GovernanceError, loadStore, publish, recordApproval, reviewChangeSet, saveStore, versionModel,
  type Actor, type BaselineStore, type GovernanceErrorCode,
} from "../src/baseline-ops.ts";
import { emptyModel, runDiscovery, saveRun, type DiscoveryResult } from "../src/discovery-ops.ts";
import { ingest, initEvidence, saveEvidence, type EvidenceStore } from "../src/evidence-ops.ts";
import { resolveLlmConfig } from "../src/llm-config.ts";
import { loadBaseline } from "../src/load.ts";
import type { ArchitectureChange } from "../src/model-ops.ts";
import { createProject, saveProject, setStatus, type ProjectFile } from "../src/project-ops.ts";
import {
  addChange, candidateModel, createChangeSet, decide, markReady, openCandidate, revalidate, saveCandidate, type ReviewCandidate,
} from "../src/review-ops.ts";
import { buildCtx } from "../src/rules.ts";
import { chainKinds, loadTraceSources, trace } from "../src/trace-ops.ts";
import { generateViews, toArtifact } from "../src/views.ts";

const now = new Date("2026-11-22T00:00:00Z");
const baseline = loadBaseline();
const H = (id: string): Actor => ({ id, kind: "human" });
const po = H("po"), arch = H("arch"), rev = H("rev"), appr = H("appr"), viewer = H("view");
const ai: Actor = { id: "ai", kind: "ai_workflow" };
const o = { baseline, now, profile: "approved" as const };
const code = (f: () => unknown): GovernanceErrorCode | "ok" => {
  try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; }
  return "ok";
};
const COMPOSE = "services:\n  web:\n    image: nginx:1.27\n    depends_on: [knowledge-service]\n  knowledge-service:\n    image: kbm/knowledge:1\n    depends_on:\n      - db\n  db:\n    image: postgres:16\n";

type Flow = {
  dir: string; s: BaselineStore; f: ProjectFile; es: EvidenceStore; disc: DiscoveryResult; c: ReviewCandidate;
  artifactId: string; version: string;
};
const dirs: string[] = [];
test.after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

async function runFlow(): Promise<Flow> {
  const dir = mkdtempSync(join(tmpdir(), "sa-e2e-"));
  dirs.push(dir);
  // 1. Project + scope (URD-01). AI workflow có grant architect nhưng là ai_workflow.
  const { store: s, file: f } = createProject({
    id: "PRJ-E2E", name: "KBM E2E", business_domain: "knowledge", scope: { systems: ["KBM"], environments: ["prod"] },
    members: [
      { principal_id: "arch", role: "architect" }, { principal_id: "rev", role: "reviewer" },
      { principal_id: "appr", role: "approver" }, { principal_id: "view", role: "viewer" }, { principal_id: "ai", role: "architect" },
    ],
  }, po, now);
  // 2. Ingest (URD-02).
  mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "src", "compose.yaml"), COMPOSE);
  const es = initEvidence(s.project_id);
  const ing = ingest(s, es, [{ path: join(dir, "src", "compose.yaml") }], arch, { classification: "internal", now });
  // 3. Discovery tạo candidate (URD-03), base là model rỗng v1.
  createVersion(s, emptyModel("M-E2E", "KBM"), arch, now);
  const disc = await runDiscovery(s, es, arch, { now, baseline, config: resolveLlmConfig({}).config });
  // 4. Review: mở candidate, quyết định, SA bổ sung System + contains, validate lại (URD-06/04).
  const c = openCandidate(s, disc.candidate, arch, now);
  for (const p of c.proposed_changes) decide(s, c, { kind: "proposed_change", id: p.id }, "accept", rev, now);
  const add = (ch: Omit<ArchitectureChange, "assertion_ids" | "evidence_ids" | "rationale" | "operation">) =>
    addChange(s, c, { ...ch, operation: "create", assertion_ids: [], evidence_ids: [], rationale: "SA bổ sung owner" } as ArchitectureChange, arch, now);
  add({ id: "PC-SYS", target: { type: "System", id: "SYS-KBM" }, after: { id: "SYS-KBM", name: "KBM", type: "internal", category: "business", status: "active" } });
  const owned = c.proposed_changes.filter((p) => "type" in p.target && ["Service", "DataStore"].includes(p.target.type)).map((p) => p.target);
  owned.forEach((t, i) => add({ id: `PC-C${i}`, target: { id: `REL-C${i}` }, after: { id: `REL-C${i}`, type: "contains", source: { type: "System", id: "SYS-KBM" }, target: t } }));
  for (const p of c.proposed_changes.filter((x) => x.status !== "accepted")) decide(s, c, { kind: "proposed_change", id: p.id }, "accept", rev, now);
  createChangeSet(s, c, "CS-E2E", c.proposed_changes.map((p) => p.id), arch, o);
  const val = revalidate(s, c, arch, o);
  assert.deepEqual(val.report.findings.filter((x) => x.severity === "ERROR").map((x) => x.rule_id), []);
  // 5. View sinh từ model candidate (URD-05).
  const cm = candidateModel(s, c).model;
  const views = generateViews(buildCtx(cm, baseline.catalogue)).map((g) => toArtifact(cm, g, { baseline, now }));
  assert.ok(views.length >= 4 && views.every((v) => v.sync_status === "synchronized"), views.map((v) => `${v.id}:${v.sync_status}`).join(","));
  // 6. Gửi ChangeSet, review, approve, publish (URD-06/07).
  const r = markReady(s, c, "CS-E2E", arch, { ...o, acknowledge: true });
  reviewChangeSet(s, "CS-E2E", "approve", rev, now);
  recordApproval(s, r.version.version, "accept", appr, now);
  publish(s, r.version.version, appr, { baseline, now });
  // Lưu như CLI để trace đọc từ thư mục store.
  saveStore(dir, s); saveEvidence(dir, es); saveRun(dir, disc.run); saveCandidate(dir, c); saveProject(dir, s, f);
  return { dir, s, f, es, disc, c, artifactId: ing.artifacts[0].id, version: r.version.version };
}

test("DoD: project → ingest → discovery → sửa + validate → view → review + ChangeSet → approve + publish", async () => {
  const x = await runFlow();
  const v = currentApproved(x.s)!;
  assert.equal(v.version, x.version);
  assert.equal(v.change_set_id, "CS-E2E");
  const m = versionModel(x.s, x.version);
  assert.equal(m.metadata.lifecycle, "approved");
  assert.ok(m.entities.systems.some((e) => e.id === "SYS-KBM"));
  assert.ok(m.entities.services.some((e) => e.id === "SVC-WEB"));
  assert.equal(x.s.change_sets.find((cs) => cs.id === "CS-E2E")!.status, "applied");
  // Store đọc lại từ đĩa ra cùng baseline.
  assert.equal(currentApproved(loadStore(x.dir))!.model_checksum, v.model_checksum);
  const acts = new Set(x.s.audit.map((a) => a.action));
  for (const a of ["project.create", "review.decide", "review.ready", "baseline.publish"]) assert.ok(acts.has(a), a);
});

test("trace(source artifact): đi đủ chuỗi tới baseline đã publish", async () => {
  const x = await runFlow();
  const t = trace(loadTraceSources(x.dir), x.artifactId, arch, now);
  const k = new Set(t.downstream.map((n) => n.kind));
  for (const want of ["EvidenceFragment", "DiscoveryAssertion", "ProposedModelChange", "ReviewItemDecision", "ChangeSet",
    "ArchitectureBaselineVersion", "ApprovalRecord", "BaselineLink"] as const) assert.ok(k.has(want), want);
  assert.ok(t.downstream.some((n) => n.kind === "ArchitectureBaselineVersion" && n.id === x.version && n.status === "approved"));
});

test("trace(baseline version) và trace(model element) ngược về nguồn", async () => {
  const x = await runFlow();
  const src = loadTraceSources(x.dir);
  const up = (id: string) => new Set(trace(src, id, arch, now).upstream.map((n) => n.kind));
  const fromVersion = up(x.version);
  for (const want of ["ChangeSet", "ProposedModelChange", "DiscoveryAssertion", "EvidenceFragment", "SourceArtifact"] as const) assert.ok(fromVersion.has(want), want);
  const el = trace(src, "SVC-WEB", arch, now);
  assert.ok(new Set(el.upstream.map((n) => n.kind)).has("SourceArtifact"));
  assert.ok(el.downstream.some((n) => n.kind === "BaselineLink"));
  assert.ok(chainKinds(el).has("ModelElement"));
  assert.ok(src.store.audit.some((a) => a.action === "trace.read"));
});

test("trace: cần model.read; viewer không thấy chi tiết nguồn; id lạ → not_found", async () => {
  const x = await runFlow();
  const src = loadTraceSources(x.dir);
  assert.equal(code(() => trace(src, x.version, H("ai-ngoai"), now)), "forbidden");
  assert.equal(code(() => trace(src, "KHONG-CO", arch, now)), "not_found");
  const t = trace(src, x.version, viewer, now);
  const srcNodes = t.nodes.filter((n) => n.kind === "SourceArtifact" || n.kind === "EvidenceFragment");
  assert.ok(srcNodes.length > 0);
  assert.ok(srcNodes.every((n) => n.withheld && !n.label && !n.detail));
  assert.ok(!JSON.stringify(trace(src, x.artifactId, arch, now)).includes("excerpt"));
});

test("baseline không đổi được khi không có thẩm quyền", async () => {
  const x = await runFlow();
  const s = x.s;
  const before = JSON.stringify(currentApproved(s));
  // AI workflow không review, approve, publish dù có grant.
  const n = createVersion(s, versionModel(s, x.version), arch, now);
  assert.equal(code(() => recordApproval(s, n.version, "accept", ai, now)), "not_human");
  assert.equal(code(() => publish(s, n.version, ai, { baseline, now })), "not_human");
  assert.equal(code(() => decide(s, x.c, { kind: "proposed_change", id: x.c.proposed_changes[0].id }, "accept", ai, now)), "not_human");
  // Viewer/reviewer không sửa model, không publish; architect không tự approve/publish.
  assert.equal(code(() => createVersion(s, emptyModel("M", "M"), viewer, now)), "forbidden");
  assert.equal(code(() => publish(s, n.version, rev, { baseline, now })), "forbidden");
  assert.equal(code(() => recordApproval(s, n.version, "accept", arch, now)), "forbidden");
  assert.equal(code(() => publish(s, n.version, arch, { baseline, now })), "forbidden");
  // Version draft chưa qua review không publish được, kể cả với approver.
  assert.equal(code(() => publish(s, n.version, appr, { baseline, now })), "gate_failed");
  assert.equal(JSON.stringify(currentApproved(s)), before);
  // Snapshot approved trên đĩa là bất biến; audit không sửa được.
  const disk = loadStore(x.dir);
  disk.models[x.version].metadata.name = "sửa lén";
  assert.equal(code(() => saveStore(x.dir, disk)), "invalid_state");
  const disk2 = loadStore(x.dir);
  disk2.audit[0].rationale = "sửa lén";
  assert.equal(code(() => saveStore(x.dir, disk2)), "invalid_state");
});

test("mỗi lifecycle có trạng thái riêng: project, ingestion, assertion, proposed change, model, baseline, view", async () => {
  const x = await runFlow();
  assert.equal(x.f.project.status, "active");
  assert.equal(x.es.jobs[0].status, "completed");
  assert.equal(x.disc.run.status, "completed");
  assert.ok(x.c.assertions.every((a) => ["proposed", "accepted", "rejected", "needs_clarification"].includes(a.status)));
  assert.ok(x.c.proposed_changes.every((p) => x.s.proposal_status[p.id] === "applied"));
  assert.equal(x.c.status, "ready_for_review");
  // v1 (model rỗng) là draft chưa từng được duyệt nên giữ draft; v2 là baseline approved.
  assert.deepEqual(x.s.versions.map((v) => v.status), ["draft", "approved"]);
  // Đổi một lifecycle không kéo theo lifecycle khác.
  setStatus(x.s, x.f, "on-hold", po, now, "tạm dừng");
  assert.equal(x.f.project.status, "on-hold");
  assert.equal(currentApproved(x.s)!.version, x.version);
  assert.equal(x.es.jobs[0].status, "completed");
  const m = versionModel(x.s, x.version);
  const views = generateViews(buildCtx(m, baseline.catalogue)).map((g) => toArtifact(m, g, { baseline, profile: "approved", now }));
  assert.ok(views.every((v) => v.sync_status === "synchronized" && v.model_version === m.model_version));
});

test("sa-trace CLI: exit 0 khi có quyền, 1 khi không có quyền hoặc id lạ, 2 khi thiếu tham số", async () => {
  const { spawnSync } = await import("node:child_process");
  const x = await runFlow();
  const run = (...a: string[]) => spawnSync(process.execPath, ["--import", "tsx", "src/trace-cli.ts", ...a], { encoding: "utf8" });
  const ok = run("--store", x.dir, "--id", x.version, "--actor", "arch", "--json");
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok((JSON.parse(ok.stdout) as { upstream: { kind: string }[] }).upstream.some((n) => n.kind === "SourceArtifact"));
  assert.ok(loadStore(x.dir).audit.some((a) => a.action === "trace.read"));
  assert.equal(run("--store", x.dir, "--id", x.version, "--actor", "nguoi-la").status, 1);
  assert.equal(run("--store", x.dir, "--id", "KHONG-CO", "--actor", "arch").status, 1);
  assert.equal(run("--store", x.dir, "--actor", "arch").status, 2);
});
