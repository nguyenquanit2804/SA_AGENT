#!/usr/bin/env node
// archi — thin command-line wrapper over @sa-agent/engine. No logic lives here.
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import {
  approverIds,
  permissionsOf,
  rbacEnabled,
  rolesOf,
  DocumentGenerationError,
  LIFECYCLES,
  ModelLoadError,
  VIEW_IDS,
  applyChangeSet,
  changeSetJsonSchema,
  checkChangeSet,
  defaultEvidenceDir,
  formatChangeReport,
  changeSetYaml,
  formatDiscovery,
  proposeChangeSet,
  scanSources,
  loadChangeSet,
  loadEvidence,
  deliverableStatus,
  formatStatus,
  generateDeliverables,
  readManifest,
  writeDeliverables,
  RULE_COVERAGE,
  formatText,
  loadCatalog,
  loadModel,
  toJsonSchema,
  validateModel,
  GovernanceError,
  baselineFileName,
  baselineModel,
  diffModels,
  parseModelForDiff,
  type ArchitectureModel,
  renderDiff,
  listBaselines,
  loadGovernance,
  publishBaseline,
  readAudit,
  reviewChangeSet,
  verifyBaseline,
  checkDecisions,
  createDecision,
  decideDecision,
  formatDecisionFindings,
  loadDecisions,
  modelElementIds,
  ChangeSet,
  ITEM_VERDICTS,
  itemStatuses,
  reviewChangeItem,
  type ItemVerdict,
  type DecisionDraft,
  type Lifecycle,
  type ReviewAction,
  PROJECT_STATUSES,
  checkProject,
  createProject,
  loadProject,
  updateProject,
  type ProjectPatch,
  AiResponseError,
  commandProvider,
  createAiProvider,
  AI_PROVIDER_KINDS,
  type AiProviderKind,
  formatAiDiscovery,
  replayProvider,
  runAiDiscovery,
  type AiProvider,
} from "@sa-agent/engine";

const USAGE = `Usage:
  archi validate <model-path> [--profile draft|review|approved] [--format text|json]
  archi schema [--changeset] [--out <file>]
  archi rules
  archi view <model-path> --view V01|V02|V03|V04|V05|V06 [--flow <flow-id>]
  archi doc <model-path> --out <dir> [--profile ...] [--template <sad.md>] [--decisions <dir>]
  archi status <model-path> --out <dir> [--decisions <dir>]
  archi change validate <model-path> <changeset.yaml> [--profile ...] [--evidence <dir>] [--format text|json]
  archi change apply <model-path> <changeset.yaml> [--profile ...] [--evidence <dir>] [--actor <id>]
  archi change submit|approve|reject|request-changes <model-path> <changeset.yaml> --actor <id> [--rationale <text>]
  archi change item <model-path> <changeset.yaml> <change-id> --verdict accept|reject|clarify --actor <id> [--rationale <text>]
  archi change items <model-path> <changeset.yaml> [--format text|json]
  archi baseline publish <model-path> --actor <id> --rationale <text>
  archi baseline list <model-path>
  archi baseline verify <model-path> [--version <n>]
  archi audit <model-path>
  archi diff <model-path> [--baseline <n> | --with <other-model>] [--baselines <dir>] [--all] [--format text|json]
  archi decision new <model-path> --file <draft.yaml> --actor <id>
  archi decision accept|reject <model-path> <ADR-id> --actor <id> --rationale <text>
  archi decision list|check <model-path>
  archi access <model-path> [--actor <id>] [--governance <file>] [--format text|json]
  archi token new <actor-id>
  archi project show <model-path> [--format text|json]
  archi project init <model-path> --file <project.yaml> --actor <id> [--template <other project.yaml>]
  archi project set <model-path> --actor <id> [--status active|on-hold|completed|archived] [--owner <id>] [--name] [--description] [--domain] [--rationale <text>]
  archi discover <model-path> <source-dir>... --out <changeset.yaml> [--id <cs-id>] [--profile ...] [--evidence <dir>] [--format text|json]
  archi discover ... --ai openai|anthropic [--ai-model <m>] [--ai-base-url <url>] [--ai-key-env <VAR>] [--max-tokens <n>]   (HTTP, key from env)
  archi discover ... --ai claude-code|codex [--ai-model <m>] [--ai-bin <exe>]   (local agent CLI)
  archi discover ... --ai-command <exe> [--ai-arg <arg>]...   (any program: request JSON on stdin)
      common: [--ai-timeout <ms>] [--max-chars <n>]; AI is off unless one of --ai, --ai-command, --ai-replay is given
  archi discover ... --ai-replay <answer.json>   (replay a saved AI answer)

Governance files sit beside the model folder (<workspace>/governance.yaml, audit.jsonl, baselines/, changes/, decisions/);
override with --governance <file>, --audit <file>, --baselines <dir>, --changes <dir>, --decisions <dir>.

Exit codes: 0 passed / up to date / applied, 1 validation errors / stale deliverables / change refused, 2 usage or load error.`;

export type Io = { out: (s: string) => void; err: (s: string) => void };

const defaultIo: Io = {
  out: (s) => process.stdout.write(s + "\n"),
  err: (s) => process.stderr.write(s + "\n"),
};

export function run(argv: string[], io: Io = defaultIo): number {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case "validate":
        return validate(rest, io);
      case "schema":
        return schema(rest, io);
      case "rules":
        return rules(io);
      case "view":
        return view(rest, io);
      case "doc":
        return doc(rest, io);
      case "status":
        return status(rest, io);
      case "change":
        return change(rest, io);
      case "discover":
        return discover(rest, io);
      case "baseline":
        return baseline(rest, io);
      case "audit":
        return audit(rest, io);
      case "diff":
        return diff(rest, io);
      case "decision":
        return decision(rest, io);
      case "access":
        return access(rest, io);
      case "token":
        return token(rest, io);
      case "project":
        return project(rest, io);
      case undefined:
      case "-h":
      case "--help":
      case "help":
        io.out(USAGE);
        return command === undefined ? 2 : 0;
      default:
        io.err(`Unknown command "${command}"\n\n${USAGE}`);
        return 2;
    }
  } catch (e) {
    if (e instanceof ModelLoadError || (e as { code?: string }).code === "ERR_PARSE_ARGS_UNKNOWN_OPTION") {
      io.err((e as Error).message);
      return 2;
    }
    if (e instanceof GovernanceError) {
      const report = (e as { report?: Parameters<typeof formatChangeReport>[0] }).report;
      const validation = (e as { validation?: Parameters<typeof formatText>[0] }).validation;
      const findings = (e as { findings?: Parameters<typeof formatDecisionFindings>[0] }).findings;
      if (report) io.err(formatChangeReport(report));
      if (validation) io.err(formatText(validation));
      if (findings) io.err(formatDecisionFindings(findings));
      io.err(`${e.code}: ${e.message}`);
      return 1;
    }
    if (e instanceof DocumentGenerationError) {
      io.err(formatText(e.validation));
      io.err(e.message);
      return 1;
    }
    throw e;
  }
}

function validate(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { profile: { type: "string" }, format: { type: "string", default: "text" } },
  });
  const [path] = positionals;
  if (!path || positionals.length > 1) {
    io.err(USAGE);
    return 2;
  }
  if (values.profile !== undefined && !(LIFECYCLES as readonly string[]).includes(values.profile)) {
    io.err(`--profile must be one of ${LIFECYCLES.join(", ")}`);
    return 2;
  }
  if (values.format !== "text" && values.format !== "json") {
    io.err("--format must be text or json");
    return 2;
  }
  const result = validateModel(loadModel(path), { profile: values.profile as Lifecycle | undefined });
  io.out(values.format === "json" ? JSON.stringify(result, null, 2) : formatText(result, path));
  return result.passed ? 0 : 1;
}

function schema(args: string[], io: Io): number {
  const { values } = parseArgs({ args, options: { out: { type: "string" }, changeset: { type: "boolean" } } });
  const text = JSON.stringify(values.changeset ? changeSetJsonSchema() : toJsonSchema(), null, 2) + "\n";
  if (values.out) writeFileSync(values.out, text);
  else io.out(text.trimEnd());
  return 0;
}

function rules(io: Io): number {
  const catalog = loadCatalog();
  for (const [id, rule] of catalog.rules) {
    const cov = RULE_COVERAGE[id];
    const status = !cov ? "MISSING" : cov.status === "covered-by" ? `covered-by ${cov.rule}` : cov.status;
    const sev = `${rule.severity.draft}/${rule.severity.review}/${rule.severity.approved}`;
    io.out(`${id.padEnd(13)} ${sev.padEnd(21)} ${status}`);
  }
  return 0;
}

function view(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { view: { type: "string" }, flow: { type: "string" } },
  });
  const [path] = positionals;
  if (!path || positionals.length > 1 || !(VIEW_IDS as readonly string[]).includes(values.view ?? "")) {
    io.err(`--view must be one of ${VIEW_IDS.join(", ")}\n\n${USAGE}`);
    return 2;
  }
  const { deliverables } = generateDeliverables(loadModel(path));
  const prefix = values.flow ? `views/V05-${values.flow}.mmd` : `views/${values.view}`;
  const picked = deliverables.filter((d) => (values.flow ? d.path === prefix : d.path.startsWith(prefix)));
  if (picked.length === 0) {
    io.err(values.flow ? `Flow "${values.flow}" not found` : `Model has no ${values.view} view`);
    return 2;
  }
  io.out(picked.map((d) => (picked.length > 1 ? `%% ${d.path}\n${d.content}` : d.content)).join("\n").trimEnd());
  return 0;
}

function doc(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { out: { type: "string" }, profile: { type: "string" }, template: { type: "string" }, decisions: { type: "string" } },
  });
  const [path] = positionals;
  if (!path || positionals.length > 1 || !values.out) {
    io.err(USAGE);
    return 2;
  }
  if (values.profile !== undefined && !(LIFECYCLES as readonly string[]).includes(values.profile)) {
    io.err(`--profile must be one of ${LIFECYCLES.join(", ")}`);
    return 2;
  }
  const generated = generateDeliverables(loadModel(path), {
    profile: values.profile as Lifecycle | undefined,
    sadTemplate: values.template,
    decisions: decisionsOf(path, values.decisions),
  });
  for (const file of writeDeliverables(values.out, generated)) io.out(`wrote ${values.out}/${file}`);
  const v = generated.validation;
  io.out(`model ${generated.manifest.model.id} @ ${generated.manifest.model.fingerprint.slice(0, 12)}; validation ${v.passed ? "PASS" : "FAIL"} (profile=${v.profile} errors=${v.counts.ERROR} warnings=${v.counts.WARNING})`);
  return 0;
}

function status(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { type: "string" }, decisions: { type: "string" } } });
  const [path] = positionals;
  if (!path || positionals.length > 1 || !values.out) {
    io.err(USAGE);
    return 2;
  }
  const manifest = readManifest(values.out);
  if (!manifest) {
    io.err(`No manifest in ${values.out}; run "archi doc" first`);
    return 2;
  }
  const report = deliverableStatus(values.out, manifest, generateDeliverables(loadModel(path), { decisions: decisionsOf(path, values.decisions) }));
  io.out(formatStatus(report));
  return report.upToDate ? 0 : 1;
}

const REVIEW_SUBS: Record<string, ReviewAction> = { submit: "submit", approve: "approve", reject: "reject", "request-changes": "request_changes" };
const GOV_OPTIONS = { governance: { type: "string" }, audit: { type: "string" } } as const;

/** Workspace files beside the model folder: workspaces/<ws>/model -> workspaces/<ws>/<name>. */
const besideModel = (modelPath: string, name: string) => join(dirname(resolve(modelPath)), name);
const governanceOf = (modelPath: string, file?: string) => loadGovernance(file ?? besideModel(modelPath, "governance.yaml"));
const auditOf = (modelPath: string, file?: string) => file ?? besideModel(modelPath, "audit.jsonl");
/** Decisions for the documents; undefined (no ADR section content, no ADR.md) when the folder does not exist. */
function decisionsOf(modelPath: string, dir?: string) {
  const d = dir ?? besideModel(modelPath, "decisions");
  return existsSync(d) ? loadDecisions(d).decisions : undefined;
}

function change(args: string[], io: Io): number {
  const [sub, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      profile: { type: "string" },
      evidence: { type: "string" },
      format: { type: "string", default: "text" },
      actor: { type: "string" },
      rationale: { type: "string" },
      verdict: { type: "string" },
      ...GOV_OPTIONS,
    },
  });
  const [modelPath, changeSetPath] = positionals;
  if (sub === "item" || sub === "items") {
    if (!modelPath || !changeSetPath) {
      io.err(USAGE);
      return 2;
    }
    if (sub === "items") {
      if (positionals.length !== 2) {
        io.err(USAGE);
        return 2;
      }
      const statuses = itemStatuses(ChangeSet.parse(loadChangeSet(changeSetPath)));
      if (values.format === "json") io.out(JSON.stringify(statuses, null, 2));
      else for (const s of statuses) io.out(`${s.change_id.padEnd(10)} ${s.state}${s.review ? ` (${s.review.id}, ${s.review.actor}${s.review.rationale ? `: ${s.review.rationale}` : ""})` : ""}`);
      return 0;
    }
    const changeId = positionals[2];
    if (!changeId || positionals.length !== 3 || !values.actor || !(ITEM_VERDICTS as readonly string[]).includes(values.verdict ?? "")) {
      io.err(`archi change item <model-path> <changeset.yaml> <change-id> --verdict ${ITEM_VERDICTS.join("|")} --actor <id> [--rationale <text>]`);
      return 2;
    }
    const r = reviewChangeItem(changeSetPath, {
      change_id: changeId,
      verdict: values.verdict as ItemVerdict,
      actor: values.actor,
      rationale: values.rationale,
      auditFile: auditOf(modelPath, values.audit),
    });
    if (values.format === "json") io.out(JSON.stringify(r, null, 2));
    else io.out(`Đã ghi ${r.record.id}: ${changeId} ${r.previous} → ${r.record.verdict} (${r.record.actor}).`);
    return 0;
  }
  const action = sub && Object.hasOwn(REVIEW_SUBS, sub) ? REVIEW_SUBS[sub] : undefined;
  if (action && modelPath && changeSetPath && positionals.length === 2) {
    if (!values.actor) {
      io.err("--actor is required");
      return 2;
    }
    const r = reviewChangeSet(modelPath, changeSetPath, {
      action,
      actor: values.actor,
      rationale: values.rationale,
      governance: governanceOf(modelPath, values.governance),
      profile: values.profile as Lifecycle | undefined,
      evidenceDir: values.evidence,
      auditFile: auditOf(modelPath, values.audit),
    });
    if (values.format === "json") io.out(JSON.stringify(r, null, 2));
    else io.out(`Đã ghi ${r.record.id} (${r.record.action}) của ${r.record.actor}; change set giờ là "${r.status}".`);
    return 0;
  }
  if ((sub !== "validate" && sub !== "apply") || !modelPath || !changeSetPath || positionals.length > 2) {
    io.err(USAGE);
    return 2;
  }
  if (values.profile !== undefined && !(LIFECYCLES as readonly string[]).includes(values.profile)) {
    io.err(`--profile must be one of ${LIFECYCLES.join(", ")}`);
    return 2;
  }
  if (values.format !== "text" && values.format !== "json") {
    io.err("--format must be text or json");
    return 2;
  }
  const profile = values.profile as Lifecycle | undefined;
  const evidenceDir = values.evidence ?? defaultEvidenceDir(modelPath);
  if (sub === "validate") {
    const { store, findings } = loadEvidence(evidenceDir);
    const { after: _after, ...report } = checkChangeSet(loadModel(modelPath), loadChangeSet(changeSetPath), { profile, store, storeFindings: findings });
    io.out(values.format === "json" ? JSON.stringify(report, null, 2) : formatChangeReport(report, changeSetPath));
    return report.passed ? 0 : 1;
  }
  const { report, applied, written } = applyChangeSet(modelPath, changeSetPath, {
    profile,
    evidenceDir,
    governance: governanceOf(modelPath, values.governance),
    audit: { file: auditOf(modelPath, values.audit), actor: values.actor ?? process.env.USER ?? process.env.USERNAME ?? "unknown" },
  });
  if (values.format === "json") {
    io.out(JSON.stringify({ applied, written, report }, null, 2));
  } else {
    io.out(formatChangeReport(report, changeSetPath));
    if (applied) {
      for (const file of written) io.out(`đã ghi ${file}`);
      io.out(`Đã áp dụng; model mới @ ${report.result_fingerprint!.slice(0, 12)}. Chạy \`archi status\` để xem tài liệu cần sinh lại.`);
    } else {
      io.out("Không ghi gì vào model.");
    }
  }
  return applied ? 0 : 1;
}

/** Scans source trees into a proposed change set (status proposed), checked like `change validate`. */
function discover(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      id: { type: "string" },
      profile: { type: "string", default: "draft" },
      evidence: { type: "string" },
      format: { type: "string", default: "text" },
    },
  });
  const [modelPath, ...sources] = positionals;
  if (!modelPath || sources.length === 0 || !values.out) {
    io.err(USAGE);
    return 2;
  }
  if (!(LIFECYCLES as readonly string[]).includes(values.profile!)) {
    io.err(`--profile must be one of ${LIFECYCLES.join(", ")}`);
    return 2;
  }
  if (values.format !== "text" && values.format !== "json") {
    io.err("--format must be text or json");
    return 2;
  }
  const model = loadModel(modelPath);
  const { store, findings } = loadEvidence(values.evidence ?? defaultEvidenceDir(modelPath));
  const scans = sources.map((root) => scanSources(root));
  const result = proposeChangeSet(model, scans, { now: new Date().toISOString(), changeSetId: values.id, store });
  const report = result.changeSet
    ? (({ after: _after, ...r }) => r)(checkChangeSet(model, result.changeSet, { profile: values.profile as Lifecycle, store, storeFindings: findings }))
    : undefined;
  if (result.changeSet) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, changeSetYaml(result.changeSet));
  }
  if (values.format === "json") {
    io.out(JSON.stringify({ ...result, out: result.changeSet ? values.out : undefined, report }, null, 2));
  } else {
    io.out(formatDiscovery(result, result.changeSet ? values.out : undefined));
    if (report) io.out("\n" + formatChangeReport(report, values.out));
  }
  return !report || report.passed ? 0 : 1;
}

function baseline(args: string[], io: Io): number {
  const [sub, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      actor: { type: "string" },
      rationale: { type: "string" },
      version: { type: "string" },
      baselines: { type: "string" },
      changes: { type: "string" },
      decisions: { type: "string" },
      format: { type: "string", default: "text" },
      ...GOV_OPTIONS,
    },
  });
  const [modelPath] = positionals;
  if (!modelPath || positionals.length > 1 || !["publish", "list", "verify"].includes(sub ?? "")) {
    io.err(USAGE);
    return 2;
  }
  const dir = values.baselines ?? besideModel(modelPath, "baselines");
  const json = values.format === "json";
  if (sub === "publish") {
    if (!values.actor || !values.rationale) {
      io.err("--actor and --rationale are required");
      return 2;
    }
    const r = publishBaseline(modelPath, {
      baselinesDir: dir,
      changesDir: values.changes ?? besideModel(modelPath, "changes"),
      decisionsDir: values.decisions ?? besideModel(modelPath, "decisions"),
      actor: values.actor,
      rationale: values.rationale,
      governance: governanceOf(modelPath, values.governance),
      auditFile: auditOf(modelPath, values.audit),
    });
    if (json) io.out(JSON.stringify(r.record, null, 2));
    else {
      io.out(`Đã publish baseline v${r.record.version} (${r.record.id}) @ ${r.record.model_fingerprint.slice(0, 12)}; ${r.record.validation.warnings} cảnh báo.`);
      io.out(`Change set kể từ baseline trước: ${r.record.change_set_ids.join(", ") || "(không có)"}.`);
      io.out(`đã ghi ${r.file}`);
    }
    return 0;
  }
  const records = listBaselines(dir);
  if (sub === "list") {
    if (json) io.out(JSON.stringify(records, null, 2));
    else if (records.length === 0) io.out("Chưa có baseline nào.");
    else for (const b of records) io.out(`v${b.version}  ${b.model_fingerprint.slice(0, 12)}  ${b.approved_at}  ${b.approved_by}  [${b.change_set_ids.join(", ")}]  ${b.rationale}`);
    return 0;
  }
  const version = values.version !== undefined ? Number(values.version) : records.at(-1)?.version;
  if (version === undefined || !Number.isInteger(version) || version < 1) {
    io.err(records.length === 0 ? "Chưa có baseline nào." : "--version must be a positive integer");
    return 2;
  }
  const v = verifyBaseline(join(dir, baselineFileName(version)), modelPath);
  if (json) io.out(JSON.stringify(v, null, 2));
  else {
    io.out(v.intact ? `Baseline v${v.version} nguyên vẹn.` : `Baseline v${v.version} KHÔNG nguyên vẹn:`);
    for (const p of v.problems) io.out(`  ${p}`);
    io.out(v.matches_current ? "Model hiện tại trùng baseline này." : "Model hiện tại đã khác baseline này.");
  }
  return v.intact ? 0 : 1;
}

/** Compares a baseline (default: the latest) or another model with the current model. Exit 0 identical, 1 differs. */
function diff(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      baseline: { type: "string" },
      with: { type: "string" },
      baselines: { type: "string" },
      all: { type: "boolean", default: false },
      format: { type: "string", default: "text" },
    },
  });
  const [modelPath] = positionals;
  if (!modelPath || positionals.length > 1 || (values.baseline !== undefined && values.with !== undefined)) {
    io.err(USAGE);
    return 2;
  }
  let from: ArchitectureModel;
  let fromLabel: string;
  if (values.with !== undefined) {
    from = parseModelForDiff(loadModel(values.with), values.with);
    fromLabel = "model khác";
  } else {
    const dir = values.baselines ?? besideModel(modelPath, "baselines");
    const version = values.baseline !== undefined ? Number(values.baseline) : listBaselines(dir).at(-1)?.version;
    if (version === undefined) {
      io.err("Chưa có baseline nào; dùng --with <model-path> để so với model khác.");
      return 2;
    }
    if (!Number.isInteger(version) || version < 1) {
      io.err("--baseline must be a positive integer");
      return 2;
    }
    from = baselineModel(dir, version);
    fromLabel = `baseline v${version}`;
  }
  const d = diffModels(from, parseModelForDiff(loadModel(modelPath), modelPath), { includeUnchanged: values.all });
  io.out(values.format === "json" ? JSON.stringify(d, null, 2) : renderDiff(d, fromLabel, "hiện tại").trimEnd());
  return d.identical ? 0 : 1;
}

function audit(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { audit: { type: "string" }, format: { type: "string", default: "text" } } });
  const [modelPath] = positionals;
  if (!modelPath || positionals.length > 1) {
    io.err(USAGE);
    return 2;
  }
  const r = readAudit(auditOf(modelPath, values.audit));
  if (values.format === "json") io.out(JSON.stringify(r, null, 2));
  else {
    if (r.entries.length === 0) io.out("Nhật ký audit trống.");
    for (const e of r.entries) io.out(`${e.at}  ${e.actor.padEnd(14)} ${e.action.padEnd(26)} ${e.target.type} ${e.target.id}${e.rationale ? `  — ${e.rationale}` : ""}`);
    for (const p of r.problems) io.out(`LỖI dòng ${p.line}: ${p.message}`);
  }
  return r.problems.length === 0 ? 0 : 1;
}

/** Roles and permissions from governance.yaml (RBAC when `members` is present). */
function access(args: string[], io: Io): number {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { governance: { type: "string" }, actor: { type: "string" }, format: { type: "string", default: "text" } },
  });
  const [modelPath] = positionals;
  if (!modelPath || positionals.length > 1) {
    io.err(USAGE);
    return 2;
  }
  const gov = governanceOf(modelPath, values.governance);
  const me = values.actor ? { actor: values.actor, roles: rolesOf(gov, values.actor), permissions: permissionsOf(gov, values.actor) } : undefined;
  const summary = {
    configured: gov !== undefined,
    rbac: rbacEnabled(gov),
    approvers: approverIds(gov),
    members: (gov?.members ?? []).map((m) => ({ id: m.id, roles: m.roles, expires_at: m.expires_at })),
    ...(me ? { me } : {}),
  };
  if (values.format === "json") {
    io.out(JSON.stringify(summary, null, 2));
    return 0;
  }
  if (!gov) io.out("Chưa có governance.yaml: chưa ai có quyền duyệt hay publish.");
  else {
    io.out(summary.rbac ? "Phân quyền theo vai trò (members), mặc định từ chối." : "Chế độ cũ: chỉ kiểm tra approvers.");
    io.out(`Approver: ${summary.approvers.join(", ") || "(không có)"}`);
    for (const m of summary.members) io.out(`  ${m.id.padEnd(20)} ${m.roles.join(", ")}${m.expires_at ? `  (hết hạn ${m.expires_at})` : ""}`);
  }
  if (me) io.out(`${me.actor}: vai trò [${me.roles.join(", ")}], quyền [${me.permissions.join(", ")}]`);
  return 0;
}

/** Project metadata in `<workspace>/project.yaml` (owner, scope, status), kept outside the model. */
function project(args: string[], io: Io): number {
  const [sub, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      file: { type: "string" },
      template: { type: "string" },
      project: { type: "string" },
      actor: { type: "string" },
      rationale: { type: "string" },
      status: { type: "string" },
      owner: { type: "string" },
      name: { type: "string" },
      description: { type: "string" },
      domain: { type: "string" },
      format: { type: "string", default: "text" },
      ...GOV_OPTIONS,
    },
  });
  const [modelPath] = positionals;
  if (!modelPath || positionals.length > 1 || !["show", "init", "set"].includes(sub ?? "")) {
    io.err(USAGE);
    return 2;
  }
  const file = values.project ?? besideModel(modelPath, "project.yaml");
  const write = { actor: values.actor ?? "", governance: governanceOf(modelPath, values.governance), auditFile: auditOf(modelPath, values.audit), rationale: values.rationale };
  if (sub === "show") {
    const p = loadProject(file);
    const findings = p ? checkProject(p, loadModel(modelPath) as Parameters<typeof checkProject>[1]) : [];
    if (values.format === "json") io.out(JSON.stringify({ project: p ?? null, findings }, null, 2));
    else if (!p) io.out("Chưa có project.yaml.");
    else {
      io.out(`${p.id} · ${p.name} · trạng thái ${p.status} · owner ${p.owner}${p.business_domain ? ` · domain ${p.business_domain}` : ""}`);
      if (p.objectives.length) io.out(`Mục tiêu: ${p.objectives.join("; ")}`);
      const s = p.scope;
      io.out(`Scope: systems [${s.systems.join(", ")}], applications [${s.applications.join(", ")}], flows [${s.flows.join(", ")}], môi trường [${s.environments.join(", ")}]`);
      for (const c of s.constraints) io.out(`  Giới hạn: ${c}`);
      for (const f of findings) io.out(`${f.severity} ${f.rule_id}: ${f.message}`);
    }
    return findings.some((f) => f.severity === "ERROR") ? 1 : 0;
  }
  if (!values.actor) {
    io.err("--actor is required");
    return 2;
  }
  if (values.status !== undefined && !(PROJECT_STATUSES as readonly string[]).includes(values.status)) {
    io.err(`--status must be one of ${PROJECT_STATUSES.join(", ")}`);
    return 2;
  }
  if (sub === "init") {
    if (!values.file) {
      io.err("--file <project.yaml draft> is required");
      return 2;
    }
    const draft = loadChangeSet(values.file) as Parameters<typeof createProject>[1];
    const template = values.template ? { name: values.template.replace(/^.*[\\/]/, ""), project: loadProject(values.template)! } : undefined;
    if (values.template && !template?.project) {
      io.err(`${values.template}: not found`);
      return 2;
    }
    const p = createProject(file, draft, { ...write, template });
    io.out(`Đã tạo project ${p.id} (owner ${p.owner}, trạng thái ${p.status}); đã ghi ${file}`);
    return 0;
  }
  const patch = Object.fromEntries(
    Object.entries({ status: values.status, owner: values.owner, name: values.name, description: values.description, business_domain: values.domain }).filter(([, v]) => v !== undefined),
  ) as ProjectPatch;
  const r = updateProject(file, patch, write);
  io.out(r.changed.length ? `Đã cập nhật ${r.changed.join(", ")} của project ${r.project.id}.` : "Không có gì thay đổi.");
  return 0;
}

/** Prints a new bearer token once and the line for the BFF tokens file (only the hash is stored). */
function token(args: string[], io: Io): number {
  const [sub, actor, ...extra] = args;
  if (sub !== "new" || !actor || extra.length > 0 || !/^[\w.@:/-]{1,128}$/.test(actor)) {
    io.err(USAGE);
    return 2;
  }
  const value = randomBytes(32).toString("base64url");
  io.out(`Token (chỉ hiện một lần, đưa cho ${actor}): ${value}`);
  io.out(`Dòng cho file ARCHI_TOKENS_FILE: ${actor} ${createHash("sha256").update(value).digest("hex")}`);
  return 0;
}

/** Architecture decision records in `<workspace>/decisions/<id>.yaml`. */
function decision(args: string[], io: Io): number {
  const [sub, ...rest] = args;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      actor: { type: "string" },
      rationale: { type: "string" },
      file: { type: "string" },
      decisions: { type: "string" },
      format: { type: "string", default: "text" },
      ...GOV_OPTIONS,
    },
  });
  const [modelPath, id] = positionals;
  const needsId = sub === "accept" || sub === "reject";
  if (!modelPath || !["new", "accept", "reject", "list", "check"].includes(sub ?? "") || positionals.length !== (needsId ? 2 : 1)) {
    io.err(USAGE);
    return 2;
  }
  const dir = values.decisions ?? besideModel(modelPath, "decisions");
  const json = values.format === "json";
  if (sub === "new") {
    if (!values.file || !values.actor) {
      io.err("--file and --actor are required");
      return 2;
    }
    const r = createDecision(dir, loadChangeSet(values.file) as DecisionDraft, { actor: values.actor, auditFile: auditOf(modelPath, values.audit) });
    if (json) io.out(JSON.stringify(r.decision, null, 2));
    else io.out(`Đã tạo ${r.decision.id} (proposed): ${r.decision.title}\nđã ghi ${r.file}`);
    return 0;
  }
  if (needsId) {
    if (!values.actor) {
      io.err("--actor is required");
      return 2;
    }
    const r = decideDecision(dir, id!, {
      action: sub,
      actor: values.actor,
      rationale: values.rationale,
      governance: governanceOf(modelPath, values.governance),
      elementIds: modelElementIds(loadModel(modelPath)),
      auditFile: auditOf(modelPath, values.audit),
    });
    if (json) io.out(JSON.stringify(r, null, 2));
    else {
      io.out(`${r.decision.id} giờ là "${r.decision.status}" (${values.actor}).`);
      if (r.superseded.length) io.out(`Đã thay thế: ${r.superseded.join(", ")}.`);
    }
    return 0;
  }
  const load = loadDecisions(dir);
  const findings = checkDecisions(load, modelElementIds(loadModel(modelPath)));
  const failed = findings.some((f) => f.severity === "ERROR");
  if (sub === "list") {
    if (json) io.out(JSON.stringify(load.decisions, null, 2));
    else if (load.decisions.length === 0) io.out("Chưa có quyết định nào.");
    else for (const d of load.decisions) io.out(`${d.id.padEnd(10)} ${d.status.padEnd(11)} ${(d.date ?? "").padEnd(11)} ${d.title}${d.superseded_by ? `  (bị thay bởi ${d.superseded_by})` : ""}`);
    if (!json && failed) io.out(`\nCó lỗi trong nhật ký quyết định; chạy \`archi decision check\`.`);
    return 0;
  }
  io.out(json ? JSON.stringify(findings, null, 2) : formatDecisionFindings(findings));
  return failed ? 1 : 0;
}

/**
 * Like run(), plus the async AI discovery path (`discover --ai|--ai-command|--ai-replay`).
 * AI is never used unless one of those flags is given.
 */
export async function runAsync(argv: string[], io: Io = defaultIo): Promise<number> {
  const [command, ...rest] = argv;
  const aiFlag = (a: string) => ["--ai", "--ai-command", "--ai-replay"].some((f) => a === f || a.startsWith(`${f}=`));
  if (command !== "discover" || !rest.some(aiFlag)) return run(argv, io);
  try {
    return await aiDiscover(rest, io);
  } catch (e) {
    if (e instanceof ModelLoadError || (e as { code?: string }).code?.startsWith("ERR_PARSE_ARGS")) {
      io.err((e as Error).message);
      return 2;
    }
    if (e instanceof AiResponseError) {
      io.err(`AI: ${e.message}`);
      return 1;
    }
    throw e;
  }
}

/** AI-assisted discovery: the provider only suggests; the engine grounds and checks every item. */
async function aiDiscover(args: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: "string" },
      id: { type: "string" },
      profile: { type: "string", default: "draft" },
      evidence: { type: "string" },
      format: { type: "string", default: "text" },
      ai: { type: "string" },
      "ai-model": { type: "string" },
      "ai-base-url": { type: "string" },
      "ai-key-env": { type: "string" },
      "ai-bin": { type: "string" },
      "max-tokens": { type: "string" },
      "ai-command": { type: "string" },
      "ai-arg": { type: "string", multiple: true },
      "ai-replay": { type: "string" },
      "ai-timeout": { type: "string" },
      "max-chars": { type: "string" },
    },
  });
  const [modelPath, ...sources] = positionals;
  const modes = [values.ai, values["ai-command"], values["ai-replay"]].filter((v) => v !== undefined).length;
  if (!modelPath || sources.length === 0 || !values.out || modes !== 1) {
    io.err(USAGE);
    return 2;
  }
  if (values.ai !== undefined && !(AI_PROVIDER_KINDS as readonly string[]).includes(values.ai)) {
    io.err(`--ai must be one of ${AI_PROVIDER_KINDS.filter((k) => k !== "command").join(", ")}`);
    return 2;
  }
  if (values.ai === "command") {
    io.err(USAGE);
    return 2;
  }
  if (!(LIFECYCLES as readonly string[]).includes(values.profile!)) {
    io.err(`--profile must be one of ${LIFECYCLES.join(", ")}`);
    return 2;
  }
  if (values.format !== "text" && values.format !== "json") {
    io.err("--format must be text or json");
    return 2;
  }
  const num = (v: string | undefined, name: string) => {
    if (v === undefined) return undefined;
    const n = Number(v);
    if (!Number.isInteger(n) || n <= 0) throw Object.assign(new Error(`${name} must be a positive integer`), { code: "ERR_PARSE_ARGS_INVALID_OPTION_VALUE" });
    return n;
  };
  const timeoutMs = num(values["ai-timeout"], "--ai-timeout");
  const maxChars = num(values["max-chars"], "--max-chars");
  const model = loadModel(modelPath);
  let provider: AiProvider;
  if (values["ai-replay"]) {
    if (!existsSync(values["ai-replay"])) {
      io.err(`Không tìm thấy ${values["ai-replay"]}`);
      return 2;
    }
    provider = replayProvider(readFileSync(values["ai-replay"], "utf8"));
  } else if (values.ai) {
    provider = createAiProvider({
      kind: values.ai as AiProviderKind,
      model: values["ai-model"],
      baseUrl: values["ai-base-url"],
      apiKeyEnv: values["ai-key-env"],
      command: values["ai-bin"],
      timeoutMs,
      maxTokens: num(values["max-tokens"], "--max-tokens"),
    });
  } else provider = commandProvider(values["ai-command"]!, values["ai-arg"] ?? [], { timeoutMs });
  const { store, findings } = loadEvidence(values.evidence ?? defaultEvidenceDir(modelPath));
  const scans = sources.map((root) => scanSources(root));
  const result = await runAiDiscovery(model, scans, provider, { now: new Date().toISOString(), changeSetId: values.id, store, maxChars });
  const report = result.changeSet
    ? (({ after: _after, ...r }) => r)(checkChangeSet(model, result.changeSet, { profile: values.profile as Lifecycle, store, storeFindings: findings }))
    : undefined;
  if (result.changeSet) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, changeSetYaml(result.changeSet));
  }
  if (values.format === "json") {
    io.out(JSON.stringify({ ...result, out: result.changeSet ? values.out : undefined, report }, null, 2));
  } else {
    io.out(formatAiDiscovery(result, result.changeSet ? values.out : undefined));
    if (result.prompt.truncated.length) io.out(`  Không gửi (vượt giới hạn ký tự): ${result.prompt.truncated.join(", ")}`);
    if (report) io.out("\n" + formatChangeReport(report, values.out));
  }
  return !report || report.passed ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runAsync(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
