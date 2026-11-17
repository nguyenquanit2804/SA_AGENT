// Review decisions on change sets (GOVERNANCE.md §3–5). Tools and AI may submit; only people
// listed as approvers in governance.yaml may approve or reject, and an approval is bound to the
// content hash it was made on, so editing the change set afterwards voids it.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isMap, isScalar, parse, parseDocument } from "yaml";
import type { Catalog } from "../catalog.js";
import { changeSetContentHash, checkChangeSet, defaultEvidenceDir, fingerprintOf, loadChangeSet, loadEvidence, type ChangeReport } from "../change/changeset.js";
import { ChangeSet } from "../change/schema.js";
import { editYamlSeq, setYamlFields } from "../change/yaml-edit.js";
import { loadModel, ModelLoadError } from "../load.js";
import type { Lifecycle } from "../schema.js";
import { appendAudit } from "./audit.js";
import { governanceProblems, isApprover } from "./access.js";
import { changeHash, itemStatuses } from "../change/items.js";
import { Governance, NON_HUMAN_ACTOR, type ChangeItemReview, type ItemVerdict, type ReviewAction, type ReviewRecord } from "./schema.js";

/** Removes a top-level scalar field and its line, leaving every other line as it was. */
function clearField(file: string, key: string): void {
  const text = readFileSync(file, "utf8");
  const doc = parseDocument(text);
  if (!isMap(doc.contents)) return;
  const pair = doc.contents.items.find((p) => isScalar(p.key) && p.key.value === key);
  if (!pair || !isScalar(pair.key) || !pair.key.range) return;
  const start = text.lastIndexOf("\n", pair.key.range[0] - 1) + 1;
  const end = text.indexOf("\n", (isScalar(pair.value) && pair.value.range ? pair.value.range[1] : pair.key.range[1]) - 1);
  writeFileSync(file, text.slice(0, start) + (end < 0 ? "" : text.slice(end + 1)));
}

/** Reads `governance.yaml`; undefined when the file does not exist. */
export function loadGovernance(file: string): Governance | undefined {
  if (!existsSync(file)) return undefined;
  let raw: unknown;
  try {
    raw = parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new ModelLoadError(`${file}: ${(e as Error).message}`);
  }
  const parsed = Governance.safeParse(raw);
  if (!parsed.success) throw new ModelLoadError(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  const problems = governanceProblems(parsed.data);
  if (problems.length > 0) throw new ModelLoadError(`${file}: ${problems.join("; ")}`);
  return parsed.data;
}

export class GovernanceError extends Error {
  constructor(
    readonly code: "NO_GOVERNANCE" | "FORBIDDEN" | "INVALID_STATE" | "RATIONALE_REQUIRED" | "CHECK_FAILED" | "NOT_FOUND",
    message: string,
  ) {
    super(message);
  }
}

export type ReviewOptions = {
  action: ReviewAction;
  actor: string;
  rationale?: string;
  at?: string;
  governance?: Governance;
  catalog?: Catalog;
  profile?: Lifecycle;
  evidenceDir?: string;
  auditFile?: string;
};

export type ReviewResult = { record: ReviewRecord; status: ChangeSet["status"]; report?: ChangeReport };

const NEXT_STATUS: Record<ReviewAction, ChangeSet["status"]> = {
  submit: "in_review",
  approve: "approved",
  reject: "rejected",
  request_changes: "proposed",
};

/** Which current statuses each action accepts. */
const FROM: Record<ReviewAction, ChangeSet["status"][]> = {
  submit: ["proposed"],
  approve: ["proposed", "in_review"],
  reject: ["proposed", "in_review", "approved"],
  request_changes: ["proposed", "in_review", "approved"],
};

/** Policy checks that need no files. Throws GovernanceError when the actor may not take the action. */
export function assertMayReview(cs: ChangeSet, o: Pick<ReviewOptions, "action" | "actor" | "rationale" | "governance">): void {
  if (!FROM[o.action].includes(cs.status)) {
    throw new GovernanceError("INVALID_STATE", `Change set ${cs.id} đang ở trạng thái "${cs.status}", không thể ${o.action}.`);
  }
  if (o.action === "submit") return;
  if (NON_HUMAN_ACTOR.test(o.actor)) throw new GovernanceError("FORBIDDEN", `"${o.actor}" là công cụ hoặc AI: chỉ được đề xuất và gửi duyệt, không được quyết định.`);
  if (!o.rationale?.trim()) throw new GovernanceError("RATIONALE_REQUIRED", "Cần ghi lý do cho quyết định.");
  if (o.action === "request_changes") return;
  if (!o.governance) throw new GovernanceError("NO_GOVERNANCE", "Chưa có governance.yaml nên chưa ai có quyền duyệt.");
  if (!isApprover(o.governance, o.actor)) throw new GovernanceError("FORBIDDEN", `${o.actor} không có quyền duyệt (không phải approver hoặc quyền đã hết hạn).`);
  if (o.action === "approve" && o.actor === cs.created_by && !o.governance.allow_self_approval) {
    throw new GovernanceError("FORBIDDEN", `${o.actor} là người lập change set; governance.yaml không cho tự duyệt.`);
  }
}

/**
 * Records one decision in the change-set file: appends to `reviews`, then sets status and
 * reviewed_by / approved_by. Approve also runs the full check against the current model and refuses
 * if it fails. Other lines of the file are kept as they were.
 */
export function reviewChangeSet(modelPath: string, changeSetPath: string, o: ReviewOptions): ReviewResult {
  const parsed = ChangeSet.safeParse(loadChangeSet(changeSetPath));
  if (!parsed.success) throw new ModelLoadError(`${changeSetPath}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  const cs = parsed.data;
  assertMayReview(cs, o);

  const raw = loadModel(modelPath);
  const model_version = fingerprintOf(raw);
  let report: ChangeReport | undefined;
  if (o.action === "approve") {
    const { store, findings } = loadEvidence(o.evidenceDir ?? defaultEvidenceDir(modelPath));
    const { after: _after, ...r } = checkChangeSet(raw, cs, { catalog: o.catalog, profile: o.profile, store, storeFindings: findings });
    report = r;
    if (!r.passed) throw Object.assign(new GovernanceError("CHECK_FAILED", "Change set chưa qua kiểm tra; không duyệt được."), { report: r });
  }

  const record: ReviewRecord = {
    id: `REV-${(cs.reviews?.length ?? 0) + 1}`,
    action: o.action,
    actor: o.actor,
    at: o.at ?? new Date().toISOString(),
    ...(o.rationale?.trim() ? { rationale: o.rationale.trim() } : {}),
    content_hash: changeSetContentHash(cs),
    model_version,
  };
  const status = NEXT_STATUS[o.action];

  const original = readFileSync(changeSetPath, "utf8");
  try {
    if (!parseDocument(original).has("reviews")) setYamlFields(changeSetPath, { reviews: null });
    editYamlSeq(changeSetPath, ["reviews"], [{ op: "create", value: record }]);
    const fields: Record<string, unknown> = { status };
    if (o.action !== "submit") fields.reviewed_by = o.actor;
    if (o.action === "approve") fields.approved_by = o.actor;
    setYamlFields(changeSetPath, fields);
    // An approver that no longer stands (reject, request changes) must not stay on the file.
    if (o.action === "reject" || o.action === "request_changes") clearField(changeSetPath, "approved_by");
    const back = ChangeSet.safeParse(loadChangeSet(changeSetPath));
    if (!back.success || back.data.status !== status || back.data.reviews?.at(-1)?.id !== record.id) {
      throw new Error("change set đọc lại sau khi ghi không khớp quyết định vừa ghi");
    }
  } catch (e) {
    writeFileSync(changeSetPath, original);
    throw e;
  }

  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at: record.at,
      actor: o.actor,
      action: `changeset.${o.action}`,
      target: { type: "ChangeSet", id: cs.id },
      version: model_version,
      ...(record.rationale ? { rationale: record.rationale } : {}),
      details: { status_from: cs.status, status_to: status, content_hash: record.content_hash },
    });
  }
  return { record, status, report };
}

export type ItemReviewOptions = { change_id: string; verdict: ItemVerdict; actor: string; rationale?: string; at?: string; auditFile?: string };

/**
 * Records a verdict on one change (URD-06 FR-06.05): accept, reject (the change stays in the file
 * but is never applied) or clarify (blocks approval until answered by a later verdict). Only people
 * may decide; reject and clarify need a rationale. Allowed while the change set is proposed or in
 * review; an approved change set must be sent back with request_changes first.
 */
export function reviewChangeItem(changeSetPath: string, o: ItemReviewOptions): { record: ChangeItemReview; previous: string } {
  const parsed = ChangeSet.safeParse(loadChangeSet(changeSetPath));
  if (!parsed.success) throw new ModelLoadError(`${changeSetPath}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  const cs = parsed.data;
  if (cs.status !== "proposed" && cs.status !== "in_review") {
    throw new GovernanceError("INVALID_STATE", `Change set ${cs.id} đang ở trạng thái "${cs.status}"; chỉ review từng mục khi proposed hoặc in_review${cs.status === "approved" ? " (yêu cầu sửa trước)" : ""}.`);
  }
  if (NON_HUMAN_ACTOR.test(o.actor)) throw new GovernanceError("FORBIDDEN", `"${o.actor}" là công cụ hoặc AI: không được quyết định từng mục.`);
  const change = cs.changes.find((c) => c.id === o.change_id);
  if (!change) throw new GovernanceError("NOT_FOUND", `Change set ${cs.id} không có thay đổi "${o.change_id}".`);
  if (o.verdict !== "accept" && !o.rationale?.trim()) throw new GovernanceError("RATIONALE_REQUIRED", "Cần ghi lý do khi loại hoặc yêu cầu làm rõ một thay đổi.");
  const previous = itemStatuses(cs).find((s) => s.change_id === o.change_id)!.state;
  const record: ChangeItemReview = {
    id: `IREV-${(cs.item_reviews?.length ?? 0) + 1}`,
    change_id: o.change_id,
    verdict: o.verdict,
    actor: o.actor,
    at: o.at ?? new Date().toISOString(),
    ...(o.rationale?.trim() ? { rationale: o.rationale.trim() } : {}),
    change_hash: changeHash(change),
  };
  const original = readFileSync(changeSetPath, "utf8");
  try {
    if (!parseDocument(original).has("item_reviews")) setYamlFields(changeSetPath, { item_reviews: null });
    editYamlSeq(changeSetPath, ["item_reviews"], [{ op: "create", value: record }]);
    const back = ChangeSet.safeParse(loadChangeSet(changeSetPath));
    if (!back.success || back.data.item_reviews?.at(-1)?.id !== record.id) throw new Error("change set đọc lại sau khi ghi không khớp quyết định vừa ghi");
  } catch (e) {
    writeFileSync(changeSetPath, original);
    throw e;
  }
  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at: record.at,
      actor: o.actor,
      action: `changeset.item.${o.verdict}`,
      target: { type: "ChangeSet", id: cs.id },
      ...(record.rationale ? { rationale: record.rationale } : {}),
      details: { change_id: o.change_id, state_from: previous, state_to: o.verdict, change_hash: record.change_hash },
    });
  }
  return { record, previous };
}
