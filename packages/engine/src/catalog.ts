// Loads the relationship catalogue and validation rule catalogue from the
// baseline specification so the YAML files stay the single source of truth.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { EntityType, Lifecycle, RelationshipType } from "./schema.js";

export type Severity = "ERROR" | "WARNING" | "INFO";

export type Multiplicity = { min: 0 | 1; max: 1 | "N" };

export type AttributeSpec =
  | { name: string; required: boolean; kind: "enum"; values: string[] }
  | { name: string; required: boolean; kind: "string" };

export type RelationshipRule = {
  id: string; // R01…R23
  type: RelationshipType;
  name: string;
  sources: EntityType[];
  targets: EntityType[];
  /** Number of targets allowed for one source. */
  perSource: Multiplicity;
  /** Number of sources allowed for one target. */
  perTarget: Multiplicity;
  attributes: AttributeSpec[];
};

export type ValidationRule = {
  id: string;
  name: string;
  description: string;
  severity: Record<Lifecycle, Severity>;
};

export type Catalog = {
  relationshipsVersion: string;
  rulesVersion: string;
  relationships: RelationshipRule[];
  rules: Map<string, ValidationRule>;
};

/** Default: architecture_ai/baseline at the repository root; override with ARCHI_SPEC_DIR. */
export function defaultSpecDir(): string {
  if (process.env.ARCHI_SPEC_DIR) return resolve(process.env.ARCHI_SPEC_DIR);
  // Works from both packages/engine/src and packages/engine/dist.
  return fileURLToPath(new URL("../../../architecture_ai/baseline/", import.meta.url));
}

function parseMultiplicity(raw: string, where: string): Multiplicity {
  const m = /^([01])\.\.(1|N)$/.exec(raw);
  if (!m) throw new Error(`${where}: unsupported cardinality "${raw}"`);
  return { min: Number(m[1]) as 0 | 1, max: m[2] === "N" ? "N" : 1 };
}

function asList<T extends string>(v: T | T[]): T[] {
  return Array.isArray(v) ? v : [v];
}

type RawRelationship = {
  id: string;
  type: RelationshipType;
  name: string;
  source: EntityType | EntityType[];
  target: EntityType | EntityType[];
  cardinality: { source: string; target: string };
  attributes?: Record<string, { type: string; required?: boolean }>;
};

type RawRule = { id: string; name: string; description: string; severity: Record<Lifecycle, Severity> };

export function loadCatalog(specDir: string = defaultSpecDir()): Catalog {
  const relDoc = parse(readFileSync(join(specDir, "relationships.yaml"), "utf8")) as {
    version: string;
    relationships: RawRelationship[];
  };
  const ruleDoc = parse(readFileSync(join(specDir, "validation-rules.yaml"), "utf8")) as {
    version: string;
    rules: RawRule[];
  };

  const relationships = relDoc.relationships.map((r): RelationshipRule => ({
    id: r.id,
    type: r.type,
    name: r.name,
    sources: asList(r.source),
    targets: asList(r.target),
    perSource: parseMultiplicity(r.cardinality.source, r.id),
    perTarget: parseMultiplicity(r.cardinality.target, r.id),
    attributes: Object.entries(r.attributes ?? {}).map(([name, spec]): AttributeSpec => {
      const required = spec.required ?? false;
      return spec.type === "string"
        ? { name, required, kind: "string" }
        : { name, required, kind: "enum", values: spec.type.split("|").map((s) => s.trim()) };
    }),
  }));

  const rules = new Map<string, ValidationRule>();
  for (const r of ruleDoc.rules) rules.set(r.id, r);

  return {
    relationshipsVersion: String(relDoc.version),
    rulesVersion: String(ruleDoc.version),
    relationships,
    rules,
  };
}

/** Finds the catalogue entry for a relationship type and endpoint pair. */
export function findRelationshipRule(
  catalog: Catalog,
  type: RelationshipType,
  source: EntityType,
  target: EntityType,
): RelationshipRule | undefined {
  return catalog.relationships.find(
    (r) => r.type === type && r.sources.includes(source) && r.targets.includes(target),
  );
}
