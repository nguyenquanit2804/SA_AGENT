// Change sets stored in a workspace: list, read, dry-run check and apply. Business rules (CHG-*,
// validation, conflict detection) stay in the engine; this layer only sequences the calls.
import {
  ChangeSet,
  checkChangeSet,
  type ApplyResult,
  type ChangeItemReview,
  type ChangeReport,
  type ItemVerdict,
  type Lifecycle,
  type ReviewAction,
  type ReviewRecord,
} from "@sa-agent/engine";
import { UnprocessableError } from "../domain/errors.js";
import type { StoredChangeSet } from "../domain/workspace.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export type ChangeSetEntry = { stored: StoredChangeSet; changeSet?: ChangeSet; error?: string };
export type CheckResult = { changeSet: ChangeSet; report: ChangeReport };
export type ApplyOutcome = ApplyResult & { changeSet: ChangeSet };
export type ReviewOutcome = { record: ReviewRecord; changeSet: ChangeSet; report?: ChangeReport };

export class ChangeSetService {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  list(ws: string): ChangeSetEntry[] {
    return this.workspaces.listChangeSets(ws).map((stored) => {
      const parsed = ChangeSet.safeParse(stored.raw);
      return parsed.success ? { stored, changeSet: parsed.data } : { stored, error: schemaError(stored, parsed.error.issues) };
    });
  }

  get(ws: string, id: string): ChangeSet {
    return parse(this.workspaces.findChangeSet(ws, id));
  }

  /** Dry run against the current model and evidence store; writes nothing. */
  check(ws: string, id: string, profile?: Lifecycle): CheckResult {
    const changeSet = this.get(ws, id);
    const { store, findings } = this.workspaces.loadEvidence(ws);
    const { after: _after, ...report } = checkChangeSet(this.workspaces.loadModel(ws), changeSet, { profile, store, storeFindings: findings });
    return { changeSet, report };
  }

  /** Applies only when the engine's check passes; a refused change set leaves every file as it was. */
  apply(ws: string, id: string, profile?: Lifecycle, actor?: string): ApplyOutcome {
    this.get(ws, id);
    const result = this.workspaces.applyChangeSet(ws, id, profile, actor);
    return { ...result, changeSet: this.get(ws, id) };
  }

  /** Records a decision; the engine decides who may take it (approvers, no AI, rationale, passing check). */
  review(ws: string, id: string, review: { action: ReviewAction; actor: string; rationale?: string; profile?: Lifecycle }): ReviewOutcome {
    this.get(ws, id);
    const { record, report } = this.workspaces.reviewChangeSet(ws, id, review);
    return { record, report, changeSet: this.get(ws, id) };
  }

  /** Verdict on one change (accept / reject / clarify); the engine enforces who and when. */
  reviewItem(
    ws: string,
    id: string,
    item: { changeId: string; verdict: ItemVerdict; actor: string; rationale?: string },
  ): { record: ChangeItemReview; previous: string; changeSet: ChangeSet } {
    this.get(ws, id);
    const { record, previous } = this.workspaces.reviewChangeItem(ws, id, item);
    return { record, previous, changeSet: this.get(ws, id) };
  }
}

function parse(stored: StoredChangeSet): ChangeSet {
  const parsed = ChangeSet.safeParse(stored.raw);
  if (!parsed.success) throw new UnprocessableError(schemaError(stored, parsed.error.issues), parsed.error.issues);
  return parsed.data;
}

function schemaError(stored: StoredChangeSet, issues: { path: PropertyKey[]; message: string }[]): string {
  const first = issues[0];
  return `${stored.fileName}: sai schema change set${first ? ` (${first.path.join(".") || "/"}: ${first.message})` : ""}`;
}
