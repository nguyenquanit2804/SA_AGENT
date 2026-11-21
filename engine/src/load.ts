import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { CatalogueEntry, GovernanceException, RuleDefinition } from "./types.ts";

const here = dirname(fileURLToPath(import.meta.url));

// Mặc định đọc baseline tiếng Việt trong repo (key, id, enum giữ tiếng Anh).
export const DEFAULT_BASELINE_DIR = resolve(here, "../../architecture_ai_vi/baseline");
export const SCHEMA_PATH = resolve(here, "../schema/architecture-model.schema.json");

export function readYaml(path: string): unknown {
  return parse(readFileSync(path, "utf8"));
}

export type Baseline = {
  catalogue: CatalogueEntry[];
  catalogueVersion: string;
  rules: Map<string, RuleDefinition>;
  rulesVersion: string;
};

export function loadBaseline(dir = DEFAULT_BASELINE_DIR): Baseline {
  const rel = readYaml(resolve(dir, "relationships.yaml")) as { version: string; relationships: CatalogueEntry[] };
  const val = readYaml(resolve(dir, "validation-rules.yaml")) as { version: string; rules: RuleDefinition[] };
  if (!Array.isArray(rel?.relationships)) throw new Error("relationships.yaml: thiếu danh sách relationships");
  if (!Array.isArray(val?.rules)) throw new Error("validation-rules.yaml: thiếu danh sách rules");
  return {
    catalogue: rel.relationships,
    catalogueVersion: String(rel.version),
    rules: new Map(val.rules.map((r) => [r.id, r])),
    rulesVersion: String(val.version),
  };
}

export function loadExceptions(path: string): GovernanceException[] {
  const data = readYaml(path) as { exceptions?: GovernanceException[] } | GovernanceException[];
  const list = Array.isArray(data) ? data : data?.exceptions;
  if (!Array.isArray(list)) throw new Error(`${path}: cần một danh sách hoặc key exceptions`);
  return list;
}
