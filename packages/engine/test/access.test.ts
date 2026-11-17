import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  accessProblem,
  approverIds,
  assertMayReview,
  GovernanceError,
  governanceProblems,
  isApprover,
  loadGovernance,
  ModelLoadError,
  permissionsOf,
  rbacEnabled,
  rolesOf,
  type ChangeSet,
  type Governance,
} from "@sa-agent/engine";

const LEGACY: Governance = { approvers: ["sa.lead"], allow_self_approval: false };
const RBAC: Governance = {
  approvers: [],
  allow_self_approval: false,
  members: [
    { id: "an.sa", roles: ["architect"] },
    { id: "binh.approver", roles: ["approver"] },
    { id: "chi.steward", roles: ["model_steward"] },
    { id: "dung.viewer", roles: ["viewer"] },
    { id: "em.old", roles: ["approver"], expires_at: "2020-01-01" },
    { id: "skill:req-analyze", roles: ["viewer"] },
  ],
};
const NOW = new Date("2026-11-14T00:00:00Z");

describe("role-based access", () => {
  it("legacy governance (no members) keeps the old behaviour", () => {
    expect(rbacEnabled(LEGACY)).toBe(false);
    expect(permissionsOf(LEGACY, "anyone")).toContain("model.edit");
    expect(permissionsOf(LEGACY, "anyone")).not.toContain("baseline.publish");
    expect(permissionsOf(LEGACY, "sa.lead")).toContain("baseline.publish");
    expect(accessProblem(LEGACY, undefined, "model.edit")).toBeUndefined();
    expect(accessProblem(undefined, "x", "change.propose")).toBeUndefined();
  });

  it("members turn on deny-by-default with role permissions", () => {
    expect(rbacEnabled(RBAC)).toBe(true);
    expect(permissionsOf(RBAC, "an.sa", NOW)).toEqual(expect.arrayContaining(["model.edit", "change.propose", "source.ingest"]));
    expect(permissionsOf(RBAC, "an.sa", NOW)).not.toContain("baseline.approve");
    expect(permissionsOf(RBAC, "chi.steward", NOW)).not.toContain("baseline.publish");
    expect(permissionsOf(RBAC, "dung.viewer", NOW)).toEqual(["model.read"]);
    expect(permissionsOf(RBAC, "stranger", NOW)).toEqual([]);
    expect(accessProblem(RBAC, "stranger", "model.read", NOW)).toMatch(/không có trong members/);
    expect(accessProblem(RBAC, undefined, "model.read", NOW)).toMatch(/Cần xác định/);
    expect(accessProblem(RBAC, "dung.viewer", "model.edit", NOW)).toMatch(/không có quyền model.edit/);
  });

  it("expired grants give nothing", () => {
    expect(rolesOf(RBAC, "em.old", NOW)).toEqual([]);
    expect(isApprover(RBAC, "em.old", NOW)).toBe(false);
    expect(isApprover(RBAC, "em.old", new Date("2019-12-31T12:00:00Z"))).toBe(true);
    expect(approverIds(RBAC, NOW)).toEqual(["binh.approver"]);
  });

  it("tools and AI never get more than propose, even when listed", () => {
    expect(permissionsOf(RBAC, "skill:req-analyze", NOW)).toEqual(["source.read", "model.read", "model.validate", "change.propose"]);
    expect(permissionsOf(RBAC, "skill:unlisted", NOW)).toEqual([]);
    const tooMuch: Governance = { ...RBAC, members: [{ id: "ai:x", roles: ["approver"] }, { id: "p", roles: ["approver"] }] };
    expect(isApprover(tooMuch, "ai:x", NOW)).toBe(false);
    expect(permissionsOf(LEGACY, "agent:discover")).toEqual(["source.read", "model.read", "model.validate", "change.propose"]);
    expect(governanceProblems(tooMuch)).toEqual([expect.stringMatching(/ai:x là công cụ hoặc AI/)]);
  });

  it("an approver must exist; duplicate members are refused", () => {
    expect(governanceProblems({ approvers: [], allow_self_approval: false, members: [{ id: "a", roles: ["architect"] }] })).toEqual([
      expect.stringMatching(/ít nhất một approver/),
    ]);
    expect(governanceProblems({ approvers: ["x"], allow_self_approval: false, members: [{ id: "a", roles: ["viewer"] }, { id: "a", roles: ["viewer"] }] })).toEqual([
      expect.stringMatching(/a khai báo hai lần/),
    ]);
    const dir = mkdtempSync(join(tmpdir(), "archi-access-"));
    const file = join(dir, "governance.yaml");
    writeFileSync(file, "members:\n  - id: a\n    roles: [architect]\n");
    expect(() => loadGovernance(file)).toThrow(ModelLoadError);
    writeFileSync(file, "members:\n  - id: a\n    roles: [architect]\n  - id: b\n    roles: [approver]\n");
    expect(approverIds(loadGovernance(file))).toEqual(["b"]);
  });

  it("change-set approval follows member roles", () => {
    const cs = { id: "CS-1", status: "in_review", created_by: "an.sa" } as ChangeSet;
    expect(() => assertMayReview(cs, { action: "approve", actor: "binh.approver", rationale: "ok", governance: RBAC })).not.toThrow();
    expect(() => assertMayReview(cs, { action: "approve", actor: "chi.steward", rationale: "ok", governance: RBAC })).toThrow(GovernanceError);
    expect(() => assertMayReview(cs, { action: "approve", actor: "em.old", rationale: "ok", governance: RBAC })).toThrow(/hết hạn/);
  });
});
