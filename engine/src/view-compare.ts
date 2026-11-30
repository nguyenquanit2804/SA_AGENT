// FR-05.12 so sánh view sinh từ hai model version.
// Kết quả là phép so sánh tạm thời (ViewDiff, R1-IO/URD-05-IO.md §3): chỉ trả về/in ra, không ghi lên model
// và không lưu như view (VIEW-005). Không sinh Mermaid có class added/removed/modified.
// Cách phân loại [đề xuất]:
//   - View: ghép theo key (V01, V05-FL-01…). Có ở một bên → added/removed; hai bên khác thân diagram → changed.
//   - Phần tử (element_refs): chỉ có ở bản mới → added, chỉ có ở bản cũ → removed; có cả hai bên → modified nếu
//     diffModels báo update cho phần tử đó hoặc fact ngữ nghĩa (canonical) chứa phần tử đó khác nhau; còn lại unchanged.
import type { Ctx } from "./rules.ts";
import type { EntityRef, RelationshipRef } from "./types.ts";
import { diffModels } from "./model-ops.ts";
import { canonical, parseView } from "./view-check.ts";
import type { ViewFilters } from "./view-filter.ts";
import { generateViews, type GeneratedView, type ViewId } from "./views.ts";

export type ElementChange = "added" | "modified" | "removed" | "unchanged";
export type ViewChange = "added" | "removed" | "changed" | "unchanged";

// [đề xuất] R1-IO/URD-05-IO.md ViewDiff, thêm key/scope/status để phân biệt các view V05 theo flow.
export type ViewDiff = {
  view_id: ViewId;
  key: string;
  scope?: string;
  from_version: string;
  to_version: string;
  status: ViewChange;
  elements: { ref: EntityRef | RelationshipRef; kind: ElementChange }[];
};
export type ViewComparison = {
  from_version: string;
  to_version: string;
  filters?: ViewFilters;
  views: ViewDiff[];
  summary: Record<ViewChange, number>;
};

const refKey = (r: { type?: string; id: string }) => (r.type ? `${r.type}:${r.id}` : `Rel:${r.id}`);
const body = (s: string) => s.split("\n%% ---- sa-view:")[0].split(/\r?\n/).map((x) => x.trimEnd()).join("\n").trim();

// Fact ngữ nghĩa của view, gom theo phần tử model mà fact nhắc tới.
function factsByRef(g: GeneratedView | undefined): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  if (!g) return out;
  for (const f of canonical(parseView(g.content))) {
    for (const k of f.split("|").filter((x) => /^\w+:\S+$/.test(x))) {
      if (!out.has(k)) out.set(k, new Set());
      out.get(k)!.add(f);
    }
  }
  return out;
}
const sameSet = (a?: Set<string>, b?: Set<string>) => (a?.size ?? 0) === (b?.size ?? 0) && [...(a ?? [])].every((x) => b?.has(x));

export function compareViews(from: Ctx, to: Ctx, opts: {
  from_version: string; to_version: string; views?: ViewId[]; flow?: string; filters?: ViewFilters;
}): ViewComparison {
  const gen = (c: Ctx) => new Map(generateViews(c, { views: opts.views, flow: opts.flow, filters: opts.filters }).map((g) => [g.key, g]));
  const a = gen(from), b = gen(to);
  const updated = new Set(diffModels(from.model, to.model).items.filter((i) => i.kind === "update").map((i) => refKey(i.ref as never)));
  const keys = [...new Set([...a.keys(), ...b.keys()])].sort();
  const views: ViewDiff[] = keys.map((key) => {
    const x = a.get(key), y = b.get(key);
    const g = (y ?? x)!;
    const fx = factsByRef(x), fy = factsByRef(y);
    const refs = new Map<string, EntityRef | RelationshipRef>();
    for (const r of [...(x?.element_refs ?? []), ...(y?.element_refs ?? [])]) refs.set(refKey(r as never), r);
    const inX = new Set((x?.element_refs ?? []).map((r) => refKey(r as never)));
    const inY = new Set((y?.element_refs ?? []).map((r) => refKey(r as never)));
    const elements = [...refs.entries()].sort(([p], [q]) => p.localeCompare(q)).map(([k, ref]) => {
      const kind: ElementChange = !inX.has(k) ? "added" : !inY.has(k) ? "removed"
        : updated.has(k) || !sameSet(fx.get(k), fy.get(k)) ? "modified" : "unchanged";
      return { ref, kind };
    });
    const status: ViewChange = !x ? "added" : !y ? "removed"
      : body(x.content) !== body(y.content) || elements.some((e) => e.kind !== "unchanged") ? "changed" : "unchanged";
    return {
      view_id: g.view_id, key, ...(g.scope ? { scope: g.scope } : {}),
      from_version: opts.from_version, to_version: opts.to_version, status, elements,
    };
  });
  const summary: Record<ViewChange, number> = { added: 0, removed: 0, changed: 0, unchanged: 0 };
  for (const v of views) summary[v.status]++;
  return { from_version: opts.from_version, to_version: opts.to_version, ...(opts.filters ? { filters: opts.filters } : {}), views, summary };
}
