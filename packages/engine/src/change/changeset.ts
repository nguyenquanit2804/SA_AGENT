// The gate every proposal passes before it touches the model (AI-WORKFLOWS.md §5,
// VERSIONING-AND-CHANGE.md §5–8): change-set checks (CHG-*), a dry run of the changes,
// model validation before/after, and the deliverables the change would make stale.
// Applying writes the model files in place, merges new evidence into the evidence store
// and marks the change set applied. Nothing is cascaded and nothing is guessed.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { parse, parseDocument } from "yaml";
import type { Catalog, Severity } from "../catalog.js";
import { canonicalJson, modelFingerprint, sha256 } from "../docs/fingerprint.js";
import { generateDeliverables } from "../docs/deliverables.js";
import { loadModel, ModelLoadError } from "../load.js";
import { ArchitectureModel, COLLECTION_KEYS, COLLECTIONS, type CollectionKey, type Lifecycle } from "../schema.js";
import { validateModel, type ValidationFinding, type ValidationResult } from "../validate.js";
import {
  ChangeSet,
  DiscoveryAssertion,
  EvidenceFragment,
  SourceArtifact,
  type ArchitectureChange,
  type ChangeTarget,
  type EvidenceBundle,
} from "./schema.js";
import { editYamlSeq, setYamlFields, type SeqEdit } from "./yaml-edit.js";
import { NON_HUMAN_ACTOR, type Governance } from "../governance/schema.js";
import { appendAudit } from "../governance/audit.js";
import { isApprover } from "../governance/access.js";
import { blockingVerdicts, itemStatuses, rejectedChangeIds } from "./items.js";

export type ChangeFinding = { rule_id: string; severity: Severity; message: string; change_id?: string };

export type FieldDiff = { field: string; before?: unknown; after?: unknown };
export type ElementDiff = { change_id: string; operation: ArchitectureChange["operation"]; target: ChangeTarget; fields: FieldDiff[] };

export type ChangeReport = {
  change_set?: { id: string; status: string; base_version: string };
  base: { current: string; matches: boolean };
  /** CHG-* findings about the change set itself (schema, conflicts, evidence). */
  findings: ChangeFinding[];
  diffs: ElementDiff[];
  validation_before: ValidationResult;
  validation_after?: ValidationResult;
  /** Model findings present after the change but not before, and the reverse. */
  introduced: ValidationFinding[];
  resolved: ValidationFinding[];
  deliverables: { path: string; state: "changed" | "new" | "obsolete" }[];
  new_evidence: { artifacts: string[]; fragments: string[]; assertions: string[] };
  result_fingerprint?: string;
  /** Changes left out because their current item verdict is reject (kept in the file, never applied). */
  skipped: string[];
  /** No CHG error and the resulting model passes validation at the profile. */
  passed: boolean;
};

export type EvidenceStore = Required<EvidenceBundle>;
export const EVIDENCE_FILES = { artifacts: "artifacts.yaml", fragments: "fragments.yaml", assertions: "assertions.yaml" } as const;
type EvidenceKind = keyof typeof EVIDENCE_FILES;
const EVIDENCE_SCHEMAS = { artifacts: SourceArtifact, fragments: EvidenceFragment, assertions: DiscoveryAssertion };

/** Default evidence store: `evidence/` beside the model (workspaces/<ws>/model → workspaces/<ws>/evidence). */
export function defaultEvidenceDir(modelPath: string): string {
  return join(dirname(resolve(modelPath)), "evidence");
}

export function loadEvidence(dir: string): { store: EvidenceStore; findings: ChangeFinding[] } {
  const store: EvidenceStore = { artifacts: [], fragments: [], assertions: [] };
  const findings: ChangeFinding[] = [];
  for (const kind of Object.keys(EVIDENCE_FILES) as EvidenceKind[]) {
    const file = join(dir, EVIDENCE_FILES[kind]);
    if (!existsSync(file)) continue;
    const parsed = EVIDENCE_SCHEMAS[kind].array().safeParse(parse(readFileSync(file, "utf8")) ?? []);
    if (parsed.success) (store[kind] as unknown[]) = parsed.data;
    else for (const i of parsed.error.issues) findings.push({ rule_id: "CHG-SCHEMA", severity: "ERROR", message: `${file}: ${i.path.join(".")}: ${i.message}` });
  }
  return { store, findings };
}

export function loadChangeSet(path: string): unknown {
  if (!existsSync(path)) throw new ModelLoadError(`${path}: not found`);
  try {
    return parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new ModelLoadError(`${path}: ${(e as Error).message}`);
  }
}

const COLLECTION_OF = Object.fromEntries(COLLECTION_KEYS.map((k) => [COLLECTIONS[k].type, k])) as Record<string, CollectionKey>;

type RawModel = { metadata?: { id?: string; lifecycle?: Lifecycle }; entities: Record<string, { id?: string }[]>; relationships: { id?: string }[] };

function listFor(model: RawModel, target: ChangeTarget): { id?: string }[] {
  return target.type === "Relationship" ? model.relationships : (model.entities[COLLECTION_OF[target.type]!] ??= []);
}

const label = (t: ChangeTarget) => `${t.type} ${t.id}`;
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

/** Fingerprint of a raw model; falls back to a plain content hash when it fails the schema. */
export function fingerprintOf(raw: unknown): string {
  const parsed = ArchitectureModel.safeParse(raw);
  return parsed.success ? modelFingerprint(parsed.data) : sha256(canonicalJson(raw));
}

function fieldDiffs(before: unknown, after: unknown): FieldDiff[] {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])]
    .sort()
    .filter((k) => !same(b[k], a[k]))
    .map((k) => ({ field: k, ...(k in b ? { before: b[k] } : {}), ...(k in a ? { after: a[k] } : {}) }));
}

const findingKey = (f: ValidationFinding) => `${f.rule_id}\u0000${f.affected_refs.map((r) => `${r.type}:${r.id}`).join(",")}\u0000${f.message}`;

function deliverableHashes(raw: unknown, catalog?: Catalog): Map<string, string> | undefined {
  try {
    return new Map(generateDeliverables(raw, { catalog }).manifest.deliverables.map((d) => [d.path, d.sha256]));
  } catch {
    return undefined;
  }
}

/**
 * Hash of what a reviewer decides on: the changes and the evidence they cite. Status, reviews and
 * approver fields are left out, so recording a decision does not change it, but any edit to the
 * proposal after approval does, and the approval no longer counts.
 */
export function changeSetContentHash(cs: Pick<ChangeSet, "id" | "project_id" | "base_version" | "changes" | "evidence" | "item_reviews">): string {
  // Rejecting or questioning a single change alters what an approval covers. Left out when empty so
  // approvals recorded before per-change review existed keep their hash.
  const blocking = blockingVerdicts(cs);
  return sha256(
    canonicalJson({
      id: cs.id,
      project_id: cs.project_id,
      base_version: cs.base_version,
      changes: cs.changes,
      evidence: cs.evidence ?? null,
      ...(blocking.length ? { item_verdicts: blocking } : {}),
    }),
  );
}

export type CheckOptions = {
  catalog?: Catalog;
  profile?: Lifecycle;
  store?: EvidenceStore;
  storeFindings?: ChangeFinding[];
  forApply?: boolean;
  /** When given, the approver must be listed in it. */
  governance?: Governance;
};

/** Dry-runs a change set against a raw model. Pure: reads nothing, writes nothing. */
export function checkChangeSet(modelInput: unknown, changeSetInput: unknown, options: CheckOptions = {}): ChangeReport & { after: unknown } {
  const model = structuredClone(modelInput) as RawModel;
  if (typeof model.entities !== "object" || model.entities === null) model.entities = {};
  if (!Array.isArray(model.relationships)) model.relationships = [];
  const current = fingerprintOf(model);
  const validation_before = validateModel(model, { catalog: options.catalog, profile: options.profile });
  const findings: ChangeFinding[] = [...(options.storeFindings ?? [])];
  const err = (rule_id: string, message: string, change_id?: string) => findings.push({ rule_id, severity: "ERROR", message, change_id });
  const warn = (rule_id: string, message: string, change_id?: string) => findings.push({ rule_id, severity: "WARNING", message, change_id });
  const empty = { introduced: [], resolved: [], deliverables: [], diffs: [], skipped: [], new_evidence: { artifacts: [], fragments: [], assertions: [] } };

  const parsed = ChangeSet.safeParse(changeSetInput);
  if (!parsed.success) {
    for (const i of parsed.error.issues) err("CHG-SCHEMA", `${i.path.join(".") || "(root)"}: ${i.message}`);
    return { ...empty, base: { current, matches: false }, findings, validation_before, passed: false, after: model };
  }
  const cs = parsed.data;
  const projectId = model.metadata?.id;

  // Change-set header.
  if (cs.project_id !== projectId) err("CHG-PROJECT", `Change set thuộc project "${cs.project_id}", model là "${projectId}".`);
  if (cs.status === "rejected" || cs.status === "applied") err("CHG-STATUS", `Change set đang ở trạng thái "${cs.status}", không áp dụng được nữa.`);
  if (options.forApply) {
    const approval = [...(cs.reviews ?? [])].reverse().find((r) => r.action === "approve");
    if (cs.status !== "approved" || !cs.approved_by) {
      err("CHG-APPROVAL", "Change set phải được người có thẩm quyền duyệt (status approved, có approved_by) trước khi áp dụng.");
    } else if (NON_HUMAN_ACTOR.test(cs.approved_by)) {
      err("CHG-APPROVAL", `approved_by là "${cs.approved_by}": công cụ và AI không được duyệt change set.`);
    } else if (!approval || approval.actor !== cs.approved_by) {
      err("CHG-APPROVAL", `Không có bản ghi duyệt của ${cs.approved_by} trong reviews; duyệt bằng \`archi change approve\`.`);
    } else if (approval.content_hash !== changeSetContentHash(cs)) {
      err("CHG-APPROVAL", "Change set đã bị sửa sau khi duyệt; cần duyệt lại.");
    } else if (options.governance && !isApprover(options.governance, cs.approved_by)) {
      err("CHG-APPROVAL", `${cs.approved_by} không có trong danh sách approvers của governance.yaml.`);
    }
  }
  const matches = cs.base_version === current;
  if (!matches) warn("CHG-BASE", `Change set lập trên model ${cs.base_version.slice(0, 12)}, model hiện tại là ${current.slice(0, 12)}; đã đối chiếu từng thay đổi với giá trị "before".`);

  // Evidence: store plus the records this change set brings.
  const store = options.store ?? { artifacts: [], fragments: [], assertions: [] };
  const bundle = cs.evidence ?? { artifacts: [], fragments: [], assertions: [] };
  const new_evidence = { artifacts: [] as string[], fragments: [] as string[], assertions: [] as string[] };
  const known = {
    artifacts: new Map(store.artifacts.map((r) => [r.id, r])),
    fragments: new Map(store.fragments.map((r) => [r.id, r])),
    assertions: new Map(store.assertions.map((r) => [r.id, r])),
  } as { [K in EvidenceKind]: Map<string, EvidenceStore[K][number]> };
  for (const kind of Object.keys(EVIDENCE_FILES) as EvidenceKind[]) {
    const seen = new Set<string>();
    for (const rec of bundle[kind]) {
      if (seen.has(rec.id)) err("CHG-EVIDENCE", `${kind}: ID "${rec.id}" lặp trong change set.`);
      seen.add(rec.id);
      const existing = known[kind].get(rec.id);
      if (existing && !same(existing, rec)) err("CHG-EVIDENCE", `${kind}: "${rec.id}" đã có trong kho bằng chứng với nội dung khác; bằng chứng không được ghi đè.`);
      if (!existing) {
        (known[kind] as Map<string, unknown>).set(rec.id, rec);
        new_evidence[kind].push(rec.id);
      }
      if ("project_id" in rec && rec.project_id !== projectId) err("CHG-PROJECT", `${kind}: "${rec.id}" thuộc project "${rec.project_id}".`);
    }
  }
  for (const id of new_evidence.fragments) {
    const f = known.fragments.get(id)!;
    if (!known.artifacts.has(f.artifact_id)) err("CHG-EVIDENCE", `Fragment ${id} trỏ tới artifact "${f.artifact_id}" không tồn tại.`);
  }
  for (const id of new_evidence.assertions) {
    const a = known.assertions.get(id)!;
    for (const e of a.evidence_ids) if (!known.fragments.has(e)) err("CHG-EVIDENCE", `Assertion ${id} trỏ tới evidence "${e}" không tồn tại.`);
    if (a.assessment === "fact" && a.evidence_ids.length === 0) err("CHG-EVIDENCE", `Assertion ${id} ghi là fact nhưng không có evidence nào.`);
  }

  // Changes, in file order, against a working copy of the model.
  const after = structuredClone(model);
  const diffs: ElementDiff[] = [];
  const ids = new Set<string>();
  const targets = new Set<string>();
  const rejected = rejectedChangeIds(cs);
  const skipped: string[] = [];
  const knownChange = new Set(cs.changes.map((ch) => ch.id));
  for (const r of cs.item_reviews ?? []) {
    if (!knownChange.has(r.change_id)) err("CHG-ITEM", `Quyết định ${r.id} nói về thay đổi "${r.change_id}" không có trong change set.`);
  }
  for (const s of itemStatuses(cs)) {
    if (s.state === "clarify") err("CHG-ITEM", `Thay đổi ${s.change_id} đang chờ làm rõ (${s.review?.id}); trả lời rồi chấp nhận hoặc loại trước khi duyệt.`, s.change_id);
  }
  if (cs.changes.length > 0 && rejected.size === cs.changes.length) err("CHG-ITEM", "Mọi thay đổi đều đã bị loại; không còn gì để áp dụng. Loại cả change set thay vì duyệt.");
  for (const ch of cs.changes) {
    const c = ch.id;
    if (ids.has(c)) err("CHG-DUP", `ID thay đổi "${c}" bị lặp.`, c);
    ids.add(c);
    if (rejected.has(c)) {
      skipped.push(c);
      continue;
    }
    const tkey = label(ch.target);
    if (targets.has(tkey)) err("CHG-DUP", `${tkey} bị thay đổi nhiều lần trong cùng change set; gộp thành một thay đổi.`, c);
    targets.add(tkey);

    if (ch.assertion_ids.length === 0 && ch.evidence_ids.length === 0) {
      err("CHG-NO-EVIDENCE", `${tkey}: không có assertion hay evidence nào; mọi thay đổi phải truy được về bằng chứng.`, c);
    }
    for (const e of ch.evidence_ids) if (!known.fragments.has(e)) err("CHG-EVIDENCE", `${tkey}: evidence "${e}" không tồn tại.`, c);
    const assertions = ch.assertion_ids.flatMap((a) => {
      const found = known.assertions.get(a);
      if (!found) err("CHG-EVIDENCE", `${tkey}: assertion "${a}" không tồn tại.`, c);
      return found ? [found] : [];
    });
    for (const a of assertions) {
      if (a.status === "rejected") err("CHG-ASSERTION", `${tkey}: assertion ${a.id} đã bị từ chối.`, c);
      else if (a.assessment === "inference" || a.assessment === "assumption" || a.status === "needs_clarification") {
        warn("CHG-ASSERTION", `${tkey}: assertion ${a.id} là ${a.assessment}${a.status === "needs_clarification" ? " (cần làm rõ)" : ""}; SA cần xác nhận trước khi duyệt.`, c);
      }
      if (a.subject && label(a.subject) !== tkey) warn("CHG-ASSERTION", `${tkey}: assertion ${a.id} nói về ${label(a.subject)}.`, c);
    }
    if (assertions.length > 0 && assertions.every((a) => a.assessment === "unknown")) {
      err("CHG-ASSERTION", `${tkey}: mọi assertion đều là unknown; chưa đủ bằng chứng để đưa vào model.`, c);
    }

    const list = listFor(after, ch.target);
    const idx = list.findIndex((e) => e?.id === ch.target.id);
    const afterId = (ch.after as { id?: unknown } | undefined)?.id;
    if (ch.operation !== "delete") {
      if (typeof ch.after !== "object" || ch.after === null || Array.isArray(ch.after)) {
        err("CHG-SHAPE", `${tkey}: ${ch.operation} cần "after" là toàn bộ phần tử.`, c);
        continue;
      }
      if (afterId !== ch.target.id) err("CHG-SHAPE", `${tkey}: after.id là "${String(afterId)}"; ID phải trùng target và không được đổi.`, c);
    } else if (ch.after !== undefined) {
      err("CHG-SHAPE", `${tkey}: delete không được có "after".`, c);
    }
    if (ch.operation === "create") {
      if (ch.before !== undefined) err("CHG-SHAPE", `${tkey}: create không được có "before".`, c);
      if (idx >= 0) {
        err("CHG-TARGET", `${tkey} đã tồn tại trong model.`, c);
        continue;
      }
      list.push(ch.after as { id?: string });
      diffs.push({ change_id: c, operation: "create", target: ch.target, fields: fieldDiffs(undefined, ch.after) });
      continue;
    }
    if (idx < 0) {
      err("CHG-TARGET", `${tkey} không có trong model.`, c);
      continue;
    }
    if (ch.before === undefined) {
      err("CHG-SHAPE", `${tkey}: ${ch.operation} cần "before" để phát hiện xung đột.`, c);
      continue;
    }
    if (!same(ch.before, list[idx])) {
      err("CHG-CONFLICT", `${tkey} trong model đã khác "before" của change set; lập lại thay đổi trên model hiện tại.`, c);
      continue;
    }
    if (ch.operation === "delete") {
      list.splice(idx, 1);
      diffs.push({ change_id: c, operation: "delete", target: ch.target, fields: fieldDiffs(ch.before, undefined) });
    } else {
      list[idx] = ch.after as { id?: string };
      diffs.push({ change_id: c, operation: "update", target: ch.target, fields: fieldDiffs(ch.before, ch.after) });
    }
  }

  const validation_after = validateModel(after, { catalog: options.catalog, profile: options.profile ?? validation_before.profile });
  const beforeKeys = new Set(validation_before.findings.map(findingKey));
  const afterKeys = new Set(validation_after.findings.map(findingKey));
  const introduced = validation_after.findings.filter((f) => !beforeKeys.has(findingKey(f)));
  const resolved = validation_before.findings.filter((f) => !afterKeys.has(findingKey(f)));

  const d0 = deliverableHashes(model, options.catalog);
  const d1 = deliverableHashes(after, options.catalog);
  const deliverables: ChangeReport["deliverables"] = [];
  if (d0 && d1) {
    for (const path of [...new Set([...d0.keys(), ...d1.keys()])].sort()) {
      if (!d0.has(path)) deliverables.push({ path, state: "new" });
      else if (!d1.has(path)) deliverables.push({ path, state: "obsolete" });
      else if (d0.get(path) !== d1.get(path)) deliverables.push({ path, state: "changed" });
    }
  }

  const passed = !findings.some((f) => f.severity === "ERROR") && validation_after.passed;
  return {
    change_set: { id: cs.id, status: cs.status, base_version: cs.base_version },
    base: { current, matches },
    findings,
    diffs,
    validation_before,
    validation_after,
    introduced,
    resolved,
    deliverables,
    new_evidence,
    result_fingerprint: fingerprintOf(after),
    skipped,
    passed,
    after,
  };
}

/** Where each part of a model lives on disk, for in-place edits. */
function locate(modelPath: string, target: ChangeTarget): { file: string; path: string[] } {
  if (!statSync(modelPath).isDirectory()) {
    if (extname(modelPath) === ".json") throw new ModelLoadError(`${modelPath}: archi change chỉ ghi được model YAML`);
    return { file: modelPath, path: target.type === "Relationship" ? ["relationships"] : ["entities", COLLECTION_OF[target.type]!] };
  }
  const root = ["model.yaml", "model.yml"].map((f) => join(modelPath, f)).find(existsSync);
  if (!root) throw new ModelLoadError(`${modelPath}: archi change chỉ ghi được model YAML`);
  const rootDoc = parseDocument(readFileSync(root, "utf8"));
  if (target.type === "Relationship") {
    if (!existsSync(join(modelPath, "relationships.yaml")) && rootDoc.has("relationships")) return { file: root, path: ["relationships"] };
    return { file: join(modelPath, "relationships.yaml"), path: [] };
  }
  const key = COLLECTION_OF[target.type]!;
  if (rootDoc.hasIn(["entities", key])) return { file: root, path: ["entities", key] };
  const dir = join(modelPath, "entities");
  const existing = existsSync(dir) ? readdirSync(dir).find((f) => f === `${key}.yaml` || f === `${key}.yml`) : undefined;
  return { file: join(dir, existing ?? `${key}.yaml`), path: [] };
}

export type ApplyOptions = {
  catalog?: Catalog;
  profile?: Lifecycle;
  evidenceDir?: string;
  governance?: Governance;
  /** Appends a `changeset.apply` entry to this audit log after a successful apply. */
  audit?: { file: string; actor: string; at?: string };
};
export type ApplyResult = { report: ChangeReport; applied: boolean; written: string[] };

/**
 * Checks, then applies a change set to the model on disk. Refuses (writing nothing) unless the
 * report passes. After writing, the model is re-read and must equal the dry-run result exactly;
 * otherwise every file is restored.
 */
export function applyChangeSet(modelPath: string, changeSetPath: string, options: ApplyOptions = {}): ApplyResult {
  const evidenceDir = options.evidenceDir ?? defaultEvidenceDir(modelPath);
  const { store, findings: storeFindings } = loadEvidence(evidenceDir);
  const raw = loadModel(modelPath);
  const { after, ...report } = checkChangeSet(raw, loadChangeSet(changeSetPath), { ...options, store, storeFindings, forApply: true });
  if (!report.passed) return { report, applied: false, written: [] };
  const cs = ChangeSet.parse(loadChangeSet(changeSetPath));

  const originals = new Map<string, string | undefined>();
  const remember = (file: string) => {
    if (!originals.has(file)) originals.set(file, existsSync(file) ? readFileSync(file, "utf8") : undefined);
  };
  try {
    const groups = new Map<string, { file: string; path: string[]; edits: SeqEdit[] }>();
    const skip = new Set(report.skipped);
    for (const ch of cs.changes) {
      if (skip.has(ch.id)) continue;
      const loc = locate(modelPath, ch.target);
      const key = `${loc.file}\u0000${loc.path.join(".")}`;
      if (!groups.has(key)) groups.set(key, { ...loc, edits: [] });
      groups.get(key)!.edits.push(
        ch.operation === "create" ? { op: "create", value: ch.after } : ch.operation === "update" ? { op: "update", id: ch.target.id, value: ch.after } : { op: "delete", id: ch.target.id },
      );
    }
    for (const g of groups.values()) {
      remember(g.file);
      editYamlSeq(g.file, g.path, g.edits);
    }
    if (canonicalJson(loadModel(modelPath)) !== canonicalJson(after)) {
      throw new Error("model đọc lại sau khi ghi không khớp kết quả chạy thử");
    }

    const bundle = cs.evidence;
    for (const kind of Object.keys(EVIDENCE_FILES) as EvidenceKind[]) {
      const ids = new Set(report.new_evidence[kind]);
      const recs = (bundle?.[kind] ?? []).filter((r) => ids.has(r.id));
      if (recs.length === 0) continue;
      const file = join(evidenceDir, EVIDENCE_FILES[kind]);
      remember(file);
      editYamlSeq(file, [], recs.map((value) => ({ op: "create", value })));
    }
    remember(changeSetPath);
    setYamlFields(changeSetPath, { status: "applied", applied_version: report.result_fingerprint });
  } catch (e) {
    for (const [file, text] of originals) {
      if (text === undefined) rmSync(file, { force: true });
      else writeFileSync(file, text);
    }
    throw e;
  }
  if (options.audit) {
    appendAudit(options.audit.file, {
      at: options.audit.at ?? new Date().toISOString(),
      actor: options.audit.actor,
      action: "changeset.apply",
      target: { type: "ChangeSet", id: cs.id },
      version: report.result_fingerprint,
      details: { approved_by: cs.approved_by, base_version: report.base.current, ...(report.skipped.length ? { skipped: report.skipped } : {}) },
    });
  }
  return { report, applied: true, written: [...originals.keys()] };
}

const OP_LABEL = { create: "THÊM", update: "SỬA", delete: "XOÁ" } as const;
const DELIVERABLE_LABEL = { changed: "sẽ đổi", new: "sẽ sinh mới", obsolete: "không còn dùng" } as const;

function brief(v: unknown): string {
  const s = JSON.stringify(v) ?? "—";
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

export function formatChangeReport(report: ChangeReport, label = "change set"): string {
  const lines: string[] = [];
  const cs = report.change_set;
  lines.push(cs ? `Change set ${cs.id} (${cs.status}) trên model @ ${report.base.current.slice(0, 12)}` : `${label}: không đọc được change set`);

  if (report.findings.length) {
    lines.push("", "Kiểm tra change set:");
    for (const f of report.findings) lines.push(`  ${f.severity.padEnd(7)} ${f.rule_id}${f.change_id ? ` [${f.change_id}]` : ""}: ${f.message}`);
  }
  if (report.skipped.length) lines.push("", `Bỏ qua (đã bị loại từng mục): ${report.skipped.join(", ")}`);
  if (report.diffs.length) {
    lines.push("", "Thay đổi:");
    for (const d of report.diffs) {
      lines.push(`  ${OP_LABEL[d.operation]} ${d.target.type} ${d.target.id} (${d.change_id})`);
      if (d.operation === "update") for (const f of d.fields) lines.push(`      ${f.field}: ${brief(f.before)} → ${brief(f.after)}`);
    }
  }
  const ev = report.new_evidence;
  const evCount = ev.artifacts.length + ev.fragments.length + ev.assertions.length;
  if (evCount) lines.push("", `Bằng chứng mới: ${ev.artifacts.length} artifact, ${ev.fragments.length} fragment, ${ev.assertions.length} assertion.`);

  if (report.validation_after) {
    const b = report.validation_before.counts;
    const a = report.validation_after.counts;
    lines.push(
      "",
      `Validate model (profile ${report.validation_after.profile}): trước ${b.ERROR} lỗi / ${b.WARNING} cảnh báo → sau ${a.ERROR} lỗi / ${a.WARNING} cảnh báo.`,
    );
    for (const f of report.introduced) lines.push(`  + ${f.severity.padEnd(7)} ${f.rule_id}: ${f.message}`);
    for (const f of report.resolved) lines.push(`  - ${f.severity.padEnd(7)} ${f.rule_id}: ${f.message}`);
  }
  if (report.deliverables.length) {
    lines.push("", "Tài liệu bị ảnh hưởng:");
    for (const d of report.deliverables) lines.push(`  ${d.path} — ${DELIVERABLE_LABEL[d.state]}`);
  }
  lines.push("", report.passed ? "KẾT QUẢ: áp dụng được." : "KẾT QUẢ: chưa áp dụng được — sửa các lỗi ở trên.");
  return lines.join("\n");
}
