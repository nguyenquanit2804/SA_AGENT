import type { RuleContext } from "../validate.js";
import { checkCardinality } from "./cardinality.js";
import { checkDataAndEvents } from "./data-events.js";
import { checkDeployment } from "./deployment.js";
import { checkFlows } from "./flows.js";
import { checkStructure } from "./structure.js";

/** Semantic checks in execution order; checkStructure must run first. */
export const RULE_CHECKS: ((ctx: RuleContext) => void)[] = [
  checkStructure,
  checkCardinality,
  checkDataAndEvents,
  checkFlows,
  checkDeployment,
];

export type RuleCoverage =
  | { status: "implemented" }
  | { status: "covered-by"; rule: string }
  | { status: "not-applicable"; reason: string };

/**
 * How each rule in validation-rules.yaml is handled by single-model validation.
 * A test keeps this table in sync with the YAML catalogue.
 */
export const RULE_COVERAGE: Record<string, RuleCoverage> = {
  "MOD-ID-001": { status: "implemented" },
  "MOD-ID-002": { status: "implemented" },
  "MOD-ID-003": { status: "not-applicable", reason: "Needs the previous model version; belongs to model diff / change apply." },
  "MOD-SCH-001": { status: "implemented" },
  "MOD-SCH-002": { status: "implemented" },
  "MOD-REF-001": { status: "implemented" },
  "MOD-REL-001": { status: "implemented" },
  "MOD-REL-002": { status: "implemented" },
  "MOD-REL-003": { status: "implemented" },
  "REL-CARD-001": { status: "implemented" },
  "REL-OWN-001": { status: "implemented" },
  "REL-OWN-002": { status: "implemented" },
  "REL-OWN-003": { status: "implemented" },
  "REL-OWN-004": { status: "implemented" },
  "REL-OWN-005": { status: "implemented" },
  "REL-OWN-006": { status: "implemented" },
  "REL-OWN-007": { status: "implemented" },
  "REL-OWN-008": { status: "implemented" },
  "REL-SELF-001": { status: "implemented" },
  "REL-SELF-002": { status: "implemented" },
  "REL-CYCLE-001": { status: "implemented" },
  "REL-CAP-001": { status: "implemented" },
  "REL-INT-001": { status: "implemented" },
  "REL-INT-002": { status: "not-applicable", reason: "Model v0.2 has no field marking a capability as externally consumable." },
  "DATA-001": { status: "implemented" },
  "DATA-002": { status: "implemented" },
  "DATA-003": { status: "implemented" },
  "DATA-004": { status: "implemented" },
  "DATA-005": { status: "not-applicable", reason: "Modelling guidance; enforced structurally by separate R10/R11/R12 relationships." },
  "EVT-001": { status: "implemented" },
  "EVT-002": { status: "implemented" },
  "EVT-003": { status: "implemented" },
  "EVT-004": { status: "not-applicable", reason: "Interpretation guidance; no model state to check." },
  "UC-001": { status: "implemented" },
  "UC-002": { status: "implemented" },
  "UC-003": { status: "covered-by", rule: "REL-OWN-007" },
  "UC-004": { status: "implemented" },
  "UC-005": { status: "not-applicable", reason: "Requirement refs are external IDs and are intentionally not resolved." },
  "FLOW-001": { status: "implemented" },
  "FLOW-002": { status: "implemented" },
  "FLOW-003": { status: "implemented" },
  "FLOW-004": { status: "implemented" },
  "FLOW-005": { status: "implemented" },
  "FLOW-006": { status: "implemented" },
  "FLOW-007": { status: "implemented" },
  "FLOW-008": { status: "implemented" },
  "FLOW-009": { status: "implemented" },
  "FLOW-010": { status: "implemented" },
  "FLOW-011": { status: "not-applicable", reason: "Condition semantics are out of scope for V1." },
  "DEP-001": { status: "implemented" },
  "DEP-002": { status: "implemented" },
  "DEP-003": { status: "implemented" },
  "DEP-004": { status: "implemented" },
  "DEP-005": { status: "implemented" },
  "DEP-006": { status: "implemented" },
  "DEP-007": { status: "implemented" },
  "VIEW-001": { status: "not-applicable", reason: "View rules run during view generation (URD-05)." },
  "VIEW-002": { status: "not-applicable", reason: "View rules run during view generation (URD-05)." },
  "VIEW-003": { status: "not-applicable", reason: "View rules run during view generation (URD-05)." },
  "VIEW-004": { status: "not-applicable", reason: "View rules run during view generation (URD-05)." },
  "VIEW-005": { status: "not-applicable", reason: "Enforced by the strict schema: entities have no comparison-status fields." },
};
