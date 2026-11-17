// Flow and FlowStep rules (FLOW-002…010, EVT-003).
import type { FlowStep } from "../schema.js";
import { entityRef, relRef, type RuleContext } from "../validate.js";

export function checkFlows(ctx: RuleContext): void {
  const isStep = (id: string) => ctx.entities.get(id)?.type === "FlowStep";

  for (const step of ctx.entitiesOf<FlowStep>("FlowStep")) {
    const here = entityRef("FlowStep", step.id);
    const invokes = ctx.outgoing("R18", step.id);

    // FLOW-002 / FLOW-003: R18 belongs to invoke steps only, exactly once.
    if (step.type === "invoke") {
      if (invokes.length === 0) ctx.report("FLOW-002", `Invoke step "${step.id}" has no capability (R18)`, [here]);
      // More than one R18 is REL-CARD-001 (R18 source max is 1).
    } else if (invokes.length > 0) {
      ctx.report("FLOW-003", `Step "${step.id}" of type ${step.type} must not invoke a capability (R18)`, [
        here,
        ...invokes.map((r) => relRef(r.rel.id)),
      ]);
    }

    // FLOW-004: event steps should name the triggered Event.
    if (step.type === "event" && ctx.outgoing("R19", step.id).length === 0) {
      ctx.report("FLOW-004", `Event step "${step.id}" has no triggered Event (R19)`, [here]);
    }

    // FLOW-005: condition steps need an expression and ≥2 outcomes.
    if (step.type === "condition") {
      const problems: string[] = [];
      if (!step.condition?.trim()) problems.push("no condition expression");
      if ((step.outcomes?.length ?? 0) < 2) problems.push(`${step.outcomes?.length ?? 0} outcomes (needs ≥2)`);
      if (problems.length) ctx.report("FLOW-005", `Condition step "${step.id}" has ${problems.join(" and ")}`, [here]);
    }

    // FLOW-006: outcome names unique within the step.
    const outcomeNames = new Set<string>();
    for (const o of step.outcomes ?? []) {
      if (outcomeNames.has(o.name)) ctx.report("FLOW-006", `Step "${step.id}" repeats outcome "${o.name}"`, [here]);
      outcomeNames.add(o.name);
    }

    // FLOW-007: parallel steps need ≥2 branches.
    if (step.type === "parallel" && (step.branches?.length ?? 0) < 2) {
      ctx.report("FLOW-007", `Parallel step "${step.id}" has ${step.branches?.length ?? 0} branches (needs ≥2)`, [here]);
    }

    // FLOW-008: wait steps need a complete wait_for.
    if (step.type === "wait") {
      const w = step.wait_for;
      if (!w) ctx.report("FLOW-008", `Wait step "${step.id}" has no wait_for`, [here]);
      else if (w.type === "event" && !w.event_id) ctx.report("FLOW-008", `Wait step "${step.id}" waits for an event but has no event_id`, [here]);
      else if (w.type === "duration" && !w.timeout) ctx.report("FLOW-008", `Wait step "${step.id}" waits for a duration but has no timeout`, [here]);
    }

    // EVT-003: wait_for.event_id must resolve to an Event (on any step type).
    const eventId = step.wait_for?.event_id;
    if (eventId !== undefined && ctx.entities.get(eventId)?.type !== "Event") {
      ctx.report("EVT-003", `Step "${step.id}" waits for "${eventId}", which is not an Event`, [here]);
    }

    // FLOW-010: outcome and branch targets must be FlowSteps.
    for (const o of step.outcomes ?? []) {
      if (!isStep(o.transition_to)) {
        ctx.report("FLOW-010", `Step "${step.id}" outcome "${o.name}" transitions to "${o.transition_to}", which is not a FlowStep`, [here]);
      }
    }
    for (const b of step.branches ?? []) {
      if (!isStep(b)) ctx.report("FLOW-010", `Step "${step.id}" branch "${b}" is not a FlowStep`, [here]);
    }
  }

  // FLOW-009: R22 endpoints share a Flow. Steps without a Flow are REL-OWN-008's concern.
  const flowOf = (stepId: string) => ctx.incoming("R17", stepId).map((r) => r.rel.source.id)[0];
  for (const { rel } of ctx.byRule("R22")) {
    const a = flowOf(rel.source.id);
    const b = flowOf(rel.target.id);
    if (a !== undefined && b !== undefined && a !== b) {
      ctx.report("FLOW-009", `Transition "${rel.id}" links "${rel.source.id}" (Flow ${a}) to "${rel.target.id}" (Flow ${b})`, [relRef(rel.id)]);
    }
  }
}
