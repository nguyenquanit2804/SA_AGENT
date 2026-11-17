// Deterministic Mermaid projections of the model (VIEW-SPECIFICATIONS §2).
// A view only draws what the model states; missing pieces become notes, never guesses.
import { byId, ModelIndex } from "../project/model-index.js";
import type {
  Actor,
  ArchitectureModel,
  DataEntity,
  EntityType,
  Flow,
  FlowStep,
  Relationship,
  Service,
  System,
} from "../schema.js";

export const VIEW_IDS = ["V01", "V02", "V03", "V04", "V05", "V06"] as const;
export type ViewId = (typeof VIEW_IDS)[number];

export const VIEW_TITLES: Record<ViewId, string> = {
  V01: "Kiến trúc ứng dụng",
  V02: "Tích hợp giữa component và service",
  V03: "Service và capability theo domain",
  V04: "Triển khai (prod / DR)",
  V05: "Sequence",
  V06: "ERD logic",
};

export type View = {
  view: ViewId;
  /** Flow ID for V05; undefined for whole-model views. */
  scope?: string;
  /** Stable file stem, e.g. "V01" or "V05-FLOW-A". */
  key: string;
  title: string;
  mermaid: string;
  /** False when the model has nothing this view can draw. */
  hasContent: boolean;
  /** IDs of every entity and relationship the view depicts (used for staleness). */
  refs: string[];
  /** Plain-Vietnamese explanation when the view has nothing to draw: what is missing, what to do. */
  guidance?: string;
};

/** Mermaid-safe node ID: every character outside [A-Za-z0-9] is hex-escaped, so distinct IDs stay distinct. */
export const nodeId = (id: string) => "n_" + id.replace(/[^A-Za-z0-9]/g, (c) => `_${c.charCodeAt(0).toString(16)}`);
const label = (s: string) => s.replace(/"/g, "#quot;").replace(/[\r\n]+/g, " ");
/** Text inside sequence messages and notes, where ";" and "#" have meaning. */
const seqText = (s: string) => s.replace(/[;#]/g, ",").replace(/[\r\n]+/g, " ");

class Refs {
  private readonly ids = new Set<string>();
  add(...ids: string[]): void {
    for (const id of ids) this.ids.add(id);
  }
  rel(r: Relationship): void {
    this.add(r.id, r.source.id, r.target.id);
  }
  list(): string[] {
    return [...this.ids].sort();
  }
}

export function projectViews(model: ArchitectureModel): View[] {
  const ix = new ModelIndex(model);
  const views = [
    applicationView(ix),
    integrationView(ix),
    capabilityView(ix),
    deploymentView(ix),
    ...ix.all<Flow>("Flow").map((f) => sequenceView(ix, f)),
    erdView(ix),
  ];
  for (const v of views) if (!v.hasContent) v.guidance = viewGuidance(ix, v);
  return views;
}

/** Why a view is empty and what the SA can add, in words anyone on the project can follow. */
export function viewGuidance(ix: ModelIndex, v: Pick<View, "view">): string {
  const n = (t: EntityType) => ix.all(t).length;
  switch (v.view) {
    case "V01": {
      const apps = n("Application");
      return [
        "Sơ đồ này cần biết các ứng dụng thuộc hệ thống (System) nào, nhưng model chưa có System.",
        apps ? `Đã tìm thấy ${apps} ứng dụng; chúng chưa được gom vào hệ thống nào.` : "Model cũng chưa có ứng dụng nào.",
        "Cách làm: tạo System cho từng nhóm ứng dụng (theo sản phẩm hoặc nghiệp vụ) và nối System tới ứng dụng bằng quan hệ \"contains\". Phân tích bằng AI có thể gợi ý System; SA xem và duyệt.",
      ].join(" ");
    }
    case "V02":
      return [
        "Sơ đồ này vẽ ai gọi ai, nhưng model chưa có quan hệ tích hợp nào (gọi, dùng, phụ thuộc, phát/nhận sự kiện).",
        n("Service") ? "" : "Model chưa có Service, mà quan hệ \"calls\" phải nối giữa Service với Service hoặc System.",
        "Cách làm: khai báo Service cho mỗi ứng dụng, rồi thêm quan hệ \"calls\" theo các lời gọi tìm thấy trong mã (ví dụ Feign client, URL tới hệ thống khác, mục \"Ghi nhận\" của kết quả quét).",
      ].filter(Boolean).join(" ");
    case "V03":
      return "Sơ đồ này nhóm các Service và năng lực (capability) theo domain nghiệp vụ, nhưng model chưa có Service hay capability nào. Cách làm: khai báo Service (kèm domain) và capability mà Service cung cấp (quan hệ \"provides\"), rồi nối capability tới API (quan hệ \"exposed-by\").";
    case "V04":
      return "Sơ đồ này cần biết mỗi thành phần chạy ở đâu (môi trường prod/DR, cụm máy, số bản chạy), nhưng model chưa có thông tin triển khai. Cách làm: thêm nguồn hạ tầng (Kubernetes, Helm, Terraform) vào lần quét, hoặc khai báo deployment cho từng ứng dụng/service.";
    case "V05":
      return "Luồng này chưa có bước nào nên chưa vẽ được sequence. Cách làm: thêm các bước (FlowStep) theo thứ tự, mỗi bước chỉ rõ bên gọi và bên nhận.";
    case "V06":
      return "Sơ đồ dữ liệu cần các bảng/thực thể dữ liệu, nhưng model chưa có. Cách làm: đưa vào nguồn có định nghĩa dữ liệu, ví dụ file SQL có CREATE TABLE hoặc class Java có @Entity.";
  }
}

// ---------------------------------------------------------------------------
// V03 Service capability view: services grouped by their `domain`, the capabilities each
// provides and the interfaces exposing them. A service without `domain` goes under
// "Chưa rõ domain"; a capability no service provides is drawn apart and marked unknown.

const NO_DOMAIN = "Chưa rõ domain";

function capabilityView(ix: ModelIndex): View {
  const refs = new Refs();
  const lines = ["flowchart TB"];
  const edges: string[] = [];
  const services = ix.all<Service>("Service");
  const byDomain = new Map<string, Service[]>();
  for (const s of services) {
    const d = s.domain?.trim() || NO_DOMAIN;
    byDomain.set(d, [...(byDomain.get(d) ?? []), s]);
  }
  const domains = [...byDomain.keys()].sort((a, b) => (a === NO_DOMAIN ? 1 : b === NO_DOMAIN ? -1 : a.localeCompare(b)));
  const provided = new Set<string>();
  const capability = (indent: string, capId: string) => {
    refs.add(capId);
    lines.push(`${indent}${nodeId(capId)}(["${label(ix.name(capId))}"])`);
    for (const r of ix.out(capId, "exposed-by", "Interface")) {
      refs.rel(r);
      const itf = ix.get(r.target.id)?.entity as { type?: string; version?: string } | undefined;
      const detail = [itf?.type, itf?.version].filter(Boolean).join(" ");
      edges.push(`  ${nodeId(capId)} -->|"qua"| ${nodeId(r.target.id)}["${label(ix.name(r.target.id))}${detail ? ` (${label(detail)})` : ""}"]`);
    }
  };
  domains.forEach((domain, i) => {
    lines.push(`  subgraph d_${i}["${label(domain)}"]`);
    for (const s of byDomain.get(domain)!.sort(byId)) {
      refs.add(s.id);
      const caps = ix.out(s.id, "provides", "ServiceCapability");
      lines.push(`    subgraph ${nodeId(s.id)}["${label(s.name)}"]`);
      if (caps.length === 0) lines.push(`      ${nodeId(s.id)}_none["Chưa có bằng chứng về capability"]:::unknown`);
      for (const r of caps) {
        refs.rel(r);
        provided.add(r.target.id);
        capability("      ", r.target.id);
      }
      lines.push("    end");
    }
    lines.push("  end");
  });
  const orphans = ix.all("ServiceCapability").filter((c) => !provided.has(c.id));
  if (orphans.length) {
    lines.push(`  subgraph no_provider["Chưa rõ service cung cấp"]`);
    for (const c of orphans) capability("    ", c.id);
    lines.push("  end");
    lines.push("  class no_provider unknown");
  }
  lines.push(...edges, ...CLASS_DEFS);
  return {
    view: "V03",
    key: "V03",
    title: VIEW_TITLES.V03,
    mermaid: lines.join("\n"),
    hasContent: services.length + orphans.length > 0,
    refs: refs.list(),
  };
}

// ---------------------------------------------------------------------------
// V04 Deployment view: only what `deployment.targets` states. One subgraph per environment,
// inside it one per target; each placement shows replicas and version when the model has them.
// Elements without deployment data are listed, never placed by guess.

const ENV_LABEL: Record<string, string> = { prod: "Production", dr: "DR" };
const DEPLOYABLE = ["System", "Application", "Service", "DataStore"] as const;

function deploymentView(ix: ModelIndex): View {
  const refs = new Refs();
  type Placement = { id: string; target: string; replicas?: number; version?: string };
  const byEnv = new Map<string, Placement[]>();
  const missing: string[] = [];
  for (const type of DEPLOYABLE) {
    for (const e of ix.all(type) as { id: string; deployment?: { targets: { environment: string; target: string; replicas?: number; version?: string }[] } }[]) {
      const targets = e.deployment?.targets ?? [];
      if (targets.length === 0) {
        if (type !== "System") {
          missing.push(e.id);
          refs.add(e.id);
        }
        continue;
      }
      refs.add(e.id);
      for (const t of targets) byEnv.set(t.environment, [...(byEnv.get(t.environment) ?? []), { id: e.id, target: t.target, replicas: t.replicas, version: t.version }]);
    }
  }
  const lines = ["flowchart LR"];
  const envs = ["prod", "dr"].filter((e) => byEnv.has(e));
  for (const env of envs) {
    lines.push(`  subgraph env_${env}["${ENV_LABEL[env]}"]`);
    const placements = byEnv.get(env)!;
    const targets = [...new Set(placements.map((p) => p.target))].sort();
    targets.forEach((target, ti) => {
      const node = ix.model.deployment_topology?.nodes.find((n) => n.id === target);
      if (node) refs.add(`TopologyNode:${node.id}`);
      lines.push(`    subgraph t_${env}_${ti}["${label(node ? `${node.name} (${target})` : `${target} (chưa có trong topology)`)}"]`);
      for (const p of placements.filter((x) => x.target === target).sort((a, b) => a.id.localeCompare(b.id))) {
        const detail = [p.replicas !== undefined ? `×${p.replicas}` : undefined, p.version ? `v${p.version}` : undefined].filter(Boolean).join(" · ");
        lines.push(`      ${nodeId(p.id)}_${env}_${ti}["${label(ix.name(p.id))}${detail ? `<br/>${label(detail)}` : ""}"]`);
      }
      lines.push("    end");
    });
    lines.push("  end");
  }
  if (missing.length) {
    lines.push(`  no_deploy["Chưa có thông tin triển khai: ${label(missing.sort().map((id) => ix.name(id)).join(", "))}"]:::unknown`);
  }
  if (envs.length === 0 && missing.length === 0) lines.push(`  empty["Model chưa có phần tử triển khai"]:::unknown`);
  lines.push(...CLASS_DEFS);
  return { view: "V04", key: "V04", title: VIEW_TITLES.V04, mermaid: lines.join("\n"), hasContent: envs.length > 0, refs: refs.list() };
}

// ---------------------------------------------------------------------------
// V01 Application view: system boundaries and what they contain.

function applicationView(ix: ModelIndex): View {
  const refs = new Refs();
  const lines = ["flowchart LR"];
  const placed = new Set<string>();
  const shape = (type: EntityType, id: string) => {
    const n = nodeId(id);
    const l = label(ix.name(id));
    switch (type) {
      case "Service":
        return `${n}(["${l}"])`;
      case "DataStore":
        return `${n}[("${l}")]`;
      case "Actor":
        return `${n}(("${l}"))`;
      default:
        return `${n}["${l}"]`;
    }
  };
  const node = (indent: string, type: EntityType, id: string) => {
    lines.push(indent + shape(type, id));
    placed.add(id);
    refs.add(id);
  };
  const application = (indent: string, appId: string) => {
    const comps = ix.out(appId, "contains", "ApplicationComponent");
    refs.add(appId);
    placed.add(appId);
    if (comps.length === 0) {
      lines.push(`${indent}${nodeId(appId)}["${label(ix.name(appId))}"]`);
      return;
    }
    lines.push(`${indent}subgraph ${nodeId(appId)}["${label(ix.name(appId))}"]`);
    for (const r of comps) {
      refs.rel(r);
      node(indent + "  ", "ApplicationComponent", r.target.id);
    }
    lines.push(`${indent}end`);
  };

  const systems = ix.all<System>("System");
  for (const sys of systems.filter((s) => s.type === "internal")) {
    refs.add(sys.id);
    placed.add(sys.id);
    lines.push(`  subgraph ${nodeId(sys.id)}["${label(sys.name)}"]`);
    const contained = [
      ...ix.out(sys.id, "contains", "Application"),
      ...ix.out(sys.id, "contains", "Service"),
      ...ix.out(sys.id, "contains", "DataStore"),
    ];
    if (contained.length === 0) lines.push(`    ${nodeId(sys.id)}_empty["Chưa có bằng chứng về thành phần bên trong"]:::unknown`);
    for (const r of contained) {
      refs.rel(r);
      if (r.target.type === "Application") application("    ", r.target.id);
      else node("    ", r.target.type, r.target.id);
    }
    lines.push("  end");
  }

  // Elements without a containing System are still shown, outside any boundary.
  for (const app of ix.all("Application")) if (!placed.has(app.id)) application("  ", app.id);
  for (const type of ["Service", "DataStore"] as const) {
    for (const e of ix.all(type)) if (!placed.has(e.id)) node("  ", type, e.id);
  }
  for (const sys of systems.filter((s) => s.type === "external")) {
    lines.push(`  ${nodeId(sys.id)}["${label(sys.name)}"]:::external`);
    refs.add(sys.id);
  }
  for (const actor of ix.all<Actor>("Actor")) node("  ", "Actor", actor.id);

  const edges: string[] = [];
  for (const actor of ix.all<Actor>("Actor")) {
    if (actor.reference && ix.get(actor.reference.id)) edges.push(`  ${nodeId(actor.id)} -.-|"là"| ${nodeId(actor.reference.id)}`);
  }
  for (const r of ix.rels("uses")) {
    refs.rel(r);
    edges.push(`  ${nodeId(r.source.id)} -->|"dùng"| ${nodeId(r.target.id)}`);
  }
  for (const r of ix.rels("accesses")) {
    refs.rel(r);
    edges.push(`  ${nodeId(r.source.id)} -->|"${label(String(r.attributes?.access_mode ?? "truy cập"))}"| ${nodeId(r.target.id)}`);
  }
  for (const r of ix.rels("calls")) {
    if (r.target.type !== "System") continue;
    refs.rel(r);
    edges.push(`  ${nodeId(r.source.id)} -->|"gọi"| ${nodeId(r.target.id)}`);
  }
  lines.push(...edges, ...CLASS_DEFS);
  return { view: "V01", key: "V01", title: VIEW_TITLES.V01, mermaid: lines.join("\n"), hasContent: systems.length > 0, refs: refs.list() };
}

const CLASS_DEFS = [
  "  classDef external stroke-dasharray: 5 5",
  "  classDef unknown stroke-dasharray: 2 2,color:#888",
];

// ---------------------------------------------------------------------------
// V02 Integration view: who depends on, uses, calls or exchanges events with whom.

function integrationView(ix: ModelIndex): View {
  const refs = new Refs();
  const nodes = new Map<string, string>();
  const edges: string[] = [];
  const touch = (id: string) => {
    const hit = ix.get(id);
    if (!hit || nodes.has(id)) return;
    const n = nodeId(id);
    const l = label(hit.entity.name);
    const external = hit.type === "System" && (hit.entity as System).type === "external";
    nodes.set(
      id,
      hit.type === "Service" ? `${n}(["${l}"])` : hit.type === "Event" ? `${n}>"${l}"]` : `${n}["${l}"]${external ? ":::external" : ""}`,
    );
  };
  const edge = (r: Relationship, arrow: string, text: string, reverse = false) => {
    refs.rel(r);
    touch(r.source.id);
    touch(r.target.id);
    const [a, b] = reverse ? [r.target.id, r.source.id] : [r.source.id, r.target.id];
    edges.push(`  ${nodeId(a)} ${arrow}|"${label(text)}"| ${nodeId(b)}`);
  };

  for (const r of ix.rels("depends-on")) edge(r, "-.->", "phụ thuộc");
  for (const r of ix.rels("uses")) edge(r, "-->", "dùng");
  for (const r of ix.rels("calls")) {
    const a = r.attributes ?? {};
    const detail = [a.interaction_pattern, a.protocol].filter((v) => v !== undefined).join(" / ");
    edge(r, "-->", detail ? `gọi: ${detail}` : "gọi");
  }
  for (const r of ix.rels("publishes")) edge(r, "-->", "phát");
  for (const r of ix.rels("subscribes")) edge(r, "-->", "nhận", true);

  const lines = ["flowchart LR", ...[...nodes.keys()].sort().map((id) => "  " + nodes.get(id)), ...edges, ...CLASS_DEFS];
  return { view: "V02", key: "V02", title: VIEW_TITLES.V02, mermaid: lines.join("\n"), hasContent: edges.length > 0, refs: refs.list() };
}

// ---------------------------------------------------------------------------
// V05 Sequence view: one diagram per Flow, logical interactions only.

/** Steps of a Flow in execution order: from entry steps along transitions, then any leftovers by ID. */
export function orderedSteps(ix: ModelIndex, flowId: string): FlowStep[] {
  const steps = ix.out(flowId, "contains", "FlowStep").map((r) => ix.get(r.target.id)!.entity as FlowStep);
  const inFlow = new Set(steps.map((s) => s.id));
  const next = (s: FlowStep) => [
    ...ix.out(s.id, "transitions-to", "FlowStep").map((r) => r.target.id),
    ...(s.outcomes ?? []).map((o) => o.transition_to),
    ...(s.branches ?? []),
  ];
  const targeted = new Set(steps.flatMap(next));
  const queue = steps.filter((s) => !targeted.has(s.id)).sort(byId);
  const seen = new Set<string>();
  const order: FlowStep[] = [];
  const visit = (start: FlowStep[]) => {
    while (start.length) {
      const s = start.shift()!;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      order.push(s);
      for (const id of next(s)) if (inFlow.has(id) && !seen.has(id)) start.push(ix.get(id)!.entity as FlowStep);
    }
  };
  visit(queue);
  visit(steps.filter((s) => !seen.has(s.id)).sort(byId));
  return order;
}

/** Participant for steps whose source the model does not state. */
const UNKNOWN_SOURCE = "?";

function sequenceView(ix: ModelIndex, flow: Flow): View {
  const refs = new Refs();
  refs.add(flow.id);
  const participants: string[] = [];
  const body: string[] = [];
  const join = (id: string) => {
    if (!participants.includes(id)) participants.push(id);
    if (id !== UNKNOWN_SOURCE) refs.add(id);
    return nodeId(id);
  };

  const steps = orderedSteps(ix, flow.id);
  for (const r of ix.out(flow.id, "contains", "FlowStep")) refs.rel(r);
  for (const step of steps) {
    refs.add(step.id);
    const src = join(step.source?.id ?? UNKNOWN_SOURCE);
    const name = seqText(step.name);

    if (step.type === "invoke") {
      const invokes = ix.out(step.id, "invokes", "ServiceCapability");
      if (invokes.length === 0) body.push(`  Note over ${src}: ${name} (chưa rõ capability)`);
      for (const r of invokes) {
        refs.rel(r);
        const provider = ix.in(r.target.id, "provides", "Service")[0];
        if (provider) {
          refs.rel(provider);
          body.push(`  ${src}->>${join(provider.source.id)}: ${name} (${seqText(ix.name(r.target.id))})`);
        } else {
          body.push(`  Note over ${src}: ${name} → ${seqText(ix.name(r.target.id))} (chưa rõ service cung cấp)`);
        }
      }
    } else if (step.type === "event") {
      const triggers = ix.out(step.id, "triggers", "Event");
      if (triggers.length === 0) body.push(`  Note over ${src}: ${name} (chưa rõ event)`);
      for (const r of triggers) {
        refs.rel(r);
        const subs = ix.in(r.target.id, "subscribes");
        if (subs.length === 0) body.push(`  Note over ${src}: phát ${seqText(ix.name(r.target.id))} (chưa rõ bên nhận)`);
        for (const s of subs) {
          refs.rel(s);
          body.push(`  ${src}-)${join(s.source.id)}: ${seqText(ix.name(r.target.id))}`);
        }
      }
    } else if (step.type === "condition") {
      const outcomes = (step.outcomes ?? []).map((o) => `${o.name} → ${ix.name(o.transition_to)}`).join(", ");
      body.push(`  Note over ${src}: ${name}: ${seqText(step.condition ?? "chưa rõ điều kiện")}${outcomes ? ` [${seqText(outcomes)}]` : ""}`);
    } else if (step.type === "parallel") {
      body.push(`  Note over ${src}: ${name}: song song ${seqText((step.branches ?? []).map((b) => ix.name(b)).join(", "))}`);
    } else if (step.type === "wait") {
      const w = step.wait_for;
      const what = w?.type === "event" ? `event ${w.event_id ? ix.name(w.event_id) : "chưa rõ"}` : w?.timeout ?? "chưa rõ";
      body.push(`  Note over ${src}: ${name}: chờ ${seqText(what)}`);
    } else {
      body.push(`  Note over ${src}: ${name}`);
    }

    const data = [
      ...ix.out(step.id, "reads", "DataEntity").map((r) => (refs.rel(r), `đọc ${ix.name(r.target.id)}`)),
      ...ix.out(step.id, "writes", "DataEntity").map((r) => (refs.rel(r), `ghi ${ix.name(r.target.id)}`)),
    ];
    if (data.length) body.push(`  Note right of ${src}: ${seqText(data.join(", "))}`);
  }
  for (const s of steps) for (const r of ix.out(s.id, "transitions-to", "FlowStep")) refs.rel(r);

  const head = participants.map((id) => {
    const kind = ix.get(id)?.type === "Actor" ? "actor" : "participant";
    return `  ${kind} ${nodeId(id)} as ${id === UNKNOWN_SOURCE ? "Chưa rõ bên thực hiện" : seqText(ix.name(id))}`;
  });
  const lines = ["sequenceDiagram", ...head, ...body];
  if (steps.length === 0) lines.push(`  participant ${nodeId(flow.id)} as ${seqText(flow.name)}`, `  Note over ${nodeId(flow.id)}: Chưa có bằng chứng về các bước`);
  return {
    view: "V05",
    scope: flow.id,
    key: `V05-${flow.id}`,
    title: `${VIEW_TITLES.V05}: ${flow.name}`,
    mermaid: lines.join("\n"),
    hasContent: steps.length > 0,
    refs: refs.list(),
  };
}

// ---------------------------------------------------------------------------
// V06 Logical ERD. Attributes carry no physical type in the model, so the
// type column is the neutral placeholder "field".

const CARDINALITY: Record<string, string> = {
  "1:1": "||--||",
  "1:N": "||--o{",
  "N:1": "}o--||",
  "N:M": "}o--o{",
};

function erdView(ix: ModelIndex): View {
  const refs = new Refs();
  const lines = ["erDiagram"];
  const entities = ix.all<DataEntity>("DataEntity");
  for (const de of entities) {
    refs.add(de.id);
    const head = `  ${nodeId(de.id)}["${label(de.name)}"]`;
    if (de.attributes.length === 0) {
      lines.push(head);
      continue;
    }
    lines.push(head + " {");
    for (const a of de.attributes) {
      const key = a.role === "pk" ? " PK" : a.role === "fk" ? " FK" : "";
      const note = a.role === "important" ? ' "quan trọng"' : "";
      lines.push(`    field ${a.name.replace(/[^A-Za-z0-9_]/g, "_")}${key}${note}`);
    }
    lines.push("  }");
  }
  for (const r of ix.rels("relates-to")) {
    refs.rel(r);
    const card = String(r.attributes?.cardinality ?? "unknown");
    const name = String(r.attributes?.relation_name ?? "");
    const arrow = CARDINALITY[card] ?? "}o..o{";
    const text = arrow === "}o..o{" ? `${name} (chưa rõ cardinality)` : name;
    lines.push(`  ${nodeId(r.source.id)} ${arrow} ${nodeId(r.target.id)} : "${label(text)}"`);
  }
  return { view: "V06", key: "V06", title: VIEW_TITLES.V06, mermaid: lines.join("\n"), hasContent: entities.length > 0, refs: refs.list() };
}
