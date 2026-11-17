// Reads an Architecture Model from disk. Two layouts are supported:
//
//   single file   model.yaml | model.json   — the whole ArchitectureModel
//   directory     model.yaml                — model_version, metadata, optional deployment_topology
//                 entities/<collection>.yaml — one array per entity collection (e.g. systems.yaml)
//                 relationships.yaml        — Relationship[]
//                 topology.yaml             — DeploymentTopology (alternative to the key in model.yaml)
//
// The directory layout keeps diffs small and lets CODEOWNERS split ownership by file.
// Missing entity collections and relationships default to empty arrays; everything
// else is left for the validator to judge.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { parse } from "yaml";
import { COLLECTION_KEYS, type CollectionKey } from "./schema.js";

export class ModelLoadError extends Error {}

function readDoc(file: string): unknown {
  const text = readFileSync(file, "utf8");
  try {
    return extname(file) === ".json" ? JSON.parse(text) : parse(text);
  } catch (e) {
    throw new ModelLoadError(`${file}: ${(e as Error).message}`);
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function withDefaults(doc: Record<string, unknown>): Record<string, unknown> {
  const entities = isRecord(doc.entities) ? { ...doc.entities } : {};
  for (const key of COLLECTION_KEYS) entities[key] ??= [];
  return { ...doc, entities, relationships: doc.relationships ?? [] };
}

function loadDirectory(dir: string): Record<string, unknown> {
  const rootFile = ["model.yaml", "model.yml", "model.json"].map((f) => join(dir, f)).find(existsSync);
  if (!rootFile) throw new ModelLoadError(`${dir}: missing model.yaml`);
  const root = readDoc(rootFile);
  if (!isRecord(root)) throw new ModelLoadError(`${rootFile}: expected a mapping`);
  const doc: Record<string, unknown> = { ...root };

  const entitiesDir = join(dir, "entities");
  if (existsSync(entitiesDir)) {
    const entities: Record<string, unknown> = isRecord(doc.entities) ? { ...doc.entities } : {};
    for (const file of readdirSync(entitiesDir).sort()) {
      if (![".yaml", ".yml", ".json"].includes(extname(file))) continue;
      const key = basename(file, extname(file));
      if (!(COLLECTION_KEYS as string[]).includes(key)) {
        throw new ModelLoadError(`${join(entitiesDir, file)}: unknown entity collection "${key}"`);
      }
      if (key in entities) throw new ModelLoadError(`${key}: defined in both model.yaml and entities/${file}`);
      entities[key as CollectionKey] = readDoc(join(entitiesDir, file)) ?? [];
    }
    doc.entities = entities;
  }

  const relFile = join(dir, "relationships.yaml");
  if (existsSync(relFile)) {
    if ("relationships" in doc) throw new ModelLoadError("relationships: defined in both model.yaml and relationships.yaml");
    doc.relationships = readDoc(relFile) ?? [];
  }

  const topoFile = join(dir, "topology.yaml");
  if (existsSync(topoFile)) {
    if ("deployment_topology" in doc) throw new ModelLoadError("deployment_topology: defined in both model.yaml and topology.yaml");
    doc.deployment_topology = readDoc(topoFile);
  }
  return doc;
}

/** Returns the raw (unvalidated) model document found at `path`. */
export function loadModel(path: string): unknown {
  if (!existsSync(path)) throw new ModelLoadError(`${path}: not found`);
  const doc = statSync(path).isDirectory() ? loadDirectory(path) : readDoc(path);
  if (!isRecord(doc)) throw new ModelLoadError(`${path}: expected a mapping at the top level`);
  return withDefaults(doc);
}
