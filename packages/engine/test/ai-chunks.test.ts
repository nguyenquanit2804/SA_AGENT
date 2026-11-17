// Chunked AI discovery: priority order, every readable file in exactly one chunk, parallel calls,
// merge across chunks, and deterministic + AI in one change set. Synthetic spring-shop fixture.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLLECTION_KEYS, checkChangeSet, discoverWithAi, planAiPrompts, runAiDiscovery, scanSources, type AiProvider, type AiRequest } from "@sa-agent/engine";

const SHOP = fileURLToPath(new URL("../../../fixtures/sources/spring-shop", import.meta.url));
const NOW = "2026-11-15T00:00:00Z";
const MODEL = { model_version: "0.2", metadata: { id: "shop", name: "Shop", lifecycle: "draft" }, entities: Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])), relationships: [] };
const fileIn = (r: AiRequest, needle: string) => r.user.split("\n").find((l) => l.startsWith("=== ") && l.includes(needle))?.slice(4).split(" ")[0];

/** Answers each chunk with a System for the module it sees, citing that chunk's pom.xml. */
function fake(calls: AiRequest[]): AiProvider {
  return {
    id: "fake",
    complete: async (r) => {
      calls.push(r);
      const pom = fileIn(r, "pom.xml");
      if (!pom) return JSON.stringify({ open_questions: ["Không thấy manifest"] });
      // Line number of the groupId as numbered in this prompt (differs between the two poms).
      const lines = r.user.split("\n");
      const start = lines.findIndex((l) => l.startsWith(`=== ${pom} `));
      const hit = lines.slice(start + 1).find((l) => l.includes("<groupId>demo.shop</groupId>"))!;
      const line = Number(hit.split("|")[0]);
      const cite = [{ file: pom, line, quote: "<groupId>demo.shop</groupId>" }];
      return JSON.stringify({
        elements: [{ type: "System", name: "Shop", fields: { type: "internal", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "Các service cùng groupId.", evidence: cite }],
        relationships: [{ type: "contains", source: { type: "System", ref: "Shop" }, target: { type: "Application", ref: "APP-ORDER-SERVICE" }, assessment: "inference", confidence: 0.6, rationale: "x", evidence: cite }],
        open_questions: ["Shop có hệ thống ngoài nào?"],
      });
    },
  };
}

describe("AI chunk plan", () => {
  const scans = [scanSources(SHOP)];

  it("puts every readable file in exactly one chunk, manifests first", () => {
    const plan = planAiPrompts(MODEL, scans, { maxChars: 1500 });
    expect(plan.chunks.length).toBeGreaterThan(1);
    const all = plan.chunks.flatMap((c) => c.files);
    expect(new Set(all).size).toBe(all.length);
    const readable = scans[0]!.files.filter((f) => f.included && !f.blocked && f.text !== undefined).length;
    expect(all.length + plan.skipped.length).toBe(readable);
    for (const c of plan.chunks) if (c.files.some((f) => f.endsWith("pom.xml"))) expect(c.files[0]).toMatch(/pom\.xml$/);
    expect(plan.chunks.every((c) => c.chars <= 1500)).toBe(true);
  });

  it("reports files over the per-call limit instead of dropping them silently", () => {
    const plan = planAiPrompts(MODEL, scans, { maxChars: 200 });
    expect(plan.skipped.length).toBeGreaterThan(0);
    expect(plan.skipped[0]!.reason).toContain("quá giới hạn");
  });

  it("runs chunks in parallel and merges duplicates across chunks", async () => {
    const calls: AiRequest[] = [];
    const r = await runAiDiscovery(MODEL, scans, fake(calls), { now: NOW, maxChars: 4000, concurrency: 2 });
    expect(calls.length).toBe(r.coverage.chunks.length);
    expect(r.coverage.chunks.every((c) => c.ok)).toBe(true);
    const systems = r.changeSet!.changes.filter((c) => c.target.type === "System");
    expect(systems.map((c) => c.target.id)).toEqual(["SYS-SHOP"]);
    expect(r.questions.filter((q) => q === "Shop có hệ thống ngoài nào?")).toHaveLength(1);
  });

  it("combines deterministic findings and AI proposals in one change set", async () => {
    const calls: AiRequest[] = [];
    const c = await discoverWithAi(MODEL, scans, fake(calls), { now: NOW, changeSetId: "CS-1" });
    expect(calls[0]!.user).toContain("APP-ORDER-SERVICE");
    const ids = c.changeSet!.changes.map((x) => x.target.id);
    expect(ids).toContain("APP-ORDER-SERVICE");
    expect(ids).toContain("SYS-SHOP");
    expect(new Set(c.changeSet!.changes.map((x) => x.id)).size).toBe(ids.length);
    const rel = c.changeSet!.changes.find((x) => x.target.type === "Relationship" && (x.after as any).type === "contains")!;
    expect((rel.after as any).target.id).toBe("APP-ORDER-SERVICE");
    const report = checkChangeSet(MODEL, c.changeSet, { profile: "draft" });
    expect(report.findings.filter((f) => f.severity === "ERROR")).toEqual([]);
  });
});
