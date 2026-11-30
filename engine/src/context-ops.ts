// URD-09: khám phá bối cảnh kiến trúc → ArchitectureContextPackage (R2-IO/URD-09-IO.md).
// Chỉ đọc baseline approved của các project mà actor có model.read; không ghi gì vào store nguồn (BR1, BR5).
// Package lưu ở <store>/context/<id>.json [đề xuất]; audit ghi vào store chính như R1.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  can, currentApproved, GovernanceError, recordAudit, requirePermission, versionModel,
  type Actor, type BaselineStore, type GovernanceErrorCode,
} from "./baseline-ops.ts";
import type { Origin, RequirementSet, ReviewState } from "./requirement-ops.ts";
import { buildCtx, COLLECTIONS } from "./rules.ts";
import type { AnyEntity, ArchitectureModel, CatalogueEntry, EntityRef, EntityType, Relationship, RelationshipRef } from "./types.ts";
import { generateViews, modelFingerprint } from "./views.ts";

// ---------------------------------------------------------------- kiểu (R2-IO/URD-09-IO.md §3)

export type ContextScope = { domains: string[]; use_cases: string[]; systems: string[]; requirement_ids: string[] };
export type ContextSource = { project_id: string; baseline_version: string; model_version: string; model_checksum: string };
export type ContextItemKind = "capability" | "service" | "system" | "interface" | "data_entity" | "data_store" | "integration" | "dependency" | "event";
export type ContextMatch = "confirmed" | "inferred" | "search_hit";
export type ContextItem = {
  id: string; kind: ContextItemKind; ref: EntityRef | RelationshipRef; source_project_id: string; name: string;
  reusable: boolean; overlap_with?: string[]; requirement_ids: string[]; match: ContextMatch; confidence?: number;
  status: ReviewState; origin: Origin;
  via?: string;   // [đề xuất] FR-09.09: đường khớp, ví dụ "UseCase UC-01.requirement_refs → FL-01"
};
export type ContextConstraint = {
  id: string; kind: "standard" | "technology" | "security" | "decision" | "exception"; text: string; mandatory: boolean;
  source: { project_id?: string; decision_id?: string; exception_id?: string; config_id?: string; requirement_id?: string };   // requirement_id [đề xuất]
};
export type ContextGap = { id: string; kind: "unmapped_capability" | "unclear_dependency" | "needs_verification" | "not_found"; requirement_ids: string[]; ref?: EntityRef; description: string };
export type ImpactedElement = { ref: EntityRef; project_id: string; reason: string; requirement_ids: string[] };
export type SearchHit = { project_id: string; kind: "entity" | "relationship" | "view"; id: string; type: string; name: string; score: number };
export type ContextStatus = "draft" | "confirmed" | "stale";
export type ArchitectureContextPackage = {
  id: string; project_id: string; requirement_set: { id: string; version: number }; scope: ContextScope;
  sources: ContextSource[]; items: ContextItem[]; constraints: ContextConstraint[]; gaps: ContextGap[]; impacted: ImpactedElement[];
  limitations: string[]; status: ContextStatus; stale_reasons?: string[];
  rerun_of?: string;   // [đề xuất] FR-09.12
  created_at: string; created_by: string;
};
// Standard/constraint cấu hình (Enterprise Architect).
export type ConfiguredConstraint = { id: string; text: string; mandatory: boolean; kind?: "standard" | "technology" | "security" };

// ---------------------------------------------------------------- tiện ích

const fail = (code: GovernanceErrorCode, msg: string, detail?: unknown): never => { throw new GovernanceError(code, msg, detail); };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const PKG_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const KIND_OF: Partial<Record<EntityType, ContextItemKind>> = {
  ServiceCapability: "capability", Service: "service", System: "system", Interface: "interface",
  DataEntity: "data_entity", DataStore: "data_store", Event: "event",
};
const COLLECTION_OF = Object.fromEntries(Object.entries(COLLECTIONS).map(([c, t]) => [t, c])) as Record<EntityType, string>;
const isEntityRef = (r: EntityRef | RelationshipRef): r is EntityRef => "type" in r;
const refKey = (project: string, r: EntityRef | RelationshipRef) => `${project}|${isEntityRef(r) ? `${r.type}/${r.id}` : `rel/${r.id}`}`;

// Model đọc được của một project: baseline approved hiện tại. Không có quyền → undefined, không báo gì (BR1).
type Readable = { project_id: string; model: ArchitectureModel; source: ContextSource; store: BaselineStore };
function readable(stores: BaselineStore[], actor: Actor, now: Date): { ok: Readable[]; noBaseline: string[] } {
  const ok: Readable[] = [], noBaseline: string[] = [];
  const seen = new Set<string>();
  for (const s of stores) {
    if (seen.has(s.project_id) || !can(s, actor.id, "model.read", now)) continue;
    seen.add(s.project_id);
    const v = currentApproved(s);
    if (!v) { noBaseline.push(s.project_id); continue; }
    const model = versionModel(s, v.version);
    ok.push({ project_id: s.project_id, model, store: s, source: { project_id: s.project_id, baseline_version: v.version, model_version: String(model.model_version), model_checksum: v.model_checksum ?? modelFingerprint(model) } });
  }
  return { ok, noBaseline };
}

function entityIndex(m: ArchitectureModel) {
  const byId = new Map<string, { type: EntityType; e: AnyEntity }>();
  for (const [col, list] of Object.entries(m.entities)) {
    const type = COLLECTIONS[col];
    if (!type) continue;
    for (const e of list ?? []) byId.set(e.id, { type, e });
  }
  return byId;
}

// Khớp theo tên [đề xuất]: so cặp âm tiết liền nhau (bigram) và từ dài, vì tiếng Việt có nhiều âm tiết ngắn dùng chung.
const STOP = new Set(["và", "của", "có", "các", "cho", "theo", "khi", "được", "là", "với", "trong", "người", "dùng", "hệ", "thống", "phải",
  "qua", "bản", "mới", "tối", "đa", "xem", "không", "the", "of", "to", "and", "api", "v1", "service", "một", "những", "này", "đó"]);
const words = (t: string) => t.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
function terms(t: string) {
  const ws = words(t);
  const bi = new Set<string>();
  for (let i = 0; i + 1 < ws.length; i++) if (!STOP.has(ws[i]) || !STOP.has(ws[i + 1])) bi.add(`${ws[i]} ${ws[i + 1]}`);
  return { bi, uni: new Set(ws.filter((w) => !STOP.has(w) && w.length >= 4)) };
}
export function nameScore(query: string, text: string): number {
  const a = terms(query), b = terms(text);
  let n = 0;
  for (const x of a.bi) if (b.bi.has(x)) n += 2;
  for (const x of a.uni) if (b.uni.has(x)) n += 1;
  return n;
}
const matchOf = (score: number): ContextMatch | undefined => (score >= 3 ? "inferred" : score >= 1 ? "search_hit" : undefined);
const entityText = (e: AnyEntity) => [e.name, typeof e.description === "string" ? e.description : ""].filter(Boolean).join(" ");

// ---------------------------------------------------------------- FR-09.02: tìm kiếm

export type SearchQuery = { text?: string; type?: string; project?: string; catalogue?: CatalogueEntry[] };

export function searchContext(stores: BaselineStore[], actor: Actor, now: Date, q: SearchQuery): SearchHit[] {
  if (!q.text?.trim() && !q.type) fail("invalid", "Cần từ khoá (text) hoặc loại (type) để tìm.");
  const { ok } = readable(stores, actor, now);
  const hits: SearchHit[] = [];
  const score = (text: string, id: string) => {
    if (!q.text) return 1;
    if (id.toLowerCase() === q.text.toLowerCase()) return 10;
    const s = nameScore(q.text, text) + (text.toLowerCase().includes(q.text.toLowerCase()) ? 2 : 0);
    return s;
  };
  for (const r of ok) {
    if (q.project && r.project_id !== q.project) continue;
    const idx = entityIndex(r.model);
    for (const { type, e } of idx.values()) {
      if (q.type && q.type !== type) continue;
      const sc = score(`${e.id} ${entityText(e)}`, e.id);
      if (sc > 0) hits.push({ project_id: r.project_id, kind: "entity", id: e.id, type, name: e.name ?? e.id, score: sc });
    }
    for (const rel of r.model.relationships) {
      if (q.type && q.type !== rel.type) continue;
      const name = `${idx.get(rel.source.id)?.e.name ?? rel.source.id} ${rel.type} ${idx.get(rel.target.id)?.e.name ?? rel.target.id}`;
      const sc = score(`${rel.id} ${name}`, rel.id);
      if (sc > 0) hits.push({ project_id: r.project_id, kind: "relationship", id: rel.id, type: rel.type, name, score: sc });
    }
    if (q.catalogue && (!q.type || q.type === "view")) {
      for (const g of generateViews(buildCtx(r.model, q.catalogue))) {
        const refIds = g.element_refs.map((x) => x.id);
        const sc = q.text && refIds.includes(q.text) ? 5 : score(`${g.key} ${g.title}`, g.key);
        if (sc > 0) hits.push({ project_id: r.project_id, kind: "view", id: g.key, type: g.view_id, name: g.title, score: sc });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------- FR-09.01, 09.03..09.09, 09.11: dựng package

export type BuildContextInput = {
  id: string;
  set: RequirementSet;
  scope: Partial<ContextScope>;
  sources: BaselineStore[];               // store chính nên có trong danh sách; project không có quyền bị bỏ qua (BR1)
  constraints?: ConfiguredConstraint[];   // FR-09.06 cấu hình
  previous?: ArchitectureContextPackage;  // FR-09.12 chạy lại
};

export function buildContext(s: BaselineStore, input: BuildContextInput, actor: Actor, now: Date): ArchitectureContextPackage {
  requirePermission(s, actor, "change.propose", now);
  if (input.constraints?.length) requirePermission(s, actor, "model.edit", now);
  if (!PKG_ID_RE.test(input.id)) fail("invalid", `ID context package "${input.id}" không hợp lệ.`);
  const set = input.set;
  if (set.project_id !== s.project_id) fail("invalid", `Requirement set ${set.id} thuộc project ${set.project_id}, không phải ${s.project_id}.`);
  const { ok, noBaseline } = readable([s, ...input.sources], actor, now);
  if (!ok.length) fail("not_found", "Không có baseline approved nào đọc được để khám phá context.");

  // FR-09.01: scope
  const sc = input.scope;
  const given = [sc.domains, sc.use_cases, sc.systems, sc.requirement_ids].some((x) => x?.length);
  if (!given) fail("invalid", "Design scope cần ít nhất một trong: domain, use case, system, requirement.");
  const live = set.requirements.filter((r) => r.status !== "rejected");
  for (const id of sc.requirement_ids ?? []) if (!live.some((r) => r.id === id)) fail("not_found", `Requirement ${id} không có trong ${set.id} hoặc đã bị từ chối.`);
  const domains = (sc.domains ?? []).map((d) => d.toLowerCase());
  const reqIds = sc.requirement_ids?.length ? sc.requirement_ids
    : live.filter((r) => !domains.length || domains.includes((r.domain ?? set.business_domain).toLowerCase())).map((r) => r.id);
  const findIn = (id: string, type: EntityType) => ok.find((r) => entityIndex(r.model).get(id)?.type === type);
  for (const u of sc.use_cases ?? []) if (!findIn(u, "UseCase")) fail("not_found", `Không tìm thấy UseCase ${u} trong các baseline đọc được.`);
  for (const y of sc.systems ?? []) if (!findIn(y, "System")) fail("not_found", `Không tìm thấy System ${y} trong các baseline đọc được.`);
  const scope: ContextScope = { domains: sc.domains ?? [], use_cases: sc.use_cases ?? [], systems: sc.systems ?? [], requirement_ids: reqIds };
  const inScope = live.filter((r) => reqIds.includes(r.id));

  // Item gom theo (project, ref), giữ match mạnh nhất (BR3, BR4).
  const RANK: Record<ContextMatch, number> = { confirmed: 3, inferred: 2, search_hit: 1 };
  const items = new Map<string, Omit<ContextItem, "id">>();
  const put = (r: Readable, ref: EntityRef | RelationshipRef, kind: ContextItemKind, name: string, match: ContextMatch, reqs: string[], via: string, confidence: number, reusable: boolean) => {
    const k = refKey(r.project_id, ref);
    const cur = items.get(k);
    if (!cur) { items.set(k, { kind, ref, source_project_id: r.project_id, name, reusable, requirement_ids: [...new Set(reqs)], match, confidence, status: "proposed", origin: "ai", via }); return; }
    cur.requirement_ids = [...new Set([...cur.requirement_ids, ...reqs])];
    if (RANK[match] > RANK[cur.match] || (match === cur.match && confidence > (cur.confidence ?? 0))) Object.assign(cur, { match, via, confidence });
  };
  const putEntity = (r: Readable, id: string, match: ContextMatch, reqs: string[], via: string, confidence: number) => {
    const hit = entityIndex(r.model).get(id);
    const kind = hit && KIND_OF[hit.type];
    if (!hit || !kind) return;
    // FR-09.04: element còn active trong baseline approved là tái sử dụng được; deprecated/retired thì không.
    const reusable = !["deprecated", "retired", "planned"].includes(String(hit.e.status ?? "active"));
    put(r, { type: hit.type, id }, kind, hit.e.name ?? id, match, reqs, via, confidence, reusable);
  };

  for (const r of ok) {
    const idx = entityIndex(r.model);
    const rels = r.model.relationships;
    const out = (id: string, type?: string) => rels.filter((x) => x.source.id === id && (!type || x.type === type));
    // Phần tử tham gia flow của use case: service của step, capability gọi, data đọc/ghi, event phát.
    const flowElements = (uc: string) => {
      const res: { id: string; via: string }[] = [];
      for (const fl of out(uc, "realized-by")) {
        for (const c of out(fl.target.id, "contains")) {
          const st = idx.get(c.target.id)?.e as (AnyEntity & { source?: EntityRef }) | undefined;
          if (st?.source?.id) res.push({ id: st.source.id, via: `${fl.target.id}/${st.id}` });
          for (const x of rels.filter((y) => y.source.id === c.target.id && ["invokes", "reads", "writes", "triggers"].includes(y.type))) res.push({ id: x.target.id, via: `${fl.target.id}/${st?.id ?? c.target.id} ${x.type}` });
        }
      }
      return res;
    };

    // confirmed: liên kết tường minh UseCase.requirement_refs, RequirementLink element/use_case, use case/system trong scope.
    for (const u of idx.values()) {
      if (u.type !== "UseCase") continue;
      const refs = ((u.e.requirement_refs as string[] | undefined) ?? []).filter((x) => reqIds.includes(x));
      const chosen = scope.use_cases.includes(u.e.id);
      if (!refs.length && !chosen) continue;
      const how = refs.length ? `UseCase ${u.e.id}.requirement_refs` : `UseCase ${u.e.id} trong scope`;
      for (const f of flowElements(u.e.id)) putEntity(r, f.id, "confirmed", refs, `${how} → ${f.via}`, 1);
    }
    if (r.project_id === s.project_id) {
      for (const l of set.links) {
        if (!reqIds.includes(l.requirement_id)) continue;
        if (l.target.kind === "element") putEntity(r, l.target.ref.id, "confirmed", [l.requirement_id], `RequirementLink ${l.requirement_id} → ${l.target.ref.type}/${l.target.ref.id}`, 1);
        if (l.target.kind === "use_case") for (const f of flowElements(l.target.id)) putEntity(r, f.id, "confirmed", [l.requirement_id], `RequirementLink ${l.requirement_id} → ${l.target.id} → ${f.via}`, 1);
      }
    }
    for (const y of scope.systems) if (idx.has(y)) putEntity(r, y, "confirmed", [], `System ${y} trong scope`, 1);
    if (domains.length) for (const e of r.model.entities.services ?? []) if (domains.includes(String(e.domain ?? "").toLowerCase())) putEntity(r, e.id, "inferred", [], `Service.domain = ${e.domain}`, 0.6);

    // inferred / search_hit theo tên (FR-09.03).
    for (const q of inScope) {
      for (const { type, e } of idx.values()) {
        if (!KIND_OF[type]) continue;
        const score = nameScore(q.text, entityText(e));
        const m = matchOf(score);
        if (m) putEntity(r, e.id, m, [q.id], `khớp tên với ${q.id} (điểm ${score})`, Math.min(0.9, score / 10));
      }
    }
  }

  // Mở rộng một bước theo quan hệ: capability → service cung cấp, interface; service → integration/dependency (FR-09.03, 09.05).
  for (const it of [...items.values()]) {
    if (it.match === "search_hit" || !isEntityRef(it.ref)) continue;
    const r = ok.find((x) => x.project_id === it.source_project_id)!;
    const rels = r.model.relationships;
    if (it.ref.type === "ServiceCapability") {
      for (const p of rels.filter((x) => x.type === "provides" && x.target.id === (it.ref as EntityRef).id)) putEntity(r, p.source.id, "inferred", it.requirement_ids, `${p.id}: ${p.source.id} provides ${it.ref.id}`, 0.7);
      for (const x of rels.filter((y) => y.type === "exposed-by" && y.source.id === (it.ref as EntityRef).id)) putEntity(r, x.target.id, "inferred", it.requirement_ids, `${x.id}: ${it.ref.id} exposed-by ${x.target.id}`, 0.7);
    }
  }
  const idxOf = new Map(ok.map((r) => [r.project_id, entityIndex(r.model)]));
  const nameIn = (p: string, id: string) => idxOf.get(p)?.get(id)?.e.name ?? id;
  for (const it of [...items.values()]) {
    if (it.match === "search_hit" || !isEntityRef(it.ref) || it.ref.type !== "Service") continue;
    const r = ok.find((x) => x.project_id === it.source_project_id)!;
    for (const x of r.model.relationships.filter((y) => y.source.id === (it.ref as EntityRef).id)) {
      const kind: ContextItemKind | undefined = ["calls", "publishes", "subscribes"].includes(x.type) ? "integration" : x.type === "accesses" ? "dependency" : undefined;
      if (kind) put(r, { id: x.id }, kind, `${nameIn(r.project_id, x.source.id)} ${x.type} ${nameIn(r.project_id, x.target.id)}`, "inferred", it.requirement_ids, `${x.id} từ ${x.source.id}`, 0.7, false);
    }
  }

  // FR-09.05: capability cùng requirement nhưng do service khác nhau cung cấp → trùng chức năng.
  const list = [...items.values()].map((x, i) => ({ ...x, id: `CI-${String(i + 1).padStart(3, "0")}` })) as ContextItem[];
  const providerOf = (it: ContextItem) => {
    const r = ok.find((x) => x.project_id === it.source_project_id)!;
    return r.model.relationships.find((x) => x.type === "provides" && x.target.id === it.ref.id)?.source.id;
  };
  const caps = list.filter((x) => x.kind === "capability" && x.match !== "search_hit");
  for (const a of caps) {
    const others = caps.filter((b) => b !== a && b.requirement_ids.some((q) => a.requirement_ids.includes(q))
      && (b.source_project_id !== a.source_project_id || providerOf(b) !== providerOf(a)));
    if (others.length) a.overlap_with = others.map((b) => b.id);
  }
  // Chạy lại: giữ item SA tự thêm và quyết định reject trước đó (FR-09.12).
  if (input.previous) {
    for (const p of input.previous.items) {
      const k = refKey(p.source_project_id, p.ref);
      const cur = list.find((x) => refKey(x.source_project_id, x.ref) === k);
      if (p.origin === "manual" && !cur) list.push({ ...clone(p), id: `CI-${String(list.length + 1).padStart(3, "0")}` });
      else if (cur && p.status === "rejected") cur.status = "rejected";
    }
  }

  // FR-09.06: constraint từ ADR, exception, requirement constraint, cấu hình. mandatory chỉ khi nguồn đánh dấu bắt buộc (BR7).
  const constraints: ContextConstraint[] = [];
  const addC = (c: Omit<ContextConstraint, "id">) => constraints.push({ id: `CC-${String(constraints.length + 1).padStart(3, "0")}`, ...c });
  for (const r of ok) {
    for (const d of r.store.decisions) {
      if (d.status === "accepted") addC({ kind: "decision", text: `${d.title}: ${d.decision}`, mandatory: true, source: { project_id: r.project_id, decision_id: d.id } });
      else if (d.status === "proposed") addC({ kind: "decision", text: `[proposed] ${d.title}: ${d.decision}`, mandatory: false, source: { project_id: r.project_id, decision_id: d.id } });
    }
    for (const e of r.store.exceptions) if (e.status === "active") addC({ kind: "exception", text: `${e.id}: ${(e as { rationale?: string }).rationale ?? ""}`.trim(), mandatory: false, source: { project_id: r.project_id, exception_id: e.id } });
  }
  for (const q of inScope.filter((x) => x.type === "constraint")) {
    const security = /bảo mật|xác thực|phân quyền|iam|security|auth|mã hoá|mã hóa|encrypt/i.test(q.text);
    addC({ kind: security ? "security" : "standard", text: q.text, mandatory: /phải|bắt buộc|không được|must|shall/i.test(q.text), source: { project_id: s.project_id, requirement_id: q.id } });
  }
  for (const c of input.constraints ?? []) {
    if (!c.id || !c.text?.trim() || typeof c.mandatory !== "boolean") fail("invalid", `Constraint cấu hình cần id, text, mandatory (boolean): ${JSON.stringify(c)}`);
    addC({ kind: c.kind ?? "standard", text: c.text, mandatory: c.mandatory, source: { config_id: c.id } });
  }

  // FR-09.07: khoảng trống. "Không tìm thấy" chỉ là gap, không kết luận không tồn tại (BR2).
  const gaps: ContextGap[] = [];
  const addG = (g: Omit<ContextGap, "id">) => gaps.push({ id: `CG-${String(gaps.length + 1).padStart(3, "0")}`, ...g });
  for (const q of inScope.filter((x) => ["functional", "non-functional", "business"].includes(x.type))) {
    const mine = list.filter((x) => x.requirement_ids.includes(q.id) && x.status !== "rejected");
    if (!mine.some((x) => x.match !== "search_hit")) {
      addG({ kind: "not_found", requirement_ids: [q.id], description: `${q.id}: chưa tìm thấy trong repository element nào khớp tường minh hoặc theo tên; không có nghĩa là không tồn tại, cần SA xác minh.` });
      if (mine.length) addG({ kind: "needs_verification", requirement_ids: [q.id], description: `${q.id}: chỉ có ${mine.length} kết quả tìm kiếm chưa xác minh (${mine.map((x) => x.ref.id).join(", ")}).` });
    }
  }
  for (const q of inScope) {
    const open = set.issues.filter((i) => i.status === "open" && i.requirement_ids.includes(q.id));
    if (q.status === "needs_clarification" || open.length) addG({ kind: "needs_verification", requirement_ids: [q.id], description: `${q.id}: requirement ${q.status === "needs_clarification" ? "đang cần làm rõ" : `còn issue mở (${open.map((i) => i.kind).join(", ")})`}; context cho requirement này cần xác minh lại.` });
  }
  for (const it of list) {
    const r = ok.find((x) => x.project_id === it.source_project_id)!;
    if (it.kind === "capability" && !providerOf(it)) addG({ kind: "unmapped_capability", requirement_ids: it.requirement_ids, ref: it.ref as EntityRef, description: `${it.ref.id} chưa có service nào provides trong ${r.project_id}.` });
    if (it.kind === "integration") {
      const rel = r.model.relationships.find((x) => x.id === it.ref.id) as Relationship;
      const miss = rel.type === "calls" ? ["protocol", "interaction_pattern"].filter((a) => rel.attributes?.[a] === undefined) : [];
      if (miss.length) addG({ kind: "unclear_dependency", requirement_ids: it.requirement_ids, ref: rel.target, description: `${rel.id} (${rel.source.id} calls ${rel.target.id}) chưa có ${miss.join(", ")}.` });
    }
  }

  // FR-09.11: element chịu tác động = element khớp + element phụ thuộc vào chúng (gọi tới, subscribe).
  const impacted = new Map<string, ImpactedElement>();
  const addI = (ref: EntityRef, project_id: string, reason: string, reqs: string[]) => {
    const k = `${project_id}|${ref.type}/${ref.id}`;
    const cur = impacted.get(k);
    if (cur) cur.requirement_ids = [...new Set([...cur.requirement_ids, ...reqs])];
    else impacted.set(k, { ref, project_id, reason, requirement_ids: [...reqs] });
  };
  for (const it of list) {
    if (it.match === "search_hit" || it.status === "rejected" || !isEntityRef(it.ref)) continue;
    addI(it.ref, it.source_project_id, `được chọn vào context (${it.match})`, it.requirement_ids);
    if (it.kind !== "service" && it.kind !== "interface" && it.kind !== "event") continue;
    const r = ok.find((x) => x.project_id === it.source_project_id)!;
    for (const x of r.model.relationships.filter((y) => y.target.id === it.ref.id && ["calls", "subscribes", "uses"].includes(y.type))) {
      addI(x.source, r.project_id, `${x.id}: ${x.source.id} ${x.type} ${it.ref.id}`, it.requirement_ids);
    }
  }

  // FR-09.09: hạn chế. Không nhắc project không có quyền đọc (BR1).
  const limitations = [
    "Khớp theo tên là heuristic (cặp âm tiết + từ dài) [đề xuất]; item inferred/search_hit cần SA xác nhận.",
    "Không tìm thấy trong repository không có nghĩa là không tồn tại (BR2).",
    ...noBaseline.map((p) => `Project ${p} chưa có baseline approved nên không được dùng làm nguồn.`),
  ];
  const pkg: ArchitectureContextPackage = {
    id: input.id, project_id: s.project_id, requirement_set: { id: set.id, version: set.version }, scope,
    sources: ok.map((r) => r.source), items: list, constraints, gaps, impacted: [...impacted.values()], limitations,
    status: "draft", ...(input.previous ? { rerun_of: input.previous.id } : {}), created_at: now.toISOString(), created_by: actor.id,
  };
  recordAudit(s, actor, input.previous ? "context.rerun" : "context.build", { kind: "ArchitectureContextPackage", id: pkg.id }, now,
    { rationale: `${set.id} v${set.version}: ${list.length} item, ${constraints.length} constraint, ${gaps.length} gap từ ${pkg.sources.map((x) => `${x.project_id}@${x.baseline_version}`).join(", ")}` });
  return pkg;
}

// ---------------------------------------------------------------- FR-09.10: SA bổ sung, loại bỏ, xác nhận

const draftOnly = (pkg: ArchitectureContextPackage) => { if (pkg.status !== "draft") fail("invalid_state", `Package ${pkg.id} đang ${pkg.status}; chỉ sửa được package draft (chạy lại để tạo package mới).`); };

export function reviewContextItems(s: BaselineStore, pkg: ArchitectureContextPackage, ids: string[], state: Exclude<ReviewState, "proposed">, actor: Actor, now: Date, note?: string): ArchitectureContextPackage {
  requirePermission(s, actor, "change.review", now, true);
  draftOnly(pkg);
  if (!["accepted", "rejected", "needs_clarification"].includes(state)) fail("invalid", `Trạng thái không hợp lệ: ${state}`);
  if (!ids.length) fail("invalid", "Cần ít nhất một context item.");
  const out = clone(pkg);
  for (const id of ids) (out.items.find((x) => x.id === id) ?? fail("not_found", `Không có context item ${id} trong ${pkg.id}.`)).status = state;
  recordAudit(s, actor, "context.item.review", { kind: "ArchitectureContextPackage", id: pkg.id }, now, { rationale: `${ids.join(", ")} → ${state}${note ? `: ${note}` : ""}` });
  return out;
}

// SA thêm item tay: ref phải có trong baseline đọc được, giữ nguyên ID và project nguồn (BR4).
export function addContextItem(s: BaselineStore, pkg: ArchitectureContextPackage, sources: BaselineStore[], x: { project_id: string; ref: EntityRef | RelationshipRef; requirement_ids?: string[] }, actor: Actor, now: Date): ArchitectureContextPackage {
  requirePermission(s, actor, "change.review", now, true);
  draftOnly(pkg);
  const r = readable([s, ...sources], actor, now).ok.find((y) => y.project_id === x.project_id) ?? fail("not_found", `Không đọc được baseline của project ${x.project_id}.`);
  for (const q of x.requirement_ids ?? []) if (!pkg.scope.requirement_ids.includes(q)) fail("invalid", `${q} không nằm trong scope của ${pkg.id}.`);
  let kind: ContextItemKind, name: string;
  if (isEntityRef(x.ref)) {
    const hit = entityIndex(r.model).get(x.ref.id);
    if (!hit || hit.type !== x.ref.type) fail("not_found", `Baseline ${r.project_id}@${r.source.baseline_version} không có ${x.ref.type}/${x.ref.id}.`);
    kind = KIND_OF[hit!.type] ?? fail("invalid", `Loại ${x.ref.type} không phải context item (cần capability, service, system, interface, data entity, data store, event).`);
    name = hit!.e.name ?? x.ref.id;
  } else {
    const rel = r.model.relationships.find((y) => y.id === x.ref.id) ?? fail("not_found", `Baseline ${r.project_id} không có relationship ${x.ref.id}.`);
    kind = rel.type === "accesses" ? "dependency" : "integration";
    name = `${rel.source.id} ${rel.type} ${rel.target.id}`;
  }
  if (pkg.items.some((y) => refKey(y.source_project_id, y.ref) === refKey(r.project_id, x.ref))) fail("conflict", `${x.ref.id} của ${r.project_id} đã có trong package.`);
  const out = clone(pkg);
  out.items.push({ id: `CI-${String(out.items.length + 1).padStart(3, "0")}`, kind, ref: x.ref, source_project_id: r.project_id, name, reusable: isEntityRef(x.ref),
    requirement_ids: x.requirement_ids ?? [], match: "confirmed", confidence: 1, status: "accepted", origin: "manual", via: `SA ${actor.id} thêm tay` });
  if (!out.sources.some((y) => y.project_id === r.project_id)) out.sources.push(r.source);
  recordAudit(s, actor, "context.item.add", { kind: "ArchitectureContextPackage", id: pkg.id }, now, { rationale: `${r.project_id} ${x.ref.id}` });
  return out;
}

// draft → confirmed (human). Không còn item proposed; item needs_clarification thì phải quyết định trước.
export function confirmContext(s: BaselineStore, pkg: ArchitectureContextPackage, actor: Actor, now: Date): ArchitectureContextPackage {
  requirePermission(s, actor, "change.review", now, true);
  draftOnly(pkg);
  const pending = pkg.items.filter((x) => x.status === "proposed" || x.status === "needs_clarification");
  if (pending.length) fail("invalid_state", `Còn ${pending.length} context item chưa quyết định: ${pending.map((x) => x.id).join(", ")}.`, pending.map((x) => x.id));
  const out = clone(pkg);
  out.status = "confirmed";
  recordAudit(s, actor, "context.confirm", { kind: "ArchitectureContextPackage", id: pkg.id }, now, { rationale: `${out.items.filter((x) => x.status === "accepted").length} item accepted` });
  return out;
}

// URD-10 chỉ dùng item accepted của package confirmed.
export function usableItems(pkg: ArchitectureContextPackage): ContextItem[] {
  if (pkg.status !== "confirmed") fail("invalid_state", `Package ${pkg.id} đang ${pkg.status}; chỉ dùng package confirmed cho design.`);
  return pkg.items.filter((x) => x.status === "accepted");
}

// ---------------------------------------------------------------- FR-09.12: phát hiện stale, chạy lại

export function contextStaleness(pkg: ArchitectureContextPackage, set: RequirementSet, stores: BaselineStore[]): string[] {
  const reasons: string[] = [];
  if (set.id !== pkg.requirement_set.id) fail("invalid", `Package ${pkg.id} dùng ${pkg.requirement_set.id}, không phải ${set.id}.`);
  if (set.version !== pkg.requirement_set.version) reasons.push(`requirement_set ${pkg.requirement_set.version} → ${set.version}`);
  for (const src of pkg.sources) {
    const st = stores.find((x) => x.project_id === src.project_id);
    if (!st) continue;
    const v = currentApproved(st);
    if (!v) reasons.push(`${src.project_id}: không còn baseline approved`);
    else if (v.version !== src.baseline_version || (v.model_checksum && v.model_checksum !== src.model_checksum)) reasons.push(`${src.project_id}: baseline ${src.baseline_version} → ${v.version}`);
  }
  return reasons;
}

export function markContextStale(s: BaselineStore, pkg: ArchitectureContextPackage, reasons: string[], actor: Actor, now: Date): ArchitectureContextPackage {
  requirePermission(s, actor, "model.read", now);
  if (!reasons.length || pkg.status === "stale") return pkg;
  const out = clone(pkg);
  out.status = "stale";
  out.stale_reasons = reasons;
  recordAudit(s, actor, "context.stale", { kind: "ArchitectureContextPackage", id: pkg.id }, now, { rationale: reasons.join("; ") });
  return out;
}

// ---------------------------------------------------------------- lưu trữ: <store>/context/<id>.json [đề xuất]

const pkgPath = (dir: string, id: string) => {
  if (!PKG_ID_RE.test(id)) fail("invalid", `ID context package "${id}" không hợp lệ.`);
  return resolve(dir, "context", `${id}.json`);
};
export const contextExists = (dir: string, id: string) => existsSync(pkgPath(dir, id));
export function loadContext(dir: string, id: string): ArchitectureContextPackage {
  const p = pkgPath(dir, id);
  if (!existsSync(p)) fail("not_found", `Chưa có context package ${id}.`);
  return JSON.parse(readFileSync(p, "utf8")) as ArchitectureContextPackage;
}
// Package confirmed chỉ được chuyển sang stale; nội dung không đổi.
export function saveContext(dir: string, pkg: ArchitectureContextPackage): void {
  const p = pkgPath(dir, pkg.id);
  if (existsSync(p)) {
    const prev = JSON.parse(readFileSync(p, "utf8")) as ArchitectureContextPackage;
    if (prev.status === "confirmed" || prev.status === "stale") {
      const { status: _a, stale_reasons: _b, ...x } = prev, { status: _c, stale_reasons: _d, ...y } = pkg;
      if (JSON.stringify(x) !== JSON.stringify(y) || (prev.status === "stale" && pkg.status !== "stale")) fail("invalid_state", `Package ${pkg.id} đã ${prev.status}; không sửa được.`);
    }
  }
  mkdirSync(resolve(dir, "context"), { recursive: true });
  writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n");
}
export function listContexts(dir: string): string[] {
  const d = resolve(dir, "context");
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : [];
}
export const nextContextId = (dir: string) => `CTX-${String(listContexts(dir).filter((x) => /^CTX-\d+$/.test(x)).length + 1).padStart(3, "0")}`;
export { COLLECTION_OF };
