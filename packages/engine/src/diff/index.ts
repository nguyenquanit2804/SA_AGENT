// Comparison of two model versions (VIEW-SPECIFICATIONS: diff views mark added, changed, removed
// and unchanged elements without storing that status on the entities). Pure: takes two parsed
// models, returns a deterministic report. Element keys match `elementHashes`.
import { canonicalJson, elementHashes, modelFingerprint } from "../docs/fingerprint.js";
import { ModelLoadError } from "../load.js";
import { ArchitectureModel, COLLECTION_KEYS, COLLECTIONS, type AnyEntity } from "../schema.js";

/** Parses raw model data (e.g. from loadModel) for diffing; throws ModelLoadError when it fails the schema. */
export function parseModelForDiff(raw: unknown, label: string): ArchitectureModel {
  const parsed = ArchitectureModel.safeParse(raw);
  if (!parsed.success) throw new ModelLoadError(`${label}: model không qua schema, không so sánh được (chạy archi validate để xem lỗi).`);
  return parsed.data;
}

export type DiffStatus = "added" | "changed" | "removed" | "unchanged";
export type FieldChange = { field: string; before?: unknown; after?: unknown };
export type ModelElementDiff = {
  /** Same key as elementHashes: entity/relationship ID, "Model", "TopologyNode:<id>", … */
  key: string;
  kind: "model" | "entity" | "relationship" | "topology";
  /** Entity type, relationship type, or "TopologyNode"/"TopologyConnection". */
  type: string;
  name?: string;
  status: DiffStatus;
  /** Top-level fields that differ; only for "changed". */
  fields?: FieldChange[];
};
export type ModelDiff = {
  from: { id: string; fingerprint: string };
  to: { id: string; fingerprint: string };
  identical: boolean;
  counts: Record<DiffStatus, number>;
  /** Sorted by kind, then key. Unchanged elements only when `includeUnchanged`. */
  elements: ModelElementDiff[];
};

type Item = { kind: ModelElementDiff["kind"]; type: string; name?: string; value: Record<string, unknown> };

function items(model: ArchitectureModel): Map<string, Item> {
  const out = new Map<string, Item>();
  out.set("Model", { kind: "model", type: "Model", name: model.metadata.name, value: { model_version: model.model_version, ...model.metadata } });
  for (const key of COLLECTION_KEYS) {
    for (const e of model.entities[key] as AnyEntity[]) out.set(e.id, { kind: "entity", type: COLLECTIONS[key].type, name: e.name, value: e as unknown as Record<string, unknown> });
  }
  for (const r of model.relationships) out.set(r.id, { kind: "relationship", type: r.type, name: `${r.source.id} → ${r.target.id}`, value: r as unknown as Record<string, unknown> });
  for (const n of model.deployment_topology?.nodes ?? []) out.set(`TopologyNode:${n.id}`, { kind: "topology", type: "TopologyNode", name: n.name, value: n });
  for (const c of model.deployment_topology?.connections ?? []) {
    out.set(`TopologyConnection:${c.from}>${c.to}:${c.type}`, { kind: "topology", type: "TopologyConnection", name: `${c.from} → ${c.to}`, value: c });
  }
  return out;
}

function fieldChanges(a: Record<string, unknown>, b: Record<string, unknown>): FieldChange[] {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const out: FieldChange[] = [];
  for (const k of keys) {
    if (canonicalJson(a[k]) === canonicalJson(b[k])) continue;
    const c: FieldChange = { field: k };
    if (k in a && a[k] !== undefined) c.before = a[k];
    if (k in b && b[k] !== undefined) c.after = b[k];
    out.push(c);
  }
  return out;
}

const KIND_ORDER: ModelElementDiff["kind"][] = ["model", "entity", "relationship", "topology"];

/** Compares `from` (older) with `to` (newer). */
export function diffModels(from: ArchitectureModel, to: ArchitectureModel, o: { includeUnchanged?: boolean } = {}): ModelDiff {
  const a = items(from);
  const b = items(to);
  const ha = elementHashes(from);
  const hb = elementHashes(to);
  const counts: Record<DiffStatus, number> = { added: 0, changed: 0, removed: 0, unchanged: 0 };
  const elements: ModelElementDiff[] = [];
  for (const key of [...new Set([...a.keys(), ...b.keys()])]) {
    const x = a.get(key);
    const y = b.get(key);
    const status: DiffStatus = !x ? "added" : !y ? "removed" : ha.get(key) === hb.get(key) ? "unchanged" : "changed";
    counts[status]++;
    if (status === "unchanged" && !o.includeUnchanged) continue;
    const it = (y ?? x)!;
    const d: ModelElementDiff = { key, kind: it.kind, type: it.type, status };
    if (it.name !== undefined) d.name = it.name;
    if (status === "changed") d.fields = fieldChanges(x!.value, y!.value);
    elements.push(d);
  }
  elements.sort((p, q) => KIND_ORDER.indexOf(p.kind) - KIND_ORDER.indexOf(q.kind) || (p.key < q.key ? -1 : p.key > q.key ? 1 : 0));
  const fa = modelFingerprint(from);
  const fb = modelFingerprint(to);
  return {
    from: { id: from.metadata.id, fingerprint: fa },
    to: { id: to.metadata.id, fingerprint: fb },
    identical: fa === fb,
    counts,
    elements,
  };
}

const STATUS_VI: Record<DiffStatus, string> = { added: "Thêm", changed: "Sửa", removed: "Xoá", unchanged: "Giữ nguyên" };
const KIND_VI: Record<ModelElementDiff["kind"], string> = { model: "Thông tin model", entity: "Phần tử", relationship: "Quan hệ", topology: "Hạ tầng" };

const short = (v: unknown) => {
  if (v === undefined) return "—";
  const s = typeof v === "string" ? v : canonicalJson(v);
  const t = s.length > 80 ? s.slice(0, 77) + "…" : s;
  return t.replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
};

/** Markdown report in Vietnamese; `fromLabel`/`toLabel` name the two versions (e.g. "baseline 3", "hiện tại"). */
export function renderDiff(d: ModelDiff, fromLabel = "trước", toLabel = "sau"): string {
  const lines = [
    `# So sánh model: ${fromLabel} → ${toLabel}`,
    "",
    `- ${fromLabel}: \`${d.from.id}\` fingerprint \`${d.from.fingerprint.slice(0, 16)}\``,
    `- ${toLabel}: \`${d.to.id}\` fingerprint \`${d.to.fingerprint.slice(0, 16)}\``,
    `- Thêm ${d.counts.added}, sửa ${d.counts.changed}, xoá ${d.counts.removed}, giữ nguyên ${d.counts.unchanged}.`,
  ];
  if (d.identical) return [...lines, "", "Hai phiên bản giống nhau."].join("\n") + "\n";
  for (const kind of KIND_ORDER) {
    const rows = d.elements.filter((e) => e.kind === kind && e.status !== "unchanged");
    if (!rows.length) continue;
    lines.push("", `## ${KIND_VI[kind]}`, "", "| Thay đổi | Loại | ID | Tên | Trường đổi |", "|---|---|---|---|---|");
    for (const e of rows) {
      const fields = (e.fields ?? []).map((f) => `${f.field}: ${short(f.before)} → ${short(f.after)}`).join("<br/>");
      lines.push(`| ${STATUS_VI[e.status]} | ${e.type} | ${e.key.replace(/\|/g, "\\|")} | ${short(e.name ?? "")} | ${fields} |`);
    }
  }
  return lines.join("\n") + "\n";
}
