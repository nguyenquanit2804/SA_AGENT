// Project metadata (URD-01 FR-01.02, FR-01.03, FR-01.07, FR-01.09): `<workspace>/project.yaml`.
// Kept outside the model on purpose: URD-01 says project status must not be tied to the model
// lifecycle, and editing it must not change the model fingerprint (and so not stale every
// pending change set). Updates are audited; a completed or archived project keeps all its
// history but accepts no new changes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { ModelLoadError } from "../load.js";
import { appendAudit } from "./audit.js";
import { isApprover, rolesOf } from "./access.js";
import { GovernanceError } from "./review.js";
import { NON_HUMAN_ACTOR, type Governance, type Permission } from "./schema.js";

const Id = z.string().min(1);

export const PROJECT_STATUSES = ["active", "on-hold", "completed", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const ProjectScope = z.strictObject({
  systems: z.array(Id).default([]),
  applications: z.array(Id).default([]),
  flows: z.array(Id).default([]),
  environments: z.array(z.string().min(1)).default([]),
  /** Survey limits in free text, e.g. "không khảo sát phần thẻ". */
  constraints: z.array(z.string().min(1)).default([]),
});

export const Project = z.strictObject({
  /** Must equal the model's metadata.id. */
  id: Id,
  name: z.string().min(1),
  description: z.string().optional(),
  business_domain: z.string().optional(),
  /** The person accountable for the project (URD-01 business rule: exactly one owner). */
  owner: Id,
  objectives: z.array(z.string().min(1)).default([]),
  status: z.enum(PROJECT_STATUSES).default("active"),
  scope: ProjectScope.default({ systems: [], applications: [], flows: [], environments: [], constraints: [] }),
  /** Template the project was created from (FR-01.09), for traceability only. */
  template: z.string().optional(),
  created_by: Id.optional(),
  created_at: z.string().optional(),
  updated_by: Id.optional(),
  updated_at: z.string().optional(),
});
export type Project = z.infer<typeof Project>;

/** Fields a person may change with `updateProject`; id and the bookkeeping fields are not among them. */
export const ProjectPatch = Project.omit({ id: true, created_by: true, created_at: true, updated_by: true, updated_at: true, template: true }).partial();
export type ProjectPatch = z.infer<typeof ProjectPatch>;

export function loadProject(file: string): Project | undefined {
  if (!existsSync(file)) return undefined;
  let raw: unknown;
  try {
    raw = parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new ModelLoadError(`${file}: ${(e as Error).message}`);
  }
  const parsed = Project.safeParse(raw);
  if (!parsed.success) throw new ModelLoadError(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  return parsed.data;
}

export type ProjectFinding = { rule_id: string; severity: "ERROR" | "WARNING"; message: string };

/**
 * Checks project.yaml against the model: PRJ-ID (same id), PRJ-OWNER (a person), PRJ-SCOPE
 * (scope IDs exist in the model with the right type; a warning, since scope may run ahead of discovery).
 */
export function checkProject(project: Project, model: { metadata?: { id?: string }; entities?: Record<string, { id: string }[] | undefined> }): ProjectFinding[] {
  const out: ProjectFinding[] = [];
  const modelId = model.metadata?.id;
  if (modelId !== undefined && project.id !== modelId) out.push({ rule_id: "PRJ-ID", severity: "ERROR", message: `project.yaml có id "${project.id}", model là "${modelId}".` });
  if (NON_HUMAN_ACTOR.test(project.owner)) out.push({ rule_id: "PRJ-OWNER", severity: "ERROR", message: `Owner "${project.owner}" là công cụ hoặc AI; owner phải là một người.` });
  const ids = (key: string) => new Set((model.entities?.[key] ?? []).map((e) => e.id));
  const scopes: [keyof Project["scope"], string, string][] = [
    ["systems", "systems", "System"],
    ["applications", "applications", "Application"],
    ["flows", "flows", "Flow"],
  ];
  for (const [field, key, type] of scopes) {
    const known = ids(key);
    for (const id of project.scope[field] as string[]) {
      if (!known.has(id)) out.push({ rule_id: "PRJ-SCOPE", severity: "WARNING", message: `scope.${field}: ${id} chưa có trong model (${type}).` });
    }
  }
  return out;
}

/** Permissions a completed or archived project no longer grants: its history stays readable. */
const FROZEN_PERMISSIONS: readonly Permission[] = ["source.ingest", "model.edit", "change.propose", "change.review", "baseline.approve", "baseline.publish"];

/** Undefined when the project status allows the permission; otherwise the reason (Vietnamese). */
export function projectStatusProblem(project: Project | undefined, permission: Permission): string | undefined {
  if (!project || !FROZEN_PERMISSIONS.includes(permission)) return undefined;
  if (project.status === "completed" || project.status === "archived") {
    return `Project ${project.id} đang ở trạng thái "${project.status}": chỉ đọc, không nhận thay đổi (quyền ${permission}).`;
  }
  return undefined;
}

/** The project owner (project.yaml, governance.yaml, or a member with that role) or an approver. */
function mayManage(project: Project | undefined, gov: Governance | undefined, actor: string): boolean {
  if (NON_HUMAN_ACTOR.test(actor)) return false;
  if (project?.owner === actor) return true;
  return rolesOf(gov, actor).includes("project_owner") || isApprover(gov, actor);
}

export type ProjectWriteOptions = {
  actor: string;
  governance?: Governance;
  auditFile?: string;
  rationale?: string;
  now?: () => string;
};

/**
 * Creates `project.yaml` (refuses when one exists). `template` is another project.yaml whose
 * objectives, scope and domain are copied; the given fields win. Anyone except tools and AI may
 * create a project when none exists yet; with governance.yaml only the owner role or an approver.
 */
export function createProject(file: string, fields: Pick<Project, "id" | "name" | "owner"> & ProjectPatch, o: ProjectWriteOptions & { template?: { name: string; project: Project } }): Project {
  if (NON_HUMAN_ACTOR.test(o.actor)) throw new GovernanceError("FORBIDDEN", `"${o.actor}" là công cụ hoặc AI: không được tạo project.`);
  if (o.governance && !mayManage(undefined, o.governance, o.actor) && fields.owner !== o.actor) {
    throw new GovernanceError("FORBIDDEN", `${o.actor} không phải project owner hay approver.`);
  }
  if (existsSync(file)) throw new GovernanceError("INVALID_STATE", "project.yaml đã có; dùng cập nhật thay vì tạo mới.");
  const at = (o.now ?? (() => new Date().toISOString()))();
  const t = o.template?.project;
  const project = Project.parse({
    ...(t ? { business_domain: t.business_domain, objectives: t.objectives, scope: t.scope, description: t.description } : {}),
    ...stripUndefined(fields),
    status: fields.status ?? "active",
    ...(o.template ? { template: o.template.name } : {}),
    created_by: o.actor,
    created_at: at,
  });
  writeFileSync(file, stringify(project), { flag: "wx" });
  if (o.auditFile) appendAudit(o.auditFile, { at, actor: o.actor, action: "project.create", target: { type: "Project", id: project.id }, ...(o.rationale ? { rationale: o.rationale } : {}), details: { status: project.status, owner: project.owner } });
  return project;
}

export type ProjectUpdate = { project: Project; changed: string[] };

/**
 * Applies a patch. Only the project owner or an approver; changing status or owner needs a
 * rationale. Every update is audited with the changed fields. Nothing is written when nothing changes.
 */
export function updateProject(file: string, patch: ProjectPatch, o: ProjectWriteOptions): ProjectUpdate {
  const current = loadProject(file);
  if (!current) throw new GovernanceError("NOT_FOUND", "Chưa có project.yaml.");
  if (!mayManage(current, o.governance, o.actor)) throw new GovernanceError("FORBIDDEN", `${o.actor} không phải project owner hay approver nên không sửa được thông tin project.`);
  // Zod applies field defaults even inside partial(); keep only the keys the caller sent, or a
  // status-only patch would reset scope and objectives to [].
  const given = stripUndefined(patch);
  const parsed = ProjectPatch.parse(given);
  const clean = Object.fromEntries(Object.keys(given).map((k) => [k, parsed[k as keyof ProjectPatch]])) as ProjectPatch;
  const next = Project.parse({ ...current, ...clean });
  const changed = (Object.keys(clean) as (keyof ProjectPatch)[]).filter((k) => JSON.stringify(current[k]) !== JSON.stringify(next[k])).sort();
  if (changed.length === 0) return { project: current, changed };
  if ((changed.includes("status") || changed.includes("owner")) && !o.rationale?.trim()) {
    throw new GovernanceError("RATIONALE_REQUIRED", "Đổi trạng thái hoặc owner của project cần ghi lý do.");
  }
  if (NON_HUMAN_ACTOR.test(next.owner)) throw new GovernanceError("FORBIDDEN", "Owner phải là một người, không phải công cụ hay AI.");
  const at = (o.now ?? (() => new Date().toISOString()))();
  const saved = Project.parse({ ...next, updated_by: o.actor, updated_at: at });
  writeFileSync(file, stringify(saved));
  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at,
      actor: o.actor,
      action: "project.update",
      target: { type: "Project", id: saved.id },
      ...(o.rationale ? { rationale: o.rationale } : {}),
      details: { changed, ...(changed.includes("status") ? { status: { from: current.status, to: saved.status } } : {}), ...(changed.includes("owner") ? { owner: { from: current.owner, to: saved.owner } } : {}) },
    });
  }
  return { project: saved, changed };
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
