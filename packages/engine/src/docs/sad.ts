// SAD v0 in Vietnamese: a template with {{placeholders}} filled from the model.
// The template is a plain Markdown file so a bank-mandated layout can replace it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ModelIndex } from "../project/model-index.js";
import type {
  Actor,
  Application,
  DataEntity,
  DataStore,
  Event,
  Flow,
  FlowStep,
  Interface,
  Service,
  System,
  UseCase,
} from "../schema.js";
import type { ValidationResult } from "../validate.js";
import { orderedSteps, type View } from "../views/index.js";
import { mermaidBlock, named, noEvidence, table } from "./markdown.js";
import { rtmRows, rtmTable, UNLINKED_REQUIREMENT } from "./rtm.js";
import { decisionsSection, type DecisionDoc } from "./adr.js";

export const DEFAULT_SAD_TEMPLATE = fileURLToPath(new URL("../../templates/sad.vi.md", import.meta.url));

export const SAD_PLACEHOLDERS = [
  "model_name",
  "document_info",
  "context",
  "application",
  "integration",
  "flows",
  "data",
  "deployment",
  "traceability",
  "decisions",
  "validation",
  "gaps",
] as const;

export type SadInput = {
  ix: ModelIndex;
  views: View[];
  validation: ValidationResult;
  fingerprint: string;
  templatePath?: string;
  /** Architecture decisions (prepareDecisions); omitted means none were supplied. */
  decisions?: DecisionDoc;
};

const SYSTEM_TYPE: Record<string, string> = { internal: "Nội bộ", external: "Bên ngoài" };
const RESULT = (v: ValidationResult) => (v.passed ? "ĐẠT" : "KHÔNG ĐẠT");

export function renderSad(input: SadInput): string {
  const { ix, views, validation, fingerprint } = input;
  const gaps: string[] = [];
  const view = (key: string) => views.find((v) => v.key === key);
  const n = (id: string) => named(ix.name(id), id);
  const list = (ids: string[]) => ids.map(n).join(", ");
  const meta = ix.model.metadata;

  const sections: Record<(typeof SAD_PLACEHOLDERS)[number], string> = {
    model_name: meta.name,
    document_info: table(
      ["Thuộc tính", "Giá trị"],
      [
        ["Model", `${meta.name} (${meta.id})`],
        ["Mô tả", meta.description],
        ["Chủ sở hữu", meta.owner],
        ["Lifecycle", meta.lifecycle],
        ["Phiên bản model (fingerprint)", `\`${fingerprint.slice(0, 12)}\``],
        [
          "Kiểm tra model",
          `${RESULT(validation)} — profile ${validation.profile}, ${validation.counts.ERROR} lỗi, ${validation.counts.WARNING} cảnh báo, ${validation.counts.INFO} thông tin`,
        ],
      ],
    ),
    context: context(),
    application: application(),
    integration: integration(),
    flows: flows(),
    data: data(),
    deployment: deployment(),
    traceability: traceability(),
    decisions: decisionsSection(input.decisions ?? { decisions: [], invalid: new Map() }, "9", n, (g) => gaps.push(g)),
    validation: validationSection(),
    gaps: "",
  };
  sections.gaps = gaps.length ? gaps.map((g) => `- ${g}`).join("\n") : "Không có điểm nào model ghi nhận là thiếu.";

  const template = readFileSync(input.templatePath ?? DEFAULT_SAD_TEMPLATE, "utf8");
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    key in sections ? sections[key as keyof typeof sections] : match,
  );

  function context(): string {
    const parts: string[] = [];
    const systems = ix.all<System>("System");
    parts.push(
      "### 2.1. Hệ thống",
      systems.length
        ? table(
            ["ID", "Tên", "Loại", "Nhóm", "Trạng thái", "Mô tả"],
            systems.map((s) => [s.id, s.name, SYSTEM_TYPE[s.type], s.category, s.status, s.description]),
          )
        : noEvidence("hệ thống nào"),
    );
    const actors = ix.all<Actor>("Actor");
    parts.push(
      "### 2.2. Tác nhân",
      actors.length
        ? table(
            ["ID", "Tên", "Loại", "Tương ứng với"],
            actors.map((a) => [a.id, a.name, a.type, a.reference ? n(a.reference.id) : undefined]),
          )
        : noEvidence("tác nhân nào"),
    );
    const useCases = ix.all<UseCase>("UseCase");
    parts.push(
      "### 2.3. Use case",
      useCases.length
        ? table(
            ["ID", "Tên", "Yêu cầu", "Tác nhân tham gia"],
            useCases.map((u) => {
              if (!u.requirement_refs?.length) gaps.push(`Use case ${n(u.id)} chưa gắn yêu cầu nghiệp vụ.`);
              return [
                u.id,
                u.name,
                u.requirement_refs?.join(", ") ?? UNLINKED_REQUIREMENT,
                list(ix.in(u.id, "participates-in", "Actor").map((r) => r.source.id)),
              ];
            }),
          )
        : noEvidence("use case nào"),
    );
    return parts.join("\n\n");
  }

  function application(): string {
    const parts: string[] = [];
    const v01 = view("V01");
    parts.push(v01?.hasContent ? mermaidBlock(v01.mermaid) : noEvidence("hệ thống nào để vẽ sơ đồ ứng dụng"));
    for (const s of ix.all<System>("System")) {
      if (s.type === "internal" && ix.out(s.id, "contains").length === 0) {
        gaps.push(`Hệ thống ${n(s.id)}: chưa có bằng chứng về application, service hay kho dữ liệu bên trong.`);
      }
    }
    const owner = (id: string) => ix.in(id, "contains", "System")[0]?.source.id;
    const apps = ix.all<Application>("Application");
    parts.push(
      "### 3.1. Ứng dụng",
      apps.length
        ? table(
            ["ID", "Tên", "Loại", "Thuộc hệ thống", "Component"],
            apps.map((a) => [
              a.id,
              a.name,
              a.type,
              owner(a.id) && n(owner(a.id)!),
              list(ix.out(a.id, "contains", "ApplicationComponent").map((r) => r.target.id)),
            ]),
          )
        : noEvidence("ứng dụng nào"),
    );
    const services = ix.all<Service>("Service");
    const v03 = view("V03");
    if (v03?.hasContent) parts.push("### 3.2. Service", mermaidBlock(v03.mermaid));
    parts.push(
      ...(v03?.hasContent ? [] : ["### 3.2. Service"]),
      services.length
        ? table(
            ["ID", "Tên", "Domain", "Thuộc hệ thống", "Capability", "Trạng thái"],
            services.map((s) => [
              s.id,
              s.name,
              s.domain,
              owner(s.id) && n(owner(s.id)!),
              list(ix.out(s.id, "provides", "ServiceCapability").map((r) => r.target.id)),
              s.status,
            ]),
          )
        : noEvidence("service nào"),
    );
    return parts.join("\n\n");
  }

  function integration(): string {
    const parts: string[] = [];
    const v02 = view("V02");
    parts.push(v02?.hasContent ? mermaidBlock(v02.mermaid) : noEvidence("quan hệ tích hợp nào"));
    const interfaces = ix.all<Interface>("Interface");
    parts.push(
      "### 4.1. Interface",
      interfaces.length
        ? table(
            ["ID", "Tên", "Loại", "Protocol", "Version", "Expose capability"],
            interfaces.map((i) => [
              i.id,
              i.name,
              i.type,
              i.protocol,
              i.version,
              list(ix.in(i.id, "exposed-by", "ServiceCapability").map((r) => r.source.id)),
            ]),
          )
        : noEvidence("interface nào"),
    );
    const calls = ix.rels("calls");
    parts.push(
      "### 4.2. Lời gọi đồng bộ / bất đồng bộ",
      calls.length
        ? table(
            ["Quan hệ", "Bên gọi", "Bên được gọi", "Kiểu tương tác", "Protocol"],
            calls.map((r) => [r.id, n(r.source.id), n(r.target.id), r.attributes?.interaction_pattern, r.attributes?.protocol]),
          )
        : noEvidence("lời gọi nào giữa các thành phần"),
    );
    const events = ix.all<Event>("Event");
    parts.push(
      "### 4.3. Event",
      events.length
        ? table(
            ["ID", "Tên", "Loại", "Cách truyền", "Kênh", "Bên phát", "Bên nhận"],
            events.map((e) => {
              const subs = ix.in(e.id, "subscribes").map((r) => r.source.id);
              if (subs.length === 0) gaps.push(`Event ${n(e.id)}: chưa rõ bên nhận.`);
              return [e.id, e.name, e.type, e.delivery_type, e.channel, list(ix.in(e.id, "publishes").map((r) => r.source.id)), list(subs)];
            }),
          )
        : noEvidence("event nào"),
    );
    return parts.join("\n\n");
  }

  function flows(): string {
    const all = ix.all<Flow>("Flow");
    if (all.length === 0) return noEvidence("luồng nghiệp vụ nào");
    return all
      .map((f, i) => {
        const realizes = ix.in(f.id, "realized-by", "UseCase").map((r) => `${n(r.source.id)}${r.attributes?.role ? ` — ${r.attributes.role}` : ""}`);
        const steps = orderedSteps(ix, f.id);
        const v05 = view(`V05-${f.id}`);
        const head = [
          `### 5.${i + 1}. ${f.name} (${f.id})`,
          `- Kích hoạt bởi: ${f.trigger}`,
          `- Hiện thực use case: ${realizes.length ? realizes.join(", ") : "chưa có bằng chứng"}`,
        ].join("\n");
        if (steps.length === 0) {
          gaps.push(`Flow ${n(f.id)}: chưa có bước nào.`);
          return `${head}\n\n${noEvidence("bước nào cho luồng này")}`;
        }
        return [head, mermaidBlock(v05!.mermaid), table(["#", "Bước", "Loại", "Bên thực hiện", "Chi tiết"], steps.map((s, k) => [k + 1, n(s.id), s.type, s.source ? n(s.source.id) : "chưa rõ", stepDetail(s)]))].join("\n\n");
      })
      .join("\n\n");
  }

  function stepDetail(s: FlowStep): string {
    const bits: string[] = [];
    if (!s.source) gaps.push(`Bước ${n(s.id)}: chưa rõ bên thực hiện.`);
    if (s.type === "invoke") {
      const caps = ix.out(s.id, "invokes", "ServiceCapability");
      if (caps.length === 0) gaps.push(`Bước ${n(s.id)}: chưa rõ capability được gọi.`);
      for (const c of caps) {
        const provider = ix.in(c.target.id, "provides", "Service")[0];
        if (!provider) gaps.push(`Capability ${n(c.target.id)}: chưa rõ service cung cấp.`);
        bits.push(`gọi ${n(c.target.id)}${provider ? ` của ${n(provider.source.id)}` : ""}`);
      }
    }
    for (const r of ix.out(s.id, "triggers", "Event")) bits.push(`phát ${n(r.target.id)}`);
    if (s.condition) bits.push(`điều kiện: ${s.condition}`);
    for (const o of s.outcomes ?? []) bits.push(`${o.name} → ${n(o.transition_to)}`);
    if (s.branches?.length) bits.push(`song song: ${list(s.branches)}`);
    if (s.wait_for) bits.push(`chờ ${s.wait_for.type === "event" ? (s.wait_for.event_id ? n(s.wait_for.event_id) : "event chưa rõ") : s.wait_for.timeout ?? "thời gian chưa rõ"}`);
    for (const r of ix.out(s.id, "reads", "DataEntity")) bits.push(`đọc ${n(r.target.id)}`);
    for (const r of ix.out(s.id, "writes", "DataEntity")) bits.push(`ghi ${n(r.target.id)}`);
    return bits.join("; ");
  }

  function data(): string {
    const parts: string[] = [];
    const v06 = view("V06");
    parts.push(
      v06?.hasContent
        ? `${mermaidBlock(v06.mermaid)}\n\n_ERD logic: không thể hiện kiểu dữ liệu hay schema vật lý._`
        : noEvidence("thực thể dữ liệu nào"),
    );
    const entities = ix.all<DataEntity>("DataEntity");
    if (entities.length) {
      parts.push(
        "### 6.1. Thực thể dữ liệu",
        table(
          ["ID", "Tên", "Service sở hữu", "Lưu tại", "Thuộc tính"],
          entities.map((d) => {
            const stores = ix.out(d.id, "stored-in", "DataStore").map((r) => r.target.id);
            if (stores.length === 0) gaps.push(`Thực thể ${n(d.id)}: chưa rõ kho lưu trữ.`);
            const attrs = d.attributes.map((a) => (a.role ? `${a.name} (${a.role})` : a.name)).join(", ");
            return [d.id, d.name, list(ix.in(d.id, "owns").map((r) => r.source.id)), list(stores), attrs];
          }),
        ),
      );
    }
    for (const r of ix.rels("relates-to")) {
      const c = r.attributes?.cardinality;
      if (c === undefined || c === "unknown") gaps.push(`Quan hệ ${r.id} giữa ${n(r.source.id)} và ${n(r.target.id)}: chưa rõ cardinality.`);
    }
    const stores = ix.all<DataStore>("DataStore");
    parts.push(
      "### 6.2. Kho dữ liệu",
      stores.length
        ? table(
            ["ID", "Tên", "Loại", "Truy cập bởi"],
            stores.map((s) => [
              s.id,
              s.name,
              s.type,
              ix
                .in(s.id, "accesses")
                .map((r) => `${n(r.source.id)}${r.attributes?.access_mode ? ` (${r.attributes.access_mode})` : ""}`)
                .join(", "),
            ]),
          )
        : noEvidence("kho dữ liệu nào"),
    );
    return parts.join("\n\n");
  }

  function deployment(): string {
    const parts: string[] = [];
    const topo = ix.model.deployment_topology;
    const nodes = [...(topo?.nodes ?? [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const nodeName = (id: string) => named(nodes.find((x) => x.id === id)?.name ?? id, id);
    const v04 = view("V04");
    if (v04?.hasContent) parts.push(mermaidBlock(v04.mermaid));
    const rows: unknown[][] = [];
    for (const type of ["System", "Application", "Service", "DataStore"] as const) {
      for (const e of ix.all<System | Application | Service | DataStore>(type)) {
        for (const t of e.deployment?.targets ?? []) rows.push([n(e.id), t.environment, nodeName(t.target), t.replicas, t.version]);
      }
    }
    for (const s of ix.all<Service>("Service")) {
      if (!s.deployment?.targets.length) gaps.push(`Service ${n(s.id)}: chưa có thông tin triển khai.`);
    }
    parts.push(
      "### 7.1. Vị trí triển khai",
      rows.length ? table(["Thành phần", "Môi trường", "Nơi triển khai", "Replicas", "Version"], rows) : noEvidence("thông tin triển khai nào"),
    );
    parts.push(
      "### 7.2. Hạ tầng",
      nodes.length
        ? table(["ID", "Tên", "Loại", "Nằm trong", "Mô tả"], nodes.map((x) => [x.id, x.name, x.type, x.parent && nodeName(x.parent), x.description]))
        : noEvidence("topology hạ tầng"),
    );
    const conns = topo?.connections ?? [];
    if (conns.length) {
      parts.push(
        "### 7.3. Kết nối hạ tầng",
        table(["Từ", "Đến", "Loại", "Mô tả"], conns.map((c) => [nodeName(c.from), nodeName(c.to), c.type, c.description])),
      );
    }
    return parts.join("\n\n");
  }

  function traceability(): string {
    const rows = rtmRows(ix);
    return rows.length ? rtmTable(ix, rows) : noEvidence("use case nào để truy vết");
  }

  function validationSection(): string {
    const head = `Kết quả: **${RESULT(validation)}** (profile ${validation.profile}; ${validation.counts.ERROR} lỗi, ${validation.counts.WARNING} cảnh báo, ${validation.counts.INFO} thông tin).`;
    if (validation.findings.length === 0) return `${head}\n\nKhông có phát hiện nào.`;
    return `${head}\n\n${table(
      ["ID", "Mức", "Rule", "Nội dung"],
      validation.findings.map((f) => [f.id, f.severity, f.rule_id, f.message]),
    )}`;
  }
}
