// AI-assisted discovery: the provider only suggests; grounding, schema checks and IDs are
// deterministic, and the result is an ordinary proposed change set that checkChangeSet accepts.
// Uses the synthetic shop-api fixture, never NAPAS data.
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  AiResponseError,
  COLLECTION_KEYS,
  buildAiPrompt,
  checkChangeSet,
  groundAiProposal,
  parseAiProposal,
  replayProvider,
  runAiDiscovery,
  scanSources,
} from "@sa-agent/engine";

const SHOP = fileURLToPath(new URL("../../../fixtures/sources/shop-api", import.meta.url));
const NOW = "2026-11-14T00:00:00Z";
const MODEL = {
  model_version: "0.2",
  metadata: { id: "shop", name: "Shop", lifecycle: "draft" },
  entities: { ...Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])), systems: [{ id: "SYS-SHOP", name: "Shop", type: "internal", category: "business", status: "active" }] },
  relationships: [],
};

const PAY = "root#0:src/clients/payments.js";
const cite = (quote: string, line = 3, file = PAY) => ({ file, line, quote });

const answer = {
  elements: [
    {
      type: "System",
      name: "Payments Partner",
      fields: { type: "external", category: "business", status: "active" },
      assessment: "inference",
      confidence: 0.7,
      rationale: "Client gọi URL payments.shop-partner.test.",
      evidence: [cite('const PAYMENTS_URL = "https://payments.shop-partner.test/v1";')],
    },
    // Quote not in the file: dropped.
    { type: "System", name: "Ledger", fields: { type: "external", category: "business", status: "active" }, assessment: "inference", confidence: 0.9, rationale: "x", evidence: [cite("ledger.shop-partner.test is called")] },
    // Fails the System schema (bad category): dropped.
    { type: "System", name: "Refunds", fields: { type: "external", category: "money", status: "active" }, assessment: "assumption", confidence: 0.4, rationale: "x", evidence: [cite("axios.post(`${PAYMENTS_URL}/refunds`", 5)] },
    // Already in the model: listed as existing, not proposed.
    { type: "System", name: "shop", fields: { type: "internal", category: "business", status: "active" }, assessment: "inference", confidence: 0.9, rationale: "x", evidence: [cite("const axios = require", 1)] },
  ],
  relationships: [
    { type: "calls", source: { type: "System", ref: "SYS-SHOP" }, target: { type: "System", ref: "Payments Partner" }, assessment: "inference", confidence: 0.6, rationale: "Shop gọi API hoàn tiền.", evidence: [cite("axios.post(`${PAYMENTS_URL}/refunds`", 5)] },
    { type: "calls", source: { type: "System", ref: "SYS-SHOP" }, target: { type: "System", ref: "Ledger" }, assessment: "inference", confidence: 0.6, rationale: "x", evidence: [cite("axios.post(`${PAYMENTS_URL}/refunds`", 5)] },
  ],
  open_questions: ["Payments Partner có phải hệ thống thanh toán của ngân hàng không?"],
};

describe("AI discovery", () => {
  it("builds a prompt without blocked files or secret lines", () => {
    const dir = join(mkdtempSync(join(tmpdir(), "archi-ai-")), "shop-api");
    cpSync(SHOP, dir, { recursive: true });
    writeFileSync(join(dir, ".env"), "DB_PASSWORD=not-a-real-one\n");
    writeFileSync(join(dir, "config/local.properties"), "db.password=s3cr3t-value\n");
    const p = buildAiPrompt(MODEL, [scanSources(dir)]);
    expect(p.files).toContain(PAY);
    expect(p.request.user).toContain("SYS-SHOP");
    expect(p.request.user).not.toContain("s3cr3t-value");
    expect(p.request.user).not.toContain("not-a-real-one");
    expect(buildAiPrompt(MODEL, [scanSources(dir)], { maxChars: 10 }).truncated.length).toBeGreaterThan(0);
  });

  it("keeps only grounded, schema-valid suggestions and yields a change set that passes the check", async () => {
    const scans = [scanSources(SHOP)];
    const r = await runAiDiscovery(MODEL, scans, replayProvider("```json\n" + JSON.stringify(answer) + "\n```", "test"), { now: NOW, changeSetId: "CS-AI-1" });
    const cs = r.changeSet!;
    expect(cs).toMatchObject({ id: "CS-AI-1", status: "proposed", created_by: "ai:test" });
    expect(cs.changes.map((c) => c.target)).toEqual([
      { type: "System", id: "SYS-PAYMENTS-PARTNER" },
      { type: "Relationship", id: "REL-SYS-SHOP-CALLS-SYS-PAYMENTS-PARTNER" },
    ]);
    expect(r.existing).toEqual([{ target: { type: "System", id: "SYS-SHOP" }, name: "shop" }]);
    expect(r.dropped.map((d) => d.item)).toEqual([
      'elements[1] System "Ledger"',
      'elements[2] System "Refunds"',
      "relationships[1] SYS-SHOP -calls-> Ledger",
    ]);
    const assertions = cs.evidence!.assertions;
    expect(assertions.every((a) => a.assessment !== "fact")).toBe(true);
    expect(assertions.find((a) => a.predicate === "open-question")).toMatchObject({ assessment: "unknown", evidence_ids: [] });
    expect(cs.evidence!.fragments[0]).toMatchObject({ locator: { type: "code_location", value: "src/clients/payments.js:3" } });

    const report = checkChangeSet(MODEL, cs, { profile: "draft" });
    expect(report.findings.filter((f) => f.severity === "ERROR")).toEqual([]);
    expect(report.findings.some((f) => f.rule_id === "CHG-ASSERTION")).toBe(true);
  });

  it("refuses citations to files that were not sent, and unusable answers", () => {
    const scans = [scanSources(SHOP)];
    const only = { ...answer, elements: [answer.elements[0]!], relationships: [] };
    const r = groundAiProposal(MODEL, scans, parseAiProposal(JSON.stringify(only)), "test", { now: NOW, promptFiles: ["root#0:openapi.yaml"] });
    expect(r.changeSet).toBeUndefined();
    expect(r.dropped[0]!.reason).toContain("không có trong prompt");

    expect(() => parseAiProposal("Đây là kết quả")).toThrow(AiResponseError);
    // Agent CLIs may print prose around the JSON; the object is still found.
    const wrapped = `/render.py có hàm {render}.\nKết quả:\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\`\nXong.`;
    expect(parseAiProposal(wrapped)).toEqual(parseAiProposal(JSON.stringify(answer)));
    expect(parseAiProposal(`Kết quả: ${JSON.stringify(answer)} hết.`)).toEqual(parseAiProposal(JSON.stringify(answer)));
    expect(() => parseAiProposal(JSON.stringify({ elements: [{ ...answer.elements[0], assessment: "fact" }] }))).toThrow(AiResponseError);
    expect(() => parseAiProposal(JSON.stringify({ elements: [{ ...answer.elements[0], evidence: [] }] }))).toThrow(AiResponseError);
  });

  it("is reproducible for the same answer", () => {
    const scans = [scanSources(SHOP)];
    const p = parseAiProposal(JSON.stringify(answer));
    const a = groundAiProposal(MODEL, scans, p, "test", { now: NOW, changeSetId: "X" });
    const b = groundAiProposal(MODEL, scans, p, "test", { now: NOW, changeSetId: "X" });
    expect(a).toEqual(b);
  });
});
