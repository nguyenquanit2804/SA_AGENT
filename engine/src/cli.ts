#!/usr/bin/env -S npx tsx
// sa-validate --model <file.yaml|json> [--profile draft|review|approved] [--exceptions <file>] [--previous <file>] [--views <dir>] [--baseline <dir>] [--json]
import { parseArgs } from "node:util";
import { loadBaseline, loadExceptions, readYaml } from "./load.ts";
import { countBySeverity, validate } from "./report.ts";
import { NOT_EVALUATED_MODEL_ONLY } from "./rules.ts";
import { loadViewDir } from "./view-check.ts";
import type { ArchitectureModel, LifecycleProfile } from "./types.ts";

const { values } = parseArgs({
  options: {
    model: { type: "string" },
    profile: { type: "string" },
    exceptions: { type: "string" },
    previous: { type: "string" },
    baseline: { type: "string" },
    views: { type: "string" },
    json: { type: "boolean", default: false },
  },
});

if (!values.model) {
  console.error("Cách dùng: sa-validate --model <file> [--profile draft|review|approved] [--exceptions <file>] [--previous <file>] [--views <dir>] [--json]");
  process.exit(2);
}

const model = readYaml(values.model) as ArchitectureModel;
const profile = (values.profile ?? model?.metadata?.lifecycle ?? "draft") as LifecycleProfile;
if (!["draft", "review", "approved"].includes(profile)) {
  console.error(`Profile không hợp lệ: ${profile}`);
  process.exit(2);
}

const report = validate(model, {
  profile,
  baseline: loadBaseline(values.baseline),
  exceptions: values.exceptions ? loadExceptions(values.exceptions) : [],
  previous: values.previous ? (readYaml(values.previous) as ArchitectureModel) : undefined,
  views: values.views ? loadViewDir(values.views) : undefined,
});

if (values.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const n = countBySeverity(report);
  console.log(`Model ${report.project_id} | profile ${profile} | rules ${report.rules_version}`);
  for (const f of report.findings) {
    const refs = f.affected_refs.map((r) => ("type" in r ? `${r.type}:${r.id}` : `Rel:${r.id}`)).join(", ");
    console.log(`  ${f.id} ${f.severity.padEnd(7)} ${f.rule_id.padEnd(13)} ${f.message}${refs ? `  [${refs}]` : ""}${f.exception_id ? `  (exception ${f.exception_id})` : ""}`);
  }
  console.log(`ERROR ${n.ERROR} / WARNING ${n.WARNING} / INFO ${n.INFO}${n.excepted ? ` / có exception ${n.excepted}` : ""} → ${report.passed ? "PASS" : "FAIL"}`);
  const pending = [
    ...(values.views ? [] : [`${NOT_EVALUATED_MODEL_ONLY.join(", ")} (cần --views)`]),
    ...(values.previous ? [] : ["MOD-ID-003 (cần --previous)"]),
  ];
  if (pending.length) console.log(`Chưa đánh giá: ${pending.join("; ")}`);
}
process.exit(report.passed ? 0 : 1);
