// Client for the BFF under /api (same origin). Types mirror packages/bff/src/domain/dto.ts;
// keep them in sync when a DTO changes.

export type Severity = "ERROR" | "WARN" | "INFO";
export type Profile = "draft" | "review" | "approved";

export type WorkspaceDto = { id: string; name?: string; lifecycle?: string; error?: string };
export type ModelDto = { id: string; name: string; lifecycle: string; fingerprint?: string; counts: Record<string, number>; model: unknown };

export type FindingDto = {
  id: string;
  sev: Severity;
  rule: string;
  ruleId: string;
  msg: string;
  el: string;
  refs: { type: string; id: string }[];
  status: "open";
};
export type ValidationDto = {
  profile: string;
  passed: boolean;
  semanticChecksRun: boolean;
  counts: Record<Severity, number>;
  findings: FindingDto[];
};

export type ChangeDto = {
  id: string;
  op: "ADD" | "MODIFY" | "REMOVE";
  kind: string;
  target: string;
  targetId: string;
  parent: string;
  desc: string;
  diff: string;
  as: string[];
  ev: string[];
  val: "pass" | "warn" | "fail" | "unchecked";
  status: string;
  warn?: string;
  /** Current per-change verdict; "pending" when none counts. */
  item: { state: ItemState; review?: ItemReviewDto };
};
export type ItemVerdict = "accept" | "reject" | "clarify";
export type ItemState = "pending" | ItemVerdict;
export type ItemReviewDto = { id: string; changeId: string; verdict: ItemVerdict; actor: string; at: string; rationale?: string };
export type ItemReviewOutcomeDto = { review: ItemReviewDto; previous: string; changeSet: ChangeSetDto };
export type ChangeSetSummaryDto = { id: string; status: string; createdBy?: string; createdAt?: string; changes: number; error?: string };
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
  /** The latest approval matches the current content. */
  approvalValid: boolean;
  changes: ChangeDto[];
  evidence: { artifacts: number; fragments: number; assertions: number };
  /** Every per-change verdict, oldest first. */
  itemReviews: ItemReviewDto[];
};
export type ReviewAction = "submit" | "approve" | "reject" | "request_changes";
export type ReviewDto = {
  id: string;
  action: ReviewAction;
  actor: string;
  at: string;
  rationale?: string;
  contentHash?: string;
  modelVersion?: string;
};
export type ChangeReportDto = {
  passed: boolean;
  base: { current: string; matches: boolean };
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

export type ViewDto = { viewId: string; title: string; guidance?: string; diagrams: { path: string; flow?: string; mermaid: string }[] };

export type DiffStatusDto = "added" | "changed" | "removed" | "unchanged";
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
  generated: boolean;
  upToDate: boolean;
  generatedFrom?: { id: string; fingerprint: string; lifecycle: string };
  current: { id: string; fingerprint: string; lifecycle: string };
  deliverables: DeliverableStateDto[];
};
export type DocGenerateDto = { written: string[]; fingerprint: string; validation: ValidationDto };

export type DiscoveryDto = {
  changeSet?: ChangeSetDto;
  report?: ChangeReportDto;
  existing: { target: string; kind: string; path: string }[];
  observations: { predicate: string; value: string; paths: string[] }[];
  unanalysed: { path: string; category: string }[];
  blocked: { path: string; reason: string }[];
  counts: { scanned: number; included: number; excluded: number };
  ai?: AiDiscoveryDto;
  /** SAD, RTM and diagrams with the proposal applied in memory (draft, not approved); absent if the model fails its schema. */
  preview?: PreviewDto;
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
  files: number;
  truncated: string[];
  /** One entry per AI call (chunk of sources read in parallel), and readable files never sent. */
  coverage: {
    chunks: { index: number; label: string; files: number; chars: number; ok: boolean; error?: string; elements: number; relationships: number }[];
    sent: number;
    skipped: { file: string; reason: string }[];
  };
};

export type AiStatusDto = { enabled: boolean; kind?: string; model?: string; endpoint?: string };

/** Quick RE run: DiscoveryDto plus where the unreviewed documents were written (bff QuickReDto). */
export type QuickReDto = DiscoveryDto & {
  run: { id: string; folder: string; files: string[]; applied: string[]; dropped: { change_id: string; target: string; reasons: string[] }[] };
};

/** run.json of a Quick RE run (bff QuickRunSummaryDto). */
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

export type ReviewOutcomeDto = { review: ReviewDto; changeSet: ChangeSetDto; report?: ChangeReportDto };
export type GovernanceDto = {
  configured: boolean;
  /** governance.yaml has `members`: role-based, deny-by-default. */
  rbac: boolean;
  approvers: string[];
  members: { id: string; roles: string[]; expiresAt?: string; active: boolean }[];
  me?: { actor: string; roles: string[]; permissions: string[] };
  authenticated: boolean;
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
export type AuditDto = { entries: AuditEntryDto[]; problems: { line: number; message: string }[]; intact: boolean };

export type DecisionStatus = "proposed" | "accepted" | "rejected" | "superseded";
export type DecisionAction = "accept" | "reject";
export type DecisionFindingDto = { ruleId: string; severity: "ERROR" | "WARNING"; message: string; decisionId?: string };
export type DecisionReviewDto = { id: string; action: string; actor: string; at: string; rationale?: string; contentHash?: string };
export type DecisionDto = {
  id: string;
  title: string;
  status: DecisionStatus;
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
export type ProjectStatus = "active" | "on-hold" | "completed" | "archived";
export type ProjectInfoDto = {
  id: string;
  name: string;
  description?: string;
  businessDomain?: string;
  owner: string;
  objectives: string[];
  status: ProjectStatus;
  scope: { systems: string[]; applications: string[]; flows: string[]; environments: string[]; constraints: string[] };
  template?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
};
/** `project` is absent when the workspace has no project.yaml yet. */
export type ProjectDto = { project?: ProjectInfoDto; findings: ProjectFindingDto[]; changed?: string[] };
/** Body of POST …/project and …/project/update; snake_case as in project.yaml. */
export type ProjectBody = {
  actor: string;
  rationale?: string;
  id?: string;
  name?: string;
  owner?: string;
  description?: string;
  business_domain?: string;
  status?: ProjectStatus;
  objectives?: string[];
  scope?: { systems?: string[]; applications?: string[]; flows?: string[]; environments?: string[]; constraints?: string[] };
};
/** Body of POST …/decisions; field names follow the YAML record (snake_case). */
export type ProposeDecisionBody = {
  actor: string;
  title: string;
  context: string;
  decision: string;
  options_considered?: { name: string; summary?: string }[];
  rationale?: string[];
  consequences?: string[];
  affected_elements?: string[];
  supersedes?: string[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Caller identity sent with every request: a bearer token when the server has token auth, else the declared actor. */
const auth: { token?: string; actor?: string } = {};
export function setAuth(next: { token?: string; actor?: string }): void {
  auth.token = next.token?.trim() || undefined;
  auth.actor = next.actor?.trim() || undefined;
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = method === "POST" ? { "Content-Type": "application/json" } : {};
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  else if (auth.actor && /^[\w.@:/-]{1,128}$/.test(auth.actor)) headers["X-Archi-Actor"] = auth.actor;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string; details?: unknown } } | undefined)?.error;
    throw new ApiError(res.status, err?.code ?? "HTTP", err?.message ?? `HTTP ${res.status}`, err?.details);
  }
  return json as T;
}

const ws = (id: string) => `/workspaces/${encodeURIComponent(id)}`;

export const api = {
  workspaces: () => request<WorkspaceDto[]>("GET", "/workspaces"),
  createWorkspace: (name: string) => request<WorkspaceDto>("POST", "/workspaces", { name }),
  model: (w: string) => request<ModelDto>("GET", `${ws(w)}/model`),
  validate: (w: string, profile?: Profile) => request<ValidationDto>("POST", `${ws(w)}/validate`, { profile }),
  view: (w: string, viewId: string) => request<ViewDto>("GET", `${ws(w)}/views/${encodeURIComponent(viewId)}`),
  aiStatus: () => request<AiStatusDto>("GET", "/ai"),
  discover: (w: string, sources: string[], changeSetId?: string, ai?: boolean) =>
    request<DiscoveryDto>("POST", `${ws(w)}/discover`, { sources, changeSetId, ai: ai || undefined }),
  quickRe: (w: string, sources: string[], ai?: boolean) => request<QuickReDto>("POST", `${ws(w)}/quick-re`, { sources, ai: ai || undefined }),
  quickRuns: (w: string) => request<QuickRunListItemDto[]>("GET", `${ws(w)}/quick-re`),
  quickRun: (w: string, id: string) => request<QuickRunDto>("GET", `${ws(w)}/quick-re/${encodeURIComponent(id)}`),
  changeSets: (w: string) => request<ChangeSetSummaryDto[]>("GET", `${ws(w)}/changesets`),
  changeSet: (w: string, id: string) => request<ChangeSetDto>("GET", `${ws(w)}/changesets/${encodeURIComponent(id)}`),
  check: (w: string, id: string, profile?: Profile) =>
    request<CheckDto>("POST", `${ws(w)}/changesets/${encodeURIComponent(id)}/check`, { profile }),
  apply: (w: string, id: string, profile?: Profile, actor?: string) =>
    request<ApplyDto>("POST", `${ws(w)}/changesets/${encodeURIComponent(id)}/apply`, { profile, actor }),
  review: (w: string, id: string, action: ReviewAction, actor: string, rationale?: string, profile?: Profile) =>
    request<ReviewOutcomeDto>("POST", `${ws(w)}/changesets/${encodeURIComponent(id)}/review`, { action, actor, rationale, profile }),
  reviewItem: (w: string, id: string, changeId: string, verdict: ItemVerdict, actor: string, rationale?: string) =>
    request<ItemReviewOutcomeDto>("POST", `${ws(w)}/changesets/${encodeURIComponent(id)}/items`, { changeId, verdict, actor, rationale }),
  governance: (w: string) => request<GovernanceDto>("GET", `${ws(w)}/governance`),
  baselines: (w: string) => request<BaselineDto[]>("GET", `${ws(w)}/baselines`),
  publish: (w: string, actor: string, rationale: string) => request<PublishDto>("POST", `${ws(w)}/baselines`, { actor, rationale }),
  verifyBaseline: (w: string, version: number) => request<BaselineVerifyDto>("GET", `${ws(w)}/baselines/${version}/verify`),
  audit: (w: string) => request<AuditDto>("GET", `${ws(w)}/audit`),
  diff: (w: string, baseline?: number) => request<DiffDto>("GET", `${ws(w)}/diff${baseline ? `?baseline=${baseline}` : ""}`),
  decisions: (w: string) => request<DecisionListDto>("GET", `${ws(w)}/decisions`),
  proposeDecision: (w: string, body: ProposeDecisionBody) => request<DecisionDto>("POST", `${ws(w)}/decisions`, body),
  decide: (w: string, id: string, action: DecisionAction, actor: string, rationale?: string) =>
    request<DecideOutcomeDto>("POST", `${ws(w)}/decisions/${encodeURIComponent(id)}/decide`, { action, actor, rationale }),
  project: (w: string) => request<ProjectDto>("GET", `${ws(w)}/project`),
  createProject: (w: string, body: ProjectBody) => request<ProjectDto>("POST", `${ws(w)}/project`, body),
  updateProject: (w: string, body: ProjectBody) => request<ProjectDto>("POST", `${ws(w)}/project/update`, body),
  docStatus: (w: string) => request<DocStatusDto>("GET", `${ws(w)}/docs/status`),
  generateDocs: (w: string, profile?: Profile) => request<DocGenerateDto>("POST", `${ws(w)}/docs/generate`, { profile }),
};
