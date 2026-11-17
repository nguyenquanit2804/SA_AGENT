// Project metadata: create/update policy, PRJ-* checks, status freeze and audit.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { GovernanceError, checkProject, createProject, loadProject, projectStatusProblem, readAudit, updateProject } from "@sa-agent/engine";

const MODEL = parse(readFileSync(new URL("../../../fixtures/models/complete.yaml", import.meta.url), "utf8"));
const GOV = { approvers: ["sa.lead"], allow_self_approval: false };
const AT = "2026-11-14T09:00:00Z";
const now = () => AT;

function setup() {
  const root = mkdtempSync(join(tmpdir(), "archi-prj-"));
  return { file: join(root, "project.yaml"), audit: join(root, "audit.jsonl") };
}

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof GovernanceError) return e.code;
    throw e;
  }
  return undefined;
};

const base = { id: "fixture-complete", name: "Order platform", owner: "sa.owner" };

describe("project metadata", () => {
  it("creates project.yaml once, refuses tools and AI, audits", () => {
    const { file, audit } = setup();
    expect(codeOf(() => createProject(file, base, { actor: "ai:bot", now }))).toBe("FORBIDDEN");
    expect(codeOf(() => createProject(file, base, { actor: "sa.other", governance: GOV, now }))).toBe("FORBIDDEN");
    const p = createProject(file, { ...base, scope: { systems: ["SYS-A"], applications: [], flows: [], environments: ["prod"], constraints: [] } }, { actor: "sa.owner", governance: GOV, auditFile: audit, now });
    expect(p).toMatchObject({ status: "active", created_by: "sa.owner", created_at: AT });
    expect(loadProject(file)).toEqual(p);
    expect(codeOf(() => createProject(file, base, { actor: "sa.lead", governance: GOV, now }))).toBe("INVALID_STATE");
    expect(readAudit(audit).entries.map((e) => e.action)).toEqual(["project.create"]);
  });

  it("copies objectives and scope from a template; given fields win", () => {
    const { file } = setup();
    const template = { name: "napas-template", project: { ...base, id: "x", objectives: ["Mục tiêu A"], status: "active" as const, business_domain: "Thanh toán", scope: { systems: ["SYS-A"], applications: [], flows: [], environments: [], constraints: ["Không khảo sát thẻ"] } } };
    const p = createProject(file, { ...base, business_domain: "Bán lẻ" }, { actor: "sa.owner", template, now });
    expect(p).toMatchObject({ id: "fixture-complete", template: "napas-template", objectives: ["Mục tiêu A"], business_domain: "Bán lẻ" });
    expect(p.scope.constraints).toEqual(["Không khảo sát thẻ"]);
  });

  it("updates only by owner or approver; status/owner need a rationale; no-op writes nothing", () => {
    const { file, audit } = setup();
    createProject(file, base, { actor: "sa.owner", now });
    const before = readFileSync(file, "utf8");
    expect(codeOf(() => updateProject(file, { name: "X" }, { actor: "sa.other", governance: GOV, now }))).toBe("FORBIDDEN");
    expect(codeOf(() => updateProject(file, { name: "X" }, { actor: "skill:req-analyze", governance: GOV, now }))).toBe("FORBIDDEN");
    expect(updateProject(file, { name: base.name }, { actor: "sa.owner", now }).changed).toEqual([]);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(codeOf(() => updateProject(file, { status: "completed" }, { actor: "sa.owner", now }))).toBe("RATIONALE_REQUIRED");
    expect(codeOf(() => updateProject(file, { owner: "ai:bot" }, { actor: "sa.owner", rationale: "x", now }))).toBe("FORBIDDEN");
    const r = updateProject(file, { status: "completed", objectives: ["Ra SAD"] }, { actor: "sa.lead", governance: GOV, rationale: "Đã bàn giao", auditFile: audit, now });
    expect(r.changed).toEqual(["objectives", "status"]);
    expect(r.project).toMatchObject({ status: "completed", updated_by: "sa.lead" });
    const e = readAudit(audit).entries.at(-1)!;
    expect(e).toMatchObject({ action: "project.update", rationale: "Đã bàn giao" });
    expect(e.details).toMatchObject({ status: { from: "active", to: "completed" } });
    expect(codeOf(() => updateProject(join(file, "..", "none.yaml"), {}, { actor: "sa.owner" }))).toBe("NOT_FOUND");
  });

  it("checks id, owner and scope against the model", () => {
    const ok = loadProjectLike({ ...base, scope: { systems: ["SYS-A"] } });
    expect(checkProject(ok, MODEL)).toEqual([]);
    const bad = loadProjectLike({ ...base, id: "other", owner: "bot:x", scope: { systems: ["SYS-404"], flows: ["FLOW-404"] } });
    const ids = checkProject(bad, MODEL).map((f) => `${f.rule_id}:${f.severity}`);
    expect(ids).toEqual(["PRJ-ID:ERROR", "PRJ-OWNER:ERROR", "PRJ-SCOPE:WARNING", "PRJ-SCOPE:WARNING"]);
  });

  it("freezes writes when completed or archived, keeps reads", () => {
    const p = loadProjectLike({ ...base, status: "archived" });
    expect(projectStatusProblem(p, "change.propose")).toMatch(/archived/);
    expect(projectStatusProblem(p, "baseline.publish")).toBeDefined();
    expect(projectStatusProblem(p, "model.read")).toBeUndefined();
    expect(projectStatusProblem(loadProjectLike({ ...base, status: "on-hold" }), "change.propose")).toBeUndefined();
    expect(projectStatusProblem(undefined, "change.propose")).toBeUndefined();
  });
});

function loadProjectLike(raw: Record<string, unknown>) {
  const { file } = setup();
  writeFileSync(file, JSON.stringify(raw));
  return loadProject(file)!;
}
