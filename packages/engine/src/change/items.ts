// Per-change review state (URD-06 FR-06.05): each change of a change set may be accepted,
// rejected or sent back for clarification on its own. A verdict counts only while the change is
// unchanged (its hash matches); rejected changes stay in the file but are never applied.
import { canonicalJson, sha256 } from "../docs/fingerprint.js";
import type { ChangeItemReview } from "../governance/schema.js";
import type { ArchitectureChange, ChangeSet } from "./schema.js";

export type ItemState = "pending" | "accept" | "reject" | "clarify";
export type ItemStatus = { change_id: string; state: ItemState; review?: ChangeItemReview };

/** Hash of one change as a reviewer saw it. */
export function changeHash(ch: ArchitectureChange): string {
  return sha256(canonicalJson(ch));
}

/** Current verdict of every change, in file order. Stale verdicts (change edited since) are ignored. */
export function itemStatuses(cs: Pick<ChangeSet, "changes" | "item_reviews">): ItemStatus[] {
  return cs.changes.map((ch) => {
    const h = changeHash(ch);
    const review = [...(cs.item_reviews ?? [])].reverse().find((r) => r.change_id === ch.id && r.change_hash === h);
    return review ? { change_id: ch.id, state: review.verdict, review } : { change_id: ch.id, state: "pending" };
  });
}

/** IDs of changes whose current verdict is reject; check and apply leave them out. */
export function rejectedChangeIds(cs: Pick<ChangeSet, "changes" | "item_reviews">): Set<string> {
  return new Set(itemStatuses(cs).filter((s) => s.state === "reject").map((s) => s.change_id));
}

/**
 * Verdicts that alter what an approval covers (reject, clarify), sorted; part of the content hash
 * so that rejecting or questioning a change after approval voids the approval.
 */
export function blockingVerdicts(cs: Pick<ChangeSet, "changes" | "item_reviews">): string[] {
  return itemStatuses(cs)
    .filter((s) => s.state === "reject" || s.state === "clarify")
    .map((s) => `${s.change_id}:${s.state}`)
    .sort();
}
