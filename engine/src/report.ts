import { createHash } from "node:crypto";
import { loadBaseline, type Baseline } from "./load.ts";
import { buildCtx, NON_EXCEPTABLE, RULES } from "./rules.ts";
import { checkSchema, schemaVersion } from "./schema.ts";
import { checkView, diffStateOnModel, type StoredView } from "./view-check.ts";
import type {
  ArchitectureModel, EntityRef, GovernanceException, LifecycleProfile, RawFinding, ValidationFinding, ValidationReport,
} from "./types.ts";

export type ValidateOptions = {
  profile: LifecycleProfile;
  baseline?: Baseline;
  exceptions?: GovernanceException[];
  previous?: ArchitectureModel;
  executedBy?: string;
  now?: Date;
  // View đã lưu (URD-05). Có thì kiểm VIEW-001..004 và phần view của VIEW-005.
  views?: StoredView[];
};

const isEntityRef = (r: unknown): r is EntityRef => !!r && typeof r === "object" && "type" in r;

// Exception che finding khi: active, chưa hết hạn, đúng rule, rule cho phép exception,
// và mọi EntityRef của finding nằm trong scope.
function findException(f: RawFinding, list: GovernanceException[], now: Date): GovernanceException | undefined {
  if (NON_EXCEPTABLE.has(f.rule_id)) return undefined;
  return list.find((x) => x.status === "active" && x.rule_id === f.rule_id
    && (!x.expires_at || new Date(x.expires_at) > now)
    && f.affected_refs.filter(isEntityRef).length > 0
    && f.affected_refs.filter(isEntityRef).every((r) => x.scope.some((s) => s.type === r.type && s.id === r.id)));
}

export function validate(model: ArchitectureModel, opts: ValidateOptions): ValidationReport {
  const baseline = opts.baseline ?? loadBaseline();
  const now = opts.now ?? new Date();
  const raw: RawFinding[] = [...checkSchema(model)];
  const ctx = buildCtx(model, baseline.catalogue, opts.previous);
  for (const [ruleId, fn] of Object.entries(RULES)) {
    if (!baseline.rules.has(ruleId)) throw new Error(`Rule ${ruleId} có code nhưng không có trong validation-rules.yaml`);
    raw.push(...fn(ctx));
  }
  raw.push(...diffStateOnModel(ctx));
  for (const v of opts.views ?? []) raw.push(...checkView(ctx, v));

  const findings: ValidationFinding[] = raw.map((f, i) => {
    const def = baseline.rules.get(f.rule_id);
    if (!def) throw new Error(`Rule ${f.rule_id} không có trong validation-rules.yaml`);
    const exc = findException(f, opts.exceptions ?? [], now);
    return {
      id: `VF-${String(i + 1).padStart(3, "0")}`,
      rule_id: f.rule_id,
      severity: def.severity[opts.profile],
      message: f.message,
      affected_refs: f.affected_refs,
      lifecycle: opts.profile,
      ...(exc ? { exception_id: exc.id } : {}),
    };
  });

  const order = { ERROR: 0, WARNING: 1, INFO: 2 } as const;
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.rule_id.localeCompare(b.rule_id));
  findings.forEach((f, i) => { f.id = `VF-${String(i + 1).padStart(3, "0")}`; });

  return {
    id: `VR-${model?.metadata?.id ?? "UNKNOWN"}-${opts.profile}-${now.toISOString().replace(/[-:.]/g, "")}`,
    project_id: String(model?.metadata?.id ?? "unknown"),
    model_ref: {
      model_version: model?.model_version,
      model_checksum: "sha256:" + createHash("sha256").update(JSON.stringify(model)).digest("hex"),
    },
    profile: opts.profile,
    schema_version: schemaVersion(),
    rules_version: baseline.rulesVersion,
    findings,
    passed: !findings.some((f) => f.severity === "ERROR" && !f.exception_id),
    executed_at: now.toISOString(),
    executed_by: opts.executedBy ?? "sa-validate",
  };
}

export function countBySeverity(r: ValidationReport) {
  const open = r.findings.filter((f) => !f.exception_id);
  return {
    ERROR: open.filter((f) => f.severity === "ERROR").length,
    WARNING: open.filter((f) => f.severity === "WARNING").length,
    INFO: open.filter((f) => f.severity === "INFO").length,
    excepted: r.findings.length - open.length,
  };
}
