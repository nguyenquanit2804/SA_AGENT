// Change sets: dry-run rules (CHG-*), and in-place application to copies of the complete fixture.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { applyChangeSet, changeSetContentHash, checkChangeSet, formatChangeReport, loadEvidence, loadModel, validateModel } from "@sa-agent/engine";

const path = (p: string) => new URL(`../../../${p}`, import.meta.url);
// Line endings depend on the checkout (core.autocrlf); the splicing tests compare with LF text.
const lf = (p: string) => readFileSync(path(p), "utf8").replace(/\r\n/g, "\n");
const MODEL_TEXT = lf("fixtures/models/complete.yaml");
const CS_TEXT = lf("fixtures/changesets/cancel-order.yaml");
const MODEL = parse(MODEL_TEXT);
const CS = parse(CS_TEXT);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;

const IF_A = { id: "IF-A", name: "Orders API", type: "rest", version: "v1" };
const ifEvidence = (): M => ({
  artifacts: [{ id: "SA-9", project_id: "fixture-complete", name: "Orders API v1.1", source_type: "api_specification", ingested_at: "2026-10-28T10:00:00Z" }],
  fragments: [{ id: "EV-9", artifact_id: "SA-9", locator: { type: "json_path", value: "$.info.version" }, excerpt: "v1.1" }],
  assertions: [],
});
/** Re-binds the fixture's approval to the edited content, as a fresh `archi change approve` would. */
function restamp(cs: M): M {
  for (const r of cs.reviews ?? []) r.content_hash = changeSetContentHash(cs);
  return cs;
}
/** A one-change set against IF-A, evidence attached. */
function single(change: M): M {
  return restamp({
    ...structuredClone(CS),
    changes: [{ id: "CHG-1", target: { type: "Interface", id: "IF-A" }, evidence_ids: ["EV-9"], assertion_ids: [], rationale: "test", ...change }],
    evidence: ifEvidence(),
  });
}

/** Re-binds the fixture's approval to edited content, as a fresh approval would. */
function reapprove(cs: M): M {
  cs.reviews.at(-1).content_hash = changeSetContentHash(cs);
  return cs;
}
const check = (cs: M, opts: M = {}) => checkChangeSet(MODEL, cs, opts);
const rules = (r: { findings: { rule_id: string; severity: string }[] }) => r.findings.map((f) => `${f.severity} ${f.rule_id}`);

describe("checkChangeSet", () => {
  it("passes the fixture with one inference warning, and reports diffs, evidence and deliverables", () => {
    const r = check(CS, { forApply: true });
    expect(r.passed).toBe(true);
    expect(r.base.matches).toBe(true);
    expect(rules(r)).toEqual(["WARNING CHG-ASSERTION"]);
    expect(r.findings[0].change_id).toBe("CHG-2");
    expect(r.diffs.map((d) => `${d.operation} ${d.target.id}`)).toEqual(["create CAP-B", "create REL-07B", "create IF-B", "create REL-08B"]);
    expect(r.new_evidence).toEqual({ artifacts: ["SA-1"], fragments: ["EV-1", "EV-2"], assertions: ["AS-1", "AS-2", "AS-3", "AS-4"] });
    expect(r.introduced).toEqual([]);
    expect(r.deliverables.length).toBeGreaterThan(0);
    expect(r.deliverables.every((d) => d.state === "changed")).toBe(true);
    expect(validateModel(r.after, { profile: "approved" }).passed).toBe(true);
    expect(formatChangeReport(r)).toContain("KẾT QUẢ: áp dụng được.");
  });

  it("does not modify its inputs", () => {
    const m = structuredClone(MODEL);
    const cs = structuredClone(CS);
    checkChangeSet(m, cs);
    expect(m).toEqual(MODEL);
    expect(cs).toEqual(CS);
  });

  const mutations: [string, (cs: M) => void, string, boolean?][] = [
    ["schema: no changes", (cs) => (cs.changes = []), "ERROR CHG-SCHEMA"],
    ["another project", (cs) => (cs.project_id = "other"), "ERROR CHG-PROJECT"],
    ["already applied", (cs) => (cs.status = "applied"), "ERROR CHG-STATUS"],
    ["rejected", (cs) => (cs.status = "rejected"), "ERROR CHG-STATUS"],
    ["approved model, unapproved change set", (cs) => (cs.status = "in_review"), "ERROR CHG-APPROVAL"],
    ["approved without approver", (cs) => delete cs.approved_by, "ERROR CHG-APPROVAL"],
    ["stale base", (cs) => (cs.base_version = "0".repeat(64)), "WARNING CHG-BASE", true],
    ["fragment without artifact", (cs) => (cs.evidence.fragments[0].artifact_id = "SA-404"), "ERROR CHG-EVIDENCE"],
    ["assertion with unknown evidence", (cs) => (cs.evidence.assertions[0].evidence_ids = ["EV-404"]), "ERROR CHG-EVIDENCE"],
    ["fact without evidence", (cs) => (cs.evidence.assertions[0].evidence_ids = []), "ERROR CHG-EVIDENCE"],
    ["duplicate evidence id", (cs) => cs.evidence.fragments.push(cs.evidence.fragments[0]), "ERROR CHG-EVIDENCE"],
    ["change cites unknown assertion", (cs) => (cs.changes[0].assertion_ids = ["AS-404"]), "ERROR CHG-EVIDENCE"],
    ["duplicate change id", (cs) => (cs.changes[1].id = "CHG-1"), "ERROR CHG-DUP"],
    ["same target twice", (cs) => cs.changes.push({ ...cs.changes[0], id: "CHG-9" }), "ERROR CHG-DUP"],
    ["no evidence at all", (cs) => Object.assign(cs.changes[0], { assertion_ids: [], evidence_ids: [] }), "ERROR CHG-NO-EVIDENCE"],
    ["rejected assertion", (cs) => (cs.evidence.assertions[0].status = "rejected"), "ERROR CHG-ASSERTION"],
    ["only unknown assertions", (cs) => (cs.evidence.assertions[0].assessment = "unknown"), "ERROR CHG-ASSERTION"],
    ["assertion about another element", (cs) => (cs.changes[0].assertion_ids = ["AS-3"]), "WARNING CHG-ASSERTION", true],
    ["create existing element", (cs) => Object.assign(cs.changes[0], { target: { type: "ServiceCapability", id: "CAP-A" }, after: { id: "CAP-A", name: "x" } }), "ERROR CHG-TARGET"],
    ["after.id differs from target", (cs) => (cs.changes[0].after.id = "CAP-C"), "ERROR CHG-SHAPE"],
    ["create with before", (cs) => (cs.changes[0].before = { id: "CAP-B" }), "ERROR CHG-SHAPE"],
  ];
  it.each(mutations)("%s → %s", (_, mutate, rule, passes = false) => {
    const cs = structuredClone(CS);
    mutate(cs);
    const r = check(restamp(cs), { forApply: true });
    expect(rules(r)).toContain(rule);
    expect(r.passed).toBe(passes);
  });

  it.each([
    ["edited after approval", (cs: M) => (cs.changes[0].rationale = "sửa sau khi duyệt"), "đã bị sửa sau khi duyệt"],
    ["approved by an AI actor", (cs: M) => (cs.approved_by = "skill:req-analyze"), "không được duyệt"],
    ["no approve record", (cs: M) => (cs.reviews = cs.reviews.filter((r: M) => r.action !== "approve")), "Không có bản ghi duyệt"],
  ])("approval: %s → CHG-APPROVAL", (_, mutate, text) => {
    const cs = structuredClone(CS);
    mutate(cs);
    const r = check(cs, { forApply: true });
    expect(r.findings.find((f) => f.rule_id === "CHG-APPROVAL")?.message).toContain(text);
    expect(r.passed).toBe(false);
  });

  it("requires the approver to be listed in governance when given", () => {
    expect(rules(check(CS, { forApply: true, governance: { approvers: ["someone.else"], allow_self_approval: false } }))).toContain("ERROR CHG-APPROVAL");
    expect(check(CS, { forApply: true, governance: { approvers: ["sa.lead"], allow_self_approval: false } }).passed).toBe(true);
  });

  it("checks approval only when applying", () => {
    expect(rules(check({ ...CS, status: "draft" }))).not.toContain("ERROR CHG-APPROVAL");
  });

  it("reports validation findings the change introduces", () => {
    const cs = structuredClone(CS);
    cs.changes[1].after.target.id = "CAP-404";
    cs.changes[1].target.id = cs.changes[1].after.id;
    const r = check(cs);
    expect(r.passed).toBe(false);
    expect(r.introduced.map((f) => f.rule_id)).toContain("MOD-REF-001");
  });

  it("updates with a matching before, and diffs only the changed fields", () => {
    const r = check(single({ operation: "update", before: IF_A, after: { ...IF_A, version: "v1.1" } }));
    expect(rules(r)).toEqual([]);
    expect(r.passed).toBe(true);
    expect(r.diffs[0].fields).toEqual([{ field: "version", before: "v1", after: "v1.1" }]);
  });

  it.each([
    ["stale before", { operation: "update", before: { ...IF_A, version: "v0" }, after: { ...IF_A, version: "v1.1" } }, "ERROR CHG-CONFLICT"],
    ["update without before", { operation: "update", after: { ...IF_A, version: "v1.1" } }, "ERROR CHG-SHAPE"],
    ["update missing element", { operation: "update", target: { type: "Interface", id: "IF-Z" }, before: IF_A, after: { ...IF_A, id: "IF-Z" } }, "ERROR CHG-TARGET"],
    ["delete with after", { operation: "delete", before: IF_A, after: IF_A }, "ERROR CHG-SHAPE"],
  ])("%s → %s", (_, change, rule) => {
    expect(rules(check(single(change)))).toContain(rule);
  });

  it("deletes with a matching before; dangling references show up as introduced findings", () => {
    const r = check(single({ operation: "delete", before: IF_A }));
    expect(rules(r)).toEqual([]);
    expect(r.after.entities.interfaces).toEqual([]);
    expect(r.introduced.length).toBeGreaterThan(0);
    expect(r.passed).toBe(false);
  });

  it("never overwrites stored evidence, and does not re-add identical records", () => {
    const store = structuredClone({ artifacts: CS.evidence.artifacts, fragments: [], assertions: [] });
    expect(check(CS, { store }).new_evidence.artifacts).toEqual([]);
    store.artifacts[0].name = "Something else";
    const r = check(CS, { store });
    expect(rules(r)).toContain("ERROR CHG-EVIDENCE");
    expect(r.passed).toBe(false);
  });
});

/** Asserts every line of `orig` survives in order in `next`; returns the lines `next` adds. */
function linesKept(orig: string, next: string): string[] {
  const a = orig.split("\n");
  const added: string[] = [];
  let i = 0;
  for (const line of next.split("\n")) {
    if (i < a.length && line === a[i]) i++;
    else added.push(line);
  }
  expect(i).toBe(a.length);
  return added;
}

function workspace(): { dir: string; model: string; cs: string } {
  const dir = mkdtempSync(join(tmpdir(), "archi-change-"));
  writeFileSync(join(dir, "model.yaml"), MODEL_TEXT);
  writeFileSync(join(dir, "cs.yaml"), CS_TEXT);
  return { dir, model: join(dir, "model.yaml"), cs: join(dir, "cs.yaml") };
}

describe("applyChangeSet", () => {
  it("adds only the new lines, stores the evidence and marks the change set applied", () => {
    const w = workspace();
    const { report, applied, written } = applyChangeSet(w.model, w.cs);
    expect(applied).toBe(true);
    expect(written).toHaveLength(5);

    const added = linesKept(MODEL_TEXT, readFileSync(w.model, "utf8"));
    expect(added).toEqual([
      "    - { id: CAP-B, name: Cancel order }",
      "    - { id: IF-B, name: Orders API, type: rest, version: v2, protocol: HTTPS, contract: fixtures/sources/orders-openapi.yaml }",
      "  - id: REL-07B",
      "    type: provides",
      "    source: { type: Service, id: SVC-A }",
      "    target: { type: ServiceCapability, id: CAP-B }",
      "  - id: REL-08B",
      "    type: exposed-by",
      "    source: { type: ServiceCapability, id: CAP-B }",
      "    target: { type: Interface, id: IF-B }",
    ]);
    expect(validateModel(loadModel(w.model), { profile: "approved" }).passed).toBe(true);

    const { store, findings } = loadEvidence(join(w.dir, "evidence"));
    expect(findings).toEqual([]);
    expect(store.assertions.map((a) => a.id)).toEqual(["AS-1", "AS-2", "AS-3", "AS-4"]);
    expect(readFileSync(join(w.dir, "evidence", "assertions.yaml"), "utf8")).toContain("  evidence_ids: [EV-2]\n");

    const cs = readFileSync(w.cs, "utf8");
    expect(linesKept(CS_TEXT.replace("status: approved", "status: applied"), cs)).toEqual([`applied_version: ${report.result_fingerprint}`]);

    const again = applyChangeSet(w.model, w.cs);
    expect(again.applied).toBe(false);
    expect(rules(again.report)).toContain("ERROR CHG-STATUS");
  });

  it("writes nothing when the report fails", () => {
    const w = workspace();
    writeFileSync(w.cs, CS_TEXT.replace("status: approved", "status: in_review"));
    const r = applyChangeSet(w.model, w.cs);
    expect(r.applied).toBe(false);
    expect(r.written).toEqual([]);
    expect(readFileSync(w.model, "utf8")).toBe(MODEL_TEXT);
    expect(existsSync(join(w.dir, "evidence"))).toBe(false);
  });

  it("updates and deletes in place, keeping comments and other records byte-identical", () => {
    const w = workspace();
    const text = MODEL_TEXT.replace("    - { id: IF-A,", "    # from the v1 contract\n    - { id: IF-A,").replace(
      "    - { id: DS-A, name: Order DB, type: relational }",
      "    - { id: DS-A, name: Order DB, type: relational }  # primary store",
    );
    writeFileSync(w.model, text);
    const cs: M = single({ operation: "update", before: IF_A, after: { ...IF_A, version: "v1.1" } });
    const ds = { id: "DS-A", name: "Order DB", type: "relational" };
    cs.changes.push({ id: "CHG-2", target: { type: "DataStore", id: "DS-A" }, operation: "update", before: ds, after: { ...ds, name: "Orders DB" }, evidence_ids: ["EV-9"], assertion_ids: [], rationale: "test" });
    const rel = (id: string) => MODEL.relationships.find((r: M) => r.id === id);
    const rel23 = rel("REL-23");
    const after23 = { ...rel23, attributes: { ...rel23.attributes, relation_name: "part-of" } };
    cs.changes.push({ id: "CHG-3", target: { type: "Relationship", id: "REL-23" }, operation: "update", before: rel23, after: after23, evidence_ids: ["EV-9"], assertion_ids: [], rationale: "test" });
    cs.changes.push({ id: "CHG-4", target: { type: "Relationship", id: "REL-06" }, operation: "delete", before: rel("REL-06"), evidence_ids: ["EV-9"], assertion_ids: [], rationale: "test" });
    writeFileSync(w.cs, stringify(reapprove(cs)));

    const r = applyChangeSet(w.model, w.cs);
    expect([...rules(r.report), ...r.report.introduced.map((x) => x.rule_id)]).toEqual([]);
    expect(r.applied).toBe(true);
    const out = readFileSync(w.model, "utf8");
    expect(out).toBe(
      text
        .replace("type: rest, version: v1 }", "type: rest, version: v1.1 }")
        .replace("{ id: DS-A, name: Order DB,", "{ id: DS-A, name: Orders DB,")
        .replace("relation_name: belongs-to }", "relation_name: part-of }")
        .replace(/  - \{ id: REL-06, .*\n/, ""),
    );
  });

  it("edits a directory model: collection files and relationships.yaml", () => {
    const w = workspace();
    const dir = join(w.dir, "model");
    mkdirSync(join(dir, "entities"), { recursive: true });
    const { relationships, entities, ...head } = structuredClone(MODEL);
    const { interfaces, service_capabilities: _, ...rest } = entities;
    const root = stringify({ ...head, entities: rest });
    writeFileSync(join(dir, "model.yaml"), root);
    writeFileSync(join(dir, "entities", "interfaces.yaml"), "# interfaces\n" + stringify(interfaces));
    writeFileSync(join(dir, "entities", "service_capabilities.yaml"), "- { id: CAP-A, name: Place order }\n");
    writeFileSync(join(dir, "relationships.yaml"), stringify(relationships));

    const r = applyChangeSet(dir, w.cs);
    expect(r.applied).toBe(true);
    expect(r.report.base.matches).toBe(true);
    expect(readFileSync(join(dir, "model.yaml"), "utf8")).toBe(root);
    expect(readFileSync(join(dir, "entities", "service_capabilities.yaml"), "utf8")).toBe(
      "- { id: CAP-A, name: Place order }\n- { id: CAP-B, name: Cancel order }\n",
    );
    expect(readFileSync(join(dir, "entities", "interfaces.yaml"), "utf8")).toMatch(/^# interfaces\n- id: IF-A\n[\s\S]*- id: IF-B\n/);
    expect(parse(readFileSync(join(dir, "relationships.yaml"), "utf8")).map((x: M) => x.id).slice(-2)).toEqual(["REL-07B", "REL-08B"]);
    expect(existsSync(join(w.dir, "evidence", "fragments.yaml"))).toBe(true);
  });

  it("restores every file when writing fails part-way", () => {
    const w = workspace();
    writeFileSync(join(w.dir, "blocker"), "not a directory");
    expect(() => applyChangeSet(w.model, w.cs, { evidenceDir: join(w.dir, "blocker", "evidence") })).toThrow();
    expect(readFileSync(w.model, "utf8")).toBe(MODEL_TEXT);
    expect(readFileSync(w.cs, "utf8")).toBe(CS_TEXT);
  });
});
