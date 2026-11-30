// URD-11: mô hình dữ liệu kiến trúc + ERD có AI hỗ trợ → DataModelWorkspace (R2-IO/URD-11-IO.md).
// Dùng lại R1: DataEntity/DataAttribute/R10/R12/R23 của schema v0.2, rule DATA-001..005, view V06 (generateViews),
// so ERD bằng parseView/canonical (view-check), ADR qua addDecision, chuyển governance = openCandidate (URD-06).
// Workspace không phải model và không ghi baseline (BR6, BR7). AI chỉ tạo item origin "ai", status "proposed";
// accept/reject là việc của human có change.review.
// Workspace lưu ở <store>/datamodel/<id>.json [đề xuất]; audit ghi vào store chính như R1.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  addDecision, currentApproved, GovernanceError, recordAudit, requirePermission, versionModel,
  type Actor, type ArchitectureDecision, type BaselineStore, type GovernanceErrorCode,
} from "./baseline-ops.ts";
import { nameScore, usableItems, type ArchitectureContextPackage } from "./context-ops.ts";
import type { Baseline } from "./load.ts";
import { parseJsonOutput, type LlmClient } from "./llm-provider.ts";
import { applyChanges, type ArchitectureChange, type ChangeProblem } from "./model-ops.ts";
import { validate } from "./report.ts";
import type { AiAssessment, Origin, RequirementSet, ReviewState } from "./requirement-ops.ts";
import { openCandidate, type CandidatePackage, type ProposedModelChange, type ReviewCandidate } from "./review-ops.ts";
import { buildCtx } from "./rules.ts";
import type { AnyEntity, ArchitectureModel, EntityRef, Relationship, Severity, ValidationFinding, ValidationReport } from "./types.ts";
import { canonical, parseView } from "./view-check.ts";
import { generateViews, modelFingerprint, type GeneratedView } from "./views.ts";

// ---------------------------------------------------------------- kiểu dữ liệu

// [baseline] MODEL-SPECIFICATION §4.8
export type AttributeRole = "pk" | "fk" | "important";
export type DataAttribute = { name: string; role?: AttributeRole; description?: string };
export type DataEntity = { id: string; name: string; description?: string; attributes: DataAttribute[] };
export type Cardinality = "1:1" | "1:N" | "N:1" | "N:M" | "unknown";   // [baseline] R23
export const CARDINALITIES: Cardinality[] = ["1:1", "1:N", "N:1", "N:M", "unknown"];

export type DataModelStatus = "drafting" | "in_review" | "submitted" | "stale";   // [đề xuất]
export type EntityMode = "reuse" | "extend" | "new";
// [từ FR] FR-11.02
export type ReusableDataItem = { ref: EntityRef; source_project_id: string; source_version?: string; matched_requirement_ids: string[]; context_item_id: string };
// [đề xuất]
export type LogicalEntity = {
  entity: DataEntity; mode: EntityMode; origin: Origin; assessment: AiAssessment;
  requirement_ids: string[]; evidence_ids: string[]; rationale?: string; assumptions: string[];
  owner_service?: string;   // [đề xuất] Service.id → R10 owns khi entity mới
  status: ReviewState; note?: string;
};
// [đề xuất]
export type LogicalRelation = {
  id: string; source: string; target: string; cardinality: Cardinality; relation_name: string;
  origin: Origin; assessment: AiAssessment; requirement_ids: string[]; rationale?: string; status: ReviewState; note?: string;
};
// [từ FR] FR-11.06, FR-11.09. duplicate_entity [đề xuất]: tên entity trùng entity khác trong model.
export type DataModelIssueKind =
  | "duplicate_attribute" | "invalid_role" | "missing_pk" | "fk_unresolved" | "relation_incomplete"
  | "self_relation" | "same_name_attribute" | "duplicate_entity" | "model_mismatch";
export type DataModelIssue = { id: string; kind: DataModelIssueKind; rule_id?: string; severity: Severity; targets: string[]; message: string };
// [đề xuất] FR-11.08
export type ErdLayout = { positions: Record<string, { x: number; y: number }>; hidden: string[] };
// [từ FR] FR-11.10, 11.11; id [đề xuất] để review.
export type PhysicalMappingProposal = {
  id: string; entity_id: string; data_store: EntityRef; structure?: string; evidence_ids: string[];
  assessment: AiAssessment; origin: Origin; rationale?: string; status: ReviewState; note?: string;
};
// [đề xuất] FR-11.13
export type DataModelDiff = {
  from: string; to: string;
  entities: { added: string[]; removed: string[]; changed: string[] };
  attributes: { entity_id: string; added: string[]; removed: string[]; changed: string[] }[];
  relations: { added: string[]; removed: string[]; changed: string[] };
};
// [đề xuất] snapshot mỗi revision cho FR-11.13.
export type DataModelRevision = {
  revision: number; entities: LogicalEntity[]; relations: LogicalRelation[]; mappings: PhysicalMappingProposal[];
  edited_by: string; edited_at: string; note?: string;
};
// [đề xuất] kết quả validate gắn với revision + fingerprint model (phần accepted).
export type DataModelValidation = {
  revision: number; model_fingerprint: string; report: ValidationReport; issues: DataModelIssue[];
  executed_at: string; executed_by: string;
};
export type DataModelWorkspace = {
  id: string; project_id: string; name: string;
  requirement_set: { id: string; version: number };
  context_package_id: string;
  option_id?: string;
  base_model: { version?: string; fingerprint: string };
  scope_requirement_ids: string[];          // [đề xuất]
  business_concepts: string[];
  reusable: ReusableDataItem[];
  entities: LogicalEntity[];
  relations: LogicalRelation[];
  physical_mapping_enabled: boolean;
  mappings: PhysicalMappingProposal[];
  layout: ErdLayout;
  decision_ids: string[];
  revision: number;
  history: DataModelRevision[];             // [đề xuất]
  validation?: DataModelValidation;         // [đề xuất]
  candidate_id?: string;                    // [đề xuất]
  limitations: string[];
  status: DataModelStatus;
  stale_reasons?: string[];
  created_by: string; created_at: string; updated_at: string;
};

export type EntityDraft = {
  entity: DataEntity; mode?: EntityMode; requirement_ids?: string[]; evidence_ids?: string[];
  rationale?: string; assumptions?: string[]; assessment?: AiAssessment; owner_service?: string;
};
export type RelationDraft = {
  id?: string; source: string; target: string; cardinality: string; relation_name: string;
  requirement_ids?: string[]; rationale?: string; assessment?: AiAssessment;
};
export type MappingDraft = { entity_id: string; data_store: string; structure?: string; evidence_ids?: string[]; assessment?: AiAssessment; rationale?: string } & Record<string, unknown>;

// ---------------------------------------------------------------- tiện ích

const fail = (code: GovernanceErrorCode, msg: string, detail?: unknown): never => { throw new GovernanceError(code, msg, detail); };
const clone = <T>(x: T): T => structuredClone(x);
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const ROLES: AttributeRole[] = ["pk", "fk", "important"];
const ASSESSMENTS: AiAssessment[] = ["fact", "inference", "assumption", "unknown"];
const MODES: EntityMode[] = ["reuse", "extend", "new"];
const BLOCKING = /^MOD-(SCH|ID|REF)-/;
const fkey = (f: ValidationFinding) => `${f.rule_id}|${f.affected_refs.map((r) => ("type" in r ? `${r.type}/${r.id}` : r.id)).sort().join(",")}|${f.message}`;
// BR5: không sinh chi tiết vật lý.
const PHYSICAL_KEYS = ["type", "data_type", "column_type", "length", "nullable", "default", "index", "indexes", "partition", "partitions", "storage", "tablespace", "engine"];
const ENTITY_KEYS = ["id", "name", "description", "attributes"];
const ATTR_KEYS = ["name", "role", "description"];
const LIVE = (x: { status: ReviewState }) => x.status !== "rejected";
const ACCEPTED = (x: { status: ReviewState }) => x.status === "accepted";

export function emptyModel(project_id: string): ArchitectureModel {
  const cols = ["systems", "applications", "application_components", "services", "service_capabilities", "interfaces", "events",
    "data_entities", "data_stores", "actors", "use_cases", "flows", "flow_steps"];
  return { model_version: "0.2", metadata: { id: project_id, name: project_id, lifecycle: "draft" }, entities: Object.fromEntries(cols.map((c) => [c, []])), relationships: [] } as unknown as ArchitectureModel;
}
export const baseModelOf = (s: BaselineStore, ws: DataModelWorkspace) => (ws.base_model.version ? versionModel(s, ws.base_model.version) : emptyModel(s.project_id));
const dataEntities = (m: ArchitectureModel) => (m.entities.data_entities ?? []) as unknown as DataEntity[];
const entityOf = (m: ArchitectureModel, id: string) => dataEntities(m).find((d) => d.id === id);
const storeOf = (m: ArchitectureModel, id: string) => (m.entities.data_stores ?? []).find((d) => d.id === id);
const serviceOf = (m: ArchitectureModel, id: string) => (m.entities.services ?? []).find((d) => d.id === id);

function editable(ws: DataModelWorkspace) {
  if (ws.status === "submitted" || ws.status === "stale") fail("invalid_state", `Workspace ${ws.id} đang ${ws.status}; không sửa được (tạo workspace mới).`);
}
const getEntity = (ws: DataModelWorkspace, id: string) => ws.entities.find((e) => e.entity.id === id) ?? fail("not_found", `Workspace ${ws.id} không có entity ${id}.`);
const getRelation = (ws: DataModelWorkspace, id: string) => ws.relations.find((r) => r.id === id) ?? fail("not_found", `Workspace ${ws.id} không có quan hệ ${id}.`);

// Kiểm shape DataEntity theo schema + BR5. Role sai (DATA-001) và tên trùng (DATA-002) không chặn lưu: hiện ở issue.
export function checkEntityShape(e: unknown): string[] {
  const p: string[] = [];
  const d = e as Record<string, unknown>;
  if (!d || typeof d !== "object") return ["entity phải là object"];
  if (typeof d.id !== "string" || !ID_RE.test(d.id)) p.push(`id entity không hợp lệ: ${String(d.id)}`);
  if (typeof d.name !== "string" || !d.name.trim()) p.push(`${String(d.id)}: thiếu name`);
  if (d.description !== undefined && typeof d.description !== "string") p.push(`${String(d.id)}: description phải là chuỗi`);
  for (const k of Object.keys(d)) {
    if (PHYSICAL_KEYS.includes(k)) p.push(`${String(d.id)}: không ghi chi tiết vật lý "${k}" (BR5)`);
    else if (!ENTITY_KEYS.includes(k)) p.push(`${String(d.id)}: field "${k}" không có trong DataEntity`);
  }
  if (!Array.isArray(d.attributes)) { p.push(`${String(d.id)}: attributes phải là mảng`); return p; }
  d.attributes.forEach((a, i) => {
    const x = a as Record<string, unknown>;
    if (!x || typeof x !== "object") { p.push(`${String(d.id)}.attributes[${i}] phải là object`); return; }
    if (typeof x.name !== "string" || !x.name.trim()) p.push(`${String(d.id)}.attributes[${i}]: thiếu name`);
    if (x.role !== undefined && typeof x.role !== "string") p.push(`${String(d.id)}.${String(x.name)}: role phải là chuỗi`);
    if (x.description !== undefined && typeof x.description !== "string") p.push(`${String(d.id)}.${String(x.name)}: description phải là chuỗi`);
    for (const k of Object.keys(x)) {
      if (PHYSICAL_KEYS.includes(k)) p.push(`${String(d.id)}.${String(x.name)}: không ghi chi tiết vật lý "${k}" (BR5)`);
      else if (!ATTR_KEYS.includes(k)) p.push(`${String(d.id)}.${String(x.name)}: field "${k}" không có trong DataAttribute`);
    }
  });
  return p;
}
const cleanEntity = (e: DataEntity): DataEntity => ({
  id: e.id, name: e.name.trim(), ...(e.description?.trim() ? { description: e.description.trim() } : {}),
  attributes: e.attributes.map((a) => ({ name: a.name.trim(), ...(a.role !== undefined ? { role: a.role } : {}), ...(a.description?.trim() ? { description: a.description.trim() } : {}) })),
});

// ---------------------------------------------------------------- model của workspace (BR6, BR7)

type Items = Pick<DataModelWorkspace, "entities" | "relations" | "mappings">;
const relId = (ws: { id: string }, kind: "R10" | "R12", entity: string) => `REL-${ws.id}-${kind}-${entity}`;

// FR-11.15: new → create DataEntity (+ R10 nếu có owner); extend → update (before = base); R23 → create; mapping → R12.
export function workspaceChanges(s: BaselineStore, ws: DataModelWorkspace, items: Items, pick: (x: { status: ReviewState }) => boolean, by: string, at: string): ProposedModelChange[] {
  const base = baseModelOf(s, ws);
  let n = 0;
  const out: ProposedModelChange[] = [];
  const push = (target: ProposedModelChange["target"], operation: "create" | "update", after: Record<string, unknown>, rationale: string, before?: unknown) =>
    out.push({
      id: `CHG-${ws.id}-${String(++n).padStart(3, "0")}`, project_id: s.project_id, target, operation, ...(before !== undefined ? { before } : {}),
      after, assertion_ids: [], evidence_ids: [], rationale, validation_findings: [], status: "proposed", created_by: by, created_at: at,
    } as ProposedModelChange);
  for (const e of items.entities.filter(pick)) {
    const why = `${ws.id}: ${e.rationale ?? `${e.mode} ${e.entity.id}`}`;
    if (e.mode === "new") {
      push({ type: "DataEntity", id: e.entity.id }, "create", clone(e.entity), why);
      if (e.owner_service) push({ id: relId(ws, "R10", e.entity.id) }, "create",
        { id: relId(ws, "R10", e.entity.id), type: "owns", source: { type: "Service", id: e.owner_service }, target: { type: "DataEntity", id: e.entity.id } }, `${why} (owner)`);
    } else if (e.mode === "extend") {
      const cur = entityOf(base, e.entity.id);
      push({ type: "DataEntity", id: e.entity.id }, "update", clone(e.entity), why, cur ? clone(cur) : undefined);
    }
  }
  for (const r of items.relations.filter(pick)) {
    push({ id: r.id }, "create", {
      id: r.id, type: "relates-to", source: { type: "DataEntity", id: r.source }, target: { type: "DataEntity", id: r.target },
      attributes: { cardinality: r.cardinality, relation_name: r.relation_name },
    }, `${ws.id}: ${r.rationale ?? `${r.source} ${r.relation_name} ${r.target}`}`);
  }
  for (const m of items.mappings.filter(pick)) {
    const exists = (base.relationships ?? []).some((x) => x.type === "stored-in" && x.source.id === m.entity_id && x.target.id === m.data_store.id);
    if (exists) continue;
    push({ id: relId(ws, "R12", m.entity_id) }, "create", {
      id: relId(ws, "R12", m.entity_id), type: "stored-in", source: { type: "DataEntity", id: m.entity_id }, target: m.data_store,
    }, `${ws.id}: ${m.rationale ?? `${m.entity_id} lưu ở ${m.data_store.id}`}${m.structure ? ` (${m.structure})` : ""}`);
  }
  return out;
}
const toArch = (p: ProposedModelChange): ArchitectureChange => ({
  id: p.id, target: p.target, operation: p.operation, ...(p.before !== undefined ? { before: p.before } : {}), ...(p.after !== undefined ? { after: p.after } : {}),
  assertion_ids: p.assertion_ids, evidence_ids: p.evidence_ids, rationale: p.rationale,
});
function modelFor(s: BaselineStore, ws: DataModelWorkspace, items: Items, scope: "live" | "accepted"): { model: ArchitectureModel; problems: ChangeProblem[]; changes: ProposedModelChange[] } {
  const changes = workspaceChanges(s, ws, items, scope === "live" ? LIVE : ACCEPTED, "-", "-");
  const r = applyChanges(baseModelOf(s, ws), changes.map(toArch));
  return { model: r.model, problems: r.problems, changes };
}
// Model ứng viên: "live" gồm cả item proposed (cho ERD, issue); "accepted" là phần sẽ chuyển governance.
export const workspaceModel = (s: BaselineStore, ws: DataModelWorkspace, scope: "live" | "accepted" = "live") => modelFor(s, ws, ws, scope);

// Áp item lên base + validate draft; lỗi apply hoặc lỗi schema/ID/ref mới phát sinh → chặn lưu.
function guard(s: BaselineStore, ws: DataModelWorkspace, items: Items, baseline?: Baseline) {
  const { model, problems, changes } = modelFor(s, ws, items, "live");
  if (problems.length) fail("invalid", `Workspace ${ws.id} không áp được lên model nền: ${problems.map((p) => `${p.change_id} ${p.kind}: ${p.message}`).join("; ")}.`, problems);
  if (!changes.length) return;
  const base = baseModelOf(s, ws);
  const before = new Set(validate(base, { profile: "draft", baseline }).findings.filter((f) => BLOCKING.test(f.rule_id)).map(fkey));
  const bad = validate(model, { profile: "draft", baseline }).findings.filter((f) => BLOCKING.test(f.rule_id) && f.severity === "ERROR" && !before.has(fkey(f)));
  if (bad.length) fail("invalid", `Model ứng viên sai schema/ID/tham chiếu: ${bad.map((f) => `${f.rule_id} ${f.message}`).slice(0, 5).join("; ")}.`, bad);
}

// Mỗi lần sửa nội dung: lưu snapshot, tăng revision, bỏ kết quả validate cũ.
function commit(s: BaselineStore, ws: DataModelWorkspace, next: Items, actor: Actor, now: Date, action: string, rationale: string, note?: string, baseline?: Baseline): DataModelWorkspace {
  editable(ws);
  guard(s, ws, next, baseline);
  const out = clone(ws);
  out.history.push({ revision: ws.revision, entities: clone(ws.entities), relations: clone(ws.relations), mappings: clone(ws.mappings), edited_by: actor.id, edited_at: now.toISOString(), ...(note ? { note } : {}) });
  out.entities = next.entities; out.relations = next.relations; out.mappings = next.mappings;
  out.revision = ws.revision + 1;
  out.updated_at = now.toISOString();
  delete out.validation;
  recordAudit(s, actor, action, { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: `r${out.revision} ${rationale}${note ? `: ${note}` : ""}` });
  return out;
}
const items = (ws: DataModelWorkspace): Items => ({ entities: clone(ws.entities), relations: clone(ws.relations), mappings: clone(ws.mappings) });

// ---------------------------------------------------------------- FR-11.01 / 11.02 workspace

export type CreateDataModelInput = {
  id: string; name: string; set: RequirementSet; context: ArchitectureContextPackage;
  option?: { id: string; status: string; workspace_id?: string };
  business_concepts?: string[];
};

export function createDataModel(s: BaselineStore, input: CreateDataModelInput, actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now);
  const { set, context: ctx } = input;
  if (!input.id || !ID_RE.test(input.id)) fail("invalid", `ID workspace "${input.id}" không hợp lệ.`);
  if (!input.name?.trim()) fail("invalid", "Thiếu tên workspace.");
  if (set.project_id !== s.project_id || ctx.project_id !== s.project_id) fail("invalid", `Requirement set và context package phải thuộc ${s.project_id}.`);
  const usable = usableItems(ctx);
  if (ctx.requirement_set.id !== set.id || ctx.requirement_set.version !== set.version) {
    fail("invalid_state", `Context ${ctx.id} dựng trên ${ctx.requirement_set.id} v${ctx.requirement_set.version}; set hiện là ${set.id} v${set.version}. Chạy lại context.`);
  }
  if (input.option && input.option.status !== "selected") fail("invalid_state", `Option ${input.option.id} đang ${input.option.status}; chỉ gắn data model với option đã chọn.`);
  const limitations: string[] = [];
  const scope: string[] = [];
  for (const id of ctx.scope.requirement_ids) {
    const r = set.requirements.find((x) => x.id === id);
    if (r && (r.status === "accepted" || r.status === "proposed")) scope.push(id);
    else limitations.push(`${id} không dùng cho data model (${r ? r.status : "không có trong set"}).`);
  }
  if (!scope.length) fail("invalid", "Không còn requirement accepted/proposed nào trong scope của context.");
  const version = currentApproved(s)?.version;
  if (!version) limitations.push("Chưa có baseline approved: mô hình trên model rỗng; cần version base trước khi chuyển governance.");
  const base = version ? versionModel(s, version) : emptyModel(s.project_id);
  const reusable: ReusableDataItem[] = [];
  const entities: LogicalEntity[] = [];
  for (const i of usable) {
    if (i.kind !== "data_entity" && i.kind !== "data_store") continue;
    if (!("type" in i.ref)) continue;
    const matched = i.requirement_ids.filter((r) => scope.includes(r));
    reusable.push({ ref: clone(i.ref), source_project_id: i.source_project_id, ...(i.source_project_id === s.project_id && version ? { source_version: version } : {}), matched_requirement_ids: matched, context_item_id: i.id });
    if (i.kind !== "data_entity" || !matched.length) continue;
    const cur = i.source_project_id === s.project_id ? entityOf(base, i.ref.id) : undefined;
    if (!cur) { limitations.push(`${i.ref.id} (${i.source_project_id}) không có trong model nền; chỉ tham khảo, không tái sử dụng theo ID (BR8).`); continue; }
    if (entities.some((e) => e.entity.id === cur.id)) continue;
    entities.push({
      entity: clone(cur), mode: "reuse", origin: "source", assessment: "fact", requirement_ids: matched, evidence_ids: [],
      rationale: `Context ${ctx.id} item ${i.id}`, assumptions: [], status: "proposed",
    });
  }
  const at = now.toISOString();
  const ws: DataModelWorkspace = {
    id: input.id, project_id: s.project_id, name: input.name.trim(),
    requirement_set: { id: set.id, version: set.version }, context_package_id: ctx.id,
    ...(input.option ? { option_id: input.option.id } : {}),
    base_model: { ...(version ? { version } : {}), fingerprint: modelFingerprint(base) },
    scope_requirement_ids: scope,
    business_concepts: [...new Set((input.business_concepts ?? []).map((c) => c.trim()).filter(Boolean))],
    reusable, entities, relations: [], physical_mapping_enabled: false, mappings: [], layout: { positions: {}, hidden: [] },
    decision_ids: [], revision: 1, history: [], limitations, status: "drafting",
    created_by: actor.id, created_at: at, updated_at: at,
  };
  recordAudit(s, actor, "datamodel.create", { kind: "DataModelWorkspace", id: ws.id }, now, {
    ...(version ? { related_version: version } : {}), rationale: `${set.id} v${set.version}, ${ctx.id}${input.option ? `, ${input.option.id}` : ""}; ${entities.length} entity tái sử dụng`,
  });
  return ws;
}

export function setConcepts(s: BaselineStore, ws: DataModelWorkspace, concepts: string[], actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  editable(ws);
  const out = clone(ws);
  out.business_concepts = [...new Set(concepts.map((c) => c.trim()).filter(Boolean))];
  out.updated_at = now.toISOString();
  recordAudit(s, actor, "datamodel.concepts", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: out.business_concepts.join(", ") });
  return out;
}

// ---------------------------------------------------------------- FR-11.03..11.05, 11.08 entity + quan hệ

export type AddOptions = { baseline?: Baseline; origin?: Origin; note?: string };
const permFor = (actor: Actor, o: AddOptions) => (actor.kind === "human" && o.origin !== "ai" ? "model.edit" : "change.propose");
const originFor = (actor: Actor, o: AddOptions): Origin => o.origin ?? (actor.kind === "human" ? "manual" : "ai");

function buildEntity(s: BaselineStore, ws: DataModelWorkspace, d: EntityDraft, origin: Origin): LogicalEntity {
  const p = checkEntityShape(d?.entity);
  const mode = d?.mode ?? "new";
  if (!MODES.includes(mode)) p.push(`mode phải là ${MODES.join("|")}`);
  if (d?.assessment && !ASSESSMENTS.includes(d.assessment)) p.push(`assessment phải là ${ASSESSMENTS.join("|")}`);
  if (p.length) fail("invalid", `Entity không hợp lệ: ${p.join("; ")}.`, p);
  const base = baseModelOf(s, ws);
  const id = d.entity.id;
  const cur = entityOf(base, id);
  if (mode === "new" && buildCtx(base, []).entities.has(id)) fail("conflict", `${id} đã có trong model nền; dùng mode reuse/extend (BR8).`);
  if (mode !== "new" && !cur) fail("not_found", `${id} không có trong model nền; mode ${mode} cần DataEntity có sẵn.`);
  if (d.owner_service !== undefined) {
    if (mode !== "new") fail("invalid", "owner_service chỉ dùng cho entity mới (owner hiện có giữ nguyên trong model).");
    if (!serviceOf(base, d.owner_service)) fail("not_found", `Service ${d.owner_service} không có trong model nền.`);
  }
  const unknown = (d.requirement_ids ?? []).filter((r) => !ws.scope_requirement_ids.includes(r));
  if (unknown.length) fail("invalid", `Requirement ngoài scope workspace: ${unknown.join(", ")}.`);
  const entity = mode === "reuse" ? clone(cur!) : cleanEntity(d.entity);
  return {
    entity, mode, origin, assessment: d.assessment ?? (origin === "ai" ? "inference" : "fact"),
    requirement_ids: d.requirement_ids ?? [], evidence_ids: d.evidence_ids ?? [],
    ...(d.rationale?.trim() ? { rationale: d.rationale.trim() } : {}), assumptions: (d.assumptions ?? []).filter((a) => a?.trim()),
    ...(d.owner_service ? { owner_service: d.owner_service } : {}), status: "proposed",
  };
}

export function addEntity(s: BaselineStore, ws: DataModelWorkspace, d: EntityDraft, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, permFor(actor, o), now);
  editable(ws);
  const origin = originFor(actor, o);
  const le = buildEntity(s, ws, d, origin);
  if (ws.entities.some((e) => e.entity.id === le.entity.id)) fail("conflict", `Workspace đã có entity ${le.entity.id}.`);
  const next = items(ws);
  next.entities.push(le);
  return commit(s, ws, next, actor, now, "datamodel.entity.add", `${le.entity.id} (${le.mode}, ${origin})`, o.note, o.baseline);
}

export type EntityPatch = Partial<Pick<DataEntity, "name" | "description" | "attributes">> & {
  rationale?: string; assumptions?: string[]; requirement_ids?: string[]; owner_service?: string;
};
// FR-11.08: human sửa entity. Entity reuse bị sửa nội dung → extend (update DataEntity có sẵn, giữ ID).
export function editEntity(s: BaselineStore, ws: DataModelWorkspace, id: string, patch: EntityPatch, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  editable(ws);
  const next = items(ws);
  const i = next.entities.findIndex((e) => e.entity.id === id);
  if (i < 0) fail("not_found", `Workspace ${ws.id} không có entity ${id}.`);
  const cur = next.entities[i];
  const entity = { ...cur.entity, ...(patch.name !== undefined ? { name: patch.name } : {}), ...(patch.description !== undefined ? { description: patch.description } : {}), ...(patch.attributes !== undefined ? { attributes: patch.attributes } : {}) };
  const content = patch.name !== undefined || patch.description !== undefined || patch.attributes !== undefined;
  const mode: EntityMode = cur.mode === "reuse" && content ? "extend" : cur.mode;
  const le = buildEntity(s, ws, {
    entity, mode, requirement_ids: patch.requirement_ids ?? cur.requirement_ids, evidence_ids: cur.evidence_ids,
    rationale: patch.rationale ?? cur.rationale, assumptions: patch.assumptions ?? cur.assumptions, assessment: cur.assessment,
    ...((patch.owner_service ?? cur.owner_service) ? { owner_service: patch.owner_service ?? cur.owner_service } : {}),
  }, cur.origin);
  next.entities[i] = { ...le, status: cur.status, ...(cur.note ? { note: cur.note } : {}) };
  return commit(s, ws, next, actor, now, "datamodel.entity.edit", `${id}${mode !== cur.mode ? ` ${cur.mode}→${mode}` : ""}`, o.note, o.baseline);
}

export function removeEntity(s: BaselineStore, ws: DataModelWorkspace, id: string, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  getEntity(ws, id);
  const next = items(ws);
  next.entities = next.entities.filter((e) => e.entity.id !== id);
  const dropped = next.relations.filter((r) => r.source === id || r.target === id).map((r) => r.id);
  next.relations = next.relations.filter((r) => !dropped.includes(r.id));
  next.mappings = next.mappings.filter((m) => m.entity_id !== id);
  const out = commit(s, ws, next, actor, now, "datamodel.entity.remove", `${id}${dropped.length ? ` (+ ${dropped.join(",")})` : ""}`, o.note, o.baseline);
  delete out.layout.positions[id];
  out.layout.hidden = out.layout.hidden.filter((h) => h !== id);
  return out;
}

function freeRelId(ws: DataModelWorkspace): string {
  for (let n = ws.relations.length + 1; ; n++) {
    const id = `REL-${ws.id}-${String(n).padStart(3, "0")}`;
    if (!ws.relations.some((r) => r.id === id)) return id;
  }
}
function buildRelation(s: BaselineStore, ws: DataModelWorkspace, d: RelationDraft, origin: Origin, keepId?: string): LogicalRelation {
  const p: string[] = [];
  const id = keepId ?? d?.id ?? freeRelId(ws);
  if (!ID_RE.test(id)) p.push(`id quan hệ không hợp lệ: ${id}`);
  const base = baseModelOf(s, ws);
  const known = (x: string) => ws.entities.some((e) => e.entity.id === x && LIVE(e)) || !!entityOf(base, x);
  for (const k of ["source", "target"] as const) {
    if (typeof d?.[k] !== "string" || !d[k]) p.push(`thiếu ${k}`);
    else if (!known(d[k])) p.push(`${k} ${d[k]} không phải DataEntity trong workspace hoặc model nền`);
  }
  if (!CARDINALITIES.includes(d?.cardinality as Cardinality)) p.push(`cardinality phải là ${CARDINALITIES.join("|")}`);
  if (typeof d?.relation_name !== "string") p.push("thiếu relation_name (R23 bắt buộc)");
  if (d?.assessment && !ASSESSMENTS.includes(d.assessment)) p.push(`assessment phải là ${ASSESSMENTS.join("|")}`);
  if (!keepId && (ws.relations.some((r) => r.id === id) || (base.relationships ?? []).some((r) => r.id === id))) p.push(`quan hệ ${id} đã có`);
  if (p.length) fail("invalid", `Quan hệ không hợp lệ: ${p.join("; ")}.`, p);
  const unknown = (d.requirement_ids ?? []).filter((r) => !ws.scope_requirement_ids.includes(r));
  if (unknown.length) fail("invalid", `Requirement ngoài scope workspace: ${unknown.join(", ")}.`);
  return {
    id, source: d.source, target: d.target, cardinality: d.cardinality as Cardinality, relation_name: d.relation_name.trim(),
    origin, assessment: d.assessment ?? (origin === "ai" ? "inference" : "fact"), requirement_ids: d.requirement_ids ?? [],
    ...(d.rationale?.trim() ? { rationale: d.rationale.trim() } : {}), status: "proposed",
  };
}

export function addRelation(s: BaselineStore, ws: DataModelWorkspace, d: RelationDraft, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, permFor(actor, o), now);
  editable(ws);
  const origin = originFor(actor, o);
  const r = buildRelation(s, ws, d, origin);
  const next = items(ws);
  next.relations.push(r);
  return commit(s, ws, next, actor, now, "datamodel.relation.add", `${r.id} ${r.source} ${r.cardinality} ${r.target} (${origin})`, o.note, o.baseline);
}

export function editRelation(s: BaselineStore, ws: DataModelWorkspace, id: string, patch: Partial<RelationDraft>, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  editable(ws);
  const cur = getRelation(ws, id);
  const next = items(ws);
  const r = buildRelation(s, ws, {
    source: patch.source ?? cur.source, target: patch.target ?? cur.target, cardinality: patch.cardinality ?? cur.cardinality,
    relation_name: patch.relation_name ?? cur.relation_name, requirement_ids: patch.requirement_ids ?? cur.requirement_ids,
    rationale: patch.rationale ?? cur.rationale, assessment: cur.assessment,
  }, cur.origin, id);
  next.relations = next.relations.map((x) => (x.id === id ? { ...r, status: cur.status, ...(cur.note ? { note: cur.note } : {}) } : x));
  return commit(s, ws, next, actor, now, "datamodel.relation.edit", id, o.note, o.baseline);
}

export function removeRelation(s: BaselineStore, ws: DataModelWorkspace, id: string, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  getRelation(ws, id);
  const next = items(ws);
  next.relations = next.relations.filter((r) => r.id !== id);
  return commit(s, ws, next, actor, now, "datamodel.relation.remove", id, o.note, o.baseline);
}

// Human có change.review duyệt entity / quan hệ / mapping (id entity, id quan hệ hoặc id mapping).
export function reviewDataItems(s: BaselineStore, ws: DataModelWorkspace, ids: string[], state: Exclude<ReviewState, "proposed">, actor: Actor, now: Date, note?: string): DataModelWorkspace {
  requirePermission(s, actor, "change.review", now, true);
  editable(ws);
  if (!ids.length) fail("invalid", "Chưa chọn item nào.");
  if (state === "rejected" && !note?.trim()) fail("invalid", "Loại item cần ghi lý do (--note).");
  const out = clone(ws);
  for (const id of ids) {
    const x: { status: ReviewState; note?: string } = out.entities.find((e) => e.entity.id === id) ?? out.relations.find((r) => r.id === id)
      ?? out.mappings.find((m) => m.id === id) ?? fail("not_found", `Không có entity/quan hệ/mapping ${id}.`);
    x.status = state;
    if (note) x.note = note;
  }
  // Entity mới bị loại kéo theo quan hệ/mapping trỏ tới nó (không để tham chiếu treo).
  if (state === "rejected") {
    const gone = new Set(out.entities.filter((e) => ids.includes(e.entity.id) && e.mode === "new").map((e) => e.entity.id));
    for (const x of [...out.relations.filter((r) => gone.has(r.source) || gone.has(r.target)), ...out.mappings.filter((m) => gone.has(m.entity_id))]) {
      if (x.status !== "rejected") { x.status = "rejected"; x.note = `Entity bị loại: ${note}`; }
    }
  }
  guard(s, out, out);
  out.updated_at = now.toISOString();
  delete out.validation;
  recordAudit(s, actor, "datamodel.review", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: `${ids.join(",")} → ${state}${note ? `: ${note}` : ""}` });
  return out;
}

// FR-11.08: bố cục ERD lưu riêng; không đổi revision, không đổi model (BR6).
export function setLayout(s: BaselineStore, ws: DataModelWorkspace, layout: Partial<ErdLayout>, actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now);
  editable(ws);
  const p: string[] = [];
  const ids = new Set(workspaceDataIds(s, ws));
  for (const [k, v] of Object.entries(layout.positions ?? {})) {
    if (!ids.has(k)) p.push(`${k} không phải DataEntity của ERD`);
    if (typeof v?.x !== "number" || typeof v?.y !== "number") p.push(`${k}: cần {x, y} là số`);
  }
  for (const h of layout.hidden ?? []) if (!ids.has(h)) p.push(`${h} không phải DataEntity của ERD`);
  if (p.length) fail("invalid", `Bố cục không hợp lệ: ${p.join("; ")}.`, p);
  const out = clone(ws);
  out.layout = { positions: { ...ws.layout.positions, ...(layout.positions ?? {}) }, hidden: layout.hidden ?? ws.layout.hidden };
  recordAudit(s, actor, "datamodel.layout", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: `${Object.keys(layout.positions ?? {}).length} vị trí, ${out.layout.hidden.length} ẩn` });
  return out;
}
const workspaceDataIds = (s: BaselineStore, ws: DataModelWorkspace) => dataEntities(workspaceModel(s, ws).model).map((d) => d.id);

// ---------------------------------------------------------------- FR-11.10 / 11.11 mapping vật lý

export function setPhysicalMapping(s: BaselineStore, ws: DataModelWorkspace, enabled: boolean, actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  editable(ws);
  const out = clone(ws);
  out.physical_mapping_enabled = enabled;
  out.updated_at = now.toISOString();
  recordAudit(s, actor, "datamodel.physical", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: enabled ? "bật mapping vật lý" : "tắt mapping vật lý" });
  return out;
}

export function proposeMapping(s: BaselineStore, ws: DataModelWorkspace, d: MappingDraft, actor: Actor, now: Date, o: AddOptions = {}): DataModelWorkspace {
  requirePermission(s, actor, permFor(actor, o), now);
  editable(ws);
  if (!ws.physical_mapping_enabled) fail("invalid_state", `Workspace ${ws.id} chưa bật mapping vật lý (FR-11.11); data model đang ở mức logic.`);
  const p: string[] = [];
  const allowed = ["entity_id", "data_store", "structure", "evidence_ids", "assessment", "rationale"];
  for (const k of Object.keys(d ?? {})) {
    if (PHYSICAL_KEYS.includes(k)) p.push(`không ghi chi tiết vật lý "${k}" (BR5)`);
    else if (!allowed.includes(k)) p.push(`field "${k}" không có trong mapping`);
  }
  const base = baseModelOf(s, ws);
  const model = workspaceModel(s, ws).model;
  if (!d?.entity_id || !entityOf(model, d.entity_id)) p.push(`entity ${d?.entity_id} không có trong workspace/model nền`);
  if (!d?.data_store || !storeOf(base, d.data_store)) p.push(`DataStore ${d?.data_store} không có trong model nền`);
  if (d?.structure !== undefined && (typeof d.structure !== "string" || !d.structure.trim())) p.push("structure phải là chuỗi (tên bảng/bucket/collection)");
  if (d?.assessment && !ASSESSMENTS.includes(d.assessment)) p.push(`assessment phải là ${ASSESSMENTS.join("|")}`);
  if (ws.mappings.some((m) => m.entity_id === d?.entity_id && LIVE(m))) p.push(`${d.entity_id} đã có mapping chưa loại`);
  if (p.length) fail("invalid", `Mapping không hợp lệ: ${p.join("; ")}.`, p);
  const origin = originFor(actor, o);
  let n = ws.mappings.length + 1;
  while (ws.mappings.some((m) => m.id === `PM-${String(n).padStart(3, "0")}`)) n++;
  const next = items(ws);
  next.mappings.push({
    id: `PM-${String(n).padStart(3, "0")}`, entity_id: d.entity_id, data_store: { type: "DataStore", id: d.data_store },
    ...(d.structure ? { structure: d.structure.trim() } : {}), evidence_ids: d.evidence_ids ?? [],
    assessment: d.assessment ?? (origin === "ai" ? "inference" : "fact"), origin, ...(d.rationale?.trim() ? { rationale: d.rationale.trim() } : {}), status: "proposed",
  });
  return commit(s, ws, next, actor, now, "datamodel.mapping.add", `${d.entity_id} → ${d.data_store} (${origin})`, o.note, o.baseline);
}

// ---------------------------------------------------------------- FR-11.06 issue

export function dataModelIssues(s: BaselineStore, ws: DataModelWorkspace, o: { baseline?: Baseline; scope?: "live" | "accepted"; profile?: "draft" | "review" } = {}): DataModelIssue[] {
  const scope = o.scope ?? "live";
  const pick = scope === "live" ? LIVE : ACCEPTED;
  const ents = ws.entities.filter(pick);
  const rels = ws.relations.filter(pick);
  const own = new Set(ents.map((e) => e.entity.id));
  const out: Omit<DataModelIssue, "id">[] = [];
  const { model } = workspaceModel(s, ws, scope);
  for (const { entity: d } of ents) {
    for (const a of d.attributes) if (a.role !== undefined && !ROLES.includes(a.role)) {
      out.push({ kind: "invalid_role", rule_id: "DATA-001", severity: "ERROR", targets: [d.id], message: `${d.id}.${a.name} có role "${a.role}"; chỉ dùng pk|fk|important.` });
    }
    const names = d.attributes.map((a) => a.name);
    for (const n of new Set(names.filter((x, i) => names.indexOf(x) !== i))) {
      out.push({ kind: "duplicate_attribute", rule_id: "DATA-002", severity: "ERROR", targets: [d.id], message: `${d.id} có attribute trùng tên: ${n}.` });
    }
    if (!d.attributes.some((a) => a.role === "pk")) out.push({ kind: "missing_pk", severity: "WARNING", targets: [d.id], message: `${d.id} chưa xác định khoá chính (pk).` });
    const same = dataEntities(model).filter((x) => x.id !== d.id && x.name.trim().toLowerCase() === d.name.trim().toLowerCase());
    if (same.length) out.push({ kind: "duplicate_entity", severity: "WARNING", targets: [d.id, ...same.map((x) => x.id)], message: `${d.id} trùng tên "${d.name}" với ${same.map((x) => x.id).join(", ")}; kiểm tra có phải cùng khái niệm (tái sử dụng thay vì tạo mới).` });
  }
  // DATA-004 theo heuristic của R1, profile review (WARNING) mặc định.
  const rep = validate(model, { profile: o.profile ?? "review", baseline: o.baseline });
  for (const f of rep.findings) {
    if (f.rule_id !== "DATA-004") continue;
    const t = f.affected_refs.map((r) => r.id).filter((id) => own.has(id));
    if (t.length) out.push({ kind: "fk_unresolved", rule_id: "DATA-004", severity: f.severity, targets: t, message: f.message });
  }
  for (const r of rels) {
    if (r.source === r.target) out.push({ kind: "self_relation", severity: "ERROR", targets: [r.id, r.source], message: `${r.id}: R23 không cho phép entity tự quan hệ với chính nó (${r.source}).` });
    if (!r.relation_name.trim()) out.push({ kind: "relation_incomplete", severity: "ERROR", targets: [r.id], message: `${r.id}: thiếu relation_name (R23 bắt buộc).` });
    if (r.cardinality === "unknown") out.push({ kind: "relation_incomplete", severity: "WARNING", targets: [r.id], message: `${r.id}: cardinality chưa xác định (unknown).` });
    if (!own.has(r.source) && !entityOf(model, r.source) || !own.has(r.target) && !entityOf(model, r.target)) {
      out.push({ kind: "relation_incomplete", severity: "ERROR", targets: [r.id], message: `${r.id}: đầu quan hệ không còn trong model (${r.source} → ${r.target}); entity bị loại?` });
    }
  }
  // Attribute thường (không pk/fk) cùng tên ở nhiều entity của workspace: nghĩa có thể khác.
  const byName = new Map<string, string[]>();
  for (const { entity: d } of ents) for (const a of d.attributes) {
    if (a.role === "pk" || a.role === "fk") continue;
    const k = a.name.trim().toLowerCase();
    byName.set(k, [...(byName.get(k) ?? []), d.id]);
  }
  for (const [n, ids] of byName) if (new Set(ids).size > 1) {
    out.push({ kind: "same_name_attribute", severity: "INFO", targets: [...new Set(ids)], message: `Attribute "${n}" có ở ${[...new Set(ids)].join(", ")}; xác nhận cùng nghĩa.` });
  }
  return out.map((x, i) => ({ id: `DMI-${String(i + 1).padStart(3, "0")}`, ...x }));
}

// ---------------------------------------------------------------- FR-11.07 / 11.09 ERD

// Chiếu model: giữ DataEntity được chọn (trừ hidden) và R23 giữa chúng. V06 chỉ đọc DataEntity + R23.
function projectErd(m: ArchitectureModel, keep?: string[], hidden: string[] = []): ArchitectureModel {
  const out = clone(m);
  const want = (id: string) => (!keep?.length || keep.includes(id)) && !hidden.includes(id);
  out.entities = { ...out.entities, data_entities: dataEntities(m).filter((d) => want(d.id)) as unknown as AnyEntity[] };
  out.relationships = (m.relationships ?? []).filter((r) => r.type !== "relates-to" || (want(r.source.id) && want(r.target.id)));
  return out;
}
export type ErdOptions = { baseline: Baseline; entities?: string[]; workspace_only?: boolean; ignore_layout?: boolean };
export function erdScope(s: BaselineStore, ws: DataModelWorkspace, o: Pick<ErdOptions, "entities" | "workspace_only">): string[] | undefined {
  if (o.entities?.length) {
    const ids = new Set(workspaceDataIds(s, ws));
    const bad = o.entities.filter((e) => !ids.has(e));
    if (bad.length) fail("not_found", `Không có DataEntity: ${bad.join(", ")}.`);
    return o.entities;
  }
  if (!o.workspace_only) return undefined;
  // Entity của workspace + entity nối trực tiếp qua R23.
  const own = new Set(ws.entities.filter(LIVE).map((e) => e.entity.id));
  const m = workspaceModel(s, ws).model;
  const out = new Set(own);
  for (const r of m.relationships ?? []) if (r.type === "relates-to" && (own.has(r.source.id) || own.has(r.target.id))) { out.add(r.source.id); out.add(r.target.id); }
  return [...out];
}
export function erdView(s: BaselineStore, ws: DataModelWorkspace, o: ErdOptions): GeneratedView {
  const keep = erdScope(s, ws, o);
  const m = projectErd(workspaceModel(s, ws).model, keep, o.ignore_layout ? [] : ws.layout.hidden);
  return generateViews(buildCtx(m, o.baseline.catalogue), { views: ["V06"] })[0];
}

// FR-11.09: ERD đã lưu so với ERD sinh lại từ model canonical của workspace.
export function checkErdSync(s: BaselineStore, ws: DataModelWorkspace, content: string, o: ErdOptions): DataModelIssue[] {
  const stored = canonical(parseView(content));
  const fresh = canonical(parseView(erdView(s, ws, o).content));
  const out: DataModelIssue[] = [];
  const push = (line: string, msg: string) => out.push({ id: `DMI-S${String(out.length + 1).padStart(3, "0")}`, kind: "model_mismatch", severity: "WARNING", targets: [line], message: msg });
  for (const x of stored) if (!fresh.has(x)) push(x, `ERD có "${x}" nhưng model của workspace không có (ERD cũ hoặc sửa tay).`);
  for (const x of fresh) if (!stored.has(x)) push(x, `Model của workspace có "${x}" nhưng ERD chưa có (cần sinh lại).`);
  return out;
}

// ---------------------------------------------------------------- FR-11.12 quyết định

export type DataDecisionInput = { id: string; title: string; decision: string; rationale: string[]; consequences?: string[]; entity_ids?: string[] };
export function recordDataDecision(s: BaselineStore, ws: DataModelWorkspace, x: DataDecisionInput, actor: Actor, now: Date): { workspace: DataModelWorkspace; decision: ArchitectureDecision } {
  editable(ws);
  for (const id of x.entity_ids ?? []) getEntity(ws, id);
  const ents = (x.entity_ids?.length ? ws.entities.filter((e) => x.entity_ids!.includes(e.entity.id)) : ws.entities.filter(LIVE));
  const context = [
    `Data model ${ws.id} "${ws.name}" r${ws.revision}, ${ws.requirement_set.id} v${ws.requirement_set.version}, context ${ws.context_package_id}, base ${ws.base_model.version ?? "greenfield"}${ws.option_id ? `, option ${ws.option_id}` : ""}.`,
    `Entity: ${ents.map((e) => `${e.entity.id} (${e.mode}, ${e.origin}, ${e.status})`).join(", ") || "không có"}.`,
  ].join(" ");
  const consequences = [...(x.consequences ?? []), ...ents.flatMap((e) => e.assumptions.map((a) => `Giả định ${e.entity.id}: ${a}`))];
  const adr = addDecision(s, {
    id: x.id, title: x.title, status: "proposed", date: now.toISOString().slice(0, 10), context, decision: x.decision, rationale: x.rationale, consequences,
  }, actor, now);
  const out = clone(ws);
  out.decision_ids.push(adr.id);
  out.updated_at = now.toISOString();
  recordAudit(s, actor, "datamodel.decision", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: adr.id });
  return { workspace: out, decision: adr };
}

// ---------------------------------------------------------------- FR-11.13 diff

type RelSnap = { id: string; source: string; target: string; cardinality: string; relation_name: string };
type Snap = { entities: DataEntity[]; relations: RelSnap[] };
const snapOf = (m: ArchitectureModel): Snap => ({
  entities: dataEntities(m),
  relations: (m.relationships ?? []).filter((r) => r.type === "relates-to").map((r: Relationship) => ({
    id: r.id, source: r.source.id, target: r.target.id, cardinality: String(r.attributes?.cardinality ?? ""), relation_name: String(r.attributes?.relation_name ?? ""),
  })),
});
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function diffSnaps(a: Snap, b: Snap, from: string, to: string): DataModelDiff {
  const ea = new Map(a.entities.map((e) => [e.id, e])), eb = new Map(b.entities.map((e) => [e.id, e]));
  const ra = new Map(a.relations.map((r) => [r.id, r])), rb = new Map(b.relations.map((r) => [r.id, r]));
  const changed = [...eb.keys()].filter((k) => ea.has(k) && !eq(ea.get(k), eb.get(k)));
  return {
    from, to,
    entities: { added: [...eb.keys()].filter((k) => !ea.has(k)), removed: [...ea.keys()].filter((k) => !eb.has(k)), changed },
    attributes: changed.map((id) => {
      const xa = new Map(ea.get(id)!.attributes.map((x) => [x.name, x])), xb = new Map(eb.get(id)!.attributes.map((x) => [x.name, x]));
      return {
        entity_id: id, added: [...xb.keys()].filter((k) => !xa.has(k)), removed: [...xa.keys()].filter((k) => !xb.has(k)),
        changed: [...xb.keys()].filter((k) => xa.has(k) && !eq(xa.get(k), xb.get(k))),
      };
    }),
    relations: { added: [...rb.keys()].filter((k) => !ra.has(k)), removed: [...ra.keys()].filter((k) => !rb.has(k)), changed: [...rb.keys()].filter((k) => ra.has(k) && !eq(ra.get(k), rb.get(k))) },
  };
}
const itemsAt = (ws: DataModelWorkspace, rev: number): Items => {
  if (rev === ws.revision) return ws;
  return ws.history.find((h) => h.revision === rev) ?? fail("not_found", `Workspace ${ws.id} không có revision ${rev} (hiện r${ws.revision}).`);
};
// side: "base" (model nền) hoặc số revision của workspace. So phần data của model đã áp item chưa bị loại.
export function diffDataModel(s: BaselineStore, ws: DataModelWorkspace, from: "base" | number, to: "base" | number = ws.revision): DataModelDiff {
  const snap = (x: "base" | number) => snapOf(x === "base" ? baseModelOf(s, ws) : modelFor(s, ws, itemsAt(ws, x), "live").model);
  const label = (x: "base" | number) => (x === "base" ? (ws.base_model.version ?? "greenfield") : `rev:${x}`);
  return diffSnaps(snap(from), snap(to), label(from), label(to));
}

// ---------------------------------------------------------------- FR-11.14 export

export type DataModelExport = {
  workspace: { id: string; revision: number; base_version?: string; scope: "live" | "accepted" };
  data: { data_entities: DataEntity[]; data_stores: AnyEntity[]; relationships: Relationship[] };
  erd: GeneratedView;
};
// Phần data của model ứng viên: DataEntity, DataStore, R10/R11/R12/R23. Đi kèm ERD V06 cùng phạm vi.
export function exportDataModel(s: BaselineStore, ws: DataModelWorkspace, o: ErdOptions & { scope?: "live" | "accepted" }): DataModelExport {
  const scope = o.scope ?? "live";
  const keep = erdScope(s, ws, o);
  const m = workspaceModel(s, ws, scope).model;
  const ents = dataEntities(m).filter((d) => !keep || keep.includes(d.id));
  const ids = new Set(ents.map((d) => d.id));
  const rels = (m.relationships ?? []).filter((r) => ["owns", "accesses", "stored-in", "relates-to"].includes(r.type)
    && (r.type === "relates-to" ? ids.has(r.source.id) && ids.has(r.target.id) : ids.has(r.target.id) || ids.has(r.source.id)));
  const stores = new Set(rels.filter((r) => r.type === "stored-in" || r.type === "accesses").map((r) => r.target.id));
  const erd = generateViews(buildCtx(projectErd(m, keep, o.ignore_layout ? [] : ws.layout.hidden), o.baseline.catalogue), { views: ["V06"] })[0];
  return {
    workspace: { id: ws.id, revision: ws.revision, ...(ws.base_model.version ? { base_version: ws.base_model.version } : {}), scope },
    data: { data_entities: ents, data_stores: (m.entities.data_stores ?? []).filter((d) => stores.has(d.id)), relationships: rels },
    erd,
  };
}

// ---------------------------------------------------------------- validate + FR-11.15 governance

export function startReview(s: BaselineStore, ws: DataModelWorkspace, actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.edit", now, true);
  editable(ws);
  if (ws.status === "in_review") return ws;
  if (!ws.entities.length && !ws.relations.length) fail("invalid_state", `Workspace ${ws.id} chưa có entity/quan hệ.`);
  const out = clone(ws);
  out.status = "in_review";
  out.updated_at = now.toISOString();
  recordAudit(s, actor, "datamodel.review.start", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: `r${ws.revision}` });
  return out;
}

// Validate phần accepted (profile review) + issue; lưu theo revision + fingerprint để submit kiểm lại.
export function validateDataModel(s: BaselineStore, ws: DataModelWorkspace, actor: Actor, o: { baseline: Baseline; now: Date }): { workspace: DataModelWorkspace; validation: DataModelValidation } {
  requirePermission(s, actor, "model.read", o.now);
  const { model, problems } = workspaceModel(s, ws, "accepted");
  if (problems.length) fail("invalid", `Phần accepted không áp được lên model nền: ${problems.map((p) => `${p.change_id} ${p.kind}: ${p.message}`).join("; ")}.`, problems);
  const report = validate(model, { profile: "review", baseline: o.baseline, now: o.now, executedBy: actor.id });
  const validation: DataModelValidation = {
    revision: ws.revision, model_fingerprint: modelFingerprint(model), report,
    issues: dataModelIssues(s, ws, { baseline: o.baseline, scope: "accepted" }), executed_at: o.now.toISOString(), executed_by: actor.id,
  };
  const out = clone(ws);
  if (ws.status !== "submitted" && ws.status !== "stale") out.validation = validation;
  recordAudit(s, actor, "datamodel.validate", { kind: "DataModelWorkspace", id: ws.id }, o.now, {
    rationale: `r${ws.revision}: ${report.findings.filter((f) => f.severity === "ERROR").length} ERROR, ${report.findings.filter((f) => f.severity === "WARNING").length} WARNING; ${validation.issues.length} issue`,
  });
  return { workspace: out, validation };
}

// Tạo ReviewCandidate (URD-06) từ item accepted. Không tạo ChangeSet, không đụng baseline (BR7).
export function submitDataModel(s: BaselineStore, ws: DataModelWorkspace, actor: Actor, now: Date, o: { candidate_id?: string } = {}): { workspace: DataModelWorkspace; candidate: ReviewCandidate } {
  requirePermission(s, actor, "change.propose", now, true);
  editable(ws);
  if (!ws.base_model.version) fail("invalid_state", "Workspace greenfield chưa có baseline version; tạo version base (sa-baseline create) rồi tạo workspace mới.");
  const cur = currentApproved(s)?.version;
  if (cur !== ws.base_model.version) fail("invalid_state", `Workspace dựa trên ${ws.base_model.version}, baseline approved hiện là ${cur ?? "không có"}; workspace stale.`);
  const v = ws.validation;
  const { model, changes } = workspaceModel(s, ws, "accepted");
  if (!v || v.revision !== ws.revision || v.model_fingerprint !== modelFingerprint(model)) fail("invalid_state", `Chạy validate cho ${ws.id} revision ${ws.revision} trước khi chuyển (FR-11.15).`);
  const errs = [...v!.issues.filter((f) => f.severity === "ERROR").map((f) => `${f.kind} ${f.message}`),
    ...v!.report.findings.filter((f) => BLOCKING.test(f.rule_id) && f.severity === "ERROR" && !f.exception_id).map((f) => `${f.rule_id} ${f.message}`)];
  if (errs.length) fail("gate_failed", `${ws.id} còn ERROR: ${errs.slice(0, 5).join("; ")}.`, errs);
  if (!changes.length) fail("invalid_state", `${ws.id} không có item accepted nào tạo thay đổi model (entity reuse không cần change).`);
  const at = now.toISOString();
  const pkg: CandidatePackage = {
    id: o.candidate_id ?? `RC-${ws.id}-R${ws.revision}`, project_id: s.project_id, base_version: ws.base_model.version!,
    assertions: [], proposed_changes: workspaceChanges(s, ws, ws, ACCEPTED, actor.id, at),
  };
  const candidate = openCandidate(s, pkg, actor, now);
  const out = clone(ws);
  out.status = "submitted";
  out.candidate_id = candidate.id;
  out.updated_at = at;
  const left = [...ws.entities, ...ws.relations, ...ws.mappings].filter((x) => x.status === "proposed" || x.status === "needs_clarification").length;
  if (left) out.limitations.push(`${left} item chưa accepted không vào candidate ${candidate.id}.`);
  recordAudit(s, actor, "datamodel.submit", { kind: "DataModelWorkspace", id: ws.id }, now, { related_version: ws.base_model.version, rationale: `r${ws.revision} → ${candidate.id} (${pkg.proposed_changes.length} change)` });
  return { workspace: out, candidate };
}

// ---------------------------------------------------------------- stale

export function dataModelStaleness(s: BaselineStore, ws: DataModelWorkspace, set: RequirementSet, ctx: ArchitectureContextPackage, option?: { id: string; status: string }): string[] {
  const r: string[] = [];
  if (set.version !== ws.requirement_set.version) r.push(`${set.id} đã sang v${set.version} (workspace dùng v${ws.requirement_set.version})`);
  if (ctx.status === "stale") r.push(`${ctx.id} đã stale${ctx.stale_reasons?.length ? `: ${ctx.stale_reasons.join("; ")}` : ""}`);
  const cur = currentApproved(s)?.version;
  if (ws.status !== "submitted" && cur !== ws.base_model.version) r.push(`baseline approved đổi từ ${ws.base_model.version ?? "không có"} sang ${cur ?? "không có"}`);
  if (option && ws.option_id === option.id && option.status !== "selected") r.push(`option ${option.id} không còn selected (${option.status})`);
  return r;
}
export function markDataModelStale(s: BaselineStore, ws: DataModelWorkspace, reasons: string[], actor: Actor, now: Date): DataModelWorkspace {
  requirePermission(s, actor, "model.read", now);
  if (!reasons.length || ws.status === "stale") return ws;
  const out = clone(ws);
  out.status = "stale";
  out.stale_reasons = reasons;
  recordAudit(s, actor, "datamodel.stale", { kind: "DataModelWorkspace", id: ws.id }, now, { rationale: reasons.join("; ") });
  return out;
}

// ---------------------------------------------------------------- FR-11.03..11.05 AI đề xuất

const slug = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "D").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");

export type ProposeResult = { workspace: DataModelWorkspace; added: string[]; rejected: { index: number; reason: string }[]; warnings: string[] };

// Tất định: mỗi business concept chưa khớp entity nào → entity mới tối thiểu (pk "id"), assessment assumption.
export function proposeFromConcepts(s: BaselineStore, ws: DataModelWorkspace, actor: Actor, now: Date, baseline?: Baseline): ProposeResult {
  let cur = ws;
  const added: string[] = [], rejected: ProposeResult["rejected"] = [], warnings: string[] = [];
  const names = dataEntities(workspaceModel(s, ws).model).map((d) => `${d.id} ${d.name}`);
  ws.business_concepts.forEach((c, index) => {
    const hit = names.find((n) => nameScore(c, n) >= 2 || slug(n).includes(slug(c)));
    if (hit) { warnings.push(`"${c}" đã khớp ${hit.split(" ")[0]}; không đề xuất entity mới.`); return; }
    const id = `DE-${slug(c)}`;
    try {
      cur = addEntity(s, cur, {
        entity: { id, name: slug(c).replace(/-/g, "_"), description: c, attributes: [{ name: "id", role: "pk" }] }, mode: "new", assessment: "assumption",
        rationale: `Business concept "${c}" chưa có DataEntity tương ứng.`, assumptions: ["Attribute ngoài khoá chính cần Data Architect bổ sung."],
      }, actor, now, { origin: "ai", baseline });
      added.push(id);
    } catch (e) { if (e instanceof GovernanceError) rejected.push({ index, reason: e.message }); else throw e; }
  });
  return { workspace: cur, added, rejected, warnings };
}

const SYSTEM = [
  "Bạn hỗ trợ Data Architect đề xuất mô hình dữ liệu LOGIC (DataEntity, attribute, quan hệ R23) cho một kiến trúc.",
  "Quy tắc: role của attribute chỉ là pk | fk | important (hoặc bỏ trống). Mỗi fk cần một quan hệ R23 tới entity cha.",
  "Không ghi kiểu cột, index, partition, cấu hình lưu trữ. Không tạo lại entity đã có: dùng mode reuse/extend với đúng id có sẵn.",
  "cardinality chỉ là 1:1 | 1:N | N:1 | N:M | unknown; relation_name bắt buộc. Không đoán khi không có căn cứ: để unknown và ghi assumptions.",
  "assessment: fact (có trong requirement/model), inference (suy ra), assumption (giả định), unknown.",
  "Chỉ trả JSON đúng schema; mọi đề xuất chỉ là proposed, con người duyệt.",
].join("\n");
const SCHEMA = {
  type: "object", required: ["entities", "relations"],
  properties: {
    entities: { type: "array", items: { type: "object", required: ["entity"], properties: {
      entity: { type: "object" }, mode: { enum: MODES }, requirement_ids: { type: "array", items: { type: "string" } },
      rationale: { type: "string" }, assumptions: { type: "array", items: { type: "string" } }, assessment: { enum: ASSESSMENTS },
    } } },
    relations: { type: "array", items: { type: "object", required: ["source", "target", "cardinality", "relation_name"], properties: {
      source: { type: "string" }, target: { type: "string" }, cardinality: { enum: CARDINALITIES }, relation_name: { type: "string" },
      requirement_ids: { type: "array", items: { type: "string" } }, rationale: { type: "string" }, assessment: { enum: ASSESSMENTS },
    } } },
  },
};

export async function aiProposeDataModel(s: BaselineStore, ws: DataModelWorkspace, set: RequirementSet, actor: Actor, now: Date, o: { llm: LlmClient; baseline?: Baseline }): Promise<ProposeResult> {
  requirePermission(s, actor, "change.propose", now);
  editable(ws);
  const reqs = set.requirements.filter((r) => ws.scope_requirement_ids.includes(r.id)).map((r) => ({ id: r.id, type: r.type, text: r.text }));
  const model = workspaceModel(s, ws).model;
  const known = dataEntities(model).map((d) => ({ id: d.id, name: d.name, attributes: d.attributes }));
  const rels = snapOf(model).relations;
  const user = [
    `<requirements>\n${JSON.stringify(reqs, null, 1)}\n</requirements>`,
    `<business_concepts>\n${JSON.stringify(ws.business_concepts)}\n</business_concepts>`,
    `<existing_entities>\n${JSON.stringify(known)}\n</existing_entities>`,
    `<existing_relations>\n${JSON.stringify(rels)}\n</existing_relations>`,
  ].join("\n");
  const res = await o.llm.complete({ system: SYSTEM, user, schema: SCHEMA });
  const parsed = parseJsonOutput(res.text) as { entities?: EntityDraft[]; relations?: RelationDraft[] } | undefined;
  const added: string[] = [], rejected: ProposeResult["rejected"] = [], warnings: string[] = [];
  if (!parsed || typeof parsed !== "object") return { workspace: ws, added, rejected: [{ index: -1, reason: "Đầu ra AI không phải JSON đúng schema." }], warnings };
  let cur = ws;
  const ents = Array.isArray(parsed.entities) ? parsed.entities : [];
  const relDrafts = Array.isArray(parsed.relations) ? parsed.relations : [];
  ents.forEach((d, index) => {
    try {
      if (cur.entities.some((e) => e.entity.id === d?.entity?.id)) { warnings.push(`${d.entity.id} đã có trong workspace; bỏ qua.`); return; }
      cur = addEntity(s, cur, { ...d, requirement_ids: (d.requirement_ids ?? []).filter((r) => cur.scope_requirement_ids.includes(r)) }, actor, now, { origin: "ai", baseline: o.baseline });
      added.push(d.entity.id);
    } catch (e) { if (e instanceof GovernanceError) rejected.push({ index, reason: e.message }); else throw e; }
  });
  relDrafts.forEach((d, i) => {
    try {
      const { id: _drop, ...rest } = d ?? ({} as RelationDraft);
      cur = addRelation(s, cur, { ...rest, requirement_ids: (d.requirement_ids ?? []).filter((r) => cur.scope_requirement_ids.includes(r)) }, actor, now, { origin: "ai", baseline: o.baseline });
      added.push(cur.relations[cur.relations.length - 1].id);
    } catch (e) { if (e instanceof GovernanceError) rejected.push({ index: ents.length + i, reason: e.message }); else throw e; }
  });
  return { workspace: cur, added, rejected, warnings };
}

// ---------------------------------------------------------------- lưu trữ: <store>/datamodel/<id>.json [đề xuất]

const wsPath = (dir: string, id: string) => {
  if (!ID_RE.test(id)) fail("invalid", `ID workspace "${id}" không hợp lệ.`);
  return resolve(dir, "datamodel", `${id}.json`);
};
export const dataModelExists = (dir: string, id: string) => existsSync(wsPath(dir, id));
export function loadDataModel(dir: string, id: string): DataModelWorkspace {
  const p = wsPath(dir, id);
  if (!existsSync(p)) fail("not_found", `Chưa có data model workspace ${id}.`);
  return JSON.parse(readFileSync(p, "utf8")) as DataModelWorkspace;
}
// Workspace submitted/stale chỉ còn đổi được status/stale_reasons.
export function saveDataModel(dir: string, ws: DataModelWorkspace): void {
  const p = wsPath(dir, ws.id);
  if (existsSync(p)) {
    const prev = JSON.parse(readFileSync(p, "utf8")) as DataModelWorkspace;
    if (prev.status === "submitted" || prev.status === "stale") {
      const strip = (x: DataModelWorkspace) => { const { status: _a, stale_reasons: _b, ...rest } = x; return JSON.stringify(rest); };
      if (strip(prev) !== strip(ws)) fail("invalid_state", `Workspace ${ws.id} đang ${prev.status}; không ghi đè nội dung.`);
    }
  }
  mkdirSync(resolve(dir, "datamodel"), { recursive: true });
  writeFileSync(p, JSON.stringify(ws, null, 2) + "\n");
}
export function listDataModels(dir: string): string[] {
  const d = resolve(dir, "datamodel");
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : [];
}
export function nextDataModelId(dir: string): string {
  const ids = new Set(listDataModels(dir));
  for (let n = 1; ; n++) { const id = `DM-${String(n).padStart(3, "0")}`; if (!ids.has(id)) return id; }
}
