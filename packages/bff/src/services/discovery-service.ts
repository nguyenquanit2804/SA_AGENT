// Discovery: scans source trees (folders or cloned repos), asks the engine for a proposed change set, saves it in
// the workspace (status proposed) and dry-runs it. Never applies anything.
// With `ai: true` the configured AI provider suggests elements instead; the engine grounds every suggestion
// against the scanned files, and the result is an ordinary proposed change set (created_by ai:<provider>).
import {
  AiResponseError,
  checkChangeSet,
  proposeChangeSet,
  discoverWithAi,
  quickReverseEngineer,
  type QuickReResult,
  type QuickRunSummary,
  type AiCoverage,
  type AiDiscoveryResult,
  type AiProvider,
  type ChangeReport,
  type DiscoveryResult,
  type Lifecycle,
  type ScanResult,
} from "@sa-agent/engine";
import { generate } from "./generate.js";
import type { Generated } from "@sa-agent/engine";
import { BadGatewayError, ForbiddenError } from "../domain/errors.js";
import type { SourceRepository } from "../repositories/source-repository.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export type DiscoverInput = { sources: string[]; changeSetId?: string; profile?: Lifecycle; createdBy?: string; ai?: boolean };
export type AiInfo = { kind: string; model?: string; endpoint?: string };
export type AiOutcome = Omit<AiDiscoveryResult, "changeSet" | "existing"> & { files: number; truncated: string[]; coverage: AiCoverage };
/**
 * Documents and diagrams as they would be if the proposed change set were applied. Computed in
 * memory only: nothing is written to the model or docs, so no approval is needed to look at it.
 */
export type Preview = Pick<Generated, "deliverables" | "validation" | "views">;
export type DiscoverOutcome = { result: DiscoveryResult; report?: ChangeReport; ai?: AiOutcome; preview?: Preview };

/** The AI provider the server was started with (env ARCHI_AI_*), or none: AI discovery is off. */
export type AiSetup = { provider: AiProvider; info: AiInfo };

export class DiscoveryService {
  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly sources: SourceRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly ai?: AiSetup,
  ) {}

  aiStatus(): { enabled: boolean } & Partial<AiInfo> {
    return this.ai ? { enabled: true, ...this.ai.info } : { enabled: false };
  }

  async discover(ws: string, input: DiscoverInput): Promise<DiscoverOutcome> {
    if (input.ai && !this.ai) throw new ForbiddenError("Máy chủ chưa cấu hình AI (ARCHI_AI_PROVIDER).", { code: "AI_DISABLED" });
    const model = this.workspaces.loadModel(ws);
    const { store, findings } = this.workspaces.loadEvidence(ws);
    const scans: ScanResult[] = [];
    for (const s of input.sources) scans.push(await this.sources.scan(s));

    let result: DiscoveryResult;
    let ai: AiOutcome | undefined;
    if (input.ai) {
      let r: Awaited<ReturnType<typeof discoverWithAi>>;
      try {
        r = await discoverWithAi(model, scans, this.ai!.provider, { now: this.now().toISOString(), changeSetId: input.changeSetId, store, createdBy: input.createdBy });
      } catch (e) {
        if (e instanceof AiResponseError) throw new BadGatewayError(`AI: ${e.message}`, { code: "AI_FAILED" });
        throw e;
      }
      const a = r.ai;
      ai = { provider: a.provider, dropped: a.dropped, questions: a.questions, files: a.prompt.files, truncated: a.prompt.truncated, coverage: a.coverage };
      result = { ...r.deterministic, changeSet: r.changeSet, existing: [...r.deterministic.existing, ...a.existing.map((e) => ({ ...e, path: "" }))] };
    } else {
      result = proposeChangeSet(model, scans, { now: this.now().toISOString(), changeSetId: input.changeSetId, createdBy: input.createdBy, store });
    }
    if (!result.changeSet) return { result, ai, preview: tryPreview(model) };
    const { after, ...report } = checkChangeSet(model, result.changeSet, { profile: input.profile ?? "draft", store, storeFindings: findings });
    this.workspaces.saveChangeSet(ws, result.changeSet);
    return { result, report, ai, preview: tryPreview(after) };
  }

  /**
   * Quick RE: scan → read (+ AI) → keep what passes the checks → documents, with no approval.
   * Writes only `<ws>/quick-re/<run>/`; the official model, change sets, docs, baselines and audit stay as they are.
   */
  async quickRe(ws: string, input: { sources: string[]; ai?: boolean }): Promise<QuickReOutcome> {
    if (input.ai && !this.ai) throw new ForbiddenError("Máy chủ chưa cấu hình AI (ARCHI_AI_PROVIDER).", { code: "AI_DISABLED" });
    const model = this.workspaces.loadModel(ws);
    const { store, findings } = this.workspaces.loadEvidence(ws);
    const scans: ScanResult[] = [];
    for (const s of input.sources) scans.push(await this.sources.scan(s));
    let r: QuickReResult;
    try {
      const now = this.now().toISOString();
      // Milliseconds in the id, so two runs in the same second get separate folders.
      r = await quickReverseEngineer(model, scans, input.ai ? this.ai!.provider : undefined, { now, runId: `QRE-${now.replace(/\D/g, "").slice(0, 17)}`, store });
    } catch (e) {
      if (e instanceof AiResponseError) throw new BadGatewayError(`AI: ${e.message}`, { code: "AI_FAILED" });
      throw e;
    }
    const folder = this.workspaces.saveQuickRun(ws, r.runId, r.files);
    let ai: AiOutcome | undefined;
    if (r.ai) {
      const a = r.ai;
      ai = { provider: a.provider, dropped: a.dropped, questions: a.questions, files: a.prompt.files, truncated: a.prompt.truncated, coverage: a.coverage };
    }
    const result: DiscoveryResult = {
      ...r.deterministic,
      changeSet: r.changeSet,
      existing: [...r.deterministic.existing, ...(r.ai?.existing ?? []).map((e) => ({ ...e, path: "" }))],
    };
    const report = r.changeSet ? (({ after: _a, ...rep }) => rep)(checkChangeSet(model, r.changeSet, { profile: "draft", store, storeFindings: findings })) : undefined;
    const preview = r.generated ? { deliverables: r.generated.deliverables.map((d) => ({ ...d, content: r.files.find((f) => f.path === d.path)?.content ?? d.content })), validation: r.generated.validation, views: r.generated.views } : undefined;
    return { result, report, ai, preview, run: { id: r.runId, folder, files: r.files.map((f) => f.path), applied: r.applied, dropped: r.dropped } };
  }

  /** Past Quick RE runs of a workspace, newest first, with the run.json summary when readable. */
  listQuickRuns(ws: string): QuickRunListItem[] {
    return this.workspaces.listQuickRuns(ws).map((r) => ({ id: r.id, summary: asSummary(r.summary) }));
  }

  /** Every text file of one run (documents, views, model, change set, report). Read only. */
  getQuickRun(ws: string, runId: string): QuickRunFiles {
    const files = this.workspaces.readQuickRun(ws, runId);
    const raw = files.find((f) => f.path === "run.json");
    let summary: QuickRunSummary | undefined;
    try {
      summary = raw ? asSummary(JSON.parse(raw.content)) : undefined;
    } catch {
      summary = undefined;
    }
    return { id: runId, summary, files: files.filter((f) => f.path !== "run.json") };
  }
}

export type QuickRunListItem = { id: string; summary?: QuickRunSummary };
export type QuickRunFiles = { id: string; summary?: QuickRunSummary; files: { path: string; content: string }[] };

export type QuickReOutcome = { result: DiscoveryResult; report?: ChangeReport; ai?: AiOutcome; preview?: Preview; run: { id: string; folder: string; files: string[]; applied: string[]; dropped: QuickReResult["dropped"] } };

function asSummary(x: unknown): QuickRunSummary | undefined {
  const s = x as Partial<QuickRunSummary> | undefined;
  return s && typeof s.id === "string" && typeof s.counts === "object" && Array.isArray(s.views) ? (s as QuickRunSummary) : undefined;
}

/** Undefined when the model (with the proposal) does not pass the schema; the UI then shows findings only. */
function tryPreview(model: unknown): Preview | undefined {
  try {
    const { deliverables, validation, views } = generate(model);
    return { deliverables, validation, views };
  } catch {
    return undefined;
  }
}
