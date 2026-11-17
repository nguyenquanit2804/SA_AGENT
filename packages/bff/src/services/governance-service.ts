// Baselines, approvers and the audit trail of a workspace. Policy (who may publish, what must
// validate, immutability) is enforced by the engine; this layer only sequences the calls.
import {
  accessProblem,
  grantActive,
  permissionsOf,
  projectStatusProblem,
  rbacEnabled,
  rolesOf,
  type AuditReport,
  type BaselineRecord,
  type BaselineVerification,
  type Permission,
  type Role,
  type ValidationResult,
} from "@sa-agent/engine";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export type AccessSummary = {
  configured: boolean;
  rbac: boolean;
  approvers: string[];
  members: { id: string; roles: Role[]; expiresAt?: string; active: boolean }[];
  me?: { actor: string; roles: Role[]; permissions: Permission[] };
};

export class GovernanceService {
  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  approvers(ws: string): string[] {
    return this.workspaces.approvers(ws);
  }

  /** Who holds which roles, and what the caller may do. */
  access(ws: string, actor?: string): AccessSummary {
    const gov = this.workspaces.governance(ws);
    const now = this.now();
    return {
      configured: gov !== undefined,
      rbac: rbacEnabled(gov),
      approvers: this.workspaces.approvers(ws),
      members: (gov?.members ?? []).map((m) => ({
        id: m.id,
        roles: m.roles,
        ...(m.expires_at ? { expiresAt: m.expires_at } : {}),
        active: grantActive(m, now),
      })),
      ...(actor ? { me: { actor, roles: rolesOf(gov, actor, now), permissions: permissionsOf(gov, actor, now) } } : {}),
    };
  }

  /** Reason to refuse, or undefined. Policy lives in the engine (accessProblem). */
  authorize(ws: string, actor: string | undefined, permission: string): string | undefined {
    // A completed or archived project is read-only, whatever the caller's roles.
    const frozen = projectStatusProblem(this.workspaces.loadProject(ws), permission as Permission);
    if (frozen) return frozen;
    const gov = this.workspaces.governance(ws);
    // Legacy governance (no members): the engine's own checks decide, with their specific codes.
    if (!rbacEnabled(gov)) return undefined;
    return accessProblem(gov, actor, permission as Permission, this.now());
  }

  baselines(ws: string): BaselineRecord[] {
    return this.workspaces.listBaselines(ws);
  }

  publish(ws: string, actor: string, rationale: string): { record: BaselineRecord; validation: ValidationResult } {
    return this.workspaces.publishBaseline(ws, actor, rationale);
  }

  verify(ws: string, version: number): BaselineVerification {
    return this.workspaces.verifyBaseline(ws, version);
  }

  audit(ws: string): AuditReport {
    return this.workspaces.readAudit(ws);
  }
}
