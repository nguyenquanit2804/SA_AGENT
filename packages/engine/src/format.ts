import type { ValidationResult } from "./validate.js";

/** Human-readable report, one line per finding. */
export function formatText(result: ValidationResult, label = "model"): string {
  const lines = result.findings.map(
    (f) => `${f.severity.padEnd(7)} ${f.rule_id.padEnd(13)} ${f.message}`,
  );
  const { ERROR, WARNING, INFO } = result.counts;
  const status = result.passed ? "PASS" : "FAIL";
  lines.push(
    "",
    `${status}  ${label}  profile=${result.profile}  errors=${ERROR} warnings=${WARNING} info=${INFO}`,
  );
  if (!result.semantic_checks_run) lines.push("Schema errors found; semantic rules were not run.");
  return lines.join("\n");
}
