// Architecture decisions in the generated documents: SAD section, ADR.md, and staleness.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  createDecision,
  decideDecision,
  deliverableStatus,
  generateDeliverables,
  loadCatalog,
  loadDecisions,
  modelElementIds,
  readManifest,
  writeDeliverables,
} from "@sa-agent/engine";

const MODEL = parse(readFileSync(new URL("../../../fixtures/models/complete.yaml", import.meta.url), "utf8"));
const CATALOG = loadCatalog();
const GOV = { approvers: ["sa.lead"], allow_self_approval: false };
const AT = "2026-11-14T09:00:00Z";

const draft = (over: Record<string, unknown> = {}) => ({
  title: "Dùng REST cho Orders API",
  context: "Cần một giao diện đồng bộ cho đơn hàng.",
  decision: "Expose Orders API qua REST.",
  rationale: ["Đội đã quen REST."],
  consequences: ["Cần versioning theo URL."],
  affected_elements: ["SVC-A"],
  ...over,
});

function workspace() {
  const dir = join(mkdtempSync(join(tmpdir(), "archi-adrdoc-")), "decisions");
  const accept = (id: string) =>
    decideDecision(dir, id, { action: "accept", actor: "sa.lead", rationale: "OK", governance: GOV, elementIds: modelElementIds(MODEL), at: AT });
  return { dir, accept };
}

const gen = (dir?: string) => generateDeliverables(MODEL, { catalog: CATALOG, ...(dir ? { decisions: loadDecisions(dir).decisions } : {}) });
const doc = (g: ReturnType<typeof gen>, path: string) => g.deliverables.find((d) => d.path === path)?.content;

describe("decisions in documents", () => {
  it("leaves ADR.md out when no decisions are supplied and says so in the SAD", () => {
    const g = gen();
    expect(doc(g, "ADR.md")).toBeUndefined();
    expect(doc(g, "SAD.md")).toContain("## 9. Quyết định kiến trúc (ADR)");
    expect(doc(g, "SAD.md")).toContain("_Chưa có quyết định kiến trúc nào được ghi nhận._");
  });

  it("prints accepted decisions in full and lists pending ones as gaps", () => {
    const w = workspace();
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    createDecision(w.dir, draft({ title: "Dùng Kafka cho event" }), { actor: "skill:design-options", at: AT });
    w.accept("ADR-001");
    const g = gen(w.dir);
    const sad = doc(g, "SAD.md")!;
    expect(sad).toContain("### 9.1. ADR-001 — Dùng REST cho Orders API");
    expect(sad).toContain("**Quyết định.** Expose Orders API qua REST.");
    expect(sad).toContain("| ADR-002 | Dùng Kafka cho event | Đang chờ duyệt |");
    expect(sad).toContain("- Quyết định ADR-002 (Dùng Kafka cho event) đang chờ duyệt.");
    expect(sad).not.toMatch(/\{\{\w+\}\}/);
    const adr = doc(g, "ADR.md")!;
    expect(adr).toContain("## ADR-001 — Dùng REST cho Orders API");
    expect(adr).toContain("## ADR-002 — Dùng Kafka cho event");
  });

  it("never prints a decision edited after acceptance as accepted", () => {
    const w = workspace();
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    w.accept("ADR-001");
    const file = join(w.dir, "ADR-001.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("qua REST.", "qua GraphQL."));
    const g = gen(w.dir);
    expect(doc(g, "SAD.md")).not.toContain("### 9.1. ADR-001");
    expect(doc(g, "SAD.md")).toContain("Quyết định ADR-001 không qua kiểm tra (DEC-APPROVAL).");
    expect(doc(g, "ADR.md")).toContain("**KHÔNG HỢP LỆ**");
  });

  it("marks the SAD and ADR log stale when a decision is accepted, leaving model-only views current", () => {
    const w = workspace();
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    const out = mkdtempSync(join(tmpdir(), "archi-adrout-"));
    writeDeliverables(out, gen(w.dir));
    w.accept("ADR-001");
    const report = deliverableStatus(out, readManifest(out)!, gen(w.dir));
    const state = Object.fromEntries(report.deliverables.map((d) => [d.path, d.state]));
    expect(state).toMatchObject({ "SAD.md": "stale", "ADR.md": "stale", "RTM.md": "current", "views/V01.mmd": "current" });
    expect(report.deliverables.find((d) => d.path === "ADR.md")!.changed).toEqual(["Decision:ADR-001"]);
  });

  it("is deterministic: the same decisions give byte-identical output", () => {
    const w = workspace();
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    expect(gen(w.dir).manifest).toEqual(gen(w.dir).manifest);
  });
});
