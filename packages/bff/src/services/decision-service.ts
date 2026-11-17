// Architecture decision records (ADR) of a workspace. Who may accept or reject, and what must hold
// on acceptance, is enforced by the engine; this layer only sequences the calls.
import type { DecideResult, Decision, DecisionAction, DecisionDraft, DecisionFinding } from "@sa-agent/engine";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export class DecisionService {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  list(ws: string): { decisions: Decision[]; findings: DecisionFinding[] } {
    return this.workspaces.decisionLog(ws);
  }

  find(ws: string, id: string): { decision: Decision; findings: DecisionFinding[] } | undefined {
    const log = this.workspaces.decisionLog(ws);
    const decision = log.decisions.find((d) => d.id === id);
    return decision && { decision, findings: log.findings.filter((f) => f.decision_id === id) };
  }

  /** Anyone may propose, AI and tools included; the record starts as proposed. */
  propose(ws: string, draft: DecisionDraft, actor: string): Decision {
    return this.workspaces.createDecision(ws, draft, actor);
  }

  decide(ws: string, id: string, d: { action: DecisionAction; actor: string; rationale?: string }): DecideResult {
    return this.workspaces.decideDecision(ws, id, d);
  }
}
