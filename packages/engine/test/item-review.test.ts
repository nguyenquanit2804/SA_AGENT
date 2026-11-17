// Per-change review (URD-06 FR-06.05): accept / reject / clarify one change; rejected changes are
// kept in the file but skipped on check and apply; clarify blocks approval.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  GovernanceError,
  applyChangeSet,
  changeSetContentHash,
  checkChangeSet,
  itemStatuses,
  loadChangeSet,
  loadModel,
  readAudit,
  reviewChangeItem,
  reviewChangeSet,
  ChangeSet,
} from "@sa-agent/engine";

const lf = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const MODEL_TEXT = lf("fixtures/models/complete.yaml");
const CS_APPROVED = lf("fixtures/changesets/cancel-order.yaml");
/** The fixture before approval: in review, no approver yet. */
const CS_IN_REVIEW = CS_APPROVED.replace("status: approved", "status: in_review").replace("approved_by: sa.lead\n", "");
const GOV = { approvers: ["sa.lead"], allow_self_approval: false };
const AT = "2026-11-14T10:00:00Z";

function workspace(csText = CS_IN_REVIEW) {
  const dir = mkdtempSync(join(tmpdir(), "archi-item-"));
  writeFileSync(join(dir, "model.yaml"), MODEL_TEXT);
  writeFileSync(join(dir, "cs.yaml"), csText);
  return { dir, model: join(dir, "model.yaml"), cs: join(dir, "cs.yaml"), audit: join(dir, "audit.jsonl") };
}
const csOf = (file: string) => ChangeSet.parse(loadChangeSet(file));
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof GovernanceError ? e.code : String(e);
  }
  return "OK";
};

describe("reviewChangeItem", () => {
  it("records a verdict per change, keeps the rejected change and audits it", () => {
    const w = workspace();
    const before = readFileSync(w.cs, "utf8");
    const r = reviewChangeItem(w.cs, { change_id: "CHG-4", verdict: "reject", actor: "sa.lead", rationale: "Chưa có bằng chứng exposed-by.", at: AT, auditFile: w.audit });
    expect(r.record.id).toBe("IREV-1");
    expect(r.previous).toBe("pending");
    const after = readFileSync(w.cs, "utf8");
    expect(after.startsWith(before.trimEnd())).toBe(true);
    const cs = csOf(w.cs);
    expect(cs.changes.map((c) => c.id)).toEqual(["CHG-1", "CHG-2", "CHG-3", "CHG-4"]);
    expect(itemStatuses(cs).map((s) => s.state)).toEqual(["pending", "pending", "pending", "reject"]);
    const audit = readAudit(w.audit);
    expect(audit.problems).toEqual([]);
    expect(audit.entries.map((e) => e.action)).toEqual(["changeset.item.reject"]);
    expect(audit.entries[0]!.details).toMatchObject({ change_id: "CHG-4", state_from: "pending", state_to: "reject" });
  });

  it("refuses AI actors, missing rationale, unknown changes and approved change sets", () => {
    const w = workspace();
    expect(code(() => reviewChangeItem(w.cs, { change_id: "CHG-1", verdict: "accept", actor: "skill:req-analyze" }))).toBe("FORBIDDEN");
    expect(code(() => reviewChangeItem(w.cs, { change_id: "CHG-1", verdict: "reject", actor: "sa.lead" }))).toBe("RATIONALE_REQUIRED");
    expect(code(() => reviewChangeItem(w.cs, { change_id: "CHG-9", verdict: "accept", actor: "sa.lead" }))).toBe("NOT_FOUND");
    const a = workspace(CS_APPROVED);
    expect(code(() => reviewChangeItem(a.cs, { change_id: "CHG-1", verdict: "accept", actor: "sa.lead" }))).toBe("INVALID_STATE");
    expect(csOf(w.cs).item_reviews).toBeUndefined();
  });

  it("blocks approval while a change awaits clarification; a later accept answers it", () => {
    const w = workspace();
    const model = loadModel(w.model);
    reviewChangeItem(w.cs, { change_id: "CHG-2", verdict: "clarify", actor: "sa.lead", rationale: "SVC-A có thật sự cung cấp CAP-B?", at: AT });
    const blocked = checkChangeSet(model, csOf(w.cs), { profile: "draft" });
    expect(blocked.passed).toBe(false);
    expect(blocked.findings.filter((f) => f.rule_id === "CHG-ITEM").map((f) => f.change_id)).toEqual(["CHG-2"]);
    expect(code(() => reviewChangeSet(w.model, w.cs, { action: "approve", actor: "sa.lead", rationale: "ok", governance: GOV, profile: "draft" }))).toBe("CHECK_FAILED");

    reviewChangeItem(w.cs, { change_id: "CHG-2", verdict: "accept", actor: "sa.lead", at: AT });
    expect(checkChangeSet(model, csOf(w.cs), { profile: "draft" }).findings.some((f) => f.rule_id === "CHG-ITEM")).toBe(false);
  });

  it("a verdict stops counting once the change it was made on is edited", () => {
    const w = workspace();
    reviewChangeItem(w.cs, { change_id: "CHG-4", verdict: "reject", actor: "sa.lead", rationale: "x", at: AT });
    const cs = csOf(w.cs);
    cs.changes[3]!.rationale = "đã sửa";
    expect(itemStatuses(cs)[3]!.state).toBe("pending");
  });

  it("approval covers reject/clarify verdicts: adding one changes the content hash", () => {
    const cs = csOf(workspace().cs);
    const h0 = changeSetContentHash(cs);
    const accepted = { ...cs, item_reviews: [{ id: "IREV-1", change_id: "CHG-1", verdict: "accept" as const, actor: "sa.lead", at: AT, change_hash: "x" }] };
    expect(changeSetContentHash(accepted)).toBe(h0);
    const w = workspace();
    reviewChangeItem(w.cs, { change_id: "CHG-4", verdict: "reject", actor: "sa.lead", rationale: "x", at: AT });
    expect(changeSetContentHash(csOf(w.cs))).not.toBe(h0);
  });

  it("refuses to approve when every change was rejected", () => {
    const w = workspace();
    for (const id of ["CHG-1", "CHG-2", "CHG-3", "CHG-4"]) reviewChangeItem(w.cs, { change_id: id, verdict: "reject", actor: "sa.lead", rationale: "không", at: AT });
    const r = checkChangeSet(loadModel(w.model), csOf(w.cs), { profile: "draft" });
    expect(r.findings.some((f) => f.rule_id === "CHG-ITEM" && !f.change_id)).toBe(true);
    expect(r.passed).toBe(false);
  });

  it("applies only the changes that were not rejected", () => {
    const w = workspace();
    reviewChangeItem(w.cs, { change_id: "CHG-4", verdict: "reject", actor: "sa.lead", rationale: "Chưa có bằng chứng exposed-by.", at: AT, auditFile: w.audit });
    const check = checkChangeSet(loadModel(w.model), csOf(w.cs), { profile: "draft" });
    expect(check.skipped).toEqual(["CHG-4"]);
    expect(check.diffs.map((d) => d.change_id)).toEqual(["CHG-1", "CHG-2", "CHG-3"]);

    reviewChangeSet(w.model, w.cs, { action: "approve", actor: "sa.lead", rationale: "Duyệt trừ CHG-4.", governance: GOV, profile: "draft", at: AT, auditFile: w.audit });
    const res = applyChangeSet(w.model, w.cs, { profile: "draft", governance: GOV, audit: { file: w.audit, actor: "sa.lead", at: AT } });
    expect(res.applied).toBe(true);
    expect(res.report.skipped).toEqual(["CHG-4"]);
    const model = readFileSync(w.model, "utf8");
    expect(model).toContain("REL-07B");
    expect(model).not.toContain("REL-08B");
    const cs = csOf(w.cs);
    expect(cs.status).toBe("applied");
    expect(cs.changes.map((c) => c.id)).toContain("CHG-4");
    expect(readAudit(w.audit).entries.at(-1)!.details).toMatchObject({ skipped: ["CHG-4"] });
  });

  it("an approved change set from before per-change review keeps its approval", () => {
    const cs = parse(CS_APPROVED);
    expect(cs.reviews.at(-1).content_hash).toBe(changeSetContentHash(ChangeSet.parse(cs)));
  });
});
