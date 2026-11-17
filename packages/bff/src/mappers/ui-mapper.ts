// Adapter from engine results to the SA Workbench UI shapes (domain/dto.ts). Pure functions:
// no I/O, no rules; only renaming and reshaping.
import {
  COLLECTION_KEYS,
  VIEW_TITLES,
  changeSetContentHash,
  itemStatuses,
  type ChangeItemReview,
  type ItemStatus,
  type AuditReport,
  type BaselineRecord,
  type BaselineVerification,
  type Decision,
  type DecisionFinding,
  type ReviewRecord,
  type ChangeFinding,
  type ChangeReport,
  type ChangeSet,
  type Deliverable,
  type DiscoveryResult,
  type StatusReport,
  type ValidationFinding,
  type ValidationResult,
  type ViewId,
  type ModelDiff,
  type Project,
  type ProjectFinding,
} from "@sa-agent/engine";
import type {
  DiffDto,
  AuditDto,
  BaselineDto,
  BaselineVerifyDto,
  DecisionDto,
  DecisionFindingDto,
  DecisionListDto,
  ItemReviewDto,
  ReviewDto,
  ChangeDto,
  ChangeReportDto,
  ChangeSetDto,
  ChangeSetSummaryDto,
  DiscoveryDto,
  DocStatusDto,
  FindingDto,
  ModelDto,
  ProjectDto,
  Severity,
  ValidationDto,
  ViewDto,
  WorkspaceDto,
} from "../domain/dto.js";
import type { ChangeSetEntry } from "../services/changeset-service.js";
import type { Preview } from "../services/discovery-service.js";
import type { DocStatus } from "../services/doc-service.js";
import type { LoadedModel, ViewResult, WorkspaceInfo } from "../services/model-service.js";

const OP = { create: "ADD", update: "MODIFY", delete: "REMOVE" } as const;

type RawModel = {
  metadata?: { id?: string; name?: string; lifecycle?: string };
  entities?: Record<string, unknown[] | undefined>;
  relationships?: unknown[];
};

export const severity = (s: string): Severity => (s === "WARNING" ? "WARN" : s === "ERROR" ? "ERROR" : "INFO");

/** MOD-REF-001 → MOD-REF; IDs without a numeric suffix (CHG-BASE) are already a family. */
export const ruleFamily = (ruleId: string): string => ruleId.replace(/-\d+$/, "");

export function toWorkspaceDto(w: WorkspaceInfo): WorkspaceDto {
  const meta = (w.model as RawModel | undefined)?.metadata;
  return w.error ? { id: w.id, error: w.error } : { id: w.id, name: meta?.name, lifecycle: meta?.lifecycle };
}

export function toModelDto(loaded: LoadedModel): ModelDto {
  const raw = loaded.model as RawModel;
  const counts: Record<string, number> = {};
  for (const key of COLLECTION_KEYS) counts[key] = raw.entities?.[key]?.length ?? 0;
  counts.relationships = raw.relationships?.length ?? 0;
  return {
    id: raw.metadata?.id ?? "",
    name: raw.metadata?.name ?? "",
    lifecycle: raw.metadata?.lifecycle ?? "draft",
    fingerprint: loaded.fingerprint,
    counts,
    model: loaded.model,
  };
}

export function toFindingDto(f: ValidationFinding): FindingDto {
  return {
    id: f.id,
    sev: severity(f.severity),
    rule: ruleFamily(f.rule_id),
    ruleId: f.rule_id,
    msg: f.message,
    el: f.affected_refs[0]?.id ?? "",
    refs: f.affected_refs.map((r) => ({ type: r.type, id: r.id })),
    status: "open",
  };
}

/** CHG-* findings have no ID of their own; number them in report order. */
export function toChangeFindingDto(f: ChangeFinding, index: number): FindingDto {
  return {
    id: `C-${String(index + 1).padStart(4, "0")}`,
    sev: severity(f.severity),
    rule: ruleFamily(f.rule_id),
    ruleId: f.rule_id,
    msg: f.message,
    el: f.change_id ?? "",
    refs: [],
    status: "open",
  };
}

export function toValidationDto(v: ValidationResult): ValidationDto {
  return {
    profile: v.profile,
    passed: v.passed,
    semanticChecksRun: v.semantic_checks_run,
    counts: { ERROR: v.counts.ERROR ?? 0, WARN: v.counts.WARNING ?? 0, INFO: v.counts.INFO ?? 0 },
    findings: v.findings.map(toFindingDto),
  };
}

const show = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));

/** Field-level diff of one change: "- k: v" / "+ k: v" per changed top-level field. */
export function diffText(before: unknown, after: unknown): string {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  const lines: string[] = [];
  for (const key of [...new Set([...Object.keys(b), ...Object.keys(a)])]) {
    if (JSON.stringify(b[key]) === JSON.stringify(a[key])) continue;
    if (key in b) lines.push(`- ${key}: ${show(b[key])}`);
    if (key in a) lines.push(`+ ${key}: ${show(a[key])}`);
  }
  return lines.join("\n");
}

type Change = ChangeSet["changes"][number];

/** Per-change verdict: its own CHG findings plus model findings the change set introduces on its target. */
function changeValidation(change: Change, report?: ChangeReport): Pick<ChangeDto, "val" | "warn"> {
  if (!report) return { val: "unchecked" };
  const all = [
    ...report.findings.filter((f) => f.change_id === change.id),
    ...report.introduced.filter((f) => f.affected_refs.some((r) => r.id === change.target.id)),
  ];
  const val = all.some((f) => f.severity === "ERROR") ? "fail" : all.some((f) => f.severity === "WARNING") ? "warn" : "pass";
  const warn = all.find((f) => f.severity !== "INFO")?.message;
  return warn ? { val, warn } : { val };
}

export function toItemReviewDto(r: ChangeItemReview): ItemReviewDto {
  return { id: r.id, changeId: r.change_id, verdict: r.verdict, actor: r.actor, at: r.at, rationale: r.rationale };
}

export function toChangeDto(change: Change, status: string, report?: ChangeReport, item?: ItemStatus): ChangeDto {
  const element = (change.after ?? change.before ?? {}) as { name?: unknown };
  const name = typeof element.name === "string" ? element.name : undefined;
  return {
    id: change.id,
    op: OP[change.operation],
    kind: change.target.type,
    target: name ? `${change.target.id} · ${name}` : change.target.id,
    targetId: change.target.id,
    parent: "",
    desc: change.rationale,
    diff: diffText(change.before, change.after),
    as: change.assertion_ids,
    ev: change.evidence_ids,
    ...(report?.skipped.includes(change.id) ? { val: "unchecked" as const } : changeValidation(change, report)),
    status,
    item: item ? { state: item.state, ...(item.review ? { review: toItemReviewDto(item.review) } : {}) } : { state: "pending" },
  };
}

export function toChangeSetDto(cs: ChangeSet, report?: ChangeReport): ChangeSetDto {
  const statuses = itemStatuses(cs);
  return {
    id: cs.id,
    projectId: cs.project_id,
    status: cs.status,
    baseVersion: cs.base_version,
    createdBy: cs.created_by,
    createdAt: cs.created_at,
    reviewedBy: cs.reviewed_by,
    approvedBy: cs.approved_by,
    appliedVersion: cs.applied_version,
    reviews: (cs.reviews ?? []).map(toReviewDto),
    itemReviews: (cs.item_reviews ?? []).map(toItemReviewDto),
    approvalValid: approvalValid(cs),
    changes: cs.changes.map((c, i) => toChangeDto(c, cs.status, report, statuses[i])),
    evidence: {
      artifacts: cs.evidence?.artifacts?.length ?? 0,
      fragments: cs.evidence?.fragments?.length ?? 0,
      assertions: cs.evidence?.assertions?.length ?? 0,
    },
  };
}

/** Display hint only; CHG-APPROVAL in the engine is what actually gates apply. */
function approvalValid(cs: ChangeSet): boolean {
  if (cs.status !== "approved" || !cs.approved_by) return false;
  const last = (cs.reviews ?? []).filter((r) => r.action === "approve" && r.actor === cs.approved_by).at(-1);
  return last?.content_hash === changeSetContentHash(cs);
}

export function toReviewDto(r: ReviewRecord): ReviewDto {
  return {
    id: r.id,
    action: r.action,
    actor: r.actor,
    at: r.at,
    rationale: r.rationale,
    contentHash: r.content_hash,
    modelVersion: r.model_version,
  };
}

export function toBaselineDto(b: BaselineRecord): BaselineDto {
  return {
    id: b.id,
    version: b.version,
    parentVersion: b.parent_version,
    fingerprint: b.model_fingerprint,
    checksum: b.model_checksum,
    approvedBy: b.approved_by,
    approvedAt: b.approved_at,
    rationale: b.rationale,
    changeSetIds: b.change_set_ids,
    validation: b.validation,
  };
}

export function toBaselineVerifyDto(v: BaselineVerification): BaselineVerifyDto {
  return { version: v.version, intact: v.intact, matchesCurrent: v.matches_current, problems: v.problems };
}

export function toAuditDto(a: AuditReport): AuditDto {
  return { entries: a.entries.map(({ prev: _prev, ...e }) => e), problems: a.problems, intact: a.problems.length === 0 };
}

export function toChangeSetSummaryDto(entry: ChangeSetEntry): ChangeSetSummaryDto {
  const cs = entry.changeSet;
  if (!cs) return { id: entry.stored.id, status: "invalid", changes: 0, error: entry.error };
  return { id: cs.id, status: cs.status, createdBy: cs.created_by, createdAt: cs.created_at, changes: cs.changes.length };
}

export function toChangeReportDto(r: ChangeReport): ChangeReportDto {
  return {
    passed: r.passed,
    base: r.base,
    findings: r.findings.map(toChangeFindingDto),
    validationBefore: toValidationDto(r.validation_before),
    validationAfter: r.validation_after ? toValidationDto(r.validation_after) : undefined,
    introduced: r.introduced.map(toFindingDto),
    resolved: r.resolved.map(toFindingDto),
    deliverables: r.deliverables,
    newEvidence: r.new_evidence,
    resultFingerprint: r.result_fingerprint,
  };
}

export function toDiffDto(baseline: number, d: ModelDiff): DiffDto {
  return { baseline, from: d.from, to: d.to, identical: d.identical, counts: d.counts, elements: d.elements };
}

export function toViewDto(viewId: ViewId, { diagrams, guidance }: ViewResult): ViewDto {
  return {
    viewId,
    title: VIEW_TITLES[viewId],
    ...(guidance ? { guidance } : {}),
    diagrams: diagrams.map((d) => {
      const flow = /^views\/V05-(.+)\.mmd$/.exec(d.path)?.[1];
      return flow ? { path: d.path, flow, mermaid: d.content } : { path: d.path, mermaid: d.content };
    }),
  };
}

export function toDocStatusDto(s: DocStatus): DocStatusDto {
  const model = (m: StatusReport["current"]) => ({ id: m.id, fingerprint: m.fingerprint, lifecycle: m.lifecycle });
  if (!s.report) {
    return {
      generated: false,
      upToDate: false,
      current: model(s.generated.manifest.model),
      deliverables: s.generated.deliverables.map((d) => ({ path: d.path, state: "new", editedOnDisk: false, changed: [], added: d.refs, removed: [] })),
    };
  }
  return {
    generated: true,
    upToDate: s.report.upToDate,
    generatedFrom: model(s.report.generatedFrom),
    current: model(s.report.current),
    deliverables: s.report.deliverables,
  };
}

export function toDiscoveryDto(result: DiscoveryResult, report?: ChangeReport, ai?: DiscoveryDto["ai"], preview?: Preview): DiscoveryDto {
  return {
    ai,
    preview: preview && {
      files: preview.deliverables.map((d) => ({ path: d.path, content: d.content })),
      errors: preview.validation.counts.ERROR ?? 0,
      warnings: preview.validation.counts.WARNING ?? 0,
      views: preview.views,
    },
    changeSet: result.changeSet ? toChangeSetDto(result.changeSet, report) : undefined,
    report: report ? toChangeReportDto(report) : undefined,
    existing: result.existing.map((e) => ({ target: `${e.target.id} · ${e.name}`, kind: e.target.type, path: e.path })),
    observations: result.observations,
    unanalysed: result.unanalysed,
    blocked: result.blocked,
    counts: result.counts,
  };
}

export function toDecisionFindingDto(f: DecisionFinding): DecisionFindingDto {
  return { ruleId: f.rule_id, severity: f.severity, message: f.message, decisionId: f.decision_id };
}

/** `findings` are the log's findings; only those naming this decision are attached. */
export function toDecisionDto(d: Decision, findings: DecisionFinding[]): DecisionDto {
  const own = findings.filter((f) => f.decision_id === d.id);
  return {
    id: d.id,
    title: d.title,
    status: d.status,
    date: d.date,
    decisionMaker: d.decision_maker,
    context: d.context,
    optionsConsidered: d.options_considered ?? [],
    decision: d.decision,
    rationale: d.rationale,
    consequences: d.consequences,
    affectedElements: d.affected_elements,
    supersedes: d.supersedes ?? [],
    supersededBy: d.superseded_by,
    relatedChangeSets: d.related_change_sets ?? [],
    evidenceIds: d.evidence_ids ?? [],
    createdBy: d.created_by,
    createdAt: d.created_at,
    reviews: (d.reviews ?? []).map((r) => ({ id: r.id, action: r.action, actor: r.actor, at: r.at, rationale: r.rationale, contentHash: r.content_hash })),
    valid: !own.some((f) => f.severity === "ERROR"),
    findings: own.map(toDecisionFindingDto),
  };
}

export function toDecisionListDto(log: { decisions: Decision[]; findings: DecisionFinding[] }): DecisionListDto {
  return { decisions: log.decisions.map((d) => toDecisionDto(d, log.findings)), findings: log.findings.map(toDecisionFindingDto) };
}

export function toProjectDto(v: { project?: Project; findings: ProjectFinding[] }): ProjectDto {
  const p = v.project;
  return {
    ...(p
      ? {
          project: {
            id: p.id,
            name: p.name,
            ...(p.description !== undefined ? { description: p.description } : {}),
            ...(p.business_domain !== undefined ? { businessDomain: p.business_domain } : {}),
            owner: p.owner,
            objectives: p.objectives,
            status: p.status,
            scope: p.scope,
            ...(p.template !== undefined ? { template: p.template } : {}),
            ...(p.created_by !== undefined ? { createdBy: p.created_by } : {}),
            ...(p.created_at !== undefined ? { createdAt: p.created_at } : {}),
            ...(p.updated_by !== undefined ? { updatedBy: p.updated_by } : {}),
            ...(p.updated_at !== undefined ? { updatedAt: p.updated_at } : {}),
          },
        }
      : {}),
    findings: v.findings.map((f) => ({ ruleId: f.rule_id, severity: f.severity, message: f.message })),
  };
}
