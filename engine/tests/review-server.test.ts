import { request } from "node:http";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { loadBaseline, readYaml } from "../src/load.ts";
import {
  createVersion, initStore, loadStore, publish, recordApproval, saveStore, submitVersion, versionModel,
  type Actor, type ProjectAccessGrant, type ProjectRole,
} from "../src/baseline-ops.ts";
import { loadCandidate, openCandidate, saveCandidate, type CandidatePackage } from "../src/review-ops.ts";
import { api, startServer, type ServerContext } from "../src/review-server.ts";
import type { ArchitectureModel } from "../src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baseline = loadBaseline();
const now = new Date("2026-11-22T00:00:00Z");
const P = "PRJ-R";
const grant = (principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${principal_id}`, project_id: P, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const appr: Actor = { id: "appr", kind: "human" };

// Store trên đĩa: v1 = minimal đã publish, candidate CAND-1 với 1 change đổi tên service.
function setup(): { dir: string; ctx: ServerContext } {
  const dir = mkdtempSync(join(tmpdir(), "sa-review-srv-"));
  const s = initStore(P, [grant("arch", "architect"), grant("rev", "reviewer"), grant("appr", "approver"), grant("ai", "reviewer"), grant("view", "viewer")]);
  createVersion(s, structuredClone(readYaml(resolve(here, "fixtures/minimal.yaml")) as ArchitectureModel), arch, now);
  submitVersion(s, "1", arch, now);
  recordApproval(s, "1", "accept", appr, now);
  publish(s, "1", appr, { baseline, now });
  const svc = versionModel(s, "1").entities.services[0];
  const pkg: CandidatePackage = {
    id: "CAND-1", project_id: P, base_version: "1",
    assertions: [{ id: "AS-1", project_id: P, subject: { type: "Service", id: svc.id }, predicate: "name", proposed_value: "Service A2",
      evidence_ids: ["EV-1"], assessment: "inference", confidence: 0.6, status: "proposed", created_at: now.toISOString() }],
    proposed_changes: [{ id: "PC-SVC", project_id: P, target: { type: "Service", id: svc.id }, operation: "update", before: svc, after: { ...svc, name: "Service A2" },
      assertion_ids: ["AS-1"], evidence_ids: ["EV-1"], rationale: "README", validation_findings: [], status: "proposed", created_by: "ai", created_at: now.toISOString() }],
    artifacts: [{ id: "SA-1", project_id: P, name: "README.md", source_type: "document", ingested_at: now.toISOString(), classification: "internal" }],
    fragments: [{ id: "EV-1", artifact_id: "SA-1", locator: { type: "section", value: "## Services" }, excerpt: "Service A2" }],
  };
  const c = openCandidate(s, pkg, arch, now);
  saveStore(dir, s);
  saveCandidate(dir, c);
  return { dir, ctx: { dir, baseline, now: () => now } };
}
const call = (ctx: ServerContext, actor: string, method: string, url: string, body?: unknown, kind = "human") =>
  api(ctx, { method, url, headers: { "x-actor": actor, "x-actor-kind": kind }, body });

test("UI API: accept → ChangeSet → validate → ready đi đúng engine và ghi xuống đĩa", () => {
  const { dir, ctx } = setup();
  try {
    const items = call(ctx, "view", "GET", "/api/c/CAND-1/items?group=entities").body as { changes: { change: { id: string } }[] };
    assert.deepEqual(items.changes.map((x) => x.change.id), ["PC-SVC"]);
    assert.equal(call(ctx, "rev", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "accept" }).status, 200);
    assert.equal(call(ctx, "arch", "POST", "/api/c/CAND-1/changeset", { id: "CS-1", changes: ["PC-SVC"] }).status, 200);
    // Chưa validate → engine chặn (409).
    assert.equal(call(ctx, "arch", "POST", "/api/c/CAND-1/ready", { change_set: "CS-1", acknowledge: true }).status, 409);
    assert.equal(call(ctx, "arch", "POST", "/api/c/CAND-1/validate", {}).status, 200);
    const r = call(ctx, "arch", "POST", "/api/c/CAND-1/ready", { change_set: "CS-1", acknowledge: true });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((r.body as { change_set: { status: string } }).change_set.status, "in_review");
    // Trạng thái nằm trên đĩa, không ở server.
    assert.equal(loadCandidate(dir, "CAND-1").status, "ready_for_review");
    const s = loadStore(dir);
    assert.equal(s.versions.find((v) => v.status === "approved")!.version, "1");
    assert.ok(s.audit.some((a) => a.action === "review.ready"));
    const views = call(ctx, "view", "GET", "/api/c/CAND-1/views").body as { views: { key: string }[] };
    assert.ok(views.views.some((v) => v.key === "V01"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("UI API: quyền do engine quyết; AI, viewer, approver bị chặn và không ghi gì", () => {
  const { dir, ctx } = setup();
  try {
    const ai = call(ctx, "ai", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "accept" }, "ai_workflow");
    assert.equal(ai.status, 403);
    assert.equal((ai.body as { error: string }).error, "not_human");
    assert.equal(call(ctx, "view", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "accept" }).status, 403);
    assert.equal(call(ctx, "appr", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "accept" }).status, 403);
    assert.equal(call(ctx, "rev", "POST", "/api/c/CAND-1/edit", { item: "PC-SVC", patch: { rationale: "x" } }).status, 403);
    assert.equal(call(ctx, "view", "POST", "/api/c/CAND-1/evidence", { item: "PC-SVC" }).status, 403);
    assert.equal(call(ctx, "nobody", "GET", "/api/candidates").status, 403);
    assert.equal(call(ctx, "rev", "GET", "/api/audit").status, 403);
    assert.equal(loadCandidate(dir, "CAND-1").decisions.length, 0);
    // Tham số sai → 400; reject thiếu rationale → 400 từ engine.
    assert.equal(api(ctx, { method: "GET", url: "/api/candidates", headers: {} }).status, 400);
    assert.equal(call(ctx, "rev", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "maybe" }).status, 400);
    assert.equal(call(ctx, "rev", "POST", "/api/c/CAND-1/decide", { item: "PC-SVC", decision: "reject" }).status, 400);
    assert.equal(call(ctx, "rev", "GET", "/api/c/..%2Fx").status, 400);
    // Session trả đúng quyền để UI khoá nút.
    const sess = call(ctx, "rev", "GET", "/api/session").body as { permissions: string[] };
    assert.ok(sess.permissions.includes("change.review"));
    assert.ok(!sess.permissions.includes("baseline.approve"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("HTTP: chỉ 127.0.0.1, chặn Host lạ và POST không phải JSON, trả trang UI", async () => {
  const { dir, ctx } = setup();
  const srv = startServer(ctx, 0);
  try {
    await new Promise<void>((ok) => srv.on("listening", () => ok()));
    const a = srv.address() as AddressInfo;
    assert.equal(a.address, "127.0.0.1");
    const base = `http://127.0.0.1:${a.port}`;
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<html/i);
    const ok = await fetch(`${base}/api/session`, { headers: { "x-actor": "rev" } });
    assert.equal(ok.status, 200);
    // fetch bỏ qua header Host tự đặt → dùng node:http.
    const evil = await new Promise<number>((ok, no) => {
      request({ host: "127.0.0.1", port: a.port, path: "/api/session", headers: { host: "evil.example", "x-actor": "rev" } }, (r) => { r.resume(); ok(r.statusCode!); }).on("error", no).end();
    });
    assert.equal(evil, 403);
    const form = await fetch(`${base}/api/c/CAND-1/decide`, { method: "POST", headers: { "x-actor": "rev", "content-type": "text/plain" }, body: "{}" });
    assert.equal(form.status, 415);
    const dec = await fetch(`${base}/api/c/CAND-1/decide`, { method: "POST", headers: { "x-actor": "rev", "content-type": "application/json" }, body: JSON.stringify({ item: "PC-SVC", decision: "accept" }) });
    assert.equal(dec.status, 200);
  } finally {
    await new Promise((ok) => srv.close(ok));
    rmSync(dir, { recursive: true, force: true });
  }
});
