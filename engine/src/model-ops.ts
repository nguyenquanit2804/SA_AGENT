// URD-04 phần còn lại: so sánh model (FR-04.14), change operation (FR-04.05), xem tác động trước khi áp dụng (FR-04.11),
// import/export theo schema version (FR-04.13), tra cứu entity và quan hệ vào/ra (FR-04.03, FR-04.04).
// Kiểu theo R1-IO/URD-04-IO.md (ModelDiff [đề xuất], ImpactReport / ImportReport / EntityNeighborhood [từ FR])
// và baseline/VERSIONING-AND-CHANGE.md §4–§8 (ChangeSet, ArchitectureChange).
// Mọi hàm đều thuần: không sửa model đầu vào (URD-04 §4: model approved không sửa trực tiếp).
import { stringify } from "yaml";
import type { Baseline } from "./load.ts";
import { validate } from "./report.ts";
import { buildCtx, COLLECTIONS, type Ctx } from "./rules.ts";
import { schemaErrors } from "./schema.ts";
import { generateViews, stable, type NodeRef } from "./views.ts";
import type {
  AnyEntity, ArchitectureModel, EntityRef, EntityType, LifecycleProfile, Relationship, RelationshipRef,
  TopologyNode, ValidationFinding,
} from "./types.ts";

export const SUPPORTED_SCHEMA_VERSIONS = ["0.2"];

const COLLECTION_OF = Object.fromEntries(Object.entries(COLLECTIONS).map(([c, t]) => [t, c])) as Record<EntityType, string>;
const same = (a: unknown, b: unknown) => stable(a) === stable(b);
const isEntityRef = (r: unknown): r is EntityRef => !!r && typeof r === "object" && "type" in r;
const refKey = (r: EntityRef | RelationshipRef | NodeRef) => ("type" in r ? `${r.type}:${r.id}` : `Rel:${r.id}`);

// ---------------------------------------------------------------- FR-04.14 so sánh model

// [đề xuất] R1-IO/URD-04-IO §3. Thêm `summary` để có đủ 4 loại Added/Modified/Removed/Unchanged (VERSIONING §7).
// Topology node dùng ref { type: "TopologyNode" } như bảng ánh xạ view. Diff là kết quả tạm thời (VIEW-005).
export type DiffRef = EntityRef | RelationshipRef | NodeRef | { type: "TopologyConnection" | "Metadata"; id: string };
export type DiffItem = { ref: DiffRef; kind: "create" | "update" | "delete"; before?: unknown; after?: unknown; changed_fields?: string[] };
export type ModelSide = { model_version?: string; baseline_version?: string; change_set_id?: string };
export type ModelDiff = {
  from: ModelSide;
  to: ModelSide;
  items: DiffItem[];
  summary: { create: number; update: number; delete: number; unchanged: number };
};

const changedFields = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k])).sort();

function diffById<T extends { id: string }>(before: T[], after: T[], toRef: (x: T) => DiffRef, out: DiffItem[]): number {
  const a = new Map(before.filter((x) => x?.id).map((x) => [x.id, x]));
  const b = new Map(after.filter((x) => x?.id).map((x) => [x.id, x]));
  let unchanged = 0;
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y) out.push({ ref: toRef(x), kind: "delete", before: x });
    else if (!same(x, y)) out.push({ ref: toRef(y), kind: "update", before: x, after: y, changed_fields: changedFields(x as never, y as never) });
    else unchanged++;
  }
  for (const [id, y] of b) if (!a.has(id)) out.push({ ref: toRef(y), kind: "create", after: y });
  return unchanged;
}

const entitiesOf = (m: ArchitectureModel) => Object.entries(COLLECTIONS).flatMap(([col, type]) =>
  (Array.isArray(m?.entities?.[col]) ? m.entities[col] : []).map((e) => ({ ...e, __type: type })));

export function diffModels(from: ArchitectureModel, to: ArchitectureModel, sides: { from?: ModelSide; to?: ModelSide } = {}): ModelDiff {
  const items: DiffItem[] = [];
  const strip = (e: AnyEntity & { __type?: EntityType }) => { const { __type, ...rest } = e; return rest; };
  // Entity: so theo ID (ID duy nhất toàn model). Đổi type cùng ID coi là delete + create.
  const ea = entitiesOf(from), eb = entitiesOf(to);
  const key = (e: { id: string; __type: EntityType }) => `${e.__type}:${e.id}`;
  let unchanged = diffById(
    ea.map((e) => ({ ...e, id: key(e) })), eb.map((e) => ({ ...e, id: key(e) })),
    (e) => ({ type: e.__type, id: e.id.slice(e.__type.length + 1) }), items);
  for (const it of items) {
    if (it.before) it.before = strip({ ...(it.before as AnyEntity), id: (it.ref as EntityRef).id });
    if (it.after) it.after = strip({ ...(it.after as AnyEntity), id: (it.ref as EntityRef).id });
  }
  unchanged += diffById(from?.relationships ?? [], to?.relationships ?? [], (r: Relationship) => ({ id: r.id }), items);
  unchanged += diffById(from?.deployment_topology?.nodes ?? [], to?.deployment_topology?.nodes ?? [],
    (n: TopologyNode) => ({ type: "TopologyNode", id: n.id }), items);
  // Connection không có ID: so theo from→to:type.
  const conn = (m: ArchitectureModel) => (m?.deployment_topology?.connections ?? []).map((c) => ({ ...c, id: `${c.from}->${c.to}:${c.type}` }));
  unchanged += diffById(conn(from), conn(to), (c) => ({ type: "TopologyConnection" as const, id: c.id }), items);
  for (const it of items) for (const k of ["before", "after"] as const) {
    const v = it[k] as Record<string, unknown> | undefined;
    if (v && "type" in it.ref && it.ref.type === "TopologyConnection") { const { id, ...rest } = v; it[k] = rest; }
  }
  if (!same(from?.metadata, to?.metadata)) {
    items.push({ ref: { type: "Metadata" as const, id: String(to?.metadata?.id ?? from?.metadata?.id) }, kind: "update",
      before: from?.metadata, after: to?.metadata, changed_fields: changedFields(from?.metadata ?? {}, to?.metadata ?? {}) });
  } else unchanged++;

  const order = { delete: 0, update: 1, create: 2 };
  items.sort((a, b) => refKey(a.ref).localeCompare(refKey(b.ref)) || order[a.kind] - order[b.kind]);
  const count = (k: DiffItem["kind"]) => items.filter((i) => i.kind === k).length;
  return {
    from: sides.from ?? { model_version: from?.model_version },
    to: sides.to ?? { model_version: to?.model_version },
    items,
    summary: { create: count("create"), update: count("update"), delete: count("delete"), unchanged },
  };
}

// ---------------------------------------------------------------- FR-04.05 change operation

// [baseline] VERSIONING-AND-CHANGE §4. Thêm target TopologyNode cho FR-04.07 (DeploymentTopology).
export type ChangeOperation = "create" | "update" | "delete";
export type ArchitectureChange = {
  id: string;
  target: EntityRef | RelationshipRef | { type: "TopologyNode"; id: string };
  operation: ChangeOperation;
  before?: unknown;
  after?: unknown;
  assertion_ids: string[];
  evidence_ids: string[];
  rationale: string;
};
export type ChangeSet = {
  id: string;
  project_id: string;
  base_version: string;
  changes: ArchitectureChange[];
  status: "proposed" | "in_review" | "approved" | "rejected" | "applied";
  created_by: string;
  created_at: string;
  reviewed_by?: string;
  approved_by?: string;
  applied_version?: string;
};

// Lỗi chặn khi áp dụng change. `conflict` = before không khớp model hiện tại (VERSIONING §8).
export type ChangeProblem = { change_id: string; kind: "invalid" | "conflict" | "not_found" | "exists" | "cascade"; message: string };
export type ApplyResult = { model: ArchitectureModel; applied: string[]; problems: ChangeProblem[] };

export function checkChangeShape(ch: ArchitectureChange): string[] {
  const errs: string[] = [];
  if (!ch?.id) errs.push("thiếu id");
  if (!ch?.target?.id) errs.push("thiếu target.id");
  if (!["create", "update", "delete"].includes(ch?.operation)) errs.push(`operation không hợp lệ: ${ch?.operation}`);
  if (!Array.isArray(ch?.assertion_ids)) errs.push("thiếu assertion_ids (dùng [] nếu sửa tay)");
  if (!Array.isArray(ch?.evidence_ids)) errs.push("thiếu evidence_ids (dùng [] nếu sửa tay)");
  if (!ch?.rationale || !String(ch.rationale).trim()) errs.push("thiếu rationale");
  if (ch?.operation !== "delete" && (ch?.after === undefined || ch?.after === null)) errs.push("create/update cần after");
  const after = ch?.after as { id?: string } | undefined;
  if (after && typeof after === "object" && after.id !== undefined && after.id !== ch.target?.id) errs.push(`after.id (${after.id}) khác target.id; ID phải giữ ổn định`);
  if (ch?.target && "type" in ch.target && ch.target.type !== "TopologyNode" && !COLLECTION_OF[ch.target.type as EntityType]) errs.push(`target.type không hợp lệ: ${ch.target.type}`);
  return errs;
}

type Slot = { list: { id: string }[] };
function slotFor(m: ArchitectureModel, t: ArchitectureChange["target"]): Slot {
  if (!("type" in t)) return { list: (m.relationships ??= []) };
  if (t.type === "TopologyNode") {
    m.deployment_topology ??= { nodes: [], connections: [] };
    return { list: m.deployment_topology.nodes };
  }
  const col = COLLECTION_OF[t.type as EntityType];
  m.entities ??= {};
  return { list: (m.entities[col] ??= []) };
}

// Áp dụng tuần tự lên bản sao. Có bất kỳ problem nào thì không áp dụng gì (all-or-nothing), trả model gốc (bản sao).
export function applyChanges(model: ArchitectureModel, changes: ArchitectureChange[]): ApplyResult {
  const m = structuredClone(model);
  const problems: ChangeProblem[] = [];
  const applied: string[] = [];
  const seenIds = new Set<string>();
  for (const ch of changes ?? []) {
    const shape = checkChangeShape(ch);
    if (ch?.id && seenIds.has(ch.id)) shape.push(`change id ${ch.id} trùng`);
    if (ch?.id) seenIds.add(ch.id);
    if (shape.length) { problems.push({ change_id: ch?.id ?? "?", kind: "invalid", message: shape.join("; ") }); continue; }
    const { list } = slotFor(m, ch.target);
    const idx = list.findIndex((x) => x?.id === ch.target.id);
    const cur = idx >= 0 ? list[idx] : undefined;
    const label = `${refKey(ch.target as DiffRef)}`;
    if (ch.operation === "create") {
      if (cur) { problems.push({ change_id: ch.id, kind: "exists", message: `${label} đã có, không create được.` }); continue; }
      // ID entity duy nhất toàn model (MODEL-SPEC §8): chặn trùng ID ở collection khác.
      if ("type" in ch.target && ch.target.type !== "TopologyNode" && buildCtx(m, []).entities.has(ch.target.id)) {
        problems.push({ change_id: ch.id, kind: "exists", message: `ID ${ch.target.id} đã dùng cho entity khác.` }); continue;
      }
      list.push({ ...(ch.after as object), id: ch.target.id });
    } else {
      if (!cur) { problems.push({ change_id: ch.id, kind: "not_found", message: `${label} không có trong model, không ${ch.operation} được.` }); continue; }
      if (ch.before !== undefined && !same(ch.before, cur)) {
        problems.push({ change_id: ch.id, kind: "conflict", message: `${label}: before không khớp model hiện tại (model đã đổi sau khi tạo change). Cần reconcile.` }); continue;
      }
      if (ch.operation === "update") list[idx] = { ...(ch.after as object), id: ch.target.id };
      else list.splice(idx, 1);
    }
    applied.push(ch.id);
  }
  // Không cascade-delete (VERSIONING §6): xoá entity/node mà còn relationship, step, deployment trỏ tới thì chặn.
  for (const ch of changes ?? []) {
    if (ch?.operation !== "delete" || !applied.includes(ch.id) || !("type" in ch.target)) continue;
    const id = ch.target.id;
    const users = ch.target.type === "TopologyNode"
      ? [
          ...entitiesOf(m).filter((e) => ((e as { deployment?: { targets?: { target: string }[] } }).deployment?.targets ?? []).some((t) => t.target === id)).map((e) => e.id),
          ...(m.deployment_topology?.nodes ?? []).filter((n) => n.parent === id).map((n) => n.id),
          ...(m.deployment_topology?.connections ?? []).filter((c) => c.from === id || c.to === id).map((c) => `${c.from}->${c.to}`),
        ]
      : [
          ...(m.relationships ?? []).filter((r) => r?.source?.id === id || r?.target?.id === id).map((r) => r.id),
          ...entitiesOf(m).filter((e) => JSON.stringify({ ...e, id: undefined }).includes(`"${id}"`)).map((e) => e.id),
        ];
    if (users.length) problems.push({ change_id: ch.id, kind: "cascade", message: `Xoá ${refKey(ch.target as DiffRef)} nhưng vẫn còn tham chiếu: ${[...new Set(users)].sort().join(", ")}. Phải xoá/sửa tường minh trong cùng ChangeSet.` });
  }
  if (problems.length) return { model: structuredClone(model), applied: [], problems };
  return { model: m, applied, problems };
}

// ---------------------------------------------------------------- FR-04.11 xem tác động

// [từ FR] R1-IO/URD-04-IO §3.
export type ImpactReport = {
  change_refs: string[];
  affected_entities: EntityRef[];
  affected_relationships: RelationshipRef[];
  affected_views: string[];
  new_findings: ValidationFinding[];
  resolved_findings: string[];
};

const findingKey = (f: ValidationFinding) => `${f.rule_id}|${f.affected_refs.map(refKey).sort().join(",")}|${f.message}`;

export function analyzeImpact(model: ArchitectureModel, changes: ArchitectureChange[], opts: {
  baseline: Baseline; profile?: LifecycleProfile; now?: Date;
}): { impact: ImpactReport; diff: ModelDiff; apply: ApplyResult; before_passed: boolean; after_passed: boolean } {
  const profile = opts.profile ?? model?.metadata?.lifecycle ?? "draft";
  const apply = applyChanges(model, changes);
  const after = apply.model;
  const diff = diffModels(model, after);

  // Entity bị ảnh hưởng: entity bị đổi + hai đầu của relationship bị đổi + hai đầu của relationship chạm entity bị đổi.
  const ents = new Map<string, EntityRef>();
  const rels = new Map<string, RelationshipRef>();
  const changedEntityIds = new Set<string>();
  for (const it of diff.items) {
    if (isEntityRef(it.ref) && COLLECTION_OF[it.ref.type]) { ents.set(refKey(it.ref), it.ref); changedEntityIds.add(it.ref.id); }
    if (!("type" in it.ref)) {
      rels.set(it.ref.id, { id: it.ref.id });
      for (const r of [it.before, it.after] as (Relationship | undefined)[]) {
        if (r?.source) ents.set(refKey(r.source), r.source);
        if (r?.target) ents.set(refKey(r.target), r.target);
      }
    }
  }
  for (const m of [model, after]) for (const r of m?.relationships ?? []) {
    if (changedEntityIds.has(r?.source?.id) || changedEntityIds.has(r?.target?.id)) {
      rels.set(r.id, { id: r.id });
      ents.set(refKey(r.source), r.source); ents.set(refKey(r.target), r.target);
    }
  }
  const catalogue = opts.baseline.catalogue;
  const withCat = (r: RelationshipRef) => {
    const rel = [...(after.relationships ?? []), ...(model.relationships ?? [])].find((x) => x.id === r.id);
    const entry = rel && buildCtx(after, catalogue).valid.find((v) => v.r.id === r.id)?.entry;
    return entry ? { id: r.id, catalogue_id: entry.id } : r;
  };

  // View bị ảnh hưởng: view sinh lại có nội dung khác (hoặc mất / mới có). ID theo ViewArtifact: VA-<model id>-<key>.
  const views = (m: ArchitectureModel) => new Map(generateViews(buildCtx(m, catalogue)).map((g) => [g.key, g.content]));
  const va = views(model), vb = views(after);
  const vid = (k: string) => `VA-${after?.metadata?.id ?? model?.metadata?.id ?? "UNKNOWN"}-${k}`;
  const affected_views = [...new Set([...va.keys(), ...vb.keys()])].filter((k) => va.get(k) !== vb.get(k)).sort().map(vid);

  const rb = validate(model, { profile, baseline: opts.baseline, now: opts.now });
  const ra = validate(after, { profile, baseline: opts.baseline, now: opts.now });
  const before = new Set(rb.findings.map(findingKey));
  const afterKeys = new Set(ra.findings.map(findingKey));

  return {
    impact: {
      change_refs: (changes ?? []).map((c) => c?.id).filter(Boolean),
      affected_entities: [...ents.values()].sort((a, b) => refKey(a).localeCompare(refKey(b))),
      affected_relationships: [...rels.values()].sort((a, b) => a.id.localeCompare(b.id)).map(withCat),
      affected_views,
      new_findings: ra.findings.filter((f) => !before.has(findingKey(f))),
      resolved_findings: rb.findings.filter((f) => !afterKeys.has(findingKey(f))).map((f) => f.id),
    },
    diff, apply, before_passed: rb.passed, after_passed: ra.passed,
  };
}

// ---------------------------------------------------------------- FR-04.13 import / export

// [từ FR] R1-IO/URD-04-IO §3.
export type ImportReport = { schema_version: string; accepted: boolean; unsupported_fields: string[]; findings: ValidationFinding[] };

export function importModel(raw: unknown, opts: { baseline: Baseline; now?: Date }): ImportReport {
  const m = raw as ArchitectureModel;
  const version = String(m?.model_version ?? "");
  const supported = SUPPORTED_SCHEMA_VERSIONS.includes(version);
  // Field ngoài schema: liệt kê theo JSON path, không âm thầm bỏ (URD-04-IO §5).
  const unsupported = new Set<string>();
  for (const e of schemaErrors(raw)) {
    if (e.keyword === "additionalProperties") unsupported.add(`${e.instancePath}/${(e.params as { additionalProperty: string }).additionalProperty}`);
  }
  const report = validate(m, { profile: "draft", baseline: opts.baseline, now: opts.now });
  const findings = supported ? report.findings : [{
    id: "VF-000", rule_id: "MOD-SCH-001", severity: "ERROR" as const,
    message: `Schema version "${version}" không được hỗ trợ (hỗ trợ: ${SUPPORTED_SCHEMA_VERSIONS.join(", ")}). Cần migration (VERSIONING §10).`,
    affected_refs: [], lifecycle: "draft" as const,
  }, ...report.findings];
  return {
    schema_version: version || "unknown",
    accepted: supported && unsupported.size === 0 && report.passed,
    unsupported_fields: [...unsupported].sort(),
    findings,
  };
}

// Export tất định: key sắp xếp, cùng model → cùng file. Model không qua schema thì không export.
export function exportModel(model: ArchitectureModel, format: "yaml" | "json" = "yaml"): string {
  const errs = schemaErrors(model);
  if (errs.length) throw new Error(`Model không khớp schema ${model?.model_version}: ${errs.length} lỗi. Chạy sa-validate để xem.`);
  const sorted = JSON.parse(stable(model));
  // Giữ thứ tự khối chính dễ đọc: model_version, metadata, entities, relationships, deployment_topology.
  const top = Object.fromEntries(["model_version", "metadata", "entities", "relationships", "deployment_topology"]
    .filter((k) => k in sorted).map((k) => [k, sorted[k]]));
  return format === "json" ? JSON.stringify(top, null, 2) + "\n" : stringify(top, { lineWidth: 0 });
}

// ---------------------------------------------------------------- FR-04.03 / FR-04.04 tra cứu

export type EntityQuery = { id?: string; name?: string; type?: EntityType; domain?: string; status?: string; offset?: number; limit?: number };
export type EntityHit = EntityRef & { name?: string; domain?: string; status?: string };

export function findEntities(c: Ctx, q: EntityQuery): { total: number; offset: number; limit: number; items: EntityHit[] } {
  const norm = (s: unknown) => String(s ?? "").toLowerCase();
  const hits: EntityHit[] = [];
  for (const [id, { type, e }] of c.entities) {
    if (q.id && !norm(id).includes(norm(q.id))) continue;
    if (q.name && !norm(e.name).includes(norm(q.name))) continue;
    if (q.type && type !== q.type) continue;
    if (q.domain && norm(e.domain) !== norm(q.domain)) continue;
    if (q.status && norm(e.status) !== norm(q.status)) continue;
    hits.push({ type, id, ...(e.name ? { name: String(e.name) } : {}), ...(e.domain ? { domain: String(e.domain) } : {}), ...(e.status ? { status: String(e.status) } : {}) });
  }
  hits.sort((a, b) => a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
  const offset = Math.max(0, q.offset ?? 0);
  const limit = Math.max(1, q.limit ?? 50);
  return { total: hits.length, offset, limit, items: hits.slice(offset, offset + limit) };
}

// [từ FR] R1-IO/URD-04-IO §3. Lấy mọi relationship trong collection (kể cả relationship chưa hợp lệ, để thấy lỗi).
export type EntityNeighborhood = { entity: EntityRef; incoming: Relationship[]; outgoing: Relationship[] };

export function neighborhood(c: Ctx, id: string): EntityNeighborhood | undefined {
  const hit = c.entities.get(id);
  if (!hit) return undefined;
  const by = (k: "source" | "target") => (a: Relationship, b: Relationship) =>
    a.type.localeCompare(b.type) || a[k].id.localeCompare(b[k].id) || a.id.localeCompare(b.id);
  return {
    entity: { type: hit.type, id },
    incoming: c.rels.filter((r) => r.target.id === id).sort(by("source")),
    outgoing: c.rels.filter((r) => r.source.id === id).sort(by("target")),
  };
}
