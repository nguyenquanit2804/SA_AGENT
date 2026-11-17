// One mutation per implemented rule, applied to a model that is otherwise clean
// under the approved profile. Each case asserts the rule fires with the severity
// that validation-rules.yaml declares for each profile.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { type Catalog, type Lifecycle, RULE_COVERAGE, loadCatalog, validateModel } from "@sa-agent/engine";

const FIXTURE = new URL("../../../fixtures/models/complete.yaml", import.meta.url);
const BASE = parse(readFileSync(FIXTURE, "utf8"));
const CATALOG = loadCatalog();
const PROFILES: Lifecycle[] = ["draft", "review", "approved"];

// The fixture is YAML of arbitrary shape; mutations poke at it loosely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;
type Case = { mutate: (m: M) => void; catalog?: Catalog };

const ent = (m: M, key: string, id: string) => m.entities[key].find((e: M) => e.id === id);
const rel = (m: M, id: string) => m.relationships.find((r: M) => r.id === id);
const drop = (m: M, id: string) => {
  m.relationships = m.relationships.filter((r: M) => r.id !== id);
};
const ref = (type: string, id: string) => ({ type, id });
const addRel = (m: M, id: string, type: string, source: object, target: object, attributes?: object) =>
  m.relationships.push({ id, type, source, target, ...(attributes ? { attributes } : {}) });
const step1 = (m: M) => ent(m, "flow_steps", "STEP-1");
/** A second Flow realizing UC-A, with one step; used by flow-spanning rules. */
const addFlowB = (m: M, role = "alternate") => {
  m.entities.flows.push({ id: "FLOW-B", name: "Alternate flow", trigger: "user" });
  m.entities.flow_steps.push({ id: "STEP-B", name: "Retry", type: "action", source: ref("Actor", "ACT-USER") });
  addRel(m, "REL-B1", "realized-by", ref("UseCase", "UC-A"), ref("Flow", "FLOW-B"), { role });
  addRel(m, "REL-B2", "contains", ref("Flow", "FLOW-B"), ref("FlowStep", "STEP-B"));
};

const CASES: Record<string, Case> = {
  "MOD-ID-001": { mutate: (m) => m.entities.applications.push({ id: "SYS-A", name: "Clash", type: "web", status: "active" }) },
  "MOD-ID-002": { mutate: (m) => (ent(m, "systems", "SYS-A").name = "") },
  "MOD-SCH-001": { mutate: (m) => (ent(m, "systems", "SYS-A").colour = "red") },
  "MOD-SCH-002": { mutate: (m) => (ent(m, "systems", "SYS-A").type = "bogus") },
  "DATA-001": { mutate: (m) => (ent(m, "data_entities", "DE-ORDER").attributes[0].role = "bogus") },
  "MOD-REF-001": { mutate: (m) => (rel(m, "REL-05").target.id = "SVC-NOPE") },
  "MOD-REL-001": {
    mutate: () => {},
    catalog: { ...CATALOG, relationships: CATALOG.relationships.filter((r) => r.type !== "uses") },
  },
  "MOD-REL-002": { mutate: (m) => (rel(m, "REL-05").type = "owns") },
  "MOD-REL-003": { mutate: (m) => m.relationships.push({ ...structuredClone(rel(m, "REL-05")), id: "REL-05-DUP" }) },
  "REL-CARD-001": { mutate: (m) => addRel(m, "REL-X", "contains", ref("System", "SYS-X"), ref("Application", "APP-A")) },
  "REL-OWN-001": { mutate: (m) => drop(m, "REL-01") },
  "REL-OWN-002": { mutate: (m) => drop(m, "REL-02") },
  "REL-OWN-003": { mutate: (m) => drop(m, "REL-03") },
  "REL-OWN-004": { mutate: (m) => drop(m, "REL-04B") },
  "REL-OWN-005": { mutate: (m) => drop(m, "REL-07") },
  "REL-OWN-006": { mutate: (m) => drop(m, "REL-10B") },
  "REL-OWN-007": { mutate: (m) => drop(m, "REL-16") },
  "REL-OWN-008": { mutate: (m) => drop(m, "REL-17A") },
  "REL-SELF-001": { mutate: (m) => (rel(m, "REL-06").target.id = "CMP-A") },
  "REL-SELF-002": { mutate: (m) => (rel(m, "REL-09").target = ref("Service", "SVC-A")) },
  "REL-CYCLE-001": {
    mutate: (m) => addRel(m, "REL-X", "depends-on", ref("ApplicationComponent", "CMP-B"), ref("ApplicationComponent", "CMP-A")),
  },
  "REL-CAP-001": { mutate: (m) => drop(m, "REL-07") },
  "REL-INT-001": { mutate: (m) => drop(m, "REL-08") },
  "DATA-002": { mutate: (m) => ent(m, "data_entities", "DE-ORDER").attributes.push({ name: "amount", role: "important" }) },
  "DATA-003": { mutate: (m) => (ent(m, "data_entities", "DE-ORDER").attributes[1].role = "pk") },
  "DATA-004": { mutate: (m) => drop(m, "REL-23") },
  "EVT-001": { mutate: (m) => drop(m, "REL-13") },
  "EVT-002": { mutate: (m) => (rel(m, "REL-13").source = ref("Actor", "ACT-USER")) },
  "EVT-003": { mutate: (m) => (step1(m).wait_for = { type: "event", event_id: "UC-A" }) },
  "UC-001": { mutate: (m) => drop(m, "REL-15") },
  "UC-002": { mutate: (m) => addFlowB(m, "main") },
  "UC-004": { mutate: (m) => (ent(m, "actors", "ACT-USER").reference = ref("System", "SYS-X")) },
  "FLOW-001": { mutate: (m) => (addFlowB(m), drop(m, "REL-B2")) },
  "FLOW-002": { mutate: (m) => drop(m, "REL-18") },
  "FLOW-003": { mutate: (m) => addRel(m, "REL-X", "invokes", ref("FlowStep", "STEP-1"), ref("ServiceCapability", "CAP-A")) },
  "FLOW-004": { mutate: (m) => drop(m, "REL-19") },
  "FLOW-005": { mutate: (m) => (step1(m).type = "condition") },
  "FLOW-006": {
    mutate: (m) =>
      (step1(m).outcomes = [
        { name: "ok", transition_to: "STEP-2" },
        { name: "ok", transition_to: "STEP-3" },
      ]),
  },
  "FLOW-007": { mutate: (m) => (step1(m).type = "parallel") },
  "FLOW-008": { mutate: (m) => (step1(m).type = "wait") },
  "FLOW-009": {
    mutate: (m) => (addFlowB(m), addRel(m, "REL-X", "transitions-to", ref("FlowStep", "STEP-1"), ref("FlowStep", "STEP-B"))),
  },
  "FLOW-010": { mutate: (m) => (step1(m).branches = ["UC-A"]) },
  "DEP-001": { mutate: (m) => (ent(m, "services", "SVC-A").deployment.targets[0].target = "NOPE") },
  "DEP-002": { mutate: (m) => (ent(m, "services", "SVC-A").deployment.targets[0].replicas = 0) },
  "DEP-003": { mutate: (m) => (m.deployment_topology.nodes[1].parent = "NOPE") },
  "DEP-004": { mutate: (m) => (m.deployment_topology.nodes[0].parent = "K8S-1") },
  "DEP-005": { mutate: (m) => m.deployment_topology.connections.push({ from: "DC-1", to: "NOPE", type: "network" }) },
  "DEP-006": { mutate: (m) => m.deployment_topology.connections.push({ from: "DC-1", to: "DC-1", type: "network" }) },
  "DEP-007": {
    mutate: (m) => (ent(m, "systems", "SYS-X").deployment = { targets: [{ environment: "prod", target: "K8S-1" }] }),
  },
};

function run(c: Case, profile: Lifecycle) {
  const model = structuredClone(BASE);
  c.mutate(model);
  return validateModel(model, { profile, catalog: c.catalog ?? CATALOG });
}

describe("complete fixture", () => {
  it.each(PROFILES)("has no findings under %s", (profile) => {
    const result = validateModel(structuredClone(BASE), { profile, catalog: CATALOG });
    expect(result.findings).toEqual([]);
    expect(result.passed).toBe(true);
  });
});

describe("rule coverage", () => {
  it("lists exactly the rules in validation-rules.yaml", () => {
    expect(Object.keys(RULE_COVERAGE).sort()).toEqual([...CATALOG.rules.keys()].sort());
  });

  it("has a mutation case for every implemented rule", () => {
    const implemented = Object.entries(RULE_COVERAGE)
      .filter(([, c]) => c.status === "implemented")
      .map(([id]) => id);
    expect(Object.keys(CASES).sort()).toEqual(implemented.sort());
  });

  it("points covered-by entries at implemented rules", () => {
    for (const c of Object.values(RULE_COVERAGE)) {
      if (c.status === "covered-by") expect(RULE_COVERAGE[c.rule]?.status).toBe("implemented");
    }
  });
});

describe.each(Object.entries(CASES))("%s", (ruleId, c) => {
  it.each(PROFILES)("fires with the declared %s severity", (profile) => {
    const hits = run(c, profile).findings.filter((f) => f.rule_id === ruleId);
    expect(hits.length, `no ${ruleId} finding`).toBeGreaterThan(0);
    for (const f of hits) expect(f.severity).toBe(CATALOG.rules.get(ruleId)!.severity[profile]);
  });
});

describe("result shape", () => {
  it("stops after schema errors", () => {
    const r = run(CASES["MOD-SCH-002"]!, "draft");
    expect(r.semantic_checks_run).toBe(false);
    expect(r.passed).toBe(false);
  });

  it("passes when only warnings remain", () => {
    const r = run(CASES["REL-OWN-001"]!, "draft");
    expect(r.counts.ERROR).toBe(0);
    expect(r.counts.WARNING).toBeGreaterThan(0);
    expect(r.passed).toBe(true);
  });

  it("defaults the profile to metadata.lifecycle", () => {
    expect(validateModel(structuredClone(BASE), { catalog: CATALOG }).profile).toBe("approved");
  });

  it("is deterministic regardless of input order", () => {
    const a = structuredClone(BASE);
    for (const k of ["DEP-005", "REL-OWN-001", "FLOW-005", "DATA-002"]) CASES[k]!.mutate(a);
    const b = structuredClone(a);
    b.relationships.reverse();
    for (const list of Object.values(b.entities) as M[][]) list.reverse();
    const ra = validateModel(a, { catalog: CATALOG, profile: "review" });
    const rb = validateModel(b, { catalog: CATALOG, profile: "review" });
    expect(rb.findings).toEqual(ra.findings);
    expect(ra.findings.map((f) => f.id)).toEqual(ra.findings.map((_, i) => `F-${String(i + 1).padStart(4, "0")}`));
  });
});
