// Deterministic validator for Architecture Model v0.2.
// Stage 1 checks the structural schema; stage 2 (only when stage 1 is clean)
// resolves references against relationships.yaml and runs validation-rules.yaml.
// Same model + same catalogue + same profile ⇒ same findings, in the same order.
import type { z } from "zod";
import { type Catalog, type RelationshipRule, type Severity, findRelationshipRule, loadCatalog } from "./catalog.js";
import {
  ArchitectureModel,
  COLLECTION_KEYS,
  COLLECTIONS,
  type AnyEntity,
  type EntityType,
  type Lifecycle,
  type Relationship,
} from "./schema.js";
import { RULE_CHECKS } from "./rules/index.js";

export type AffectedRef = { type: EntityType | "Relationship" | "TopologyNode" | "TopologyConnection" | "Model"; id: string };

export type ValidationFinding = {
  id: string;
  rule_id: string;
  severity: Severity;
  message: string;
  affected_refs: AffectedRef[];
  lifecycle: Lifecycle;
  exception_id?: string;
  evidence_ids?: string[];
};

export type ValidationResult = {
  profile: Lifecycle;
  passed: boolean;
  /** False when schema errors stopped validation before the semantic rules ran. */
  semantic_checks_run: boolean;
  counts: Record<Severity, number>;
  findings: ValidationFinding[];
  catalog: { relationships_version: string; rules_version: string };
};

export type ValidateOptions = {
  /** Validation profile; defaults to metadata.lifecycle, then "draft". */
  profile?: Lifecycle;
  catalog?: Catalog;
};

export type IndexedEntity = { type: EntityType; entity: AnyEntity };
export type ResolvedRelationship = { rel: Relationship; rule: RelationshipRule };

/** Read-only view of a structurally valid model, shared by all rule checks. */
export class RuleContext {
  readonly entities = new Map<string, IndexedEntity>();
  readonly resolved: ResolvedRelationship[] = [];
  private readonly out = new Map<string, ResolvedRelationship[]>();
  private readonly in = new Map<string, ResolvedRelationship[]>();
  private readonly raw: Omit<ValidationFinding, "id">[] = [];

  constructor(
    readonly model: ArchitectureModel,
    readonly catalog: Catalog,
    readonly profile: Lifecycle,
  ) {}

  report(ruleId: string, message: string, refs: AffectedRef[]): void {
    const rule = this.catalog.rules.get(ruleId);
    if (!rule) throw new Error(`Rule ${ruleId} is not declared in validation-rules.yaml`);
    this.raw.push({ rule_id: ruleId, severity: rule.severity[this.profile], message, affected_refs: refs, lifecycle: this.profile });
  }

  entitiesOf<T extends AnyEntity = AnyEntity>(type: EntityType): T[] {
    for (const key of COLLECTION_KEYS) if (COLLECTIONS[key].type === type) return this.model.entities[key] as T[];
    return [];
  }

  addResolved(r: ResolvedRelationship): void {
    this.resolved.push(r);
    push(this.out, `${r.rule.id}|${r.rel.source.id}`, r);
    push(this.in, `${r.rule.id}|${r.rel.target.id}`, r);
  }

  /** Resolved relationships of catalogue entry `ruleId` whose source is `id`. */
  outgoing(ruleId: string, id: string): ResolvedRelationship[] {
    return this.out.get(`${ruleId}|${id}`) ?? [];
  }

  /** Resolved relationships of catalogue entry `ruleId` whose target is `id`. */
  incoming(ruleId: string, id: string): ResolvedRelationship[] {
    return this.in.get(`${ruleId}|${id}`) ?? [];
  }

  byRule(ruleId: string): ResolvedRelationship[] {
    return this.resolved.filter((r) => r.rule.id === ruleId);
  }

  findings(): Omit<ValidationFinding, "id">[] {
    return this.raw;
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function entityRef(type: EntityType, id: string): AffectedRef {
  return { type, id };
}

export function relRef(id: string): AffectedRef {
  return { type: "Relationship", id };
}

// ---- Stage 1: schema --------------------------------------------------------

function schemaRuleFor(issue: z.core.$ZodIssue): string {
  const last = issue.path[issue.path.length - 1];
  const isMissingOrEmpty =
    (issue.code === "invalid_type" && (issue as { input?: unknown }).input === undefined) || issue.code === "too_small";
  if ((last === "id" || last === "name") && isMissingOrEmpty) return "MOD-ID-002";
  if (issue.code === "invalid_value") {
    return last === "role" && issue.path.includes("attributes") ? "DATA-001" : "MOD-SCH-002";
  }
  return "MOD-SCH-001";
}

function schemaRefFor(input: unknown, path: PropertyKey[]): AffectedRef {
  const [root, collection, index] = path;
  const pathText = path.map(String).join(".") || "(root)";
  if (root === "entities" && typeof collection === "string" && typeof index === "number" && collection in COLLECTIONS) {
    const raw = ((input as { entities: Record<string, unknown[]> }).entities[collection] ?? [])[index] as { id?: unknown };
    const id = typeof raw?.id === "string" && raw.id ? raw.id : `${collection}[${index}]`;
    return { type: COLLECTIONS[collection as keyof typeof COLLECTIONS].type, id };
  }
  if (root === "relationships" && typeof collection === "number") {
    const raw = ((input as { relationships: unknown[] }).relationships ?? [])[collection] as { id?: unknown };
    return relRef(typeof raw?.id === "string" && raw.id ? raw.id : `relationships[${collection}]`);
  }
  return { type: "Model", id: pathText };
}

// ---- Orchestration ---------------------------------------------------------

const SEVERITY_ORDER: Record<Severity, number> = { ERROR: 0, WARNING: 1, INFO: 2 };

function finalize(
  raw: Omit<ValidationFinding, "id">[],
  profile: Lifecycle,
  catalog: Catalog,
  semantic: boolean,
): ValidationResult {
  const key = (f: Omit<ValidationFinding, "id">) =>
    `${f.affected_refs.map((r) => `${r.type}:${r.id}`).join(",")}\u0000${f.message}`;
  const sorted = [...raw].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.rule_id.localeCompare(b.rule_id) ||
      key(a).localeCompare(key(b)),
  );
  const findings = sorted.map((f, i) => ({ id: `F-${String(i + 1).padStart(4, "0")}`, ...f }));
  const counts: Record<Severity, number> = { ERROR: 0, WARNING: 0, INFO: 0 };
  for (const f of findings) counts[f.severity]++;
  return {
    profile,
    passed: counts.ERROR === 0,
    semantic_checks_run: semantic,
    counts,
    findings,
    catalog: { relationships_version: catalog.relationshipsVersion, rules_version: catalog.rulesVersion },
  };
}

function lifecycleOf(input: unknown): Lifecycle | undefined {
  const lc = (input as { metadata?: { lifecycle?: unknown } })?.metadata?.lifecycle;
  return lc === "draft" || lc === "review" || lc === "approved" ? lc : undefined;
}

export function validateModel(input: unknown, options: ValidateOptions = {}): ValidationResult {
  const catalog = options.catalog ?? loadCatalog();
  const profile = options.profile ?? lifecycleOf(input) ?? "draft";

  const parsed = ArchitectureModel.safeParse(input);
  if (!parsed.success) {
    const raw = parsed.error.issues.map((issue) => {
      const ruleId = schemaRuleFor(issue);
      const rule = catalog.rules.get(ruleId)!;
      const path = issue.path.map(String).join(".") || "(root)";
      return {
        rule_id: ruleId,
        severity: rule.severity[profile],
        message: `${path}: ${issue.message}`,
        affected_refs: [schemaRefFor(input, issue.path)],
        lifecycle: profile,
      };
    });
    return finalize(raw, profile, catalog, false);
  }

  const ctx = new RuleContext(parsed.data, catalog, profile);
  for (const check of RULE_CHECKS) check(ctx);
  return finalize(ctx.findings(), profile, catalog, true);
}

export { findRelationshipRule };
