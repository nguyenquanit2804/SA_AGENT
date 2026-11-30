// URD-01: project, scope, thành viên, trạng thái, template, workspace tổng hợp.
// Kiểu dữ liệu theo R1-IO/URD-01-IO.md §3. Thành viên dùng lại ProjectAccessGrant/ROLE_PERMISSIONS của URD-07 (store.grants).
// Lưu: <store>/project.json (Project + ProjectScope) [đề xuất]; audit chung <store>/audit.jsonl.
// Baseline chưa có Permission quản trị project: giả định thuộc role project_owner, chỉ người [đề xuất, cần ADR].
// Vi phạm quy tắc → ném GovernanceError, không đổi gì.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  currentApproved, GovernanceError, initStore, recordAudit, requirePermission, ROLE_PERMISSIONS,
  type Actor, type BaselineStore, type GovernanceErrorCode, type Permission, type ProjectAccessGrant, type ProjectRole,
} from "./baseline-ops.ts";
import { listRuns } from "./discovery-ops.ts";
import { loadEvidence } from "./evidence-ops.ts";
import type { CandidatePackage, ReviewCandidate } from "./review-ops.ts";

// ---------------------------------------------------------------- kiểu dữ liệu

// [từ FR] FR-01.02 + FR-01.07
export type ProjectStatus = "active" | "on-hold" | "completed" | "archived";
export const PROJECT_STATUSES: ProjectStatus[] = ["active", "on-hold", "completed", "archived"];
export type Project = {
  id: string; name: string; description?: string; business_domain: string; owner: string;
  objectives?: string[]; status: ProjectStatus;
  template_id?: string; // [đề xuất] FR-01.09
};
// [từ FR] FR-01.03. Tên ranh giới, không phải entity trong model.
export type ProjectScope = {
  project_id: string; systems: string[]; applications: string[]; business_flows: string[]; environments: string[]; limits: string[];
};
export type ScopeInput = Partial<Omit<ProjectScope, "project_id">>;
// [đề xuất] FR-01.09: cấu hình và scope mẫu.
export type ProjectTemplate = {
  id: string; name: string; description?: string; business_domain?: string; objectives?: string[]; scope?: ScopeInput;
};
// [từ FR] FR-01.05 + FR-01.06. Tổng hợp lúc đọc, không lưu.
export type WorkspaceSummary = {
  project_id: string;
  sources: { total: number; by_ingest_status: Record<string, number> };
  discovery: { last_run_id?: string; open_assertions: number };
  model: { current_version?: string; candidate_change_sets: number };
  validation: { last_report_id?: string; errors: number; warnings: number };
  review: { pending_items: number };
  baseline: { latest_approved_version?: string };
  linked: { artifact_ids: string[]; assertion_ids: string[]; change_ids: string[]; view_ids: string[]; decision_ids: string[]; model_versions: string[] };
};
// [đề xuất] nội dung <store>/project.json.
export type ProjectFile = { project: Project; scope: ProjectScope };
// Tài nguyên gắn sai project (FR-01.06).
export type LinkIssue = { kind: string; id: string; project_id: string };

// ---------------------------------------------------------------- tiện ích

const fail = (code: GovernanceErrorCode, msg: string, detail?: unknown): never => { throw new GovernanceError(code, msg, detail); };
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const SCOPE_KEYS = ["systems", "applications", "business_flows", "environments", "limits"] as const;
const clean = (xs: unknown, k: string): string[] => {
  if (xs === undefined) return [];
  if (!Array.isArray(xs) || xs.some((x) => typeof x !== "string")) fail("invalid", `scope.${k} phải là danh sách chuỗi.`);
  return [...new Set((xs as string[]).map((x) => x.trim()).filter(Boolean))];
};
const active = (g: ProjectAccessGrant, now: Date) => !g.expires_at || new Date(g.expires_at) > now;
const owners = (s: BaselineStore, now: Date) =>
  [...new Set(s.grants.filter((g) => g.project_id === s.project_id && g.role === "project_owner" && active(g, now)).map((g) => g.principal_id))];

// Quản trị project: người, có grant project_owner còn hiệu lực [đề xuất].
export function requireOwner(s: BaselineStore, actor: Actor, now: Date, what: string) {
  if (actor.kind !== "human") fail("not_human", `${actor.id} (${actor.kind}) không được ${what}: quản trị project chỉ do người thực hiện.`);
  if (!owners(s, now).includes(actor.id)) fail("forbidden", `${actor.id} không phải project_owner của ${s.project_id}, không được ${what}.`);
}
// Project archived chỉ còn đọc (FR-01.07).
export function requireWritable(p: Project, what: string) {
  if (p.status === "archived") fail("invalid_state", `Project ${p.id} đã archived, chỉ còn đọc; không được ${what}.`);
}

function buildScope(project_id: string, x: ScopeInput = {}): ProjectScope {
  if (typeof x !== "object" || x === null || Array.isArray(x)) fail("invalid", "scope phải là object.");
  const extra = Object.keys(x).filter((k) => !(SCOPE_KEYS as readonly string[]).includes(k));
  if (extra.length) fail("invalid", `scope có field lạ: ${extra.join(", ")}. Cho phép: ${SCOPE_KEYS.join(", ")}.`);
  const sc = { project_id } as ProjectScope;
  for (const k of SCOPE_KEYS) sc[k] = clean(x[k], k);
  return sc;
}
const scopeSize = (sc: ProjectScope) => sc.systems.length + sc.applications.length + sc.business_flows.length + sc.environments.length;

function checkInfo(p: Partial<Project>) {
  if (p.name !== undefined && (typeof p.name !== "string" || !p.name.trim())) fail("invalid", "Project cần name.");
  if (p.business_domain !== undefined && (typeof p.business_domain !== "string" || !p.business_domain.trim())) fail("invalid", "Project cần business_domain.");
  if (p.objectives !== undefined && (!Array.isArray(p.objectives) || p.objectives.some((x) => typeof x !== "string"))) fail("invalid", "objectives phải là danh sách chuỗi.");
}

// ---------------------------------------------------------------- tạo project (FR-01.01, 01.02, 01.03, 01.04, 01.09)

export type CreateInput = {
  id: string; name: string; business_domain: string; description?: string; objectives?: string[];
  owner?: string; scope?: ScopeInput; members?: Omit<ProjectAccessGrant, "id" | "project_id" | "granted_by" | "granted_at">[];
};
export type Created = { store: BaselineStore; file: ProjectFile };

// Tạo project mới cùng store. Người tạo phải là người; owner mặc định là người tạo và được cấp grant project_owner.
export function createProject(input: CreateInput, actor: Actor, now: Date, template?: ProjectTemplate): Created {
  if (actor.kind !== "human") fail("not_human", `${actor.id} (${actor.kind}) không được tạo project.`);
  const t = template;
  const merged = {
    ...input,
    business_domain: input.business_domain ?? t?.business_domain,
    description: input.description ?? t?.description,
    objectives: input.objectives ?? t?.objectives,
  };
  if (typeof merged.id !== "string" || !ID_RE.test(merged.id)) fail("invalid", `Project id không hợp lệ: ${merged.id}.`);
  checkInfo({ name: merged.name ?? "", business_domain: merged.business_domain ?? "", objectives: merged.objectives });
  const owner = merged.owner ?? actor.id;
  const project: Project = {
    id: merged.id, name: merged.name.trim(), business_domain: merged.business_domain!.trim(), owner, status: "active",
    ...(merged.description ? { description: merged.description } : {}),
    ...(merged.objectives?.length ? { objectives: [...merged.objectives] } : {}),
    ...(t ? { template_id: t.id } : {}),
  };
  const scopeIn: ScopeInput = {};
  for (const k of SCOPE_KEYS) {
    const v = input.scope?.[k] ?? t?.scope?.[k];
    if (v !== undefined) scopeIn[k] = v;
  }
  const scope = buildScope(project.id, scopeIn);
  if (!scopeSize(scope)) fail("invalid", "Scope cần tối thiểu một ranh giới (system, application, business flow hoặc môi trường).");
  const s = initStore(project.id, []);
  const grant = (principal_id: string, role: ProjectRole, extra: Partial<ProjectAccessGrant> = {}): ProjectAccessGrant =>
    ({ id: `G-${String(s.grants.length + 1).padStart(4, "0")}`, project_id: project.id, principal_id, role, granted_by: actor.id, granted_at: now.toISOString(), ...extra });
  s.grants.push(grant(owner, "project_owner"));
  recordAudit(s, actor, "project.create", { kind: "Project", id: project.id }, now, { rationale: t ? `từ template ${t.id}` : undefined });
  recordAudit(s, actor, "project.member.add", { kind: "ProjectAccessGrant", id: s.grants[0].id }, now, { rationale: `${owner} → project_owner` });
  for (const m of input.members ?? []) {
    checkGrant(m.role, m.permissions);
    const g = grant(m.principal_id, m.role, { ...(m.permissions ? { permissions: [...m.permissions] } : {}), ...(m.expires_at ? { expires_at: m.expires_at } : {}) });
    s.grants.push(g);
    recordAudit(s, actor, "project.member.add", { kind: "ProjectAccessGrant", id: g.id }, now, { rationale: `${g.principal_id} → ${g.role}` });
  }
  return { store: s, file: { project, scope } };
}

// ---------------------------------------------------------------- xem / cập nhật (FR-01.01, 01.02)

export function viewProject(s: BaselineStore, f: ProjectFile, actor: Actor, now: Date) {
  requirePermission(s, actor, "model.read", now);
  return { project: f.project, scope: f.scope, members: listMembers(s, actor, now) };
}

export type ProjectPatch = Partial<Pick<Project, "name" | "description" | "business_domain" | "owner" | "objectives">>;
const PATCH_KEYS = ["name", "description", "business_domain", "owner", "objectives"];

export function updateProject(s: BaselineStore, f: ProjectFile, patch: ProjectPatch, actor: Actor, now: Date, rationale?: string): Project {
  requireOwner(s, actor, now, "sửa thông tin project");
  requireWritable(f.project, "sửa thông tin");
  const bad = Object.keys(patch).filter((k) => !PATCH_KEYS.includes(k));
  if (bad.length) fail("invalid", `Không sửa được ${bad.join(", ")} qua update (id không đổi; trạng thái dùng set-status).`);
  checkInfo(patch);
  if (patch.owner !== undefined && !owners(s, now).includes(patch.owner)) fail("invalid", `Owner mới ${patch.owner} cần có grant project_owner còn hiệu lực trước.`);
  const changed = Object.keys(patch).filter((k) => JSON.stringify((f.project as Record<string, unknown>)[k]) !== JSON.stringify((patch as Record<string, unknown>)[k]));
  if (!changed.length) return f.project;
  Object.assign(f.project, patch);
  if (f.project.description === "") delete f.project.description;
  recordAudit(s, actor, "project.update", { kind: "Project", id: f.project.id }, now, { rationale: `${changed.join(", ")}${rationale ? `: ${rationale}` : ""}` });
  return f.project;
}

// ---------------------------------------------------------------- scope (FR-01.03)

// Project Owner hoặc người có model.edit (Architect). Chỉ là ranh giới, không tạo entity trong model.
export function setScope(s: BaselineStore, f: ProjectFile, input: ScopeInput, actor: Actor, now: Date, rationale?: string): ProjectScope {
  if (!owners(s, now).includes(actor.id) || actor.kind !== "human") requirePermission(s, actor, "model.edit", now, true);
  requireWritable(f.project, "sửa scope");
  const next = buildScope(f.project.id, { ...Object.fromEntries(SCOPE_KEYS.map((k) => [k, f.scope[k]])), ...input });
  if (!scopeSize(next)) fail("invalid", "Scope cần tối thiểu một ranh giới.");
  f.scope = next;
  recordAudit(s, actor, "project.scope.update", { kind: "ProjectScope", id: f.project.id }, now, { rationale: `${Object.keys(input).join(", ")}${rationale ? `: ${rationale}` : ""}` });
  return next;
}

// ---------------------------------------------------------------- thành viên (FR-01.04)

const AI_FORBIDDEN: Permission[] = ["baseline.approve", "baseline.publish"];
function checkGrant(role: ProjectRole, permissions?: Permission[]) {
  if (!(role in ROLE_PERMISSIONS)) fail("invalid", `Role không hợp lệ: ${role}. Chọn: ${Object.keys(ROLE_PERMISSIONS).join(", ")}.`);
  const all = new Set(Object.values(ROLE_PERMISSIONS).flat());
  const bad = (permissions ?? []).filter((p) => !all.has(p));
  if (bad.length) fail("invalid", `Permission không hợp lệ: ${bad.join(", ")}.`);
}

export type MemberInput = { principal_id: string; role: ProjectRole; permissions?: Permission[]; expires_at?: string; principal_kind?: Actor["kind"] };

// Thêm grant. Không đụng version/approval (business rule). AI workflow không được nhận approve/publish.
export function addMember(s: BaselineStore, f: ProjectFile, m: MemberInput, actor: Actor, now: Date): ProjectAccessGrant {
  requireOwner(s, actor, now, "thêm thành viên");
  requireWritable(f.project, "đổi thành viên");
  if (typeof m.principal_id !== "string" || !m.principal_id.trim()) fail("invalid", "Thiếu principal_id.");
  checkGrant(m.role, m.permissions);
  if (m.expires_at !== undefined && Number.isNaN(new Date(m.expires_at).getTime())) fail("invalid", `expires_at không hợp lệ: ${m.expires_at}.`);
  if (m.principal_kind && m.principal_kind !== "human") {
    const got = m.permissions ?? ROLE_PERMISSIONS[m.role];
    const bad = got.filter((p) => AI_FORBIDDEN.includes(p));
    if (bad.length) fail("not_human", `${m.principal_id} (${m.principal_kind}) không được nhận ${bad.join(", ")}.`);
  }
  if (s.grants.some((g) => g.principal_id === m.principal_id && g.role === m.role && active(g, now))) fail("conflict", `${m.principal_id} đã có role ${m.role}.`);
  const g: ProjectAccessGrant = {
    id: `G-${String(s.grants.length + 1).padStart(4, "0")}`, project_id: s.project_id, principal_id: m.principal_id, role: m.role,
    ...(m.permissions ? { permissions: [...m.permissions] } : {}), granted_by: actor.id, granted_at: now.toISOString(),
    ...(m.expires_at ? { expires_at: m.expires_at } : {}),
  };
  s.grants.push(g);
  recordAudit(s, actor, "project.member.add", { kind: "ProjectAccessGrant", id: g.id }, now, { rationale: `${g.principal_id} → ${g.role}` });
  return g;
}

// Thu hồi = đặt expires_at = now; grant vẫn giữ để truy vết. Phải còn ít nhất một project_owner.
export function revokeMember(s: BaselineStore, f: ProjectFile, grantId: string, actor: Actor, now: Date, rationale: string): ProjectAccessGrant {
  requireOwner(s, actor, now, "thu hồi quyền");
  requireWritable(f.project, "đổi thành viên");
  if (!rationale?.trim()) fail("invalid", "Thu hồi quyền cần rationale.");
  const g = s.grants.find((x) => x.id === grantId) ?? fail("not_found", `Không có grant ${grantId}.`);
  if (!active(g, now)) fail("invalid_state", `Grant ${grantId} đã hết hiệu lực.`);
  if (g.role === "project_owner") {
    const left = owners(s, now).filter((p) => p !== g.principal_id || s.grants.some((x) => x !== g && x.principal_id === p && x.role === "project_owner" && active(x, now)));
    if (!left.length) fail("invalid_state", "Project phải còn ít nhất một project_owner.");
    if (g.principal_id === f.project.owner && !left.includes(g.principal_id)) fail("invalid_state", `${g.principal_id} đang là owner của project; đổi owner trước khi thu hồi.`);
  }
  g.expires_at = now.toISOString();
  recordAudit(s, actor, "project.member.revoke", { kind: "ProjectAccessGrant", id: g.id }, now, { rationale: `${g.principal_id} ${g.role}: ${rationale}` });
  return g;
}

export function listMembers(s: BaselineStore, actor: Actor, now: Date, all = false) {
  requirePermission(s, actor, "model.read", now);
  return s.grants.filter((g) => all || active(g, now)).map((g) => ({ ...g, active: active(g, now), effective_permissions: g.permissions ?? ROLE_PERMISSIONS[g.role] }));
}

// ---------------------------------------------------------------- trạng thái (FR-01.07)

// active → on-hold ↔ active → completed → archived (R1-IO/URD-01-IO §4). Không đổi version, ChangeSet, evidence.
const NEXT: Record<ProjectStatus, ProjectStatus[]> = { active: ["on-hold", "completed"], "on-hold": ["active"], completed: ["archived"], archived: [] };

export function setStatus(s: BaselineStore, f: ProjectFile, to: ProjectStatus, actor: Actor, now: Date, rationale?: string): Project {
  requireOwner(s, actor, now, "đổi trạng thái project");
  if (!PROJECT_STATUSES.includes(to)) fail("invalid", `Trạng thái không hợp lệ: ${to}. Chọn: ${PROJECT_STATUSES.join(", ")}.`);
  const from = f.project.status;
  if (!NEXT[from].includes(to)) fail("invalid_state", `Không chuyển ${from} → ${to}. Từ ${from} được: ${NEXT[from].join(", ") || "(không)"}.`);
  f.project.status = to;
  recordAudit(s, actor, "project.status", { kind: "Project", id: f.project.id }, now, { rationale: `${from} → ${to}${rationale ? `: ${rationale}` : ""}` });
  return f.project;
}

// ---------------------------------------------------------------- template (FR-01.09)

export function templateFrom(f: ProjectFile, id: string, name: string): ProjectTemplate {
  if (!ID_RE.test(id)) fail("invalid", `Template id không hợp lệ: ${id}.`);
  const scope: ScopeInput = {};
  for (const k of SCOPE_KEYS) if (f.scope[k].length) scope[k] = [...f.scope[k]];
  return {
    id, name, business_domain: f.project.business_domain,
    ...(f.project.description ? { description: f.project.description } : {}),
    ...(f.project.objectives ? { objectives: [...f.project.objectives] } : {}), scope,
  };
}
export function checkTemplate(t: unknown): ProjectTemplate {
  const x = t as ProjectTemplate;
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID_RE.test(x.id) || typeof x.name !== "string") fail("invalid", "Template cần id và name.");
  if (x.scope !== undefined) buildScope("tmp", x.scope);
  return x;
}

// ---------------------------------------------------------------- workspace (FR-01.05, 01.06)

const readJsonDir = <T>(d: string): T[] =>
  existsSync(d) ? readdirSync(d).filter((x) => x.endsWith(".json")).sort().map((x) => JSON.parse(readFileSync(resolve(d, x), "utf8")) as T) : [];
const uniq = (xs: string[]) => [...new Set(xs)].sort();

// Candidate: bản đã mở trong review thay cho gói file của discovery cùng id.
function candidates(dir: string): { reviews: ReviewCandidate[]; packages: CandidatePackage[] } {
  const reviews = readJsonDir<ReviewCandidate>(resolve(dir, "reviews"));
  const packages = readJsonDir<CandidatePackage>(resolve(dir, "discovery", "candidates")).filter((p) => !reviews.some((r) => r.id === p.id));
  return { reviews, packages };
}
function viewIds(dir: string): string[] {
  const out: string[] = [];
  for (const base of [resolve(dir, "views"), ...(existsSync(resolve(dir, "reviews")) ? readdirSync(resolve(dir, "reviews")).filter((x) => x.endsWith("-views")).map((x) => resolve(dir, "reviews", x)) : [])]) {
    if (existsSync(base)) for (const x of readdirSync(base)) if (x.endsWith(".mmd")) out.push(x.slice(0, -4));
  }
  return uniq(out);
}

const OPEN_ASSERTION = ["proposed", "needs_clarification"];
const PENDING_CHANGE = ["proposed", "in_review"];

export function workspaceSummary(dir: string, s: BaselineStore, actor: Actor, now: Date): WorkspaceSummary {
  requirePermission(s, actor, "model.read", now);
  const es = loadEvidence(dir, s.project_id);
  const runs = listRuns(dir);
  const { reviews, packages } = candidates(dir);
  const all: CandidatePackage[] = [...reviews, ...packages];
  const by: Record<string, number> = {};
  for (const j of es.jobs) by[j.status] = (by[j.status] ?? 0) + 1;
  const assertions = all.flatMap((c) => c.assertions);
  const submitted = new Set(reviews.flatMap((r) => r.change_sets.filter((d) => d.submitted).flatMap((d) => d.change_set.changes.map((x) => x.id))));
  const pendingChanges = all.flatMap((c) => c.proposed_changes).filter((p) => !submitted.has(p.id) && PENDING_CHANGE.includes(p.status));
  const reports = reviews.filter((r) => r.validation).map((r) => r.validation!.report).sort((a, b) => a.executed_at.localeCompare(b.executed_at));
  const last = reports.at(-1);
  return {
    project_id: s.project_id,
    sources: { total: es.artifacts.length, by_ingest_status: by },
    discovery: { ...(runs.length ? { last_run_id: runs.at(-1)!.id } : {}), open_assertions: assertions.filter((a) => OPEN_ASSERTION.includes(a.status)).length },
    model: {
      ...(s.versions.length ? { current_version: s.versions.at(-1)!.version } : {}),
      candidate_change_sets: s.change_sets.filter((c) => c.status === "proposed" || c.status === "in_review").length,
    },
    validation: {
      ...(last ? { last_report_id: last.id } : {}),
      errors: last?.findings.filter((x) => x.severity === "ERROR" && !x.exception_id).length ?? 0,
      warnings: last?.findings.filter((x) => x.severity === "WARNING").length ?? 0,
    },
    review: { pending_items: pendingChanges.length + reviews.flatMap((r) => r.assertions).filter((a) => OPEN_ASSERTION.includes(a.status)).length },
    baseline: { ...(currentApproved(s) ? { latest_approved_version: currentApproved(s)!.version } : {}) },
    linked: {
      artifact_ids: uniq(es.artifacts.map((a) => a.id)),
      assertion_ids: uniq(assertions.map((a) => a.id)),
      change_ids: uniq([...all.flatMap((c) => c.proposed_changes.map((p) => p.id)), ...s.change_sets.flatMap((c) => c.changes.map((x) => x.id))]),
      view_ids: viewIds(dir),
      decision_ids: uniq(s.decisions.map((d) => d.id)),
      model_versions: s.versions.map((v) => v.version),
    },
  };
}

// FR-01.06: mọi tài nguyên mang project_id của project này. Trả danh sách lệch (rỗng = đúng).
export function linkIssues(dir: string, s: BaselineStore, actor: Actor, now: Date): LinkIssue[] {
  requirePermission(s, actor, "model.read", now);
  const out: LinkIssue[] = [];
  const chk = (kind: string, xs: { id: string; project_id?: string }[]) => {
    for (const x of xs) if (x.project_id !== undefined && x.project_id !== s.project_id) out.push({ kind, id: x.id, project_id: x.project_id });
  };
  const es = loadEvidence(dir, s.project_id);
  chk("SourceArtifact", es.artifacts as { id: string; project_id?: string }[]);
  chk("IngestionJob", es.jobs);
  chk("DiscoveryRun", listRuns(dir));
  const { reviews, packages } = candidates(dir);
  for (const c of [...reviews, ...packages]) { chk("Candidate", [c]); chk("DiscoveryAssertion", c.assertions); chk("ProposedModelChange", c.proposed_changes); }
  chk("ArchitectureBaselineVersion", s.versions);
  chk("ChangeSet", s.change_sets);
  chk("ProjectAccessGrant", s.grants);
  chk("AuditRecord", s.audit);
  return out;
}

// ---------------------------------------------------------------- ghi đĩa (<store>/project.json) [đề xuất]

const PFILE = "project.json";
export const projectExists = (dir: string) => existsSync(resolve(dir, PFILE));
export function loadProject(dir: string, s: BaselineStore): ProjectFile {
  const p = resolve(dir, PFILE);
  if (!existsSync(p)) fail("not_found", `Chưa có ${PFILE} ở ${dir}. Tạo bằng npm run project -- create.`);
  const f = JSON.parse(readFileSync(p, "utf8")) as ProjectFile;
  if (f.project.id !== s.project_id) fail("invalid", `${PFILE} là project ${f.project.id}, store là ${s.project_id}.`);
  return f;
}
// Project ID không đổi sau khi tạo.
export function saveProject(dir: string, s: BaselineStore, f: ProjectFile): void {
  if (f.project.id !== s.project_id || f.scope.project_id !== s.project_id) fail("invalid", "Project id không được đổi.");
  writeFileSync(resolve(dir, PFILE), JSON.stringify(f, null, 2) + "\n");
}
