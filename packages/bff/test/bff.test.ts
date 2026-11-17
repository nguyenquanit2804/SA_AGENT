import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { NotFoundError } from "../src/domain/errors.js";
import { isRepoUrl, parseRepoUrl, type GitClient, type RepoRef } from "../src/repositories/git-client.js";
import { FsSourceRepository } from "../src/repositories/source-repository.js";
import { diffText, ruleFamily, severity } from "../src/mappers/ui-mapper.js";

// Copy only the seed model of the real workspace, not change sets or docs left by local runs.
const seedOnly = (src: string) => !/[\\/]workspaces[\\/]napas[\\/](changes|evidence|docs|decisions|baselines|governance\.yaml|audit\.jsonl|project\.yaml)([\\/]|$)/.test(src);
const repo = resolve(__dirname, "../../..");
const ORIGIN = "http://localhost:5173";

let tmp: string;
let base: string;
let close: () => Promise<void>;
const errors: unknown[] = [];

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "archi-bff-"));
  cpSync(join(repo, "workspaces/napas"), join(tmp, "workspaces/napas"), { recursive: true, filter: seedOnly });
  cpSync(join(repo, "fixtures/sources/shop-api"), join(tmp, "sources/shop-api"), { recursive: true });
  cpSync(join(repo, "fixtures/sources/shop-api"), join(tmp, "outside/shop-api"), { recursive: true });
  const { server } = createApp({
    workspacesDir: join(tmp, "workspaces"),
    sourceRoots: [join(tmp, "sources")],
    corsOrigins: [ORIGIN],
    cwd: tmp,
    now: () => new Date("2026-11-03T08:00:00Z"),
    logError: (e) => errors.push(e),
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = () => new Promise((done) => server.close(() => done()));
});

afterAll(async () => {
  await close();
  rmSync(tmp, { recursive: true, force: true });
});

async function call(method: "GET" | "POST", path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(base + path, {
    method,
    headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, json: (await res.json()) as any };
}

describe("BFF HTTP API", () => {
  it("lists workspaces and loads the model", async () => {
    expect((await call("GET", "/health")).json).toEqual({ status: "ok" });
    const list = await call("GET", "/workspaces");
    expect(list.json).toEqual([{ id: "napas", name: expect.any(String), lifecycle: "draft" }]);

    const model = await call("GET", "/workspaces/napas/model");
    expect(model.status).toBe(200);
    expect(model.json.id).toBe("napas-interbank-transfer");
    expect(model.json.counts.systems).toBe(4);
    expect(model.json.fingerprint).toMatch(/^[0-9a-f]+$/);
  });

  it("validates with a profile and maps severities for the UI", async () => {
    const draft = await call("POST", "/workspaces/napas/validate", {});
    expect(draft.json.profile).toBe("draft");
    const review = await call("POST", "/workspaces/napas/validate", { profile: "review" });
    expect(review.status).toBe(200);
    for (const f of review.json.findings) {
      expect(["ERROR", "WARN", "INFO"]).toContain(f.sev);
      expect(f.status).toBe("open");
    }
    const bad = await call("POST", "/workspaces/napas/validate", { profile: "final" });
    expect(bad.status).toBe(400);
    expect(bad.json.error.code).toBe("BAD_REQUEST");
  });

  it("projects views and rejects unknown ones", async () => {
    const v01 = await call("GET", "/workspaces/napas/views/V01");
    expect(v01.status).toBe(200);
    expect(v01.json.diagrams[0].mermaid).toContain("flowchart");
    expect((await call("GET", "/workspaces/napas/views/V99")).status).toBe(400);
    expect((await call("GET", "/workspaces/napas/views/V01?flow=x")).status).toBe(400);
  });

  it("rejects bad workspace ids, unknown workspaces and wrong methods", async () => {
    expect((await call("GET", "/workspaces/..%2Fetc/model")).status).toBe(400);
    expect((await call("GET", "/workspaces/nope/model")).status).toBe(404);
    expect((await call("GET", "/workspaces/napas/validate")).status).toBe(405);
    expect((await call("GET", "/nothing")).status).toBe(404);
    const noType = await fetch(`${base}/workspaces/napas/validate`, { method: "POST", body: "{}" });
    expect(noType.status).toBe(415);
  });

  it("applies CORS only for configured origins", async () => {
    const ok = await call("GET", "/workspaces", undefined, { Origin: ORIGIN });
    expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const denied = await call("GET", "/workspaces", undefined, { Origin: "https://evil.example" });
    expect(denied.status).toBe(403);
    const preflight = await fetch(`${base}/workspaces/napas/validate`, { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-methods")).toContain("POST");
  });

  it("runs the discover → check → apply → stale docs loop", async () => {
    const before = await call("GET", "/workspaces/napas/docs/status");
    expect(before.json.generated).toBe(false);
    const gen = await call("POST", "/workspaces/napas/docs/generate", {});
    expect(gen.status).toBe(200);
    expect(gen.json.written.every((p: string) => p.startsWith("docs/"))).toBe(true);
    expect((await call("GET", "/workspaces/napas/docs/status")).json.upToDate).toBe(true);

    const disc = await call("POST", "/workspaces/napas/discover", { sources: ["shop-api"], changeSetId: "CS-TEST-1" });
    expect(disc.status).toBe(201);
    expect(disc.json.changeSet.id).toBe("CS-TEST-1");
    expect(disc.json.changeSet.changes.length).toBeGreaterThan(0);
    expect(disc.json.changeSet.changes.every((c: any) => c.op === "ADD")).toBe(true);
    expect(JSON.stringify(disc.json)).not.toContain(tmp);

    const again = await call("POST", "/workspaces/napas/discover", { sources: ["shop-api"], changeSetId: "CS-TEST-1" });
    expect(again.status).toBe(409);

    const list = await call("GET", "/workspaces/napas/changesets");
    expect(list.json).toEqual([expect.objectContaining({ id: "CS-TEST-1", status: "proposed" })]);

    const check = await call("POST", "/workspaces/napas/changesets/CS-TEST-1/check", {});
    expect(check.status).toBe(200);
    expect(check.json.report.passed).toBe(true);

    // Not approved yet: apply is refused and nothing is written.
    const early = await call("POST", "/workspaces/napas/changesets/CS-TEST-1/apply", {});
    expect(early.json.applied).toBe(false);
    expect(early.json.report.findings.some((f: any) => f.rule === "CHG-APPROVAL")).toBe(true);

    const cs = "/workspaces/napas/changesets/CS-TEST-1/review";
    expect((await call("GET", "/workspaces/napas/governance")).json).toEqual({ configured: false, rbac: false, approvers: [], members: [], authenticated: false });
    const noGov = await call("POST", cs, { action: "approve", actor: "sa.lead", rationale: "x" });
    expect(noGov.status).toBe(403);
    expect(noGov.json.error.details.code).toBe("NO_GOVERNANCE");
    writeFileSync(join(tmp, "workspaces/napas/governance.yaml"), "approvers: [sa.lead]\n");

    const submit = await call("POST", cs, { action: "submit", actor: "archi:discover" });
    expect(submit.status).toBe(200);
    expect(submit.json.changeSet.status).toBe("in_review");
    expect((await call("POST", cs, { action: "approve", actor: "ai:bot", rationale: "x" })).status).toBe(403);
    expect((await call("POST", cs, { action: "approve", actor: "sa.other", rationale: "x" })).status).toBe(403);
    expect((await call("POST", cs, { action: "approve", actor: "sa.lead" })).status).toBe(400);
    expect((await call("POST", cs, { action: "approve", actor: "bad actor!", rationale: "x" })).status).toBe(400);
    const approve = await call("POST", cs, { action: "approve", actor: "sa.lead", rationale: "Đã đối chiếu với source" });
    expect(approve.status).toBe(200);
    expect(approve.json.review).toMatchObject({ id: "REV-2", action: "approve", actor: "sa.lead" });
    expect(approve.json.changeSet).toMatchObject({ status: "approved", approvedBy: "sa.lead", approvalValid: true });
    expect(approve.json.report.passed).toBe(true);
    expect((await call("POST", cs, { action: "submit", actor: "sa.lead" })).status).toBe(409);

    const apply = await call("POST", "/workspaces/napas/changesets/CS-TEST-1/apply", { actor: "sa.lead" });
    expect(apply.json.applied).toBe(true);
    expect(apply.json.changeSet.status).toBe("applied");
    expect(apply.json.written.some((p: string) => p.startsWith("model/"))).toBe(true);
    expect(readFileSync(join(tmp, "workspaces/napas/changes/CS-TEST-1.yaml"), "utf8")).toContain("status: applied");

    const reapply = await call("POST", "/workspaces/napas/changesets/CS-TEST-1/apply", {});
    expect(reapply.json.applied).toBe(false);

    const after = await call("GET", "/workspaces/napas/docs/status");
    expect(after.json.upToDate).toBe(false);
    expect(after.json.deliverables.some((d: any) => d.state === "stale")).toBe(true);
    expect(errors).toEqual([]);
  });

  it("refuses to publish a baseline the approved profile rejects, and keeps a hash-chained audit log", async () => {
    // Runs after the loop test, so governance.yaml and audit entries exist.
    expect((await call("GET", "/workspaces/napas/baselines")).json).toEqual([]);
    expect((await call("POST", "/workspaces/napas/baselines", { actor: "ai:bot", rationale: "x" })).status).toBe(403);
    expect((await call("POST", "/workspaces/napas/baselines", { actor: "sa.lead", rationale: "" })).status).toBe(400);
    const pub = await call("POST", "/workspaces/napas/baselines", { actor: "sa.lead", rationale: "Baseline NAPAS đầu tiên" });
    expect(pub.status).toBe(422);
    expect(pub.json.error.details.code).toBe("CHECK_FAILED");
    expect(pub.json.error.details.validation.counts.ERROR).toBeGreaterThan(0);
    expect(existsSync(join(tmp, "workspaces/napas/baselines"))).toBe(false);
    expect((await call("GET", "/workspaces/napas/baselines/1/verify")).status).toBe(404);

    const audit = await call("GET", "/workspaces/napas/audit");
    expect(audit.status).toBe(200);
    expect(audit.json.intact).toBe(true);
    expect(audit.json.entries.map((e: any) => e.action)).toEqual(["changeset.submit", "changeset.approve", "changeset.apply"]);
    expect(JSON.stringify(audit.json)).not.toContain(tmp);
    expect(errors).toEqual([]);
  });

  it("publishes an immutable baseline once, verifies it and refuses an unchanged republish", async () => {
    // A synthetic workspace that passes the approved profile (not NAPAS).
    mkdirSync(join(tmp, "workspaces/synthetic/model"), { recursive: true });
    cpSync(join(repo, "fixtures/models/complete.yaml"), join(tmp, "workspaces/synthetic/model/model.yaml"));
    writeFileSync(join(tmp, "workspaces/synthetic/governance.yaml"), "approvers: [sa.lead]\n");

    const pub = await call("POST", "/workspaces/synthetic/baselines", { actor: "sa.lead", rationale: "Baseline đầu tiên" });
    expect(pub.status).toBe(201);
    expect(pub.json.baseline).toMatchObject({ version: 1, approvedBy: "sa.lead", validation: { profile: "approved", errors: 0 } });
    expect(JSON.stringify(pub.json)).not.toContain(tmp);

    const again = await call("POST", "/workspaces/synthetic/baselines", { actor: "sa.lead", rationale: "lại" });
    expect(again.status).toBe(409);
    expect((await call("GET", "/workspaces/synthetic/baselines")).json).toHaveLength(1);
    expect((await call("GET", "/workspaces/synthetic/baselines/1/verify")).json).toEqual({ version: 1, intact: true, matchesCurrent: true, problems: [] });
    expect((await call("GET", "/workspaces/synthetic/baselines/x/verify")).status).toBe(400);

    // Diff: identical right after publish, then one changed entity after a hand edit of the model.
    const same = await call("GET", "/workspaces/synthetic/diff");
    expect(same.json).toMatchObject({ baseline: 1, identical: true, elements: [] });
    const modelFile = join(tmp, "workspaces/synthetic/model/model.yaml");
    const original = readFileSync(modelFile, "utf8");
    writeFileSync(modelFile, original.replace("name: Place order }", "name: Place an order }"));
    const changed = await call("GET", "/workspaces/synthetic/diff?baseline=1");
    expect(changed.json.identical).toBe(false);
    expect(changed.json.elements).toEqual([
      { key: "CAP-A", kind: "entity", type: "ServiceCapability", name: "Place an order", status: "changed", fields: [{ field: "name", before: "Place order", after: "Place an order" }] },
    ]);
    expect((await call("GET", "/workspaces/synthetic/diff?baseline=9")).status).toBe(404);
    writeFileSync(modelFile, original);

    const file = join(tmp, "workspaces/synthetic/baselines/1.json");
    const stored = JSON.parse(readFileSync(file, "utf8"));
    stored.model.metadata.name += " (sửa tay)";
    writeFileSync(file, JSON.stringify(stored, null, 2));
    expect((await call("GET", "/workspaces/synthetic/baselines/1/verify")).json.intact).toBe(false);

    const audit = await call("GET", "/workspaces/synthetic/audit");
    expect(audit.json.entries.map((e: any) => e.action)).toEqual(["baseline.publish"]);
    expect(errors).toEqual([]);
  });

  it("records per-change verdicts: a rejected change stays in the file but is not applied", async () => {
    cpSync(join(repo, "workspaces/napas"), join(tmp, "workspaces/items"), { recursive: true, filter: seedOnly });
    writeFileSync(join(tmp, "workspaces/items/governance.yaml"), "approvers: [sa.lead]\n");
    const disc = await call("POST", "/workspaces/items/discover", { sources: ["shop-api"], changeSetId: "CS-ITEMS" });
    expect(disc.status).toBe(201);
    const changes = disc.json.changeSet.changes as any[];
    expect(changes.every((c) => c.item.state === "pending")).toBe(true);
    // A relationship is safe to drop: nothing else depends on it.
    const victim = changes.find((c) => c.kind === "relationship") ?? changes.at(-1);
    const items = "/workspaces/items/changesets/CS-ITEMS/items";

    expect((await call("POST", items, { changeId: victim.id, verdict: "reject", actor: "ai:bot", rationale: "x" })).status).toBe(403);
    expect((await call("POST", items, { changeId: victim.id, verdict: "reject", actor: "sa.lead" })).status).toBe(400);
    expect((await call("POST", items, { changeId: "CH-NOPE", verdict: "accept", actor: "sa.lead" })).status).toBeGreaterThanOrEqual(400);

    const clarify = await call("POST", items, { changeId: victim.id, verdict: "clarify", actor: "sa.lead", rationale: "Cần xác nhận" });
    expect(clarify.status).toBe(200);
    expect(clarify.json.previous).toBe("pending");
    const blocked = await call("POST", "/workspaces/items/changesets/CS-ITEMS/check", {});
    expect(blocked.json.report.passed).toBe(false);
    expect(blocked.json.report.findings.some((f: any) => f.rule === "CHG-ITEM")).toBe(true);

    const reject = await call("POST", items, { changeId: victim.id, verdict: "reject", actor: "sa.lead", rationale: "Không thuộc phạm vi" });
    expect(reject.json.previous).toBe("clarify");
    const row = reject.json.changeSet.changes.find((c: any) => c.id === victim.id);
    expect(row.item).toMatchObject({ state: "reject", review: { verdict: "reject", actor: "sa.lead" } });
    expect(reject.json.changeSet.itemReviews).toHaveLength(2);

    const check = await call("POST", "/workspaces/items/changesets/CS-ITEMS/check", {});
    expect(check.json.report.passed).toBe(true);
    expect(check.json.changeSet.changes.find((c: any) => c.id === victim.id).val).toBe("unchecked");

    const review = "/workspaces/items/changesets/CS-ITEMS/review";
    expect((await call("POST", review, { action: "approve", actor: "sa.lead", rationale: "Đã duyệt từng mục" })).status).toBe(200);
    // A verdict after approval is refused (approved is not reviewable per change).
    expect((await call("POST", items, { changeId: changes[0].id, verdict: "accept", actor: "sa.lead" })).status).toBe(409);

    const apply = await call("POST", "/workspaces/items/changesets/CS-ITEMS/apply", { actor: "sa.lead" });
    expect(apply.json.applied).toBe(true);
    const file = readFileSync(join(tmp, "workspaces/items/changes/CS-ITEMS.yaml"), "utf8");
    expect(file).toContain(victim.id);
    expect(file).toContain("verdict: reject");
    const model = await call("GET", "/workspaces/items/model");
    expect(JSON.stringify(model.json.model)).not.toContain(`"${victim.targetId}"`);

    const audit = await call("GET", "/workspaces/items/audit");
    expect(audit.json.entries.map((e: any) => e.action)).toEqual([
      "changeset.item.clarify",
      "changeset.item.reject",
      "changeset.approve",
      "changeset.apply",
    ]);
    expect(errors).toEqual([]);
  });

  it("proposes and accepts an ADR, puts it into the SAD and the next baseline", async () => {
    // Separate synthetic workspace (not NAPAS) that passes the approved profile.
    const w = "/workspaces/adrs";
    mkdirSync(join(tmp, "workspaces/adrs/model"), { recursive: true });
    cpSync(join(repo, "fixtures/models/complete.yaml"), join(tmp, "workspaces/adrs/model/model.yaml"));
    writeFileSync(join(tmp, "workspaces/adrs/governance.yaml"), "approvers: [sa.lead]\n");

    expect((await call("GET", `${w}/decisions`)).json).toEqual({ decisions: [], findings: [] });
    const draft = {
      title: "Dùng REST cho Orders API",
      context: "Cần giao diện đồng bộ.",
      decision: "Expose Orders API qua REST.",
      rationale: ["Đội đã quen REST."],
      affected_elements: ["SVC-A"],
    };
    expect((await call("POST", `${w}/decisions`, draft)).status).toBe(400);
    expect((await call("POST", `${w}/decisions`, { ...draft, actor: "ai:bot", status: "accepted" })).status).toBe(400);
    const created = await call("POST", `${w}/decisions`, { ...draft, actor: "skill:design-options" });
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ id: "ADR-001", status: "proposed", valid: true });
    expect((await call("POST", `${w}/decisions`, { ...draft, id: "ADR-001", actor: "sa.a" })).status).toBe(409);

    const decide = (body: unknown) => call("POST", `${w}/decisions/ADR-001/decide`, body);
    expect((await decide({ action: "accept", actor: "ai:bot", rationale: "x" })).status).toBe(403);
    expect((await decide({ action: "accept", actor: "sa.other", rationale: "x" })).status).toBe(403);
    expect((await decide({ action: "accept", actor: "sa.lead" })).status).toBe(400);
    expect((await call("POST", `${w}/decisions/ADR-404/decide`, { action: "accept", actor: "sa.lead", rationale: "x" })).status).toBe(404);
    const ok = await decide({ action: "accept", actor: "sa.lead", rationale: "Đã thống nhất" });
    expect(ok.status).toBe(200);
    expect(ok.json.decision).toMatchObject({ status: "accepted", decisionMaker: "sa.lead", valid: true });
    expect((await decide({ action: "reject", actor: "sa.lead", rationale: "lại" })).status).toBe(409);
    expect((await call("GET", `${w}/decisions/ADR-001`)).json.reviews).toHaveLength(1);

    const gen = await call("POST", `${w}/docs/generate`, {});
    expect(gen.json.written).toContain("docs/ADR.md");
    expect(readFileSync(join(tmp, "workspaces/adrs/docs/SAD.md"), "utf8")).toContain("ADR-001 — Dùng REST cho Orders API");

    const pub = await call("POST", `${w}/baselines`, { actor: "sa.lead", rationale: "v1" });
    expect(pub.status).toBe(201);
    expect(JSON.parse(readFileSync(join(tmp, "workspaces/adrs/baselines/1.json"), "utf8")).record.decision_ids).toEqual(["ADR-001"]);

    // Editing an accepted ADR voids it and marks the SAD stale.
    const file = join(tmp, "workspaces/adrs/decisions/ADR-001.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("qua REST.", "qua GraphQL."));
    const list = await call("GET", `${w}/decisions`);
    expect(list.json.decisions[0].valid).toBe(false);
    expect(list.json.findings.map((f: any) => f.ruleId)).toContain("DEC-APPROVAL");
    const status = await call("GET", `${w}/docs/status`);
    expect(status.json.deliverables.find((d: any) => d.path === "SAD.md").state).toBe("stale");

    const audit = await call("GET", `${w}/audit`);
    expect(audit.json.entries.map((e: any) => e.action)).toEqual(["decision.propose", "decision.accept", "baseline.publish"]);
    expect(JSON.stringify([created.json, ok.json, list.json, audit.json])).not.toContain(tmp);
    expect(errors).toEqual([]);
  });

  it("creates and updates project metadata; a completed project refuses writes", async () => {
    const w = "/workspaces/proj";
    mkdirSync(join(tmp, "workspaces/proj/model"), { recursive: true });
    cpSync(join(repo, "fixtures/models/complete.yaml"), join(tmp, "workspaces/proj/model/model.yaml"));
    writeFileSync(join(tmp, "workspaces/proj/governance.yaml"), "approvers: [sa.lead]\n");

    expect((await call("GET", `${w}/project`)).json).toEqual({ findings: [] });
    const fields = { id: "fixture-complete", name: "Order platform", owner: "sa.lead", scope: { systems: ["SYS-A", "SYS-404"] } };
    expect((await call("POST", `${w}/project`, { ...fields, actor: "ai:bot" })).status).toBe(403);
    expect((await call("POST", `${w}/project`, { ...fields, actor: "sa.lead", unknown: 1 })).status).toBe(400);
    const created = await call("POST", `${w}/project`, { ...fields, actor: "sa.lead" });
    expect(created.status).toBe(201);
    expect(created.json.project).toMatchObject({ id: "fixture-complete", owner: "sa.lead", status: "active", createdBy: "sa.lead" });
    expect(created.json.findings.map((f: any) => f.ruleId)).toEqual(["PRJ-SCOPE"]);
    expect((await call("POST", `${w}/project`, { ...fields, actor: "sa.lead" })).status).toBe(409);

    const update = (body: unknown) => call("POST", `${w}/project/update`, body);
    expect((await update({ actor: "sa.other", name: "x" })).status).toBe(403);
    expect((await update({ actor: "sa.lead", status: "completed" })).status).toBe(400);
    const done = await update({ actor: "sa.lead", status: "completed", rationale: "Đã bàn giao" });
    expect(done.status).toBe(200);
    expect(done.json).toMatchObject({ project: { status: "completed", updatedBy: "sa.lead" }, changed: ["status"] });

    // Completed: reads still work, writes are refused whatever the role.
    expect((await call("GET", `${w}/model`)).status).toBe(200);
    const refused = await call("POST", `${w}/baselines`, { actor: "sa.lead", rationale: "v1" });
    expect(refused.status).toBe(403);
    expect(refused.json.error.message).toContain("completed");

    // The owner may reopen it, and writes are accepted again.
    expect((await update({ actor: "sa.lead", status: "active", rationale: "Có CR mới" })).status).toBe(200);
    expect((await call("POST", `${w}/baselines`, { actor: "sa.lead", rationale: "v1" })).status).toBe(201);

    const audit = await call("GET", `${w}/audit`);
    expect(audit.json.entries.map((e: any) => e.action)).toEqual(["project.create", "project.update", "project.update", "baseline.publish"]);
    expect(JSON.stringify([created.json, done.json, audit.json])).not.toContain(tmp);
    expect(errors).toEqual([]);
  });

  it("confines discovery to the configured source roots", async () => {
    const outside = await call("POST", "/workspaces/napas/discover", { sources: [join(tmp, "outside/shop-api")] });
    expect(outside.status).toBe(403);
    const climb = await call("POST", "/workspaces/napas/discover", { sources: ["../outside/shop-api"] });
    expect([403, 404]).toContain(climb.status);
    expect((await call("POST", "/workspaces/napas/discover", { sources: [] })).status).toBe(400);
    expect((await call("GET", "/workspaces/napas/changesets/CS-NONE")).status).toBe(404);
  });
});

describe("open sources: any folder or Git repository", () => {
  let dir: string;
  let api: string;
  let stop: () => Promise<void>;
  const clones: { repo: RepoRef; dest: string }[] = [];
  // Stands in for git: "clones" the fixture so the test needs no network.
  const git: GitClient = {
    async clone(repo, dest) {
      clones.push({ repo, dest });
      if (repo.label.endsWith("/missing")) throw new NotFoundError(`Không clone được ${repo.label}`);
      cpSync(join(repo_, "fixtures/sources/shop-api"), dest, { recursive: true });
    },
  };
  const repo_ = repo;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "archi-open-"));
    cpSync(join(repo, "workspaces/napas"), join(dir, "workspaces/napas"), { recursive: true, filter: seedOnly });
    cpSync(join(repo, "fixtures/sources/shop-api"), join(dir, "elsewhere/shop-api"), { recursive: true });
    const sources = new FsSourceRepository({ cwd: join(dir, "workspaces"), git, cloneDir: dir });
    const { server } = createApp(
      { workspacesDir: join(dir, "workspaces"), sourceRoots: [], corsOrigins: [], logError: (e) => errors.push(e) },
      { sources },
    );
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    stop = () => new Promise((done) => server.close(() => done()));
  });

  afterAll(async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  });

  const discover = async (sources: string[], changeSetId?: string) => {
    const res = await fetch(`${api}/workspaces/napas/discover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sources, changeSetId }),
    });
    return { status: res.status, json: (await res.json()) as any };
  };

  it("scans any absolute folder without ARCHI_SOURCE_ROOTS, naming it by folder only", async () => {
    const res = await discover([join(dir, "elsewhere/shop-api")], "CS-OPEN-1");
    expect(res.status).toBe(201);
    const text = JSON.stringify(res.json);
    expect(text).not.toContain(dir);
    expect(text).not.toContain(dir.replace(/\\/g, "/"));
    expect(text).toContain("shop-api/");
    expect((await discover([join(dir, "nope")])).status).toBe(404);
  });

  it("clones a repository URL, labels evidence with the URL and removes the clone", async () => {
    const res = await discover(["https://gitlab.example.test/team/shop-api/-/tree/release/1.2"], "CS-REPO-1");
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.json)).toContain("https://gitlab.example.test/team/shop-api/");
    const last = clones.at(-1)!;
    expect(last.repo).toEqual({ cloneUrl: "https://gitlab.example.test/team/shop-api.git", label: "https://gitlab.example.test/team/shop-api", ref: "release/1.2" });
    expect(existsSync(last.dest)).toBe(false);
    expect(readdirSync(dir).filter((n) => n.startsWith("archi-clone-"))).toEqual([]);
  });

  it("rejects unsafe repository URLs before running git", async () => {
    const before = clones.length;
    for (const bad of ["http://github.com/a/b", "file:///etc/repo", "https://user:tok@github.com/a/b", "https://github.com/a", "ext::sh -c x", "https://github.com/a/b?x=1"]) {
      expect((await discover([bad])).status, bad).toBe(isRepoUrl(bad) ? 400 : 404);
    }
    expect(clones.length).toBe(before);
    const fail = await discover(["https://github.com/org/missing"]);
    expect(fail.status).toBe(404);
    expect(fail.json.error.message).toContain("https://github.com/org/missing");
  });
});

describe("repository URL parsing", () => {
  it("accepts GitHub, GitLab and SSH forms", () => {
    expect(parseRepoUrl("https://github.com/org/repo")).toEqual({ cloneUrl: "https://github.com/org/repo.git", label: "https://github.com/org/repo" });
    expect(parseRepoUrl("https://github.com/org/repo.git/")).toEqual({ cloneUrl: "https://github.com/org/repo.git", label: "https://github.com/org/repo" });
    expect(parseRepoUrl("https://github.com/org/repo/tree/main").ref).toBe("main");
    expect(parseRepoUrl("https://gitlab.com/g/sub/repo/-/tree/develop")).toMatchObject({ label: "https://gitlab.com/g/sub/repo", ref: "develop" });
    expect(parseRepoUrl("git@github.com:org/repo.git")).toEqual({ cloneUrl: "git@github.com:org/repo.git", label: "github.com/org/repo" });
    expect(parseRepoUrl("ssh://git@gitlab.com/g/repo.git")).toEqual({ cloneUrl: "ssh://git@gitlab.com/g/repo", label: "gitlab.com/g/repo" });
    expect(isRepoUrl("C:\\src\\app")).toBe(false);
    expect(isRepoUrl("/srv/app")).toBe(false);
  });

  it("rejects option-like segments and refs", () => {
    expect(() => parseRepoUrl("https://github.com/-u/repo")).toThrow();
    expect(() => parseRepoUrl("https://github.com/org/repo/tree/--upload-pack=x")).toThrow();
    expect(() => parseRepoUrl("https://github.com/org/repo/tree/a..b")).toThrow();
  });
});

describe("static UI and host guard", () => {
  let web: string;
  let root: string;
  let stop: () => Promise<void>;

  beforeAll(async () => {
    web = mkdtempSync(join(tmpdir(), "archi-web-"));
    mkdirSync(join(web, "dist"));
    writeFileSync(join(web, "dist/index.html"), "<!doctype html><title>t</title>");
    writeFileSync(join(web, "dist/app.js"), "export {};");
    writeFileSync(join(web, "secret.txt"), "outside");
    const { server } = createApp({
      workspacesDir: join(web, "none"),
      sourceRoots: [],
      corsOrigins: [],
      webDir: join(web, "dist"),
      logError: () => {},
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    stop = () => new Promise((done) => server.close(() => done()));
  });

  afterAll(async () => {
    await stop();
    rmSync(web, { recursive: true, force: true });
  });

  it("serves index.html with a CSP and JS with its type", async () => {
    const page = await fetch(`${root}/`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(page.headers.get("content-security-policy")).toContain("default-src 'self'");
    const js = await fetch(`${root}/app.js`);
    expect(js.headers.get("content-type")).toContain("text/javascript");
  });

  it("does not leave the web directory", async () => {
    expect((await fetch(`${root}/..%2fsecret.txt`)).status).toBe(404);
    expect((await fetch(`${root}/%2e%2e/secret.txt`)).status).toBe(404);
    expect((await fetch(`${root}/missing.js`)).status).toBe(404);
  });

  it("rejects foreign Host headers and allows same-origin POSTs", async () => {
    const { request } = await import("node:http");
    const status = await new Promise<number>((done, fail) => {
      const req = request(`${root}/api/health`, { headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        done(res.statusCode ?? 0);
      });
      req.on("error", fail);
      req.end();
    });
    expect(status).toBe(403);

    const same = await fetch(`${root}/api/workspaces/x/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: root },
      body: "{}",
    });
    expect(same.status).not.toBe(403);
  });
});

describe("UI mapper", () => {
  it("maps engine severities and rule families", () => {
    expect(severity("WARNING")).toBe("WARN");
    expect(severity("ERROR")).toBe("ERROR");
    expect(ruleFamily("MOD-REF-002")).toBe("MOD-REF");
    expect(ruleFamily("CHG-CONFLICT")).toBe("CHG-CONFLICT");
  });

  it("renders a field-level diff", () => {
    expect(diffText({ id: "A", name: "x" }, { id: "A", name: "y", owner: "t" })).toBe(
      ["- name: x", "+ name: y", "+ owner: t"].join("\n"),
    );
    expect(diffText(undefined, { id: "A" })).toBe("+ id: A");
  });
});
