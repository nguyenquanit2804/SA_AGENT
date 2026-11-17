// Published baselines (VERSIONING-AND-CHANGE.md §3, GOVERNANCE.md §6): an approver freezes the
// current model as version n. Each baseline is one file, `<workspace>/baselines/<n>.json`, written
// once with the exclusive flag and never rewritten; a rollback is a new version, not an edit.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCatalog, type Catalog } from "../catalog.js";
import { fingerprintOf, loadChangeSet } from "../change/changeset.js";
import { ChangeSet } from "../change/schema.js";
import { canonicalJson, sha256 } from "../docs/fingerprint.js";
import { loadModel, ModelLoadError } from "../load.js";
import { ArchitectureModel } from "../schema.js";
import { validateModel, type ValidationResult } from "../validate.js";
import { appendAudit } from "./audit.js";
import { checkDecisions, loadDecisions, modelElementIds } from "./decision.js";
import { isApprover } from "./access.js";
import { GovernanceError } from "./review.js";
import { BaselineFile, NON_HUMAN_ACTOR, type BaselineRecord, type Governance } from "./schema.js";

const FILE_RE = /^(\d+)\.json$/;

export function baselineFileName(version: number): string {
  return `${version}.json`;
}

/** Reads one baseline file; throws ModelLoadError when it is not a valid baseline. */
export function readBaseline(file: string): BaselineFile {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new ModelLoadError(`${file}: ${(e as Error).message}`);
  }
  const parsed = BaselineFile.safeParse(raw);
  if (!parsed.success) throw new ModelLoadError(`${file}: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  return parsed.data;
}

/** The model frozen in baseline `version`, parsed; throws ModelLoadError when missing, edited or invalid. */
export function baselineModel(dir: string, version: number): ArchitectureModel {
  const file = join(dir, baselineFileName(version));
  if (!existsSync(file)) throw new ModelLoadError(`Không có baseline v${version}.`);
  const { record, model } = readBaseline(file);
  if (sha256(canonicalJson(model)) !== record.model_checksum) throw new ModelLoadError(`Baseline v${version}: model_checksum không khớp, nội dung đã bị sửa.`);
  const parsed = ArchitectureModel.safeParse(model);
  if (!parsed.success) throw new ModelLoadError(`Baseline v${version}: model không hợp lệ theo schema hiện tại.`);
  return parsed.data;
}

/** Baseline records in version order. A missing directory means no baseline yet. */
export function listBaselines(dir: string): BaselineRecord[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => FILE_RE.test(f))
    .map((f) => readBaseline(join(dir, f)).record)
    .sort((a, b) => a.version - b.version);
}

/** IDs of applied change sets in `changesDir` that no earlier baseline lists, sorted by ID. */
export function unbaselinedChangeSets(changesDir: string | undefined, earlier: BaselineRecord[]): string[] {
  if (!changesDir || !existsSync(changesDir)) return [];
  const taken = new Set(earlier.flatMap((b) => b.change_set_ids));
  const ids: string[] = [];
  for (const f of readdirSync(changesDir).sort()) {
    if (!/\.ya?ml$/.test(f)) continue;
    const cs = ChangeSet.safeParse(loadChangeSet(join(changesDir, f)));
    if (cs.success && cs.data.status === "applied" && !taken.has(cs.data.id)) ids.push(cs.data.id);
  }
  return ids.sort();
}

export type PublishOptions = {
  baselinesDir: string;
  /** Where change sets live, to list those applied since the parent baseline. */
  changesDir?: string;
  /** Where decision records live; accepted ones are listed in the record as decision_ids. */
  decisionsDir?: string;
  actor: string;
  rationale: string;
  governance?: Governance;
  catalog?: Catalog;
  at?: string;
  auditFile?: string;
};

export type PublishResult = { record: BaselineRecord; file: string; validation: ValidationResult };

/**
 * Freezes the model at `modelPath` as the next baseline version. Refuses when the actor may not
 * approve, the model has errors at the approved profile, or nothing changed since the last baseline.
 */
export function publishBaseline(modelPath: string, o: PublishOptions): PublishResult {
  if (NON_HUMAN_ACTOR.test(o.actor)) throw new GovernanceError("FORBIDDEN", `"${o.actor}" là công cụ hoặc AI: không được publish baseline.`);
  if (!o.rationale?.trim()) throw new GovernanceError("RATIONALE_REQUIRED", "Cần ghi lý do publish baseline.");
  if (!o.governance) throw new GovernanceError("NO_GOVERNANCE", "Chưa có governance.yaml nên chưa ai có quyền publish baseline.");
  if (!isApprover(o.governance, o.actor)) throw new GovernanceError("FORBIDDEN", `${o.actor} không có trong danh sách approvers.`);

  const catalog = o.catalog ?? loadCatalog();
  const model = loadModel(modelPath);
  const validation = validateModel(model, { catalog, profile: "approved" });
  if (!validation.passed) {
    throw Object.assign(new GovernanceError("CHECK_FAILED", `Model còn ${validation.counts.ERROR} lỗi ở profile approved; chưa publish được baseline.`), { validation });
  }

  // A baseline must not freeze a decision log that fails its checks (e.g. an ADR edited after acceptance).
  let decision_ids: string[] | undefined;
  if (o.decisionsDir) {
    const load = loadDecisions(o.decisionsDir);
    const findings = checkDecisions(load, modelElementIds(model)).filter((f) => f.severity === "ERROR");
    if (findings.length) {
      throw Object.assign(new GovernanceError("CHECK_FAILED", `Nhật ký quyết định còn ${findings.length} lỗi; chưa publish được baseline.`), { findings });
    }
    decision_ids = load.decisions.filter((d) => d.status === "accepted").map((d) => d.id).sort();
  }

  const earlier = listBaselines(o.baselinesDir);
  const parent = earlier.at(-1);
  const model_fingerprint = fingerprintOf(model);
  if (parent && parent.model_fingerprint === model_fingerprint) {
    throw new GovernanceError("INVALID_STATE", `Model không đổi so với baseline v${parent.version}; không có gì để publish.`);
  }
  const project_id = (model as { metadata?: { id?: string } }).metadata?.id;
  if (!project_id) throw new GovernanceError("INVALID_STATE", "Model chưa có metadata.id.");

  const at = o.at ?? new Date().toISOString();
  const version = (parent?.version ?? 0) + 1;
  const record: BaselineRecord = {
    id: `${project_id}@${version}`,
    project_id,
    version,
    ...(parent ? { parent_version: parent.version } : {}),
    status: "approved",
    model_fingerprint,
    model_checksum: sha256(canonicalJson(model)),
    created_by: o.actor,
    created_at: at,
    approved_by: o.actor,
    approved_at: at,
    rationale: o.rationale.trim(),
    change_set_ids: unbaselinedChangeSets(o.changesDir, earlier),
    ...(decision_ids ? { decision_ids } : {}),
    validation: { profile: "approved", errors: validation.counts.ERROR, warnings: validation.counts.WARNING },
    catalog: { relationships_version: catalog.relationshipsVersion, rules_version: catalog.rulesVersion },
  };

  mkdirSync(o.baselinesDir, { recursive: true });
  const file = join(o.baselinesDir, baselineFileName(version));
  try {
    // "wx": fails if the file exists, so a published version is never overwritten.
    writeFileSync(file, JSON.stringify({ record, model }, null, 2) + "\n", { flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new GovernanceError("INVALID_STATE", `Baseline v${version} đã tồn tại; baseline không được ghi đè.`);
    throw e;
  }

  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at,
      actor: o.actor,
      action: "baseline.publish",
      target: { type: "Baseline", id: record.id },
      version: model_fingerprint,
      rationale: record.rationale,
      details: {
        version,
        parent_version: parent?.version ?? null,
        change_set_ids: record.change_set_ids,
        ...(decision_ids ? { decision_ids } : {}),
        checksum: record.model_checksum,
      },
    });
  }
  return { record, file, validation };
}

export type BaselineVerification = {
  version: number;
  /** The stored model still hashes to the recorded checksum and fingerprint. */
  intact: boolean;
  /** The model on disk equals this baseline (only when a model path was given). */
  matches_current?: boolean;
  problems: string[];
};

/** Checks that a stored baseline was not edited and, optionally, whether the current model equals it. */
export function verifyBaseline(file: string, modelPath?: string): BaselineVerification {
  const { record, model } = readBaseline(file);
  const problems: string[] = [];
  if (sha256(canonicalJson(model)) !== record.model_checksum) problems.push("model_checksum không khớp: nội dung baseline đã bị sửa.");
  if (fingerprintOf(model) !== record.model_fingerprint) problems.push("model_fingerprint không khớp nội dung baseline.");
  const name = file.replace(/^.*[\\/]/, "");
  if (name !== baselineFileName(record.version)) problems.push(`Tên file ${name} không khớp version ${record.version}.`);
  const result: BaselineVerification = { version: record.version, intact: problems.length === 0, problems };
  if (modelPath) result.matches_current = fingerprintOf(loadModel(modelPath)) === record.model_fingerprint;
  return result;
}
