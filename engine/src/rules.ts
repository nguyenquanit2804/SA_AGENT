// Cài đặt các rule trong baseline/validation-rules.yaml (v0.2), trừ VIEW-* (cần view, không chỉ model).
// Mỗi hàm trả về finding thô; severity lấy từ file rule theo profile ở report.ts.
import type {
  AnyEntity, ArchitectureModel, CatalogueEntry, EntityRef, EntityType, RawFinding, Relationship,
} from "./types.ts";

export const COLLECTIONS: Record<string, EntityType> = {
  systems: "System", applications: "Application", application_components: "ApplicationComponent",
  services: "Service", service_capabilities: "ServiceCapability", interfaces: "Interface", events: "Event",
  data_entities: "DataEntity", data_stores: "DataStore", actors: "Actor", use_cases: "UseCase",
  flows: "Flow", flow_steps: "FlowStep",
};

// Rule không phải lỗi dangling/schema/ID thì mới được GovernanceException che (GOVERNANCE §6).
export const NON_EXCEPTABLE = new Set([
  "MOD-ID-001", "MOD-ID-002", "MOD-ID-003", "MOD-SCH-001", "MOD-SCH-002", "MOD-REF-001",
  "EVT-003", "DEP-001", "DEP-003", "DEP-005", "FLOW-010",
]);

export type Ctx = {
  model: ArchitectureModel;
  previous?: ArchitectureModel;
  catalogue: CatalogueEntry[];
  entities: Map<string, { type: EntityType; e: AnyEntity }>;
  byType: Map<EntityType, AnyEntity[]>;
  rels: Relationship[];
  // Relationship khớp catalogue và cả hai đầu tồn tại đúng loại.
  valid: { r: Relationship; entry: CatalogueEntry }[];
  stepFlow: Map<string, string>;
};

const asList = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
const ref = (type: EntityType, id: string): EntityRef => ({ type, id });

export function matchEntry(catalogue: CatalogueEntry[], r: Relationship): CatalogueEntry | undefined {
  return catalogue.find((c) => c.type === r.type
    && asList(c.source).includes(r.source?.type) && asList(c.target).includes(r.target?.type));
}

export function buildCtx(model: ArchitectureModel, catalogue: CatalogueEntry[], previous?: ArchitectureModel): Ctx {
  const entities = new Map<string, { type: EntityType; e: AnyEntity }>();
  const byType = new Map<EntityType, AnyEntity[]>();
  for (const [col, type] of Object.entries(COLLECTIONS)) {
    const list = Array.isArray(model?.entities?.[col]) ? model.entities[col] : [];
    byType.set(type, list);
    for (const e of list) if (e?.id && !entities.has(e.id)) entities.set(e.id, { type, e });
  }
  const rels = Array.isArray(model?.relationships) ? model.relationships.filter((r) => r && r.source && r.target) : [];
  const valid: Ctx["valid"] = [];
  for (const r of rels) {
    const entry = matchEntry(catalogue, r);
    const s = entities.get(r.source.id);
    const t = entities.get(r.target.id);
    if (entry && s?.type === r.source.type && t?.type === r.target.type) valid.push({ r, entry });
  }
  const stepFlow = new Map<string, string>();
  for (const { r, entry } of valid) if (entry.id === "R17") stepFlow.set(r.target.id, r.source.id);
  return { model, previous, catalogue, entities, byType, rels, valid, stepFlow };
}

const of = (c: Ctx, catId: string) => c.valid.filter((v) => v.entry.id === catId).map((v) => v.r);
const list = (c: Ctx, t: EntityType) => c.byType.get(t) ?? [];

function countBy(rels: Relationship[], side: "source" | "target") {
  const m = new Map<string, number>();
  for (const r of rels) m.set(r[side].id, (m.get(r[side].id) ?? 0) + 1);
  return m;
}

// Entity loại `type` không có relationship catalogue `catId` trỏ tới (side = target) hoặc đi ra (side = source).
function missing(c: Ctx, type: EntityType, catId: string, side: "source" | "target", ruleId: string, msg: (id: string) => string): RawFinding[] {
  const ids = new Set(of(c, catId).map((r) => r[side].id));
  return list(c, type).filter((e) => !ids.has(e.id)).map((e) => ({ rule_id: ruleId, message: msg(e.id), affected_refs: [ref(type, e.id)] }));
}

function parseCard(s: string): { min: number; max: number } {
  const [a, b] = String(s).split("..");
  return { min: Number(a), max: b === "N" ? Infinity : Number(b) };
}

const tokens = (s: string) => s.toLowerCase().replace(/^de-/, "").split(/[^a-z0-9]+/).filter((t) => t.length >= 2).map((t) => t.replace(/s$/, ""));

function hasCycle(nodes: string[], next: (id: string) => string[]): string[][] {
  const cycles: string[][] = [];
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (n: string) => {
    state.set(n, 1); stack.push(n);
    for (const m of next(n)) {
      if (state.get(m) === 1) cycles.push(stack.slice(stack.indexOf(m)).concat(m));
      else if (!state.has(m)) visit(m);
    }
    stack.pop(); state.set(n, 2);
  };
  for (const n of nodes) if (!state.has(n)) visit(n);
  return cycles;
}

export const RULES: Record<string, (c: Ctx) => RawFinding[]> = {
  // ---- Định danh, tham chiếu, catalogue ----
  "MOD-ID-001": (c) => {
    const out: RawFinding[] = [];
    const seen = new Map<string, string>();
    for (const [col, type] of Object.entries(COLLECTIONS)) {
      for (const e of (c.model?.entities?.[col] ?? []) as AnyEntity[]) {
        if (!e?.id) continue;
        if (seen.has(e.id)) out.push({ rule_id: "MOD-ID-001", message: `Entity ID ${e.id} trùng (${seen.get(e.id)} và ${type}).`, affected_refs: [ref(type, e.id)] });
        else seen.set(e.id, type);
      }
    }
    const relSeen = new Set<string>();
    for (const r of c.rels) {
      if (relSeen.has(r.id)) out.push({ rule_id: "MOD-ID-001", message: `Relationship ID ${r.id} trùng.`, affected_refs: [{ id: r.id }] });
      relSeen.add(r.id);
    }
    const nodeSeen = new Set<string>();
    for (const n of c.model?.deployment_topology?.nodes ?? []) {
      if (nodeSeen.has(n.id)) out.push({ rule_id: "MOD-ID-001", message: `Topology node ID ${n.id} trùng.`, affected_refs: [] });
      nodeSeen.add(n.id);
    }
    return out;
  },

  // Cần model version trước (--previous). Không có thì rule không được đánh giá.
  "MOD-ID-003": (c) => {
    if (!c.previous) return [];
    const prev = buildCtx(c.previous, c.catalogue);
    const out: RawFinding[] = [];
    for (const [id, { type, e }] of prev.entities) {
      if (c.entities.has(id) || !e.name) continue;
      const renamed = list(c, type).find((x) => x.name === e.name && !prev.entities.has(x.id));
      if (renamed) out.push({ rule_id: "MOD-ID-003", message: `${type} "${e.name}" đổi ID từ ${id} sang ${renamed.id}.`, affected_refs: [ref(type, renamed.id)] });
    }
    return out;
  },

  "MOD-REF-001": (c) => {
    const out: RawFinding[] = [];
    for (const r of c.rels) {
      for (const side of ["source", "target"] as const) {
        const found = c.entities.get(r[side].id);
        if (!found) out.push({ rule_id: "MOD-REF-001", message: `${r.id}: ${side} ${r[side].type} ${r[side].id} không tồn tại.`, affected_refs: [{ id: r.id }] });
        else if (found.type !== r[side].type) out.push({ rule_id: "MOD-REF-001", message: `${r.id}: ${side} ${r[side].id} là ${found.type}, không phải ${r[side].type}.`, affected_refs: [{ id: r.id }] });
      }
    }
    const checkRef = (owner: EntityRef, label: string, x?: EntityRef) => {
      if (!x?.id) return;
      const found = c.entities.get(x.id);
      if (!found || found.type !== x.type) out.push({ rule_id: "MOD-REF-001", message: `${owner.id}.${label} trỏ tới ${x.type} ${x.id} không tồn tại.`, affected_refs: [owner] });
    };
    for (const s of list(c, "FlowStep")) checkRef(ref("FlowStep", s.id), "source", s.source as EntityRef | undefined);
    for (const a of list(c, "Actor")) checkRef(ref("Actor", a.id), "reference", a.reference as EntityRef | undefined);
    return out;
  },

  "MOD-REL-001": (c) => c.rels
    .filter((r) => !c.catalogue.some((e) => e.type === r.type))
    .map((r) => ({ rule_id: "MOD-REL-001", message: `${r.id}: type "${r.type}" không có trong catalogue.`, affected_refs: [{ id: r.id }] })),

  "MOD-REL-002": (c) => c.rels
    .filter((r) => !["publishes", "subscribes"].includes(r.type)) // R13/R14 báo qua EVT-002
    .filter((r) => c.catalogue.some((e) => e.type === r.type) && !matchEntry(c.catalogue, r))
    .map((r) => ({ rule_id: "MOD-REL-002", message: `${r.id}: ${r.source.type} ${r.type} ${r.target.type} không khớp catalogue.`, affected_refs: [{ id: r.id }] })),

  "MOD-REL-003": (c) => {
    const seen = new Map<string, string>();
    const out: RawFinding[] = [];
    for (const { r } of c.valid) {
      const extra = r.type === "relates-to" ? `|${r.attributes?.relation_name ?? ""}` : "";
      const key = `${r.type}|${r.source.id}|${r.target.id}${extra}`;
      const first = seen.get(key);
      if (first) out.push({ rule_id: "MOD-REL-003", message: `${r.id} trùng nghĩa với ${first} (${r.source.id} ${r.type} ${r.target.id}).`, affected_refs: [{ id: r.id }, { id: first }] });
      else seen.set(key, r.id);
    }
    return out;
  },

  // Attribute của relationship theo catalogue: thiếu attribute bắt buộc hoặc key lạ → MOD-SCH-001, sai enum → MOD-SCH-002.
  "MOD-SCH-001": (c) => {
    const out: RawFinding[] = [];
    for (const { r, entry } of c.valid) {
      const spec = entry.attributes ?? {};
      for (const [k, a] of Object.entries(spec)) {
        if (a.required && r.attributes?.[k] === undefined) out.push({ rule_id: "MOD-SCH-001", message: `${r.id} (${entry.id}) thiếu attribute bắt buộc ${k}.`, affected_refs: [{ id: r.id, catalogue_id: entry.id }] });
      }
      for (const k of Object.keys(r.attributes ?? {})) {
        if (!(k in spec)) out.push({ rule_id: "MOD-SCH-001", message: `${r.id} (${entry.id}) có attribute không khai báo: ${k}.`, affected_refs: [{ id: r.id, catalogue_id: entry.id }] });
      }
    }
    return out;
  },
  "MOD-SCH-002": (c) => {
    const out: RawFinding[] = [];
    for (const { r, entry } of c.valid) {
      for (const [k, a] of Object.entries(entry.attributes ?? {})) {
        const v = r.attributes?.[k];
        if (v === undefined || !a.type.includes("|")) continue;
        const allowed = a.type.split("|").map((s) => s.trim());
        if (!allowed.includes(String(v))) out.push({ rule_id: "MOD-SCH-002", message: `${r.id}.${k} = "${v}" không thuộc ${allowed.join(" | ")}.`, affected_refs: [{ id: r.id, catalogue_id: entry.id }] });
      }
    }
    return out;
  },

  // ---- Cardinality và sở hữu ----
  // Chỉ kiểm cardinality tối đa ở đây (mọi profile). Thiếu tối thiểu báo qua rule riêng (REL-OWN-*, UC-*, FLOW-001, ...).
  "REL-CARD-001": (c) => {
    const out: RawFinding[] = [];
    for (const entry of c.catalogue) {
      const rels = of(c, entry.id);
      const perSource = parseCard(entry.cardinality.source).max;
      const perTarget = parseCard(entry.cardinality.target).max;
      for (const [id, n] of countBy(rels, "source")) if (n > perSource)
        out.push({ rule_id: "REL-CARD-001", message: `${id} có ${n} quan hệ ${entry.id} (${entry.type}) đi ra, tối đa ${perSource}.`, affected_refs: rels.filter((r) => r.source.id === id).map((r) => ({ id: r.id, catalogue_id: entry.id })) });
      for (const [id, n] of countBy(rels, "target")) if (n > perTarget)
        out.push({ rule_id: "REL-CARD-001", message: `${id} là đích của ${n} quan hệ ${entry.id} (${entry.type}), tối đa ${perTarget}.`, affected_refs: rels.filter((r) => r.target.id === id).map((r) => ({ id: r.id, catalogue_id: entry.id })) });
    }
    return out;
  },
  "REL-OWN-001": (c) => missing(c, "Application", "R01", "target", "REL-OWN-001", (id) => `Application ${id} không thuộc System nào.`),
  "REL-OWN-002": (c) => missing(c, "Service", "R02", "target", "REL-OWN-002", (id) => `Service ${id} không thuộc System nào.`),
  "REL-OWN-003": (c) => missing(c, "DataStore", "R03", "target", "REL-OWN-003", (id) => `DataStore ${id} không thuộc System nào.`),
  "REL-OWN-004": (c) => missing(c, "ApplicationComponent", "R04", "target", "REL-OWN-004", (id) => `ApplicationComponent ${id} không thuộc Application nào.`),
  "REL-OWN-005": (c) => missing(c, "ServiceCapability", "R07", "target", "REL-OWN-005", (id) => `ServiceCapability ${id} không thuộc Service nào.`),
  "REL-OWN-006": (c) => missing(c, "DataEntity", "R10", "target", "REL-OWN-006", (id) => `DataEntity ${id} chưa có owner (R10).`),
  "REL-OWN-007": (c) => missing(c, "Flow", "R16", "target", "REL-OWN-007", (id) => `Flow ${id} không thuộc UseCase nào.`),
  "REL-OWN-008": (c) => missing(c, "FlowStep", "R17", "target", "REL-OWN-008", (id) => `FlowStep ${id} không thuộc Flow nào.`),

  "REL-SELF-001": (c) => of(c, "R06").filter((r) => r.source.id === r.target.id)
    .map((r) => ({ rule_id: "REL-SELF-001", message: `${r.source.id} depends-on chính nó (${r.id}).`, affected_refs: [{ id: r.id, catalogue_id: "R06" }] })),
  "REL-SELF-002": (c) => of(c, "R09").filter((r) => r.source.id === r.target.id)
    .map((r) => ({ rule_id: "REL-SELF-002", message: `${r.source.id} calls chính nó (${r.id}).`, affected_refs: [{ id: r.id, catalogue_id: "R09" }] })),
  "REL-CYCLE-001": (c) => {
    const rels = of(c, "R06").filter((r) => r.source.id !== r.target.id);
    const next = (id: string) => rels.filter((r) => r.source.id === id).map((r) => r.target.id);
    return hasCycle(list(c, "ApplicationComponent").map((e) => e.id), next).map((cy) => ({
      rule_id: "REL-CYCLE-001", message: `Vòng phụ thuộc: ${cy.join(" → ")}.`,
      affected_refs: [...new Set(cy)].map((id) => ref("ApplicationComponent", id)),
    }));
  },
  "REL-CAP-001": (c) => missing(c, "Service", "R07", "source", "REL-CAP-001", (id) => `Service ${id} chưa cung cấp ServiceCapability nào.`),
  "REL-INT-001": (c) => missing(c, "Interface", "R08", "target", "REL-INT-001", (id) => `Interface ${id} không được expose bởi ServiceCapability nào.`),
  // "Dùng từ bên ngoài": capability được FlowStep invoke mà source của step khác Service cung cấp capability.
  "REL-INT-002": (c) => {
    const exposed = new Set(of(c, "R08").map((r) => r.source.id));
    const provider = new Map(of(c, "R07").map((r) => [r.target.id, r.source.id]));
    const out: RawFinding[] = [];
    for (const r of of(c, "R18")) {
      const cap = r.target.id;
      const step = c.entities.get(r.source.id)?.e;
      const caller = (step?.source as EntityRef | undefined)?.id;
      if (!exposed.has(cap) && caller && caller !== provider.get(cap))
        out.push({ rule_id: "REL-INT-002", message: `Capability ${cap} được ${caller} gọi (qua ${r.source.id}) nhưng chưa có Interface.`, affected_refs: [ref("ServiceCapability", cap)] });
    }
    return out;
  },

  // ---- Dữ liệu ----
  // DATA-001 (role ngoài pk/fk/important) do JSON Schema bắt, xem schema.ts.
  "DATA-002": (c) => {
    const out: RawFinding[] = [];
    for (const d of list(c, "DataEntity")) {
      const names = ((d.attributes ?? []) as { name: string }[]).map((a) => a.name);
      const dup = names.filter((n, i) => names.indexOf(n) !== i);
      for (const n of new Set(dup)) out.push({ rule_id: "DATA-002", message: `${d.id} có attribute trùng tên: ${n}.`, affected_refs: [ref("DataEntity", d.id)] });
    }
    return out;
  },
  "DATA-003": (c) => list(c, "DataEntity")
    .filter((d) => ((d.attributes ?? []) as { role?: string }[]).filter((a) => a.role === "pk").length > 1)
    .map((d) => ({ rule_id: "DATA-003", message: `${d.id} có khoá chính ghép (nhiều attribute pk).`, affected_refs: [ref("DataEntity", d.id)] })),
  // Heuristic: mỗi fk cần một R23 "phía 1" (entity là target, hoặc là source với cardinality N:1).
  // Ghép theo tên trước (id_user ↔ DE-USER), fk còn lại ghép theo thứ tự với R23 chưa dùng; fk thừa thì báo.
  "DATA-004": (c) => {
    const out: RawFinding[] = [];
    const r23 = of(c, "R23");
    for (const d of list(c, "DataEntity")) {
      const fks = ((d.attributes ?? []) as { name: string; role?: string }[]).filter((a) => a.role === "fk");
      if (!fks.length) continue;
      const parents = r23
        .filter((r) => r.source.id !== r.target.id)
        .map((r) => (r.target.id === d.id ? r.source.id : r.source.id === d.id && r.attributes?.cardinality === "N:1" ? r.target.id : undefined))
        .filter((x): x is string => !!x);
      const unused = [...parents];
      const unmatched: string[] = [];
      for (const fk of fks) {
        const fkTok = tokens(fk.name.replace(/^id_/i, "").replace(/_id$/i, ""));
        const i = unused.findIndex((p) => {
          const pe = c.entities.get(p)?.e;
          const pt = new Set([...tokens(p), ...tokens(String(pe?.name ?? ""))]);
          return fkTok.some((t) => pt.has(t));
        });
        if (i >= 0) unused.splice(i, 1); else unmatched.push(fk.name);
      }
      for (const name of unmatched) {
        if (unused.length) { unused.shift(); continue; }
        out.push({ rule_id: "DATA-004", message: `${d.id}.${name} là fk nhưng không khớp quan hệ R23 nào.`, affected_refs: [ref("DataEntity", d.id)] });
      }
    }
    return out;
  },
  // Heuristic: (a) DataStore được nhiều Service accesses; (b) Service accesses DataStore mà không own DataEntity nào.
  "DATA-005": (c) => {
    const out: RawFinding[] = [];
    const access = of(c, "R11");
    const owners = new Set(of(c, "R10").map((r) => r.source.id));
    for (const [store, n] of countBy(access, "target")) if (n > 1) {
      const svcs = access.filter((r) => r.target.id === store).map((r) => r.source.id);
      out.push({ rule_id: "DATA-005", message: `${n} service cùng accesses ${store} (${svcs.join(", ")}). Owner (R10), nơi lưu (R12) và truy cập (R11) cần SA xác nhận.`, affected_refs: [ref("DataStore", store)] });
    }
    for (const svc of new Set(access.map((r) => r.source.id))) if (!owners.has(svc)) {
      const stores = access.filter((r) => r.source.id === svc).map((r) => `${r.target.id} (${r.attributes?.access_mode ?? "?"})`);
      out.push({ rule_id: "DATA-005", message: `${svc} accesses ${stores.join(", ")} nhưng không own DataEntity nào.`, affected_refs: [ref("Service", svc)] });
    }
    return out;
  },

  // ---- Event ----
  // Event v0.2 không có status; coi mọi Event là active.
  "EVT-001": (c) => missing(c, "Event", "R13", "target", "EVT-001", (id) => `Event ${id} chưa có publisher (R13).`),
  "EVT-002": (c) => c.rels
    .filter((r) => (r.type === "publishes" || r.type === "subscribes") && !matchEntry(c.catalogue, r))
    .map((r) => ({ rule_id: "EVT-002", message: `${r.id}: ${r.type} cần source Service/System và target Event, đang là ${r.source.type} → ${r.target.type}.`, affected_refs: [{ id: r.id }] })),
  "EVT-003": (c) => list(c, "FlowStep")
    .filter((s) => (s.wait_for as any)?.event_id && c.entities.get((s.wait_for as any).event_id)?.type !== "Event")
    .map((s) => ({ rule_id: "EVT-003", message: `${s.id}.wait_for.event_id ${(s.wait_for as any).event_id} không phải Event tồn tại.`, affected_refs: [ref("FlowStep", s.id)] })),
  "EVT-004": (c) => {
    const subs = new Set(of(c, "R14").map((r) => `${r.source.id}|${r.target.id}`));
    return list(c, "FlowStep").filter((s) => (s.wait_for as any)?.type === "event" && (s.wait_for as any)?.event_id)
      .filter((s) => !subs.has(`${(s.source as EntityRef | undefined)?.id}|${(s.wait_for as any).event_id}`))
      .map((s) => ({ rule_id: "EVT-004", message: `${s.id} chờ ${(s.wait_for as any).event_id}; việc chờ không tự tạo subscription (R14).`, affected_refs: [ref("FlowStep", s.id)] }));
  },

  // ---- Use case ----
  "UC-001": (c) => missing(c, "UseCase", "R15", "target", "UC-001", (id) => `UseCase ${id} chưa có Actor (R15).`),
  "UC-002": (c) => {
    const main = of(c, "R16").filter((r) => r.attributes?.role === "main");
    const n = countBy(main, "source");
    return list(c, "UseCase").filter((u) => (n.get(u.id) ?? 0) !== 1)
      .map((u) => ({ rule_id: "UC-002", message: `UseCase ${u.id} có ${n.get(u.id) ?? 0} flow main, cần đúng 1.`, affected_refs: [ref("UseCase", u.id)] }));
  },
  // Trùng nội dung với REL-OWN-007 trong baseline; giữ cả hai để mỗi rule có fixture riêng.
  "UC-003": (c) => missing(c, "Flow", "R16", "target", "UC-003", (id) => `Flow ${id} không được UseCase nào hiện thực hoá.`),
  "UC-004": (c) => {
    const want: Record<string, EntityType | undefined> = { application: "Application", system: "System" };
    return list(c, "Actor").filter((a) => {
      const r = a.reference as EntityRef | undefined;
      return r && r.type !== want[String(a.type)];
    }).map((a) => ({ rule_id: "UC-004", message: `Actor ${a.id} (type ${a.type}) có reference ${(a.reference as EntityRef).type}; chỉ cho Application với application, System với system.`, affected_refs: [ref("Actor", a.id)] }));
  },
  "UC-005": (c) => list(c, "UseCase").flatMap((u) => ((u.requirement_refs ?? []) as string[])
    .filter((x) => c.entities.has(x))
    .map((x) => ({ rule_id: "UC-005", message: `${u.id}.requirement_refs "${x}" trùng ID entity; được hiểu là định danh ngoài.`, affected_refs: [ref("UseCase", u.id)] }))),

  // ---- Flow ----
  "FLOW-001": (c) => missing(c, "Flow", "R17", "source", "FLOW-001", (id) => `Flow ${id} chưa có FlowStep nào.`),
  "FLOW-002": (c) => {
    const has = new Set(of(c, "R18").map((r) => r.source.id));
    return list(c, "FlowStep").filter((s) => s.type === "invoke" && !has.has(s.id))
      .map((s) => ({ rule_id: "FLOW-002", message: `FlowStep invoke ${s.id} không có quan hệ R18.`, affected_refs: [ref("FlowStep", s.id)] }));
  },
  "FLOW-003": (c) => of(c, "R18").filter((r) => c.entities.get(r.source.id)?.e.type !== "invoke")
    .map((r) => ({ rule_id: "FLOW-003", message: `${r.id}: R18 xuất phát từ ${r.source.id} không phải step invoke.`, affected_refs: [{ id: r.id, catalogue_id: "R18" }] })),
  "FLOW-004": (c) => {
    const has = new Set(of(c, "R19").map((r) => r.source.id));
    return list(c, "FlowStep").filter((s) => s.type === "event" && !has.has(s.id))
      .map((s) => ({ rule_id: "FLOW-004", message: `FlowStep event ${s.id} chưa có quan hệ R19.`, affected_refs: [ref("FlowStep", s.id)] }));
  },
  "FLOW-005": (c) => list(c, "FlowStep").filter((s) => s.type === "condition"
    && (!String(s.condition ?? "").trim() || ((s.outcomes ?? []) as unknown[]).length < 2))
    .map((s) => ({ rule_id: "FLOW-005", message: `Step condition ${s.id} cần condition và ít nhất 2 outcome.`, affected_refs: [ref("FlowStep", s.id)] })),
  "FLOW-006": (c) => list(c, "FlowStep").flatMap((s) => {
    const names = ((s.outcomes ?? []) as { name: string }[]).map((o) => o.name);
    return [...new Set(names.filter((n, i) => names.indexOf(n) !== i))]
      .map((n) => ({ rule_id: "FLOW-006", message: `${s.id} có outcome trùng tên: ${n}.`, affected_refs: [ref("FlowStep", s.id)] }));
  }),
  "FLOW-007": (c) => list(c, "FlowStep").filter((s) => s.type === "parallel" && ((s.branches ?? []) as unknown[]).length < 2)
    .map((s) => ({ rule_id: "FLOW-007", message: `Step parallel ${s.id} cần ít nhất 2 nhánh.`, affected_refs: [ref("FlowStep", s.id)] })),
  "FLOW-008": (c) => list(c, "FlowStep").filter((s) => {
    if (s.type !== "wait") return false;
    const w = s.wait_for as { type?: string; event_id?: string; timeout?: string } | undefined;
    if (!w) return true;
    return w.type === "event" ? !w.event_id : !w.timeout;
  }).map((s) => ({ rule_id: "FLOW-008", message: `Step wait ${s.id} thiếu wait_for hoặc event_id/timeout.`, affected_refs: [ref("FlowStep", s.id)] })),
  "FLOW-009": (c) => of(c, "R22").filter((r) => {
    const a = c.stepFlow.get(r.source.id), b = c.stepFlow.get(r.target.id);
    return a !== undefined && b !== undefined && a !== b;
  }).map((r) => ({ rule_id: "FLOW-009", message: `${r.id}: ${r.source.id} và ${r.target.id} thuộc hai Flow khác nhau.`, affected_refs: [{ id: r.id, catalogue_id: "R22" }] })),
  "FLOW-010": (c) => list(c, "FlowStep").flatMap((s) => {
    const targets = [
      ...((s.outcomes ?? []) as { name: string; transition_to: string }[]).map((o) => ({ label: `outcome ${o.name}`, to: o.transition_to })),
      ...((s.branches ?? []) as string[]).map((b) => ({ label: "branch", to: b })),
    ];
    return targets.filter((t) => {
      const found = c.entities.get(t.to);
      if (found?.type !== "FlowStep") return true;
      const a = c.stepFlow.get(s.id), b = c.stepFlow.get(t.to);
      return a !== undefined && b !== undefined && a !== b;
    }).map((t) => ({ rule_id: "FLOW-010", message: `${s.id} ${t.label} → ${t.to} không phải FlowStep hợp lệ trong cùng Flow.`, affected_refs: [ref("FlowStep", s.id)] }));
  }),
  // Một finding gom mọi step condition, nhắc rằng biểu thức không được thực thi.
  "FLOW-011": (c) => {
    const conds = list(c, "FlowStep").filter((s) => s.type === "condition" && String(s.condition ?? "").trim());
    if (!conds.length) return [];
    const flows = [...new Set(conds.map((s) => c.stepFlow.get(s.id)).filter((x): x is string => !!x))];
    return [{ rule_id: "FLOW-011", message: `${conds.length} condition (${conds.map((s) => s.id).join(", ")}) lưu như mô tả, không được thực thi.`, affected_refs: flows.map((f) => ref("Flow", f)) }];
  },

  // ---- Deployment ----
  "DEP-001": (c) => {
    const nodes = new Set((c.model?.deployment_topology?.nodes ?? []).map((n) => n.id));
    const out: RawFinding[] = [];
    for (const [id, { type, e }] of c.entities) for (const t of ((e.deployment as any)?.targets ?? []) as { target: string }[])
      if (!nodes.has(t.target)) out.push({ rule_id: "DEP-001", message: `${id}: deployment target ${t.target} không phải topology node.`, affected_refs: [ref(type, id)] });
    return out;
  },
  "DEP-002": (c) => {
    const out: RawFinding[] = [];
    for (const [id, { type, e }] of c.entities) for (const t of ((e.deployment as any)?.targets ?? []) as { replicas?: number }[])
      if (t.replicas !== undefined && !(Number.isInteger(t.replicas) && t.replicas >= 1))
        out.push({ rule_id: "DEP-002", message: `${id}: replicas = ${t.replicas}, cần số nguyên ≥ 1.`, affected_refs: [ref(type, id)] });
    return out;
  },
  "DEP-003": (c) => {
    const nodes = c.model?.deployment_topology?.nodes ?? [];
    const ids = new Set(nodes.map((n) => n.id));
    return nodes.filter((n) => n.parent && !ids.has(n.parent))
      .map((n) => ({ rule_id: "DEP-003", message: `Topology node ${n.id}: parent ${n.parent} không tồn tại.`, affected_refs: [] }));
  },
  "DEP-004": (c) => {
    const nodes = c.model?.deployment_topology?.nodes ?? [];
    const parent = new Map(nodes.map((n) => [n.id, n.parent]));
    return hasCycle(nodes.map((n) => n.id), (id) => { const p = parent.get(id); return p && parent.has(p) ? [p] : []; })
      .map((cy) => ({ rule_id: "DEP-004", message: `Vòng parent trong topology: ${cy.join(" → ")}.`, affected_refs: [] }));
  },
  "DEP-005": (c) => {
    const topo = c.model?.deployment_topology;
    const ids = new Set((topo?.nodes ?? []).map((n) => n.id));
    return (topo?.connections ?? []).filter((x) => !ids.has(x.from) || !ids.has(x.to))
      .map((x) => ({ rule_id: "DEP-005", message: `Topology connection ${x.from} → ${x.to} trỏ tới node không tồn tại.`, affected_refs: [] }));
  },
  "DEP-006": (c) => (c.model?.deployment_topology?.connections ?? []).filter((x) => x.from === x.to)
    .map((x) => ({ rule_id: "DEP-006", message: `Topology connection nối ${x.from} với chính nó.`, affected_refs: [] })),
  "DEP-007": (c) => list(c, "System").filter((s) => s.type === "external" && ((s.deployment as any)?.targets ?? []).length)
    .map((s) => ({ rule_id: "DEP-007", message: `System external ${s.id} có deployment metadata nội bộ; cần review.`, affected_refs: [ref("System", s.id)] })),
};

// Rule đánh giá ở chỗ khác hoặc chưa đánh giá được với input chỉ có model.
export const SCHEMA_RULES = ["MOD-ID-002", "DATA-001"]; // sinh từ schema.ts (cùng MOD-SCH-001/002)
// VIEW-005 phần model (trạng thái diff trên entity) luôn chạy; phần còn lại cần --views.
export const NOT_EVALUATED_MODEL_ONLY = ["VIEW-001", "VIEW-002", "VIEW-003", "VIEW-004"];
