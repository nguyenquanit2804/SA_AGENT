// Views, SAD/RTM and staleness, against the complete fixture and mutations of it.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  ArchitectureModel,
  DocumentGenerationError,
  ModelIndex,
  deliverableStatus,
  generateDeliverables,
  loadCatalog,
  loadModel,
  modelFingerprint,
  nodeId,
  orderedSteps,
  projectViews,
  readManifest,
  writeDeliverables,
} from "@sa-agent/engine";

const FIXTURE = new URL("../../../fixtures/models/complete.yaml", import.meta.url);
const BASE = parse(readFileSync(FIXTURE, "utf8"));
const NAPAS = fileURLToPath(new URL("../../../workspaces/napas/model", import.meta.url));
const CATALOG = loadCatalog();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;

const clone = (): M => structuredClone(BASE);
const gen = (m: M) => generateDeliverables(m, { catalog: CATALOG });
const file = (m: M, path: string) => gen(m).deliverables.find((d) => d.path === path)!.content;
const views = (m: M) => projectViews(ArchitectureModel.parse(m));
const byKey = (vs: { key: string; mermaid: string }[], key: string) => vs.find((v) => v.key === key)!.mermaid;

describe("views", () => {
  it("produces V01–V04, one V05 per flow and V06", () => {
    expect(views(clone()).map((v) => v.key)).toEqual(["V01", "V02", "V03", "V04", "V05-FLOW-A", "V06"]);
  });

  it("keeps node IDs distinct and Mermaid-safe", () => {
    expect(nodeId("SYS-A")).toBe("n_SYS_2dA");
    expect(nodeId("SYS_2dA")).not.toBe(nodeId("SYS-A"));
    expect(nodeId("a.b c")).toMatch(/^[A-Za-z0-9_]+$/);
  });

  it("places contained elements inside their system boundary (V01)", () => {
    const v01 = byKey(views(clone()), "V01");
    const start = v01.indexOf('subgraph n_SYS_2dA["Order Platform"]');
    const end = v01.indexOf("\n  end", start);
    const inside = v01.slice(start, end);
    for (const id of ["APP-A", "CMP-A", "SVC-A", "DS-A"]) expect(inside).toContain(nodeId(id));
    expect(inside).not.toContain(nodeId("SYS-X"));
  });

  it("labels calls with pattern and protocol (V02)", () => {
    expect(byKey(views(clone()), "V02")).toContain('n_SVC_2dA -->|"gọi: sync / HTTPS"| n_SYS_2dX');
  });

  it("orders steps along transitions, not by ID (V05)", () => {
    const m = clone();
    // Rename so ID order disagrees with the flow order STEP-1 → STEP-2 → STEP-3.
    m.entities.flow_steps.find((s: M) => s.id === "STEP-1").name = "Z first";
    m.relationships = m.relationships.map((r: M) => JSON.parse(JSON.stringify(r).replaceAll('"STEP-1"', '"STEP-9"')));
    m.entities.flow_steps.find((s: M) => s.id === "STEP-1").id = "STEP-9";
    const ix = new ModelIndex(ArchitectureModel.parse(m));
    expect(orderedSteps(ix, "FLOW-A").map((s) => s.id)).toEqual(["STEP-9", "STEP-2", "STEP-3"]);
  });

  it("draws invoke and event steps as messages to the providing service and subscribers (V05)", () => {
    const seq = byKey(views(clone()), "V05-FLOW-A");
    expect(seq).toContain("n_CMP_2dA->>n_SVC_2dA: Create order (Place order)");
    expect(seq).toContain("n_SVC_2dA-)n_SYS_2dX: OrderPlaced");
  });

  it("notes an unknown provider instead of inventing one (V05)", () => {
    const m = clone();
    m.relationships = m.relationships.filter((r: M) => r.id !== "REL-07");
    const seq = byKey(views(m), "V05-FLOW-A");
    expect(seq).toContain("chưa rõ service cung cấp");
    expect(seq).not.toContain("->>n_SVC_2dA");
  });

  it("maps cardinality and roles in the ERD (V06)", () => {
    const erd = byKey(views(clone()), "V06");
    expect(erd).toContain('n_DE_2dLINE }o--|| n_DE_2dORDER : "belongs-to"');
    expect(erd).toContain("field order_id PK");
    const m = clone();
    m.relationships.find((r: M) => r.id === "REL-23").attributes.cardinality = "unknown";
    expect(byKey(views(m), "V06")).toContain("}o..o{");
  });

  it("groups services by domain with their capabilities and interfaces (V03)", () => {
    const v03 = byKey(views(clone()), "V03");
    expect(v03).toContain(nodeId("SVC-A"));
    expect(v03).toContain(`${nodeId("CAP-A")}(["Place order"])`);
    expect(v03).toContain(`${nodeId("CAP-A")} -->|"qua"| ${nodeId("IF-A")}["Orders API (rest v1)"]`);
    const m = clone();
    m.relationships = m.relationships.filter((r: M) => r.id !== "REL-07");
    const orphan = byKey(views(m), "V03");
    expect(orphan).toContain("Chưa rõ service cung cấp");
    expect(orphan).toContain("Chưa có bằng chứng về capability");
  });

  it("places deployments under environment and topology node, never guessing (V04)", () => {
    const v04 = views(clone()).find((v) => v.key === "V04")!;
    expect(v04.mermaid).toContain('subgraph env_prod["Production"]');
    expect(v04.mermaid).toContain('["App cluster (K8S-1)"]');
    expect(v04.mermaid).toContain("×2");
    expect(v04.refs).toContain("TopologyNode:K8S-1");
    const m = clone();
    for (const list of Object.values(m.entities) as M[][]) for (const e of list) delete e.deployment;
    const bare = views(m).find((v) => v.key === "V04")!;
    expect(bare.hasContent).toBe(false);
    expect(bare.mermaid).toContain("Chưa có thông tin triển khai");
    expect(bare.mermaid).not.toContain("env_prod");
  });

  it("is deterministic regardless of input order", () => {
    const a = clone();
    const b = clone();
    b.relationships.reverse();
    for (const list of Object.values(b.entities) as M[][]) list.reverse();
    expect(views(b)).toEqual(views(a));
    expect(gen(b).manifest).toEqual(gen(a).manifest);
  });
});

describe("SAD and RTM", () => {
  it("fills every template placeholder", () => {
    const sad = file(clone(), "SAD.md");
    expect(sad).not.toMatch(/\{\{\w+\}\}/);
    for (const h of ["## 1. Thông tin tài liệu", "## 5. Luồng nghiệp vụ", "## 9. Quyết định kiến trúc (ADR)", "## 11. Điểm chưa có bằng chứng"]) expect(sad).toContain(h);
    // V01, V03, V02, V05 (one flow), V06, V04.
    expect(sad.match(/```mermaid/g)).toHaveLength(6);
  });

  it("reports what the model does not know", () => {
    const sad = file(clone(), "SAD.md");
    expect(sad).toContain("Thực thể Order line (DE-LINE): chưa rõ kho lưu trữ.");
  });

  it("traces requirement → use case → flow → capability → service", () => {
    expect(file(clone(), "RTM.md")).toContain(
      "| BR-01 | Place an order (UC-A) | Place order main flow (FLOW-A) (main) | Place order (CAP-A) | Order Service (SVC-A) | Đầy đủ |",
    );
    const m = clone();
    m.relationships = m.relationships.filter((r: M) => r.id !== "REL-16");
    expect(file(m, "RTM.md")).toContain("| Thiếu: thiếu flow |");
  });

  it("renders the thin NAPAS seed without inventing interactions", () => {
    const g = gen(loadModel(NAPAS));
    const sad = g.deliverables.find((d) => d.path === "SAD.md")!.content;
    expect(sad).toContain("_Chưa có bằng chứng — model chưa có lời gọi nào giữa các thành phần._");
    expect(sad).toContain("Hệ thống Mobile Banking");
    expect(g.deliverables.some((d) => d.path.startsWith("views/V05-"))).toBe(false);
    expect(g.validation.passed).toBe(true);
  });

  it("uses a custom template when given one", () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-tpl-"));
    const tpl = join(dir, "bank.md");
    writeFileSync(tpl, "# {{model_name}}\n\n{{traceability}}\n{{not_a_section}}\n");
    const sad = generateDeliverables(clone(), { catalog: CATALOG, sadTemplate: tpl }).deliverables[0]!.content;
    expect(sad.startsWith("# Synthetic order platform\n\n| Yêu cầu |")).toBe(true);
    expect(sad).toContain("{{not_a_section}}");
  });

  it("refuses a model that fails the schema", () => {
    const m = clone();
    m.entities.systems[0].type = "bogus";
    expect(() => gen(m)).toThrow(DocumentGenerationError);
  });
});

describe("staleness", () => {
  const setup = () => {
    const dir = mkdtempSync(join(tmpdir(), "archi-out-"));
    writeDeliverables(dir, gen(clone()));
    return dir;
  };

  it("is up to date right after generation", () => {
    const dir = setup();
    const report = deliverableStatus(dir, readManifest(dir)!, gen(clone()));
    expect(report.upToDate).toBe(true);
    expect(report.generatedFrom.fingerprint).toBe(modelFingerprint(ArchitectureModel.parse(clone())));
  });

  it("marks only the deliverables that depend on a changed element", () => {
    const dir = setup();
    const m = clone();
    m.entities.data_entities.find((d: M) => d.id === "DE-ORDER").attributes.push({ name: "currency" });
    const report = deliverableStatus(dir, readManifest(dir)!, gen(m));
    const state = Object.fromEntries(report.deliverables.map((d) => [d.path, d.state]));
    expect(state).toMatchObject({
      "SAD.md": "stale",
      "views/V06.mmd": "stale",
      "views/V01.mmd": "current",
      "views/V02.mmd": "current",
      "RTM.md": "current",
    });
    expect(report.deliverables.find((d) => d.path === "views/V06.mmd")!.changed).toEqual(["DE-ORDER"]);
    expect(report.upToDate).toBe(false);
  });

  it("reports new and obsolete deliverables when flows come and go", () => {
    const dir = setup();
    const m = clone();
    m.entities.flows[0].id = "FLOW-Z";
    m.relationships = m.relationships.map((r: M) => JSON.parse(JSON.stringify(r).replaceAll('"FLOW-A"', '"FLOW-Z"')));
    const state = Object.fromEntries(deliverableStatus(dir, readManifest(dir)!, gen(m)).deliverables.map((d) => [d.path, d.state]));
    expect(state["views/V05-FLOW-A.mmd"]).toBe("obsolete");
    expect(state["views/V05-FLOW-Z.mmd"]).toBe("new");
  });

  it("detects hand edits to generated files", () => {
    const dir = setup();
    writeFileSync(join(dir, "RTM.md"), "edited\n");
    const report = deliverableStatus(dir, readManifest(dir)!, gen(clone()));
    expect(report.deliverables.find((d) => d.path === "RTM.md")!.editedOnDisk).toBe(true);
    expect(report.upToDate).toBe(false);
  });
});
