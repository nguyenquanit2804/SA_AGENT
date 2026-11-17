// Quick RE: sources → documents in one unattended run. Every document carries the "not reviewed"
// banner, failing changes are dropped with a reason, and the input model is left as it was.
// Synthetic spring-shop fixture only.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLLECTION_KEYS, QUICK_RE_BANNER, keepPassing, quickReverseEngineer, scanSources, type AiProvider, type AiRequest } from "@sa-agent/engine";

const SHOP = fileURLToPath(new URL("../../../fixtures/sources/spring-shop", import.meta.url));
const NOW = "2026-11-16T00:00:00Z";
const MODEL = { model_version: "0.2", metadata: { id: "shop", name: "Shop", lifecycle: "draft" }, entities: Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])), relationships: [] };
const fileIn = (r: AiRequest, needle: string) => r.user.split("\n").find((l) => l.startsWith("=== ") && l.includes(needle))?.slice(4).split(" ")[0];

/** A System per chunk citing its pom.xml, plus a relationship to an element that does not exist. */
const fake: AiProvider = {
  id: "fake",
  complete: async (r) => {
    const pom = fileIn(r, "pom.xml");
    if (!pom) return JSON.stringify({ open_questions: ["Không thấy manifest"] });
    const lines = r.user.split("\n");
    const start = lines.findIndex((l) => l.startsWith(`=== ${pom} `));
    const hit = lines.slice(start + 1).find((l) => l.includes("<groupId>demo.shop</groupId>"))!;
    const cite = [{ file: pom, line: Number(hit.split("|")[0]), quote: "<groupId>demo.shop</groupId>" }];
    return JSON.stringify({
      elements: [{ type: "System", name: "Shop", fields: { type: "internal", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "Cùng groupId.", evidence: cite }],
      relationships: [{ type: "contains", source: { type: "System", ref: "Shop" }, target: { type: "Application", ref: "APP-ORDER-SERVICE" }, assessment: "inference", confidence: 0.6, rationale: "x", evidence: cite }],
      open_questions: ["Shop có hệ thống ngoài nào?"],
    });
  },
};

describe("Quick RE", () => {
  it("runs to documents without AI, all stamped as unreviewed", async () => {
    const before = JSON.stringify(MODEL);
    const r = await quickReverseEngineer(MODEL, [scanSources(SHOP)], undefined, { now: NOW });
    expect(JSON.stringify(MODEL)).toBe(before);
    expect(r.runId).toBe("QRE-20261116000000");
    expect(r.changeSet!.created_by).toBe("archi:quick-re");
    expect(r.applied.length).toBeGreaterThan(0);
    expect(r.generated).toBeDefined();
    const paths = r.files.map((f) => f.path);
    expect(paths).toEqual(expect.arrayContaining(["SAD.md", "RTM.md", "model.yaml", "changeset.yaml", "QUICK-RE.md", "views/V06.mmd"]));
    for (const f of r.files.filter((x) => x.path.endsWith(".md"))) expect(f.content).toContain(QUICK_RE_BANNER);
    expect(r.files.find((f) => f.path === "views/V06.mmd")!.content).toMatch(/^%% Quick RE/);
    // The generated model really contains the kept changes.
    const ents = (r.model as { entities: Record<string, unknown[]> }).entities;
    expect(ents.data_entities!.length).toBeGreaterThan(0);
  });

  it("adds AI findings and reports coverage and questions", async () => {
    const r = await quickReverseEngineer(MODEL, [scanSources(SHOP)], fake, { now: NOW, maxChars: 4000 });
    expect(r.ai?.coverage.chunks.every((c) => c.ok)).toBe(true);
    expect(r.changeSet!.created_by).toBe("ai:fake");
    const systems = (r.model as { entities: Record<string, { name: string }[]> }).entities.systems!;
    expect(systems.map((s) => s.name)).toContain("Shop");
    const report = r.files.find((f) => f.path === "QUICK-RE.md")!.content;
    expect(report).toContain("Shop có hệ thống ngoài nào?");
    expect(report).toContain("Mức độ đọc nguồn của AI");
    // Kept + dropped account for every proposed change.
    expect(r.applied.length + r.dropped.length).toBe(r.changeSet!.changes.length);
  });

  it("drops a change that fails the checks and says why", async () => {
    const r0 = await quickReverseEngineer(MODEL, [scanSources(SHOP)], undefined, { now: NOW });
    const cs = structuredClone(r0.changeSet!);
    const good = cs.changes.length;
    // An extra change with no evidence and a dangling relationship: CHG-NO-EVIDENCE must drop it.
    cs.changes.push({ id: "CHG-BAD", target: { type: "Relationship", id: "REL-BAD" }, operation: "create", after: { id: "REL-BAD", type: "contains", source: { type: "System", id: "SYS-NONE" }, target: { type: "Application", id: "APP-NONE" } }, assertion_ids: [], evidence_ids: [], rationale: "thử" });
    const { after, dropped } = keepPassing(MODEL, cs, { ...cs.evidence!, artifacts: cs.evidence!.artifacts ?? [], fragments: cs.evidence!.fragments ?? [], assertions: cs.evidence!.assertions ?? [] } as never);
    const d = dropped.find((x) => x.change_id === "CHG-BAD");
    expect(d).toBeDefined();
    expect(d!.reasons.join(" ")).toMatch(/CHG-NO-EVIDENCE/);
    expect(dropped.length).toBe(1);
    expect((after as { relationships: { id: string }[] }).relationships.some((r) => r.id === "REL-BAD")).toBe(false);
    expect(good).toBeGreaterThan(0);
  });
});
