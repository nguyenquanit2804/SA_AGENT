// Role-based access (MODEL-SPECIFICATION ProjectRole / Permission / ProjectAccessGrant;
// SECURITY-AND-DATA-GOVERNANCE: deny by default). Pure functions over governance.yaml.
//
// Two modes:
// - `members` absent: legacy mode. Anyone may read, propose and edit; only the approver checks
//   (approvers list, no tools/AI, no self-approval) restrict decisions. This keeps existing
//   workspaces working unchanged.
// - `members` present: RBAC. An actor gets only the permissions of its unexpired roles; anyone
//   not listed gets nothing. Tools and AI never get more than TOOL_PERMISSIONS.
import { NON_HUMAN_ACTOR, PERMISSIONS, type Governance, type Member, type Permission, type Role } from "./schema.js";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  project_owner: ["source.read", "model.read", "model.validate", "audit.read"],
  architect: ["source.read", "source.ingest", "model.read", "model.edit", "model.validate", "change.propose", "audit.read"],
  reviewer: ["source.read", "model.read", "model.validate", "change.review", "audit.read"],
  approver: ["source.read", "model.read", "model.validate", "change.review", "baseline.approve", "baseline.publish", "audit.read"],
  model_steward: ["source.read", "source.ingest", "model.read", "model.edit", "model.validate", "change.propose", "audit.read"],
  viewer: ["model.read"],
};

/** The most a tool or AI actor can ever hold: it proposes, it never decides or edits directly. */
export const TOOL_PERMISSIONS: readonly Permission[] = ["source.read", "model.read", "model.validate", "change.propose"];

export const rbacEnabled = (gov: Governance | undefined): gov is Governance & { members: Member[] } => !!gov?.members;

/** A grant counts until the end of its `expires_at` (a bare date means the whole day). */
export function grantActive(m: Member, now: Date = new Date()): boolean {
  if (!m.expires_at) return true;
  const end = /^\d{4}-\d{2}-\d{2}$/.test(m.expires_at) ? new Date(`${m.expires_at}T23:59:59.999Z`) : new Date(m.expires_at);
  return Number.isNaN(end.getTime()) ? false : now.getTime() <= end.getTime();
}

/** Active roles of an actor. Legacy `approvers` and `project_owner` count as those roles. */
export function rolesOf(gov: Governance | undefined, actor: string, now: Date = new Date()): Role[] {
  if (!gov) return [];
  const roles = new Set<Role>();
  for (const m of gov.members ?? []) if (m.id === actor && grantActive(m, now)) for (const r of m.roles) roles.add(r);
  if (gov.approvers.includes(actor)) roles.add("approver");
  if (gov.project_owner === actor) roles.add("project_owner");
  return [...roles];
}

/** Permissions the actor holds, in PERMISSIONS order. Legacy mode: everything except approval rights for non-approvers. */
export function permissionsOf(gov: Governance | undefined, actor: string, now: Date = new Date()): Permission[] {
  const tool = NON_HUMAN_ACTOR.test(actor);
  let held: Set<Permission>;
  if (!rbacEnabled(gov)) {
    held = new Set(PERMISSIONS);
    if (!isApprover(gov, actor, now)) {
      held.delete("baseline.approve");
      held.delete("baseline.publish");
    }
  } else {
    held = new Set();
    const roles = rolesOf(gov, actor, now);
    // A listed tool gets the tool permissions whatever role it is given (only viewer is allowed).
    if (tool && roles.length > 0) for (const p of TOOL_PERMISSIONS) held.add(p);
    for (const r of roles) for (const p of ROLE_PERMISSIONS[r]) held.add(p);
    for (const m of gov.members) if (m.id === actor && grantActive(m, now)) for (const p of m.permissions ?? []) held.add(p);
  }
  return PERMISSIONS.filter((p) => held.has(p) && (!tool || TOOL_PERMISSIONS.includes(p)));
}

/** A person who may approve change sets and ADRs and publish baselines. */
export function isApprover(gov: Governance | undefined, actor: string, now: Date = new Date()): boolean {
  if (!gov || NON_HUMAN_ACTOR.test(actor)) return false;
  return rolesOf(gov, actor, now).includes("approver") || (gov.members ?? []).some((m) => m.id === actor && grantActive(m, now) && (m.permissions ?? []).includes("baseline.approve"));
}

/** Every actor who currently holds the approver right, sorted. */
export function approverIds(gov: Governance | undefined, now: Date = new Date()): string[] {
  if (!gov) return [];
  const ids = new Set([...gov.approvers, ...(gov.members ?? []).map((m) => m.id)]);
  return [...ids].filter((id) => isApprover(gov, id, now)).sort();
}

/** Undefined when allowed; otherwise a Vietnamese reason. */
export function accessProblem(gov: Governance | undefined, actor: string | undefined, permission: Permission, now: Date = new Date()): string | undefined {
  if (!actor?.trim()) return rbacEnabled(gov) ? `Cần xác định người thực hiện (quyền ${permission}).` : undefined;
  if (permissionsOf(gov, actor, now).includes(permission)) return undefined;
  if (NON_HUMAN_ACTOR.test(actor)) return `"${actor}" là công cụ hoặc AI: không có quyền ${permission}.`;
  if (rbacEnabled(gov) && rolesOf(gov, actor, now).length === 0) return `${actor} không có trong members của governance.yaml (hoặc quyền đã hết hạn).`;
  return `${actor} không có quyền ${permission}.`;
}

/** Structural problems of a governance file that the schema alone cannot express. */
export function governanceProblems(gov: Governance): string[] {
  const problems: string[] = [];
  const declared =
    gov.approvers.length > 0 ||
    (gov.members ?? []).some((m) => !NON_HUMAN_ACTOR.test(m.id) && (m.roles.includes("approver") || (m.permissions ?? []).includes("baseline.approve")));
  if (!declared) problems.push("cần ít nhất một approver (trong approvers hoặc members có vai trò approver)");
  const seen = new Set<string>();
  for (const m of gov.members ?? []) {
    if (seen.has(m.id)) problems.push(`members: ${m.id} khai báo hai lần`);
    seen.add(m.id);
    if (NON_HUMAN_ACTOR.test(m.id) && m.roles.some((r) => r !== "viewer")) problems.push(`members: ${m.id} là công cụ hoặc AI, chỉ được vai trò viewer (quyền đề xuất có sẵn)`);
    if (m.expires_at && Number.isNaN(new Date(m.expires_at).getTime())) problems.push(`members: ${m.id} có expires_at không hợp lệ`);
  }
  return problems;
}
