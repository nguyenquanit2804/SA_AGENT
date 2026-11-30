// FR-05.04 bộ lọc view theo domain, system, application, flow, trạng thái model.
// Lọc là phép chiếu trên bản sao model: không sửa model gốc, không thêm phần tử mới. View sinh từ model đã chiếu.
// [đề xuất] cách chiếu (cần Model Steward chốt):
//   - Mỗi chiều lọc chọn "hạt giống" rồi mở rộng xuống theo quan hệ chứa/sở hữu; các chiều kết hợp bằng AND, trong một chiều là OR.
//   - Thêm hàng xóm trực tiếp (1 bước, mọi relationship hợp lệ) làm ngữ cảnh, không mở rộng tiếp từ hàng xóm.
//     Khi có lọc domain, hàng xóm mang domain khác không được thêm.
//   - model_status lọc theo `status` của entity (EntityStatus active|planned|deprecated); entity không có field status được giữ.
//   - Relationship giữ khi cả hai đầu còn. Topology giữ node mà entity còn lại deploy tới, kèm node cha.
import type { Ctx } from "./rules.ts";
import { buildCtx, COLLECTIONS } from "./rules.ts";
import type { ArchitectureModel, EntityType } from "./types.ts";

// [từ FR] FR-05.04, R1-IO/URD-05-IO.md ViewRequest.filters. Cho phép nhiều giá trị (OR).
export type ViewFilters = { domain?: string[]; system?: string[]; application?: string[]; flow?: string[]; model_status?: string[] };
export const FILTER_KEYS = ["domain", "system", "application", "flow", "model_status"] as const;
export const ENTITY_STATUSES = ["active", "planned", "deprecated"];

export class ViewFilterError extends Error {}

export const hasFilters = (f?: ViewFilters) => !!f && FILTER_KEYS.some((k) => (f[k]?.length ?? 0) > 0);

// Dạng chuẩn: bỏ chiều rỗng, bỏ trùng, sắp xếp; để ghi vào view và so sánh ổn định.
export function normalizeFilters(f?: ViewFilters): ViewFilters | undefined {
  if (!f) return undefined;
  const out: ViewFilters = {};
  for (const k of Object.keys(f)) if (!(FILTER_KEYS as readonly string[]).includes(k)) throw new ViewFilterError(`Bộ lọc không hỗ trợ: ${k}. Chọn: ${FILTER_KEYS.join(", ")}.`);
  for (const k of FILTER_KEYS) {
    const v = [...new Set((f[k] ?? []).map((x) => String(x).trim()).filter(Boolean))].sort();
    if (v.length) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

// Quan hệ mở rộng xuống từ hạt giống: chứa (R01–R04), cung cấp/expose (R07, R08), sở hữu dữ liệu (R10, R12).
const DOWN = new Set(["R01", "R02", "R03", "R04", "R07", "R08", "R10", "R12"]);

function closure(c: Ctx, seeds: Set<string>, edges: Set<string>): Set<string> {
  const keep = new Set(seeds);
  let grew = true;
  while (grew) {
    grew = false;
    for (const { r, entry } of c.valid) {
      if (edges.has(entry.id) && keep.has(r.source.id) && !keep.has(r.target.id)) { keep.add(r.target.id); grew = true; }
    }
  }
  return keep;
}

// Flow: bước (R17), use case (R16) và actor (R15), source của bước, đích của bước (R18–R21) và service cung cấp capability (R07).
function flowReach(c: Ctx, flows: Set<string>): Set<string> {
  const keep = new Set(flows);
  const steps = new Set<string>();
  for (const { r, entry } of c.valid) {
    if (entry.id === "R17" && flows.has(r.source.id)) { steps.add(r.target.id); keep.add(r.target.id); }
    if (entry.id === "R16" && flows.has(r.target.id)) keep.add(r.source.id);
  }
  for (const { r, entry } of c.valid) if (entry.id === "R15" && keep.has(r.target.id) && c.entities.get(r.target.id)?.type === "UseCase") keep.add(r.source.id);
  for (const s of steps) {
    const src = (c.entities.get(s)?.e as { source?: { id: string } } | undefined)?.source?.id;
    if (src && c.entities.has(src)) keep.add(src);
  }
  const caps = new Set<string>();
  for (const { r, entry } of c.valid) {
    if (["R18", "R19", "R20", "R21"].includes(entry.id) && steps.has(r.source.id)) { keep.add(r.target.id); if (entry.id === "R18") caps.add(r.target.id); }
  }
  for (const { r, entry } of c.valid) if (entry.id === "R07" && caps.has(r.target.id)) keep.add(r.source.id);
  return keep;
}

function seedsOf(c: Ctx, k: "domain" | "system" | "application" | "flow", vals: string[]): Set<string> {
  const ids = new Set<string>();
  if (k === "domain") {
    for (const [id, { e }] of c.entities) if (typeof e.domain === "string" && vals.includes(e.domain)) ids.add(id);
    const known = new Set([...c.entities.values()].map(({ e }) => e.domain).filter((d) => typeof d === "string"));
    const miss = vals.filter((v) => !known.has(v));
    if (miss.length) throw new ViewFilterError(`Không có entity nào thuộc domain: ${miss.join(", ")}.`);
    return closure(c, ids, DOWN);
  }
  const type: EntityType = k === "system" ? "System" : k === "application" ? "Application" : "Flow";
  const miss = vals.filter((v) => c.entities.get(v)?.type !== type);
  if (miss.length) throw new ViewFilterError(`Không có ${type}: ${miss.join(", ")}.`);
  const seeds = new Set(vals);
  return k === "flow" ? flowReach(c, seeds) : closure(c, seeds, DOWN);
}

// Trả về bản sao model đã chiếu theo bộ lọc. Không có bộ lọc → bản sao nguyên vẹn.
export function filterModel(c: Ctx, filters?: ViewFilters): ArchitectureModel {
  const f = normalizeFilters(filters);
  const m = structuredClone(c.model);
  if (!f) return m;
  const bad = (f.model_status ?? []).filter((s) => !ENTITY_STATUSES.includes(s));
  if (bad.length) throw new ViewFilterError(`model_status không hợp lệ: ${bad.join(", ")}. Chọn: ${ENTITY_STATUSES.join(", ")}.`);

  let keep: Set<string> | undefined;
  for (const k of ["domain", "system", "application", "flow"] as const) {
    if (!f[k]) continue;
    const s = seedsOf(c, k, f[k]!);
    keep = keep ? new Set([...keep].filter((x) => s.has(x))) : s;
  }
  if (keep) {
    const core = new Set(keep);
    // Có lọc domain: hàng xóm mang domain khác không được kéo vào làm ngữ cảnh.
    const okCtx = (id: string) => {
      const d = c.entities.get(id)?.e.domain;
      return !f.domain || typeof d !== "string" || f.domain.includes(d);
    };
    for (const { r } of c.valid) {
      if (core.has(r.source.id) && okCtx(r.target.id)) keep.add(r.target.id);
      if (core.has(r.target.id) && okCtx(r.source.id)) keep.add(r.source.id);
    }
  } else keep = new Set(c.entities.keys());
  if (f.model_status) {
    for (const id of [...keep]) {
      const st = c.entities.get(id)?.e.status;
      if (typeof st === "string" && !f.model_status.includes(st)) keep.delete(id);
    }
  }

  for (const col of Object.keys(COLLECTIONS)) {
    if (Array.isArray(m.entities?.[col])) m.entities[col] = m.entities[col].filter((e) => keep!.has(e.id));
  }
  m.relationships = (m.relationships ?? []).filter((r) => keep!.has(r?.source?.id) && keep!.has(r?.target?.id));

  if (m.deployment_topology && (f.domain || f.system || f.application || f.flow || f.model_status)) {
    const nodes = m.deployment_topology.nodes ?? [];
    const parent = new Map(nodes.map((n) => [n.id, n.parent]));
    const used = new Set<string>();
    for (const col of Object.keys(COLLECTIONS)) for (const e of m.entities?.[col] ?? []) {
      for (const t of (e.deployment as { targets?: { target: string }[] } | undefined)?.targets ?? []) {
        let n: string | undefined = t.target;
        while (n && !used.has(n)) { used.add(n); n = parent.get(n); }
      }
    }
    m.deployment_topology = {
      nodes: nodes.filter((n) => used.has(n.id)),
      connections: (m.deployment_topology.connections ?? []).filter((x) => used.has(x.from) && used.has(x.to)),
    };
  }
  return m;
}

export const filteredCtx = (c: Ctx, filters?: ViewFilters): Ctx =>
  hasFilters(filters) ? buildCtx(filterModel(c, filters), c.catalogue, c.previous) : c;

// Ghi/đọc bộ lọc trong bảng ánh xạ của file Mermaid: `%% @filter {"domain":["payments"]}`.
export const filterLine = (f: ViewFilters) => `%% @filter ${JSON.stringify(f)}`;
export function parseFilterLine(l: string): ViewFilters | undefined {
  const m = l.match(/^%% @filter (\{.*\})$/);
  if (!m) return undefined;
  try { return normalizeFilters(JSON.parse(m[1])); } catch { return undefined; }
}
