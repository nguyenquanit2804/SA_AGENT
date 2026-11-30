// Kiểm VIEW-001..005 (baseline/validation-rules.yaml) cho view Mermaid đã lưu.
// Input: model + nội dung .mmd (+ ViewArtifact .view.json nếu có). Output: RawFinding[]; severity lấy theo profile ở report.ts.
// Cách kiểm dựa vào bảng ánh xạ `%% @ref` / `%% @aux` / `%% @view` mà views.ts ghi ở cuối file Mermaid.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Ctx } from "./rules.ts";
import type { EntityRef, RawFinding, RelationshipRef } from "./types.ts";
import { filteredCtx, parseFilterLine, ViewFilterError, type ViewFilters } from "./view-filter.ts";
import { generateOne, modelFingerprint, withFilters, VIEW_IDS, type NodeRef, type ViewArtifact, type ViewId } from "./views.ts";

export type StoredView = { name: string; content: string; artifact?: Partial<ViewArtifact> & Record<string, unknown> };

type Parsed = {
  kind: "flowchart" | "sequence" | "er" | "unknown";
  view?: ViewId;
  scope?: string;
  filters?: ViewFilters;
  refs: Map<string, NodeRef>;
  aux: Set<string>;
  ids: Set<string>;        // mermaid id dùng trong thân diagram
  semantic: Set<string>;   // cạnh / message / quan hệ / attribute, dạng chuỗi so sánh được
};

const ID = "[A-Za-z0-9_]+";
const stripQuoted = (l: string) => l.replace(/"[^"]*"/g, '""');

export function parseView(content: string): Parsed {
  const p: Parsed = { kind: "unknown", refs: new Map(), aux: new Set(), ids: new Set(), semantic: new Set() };
  const lines = content.split(/\r?\n/);
  let i = 0;
  if (lines[0]?.trim() === "---") { i = 1; while (i < lines.length && lines[i].trim() !== "---") i++; i++; }
  let erEntity: string | undefined;
  for (; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trim();
    if (!l) continue;
    let m: RegExpMatchArray | null;
    if ((m = l.match(/^%% @view (V0[1-6])(?: (\S+))?$/))) { p.view = m[1] as ViewId; p.scope = m[2]; continue; }
    if ((m = l.match(new RegExp(`^%% @ref (${ID}) (\\w+):(\\S+)$`)))) { p.refs.set(m[1], { type: m[2] as NodeRef["type"], id: m[3] }); continue; }
    if ((m = l.match(new RegExp(`^%% @aux (${ID})$`)))) { p.aux.add(m[1]); continue; }
    if (l.startsWith("%% @filter ")) { p.filters = parseFilterLine(l); continue; }
    if (l.startsWith("%%")) continue;
    if (p.kind === "unknown") {
      if (/^(flowchart|graph)\b/.test(l)) p.kind = "flowchart";
      else if (l === "sequenceDiagram") p.kind = "sequence";
      else if (l === "erDiagram") p.kind = "er";
      continue;
    }
    if (p.kind === "flowchart") parseFlowLine(stripQuoted(l), l, p);
    else if (p.kind === "sequence") parseSeqLine(l, p);
    else erEntity = parseErLine(l, p, erEntity);
  }
  return p;
}

function parseFlowLine(l: string, original: string, p: Parsed) {
  let m: RegExpMatchArray | null;
  if (/^(classDef|linkStyle|direction|class)\b/.test(l) || l === "end") return;
  if ((m = l.match(new RegExp(`^subgraph (${ID})`)))) { p.ids.add(m[1]); return; }
  if ((m = l.match(new RegExp(`^style (${ID})`)))) { p.ids.add(m[1]); return; }
  const ARROW = /\s*(-->|-\.->|==>|~~~|---)\s*(\|[^|]*\|)?\s*/;
  if (ARROW.test(l)) {
    // Giữ nhãn gốc (chưa strip) để so sánh ngữ nghĩa.
    const parts = original.split(/\s*(-->|-\.->|==>|~~~|---)\s*(\|"[^"]*"\||\|[^|]*\|)?\s*/);
    for (let k = 0; k + 3 < parts.length; k += 3) {
      const a = parts[k].match(new RegExp(`^(${ID})`))?.[1];
      const b = parts[k + 3].match(new RegExp(`^(${ID})`))?.[1];
      if (a) p.ids.add(a);
      if (b) p.ids.add(b);
      if (a && b && parts[k + 1] !== "~~~") p.semantic.add(`edge|${a}|${parts[k + 1]}|${parts[k + 2] ?? ""}|${b}`);
    }
    return;
  }
  if ((m = l.match(new RegExp(`^(${ID})\\s*[\\[({]`)))) p.ids.add(m[1]);
}

function parseSeqLine(l: string, p: Parsed) {
  let m: RegExpMatchArray | null;
  if ((m = l.match(new RegExp(`^(participant|actor) (${ID})`)))) { p.ids.add(m[2]); return; }
  if ((m = l.match(new RegExp(`^Note (?:over|left of|right of) ([A-Za-z0-9_, ]+):`)))) {
    for (const x of m[1].split(",")) if (x.trim()) p.ids.add(x.trim());
    p.semantic.add(`note|${l}`);
    return;
  }
  if ((m = l.match(new RegExp(`^(${ID})\\s*(-->>|->>|--\\)|-\\)|-->|->|--x|-x)\\s*(${ID})\\s*:(.*)$`)))) {
    p.ids.add(m[1]); p.ids.add(m[3]);
    p.semantic.add(`msg|${m[1]}|${m[2]}|${m[3]}|${m[4].trim()}`);
    return;
  }
  if (/^(alt|else|opt|loop|par|and|critical|break)\b/.test(l)) p.semantic.add(`block|${l}`);
}

function parseErLine(l: string, p: Parsed, cur: string | undefined): string | undefined {
  let m: RegExpMatchArray | null;
  if (cur) {
    if (l === "}") return undefined;
    p.semantic.add(`attr|${cur}|${l}`);
    return cur;
  }
  if ((m = l.match(new RegExp(`^(${ID})\\s+([|}{o.\\-]+)\\s+(${ID})\\s*:(.*)$`)))) {
    p.ids.add(m[1]); p.ids.add(m[3]);
    p.semantic.add(`rel|${m[1]}|${m[2]}|${m[3]}|${m[4].trim()}`);
    return undefined;
  }
  if ((m = l.match(new RegExp(`^(${ID})\\s*(\\[[^\\]]*\\])?\\s*(\\{)?$`)))) {
    p.ids.add(m[1]);
    return m[3] ? m[1] : undefined;
  }
  return undefined;
}

// Đổi mermaid id trong chuỗi ngữ nghĩa sang Type:id để so sánh độc lập với cách đặt id.
export function canonical(p: Parsed): Set<string> {
  const map = (id: string) => { const r = p.refs.get(id); return r ? `${r.type}:${r.id}` : `?${id}`; };
  const out = new Set<string>();
  for (const id of p.ids) if (!p.aux.has(id)) out.add(`node|${map(id)}`);
  for (const s of p.semantic) {
    const f = s.split("|");
    if (f[0] === "edge" || f[0] === "msg" || f[0] === "rel") { f[1] = map(f[1]); f[f[0] === "edge" ? 4 : 3] = map(f[f[0] === "edge" ? 4 : 3]); }
    if (f[0] === "attr") f[1] = map(f[1]);
    out.add(f.join("|"));
  }
  return out;
}

// Body = phần trước bảng ánh xạ; so sánh bỏ khoảng trắng cuối dòng.
const body = (s: string) => s.split("\n%% ---- sa-view:")[0].split(/\r?\n/).map((x) => x.trimEnd()).join("\n").trim();

const DIFF_KEY = /^(diff|diff_(kind|status|state)|change_(kind|status|state)|comparison_(kind|status|state)|compare_status)$/;
const DIFF_CLASS = /:::(added|removed|modified|unchanged)\b|classDef (added|removed|modified|unchanged)\b/;

// VIEW-005 phần model: entity/relationship không được mang trạng thái diff cố định (VERSIONING §7, VIEW-SPEC §5).
export function diffStateOnModel(c: Ctx): RawFinding[] {
  const out: RawFinding[] = [];
  for (const [id, { type, e }] of c.entities) {
    const keys = Object.keys(e).filter((k) => DIFF_KEY.test(k));
    if (keys.length) out.push({ rule_id: "VIEW-005", message: `${id} có trường trạng thái so sánh cố định: ${keys.join(", ")}. Diff phải là kết quả so sánh tạm thời.`, affected_refs: [{ type, id }] });
  }
  for (const r of c.rels) {
    const keys = [...Object.keys(r), ...Object.keys(r.attributes ?? {})].filter((k) => DIFF_KEY.test(k));
    if (keys.length) out.push({ rule_id: "VIEW-005", message: `Relationship ${r.id} có trường trạng thái so sánh cố định: ${keys.join(", ")}.`, affected_refs: [{ id: r.id }] });
  }
  return out;
}

function exists(c: Ctx, r: NodeRef): boolean {
  if (r.type === "TopologyNode") return (c.model?.deployment_topology?.nodes ?? []).some((n) => n.id === r.id);
  return c.entities.get(r.id)?.type === r.type;
}

export function checkView(c: Ctx, v: StoredView): RawFinding[] {
  const out: RawFinding[] = [];
  const add = (rule_id: string, message: string, affected_refs: (EntityRef | RelationshipRef)[] = []) =>
    out.push({ rule_id, message: `${v.name}: ${message}`, affected_refs });
  const p = parseView(v.content);
  const a = v.artifact;

  // VIEW-001: mọi phần tử ngữ nghĩa view tham chiếu phải tồn tại trong model.
  for (const [m, r] of p.refs) {
    if (!exists(c, r)) add("VIEW-001", `phần tử ${m} trỏ tới ${r.type}:${r.id} không có trong model.`,
      r.type === "TopologyNode" ? [] : [{ type: r.type, id: r.id }]);
  }
  const relIds = new Set(c.rels.map((r) => r.id));
  for (const r of a?.element_refs ?? []) {
    const ok = "type" in r ? exists(c, r) : relIds.has(r.id);
    if (!ok) add("VIEW-001", `element_refs có ${"type" in r ? `${r.type}:` : "Rel:"}${r.id} không có trong model.`, [r]);
  }

  // VIEW-004: phần tử không trỏ được tới model, hoặc view không xác định/không hỗ trợ.
  if (p.kind === "unknown") add("VIEW-004", "không nhận ra loại diagram (flowchart / sequenceDiagram / erDiagram).");
  for (const id of [...p.ids].sort()) {
    if (!p.refs.has(id) && !p.aux.has(id)) add("VIEW-004", `phần tử ${id} không có trong bảng ánh xạ @ref, không trỏ được tới model.`);
  }
  const view = p.view ?? (a?.view_id as ViewId | undefined);
  const scope = p.scope ?? (typeof a?.scope === "string" ? a.scope : undefined);
  if (!view || !VIEW_IDS.includes(view)) add("VIEW-004", "thiếu `%% @view`, không biết view nào để đối chiếu với model.");

  // VIEW-005 phần view: view lưu trữ không được mang trạng thái diff.
  if (a && ("diff" in a || "elements" in a || "from_version" in a)) add("VIEW-005", "artifact lưu kết quả so sánh version (ViewDiff). Diff phải là kết quả tạm thời, không lưu như view.");
  if (DIFF_CLASS.test(v.content)) add("VIEW-005", "diagram lưu class added/removed/modified. Trạng thái diff không được lưu cố định trong view.");

  if (!view || !VIEW_IDS.includes(view)) return out;
  // View đã lọc (FR-05.04): sinh lại từ model chiếu theo cùng bộ lọc; fingerprint vẫn so với model đầy đủ.
  let gc = c;
  if (p.filters) {
    try { gc = filteredCtx(c, p.filters); } catch (e) {
      if (!(e instanceof ViewFilterError)) throw e;
      add("VIEW-001", `bộ lọc của view không còn áp được lên model: ${e.message}`); return out;
    }
  }
  const raw = generateOne(gc, view, scope);
  const regen = raw && p.filters ? withFilters(raw, p.filters) : raw;
  if (!regen) { add("VIEW-001", `${view}${scope ? ` ${scope}` : ""} không sinh được từ model (scope không tồn tại).`); return out; }
  // Cảnh báo của generator (phần tử không vẽ được) cũng là VIEW-004.
  for (const w of regen.warnings) add(w.rule_id, w.message, w.affected_refs);

  // VIEW-002: lệch so với model. Hai nguồn: model đã đổi sau khi sinh, hoặc diagram bị sửa tay.
  const fp = modelFingerprint(c.model);
  const outdated = !!a?.model_fingerprint && a.model_fingerprint !== fp;
  if (outdated) add("VIEW-002", `model đã đổi sau khi sinh view (fingerprint ${String(a!.model_fingerprint).slice(0, 15)}… ≠ ${fp.slice(0, 15)}…). Cần sinh lại.`);
  const edited = body(v.content) !== body(regen.content);
  if (edited && !outdated) add("VIEW-002", "nội dung khác với bản sinh từ model (đã sửa tay). Cần review phần sửa.");

  // VIEW-003: sửa tay làm đổi fact ngữ nghĩa (thêm/bớt node, cạnh, message, quan hệ, attribute).
  // Chỉ kết luận khi view được sinh từ đúng model hiện tại; nếu model đã đổi thì khác biệt có thể do model.
  if (edited && !outdated) {
    const have = canonical(p);
    const want = canonical(parseView(regen.content));
    const added = [...have].filter((x) => !want.has(x)).sort();
    const removed = [...want].filter((x) => !have.has(x)).sort();
    if (added.length || removed.length) {
      const show = (xs: string[]) => xs.slice(0, 5).join("; ") + (xs.length > 5 ? `; … (+${xs.length - 5})` : "");
      add("VIEW-003", `sửa view làm đổi ngữ nghĩa mà không qua model.${added.length ? ` Thêm: ${show(added)}.` : ""}${removed.length ? ` Bớt: ${show(removed)}.` : ""} Sửa model qua change set (URD-04/06) rồi sinh lại view.`);
    }
  }
  return out;
}

// Đọc thư mục view: mỗi <tên>.mmd, kèm <tên>.view.json nếu có.
export function loadViewDir(dir: string): StoredView[] {
  return readdirSync(dir).filter((f) => f.endsWith(".mmd")).sort().map((f) => {
    const name = basename(f, ".mmd");
    const j = join(dir, `${name}.view.json`);
    return {
      name,
      content: readFileSync(join(dir, f), "utf8"),
      artifact: existsSync(j) ? JSON.parse(readFileSync(j, "utf8")) : undefined,
    };
  });
}

