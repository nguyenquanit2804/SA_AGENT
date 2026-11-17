// Relationship cardinality, ownership and self-reference rules.
// Maximums are always REL-CARD-001 (ERROR in every profile). Minimums report
// under the more specific rule mapped below, whose severity follows the profile.
import type { Service } from "../schema.js";
import { entityRef, relRef, type RuleContext } from "../validate.js";

/** Catalogue entry → rule reporting "target has no source" (each target needs ≥1 source). */
const TARGET_MIN_RULE: Record<string, string> = {
  R01: "REL-OWN-001",
  R02: "REL-OWN-002",
  R03: "REL-OWN-003",
  R04: "REL-OWN-004",
  R07: "REL-OWN-005",
  R08: "REL-INT-001",
  R15: "UC-001",
  R16: "REL-OWN-007",
  R17: "REL-OWN-008",
};

/** Catalogue entry → rule reporting "source has no target" (each source needs ≥1 target). */
const SOURCE_MIN_RULE: Record<string, string> = {
  R16: "UC-002",
  R17: "FLOW-001",
};

const OWNERSHIP_TEXT: Record<string, string> = {
  "REL-OWN-001": "must belong to a System (R01)",
  "REL-OWN-002": "must belong to a System (R02)",
  "REL-OWN-003": "must belong to a System (R03)",
  "REL-OWN-004": "must belong to an Application (R04)",
  "REL-OWN-005": "must be provided by a Service (R07)",
  "REL-INT-001": "must be exposed by a ServiceCapability (R08)",
  "UC-001": "must have at least one participating Actor (R15)",
  "REL-OWN-007": "must be realized by a UseCase (R16)",
  "REL-OWN-008": "must be contained in a Flow (R17)",
  "UC-002": "must have exactly one main Flow (R16 role main)",
  "FLOW-001": "must contain at least one FlowStep (R17)",
};

export function checkCardinality(ctx: RuleContext): void {
  for (const rule of ctx.catalog.relationships) {
    const rels = ctx.byRule(rule.id);

    // Maximums.
    if (rule.perSource.max === 1) reportMax(ctx, rule.id, rels.map((r) => [r.rel.source, r.rel.id]), "targets");
    if (rule.perTarget.max === 1) reportMax(ctx, rule.id, rels.map((r) => [r.rel.target, r.rel.id]), "sources");

    // Minimums.
    if (rule.perTarget.min === 1) {
      const ruleId = TARGET_MIN_RULE[rule.id] ?? "REL-CARD-001";
      for (const type of rule.targets) {
        for (const e of ctx.entitiesOf(type)) {
          if (ctx.incoming(rule.id, e.id).length === 0) {
            ctx.report(ruleId, `${type} "${e.id}" ${OWNERSHIP_TEXT[ruleId] ?? `requires an incoming ${rule.id} ${rule.type}`}`, [entityRef(type, e.id)]);
          }
        }
      }
    }
    if (rule.perSource.min === 1) {
      const ruleId = SOURCE_MIN_RULE[rule.id] ?? "REL-CARD-001";
      for (const type of rule.sources) {
        for (const e of ctx.entitiesOf(type)) {
          const out = ctx.outgoing(rule.id, e.id);
          // UC-002 is checked below on the main role; here only the empty case.
          if (out.length === 0 && ruleId !== "UC-002") {
            ctx.report(ruleId, `${type} "${e.id}" ${OWNERSHIP_TEXT[ruleId] ?? `requires an outgoing ${rule.id} ${rule.type}`}`, [entityRef(type, e.id)]);
          }
        }
      }
    }
  }

  // UC-002: exactly one main flow per UseCase.
  for (const uc of ctx.entitiesOf("UseCase")) {
    const mains = ctx.outgoing("R16", uc.id).filter((r) => r.rel.attributes?.role === "main");
    if (mains.length !== 1) {
      ctx.report("UC-002", `UseCase "${uc.id}" has ${mains.length} main Flows; exactly one is required`, [
        entityRef("UseCase", uc.id),
        ...mains.map((m) => relRef(m.rel.id)),
      ]);
    }
  }

  // REL-OWN-006: an owner (R10) is required for an approved baseline.
  for (const de of ctx.entitiesOf("DataEntity")) {
    if (ctx.incoming("R10", de.id).length === 0) {
      ctx.report("REL-OWN-006", `DataEntity "${de.id}" has no owning Service (R10)`, [entityRef("DataEntity", de.id)]);
    }
  }

  // Self references.
  for (const { rel } of ctx.byRule("R06")) {
    if (rel.source.id === rel.target.id) {
      ctx.report("REL-SELF-001", `ApplicationComponent "${rel.source.id}" depends on itself`, [relRef(rel.id)]);
    }
  }
  for (const { rel } of ctx.byRule("R09")) {
    if (rel.source.id === rel.target.id) {
      ctx.report("REL-SELF-002", `Service "${rel.source.id}" calls itself`, [relRef(rel.id)]);
    }
  }

  // REL-CYCLE-001: cycles in component dependencies (self-loops are REL-SELF-001).
  const edges = new Map<string, string[]>();
  for (const { rel } of ctx.byRule("R06")) {
    if (rel.source.id === rel.target.id) continue;
    const list = edges.get(rel.source.id) ?? [];
    list.push(rel.target.id);
    edges.set(rel.source.id, list);
  }
  for (const cycle of stronglyConnected(edges)) {
    ctx.report("REL-CYCLE-001", `ApplicationComponent dependency cycle: ${cycle.join(" → ")}`, cycle.map((id) => entityRef("ApplicationComponent", id)));
  }

  // REL-CAP-001: a Service is expected to provide a capability.
  for (const svc of ctx.entitiesOf<Service>("Service")) {
    if (ctx.outgoing("R07", svc.id).length === 0) {
      ctx.report("REL-CAP-001", `Service "${svc.id}" provides no ServiceCapability (R07)`, [entityRef("Service", svc.id)]);
    }
  }
}

function reportMax(
  ctx: RuleContext,
  relRuleId: string,
  ends: [{ type: string; id: string }, string][],
  counted: "targets" | "sources",
): void {
  const groups = new Map<string, { ref: { type: string; id: string }; rels: string[] }>();
  for (const [ref, relId] of ends) {
    const g = groups.get(ref.id) ?? { ref, rels: [] };
    g.rels.push(relId);
    groups.set(ref.id, g);
  }
  for (const { ref, rels } of groups.values()) {
    if (rels.length > 1) {
      ctx.report(
        "REL-CARD-001",
        `${ref.type} "${ref.id}" has ${rels.length} ${relRuleId} ${counted}; at most one is allowed`,
        rels.map((id) => relRef(id)),
      );
    }
  }
}

/** Tarjan's algorithm; returns SCCs with more than one node, each sorted, in sorted order. */
function stronglyConnected(edges: Map<string, string[]>): string[][] {
  const nodes = [...new Set([...edges.keys(), ...[...edges.values()].flat()])].sort();
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const result: string[][] = [];
  let next = 0;

  const visit = (v: string): void => {
    index.set(v, next);
    low.set(v, next++);
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v)!, index.get(w)!));
      }
    }
    if (low.get(v) === index.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      if (scc.length > 1) result.push(scc.sort());
    }
  };

  for (const v of nodes) if (!index.has(v)) visit(v);
  return result.sort((a, b) => a[0]!.localeCompare(b[0]!));
}
