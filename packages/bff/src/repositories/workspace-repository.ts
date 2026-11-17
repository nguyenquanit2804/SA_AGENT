// Persistence for workspaces laid out as `<root>/<ws>/{model,evidence,changes,docs}`. The only
// layer that knows file paths; every read and write goes through @sa-agent/engine.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  GovernanceError,
  ModelLoadError,
  applyChangeSet,
  approverIds,
  type Governance,
  baselineFileName,
  baselineModel,
  type ArchitectureModel,
  listBaselines,
  loadGovernance,
  publishBaseline,
  readAudit,
  reviewChangeSet,
  reviewChangeItem,
  verifyBaseline,
  type ChangeItemReview,
  type ItemVerdict,
  checkDecisions,
  createDecision,
  decideDecision,
  loadDecisions,
  modelElementIds,
  type DecideResult,
  type Decision,
  type DecisionAction,
  type DecisionDraft,
  type DecisionFinding,
  type AuditReport,
  type BaselineRecord,
  type BaselineVerification,
  type ReviewAction,
  type ReviewResult,
  type ValidationResult,
  changeSetYaml,
  deliverableStatus,
  loadChangeSet,
  loadEvidence,
  loadModel,
  readManifest,
  writeDeliverables,
  type ApplyResult,
  type ChangeSet,
  type Generated,
  type Lifecycle,
  type Manifest,
  type StatusReport,
  createProject,
  loadProject,
  updateProject,
  type Project,
  type ProjectPatch,
  type ProjectUpdate,
} from "@sa-agent/engine";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from "../domain/errors.js";
import { SAFE_ID, type Evidence, type StoredChangeSet } from "../domain/workspace.js";

export interface WorkspaceRepository {
  list(): string[];
  /** New empty draft workspace named `name`; returns its ID (a slug of the name, made unique). */
  create(name: string): string;
  loadModel(ws: string): unknown;
  loadEvidence(ws: string): Evidence;
  listChangeSets(ws: string): StoredChangeSet[];
  findChangeSet(ws: string, id: string): StoredChangeSet;
  /** Writes `<ws>/changes/<id>.yaml`; refuses an ID that is already taken. */
  saveChangeSet(ws: string, changeSet: ChangeSet): StoredChangeSet;
  /** Checks and applies through the engine, which writes model, evidence and the change set itself. */
  applyChangeSet(ws: string, id: string, profile?: Lifecycle, actor?: string): ApplyResult;
  /** Records a review decision in the change-set file and the audit log (engine enforces policy). */
  reviewChangeSet(ws: string, id: string, review: { action: ReviewAction; actor: string; rationale?: string; profile?: Lifecycle }): ReviewResult;
  /** Records a verdict on one change of a change set (accept / reject / clarify) and audits it. */
  reviewChangeItem(ws: string, id: string, item: { changeId: string; verdict: ItemVerdict; actor: string; rationale?: string }): { record: ChangeItemReview; previous: string };
  /** Approver IDs from `<ws>/governance.yaml` (approvers + members with the approver right); empty when the file is missing. */
  approvers(ws: string): string[];
  /** Parsed `<ws>/governance.yaml`; undefined when the file is missing. */
  governance(ws: string): Governance | undefined;
  listBaselines(ws: string): BaselineRecord[];
  publishBaseline(ws: string, actor: string, rationale: string): { record: BaselineRecord; validation: ValidationResult };
  verifyBaseline(ws: string, version: number): BaselineVerification;
  /** Parsed model stored in baseline `version` (checksum verified). */
  baselineModel(ws: string, version: number): ArchitectureModel;
  readAudit(ws: string): AuditReport;
  /** Decision records in `<ws>/decisions`; undefined when the folder does not exist yet. */
  loadDecisions(ws: string): Decision[] | undefined;
  /** Every decision with the deterministic findings over the whole log (DEC-* rules). */
  decisionLog(ws: string): { decisions: Decision[]; findings: DecisionFinding[] };
  createDecision(ws: string, draft: DecisionDraft, actor: string): Decision;
  decideDecision(ws: string, id: string, decision: { action: DecisionAction; actor: string; rationale?: string }): DecideResult;
  /** `<ws>/project.yaml`; undefined when missing. */
  loadProject(ws: string): Project | undefined;
  createProject(ws: string, fields: Pick<Project, "id" | "name" | "owner"> & ProjectPatch, actor: string, rationale?: string): Project;
  updateProject(ws: string, patch: ProjectPatch, actor: string, rationale?: string): ProjectUpdate;
  readManifest(ws: string): Manifest | undefined;
  docStatus(ws: string, manifest: Manifest, generated: Generated): StatusReport;
  writeDeliverables(ws: string, generated: Generated): string[];
  /** Writes a Quick RE run to `<ws>/quick-re/<runId>/`; never touches model, changes, docs or audit. Returns the relative folder. */
  saveQuickRun(ws: string, runId: string, files: { path: string; content: string }[]): string;
  /** Past Quick RE runs, newest first: the parsed run.json of each (undefined when missing or unreadable). */
  listQuickRuns(ws: string): { id: string; summary?: unknown }[];
  /** Every text file of one run, relative paths with forward slashes. */
  readQuickRun(ws: string, runId: string): { path: string; content: string }[];
}

const CHANGE_FILE = /\.ya?ml$/i;

export class FsWorkspaceRepository implements WorkspaceRepository {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  list(): string[] {
    if (!existsSync(this.root)) return [];
    return readdirSync(this.root)
      .filter((name) => SAFE_ID.test(name) && isDir(join(this.root, name, "model")))
      .sort();
  }

  create(name: string): string {
    const slug =
      name
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[đĐ]/g, "d")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "du-an";
    let id = slug;
    for (let n = 2; existsSync(join(this.root, id)); n++) id = `${slug}-${n}`;
    const model = join(this.root, id, "model");
    mkdirSync(model, { recursive: true });
    // JSON strings are valid YAML scalars, so the name needs no YAML library.
    writeFileSync(
      join(model, "model.yaml"),
      `model_version: "0.2"
metadata:
  id: ${id}
  name: ${JSON.stringify(name)}
  lifecycle: draft
`,
      { flag: "wx" },
    );
    return id;
  }

  loadModel(ws: string): unknown {
    return this.wrap(() => loadModel(this.dirs(ws).model));
  }

  loadEvidence(ws: string): Evidence {
    return loadEvidence(this.dirs(ws).evidence);
  }

  listChangeSets(ws: string): StoredChangeSet[] {
    const { changes } = this.dirs(ws);
    if (!isDir(changes)) return [];
    return readdirSync(changes)
      .filter((name) => CHANGE_FILE.test(name))
      .sort()
      .map((fileName) => {
        let raw: unknown;
        try {
          raw = loadChangeSet(join(changes, fileName));
        } catch (e) {
          raw = { error: (e as Error).message };
        }
        const id = (raw as { id?: unknown })?.id;
        return { id: typeof id === "string" ? id : fileName.replace(CHANGE_FILE, ""), fileName, raw };
      });
  }

  findChangeSet(ws: string, id: string): StoredChangeSet {
    if (!SAFE_ID.test(id)) throw new BadRequestError(`Mã change set không hợp lệ: "${id}"`);
    const found = this.listChangeSets(ws).filter((c) => c.id === id);
    if (found.length === 0) throw new NotFoundError(`Không có change set "${id}" trong workspace "${ws}"`);
    if (found.length > 1) throw new ConflictError(`Có ${found.length} file cùng mã change set "${id}": ${found.map((c) => c.fileName).join(", ")}`);
    return found[0]!;
  }

  saveChangeSet(ws: string, changeSet: ChangeSet): StoredChangeSet {
    if (!SAFE_ID.test(changeSet.id)) throw new BadRequestError(`Mã change set không hợp lệ: "${changeSet.id}"`);
    const { changes } = this.dirs(ws);
    const fileName = `${changeSet.id}.yaml`;
    if (existsSync(join(changes, fileName)) || this.listChangeSets(ws).some((c) => c.id === changeSet.id)) {
      throw new ConflictError(`Change set "${changeSet.id}" đã có trong workspace "${ws}"`);
    }
    mkdirSync(changes, { recursive: true });
    writeFileSync(join(changes, fileName), changeSetYaml(changeSet));
    return { id: changeSet.id, fileName, raw: JSON.parse(JSON.stringify(changeSet)) };
  }

  applyChangeSet(ws: string, id: string, profile?: Lifecycle, actor?: string): ApplyResult {
    const dirs = this.dirs(ws);
    const { fileName } = this.findChangeSet(ws, id);
    const result = this.wrap(() =>
      applyChangeSet(dirs.model, join(dirs.changes, fileName), {
        profile,
        evidenceDir: dirs.evidence,
        governance: loadGovernance(dirs.governance),
        ...(actor ? { audit: { file: dirs.audit, actor } } : {}),
      }),
    );
    // Report written files relative to the workspace, never as server paths.
    const prefix = resolve(dirs.root);
    return { ...result, written: result.written.map((f) => relativeTo(prefix, f)) };
  }

  reviewChangeSet(ws: string, id: string, review: { action: ReviewAction; actor: string; rationale?: string; profile?: Lifecycle }): ReviewResult {
    const dirs = this.dirs(ws);
    const { fileName } = this.findChangeSet(ws, id);
    return this.wrap(() =>
      reviewChangeSet(dirs.model, join(dirs.changes, fileName), {
        ...review,
        governance: loadGovernance(dirs.governance),
        evidenceDir: dirs.evidence,
        auditFile: dirs.audit,
      }),
    );
  }

  reviewChangeItem(ws: string, id: string, item: { changeId: string; verdict: ItemVerdict; actor: string; rationale?: string }): { record: ChangeItemReview; previous: string } {
    const dirs = this.dirs(ws);
    const { fileName } = this.findChangeSet(ws, id);
    return this.wrap(() =>
      reviewChangeItem(join(dirs.changes, fileName), {
        change_id: item.changeId,
        verdict: item.verdict,
        actor: item.actor,
        rationale: item.rationale,
        auditFile: dirs.audit,
      }),
    );
  }

  approvers(ws: string): string[] {
    return approverIds(this.governance(ws));
  }

  governance(ws: string): Governance | undefined {
    return this.wrap(() => loadGovernance(this.dirs(ws).governance));
  }

  listBaselines(ws: string): BaselineRecord[] {
    return this.wrap(() => listBaselines(this.dirs(ws).baselines));
  }

  publishBaseline(ws: string, actor: string, rationale: string): { record: BaselineRecord; validation: ValidationResult } {
    const dirs = this.dirs(ws);
    const { record, validation } = this.wrap(() =>
      publishBaseline(dirs.model, {
        baselinesDir: dirs.baselines,
        changesDir: dirs.changes,
        actor,
        rationale,
        governance: loadGovernance(dirs.governance),
        auditFile: dirs.audit,
        decisionsDir: dirs.decisions,
      }),
    );
    return { record, validation };
  }

  verifyBaseline(ws: string, version: number): BaselineVerification {
    const dirs = this.dirs(ws);
    const file = join(dirs.baselines, baselineFileName(version));
    if (!existsSync(file)) throw new NotFoundError(`Không có baseline v${version} trong workspace "${ws}"`);
    return this.wrap(() => verifyBaseline(file, dirs.model));
  }

  baselineModel(ws: string, version: number): ArchitectureModel {
    const dirs = this.dirs(ws);
    if (!existsSync(join(dirs.baselines, baselineFileName(version)))) throw new NotFoundError(`Không có baseline v${version} trong workspace "${ws}"`);
    return this.wrap(() => baselineModel(dirs.baselines, version));
  }

  readAudit(ws: string): AuditReport {
    return readAudit(this.dirs(ws).audit);
  }

  loadDecisions(ws: string): Decision[] | undefined {
    const { decisions } = this.dirs(ws);
    return isDir(decisions) ? loadDecisions(decisions).decisions : undefined;
  }

  decisionLog(ws: string): { decisions: Decision[]; findings: DecisionFinding[] } {
    const load = loadDecisions(this.dirs(ws).decisions);
    return { decisions: load.decisions, findings: checkDecisions(load, modelElementIds(this.loadModel(ws))) };
  }

  createDecision(ws: string, draft: DecisionDraft, actor: string): Decision {
    const dirs = this.dirs(ws);
    return this.wrap(() => createDecision(dirs.decisions, draft, { actor, auditFile: dirs.audit })).decision;
  }

  decideDecision(ws: string, id: string, d: { action: DecisionAction; actor: string; rationale?: string }): DecideResult {
    const dirs = this.dirs(ws);
    const elementIds = modelElementIds(this.loadModel(ws));
    return this.wrap(() =>
      decideDecision(dirs.decisions, id, { ...d, governance: loadGovernance(dirs.governance), elementIds, auditFile: dirs.audit }),
    );
  }

  loadProject(ws: string): Project | undefined {
    return this.wrap(() => loadProject(this.dirs(ws).project));
  }

  createProject(ws: string, fields: Pick<Project, "id" | "name" | "owner"> & ProjectPatch, actor: string, rationale?: string): Project {
    const dirs = this.dirs(ws);
    return this.wrap(() => createProject(dirs.project, fields, { actor, rationale, governance: loadGovernance(dirs.governance), auditFile: dirs.audit }));
  }

  updateProject(ws: string, patch: ProjectPatch, actor: string, rationale?: string): ProjectUpdate {
    const dirs = this.dirs(ws);
    return this.wrap(() => updateProject(dirs.project, patch, { actor, rationale, governance: loadGovernance(dirs.governance), auditFile: dirs.audit }));
  }

  readManifest(ws: string): Manifest | undefined {
    return readManifest(this.dirs(ws).docs);
  }

  docStatus(ws: string, manifest: Manifest, generated: Generated): StatusReport {
    return deliverableStatus(this.dirs(ws).docs, manifest, generated);
  }

  writeDeliverables(ws: string, generated: Generated): string[] {
    return writeDeliverables(this.dirs(ws).docs, generated).map((f) => `docs/${f}`);
  }

  /** Engine load errors name absolute files; strip the server's root before they reach a client. */
  private wrap<T>(fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (e instanceof GovernanceError) throw toDomainError(e, (t) => this.local(t));
      if (!(e instanceof ModelLoadError)) throw e;
      throw new UnprocessableError(this.local(e.message));
    }
  }

  /** Removes the server's root (as written in messages or inside JSON strings) from `text`. */
  private local(text: string): string {
    const forms = [this.root, this.root.replace(/\\/g, "/"), JSON.stringify(this.root).slice(1, -1)];
    return forms.reduce((m, r) => m.split(r + "\\\\").join("").split(r + "\\").join("").split(r + "/").join(""), text);
  }

  saveQuickRun(ws: string, runId: string, files: { path: string; content: string }[]): string {
    if (!SAFE_ID.test(runId)) throw new BadRequestError(`Mã lần chạy không hợp lệ: "${runId}"`);
    const dir = join(this.dirs(ws).root, "quick-re", runId);
    if (existsSync(dir)) throw new ConflictError(`Lần chạy Quick RE "${runId}" đã có`);
    for (const f of files) {
      // Paths come from the engine (SAD.md, views/V01.mmd…); refuse anything that could leave the folder.
      if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*\.[a-z]+$/.test(f.path) || f.path.includes("..")) throw new BadRequestError(`Tên file không hợp lệ: "${f.path}"`);
      const target = join(dir, ...f.path.split("/"));
      mkdirSync(join(target, ".."), { recursive: true });
      writeFileSync(target, f.content, { flag: "wx" });
    }
    return `${ws}/quick-re/${runId}`;
  }

  listQuickRuns(ws: string): { id: string; summary?: unknown }[] {
    const dir = join(this.dirs(ws).root, "quick-re");
    if (!isDir(dir)) return [];
    return readdirSync(dir)
      .filter((name) => SAFE_ID.test(name) && isDir(join(dir, name)))
      .sort()
      .reverse()
      .map((id) => {
        let summary: unknown;
        try {
          summary = JSON.parse(readFileSync(join(dir, id, "run.json"), "utf8"));
        } catch {
          summary = undefined;
        }
        return { id, summary };
      });
  }

  readQuickRun(ws: string, runId: string): { path: string; content: string }[] {
    if (!SAFE_ID.test(runId)) throw new BadRequestError(`Mã lần chạy không hợp lệ: "${runId}"`);
    const dir = join(this.dirs(ws).root, "quick-re", runId);
    if (!isDir(dir)) throw new NotFoundError(`Không có lần chạy Quick RE "${runId}" trong workspace "${ws}"`);
    const out: { path: string; content: string }[] = [];
    // Only plain files and folders written by saveQuickRun; symlinks are skipped so nothing outside is read.
    const walk = (abs: string, rel: string) => {
      for (const name of readdirSync(abs).sort()) {
        const p = join(abs, name);
        const st = lstatSync(p);
        const r = rel ? `${rel}/${name}` : name;
        if (st.isSymbolicLink()) continue;
        if (st.isDirectory()) walk(p, r);
        else if (st.isFile() && st.size <= 4 * 1024 * 1024 && /\.(md|mmd|ya?ml|json)$/i.test(name)) out.push({ path: r, content: readFileSync(p, "utf8") });
      }
    };
    walk(dir, "");
    return out;
  }

  private dirs(ws: string) {
    if (!SAFE_ID.test(ws)) throw new BadRequestError(`Mã workspace không hợp lệ: "${ws}"`);
    const root = join(this.root, ws);
    const model = join(root, "model");
    if (!isDir(model)) throw new NotFoundError(`Không có workspace "${ws}"`);
    return {
      root,
      model,
      evidence: join(root, "evidence"),
      changes: join(root, "changes"),
      docs: join(root, "docs"),
      governance: join(root, "governance.yaml"),
      audit: join(root, "audit.jsonl"),
      baselines: join(root, "baselines"),
      decisions: join(root, "decisions"),
      project: join(root, "project.yaml"),
    };
  }
}

/** Engine policy refusals as domain errors; the check report or validation travels in `details`. */
function toDomainError(e: GovernanceError, local: (text: string) => string): Error {
  const extra = e as GovernanceError & { report?: unknown; validation?: unknown; findings?: unknown };
  const raw =
    extra.report !== undefined
      ? { report: extra.report }
      : extra.validation !== undefined
        ? { validation: extra.validation }
        : extra.findings !== undefined
          ? { findings: extra.findings }
          : undefined;
  // Evidence-store findings name files by absolute path; strip the server root before it leaves.
  const details = raw && (JSON.parse(local(JSON.stringify(raw))) as Record<string, unknown>);
  switch (e.code) {
    case "FORBIDDEN":
    case "NO_GOVERNANCE":
      return new ForbiddenError(e.message, { code: e.code });
    case "INVALID_STATE":
      return new ConflictError(e.message, { code: e.code });
    case "RATIONALE_REQUIRED":
      return new BadRequestError(e.message, { code: e.code });
    case "CHECK_FAILED":
      return new UnprocessableError(e.message, { code: e.code, ...details });
    case "NOT_FOUND":
      return new NotFoundError(e.message, { code: e.code });
  }
}

function isDir(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

function relativeTo(prefix: string, file: string): string {
  const abs = resolve(file);
  return (abs.startsWith(prefix) ? abs.slice(prefix.length + 1) : abs).replace(/\\/g, "/");
}
