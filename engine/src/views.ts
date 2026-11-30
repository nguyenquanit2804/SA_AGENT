// Sinh view V01–V06 (baseline/VIEW-SPECIFICATIONS.md) dạng Mermaid từ ArchitectureModel, theo style MSB
// (.claude/skills/msb-architecture-diagrams, msb-integration-diagrams, msb-sequence-diagrams).
// Tất định: cùng model + view spec + theme → cùng Mermaid. Không bịa relationship; chỉ dùng relationship hợp lệ (Ctx.valid).
// Mỗi file Mermaid có bảng ánh xạ `%% @ref <mermaid id> <Type>:<id>` ở cuối để kiểm VIEW-001..005 (view-check.ts).
import { createHash } from "node:crypto";
import type { Baseline } from "./load.ts";
import type { Ctx } from "./rules.ts";
import { filteredCtx, filterLine, normalizeFilters, type ViewFilters } from "./view-filter.ts";
import type {
  AnyEntity, ArchitectureModel, EntityRef, EntityType, LifecycleProfile, RawFinding, Relationship, RelationshipRef,
  ValidationFinding,
} from "./types.ts";

// [baseline] VIEW-SPECIFICATIONS §2
export type ViewId = "V01" | "V02" | "V03" | "V04" | "V05" | "V06";
export const VIEW_IDS: ViewId[] = ["V01", "V02", "V03", "V04", "V05", "V06"];
export const VIEW_SPEC_VERSION = "0.2";
export const THEME = "msb";

// [đề xuất] R1-IO/URD-05-IO.md §3
export type ViewSyncStatus = "synchronized" | "outdated" | "needs-review" | "generation-failed";
export type DataClassification = "public" | "internal" | "confidential" | "restricted";
export type ViewArtifact = {
  id: string;
  project_id: string;
  view_id: ViewId;
  format: "mermaid" | "svg" | "png";
  content_uri: string;
  model_version?: string;
  model_fingerprint: string;
  view_spec_version: string;
  theme: string;
  element_refs: (EntityRef | RelationshipRef)[];
  generation_mode: "generated" | "manually_refined";
  sync_status: ViewSyncStatus;
  warnings: ValidationFinding[];
  classification: DataClassification;
  generated_at: string;
  generated_by: string;
  filters?: ViewFilters;   // FR-05.04: view sinh từ model đã chiếu theo bộ lọc
};

// Phần tử Mermaid trỏ về model. TopologyNode không phải entity nhưng V04 cần.
export type NodeRef = { type: EntityType | "TopologyNode"; id: string };

export type GeneratedView = {
  view_id: ViewId;
  scope?: string;          // Flow ID cho V02 theo flow và V05
  key: string;             // V02, V02-FL-01, V05-FL-01
  title: string;
  content: string;         // Mermaid source
  element_refs: (EntityRef | RelationshipRef)[];
  warnings: RawFinding[];  // VIEW-004
  filters?: ViewFilters;   // FR-05.04
};

type FlowStep = AnyEntity & {
  type?: string;
  source?: EntityRef;
  outcomes?: { name: string; transition_to: string }[];
  branches?: string[];
  wait_for?: { type: string; event_id?: string; timeout?: string };
};

export const mid = (id: string) => id.replace(/[^A-Za-z0-9_]/g, "_");
// Nhãn flowchart trong "…": escape bằng entity code của Mermaid.
const fq = (s: unknown) => String(s ?? "").replace(/\r?\n/g, " ").replace(/["<>]/g, (m) => ({ '"': "#quot;", "<": "#lt;", ">": "#gt;" })[m]!);
// Text sequence: quy ước skill msb-sequence-diagrams.
const sq = (s: unknown) => String(s ?? "").replace(/\r?\n/g, " ")
  .replace(/[;<>]|^#/g, (m) => ({ ";": "#59;", "<": "#lt;", ">": "#gt;", "#": "#35;" })[m]!);

const of = (c: Ctx, cat: string) => c.valid.filter((v) => v.entry.id === cat).map((v) => v.r);
const list = (c: Ctx, t: EntityType) => c.byType.get(t) ?? [];
const nameOf = (c: Ctx, id: string) => String(c.entities.get(id)?.e.name ?? id);
const typeOf = (c: Ctx, id: string) => c.entities.get(id)!.type;

class Out {
  lines: string[] = [];
  warnings: RawFinding[] = [];
  private refs = new Map<string, NodeRef>();
  private auxIds = new Set<string>();
  private elementRefs = new Map<string, EntityRef | RelationshipRef>();
  private catOf: Map<string, string>;
  edgeCount = 0;
  dashed: number[] = [];
  solid: number[] = [];

  constructor(public c: Ctx, public view_id: ViewId, public key: string, public title: string, public scope?: string) {
    this.catOf = new Map(c.valid.map((v) => [v.r.id, v.entry.id]));
  }
  push(...l: string[]) { this.lines.push(...l); }
  // Đăng ký mermaid id cho phần tử model; trả về mermaid id.
  nodeAs(m: string, type: NodeRef["type"], id: string): string {
    const prev = this.refs.get(m);
    if (prev && prev.id !== id) this.warn(`Mermaid id ${m} bị trùng giữa ${prev.id} và ${id}`, []);
    this.refs.set(m, { type, id });
    if (type !== "TopologyNode") this.addRef({ type, id });
    return m;
  }
  node(id: string, type?: NodeRef["type"]): string { return this.nodeAs(mid(id), type ?? typeOf(this.c, id), id); }
  aux(m: string) { this.auxIds.add(m); return m; }
  addRef(r: EntityRef) { this.elementRefs.set(`${r.type}:${r.id}`, r); }
  rel(r: Relationship) { this.elementRefs.set(`R:${r.id}`, { id: r.id, catalogue_id: this.catOf.get(r.id) }); }
  warn(message: string, refs: (EntityRef | RelationshipRef)[]) { this.warnings.push({ rule_id: "VIEW-004", message, affected_refs: refs }); }
  // Chỉ số link theo Mermaid: đếm mọi link đã khai báo, kể cả `~~~` (link ẩn chỉ để dàn trang).
  private linkIndex() {
    let n = 0;
    for (const l of this.lines) if (!/^\s*%%/.test(l) && l.trim() !== "---") n += (l.match(/~~~|-\.->|-->|---|==>/g) ?? []).length;
    return n;
  }
  edge(r: Relationship | undefined, from: string, to: string, label: string, dashed = false) {
    const idx = this.linkIndex();
    this.push(`  ${from} ${dashed ? "-.->" : "-->"}|"${fq(label)}"| ${to}`);
    (dashed ? this.dashed : this.solid).push(idx);
    this.edgeCount++;
    if (r) this.rel(r);
  }
  build(): GeneratedView {
    const ann = ["", "%% ---- sa-view: bảng ánh xạ phần tử → model, không sửa tay ----",
      `%% @view ${this.view_id}${this.scope ? ` ${this.scope}` : ""}`];
    for (const [m, r] of this.refs) ann.push(`%% @ref ${m} ${r.type}:${r.id}`);
    for (const a of this.auxIds) ann.push(`%% @aux ${a}`);
    return {
      view_id: this.view_id, scope: this.scope, key: this.key, title: this.title,
      content: [...this.lines, ...ann].join("\n") + "\n",
      element_refs: [...this.elementRefs.values()],
      warnings: this.warnings,
    };
  }
}

// ---------------- Header theo skill ----------------

const archHeader = (title: string) => [
  "---", `title: ${JSON.stringify(title)}`, "config:", "  layout: elk", "  elk:",
  "    considerModelOrder: NODES_AND_EDGES", "    forceNodeModelOrder: true", "    nodePlacementStrategy: SIMPLE",
  "  theme: base", "  themeVariables:", "    fontFamily: Arial", "    fontSize: 13px",
  '    primaryColor: "#FFFFFF"', '    primaryTextColor: "#1F2937"', '    primaryBorderColor: "#1666A8"',
  '    lineColor: "#000000"', '    clusterBkg: "#FFFFFF"', '    clusterBorder: "#1666A8"',
  "  flowchart:", "    curve: linear", "    nodeSpacing: 12", "    rankSpacing: 24", "    padding: 8", "    wrappingWidth: 160",
  "    subGraphTitleMargin:", "      top: 4", "      bottom: 6", "---", "flowchart TB",
];

const integrationHeader = () => [
  "---", "config:", "  look: neo", "  layout: elk", "  theme: base", "  themeVariables:",
  "    fontFamily: monospace", "    fontSize: 15px", '    primaryColor: "#FFFFFF"', '    primaryTextColor: "#111111"',
  '    lineColor: "#111111"', '    clusterBkg: "#FFFFFF"', '    edgeLabelBackground: "#EEEEEE"',
  "  elk:", "    considerModelOrder: NONE", "    forceNodeModelOrder: false",
  "  flowchart:", "    curve: rounded", "    nodeSpacing: 30", "    rankSpacing: 60", "    padding: 14", "---", "flowchart LR",
  "  classDef actor   fill:#FFFFFF,stroke:#4B5563,stroke-width:2px,color:#111111",
  "  classDef web     fill:#FFFFFF,stroke:#C026D3,stroke-width:2px,color:#111111",
  "  classDef msbai   fill:#FFFFFF,stroke:#F5A03A,stroke-width:2px,color:#111111",
  "  classDef msb     fill:#FFFFFF,stroke:#1E3A5F,stroke-width:2px,color:#111111",
  "  classDef aws     fill:#FFFFFF,stroke:#13857F,stroke-width:2px,color:#111111",
  "  classDef partner fill:#FFFFFF,stroke:#7C3AED,stroke-width:2px,color:#111111",
];

const sequenceHeader = () => [
  "---", "config:", "  theme: base", "  themeVariables:", "    fontFamily: monospace", "    fontSize: 13px",
  '    primaryColor: "#eff6ff"', '    primaryTextColor: "#111111"', '    primaryBorderColor: "#3b82f6"', '    lineColor: "#111111"',
  '    actorBkg: "#eff6ff"', '    actorBorder: "#3b82f6"', '    noteBkgColor: "#ffffff"', '    noteBorderColor: "#9ca3af"',
  '    labelBoxBkgColor: "#ffffff"', '    labelBoxBorderColor: "#6b7280"',
  "  sequence:", "    wrap: true", "    width: 200", "    actorMargin: 90", "    messageMargin: 30", "    boxMargin: 8", "    noteMargin: 8",
  "---", "sequenceDiagram",
];

// Chưa có skill cho ERD: dùng font/màu của msb-architecture-diagrams.
const erHeader = (title: string) => [
  "---", `title: ${JSON.stringify(title)}`, "config:", "  theme: base", "  themeVariables:", "    fontFamily: Arial", "    fontSize: 13px",
  '    primaryColor: "#FFFFFF"', '    primaryTextColor: "#1F2937"', '    primaryBorderColor: "#1666A8"', '    lineColor: "#000000"',
  "  er:", "    layoutDirection: LR", "    entityPadding: 18", "    minEntityWidth: 120", "    diagramPadding: 30",
  "---", "erDiagram",
];

const ZONE = "fill:#FFFFFF,stroke:#1666A8,stroke-width:3px,color:#123B5D";
const ARCH_NODE = "classDef node fill:#FFFFFF,stroke:#1666A8,stroke-width:1.2px,color:#1F2937,font-weight:bold";

// Cây chứa (System → Application → Component, System → Service/DataStore). Phần tử có con thành subgraph.
function emitTree(o: Out, ids: string[], parentOf: Map<string, string>, leaf: (id: string) => string,
  group: (id: string) => string, groupStyle: (id: string) => string) {
  const set = new Set(ids);
  for (const id of ids) {
    let p = parentOf.get(id);
    while (p && !set.has(p)) { set.add(p); p = parentOf.get(p); }
  }
  const ordered = [...o.c.entities.keys()].filter((id) => set.has(id));
  const kids = new Map<string, string[]>();
  const roots: string[] = [];
  for (const id of ordered) {
    const p = parentOf.get(id);
    if (p && set.has(p)) kids.set(p, [...(kids.get(p) ?? []), id]); else roots.push(id);
  }
  const styles: string[] = [];
  const rec = (id: string, depth: number) => {
    const ind = "  ".repeat(depth);
    const ch = kids.get(id);
    if (ch?.length) {
      o.push(`${ind}subgraph ${group(id)}`);
      for (const k of ch) rec(k, depth + 1);
      o.push(`${ind}end`);
      styles.push(`  style ${mid(id)} ${groupStyle(id)}`);
    } else o.push(ind + leaf(id));
  };
  for (const r of roots) rec(r, 1);
  return styles;
}

function containment(c: Ctx, cats: string[], o: Out) {
  const parentOf = new Map<string, string>();
  for (const r of c.valid.filter((v) => cats.includes(v.entry.id)).map((v) => v.r)) {
    if (!parentOf.has(r.target.id)) { parentOf.set(r.target.id, r.source.id); o.rel(r); }
  }
  return parentOf;
}

// V01 dạng tầng (khi model có domain): người dùng → Frontend → cụm năng lực theo domain → Data, trong zone của System chứa.
// Cụm gom Service và System (không phải system chứa) theo field domain; System ngoài zone (vd. engine) vẫn vẽ trong cụm
// với viền đậm để thấy là system riêng. Cụm có System category security (vd. gateway) đứng riêng một hàng trên cùng.
// Trả về undefined nếu không dùng được (không có domain hoặc không có đúng một System chứa) → dùng emitTree.
const domainOf = (e: AnyEntity) => (typeof e.domain === "string" && e.domain ? e.domain : undefined);
const domainLabel = (d: string) => d.split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
function emitLayers(o: Out, ids: string[], parentOf: Map<string, string>, leaf: (id: string) => string,
  group: (id: string) => string, groupStyle: (id: string) => string): string[] | undefined {
  const c = o.c;
  const inIds = new Set(ids);
  const ent = (id: string) => c.entities.get(id)!;
  const hasKids = (id: string) => ids.some((k) => parentOf.get(k) === id);
  const containers = ids.filter((id) => ent(id).type === "System" && hasKids(id) && !domainOf(ent(id).e));
  const clustered = ids.filter((id) => ["System", "Service"].includes(ent(id).type) && !containers.includes(id));
  if (containers.length !== 1 || !clustered.some((id) => domainOf(ent(id).e))) return undefined;
  const zone = containers[0];
  const styles: string[] = [];
  const hidden = (r: string) => styles.push(`  style ${r} fill:transparent,stroke:transparent`);
  const rows = (prefix: string, items: string[], per: number, ind: string, emit: (id: string, ind: string) => void, ref: (id: string) => string) => {
    const rowIds: string[] = [];
    for (let i = 0; i < items.length; i += per) {
      const chunk = items.slice(i, i + per);
      if (items.length <= per) { chunk.forEach((id) => emit(id, ind)); if (chunk.length > 1) o.push(`${ind}${chunk.map(ref).join(" ~~~ ")}`); return; }
      const r = o.aux(`${prefix}__r${i / per + 1}`);
      rowIds.push(r);
      o.push(`${ind}subgraph ${r}[" "]`, `${ind}  direction LR`);
      chunk.forEach((id) => emit(id, ind + "  "));
      if (chunk.length > 1) o.push(`${ind}  ${chunk.map(ref).join(" ~~~ ")}`);
      o.push(`${ind}end`);
      hidden(r);
    }
    if (rowIds.length > 1) o.push(`${ind}${rowIds.join(" ~~~ ")}`);
  };
  const emitLeaf = (id: string, ind: string) => o.push(ind + leaf(id));
  // Người dùng (Actor không reference entity) đứng đầu, ngoài zone.
  for (const id of ids.filter((x) => ent(x).type === "Actor")) emitLeaf(id, "  ");
  o.push(`  subgraph ${group(zone)}`);
  styles.push(`  style ${mid(zone)} ${groupStyle(zone)}`);
  const chain: string[] = [];
  // Tầng Frontend: Application (kèm Component con) và Component không thuộc Application nào.
  const apps = ids.filter((id) => ent(id).type === "Application");
  const comps = ids.filter((id) => ent(id).type === "ApplicationComponent" && !apps.includes(parentOf.get(id) ?? ""));
  if (apps.length || comps.length) {
    const fe = o.aux("L_FRONTEND");
    chain.push(fe);
    o.push(`    subgraph ${fe}["<b>Frontend</b>"]`);
    for (const a of apps) {
      const kids = ids.filter((k) => parentOf.get(k) === a);
      if (!kids.length) { emitLeaf(a, "      "); continue; }
      o.push(`      subgraph ${group(a)}`);
      rows(mid(a), kids, 3, "        ", emitLeaf, mid);
      o.push("      end");
      styles.push(`  style ${mid(a)} ${groupStyle(a)}`);
    }
    comps.forEach((k) => emitLeaf(k, "      "));
    o.push("    end");
    styles.push(`  style ${fe} ${ZONE}`);
  }
  // Cụm năng lực theo domain, giữ thứ tự xuất hiện trong model; cụm có System security lên trước.
  const byDomain = new Map<string, string[]>();
  for (const id of clustered) {
    const d = domainOf(ent(id).e) ?? "(chưa có domain)";
    byDomain.set(d, [...(byDomain.get(d) ?? []), id]);
  }
  const isAccess = (m: string[]) => m.some((id) => ent(id).type === "System" && ent(id).e.category === "security");
  const domains = [...byDomain].map(([d, m], i) => ({ d, m, g: o.aux(`DOMAIN_${i + 1}`) }));
  const emitCluster = ({ d, m, g }: { d: string; m: string[]; g: string }, ind: string) => {
    o.push(`${ind}subgraph ${g}["<b>${fq(domainLabel(d))}</b>"]`);
    rows(g, m, 3, ind + "  ", emitLeaf, mid);
    o.push(`${ind}end`);
    styles.push(`  style ${g} ${ZONE}`);
  };
  for (const x of domains.filter((x) => isAccess(x.m))) { emitCluster(x, "    "); chain.push(x.g); }
  const rest = domains.filter((x) => !isAccess(x.m));
  for (let i = 0; i < rest.length; i += 2) {
    const chunk = rest.slice(i, i + 2);
    if (chunk.length === 1) { emitCluster(chunk[0], "    "); chain.push(chunk[0].g); continue; }
    const r = o.aux(`L_DOMAINS__r${i / 2 + 1}`);
    o.push(`    subgraph ${r}[" "]`, "      direction LR");
    chunk.forEach((x) => emitCluster(x, "      "));
    o.push(`      ${chunk.map((x) => x.g).join(" ~~~ ")}`, "    end");
    hidden(r);
    chain.push(r);
  }
  // Tầng Data.
  const stores = ids.filter((id) => ent(id).type === "DataStore");
  if (stores.length) {
    const dl = o.aux("L_DATA");
    chain.push(dl);
    o.push(`    subgraph ${dl}["<b>Data</b>"]`);
    rows(dl, stores, 3, "      ", emitLeaf, mid);
    o.push("    end");
    styles.push(`  style ${dl} ${ZONE}`);
  }
  if (chain.length > 1) o.push(`    ${chain.join(" ~~~ ")}`);
  o.push("  end");
  const outside = clustered.filter((id) => parentOf.get(id) !== zone && !inIds.has(parentOf.get(id) ?? ""));
  if (outside.length) o.push(`  %% Vẽ trong cụm theo domain, không thuộc ${zone} (R01–R04): ${outside.join(", ")}`);
  return styles;
}

// Bước đầu của Flow: bước thuộc Flow (R17) không có bước nào trỏ tới (outcomes / branches / R22).
function flowStart(c: Ctx, flowId: string): string | undefined {
  const steps = of(c, "R17").filter((r) => r.source.id === flowId).map((r) => r.target.id);
  const inFlow = new Set(steps);
  const incoming = new Set<string>();
  for (const id of steps) {
    const s = c.entities.get(id)?.e as FlowStep | undefined;
    for (const x of s?.outcomes ?? []) incoming.add(x.transition_to);
    for (const x of s?.branches ?? []) incoming.add(x);
  }
  for (const r of of(c, "R22")) if (inFlow.has(r.source.id)) incoming.add(r.target.id);
  return steps.find((s) => !incoming.has(s)) ?? steps[0];
}
const stepSource = (c: Ctx, sid: string) => {
  const s = (c.entities.get(sid)?.e as FlowStep | undefined)?.source;
  return s?.id && c.entities.get(s.id)?.type === s.type ? s.id : undefined;
};

// Từ có nghĩa trong tên entity, bỏ từ chung chung, để so khớp với tên FlowStep.
const GENERIC = new Set(["engine", "service", "system", "server", "api", "app", "the"]);
const nameTokens = (n: string) => n.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 3 && !GENERIC.has(t));

const modelName = (c: Ctx) =>String(c.model?.metadata?.name ?? c.model?.metadata?.id ?? "Model");

// ---------------- V01 Application View ----------------
function v01(c: Ctx): GeneratedView {
  const o = new Out(c, "V01", "V01", `${modelName(c)} - Application View`);
  o.push(...archHeader(o.title));
  o.push(`  ${ARCH_NODE}`,
    "  classDef ent fill:#FFFFFF,stroke:#123B5D,stroke-width:3px,color:#123B5D",
    "  classDef ext fill:#FFFFFF,stroke:#7B2CBF,stroke-width:3px,color:#1F2937");
  const parentOf = containment(c, ["R01", "R02", "R03", "R04"], o);
  // Actor có reference tới entity có trong model (vd. Actor "API Gateway" → System SYS-GATEWAY) thì không vẽ node riêng,
  // vì entity được tham chiếu đã có trên view; vẽ thêm sẽ thành hai node cho cùng một thứ.
  const refOf = (a: AnyEntity) => {
    const r = (a as AnyEntity & { reference?: EntityRef }).reference;
    return r?.id && c.entities.has(r.id) ? r.id : undefined;
  };
  const ids = (["Actor", "System", "Application", "ApplicationComponent", "Service", "DataStore"] as EntityType[])
    .flatMap((t) => list(c, t).filter((e) => t !== "Actor" || !refOf(e)).map((e) => e.id));
  const leaf = (id: string) => {
      const e = c.entities.get(id)!;
      const m = o.node(id);
      if (e.type === "Actor") return `${m}["👤<br/><b>${fq(e.e.name)}</b>"]:::node`;
      if (e.type === "DataStore") return `${m}[("${fq(e.e.name)}")]:::node`;
      if (e.type === "System") return `${m}["<b>${fq(e.e.name)}</b>"]:::${e.e.type === "external" ? "ext" : "ent"}`;
      return `${m}["${fq(e.e.name)}"]:::node`;
  };
  const group = (id: string) => `${o.node(id)}["<b>${fq(nameOf(c, id))}</b>"]`;
  const groupStyle = (id: string) => (c.entities.get(id)!.e.type === "external" ? "fill:#FFFFFF,stroke:#7B2CBF,stroke-width:3px,color:#1F2937" : ZONE);
  const styles = emitLayers(o, ids, parentOf, leaf, group, groupStyle) ?? emitTree(o, ids, parentOf, leaf, group, groupStyle);
  // Rule của nhóm SA: Application View không vẽ dây nối giữa các service/component/data store (R05, R09, R11).
  // Các quan hệ đó thuộc V02 (integration) và V04 (deployment); V01 chỉ thể hiện cấu trúc và lối vào của actor.
  o.push("  %% V01 không vẽ cạnh R05/R09/R11 (rule: application view không nối các service với nhau); xem V02, V04.");
  // Cạnh actor: model không có relationship actor → application. Suy ra từ R15 (actor tham gia use case)
  // + R16 (use case thực hiện bằng flow) + source của bước đầu flow. Vẽ nét đứt, nhãn ghi use case.
  for (const a of list(c, "Actor")) {
    if (refOf(a)) { o.push(`  %% ${a.id}: là ${refOf(a)} (reference), không vẽ node riêng.`); continue; }
    const byTarget = new Map<string, { ucs: string[]; rels: Relationship[] }>();
    for (const r15 of of(c, "R15").filter((r) => r.source.id === a.id)) {
      for (const r16 of of(c, "R16").filter((r) => r.source.id === r15.target.id)) {
        const first = flowStart(c, r16.target.id);
        const src = first ? stepSource(c, first) : undefined;
        if (!src || !ids.includes(src)) continue;
        // Người dùng vào hệ thống qua giao diện: nếu Application/Component dùng (R05) entity đầu flow thì nối tới đó.
        const ui = of(c, "R05").find((r) => r.target.id === src && ids.includes(r.source.id)
          && ["Application", "ApplicationComponent"].includes(typeOf(c, r.source.id)) && typeOf(c, src) !== "Application");
        const dest = ui ? ui.source.id : src;
        const t = byTarget.get(dest) ?? { ucs: [], rels: [] };
        if (!t.ucs.includes(r15.target.id)) t.ucs.push(r15.target.id);
        t.rels.push(r15, r16, ...(ui ? [ui] : []));
        byTarget.set(dest, t);
      }
    }
    if (!byTarget.size) { o.push(`  %% ${a.id}: không suy ra được entity đầu vào từ R15/R16, V01 không vẽ cạnh.`); continue; }
    for (const [t, { ucs, rels }] of byTarget) {
      o.edge(undefined, mid(a.id), mid(t), ucs.map((u) => nameOf(c, u)).join(" · "), true);
      rels.forEach((r) => o.rel(r));
    }
  }
  o.push(...styles);
  if (o.edgeCount) o.push(`  linkStyle ${[...o.solid, ...o.dashed].sort((a, b) => a - b).join(",")} stroke:#000000,stroke-width:3px`);
  return o.build();
}

// ---------------- V02 Component Integration View ----------------
// Thành phần tham gia một Flow (cùng nguồn với V05): source của bước, entity được Actor tham chiếu,
// service cung cấp capability (R18 → R07), event được phát (R19).
function flowParticipants(c: Ctx, flowId: string): Set<string> {
  const steps = new Set(of(c, "R17").filter((r) => r.source.id === flowId).map((r) => r.target.id));
  const out = new Set<string>();
  const ok = (id?: string) => { if (id && c.entities.has(id) && c.entities.get(id)!.type !== "FlowStep") out.add(id); };
  for (const sid of steps) ok((c.entities.get(sid)?.e as FlowStep | undefined)?.source?.id);
  for (const r of of(c, "R18").filter((r) => steps.has(r.source.id))) ok(of(c, "R07").find((x) => x.target.id === r.target.id)?.source.id);
  for (const r of of(c, "R19").filter((r) => steps.has(r.source.id))) ok(r.target.id);
  const ucs = new Set(of(c, "R16").filter((r) => r.target.id === flowId).map((r) => r.source.id));
  for (const r of of(c, "R15").filter((r) => ucs.has(r.target.id))) {
    const ref = (c.entities.get(r.source.id)?.e as { reference?: EntityRef } | undefined)?.reference?.id;
    if (ref) ok(ref);
  }
  for (const id of [...out]) if (c.entities.get(id)?.type === "Actor") out.delete(id);
  // Event nối hai thành phần của flow (một bên R13 publishes, bên kia R14 subscribes) cũng thuộc tương tác của flow.
  const pubs = of(c, "R13").filter((r) => out.has(r.source.id));
  for (const r of pubs) {
    if (of(c, "R14").some((x) => x.target.id === r.target.id && out.has(x.source.id) && x.source.id !== r.source.id)) ok(r.target.id);
  }
  return out;
}

// V02 tổng cho toàn model, và V02-<FlowID> cho từng Flow (rule user: số V02 theo flow bằng số V05).
// Bản theo flow chỉ giữ relationship R05/R09/R13/R14 có cả hai đầu tham gia flow; thành phần tham gia
// mà không có relationship nào vẫn được vẽ để thấy ai có mặt trong flow.
function v02(c: Ctx, flowId?: string): GeneratedView {
  const flow = flowId ? c.entities.get(flowId)!.e : undefined;
  const o = flowId
    ? new Out(c, "V02", `V02-${flowId}`, `Integration: ${flow!.name ?? flowId}`, flowId)
    : new Out(c, "V02", "V02", `${modelName(c)} - Component Integration View`);
  o.push(...integrationHeader());
  if (flowId) o.addRef({ type: "Flow", id: flowId });
  const cats = ["R05", "R09", "R13", "R14"];
  const part = flowId ? flowParticipants(c, flowId) : undefined;
  const rels = c.valid.filter((v) => cats.includes(v.entry.id) && (!part || (part.has(v.r.source.id) && part.has(v.r.target.id))));
  const ids = [...new Set([...rels.flatMap(({ r }) => [r.source.id, r.target.id]), ...(part ?? [])])];
  const parentOf = new Map<string, string>();
  for (const r of c.valid.filter((v) => ["R01", "R02", "R04"].includes(v.entry.id)).map((v) => v.r)) {
    if (!parentOf.has(r.target.id)) parentOf.set(r.target.id, r.source.id);
  }
  const owner = (id: string) => {
    const e = c.entities.get(id)!;
    if (e.type === "Actor") return "actor";
    if (e.type === "Application" || e.type === "ApplicationComponent") return "web";
    if (e.type === "System") return e.e.type === "external" ? "partner" : "msb";
    return "msbai";
  };
  const styles = emitTree(o, ids, parentOf,
    (id) => {
      const e = c.entities.get(id)!;
      const m = o.node(id);
      if (e.type === "Actor") return `${m}(["${fq(e.e.name)}"]):::actor`;
      if (e.type === "Event") return `${m}{{"${fq(e.e.name)}"}}:::msbai`;
      return `${m}["${fq(e.e.name)}"]:::${owner(id)}`;
    },
    (id) => `${o.node(id)}["${fq(nameOf(c, id))}"]`,
    (id) => {
      const color = { web: "#C026D3", partner: "#7C3AED", msb: "#F5A03A", msbai: "#F5A03A", actor: "#4B5563" }[owner(id)];
      return `fill:#FFFFFF,stroke:${color},stroke-width:3px`;
    });
  // Ranh giới chứa chỉ để bố cục; ghi relationship chứa vào element_refs.
  for (const r of c.valid.filter((v) => ["R01", "R02", "R04"].includes(v.entry.id)).map((v) => v.r)) {
    if (parentOf.get(r.target.id) === r.source.id && ids.includes(r.target.id)) o.rel(r);
  }
  for (const { r, entry } of rels) {
    const s = mid(r.source.id);
    const t = mid(r.target.id);
    if (entry.id === "R05") o.edge(r, s, t, "uses");
    if (entry.id === "R09") {
      const p = String(r.attributes?.interaction_pattern ?? "unknown");
      const proto = r.attributes?.protocol ? ` · ${r.attributes.protocol}` : "";
      o.edge(r, s, t, `calls · ${p}${proto}`, p === "async");
    }
    if (entry.id === "R13") o.edge(r, s, t, "publishes", true);
    // Vẽ theo chiều relationship (subscriber → event): event thành nút cuối, nằm cạnh subscriber thay vì vòng ngược về.
    if (entry.id === "R14") o.edge(r, s, t, "subscribes", true);
  }
  if (o.solid.length) o.push(`  linkStyle ${o.solid.join(",")} stroke:#111111,stroke-width:2px`);
  if (o.dashed.length) o.push(`  linkStyle ${o.dashed.join(",")} stroke:#111111,stroke-width:2px,stroke-dasharray:6 4`);
  o.push(...styles);
  return o.build();
}

// ---------------- V03 Service Capability View ----------------
function v03(c: Ctx): GeneratedView {
  const o = new Out(c, "V03", "V03", `${modelName(c)} - Service Capability View`);
  o.push(...archHeader(o.title));
  o.push("  classDef cap fill:#FFFFFF,stroke:#6B93B8,stroke-width:1.2px,color:#1E3A5F",
    "  classDef svc fill:#DDEAF5,stroke:#6B93B8,stroke-width:1.2px,color:#1E3A5F,font-weight:bold");
  const capsOf = new Map<string, string[]>();
  const provided = new Set<string>();
  for (const r of of(c, "R07")) {
    if (provided.has(r.target.id)) continue;
    provided.add(r.target.id);
    capsOf.set(r.source.id, [...(capsOf.get(r.source.id) ?? []), r.target.id]);
    o.rel(r);
  }
  const domains = new Map<string, AnyEntity[]>();
  for (const s of list(c, "Service")) {
    const d = typeof s.domain === "string" && s.domain ? s.domain : "(chưa có domain)";
    domains.set(d, [...(domains.get(d) ?? []), s]);
  }
  const styles: string[] = [];
  const rows = (owner: string, caps: string[], ind: string) => {
    const rowIds: string[] = [];
    for (let i = 0; i < caps.length; i += 3) {
      const r = o.aux(`${owner}__r${i / 3 + 1}`);
      rowIds.push(r);
      const chunk = caps.slice(i, i + 3).map((id) => o.node(id, "ServiceCapability"));
      o.push(`${ind}subgraph ${r}[" "]`, `${ind}  direction LR`);
      for (const id of caps.slice(i, i + 3)) o.push(`${ind}  ${mid(id)}["${fq(nameOf(c, id))}"]:::cap`);
      if (chunk.length > 1) o.push(`${ind}  ${chunk.join(" ~~~ ")}`);
      o.push(`${ind}end`);
      styles.push(`  style ${r} fill:transparent,stroke:transparent`);
    }
    if (rowIds.length > 1) o.push(`${ind}${rowIds.join(" ~~~ ")}`);
  };
  let di = 0;
  for (const [d, svcs] of domains) {
    const g = o.aux(`DOMAIN_${++di}`);
    o.push(`  subgraph ${g}["<b>${fq(d)}</b>"]`);
    for (const s of svcs) {
      const m = o.node(s.id, "Service");
      const caps = capsOf.get(s.id) ?? [];
      if (!caps.length) { o.push(`    ${m}["<b>${fq(s.name)}</b>"]:::svc`); continue; }
      o.push(`    subgraph ${m}["<b>${fq(s.name)}</b>"]`);
      rows(m, caps, "      ");
      o.push("    end");
      styles.push(`  style ${m} fill:#DDEAF5,stroke:#6B93B8,stroke-width:3px,color:#1E3A5F`);
    }
    o.push("  end");
    styles.push(`  style ${g} fill:#F6F9FC,stroke:#6B93B8,stroke-width:3px,color:#1E3A5F`);
  }
  const orphans = list(c, "ServiceCapability").map((e) => e.id).filter((id) => !provided.has(id));
  if (orphans.length) {
    const g = o.aux("NO_PROVIDER");
    o.push(`  subgraph ${g}["<b>Chưa gắn service (R07)</b>"]`);
    rows(g, orphans, "    ");
    o.push("  end");
    styles.push(`  style ${g} fill:#FFFFFF,stroke:#6B93B8,stroke-width:3px,stroke-dasharray:6 4,color:#1E3A5F`);
  }
  o.push(...styles);
  return o.build();
}

// ---------------- V04 Deployment View ----------------
function v04(c: Ctx): GeneratedView {
  const o = new Out(c, "V04", "V04", `${modelName(c)} - Deployment View`);
  o.push(...archHeader(o.title), `  ${ARCH_NODE}`);
  const topo = c.model?.deployment_topology ?? { nodes: [], connections: [] };
  const nodes = Array.isArray(topo.nodes) ? topo.nodes : [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  type Placement = { id: string; type: EntityType; env: string; replicas?: unknown; version?: unknown };
  const placed = new Map<string, Placement[]>();
  const unplaced: Placement[] = [];
  for (const t of ["System", "Application", "Service", "DataStore"] as EntityType[]) {
    for (const e of list(c, t)) {
      const targets = (e.deployment as { targets?: { environment: string; target: string; replicas?: number; version?: string }[] })?.targets ?? [];
      for (const d of targets) {
        const p = { id: e.id, type: t, env: d.environment, replicas: d.replicas, version: d.version };
        if (byId.has(d.target)) placed.set(d.target, [...(placed.get(d.target) ?? []), p]);
        else {
          unplaced.push(p);
          o.warn(`${e.id} deploy tới ${d.target} nhưng target không có trong deployment_topology`, [{ type: t, id: e.id }]);
        }
      }
    }
  }
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const n of nodes) {
    if (n.parent && byId.has(n.parent) && n.parent !== n.id) children.set(n.parent, [...(children.get(n.parent) ?? []), n.id]);
    else roots.push(n.id);
  }
  const styles: string[] = [];
  const placement = (p: Placement, where: string, ind: string) => {
    const m = o.nodeAs(`${mid(p.id)}__${mid(where)}__${mid(p.env)}`, p.type, p.id);
    const extra = [p.env, p.replicas !== undefined ? `replicas ${p.replicas}` : "", p.version ? `v${p.version}` : ""].filter(Boolean).join(" · ");
    const label = `<b>${fq(nameOf(c, p.id))}</b><br/>${fq(extra)}`;
    o.push(p.type === "DataStore" ? `${ind}${m}[("${label}")]:::node` : `${ind}${m}["${label}"]:::node`);
  };
  const seen = new Set<string>();
  const merged = new Map<string, string>(); // topology node id → mermaid id của DataStore đã gộp
  const rec = (id: string, depth: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    const n = byId.get(id)!;
    const ind = "  ".repeat(depth);
    const m = o.nodeAs(mid(id), "TopologyNode", id);
    const label = `<b>${fq(n.name)}</b><br/>${fq(n.type)}`;
    const ch = children.get(id) ?? [];
    const ps = placed.get(id) ?? [];
    if (!ch.length && !ps.length) { o.push(`${ind}${m}["${label}"]:::node`); return; }
    // Topology node chỉ chứa đúng một DataStore: gộp thành một node để không có hai lớp khung cho cùng một thứ.
    if (!ch.length && ps.length === 1 && ps[0].type === "DataStore") {
      const p = ps[0];
      const pm = o.nodeAs(`${mid(p.id)}__${mid(id)}__${mid(p.env)}`, p.type, p.id);
      merged.set(id, pm);
      const extra = [p.env, p.replicas !== undefined ? `replicas ${p.replicas}` : "", p.version ? `v${p.version}` : ""].filter(Boolean).join(" · ");
      o.push(`${ind}${pm}[("<b>${fq(nameOf(c, p.id))}</b><br/>${fq(n.name)} · ${fq(n.type)}<br/>${fq(extra)}")]:::node`);
      return;
    }
    o.push(`${ind}subgraph ${m}["${label}"]`);
    for (const k of ch) rec(k, depth + 1);
    for (const p of ps) placement(p, id, ind + "  ");
    o.push(`${ind}end`);
    styles.push(`  style ${m} ${ZONE}`);
  };
  for (const r of roots) rec(r, 1);
  for (const n of nodes) if (!seen.has(n.id)) rec(n.id, 1); // parent vòng
  if (unplaced.length) {
    const g = o.aux("UNPLACED");
    o.push(`  subgraph ${g}["<b>Target không có trong topology</b>"]`);
    for (const p of unplaced) placement(p, "UNPLACED", "    ");
    o.push("  end");
    styles.push(`  style ${g} fill:#FFFFFF,stroke:#DC2626,stroke-width:3px,stroke-dasharray:6 4`);
  }
  // Cạnh R11 (Service accesses DataStore) giữa từng placement, để đọc được service nào truy cập DataStore nào.
  // Chỉ nối placement cùng environment.
  const placements = [...placed.entries()].flatMap(([where, ps]) => ps.map((p) => ({ ...p, where })));
  const pmid = (p: Placement & { where: string }) => `${mid(p.id)}__${mid(p.where)}__${mid(p.env)}`;
  const covered = new Set<string>(); // "fromTN|toTN" đã thể hiện bằng cạnh R11
  for (const r of of(c, "R11")) {
    for (const a of placements.filter((x) => x.id === r.source.id)) {
      for (const b of placements.filter((x) => x.id === r.target.id && x.env === a.env)) {
        o.edge(r, pmid(a), pmid(b), `accesses · ${r.attributes?.access_mode ?? "unknown"}`);
        covered.add(`${a.where}|${b.where}`);
      }
    }
  }
  // Connection của topology. Bỏ connection access đã được thể hiện bằng cạnh R11 ở trên (ghi chú lại).
  const tmid = (id: string) => merged.get(id) ?? mid(id);
  const under = (x: string, anc: string): boolean => { let k: string | undefined = x; while (k) { if (k === anc) return true; k = byId.get(k)?.parent; } return false; };
  for (const conn of Array.isArray(topo.connections) ? topo.connections : []) {
    if (!byId.has(conn.from) || !byId.has(conn.to)) {
      o.warn(`Connection ${conn.from} → ${conn.to} trỏ tới topology node không tồn tại`, []);
      continue;
    }
    if ([...covered].some((k) => { const [f, t] = k.split("|"); return under(f, conn.from) && under(t, conn.to); })) {
      o.push(`  %% connection ${conn.from} → ${conn.to} (${conn.type}): thể hiện bằng cạnh R11 giữa service và DataStore.`);
      continue;
    }
    o.edge(undefined, tmid(conn.from), tmid(conn.to), conn.type, conn.type !== "route");
  }
  o.push(...styles);
  if (o.edgeCount) o.push(`  linkStyle ${[...o.solid, ...o.dashed].sort((a, b) => a - b).join(",")} stroke:#000000,stroke-width:3px`);
  return o.build();
}

// ---------------- V05 Sequence View (mỗi Flow một view) ----------------
function v05(c: Ctx, flowId: string): GeneratedView {
  const flow = c.entities.get(flowId)!.e;
  const o = new Out(c, "V05", `V05-${flowId}`, `Sequence: ${flow.name ?? flowId}`, flowId);
  o.addRef({ type: "Flow", id: flowId });
  const r16 = of(c, "R16").filter((r) => r.target.id === flowId);
  r16.forEach((r) => o.rel(r));
  const uc = r16[0]?.source.id;
  if (uc) o.addRef({ type: "UseCase", id: uc });

  const steps: string[] = [];
  for (const r of of(c, "R17").filter((r) => r.source.id === flowId)) {
    if (!steps.includes(r.target.id)) { steps.push(r.target.id); o.rel(r); }
  }
  const inFlow = new Set(steps);
  const step = (id: string) => c.entities.get(id)!.e as FlowStep;
  const r22 = new Map<string, Relationship[]>();
  for (const r of of(c, "R22")) {
    if (inFlow.has(r.source.id) && inFlow.has(r.target.id)) r22.set(r.source.id, [...(r22.get(r.source.id) ?? []), r]);
  }
  const succ = (id: string): string[] => {
    const s = step(id);
    if (s.type === "condition" && s.outcomes?.length) return s.outcomes.map((x) => x.transition_to).filter((t) => inFlow.has(t));
    if (s.type === "parallel" && s.branches?.length) return s.branches.filter((t) => inFlow.has(t));
    return (r22.get(id) ?? []).map((r) => r.target.id);
  };
  for (const id of steps) {
    for (const x of step(id).outcomes ?? []) {
      if (!inFlow.has(x.transition_to)) o.warn(`Outcome ${x.name} của ${id} trỏ tới ${x.transition_to} không thuộc ${flowId}`, [{ type: "FlowStep", id }]);
    }
  }
  const incoming = new Set(steps.flatMap(succ));
  const start = steps.find((s) => !incoming.has(s)) ?? steps[0];

  const parts: string[] = [];
  const pid = (id: string) => { if (!parts.includes(id)) parts.push(id); return mid(id); };
  const body: string[] = [];
  let ind = 1;
  let n = 0;
  const line = (s: string) => body.push("  ".repeat(ind) + s);
  const srcOf = (sid: string) => {
    const s = step(sid).source;
    return s?.id && c.entities.get(s.id)?.type === s.type ? s.id : undefined;
  };

  // Người khởi tạo: Actor tham gia UseCase (R15) của Flow (R16). Actor có reference thì dùng entity được tham chiếu.
  const first = start ? srcOf(start) : undefined;
  const actorRel = uc ? of(c, "R15").find((r) => r.target.id === uc) : undefined;
  if (actorRel) {
    o.rel(actorRel);
    o.addRef({ type: "Actor", id: actorRel.source.id });
    const a = c.entities.get(actorRel.source.id)!.e as AnyEntity & { reference?: EntityRef };
    const who = a.reference?.id && c.entities.has(a.reference.id) ? a.reference.id : a.id;
    if (first && who !== first) line(`${pid(who)}->>${pid(first)}: ${sq(`${++n} Khởi tạo: ${nameOf(c, uc!)}`)}`);
    else pid(who);
  }

  const emitStep = (sid: string) => {
    const s = step(sid);
    o.addRef({ type: "FlowStep", id: sid });
    const src = srcOf(sid);
    if (!src) { o.warn(`FlowStep ${sid} không có source hợp lệ, V05 không vẽ được`, [{ type: "FlowStep", id: sid }]); return; }
    o.addRef({ type: typeOf(c, src), id: src });
    const p = pid(src);
    if (s.type === "condition") return;
    const num = ++n;
    const text = `${num} ${s.name ?? sid} (${sid})`;
    if (s.type === "wait") { line(`Note over ${p}: ${sq(`${text} · chờ ${s.wait_for?.event_id ?? s.wait_for?.timeout ?? s.wait_for?.type ?? ""}`)}`); return; }
    const msgs: { arrow: string; to: string; suffix: string }[] = [];
    let noted = false;
    if (s.type === "invoke") {
      const inv = of(c, "R18").filter((r) => r.source.id === sid);
      if (!inv.length) {
        line(`Note over ${p}: ${sq(`${text} · chưa có capability (R18)`)}`);
        o.warn(`FlowStep ${sid} (invoke) không có R18, V05 không biết gọi tới đâu`, [{ type: "FlowStep", id: sid }]);
        noted = true;
      }
      for (const r of inv) {
        o.rel(r);
        o.addRef({ type: "ServiceCapability", id: r.target.id });
        const prov = of(c, "R07").find((x) => x.target.id === r.target.id);
        if (prov) { o.rel(prov); o.addRef({ type: "Service", id: prov.source.id }); }
        msgs.push({ arrow: "->>", to: prov ? prov.source.id : src, suffix: ` → ${nameOf(c, r.target.id)}` });
      }
    }
    for (const { r, entry } of c.valid) {
      if (r.source.id !== sid || (entry.id !== "R20" && entry.id !== "R21")) continue;
      o.rel(r);
      o.addRef({ type: "DataEntity", id: r.target.id });
      const store = of(c, "R12").find((x) => x.source.id === r.target.id);
      if (store) { o.rel(store); o.addRef({ type: "DataStore", id: store.target.id }); }
      msgs.push({ arrow: "->>", to: store ? store.target.id : src, suffix: ` · ${entry.id === "R20" ? "read" : "write"} ${nameOf(c, r.target.id)}` });
    }
    for (const r of of(c, "R19").filter((r) => r.source.id === sid)) {
      o.rel(r);
      o.addRef({ type: "Event", id: r.target.id });
      msgs.push({ arrow: "-)", to: r.target.id, suffix: ` · phát ${nameOf(c, r.target.id)}` });
    }
    // Bước action không có message: tìm R09 (calls) từ source tới entity có tên xuất hiện trong tên bước
    // (vd. "Chuyển tiếp tới Analyst Engine" → System "Analyst/OCR Engine"). Không khớp thì giữ self-message.
    if (!msgs.length && !noted) {
      const stepName = String(s.name ?? "").toLowerCase();
      const hit = of(c, "R09").filter((r) => r.source.id === src).find((r) =>
        nameTokens(nameOf(c, r.target.id)).some((t) => stepName.includes(t)));
      if (hit) { o.rel(hit); o.addRef({ type: typeOf(c, hit.target.id), id: hit.target.id }); }
      msgs.push({ arrow: "->>", to: hit ? hit.target.id : src, suffix: "" });
    }
    msgs.forEach((m, i) => line(`${p}${m.arrow}${pid(m.to)}: ${sq(`${i === 0 && !noted ? text : `${num} ↳`}${m.suffix}`)}`));
  };

  const mergePoint = (targets: string[], stops: Set<string>) => {
    const reach = (from: string) => {
      const order: string[] = [];
      const seen = new Set<string>();
      const q = [from];
      while (q.length) {
        const x = q.shift()!;
        if (seen.has(x) || !inFlow.has(x)) continue;
        seen.add(x);
        order.push(x);
        if (!stops.has(x)) q.push(...succ(x));
      }
      return order;
    };
    const lists = targets.map(reach);
    const sets = lists.map((l) => new Set(l));
    return lists[0].find((x) => sets.every((s) => s.has(x)));
  };

  const visited = new Set<string>();
  const anyP = () => mid(parts[0] ?? srcOf(steps[0] ?? "") ?? "EMPTY");
  const block = (kw: [string, string], labels: string[], targets: string[], p: string, stops: Set<string>) => {
    const merge = mergePoint(targets, stops);
    const inner = new Set(stops);
    if (merge) inner.add(merge);
    targets.forEach((t, i) => {
      line(`${i === 0 ? kw[0] : kw[1]} ${sq(labels[i])}`);
      ind++;
      const before = body.length;
      walk(t, inner);
      if (body.length === before) line(`Note over ${p}: ${sq("không có bước riêng")}`);
      ind--;
    });
    line("end");
    return merge;
  };
  function walk(from: string | undefined, stops: Set<string>) {
    let s = from;
    while (s && !stops.has(s)) {
      if (visited.has(s)) { line(`Note over ${anyP()}: ${sq(`quay lại ${s}`)}`); return; }
      visited.add(s);
      const st = step(s);
      emitStep(s);
      const p = srcOf(s) ? mid(srcOf(s)!) : anyP();
      if (st.type === "condition" && st.outcomes?.length) {
        const outs = st.outcomes.filter((x) => inFlow.has(x.transition_to));
        const targets = outs.map((x) => x.transition_to);
        if (!targets.length) return;
        if (new Set(targets).size === 1) {
          // Mọi outcome về cùng một bước: ghi note quyết định, mở đầu bằng id bước để không lẫn với số thứ tự message.
          const span = parts[0] && mid(parts[0]) !== p ? `${mid(parts[0])},${p}` : p;
          line(`Note over ${span}: ${sq(`◆ ${s} · ${st.name ?? ""} → ${outs.map((x) => x.name).join(" / ")} (cùng tới ${targets[0]})`)}`);
          s = targets[0];
          continue;
        }
        s = block(["alt", "else"], outs.map((x, i) => (i === 0 ? `${x.name} (${s}: ${st.name ?? ""})` : x.name)), targets, p, stops);
        continue;
      }
      if (st.type === "parallel" && st.branches?.length) {
        const targets = st.branches.filter((t) => inFlow.has(t));
        s = block(["par", "and"], targets.map((t, i) => (i === 0 ? `${t} (${s}: ${st.name ?? ""})` : t)), targets, p, stops);
        continue;
      }
      const nx = succ(s);
      if (nx.length > 1) o.warn(`FlowStep ${s} có ${nx.length} transitions-to nhưng không phải condition/parallel; V05 chỉ vẽ nhánh đầu`, [{ type: "FlowStep", id: s }]);
      s = nx[0];
    }
  }
  walk(start, new Set());
  const missed = steps.filter((s) => !visited.has(s));
  if (missed.length) {
    o.warn(`${flowId}: bước không nối được từ bước đầu ${start}: ${missed.join(", ")}`, missed.map((id) => ({ type: "FlowStep" as const, id })));
    line(`Note over ${anyP()}: ${sq(`Bước không nối được: ${missed.join(", ")}`)}`);
  }

  o.push(...sequenceHeader());
  if (!parts.length) {
    o.push(`  participant ${o.aux("EMPTY")} as (trống)`);
    o.warn(`${flowId} không có bước nào vẽ được`, [{ type: "Flow", id: flowId }]);
  }
  for (const id of parts) {
    const t = typeOf(c, id);
    o.push(`  ${t === "Actor" ? "actor" : "participant"} ${o.node(id, t)} as ${sq(nameOf(c, id))}`);
  }
  const ends = parts.length ? (parts.length > 1 ? `${mid(parts[0])},${mid(parts[parts.length - 1])}` : mid(parts[0])) : "EMPTY";
  o.push(`  Note over ${ends}: ${sq(`${modelName(c)} – Sequence: ${flow.name ?? flowId}`)}`, ...body);
  return o.build();
}

// ---------------- V06 Logical ERD ----------------
const CARD: Record<string, string> = { "1:1": "||--||", "1:N": "||--o{", "N:1": "}o--||", "N:M": "}o--o{", unknown: "}o..o{" };
const attrName = (s: unknown) => { const x = String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "_"); return /^[A-Za-z_]/.test(x) ? x : `a_${x}`; };

function v06(c: Ctx): GeneratedView {
  const o = new Out(c, "V06", "V06", `${modelName(c)} - Logical ERD`);
  o.push(...erHeader(o.title));
  // Entity có quan hệ R23 vẽ trước, entity chưa có quan hệ vẽ sau để layout tách riêng.
  const linked = new Set(of(c, "R23").flatMap((r) => [r.source.id, r.target.id]));
  const des = list(c, "DataEntity");
  const ordered = [...des.filter((d) => linked.has(d.id)), ...des.filter((d) => !linked.has(d.id))];
  const isolated = des.filter((d) => !linked.has(d.id)).map((d) => d.id);
  // Model logic không có kiểu vật lý (VIEW-SPEC §3). Cột kiểu ghi vai trò logic: id (pk), ref (fk), field.
  const TYPE: Record<string, string> = { pk: "id", fk: "ref" };
  for (const de of ordered) {
    const m = o.node(de.id, "DataEntity");
    const attrs = Array.isArray(de.attributes) ? (de.attributes as { name: string; role?: string; description?: string }[]) : [];
    const noPk = attrs.length > 0 && !attrs.some((a) => a.role === "pk");
    const label = `${fq(de.name)}${noPk ? " (chưa có PK)" : ""}`;
    if (!attrs.length) { o.push(`  ${m}["${label}"]`); continue; }
    o.push(`  ${m}["${label}"] {`);
    for (const a of attrs) {
      const key = a.role === "pk" ? " PK" : a.role === "fk" ? " FK" : "";
      const note = [a.role === "important" ? "important" : "", a.description ?? ""].filter(Boolean).join(" · ").replace(/"/g, "'");
      o.push(`    ${TYPE[a.role ?? ""] ?? "field"} ${attrName(a.name)}${key}${note ? ` "${note}"` : ""}`);
    }
    o.push("  }");
  }
  if (isolated.length) o.push(`  %% Chưa có quan hệ R23: ${isolated.join(", ")}`);
  for (const r of of(c, "R23")) {
    const card = String(r.attributes?.cardinality ?? "unknown");
    const sym = CARD[card] ?? CARD.unknown;
    const label = `${r.attributes?.relation_name ?? "relates-to"}${sym === CARD.unknown ? " (cardinality unknown)" : ""}`;
    o.push(`  ${mid(r.source.id)} ${sym} ${mid(r.target.id)} : "${String(label).replace(/"/g, "'")}"`);
    o.rel(r);
  }
  return o.build();
}

// ---------------- API ----------------

export function generateOne(c: Ctx, view: ViewId, scope?: string): GeneratedView | undefined {
  switch (view) {
    case "V01": return v01(c);
    case "V02": return !scope ? v02(c) : c.entities.get(scope)?.type === "Flow" ? v02(c, scope) : undefined;
    case "V03": return v03(c);
    case "V04": return v04(c);
    case "V05": return scope && c.entities.get(scope)?.type === "Flow" ? v05(c, scope) : undefined;
    case "V06": return v06(c);
  }
}

// Bộ lọc (FR-05.04) chiếu trên bản sao model; model gốc không đổi. Bộ lọc được ghi vào bảng ánh xạ (`%% @filter`)
// để view-check sinh lại đúng phạm vi khi kiểm VIEW-002/003.
export function generateViews(c: Ctx, opts: { views?: ViewId[]; flow?: string; filters?: ViewFilters } = {}): GeneratedView[] {
  const f = normalizeFilters(opts.filters);
  const fc = filteredCtx(c, f);
  const out: GeneratedView[] = [];
  for (const v of opts.views ?? VIEW_IDS) {
    const flows = opts.flow ? [opts.flow] : list(fc, "Flow").map((x) => x.id);
    if (v === "V05") {
      for (const s of flows) { const g = generateOne(fc, v, s); if (g) out.push(g); }
    } else if (v === "V02") {
      // --flow chỉ lấy V02 của flow đó; không có --flow thì V02 tổng + mỗi flow một V02.
      if (!opts.flow) out.push(generateOne(fc, v)!);
      for (const s of flows) { const g = generateOne(fc, v, s); if (g) out.push(g); }
    } else out.push(generateOne(fc, v)!);
  }
  return f ? out.map((g) => withFilters(g, f)) : out;
}

export function withFilters(g: GeneratedView, f: ViewFilters): GeneratedView {
  const at = `%% @view ${g.view_id}${g.scope ? ` ${g.scope}` : ""}\n`;
  return { ...g, filters: f, content: g.content.replace(at, `${at}${filterLine(f)}\n`) };
}

// JSON có thứ tự key ổn định, để fingerprint không phụ thuộc thứ tự key trong file.
export function stable(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stable).join(",")}]`;
  if (x && typeof x === "object") {
    return `{${Object.keys(x as object).sort().map((k) => `${JSON.stringify(k)}:${stable((x as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(x) ?? "null";
}
export const modelFingerprint = (m: ArchitectureModel) => "sha256:" + createHash("sha256").update(stable(m)).digest("hex");
export const viewFileBase = (g: { key: string }) => g.key.toLowerCase();

export function toArtifact(model: ArchitectureModel, g: GeneratedView, opts: {
  baseline: Baseline; profile?: LifecycleProfile; now?: Date; generatedBy?: string;
}): ViewArtifact {
  const profile = opts.profile ?? model?.metadata?.lifecycle ?? "draft";
  const warnings: ValidationFinding[] = g.warnings.map((w, i) => ({
    id: `VF-${String(i + 1).padStart(3, "0")}`,
    rule_id: w.rule_id,
    severity: opts.baseline.rules.get(w.rule_id)?.severity[profile] ?? "WARNING",
    message: w.message,
    affected_refs: w.affected_refs,
    lifecycle: profile,
  }));
  const meta = (model?.metadata ?? {}) as Record<string, unknown>;
  return {
    id: `VA-${meta.id ?? "UNKNOWN"}-${g.key}`,
    project_id: String(meta.id ?? "unknown"),
    view_id: g.view_id,
    format: "mermaid",
    content_uri: `${viewFileBase(g)}.mmd`,
    model_version: String(meta.version ?? model?.model_version ?? ""),
    model_fingerprint: modelFingerprint(model),
    view_spec_version: VIEW_SPEC_VERSION,
    theme: THEME,
    element_refs: g.element_refs,
    generation_mode: "generated",
    sync_status: warnings.length ? "needs-review" : "synchronized",
    warnings,
    classification: (meta.classification as DataClassification) ?? "internal",
    generated_at: (opts.now ?? new Date()).toISOString(),
    generated_by: opts.generatedBy ?? "sa-views",
    ...(g.filters ? { filters: g.filters } : {}),
  };
}
