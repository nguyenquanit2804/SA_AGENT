// Identity, reference resolution and relationship catalogue conformance.
// Runs first: it builds the entity index and the resolved relationship list
// that every later check relies on.
import { findRelationshipRule } from "../catalog.js";
import { COLLECTION_KEYS, COLLECTIONS, type FlowStep, type Actor } from "../schema.js";
import { entityRef, relRef, type RuleContext } from "../validate.js";

const FLOW_STEP_SOURCE_TYPES = ["Actor", "ApplicationComponent", "Service", "System"];

export function checkStructure(ctx: RuleContext): void {
  // MOD-ID-001: entity IDs are global across collections.
  for (const key of COLLECTION_KEYS) {
    const type = COLLECTIONS[key].type;
    for (const entity of ctx.model.entities[key]) {
      const existing = ctx.entities.get(entity.id);
      if (existing) {
        ctx.report("MOD-ID-001", `Entity ID "${entity.id}" is used by both a ${existing.type} and a ${type}`, [
          entityRef(existing.type, entity.id),
          entityRef(type, entity.id),
        ]);
      } else {
        ctx.entities.set(entity.id, { type, entity });
      }
    }
  }

  const relIds = new Set<string>();
  for (const rel of ctx.model.relationships) {
    if (relIds.has(rel.id)) ctx.report("MOD-ID-001", `Relationship ID "${rel.id}" is not unique`, [relRef(rel.id)]);
    relIds.add(rel.id);
  }

  // MOD-REF-001 for EntityRefs stored on entities.
  for (const actor of ctx.model.entities.actors as Actor[]) {
    if (actor.reference) checkRef(ctx, actor.reference, entityRef("Actor", actor.id), "reference");
  }
  for (const step of ctx.model.entities.flow_steps as FlowStep[]) {
    if (!step.source) continue;
    const here = entityRef("FlowStep", step.id);
    if (!FLOW_STEP_SOURCE_TYPES.includes(step.source.type)) {
      ctx.report("MOD-REF-001", `FlowStep "${step.id}" source must be ${FLOW_STEP_SOURCE_TYPES.join(", ")}; got ${step.source.type}`, [here]);
    } else {
      checkRef(ctx, step.source, here, "source");
    }
  }

  // Relationships: endpoints, catalogue entry, attributes, duplicates.
  const seen = new Map<string, string>();
  for (const rel of ctx.model.relationships) {
    const here = relRef(rel.id);
    const srcOk = checkRef(ctx, rel.source, here, "source");
    const tgtOk = checkRef(ctx, rel.target, here, "target");
    if (!srcOk || !tgtOk) continue;

    const rule = findRelationshipRule(ctx.catalog, rel.type, rel.source.type, rel.target.type);
    if (!rule) {
      const declared = ctx.catalog.relationships.filter((r) => r.type === rel.type);
      if (declared.length === 0) {
        ctx.report("MOD-REL-001", `Relationship type "${rel.type}" has no catalogue entry`, [here]);
      } else {
        const allowed = declared.map((r) => `${r.id} ${r.sources.join("|")} → ${r.targets.join("|")}`).join("; ");
        const ruleId = rel.type === "publishes" || rel.type === "subscribes" ? "EVT-002" : "MOD-REL-002";
        ctx.report(ruleId, `"${rel.type}" does not allow ${rel.source.type} → ${rel.target.type} (allowed: ${allowed})`, [here]);
      }
      continue;
    }

    const attrs = rel.attributes ?? {};
    for (const spec of rule.attributes) {
      const value = attrs[spec.name];
      if (value === undefined) {
        if (spec.required) {
          ctx.report("MOD-SCH-001", `${rule.id} requires attribute "${spec.name}"`, [here]);
        }
      } else if (typeof value !== "string" || (spec.kind === "enum" && !spec.values.includes(value))) {
        const expected = spec.kind === "enum" ? `one of ${spec.values.join(", ")}` : "a string";
        ctx.report("MOD-SCH-002", `${rule.id} attribute "${spec.name}" must be ${expected}; got ${JSON.stringify(value)}`, [here]);
      }
    }
    for (const name of Object.keys(attrs)) {
      if (!rule.attributes.some((a) => a.name === name)) {
        ctx.report("MOD-SCH-001", `${rule.id} does not declare attribute "${name}"`, [here]);
      }
    }

    // MOD-REL-003: duplicate key is catalogue entry + endpoints; R23 also keys on
    // relation_name because two entities can be linked by distinct named relations.
    const dupKey = [rule.id, rel.source.id, rel.target.id, rule.id === "R23" ? String(attrs.relation_name ?? "") : ""].join("|");
    const first = seen.get(dupKey);
    if (first !== undefined) {
      ctx.report("MOD-REL-003", `Relationship "${rel.id}" duplicates "${first}" (${rule.id} ${rel.source.id} → ${rel.target.id})`, [
        relRef(first),
        here,
      ]);
      continue;
    }
    seen.set(dupKey, rel.id);
    // Attribute problems are already reported; the relationship still counts for cardinality.
    ctx.addResolved({ rel, rule });
  }
}

/** Reports MOD-REF-001 when `ref` does not resolve to an entity of the declared type. */
function checkRef(ctx: RuleContext, ref: { type: string; id: string }, where: ReturnType<typeof relRef>, field: string): boolean {
  const found = ctx.entities.get(ref.id);
  if (!found) {
    ctx.report("MOD-REF-001", `${where.type} "${where.id}" ${field} references unknown ${ref.type} "${ref.id}"`, [where]);
    return false;
  }
  if (found.type !== ref.type) {
    ctx.report("MOD-REF-001", `${where.type} "${where.id}" ${field} declares ${ref.type} "${ref.id}" but it is a ${found.type}`, [where]);
    return false;
  }
  return true;
}
