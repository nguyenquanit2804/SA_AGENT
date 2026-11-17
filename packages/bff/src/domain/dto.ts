// Response shapes for the SA Workbench UI (UI-context/prototype). Field names follow the
// prototype's state object so the UI can swap its mock data for these responses unchanged;
// the engine's own names are kept alongside where the prototype abbreviates them.

export type Severity = "ERROR" | "WARN" | "INFO";

export type WorkspaceDto = { id: string; name?: string; lifecycle?: string; error?: string };

export type ModelDto = {
  id: string;
  name: string;
  lifecycle: string;
  /** Model fingerprint (same as `archi doc`); absent when the model fails its schema. */
  fingerprint?: string;
  counts: Record<string, number>;
  /** The raw model as loaded (entities by collection, relationships). */
  model: unknown;
};

/** Prototype `findings[]` item. */
export type FindingDto = {
  id: string;
  sev: Severity;
  /** Rule family, e.g. MOD-REF (the prototype's `rule`). */
  rule: string;
  /** Full rule ID, e.g. MOD-REF-001. */
  ruleId: string;
  msg: string;
  /** First affected element ID; "" for model-level findings. */
  el: string;
  refs: { type: string; id: string }[];
  status: "open";
};

export type ValidationDto = {
  profile: string;
  passed: boolean;
  semanticChecksRun: boolean;
  counts: { ERROR: number; WARN: number; INFO: number };
  findings: FindingDto[];
};

/** Prototype `changes[]` item (a ProposedModelChange). */
export type ChangeDto = {
  id: string;
  op: "ADD" | "MODIFY" | "REMOVE";
  kind: string;
  /** "ID · Name". */
  target: string;
  targetId: string;
  parent: string;
  desc: string;
  /** Unified-style lines: "+ key: value" / "- key: value". */
  diff: string;
  as: string[];
  ev: string[];
  /** Result of the last check; "unchecked" when the list was built without one. */
  val: "pass" | "warn" | "fail" | "unchecked";
  status: string;
  warn?: string;
  /** Current per-change verdict; "pending" when none counts (none yet, or the change was edited since). */
  item: { state: "pending" | "accept" | "reject" | "clarify"; review?: ItemReviewDto };
};

/** One per-change verdict in a change set's `item_reviews`. */
export type ItemReviewDto = {
  id: string;
  changeId: string;
  verdict: "accept" | "reject" | "clarify";
  actor: string;
  at: string;
  rationale?: string;
};

export type ItemReviewOutcomeDto = { review: ItemReviewDto; previous: string; changeSet: ChangeSetDto };

export type ChangeSetSummaryDto = {
  id: string;
  status: string;
  createdBy?: string;
  createdAt?: string;
  changes: number;
  /** Set when the file fails the change-set schema. */
  error?: string;
};

export type ChangeSetDto = {
  id: string;
  projectId: string;
  status: string;
  baseVersion: string;
  createdBy: string;
  createdAt: string;
  reviewedBy?: string;
  approvedBy?: string;
  appliedVersion?: string;
  reviews: ReviewDto[];
  /** Every per-change verdict, oldest first (history; `changes[].item` holds the current one). */
  itemReviews: ItemReviewDto[];
  /** The latest approval matches the current content (engine `changeSetContentHash`). */
  approvalValid: boolean;
  changes: ChangeDto[];
  evidence: { artifacts: number; fragments: number; assertions: number };
};

export type ChangeReportDto = {
  passed: boolean;
  base: { current: string; matches: boolean };
  /** CHG-* findings about the change set; `el` is the change ID. */
  findings: FindingDto[];
  validationBefore: ValidationDto;
  validationAfter?: ValidationDto;
  introduced: FindingDto[];
  resolved: FindingDto[];
  deliverables: { path: string; state: string }[];
  newEvidence: { artifacts: string[]; fragments: string[]; assertions: string[] };
  resultFingerprint?: string;
};

export type CheckDto = { changeSet: ChangeSetDto; report: ChangeReportDto };

export type ApplyDto = CheckDto & { applied: boolean; written: string[] };

export type ViewDto = {
  viewId: string;
  title: string;
  /** Plain-language reason and what to add, when the model has nothing this view can draw (diagrams is then empty). */
  guidance?: string;
  diagrams: { path: string; flow?: string; mermaid: string }[];
};

export type DiffStatusDto = "added" | "changed" | "removed" | "unchanged";
/** Baseline `baseline` compared with the current model (engine diffModels). */
export type DiffDto = {
  baseline: number;
  from: { id: string; fingerprint: string };
  to: { id: string; fingerprint: string };
  identical: boolean;
  counts: Record<DiffStatusDto, number>;
  elements: {
    key: string;
    kind: "model" | "entity" | "relationship" | "topology";
    type: string;
    name?: string;
    status: DiffStatusDto;
    fields?: { field: string; before?: unknown; after?: unknown }[];
  }[];
};

export type DeliverableStateDto = {
  path: string;
  state: "current" | "stale" | "new" | "obsolete";
  editedOnDisk: boolean;
  changed: string[];
  added: string[];
  removed: string[];
};

export type DocStatusDto = {
  /** False until documents were generated once (no manifest yet). */
  generated: boolean;
  upToDate: boolean;
  generatedFrom?: { id: string; fingerprint: string; lifecycle: string };
  current: { id: string; fingerprint: string; lifecycle: string };
  deliverables: DeliverableStateDto[];
};

export type DocGenerateDto = { written: string[]; fingerprint: string; validation: ValidationDto };

export type DiscoveryDto = {
  /** Undefined when nothing new was found; nothing is saved then. */
  changeSet?: ChangeSetDto;
  report?: ChangeReportDto;
  existing: { target: string; kind: string; path: string }[];
  observations: { predicate: string; value: string; paths: string[] }[];
  unanalysed: { path: string; category: string }[];
  blocked: { path: string; reason: string }[];
  counts: { scanned: number; included: number; excluded: number };
  /** Present for AI-assisted discovery: what the engine refused, open questions, what was sent. */
  ai?: AiDiscoveryDto;
  /** SAD, RTM and diagrams with the proposal applied in memory (draft, not approved); absent if the model fails its schema. */
  preview?: PreviewDto;
};

/** run.json of a Quick RE run (engine QuickRunSummary). */
export type QuickRunSummaryDto = {
  id: string;
  created_at: string;
  reviewed: false;
  ai?: string;
  counts: { scanned: number; included: number; proposed: number; applied: number; dropped: number; questions: number; errors: number; warnings: number };
  views: { key: string; title: string; hasContent: boolean; guidance?: string }[];
};
export type QuickRunListItemDto = { id: string; summary?: QuickRunSummaryDto };
export type QuickRunDto = { id: string; summary?: QuickRunSummaryDto; files: { path: string; content: string }[] };

/** Quick RE run: DiscoveryDto plus where the unreviewed documents were written. */
export type QuickReDto = DiscoveryDto & {
  run: { id: string; folder: string; files: string[]; applied: string[]; dropped: { change_id: string; target: string; reasons: string[] }[] };
};

export type PreviewDto = {
  files: { path: string; content: string }[];
  errors: number;
  warnings: number;
  /** Per view: whether it has anything to draw, and plain-language guidance when it does not. */
  views: { key: string; title: string; hasContent: boolean; guidance?: string }[];
};

export type AiDiscoveryDto = {
  provider: string;
  dropped: { item: string; reason: string }[];
  questions: string[];
  /** Files sent in the prompt, and files left out because of the character limit. */
  files: number;
  truncated: string[];
  /** One entry per AI call (chunk of sources read in parallel), and readable files never sent. */
  coverage: {
    chunks: { index: number; label: string; files: number; chars: number; ok: boolean; error?: string; elements: number; relationships: number }[];
    sent: number;
    skipped: { file: string; reason: string }[];
  };
};

/** GET /api/ai: the provider configured on the server, never a key. */
export type AiStatusDto = { enabled: boolean; kind?: string; model?: string; endpoint?: string };

/** One decision recorded in a change set's `reviews`. */
export type ReviewDto = {
  id: string;
  action: "submit" | "approve" | "reject" | "request_changes";
  actor: string;
  at: string;
  rationale?: string;
  contentHash?: string;
  modelVersion?: string;
};

export type ReviewOutcomeDto = { review: ReviewDto; changeSet: ChangeSetDto; report?: ChangeReportDto };

export type GovernanceDto = {
  /** False when the workspace has no governance.yaml: nobody can approve yet. */
  configured: boolean;
  approvers: string[];
};

export type BaselineDto = {
  id: string;
  version: number;
  parentVersion?: number;
  fingerprint: string;
  checksum: string;
  approvedBy: string;
  approvedAt: string;
  rationale: string;
  changeSetIds: string[];
  validation: { profile: string; errors: number; warnings: number };
};

export type PublishDto = { baseline: BaselineDto; validation: ValidationDto };

export type BaselineVerifyDto = { version: number; intact: boolean; matchesCurrent?: boolean; problems: string[] };

export type AuditEntryDto = {
  at: string;
  actor: string;
  action: string;
  target: { type: string; id: string };
  version?: string;
  rationale?: string;
  details?: Record<string, unknown>;
};

export type AuditDto = {
  entries: AuditEntryDto[];
  /** Schema or hash-chain breaks; non-empty means the log was edited. */
  problems: { line: number; message: string }[];
  intact: boolean;
};

export type DecisionFindingDto = { ruleId: string; severity: "ERROR" | "WARNING"; message: string; decisionId?: string };

export type DecisionReviewDto = { id: string; action: string; actor: string; at: string; rationale?: string; contentHash?: string };

export type DecisionDto = {
  id: string;
  title: string;
  status: "proposed" | "accepted" | "rejected" | "superseded";
  date?: string;
  decisionMaker?: string;
  context: string;
  optionsConsidered: { name: string; summary?: string }[];
  decision: string;
  rationale: string[];
  consequences: string[];
  affectedElements: string[];
  supersedes: string[];
  supersededBy?: string;
  relatedChangeSets: string[];
  evidenceIds: string[];
  createdBy: string;
  createdAt: string;
  reviews: DecisionReviewDto[];
  /** False when the record fails a DEC-* check with an error (e.g. edited after acceptance). */
  valid: boolean;
  findings: DecisionFindingDto[];
};

export type DecisionListDto = { decisions: DecisionDto[]; findings: DecisionFindingDto[] };

export type DecideOutcomeDto = { decision: DecisionDto; superseded: string[] };

export type ProjectFindingDto = { ruleId: string; severity: "ERROR" | "WARNING"; message: string };

export type ProjectInfoDto = {
  id: string;
  name: string;
  description?: string;
  businessDomain?: string;
  owner: string;
  objectives: string[];
  status: "active" | "on-hold" | "completed" | "archived";
  scope: { systems: string[]; applications: string[]; flows: string[]; environments: string[]; constraints: string[] };
  template?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
};

/** `project` is absent when the workspace has no project.yaml yet. */
export type ProjectDto = { project?: ProjectInfoDto; findings: ProjectFindingDto[]; changed?: string[] };
