// Deployment metadata and topology rules (DEP-001…007).
import { COLLECTION_KEYS, COLLECTIONS, type System } from "../schema.js";
import type { AffectedRef, RuleContext } from "../validate.js";

type Deployable = { id: string; deployment?: { targets: { target: string; replicas?: number }[] } };

export function checkDeployment(ctx: RuleContext): void {
  const topology = ctx.model.deployment_topology ?? { nodes: [], connections: [] };
  const nodes = new Map(topology.nodes.map((n) => [n.id, n]));

  for (const key of COLLECTION_KEYS) {
    const type = COLLECTIONS[key].type;
    for (const e of ctx.model.entities[key] as Deployable[]) {
      for (const t of e.deployment?.targets ?? []) {
        const here: AffectedRef = { type, id: e.id };
        if (!nodes.has(t.target)) ctx.report("DEP-001", `${type} "${e.id}" deploys to unknown topology node "${t.target}"`, [here]);
        if (t.replicas !== undefined && !(Number.isInteger(t.replicas) && t.replicas >= 1)) {
          ctx.report("DEP-002", `${type} "${e.id}" target "${t.target}" has replicas ${t.replicas}; must be an integer ≥ 1`, [here]);
        }
      }
    }
  }

  for (const node of topology.nodes) {
    if (node.parent !== undefined && !nodes.has(node.parent)) {
      ctx.report("DEP-003", `Topology node "${node.id}" has unknown parent "${node.parent}"`, [{ type: "TopologyNode", id: node.id }]);
    }
  }

  // DEP-004: parent chains must terminate. Report each cycle once, from its smallest ID.
  const reported = new Set<string>();
  for (const start of [...nodes.keys()].sort()) {
    const path: string[] = [];
    const onPath = new Set<string>();
    let cur: string | undefined = start;
    while (cur !== undefined && nodes.has(cur) && !onPath.has(cur) && !reported.has(cur)) {
      path.push(cur);
      onPath.add(cur);
      cur = nodes.get(cur)!.parent;
    }
    if (cur !== undefined && onPath.has(cur)) {
      const cycle = path.slice(path.indexOf(cur));
      cycle.forEach((id) => reported.add(id));
      ctx.report("DEP-004", `Topology parent cycle: ${[...cycle, cur].join(" → ")}`, cycle.map((id) => ({ type: "TopologyNode" as const, id })));
    }
  }

  topology.connections.forEach((c, i) => {
    const here: AffectedRef = { type: "TopologyConnection", id: `${c.from}->${c.to}#${i}` };
    for (const end of [c.from, c.to]) {
      if (!nodes.has(end)) ctx.report("DEP-005", `Topology connection ${c.from} → ${c.to} references unknown node "${end}"`, [here]);
    }
    if (c.from === c.to) ctx.report("DEP-006", `Topology connection connects "${c.from}" to itself`, [here]);
  });

  for (const sys of ctx.entitiesOf<System>("System")) {
    if (sys.type === "external" && (sys.deployment?.targets.length ?? 0) > 0) {
      ctx.report("DEP-007", `External System "${sys.id}" carries internal deployment metadata; confirm it is intended`, [{ type: "System", id: sys.id }]);
    }
  }
}
