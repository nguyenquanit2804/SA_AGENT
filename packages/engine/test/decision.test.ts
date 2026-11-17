// Decision records: propose, accept/reject by approvers only, supersede, and tamper detection.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  GovernanceError,
  checkDecisions,
  createDecision,
  decideDecision,
  loadDecisions,
  modelElementIds,
  publishBaseline,
  readAudit,
} from "@sa-agent/engine";
import { fileURLToPath } from "node:url";

const MODEL = parse(readFileSync(new URL("../../../fixtures/models/complete.yaml", import.meta.url), "utf8"));
const ELEMENTS = modelElementIds(MODEL);
const GOV = { approvers: ["sa.lead"], allow_self_approval: false };
const AT = "2026-11-14T09:00:00Z";

function setup() {
  const root = mkdtempSync(join(tmpdir(), "archi-dec-"));
  return { dir: join(root, "decisions"), audit: join(root, "audit.jsonl") };
}

const draft = (over: Record<string, unknown> = {}) => ({
  title: "Dùng REST cho Orders API",
  context: "Cần một giao diện đồng bộ cho đơn hàng.",
  decision: "Expose Orders API qua REST.",
  rationale: ["Đội đã quen REST."],
  consequences: ["Cần versioning theo URL."],
  affected_elements: ["SVC-A"],
  ...over,
});

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof GovernanceError) return e.code;
    throw e;
  }
  return "OK";
};

describe("decision records", () => {
  it("numbers new decisions, refuses duplicates and records the proposal in the audit log", () => {
    const w = setup();
    const a = createDecision(w.dir, draft(), { actor: "skill:design-options", at: AT, auditFile: w.audit });
    expect(a.decision).toMatchObject({ id: "ADR-001", status: "proposed", created_by: "skill:design-options" });
    expect(createDecision(w.dir, draft(), { actor: "sa.a", at: AT }).decision.id).toBe("ADR-002");
    expect(codeOf(() => createDecision(w.dir, draft({ id: "ADR-001" }), { actor: "sa.a" }))).toBe("INVALID_STATE");
    expect(codeOf(() => createDecision(w.dir, draft({ title: "" }), { actor: "sa.a" }))).toBe("CHECK_FAILED");
    expect(readAudit(w.audit).entries.map((e) => e.action)).toEqual(["decision.propose"]);
  });

  it("lets only a human approver accept, with a rationale, and not their own proposal", () => {
    const w = setup();
    createDecision(w.dir, draft(), { actor: "sa.lead", at: AT });
    const base = { action: "accept" as const, governance: GOV, elementIds: ELEMENTS, at: AT };
    expect(codeOf(() => decideDecision(w.dir, "ADR-001", { ...base, actor: "ai:bot", rationale: "x" }))).toBe("FORBIDDEN");
    expect(codeOf(() => decideDecision(w.dir, "ADR-001", { ...base, actor: "sa.other", rationale: "x" }))).toBe("FORBIDDEN");
    expect(codeOf(() => decideDecision(w.dir, "ADR-001", { ...base, actor: "sa.lead", rationale: "x" }))).toBe("FORBIDDEN");
    expect(codeOf(() => decideDecision(w.dir, "ADR-001", { ...base, actor: "sa.lead", governance: undefined, rationale: "x" }))).toBe("NO_GOVERNANCE");
    expect(codeOf(() => decideDecision(w.dir, "ADR-404", { ...base, actor: "sa.lead", rationale: "x" }))).toBe("NOT_FOUND");

    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    expect(codeOf(() => decideDecision(w.dir, "ADR-002", { ...base, actor: "sa.lead" }))).toBe("RATIONALE_REQUIRED");
    const r = decideDecision(w.dir, "ADR-002", { ...base, actor: "sa.lead", rationale: "Đã thống nhất", auditFile: w.audit });
    expect(r.decision).toMatchObject({ status: "accepted", decision_maker: "sa.lead", date: "2026-11-14" });
    expect(codeOf(() => decideDecision(w.dir, "ADR-002", { ...base, actor: "sa.lead", rationale: "lại" }))).toBe("INVALID_STATE");
    expect(checkDecisions(loadDecisions(w.dir), ELEMENTS).filter((f) => f.severity === "ERROR")).toEqual([]);
  });

  it("refuses to accept a decision that names elements the model lacks", () => {
    const w = setup();
    createDecision(w.dir, draft({ affected_elements: ["NOPE-1"] }), { actor: "sa.a", at: AT });
    expect(checkDecisions(loadDecisions(w.dir), ELEMENTS)).toEqual([expect.objectContaining({ rule_id: "DEC-REF", severity: "WARNING" })]);
    expect(codeOf(() => decideDecision(w.dir, "ADR-001", { action: "accept", actor: "sa.lead", rationale: "x", governance: GOV, elementIds: ELEMENTS }))).toBe("CHECK_FAILED");
    expect(loadDecisions(w.dir).decisions[0]!.status).toBe("proposed");
  });

  it("supersedes the old decision when the new one is accepted", () => {
    const w = setup();
    const dec = { action: "accept" as const, actor: "sa.lead", rationale: "OK", governance: GOV, at: AT, auditFile: w.audit };
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    createDecision(w.dir, draft({ title: "Dùng gRPC", supersedes: ["ADR-001"] }), { actor: "sa.a", at: AT });
    expect(codeOf(() => decideDecision(w.dir, "ADR-002", dec))).toBe("CHECK_FAILED"); // ADR-001 not accepted yet
    decideDecision(w.dir, "ADR-001", dec);
    const r = decideDecision(w.dir, "ADR-002", dec);
    expect(r.superseded).toEqual(["ADR-001"]);
    const [one, two] = loadDecisions(w.dir).decisions;
    expect(one).toMatchObject({ status: "superseded", superseded_by: "ADR-002" });
    expect(two!.status).toBe("accepted");
    expect(checkDecisions(loadDecisions(w.dir), ELEMENTS)).toEqual([]);
    expect(readAudit(w.audit).entries.map((e) => e.action)).toEqual(["decision.accept", "decision.accept", "decision.supersede"]);
    expect(readAudit(w.audit).problems).toEqual([]);
  });

  it("rejects with a rationale and reports edits made after acceptance", () => {
    const w = setup();
    const dec = { actor: "sa.lead", rationale: "Không phù hợp", governance: GOV, at: AT };
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    expect(decideDecision(w.dir, "ADR-001", { ...dec, action: "reject" }).decision.status).toBe("rejected");
    decideDecision(w.dir, "ADR-002", { ...dec, action: "accept" });
    expect(checkDecisions(loadDecisions(w.dir))).toEqual([]);

    const file = join(w.dir, "ADR-002.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("Expose Orders API qua REST.", "Expose Orders API qua GraphQL."));
    expect(checkDecisions(loadDecisions(w.dir))).toEqual([expect.objectContaining({ rule_id: "DEC-APPROVAL", decision_id: "ADR-002" })]);
  });

  it("lists accepted decisions in the baseline and refuses an invalid decision log", () => {
    const w = setup();
    const modelPath = fileURLToPath(new URL("../../../fixtures/models/complete.yaml", import.meta.url));
    const dec = { actor: "sa.lead", rationale: "OK", governance: GOV, at: AT, elementIds: ELEMENTS };
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    decideDecision(w.dir, "ADR-001", { ...dec, action: "accept" });
    decideDecision(w.dir, "ADR-002", { ...dec, action: "reject" });
    const publish = (baselinesDir: string) =>
      publishBaseline(modelPath, { baselinesDir, decisionsDir: w.dir, actor: "sa.lead", rationale: "v1", governance: GOV, at: AT });
    expect(publish(join(w.dir, "..", "b1")).record.decision_ids).toEqual(["ADR-001"]);

    const file = join(w.dir, "ADR-001.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("Expose Orders API qua REST.", "Expose qua GraphQL."));
    expect(codeOf(() => publish(join(w.dir, "..", "b2")))).toBe("CHECK_FAILED");
  });

  it("reports unreadable files and file names that do not match the ID", () => {
    const w = setup();
    createDecision(w.dir, draft(), { actor: "sa.a", at: AT });
    writeFileSync(join(w.dir, "broken.yaml"), "id: [\n");
    writeFileSync(join(w.dir, "other.yaml"), readFileSync(join(w.dir, "ADR-001.yaml"), "utf8").replace("ADR-001", "ADR-009"));
    const rules = checkDecisions(loadDecisions(w.dir)).map((f) => f.rule_id);
    expect(rules.filter((r) => r === "DEC-SCHEMA")).toHaveLength(2);
  });
});
