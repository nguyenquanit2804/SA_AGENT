// Data entity, event and actor rules.
import type { Actor, DataEntity } from "../schema.js";
import { entityRef, type RuleContext } from "../validate.js";

export function checkDataAndEvents(ctx: RuleContext): void {
  for (const de of ctx.entitiesOf<DataEntity>("DataEntity")) {
    const here = entityRef("DataEntity", de.id);

    // DATA-002: attribute names unique within the entity.
    const names = new Set<string>();
    for (const attr of de.attributes) {
      if (names.has(attr.name)) ctx.report("DATA-002", `DataEntity "${de.id}" repeats attribute "${attr.name}"`, [here]);
      names.add(attr.name);
    }

    // DATA-003: composite primary key, for awareness.
    const pks = de.attributes.filter((a) => a.role === "pk").map((a) => a.name);
    if (pks.length > 1) ctx.report("DATA-003", `DataEntity "${de.id}" has a composite primary key (${pks.join(", ")})`, [here]);

    // DATA-004: an fk attribute needs some R23 relation to establish its logical target.
    const fks = de.attributes.filter((a) => a.role === "fk").map((a) => a.name);
    if (fks.length > 0 && ctx.outgoing("R23", de.id).length === 0 && ctx.incoming("R23", de.id).length === 0) {
      ctx.report("DATA-004", `DataEntity "${de.id}" has fk attributes (${fks.join(", ")}) but no R23 relationship to another DataEntity`, [here]);
    }
  }

  // EVT-001: an Event should have a publisher. Event has no status field in v0.2,
  // so every Event is treated as active.
  for (const ev of ctx.entitiesOf("Event")) {
    if (ctx.incoming("R13", ev.id).length === 0) {
      ctx.report("EVT-001", `Event "${ev.id}" has no publisher (R13)`, [entityRef("Event", ev.id)]);
    }
  }

  // UC-004: Actor.reference must point to Application/System and agree with Actor.type.
  for (const actor of ctx.entitiesOf<Actor>("Actor")) {
    const ref = actor.reference;
    if (!ref) continue;
    const here = entityRef("Actor", actor.id);
    if (ref.type !== "Application" && ref.type !== "System") {
      ctx.report("UC-004", `Actor "${actor.id}" reference must be an Application or System; got ${ref.type}`, [here]);
    } else if (actor.type === "human") {
      ctx.report("UC-004", `Actor "${actor.id}" is human but references ${ref.type} "${ref.id}"`, [here]);
    } else if ((actor.type === "application") !== (ref.type === "Application")) {
      ctx.report("UC-004", `Actor "${actor.id}" has type ${actor.type} but references ${ref.type} "${ref.id}"`, [here]);
    }
  }
}
