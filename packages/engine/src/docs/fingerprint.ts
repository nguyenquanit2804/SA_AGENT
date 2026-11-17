// Content hashes that tie deliverables to a model version (FR-12.12) and let
// staleness checks name exactly which elements changed (FR-12.13).
import { createHash } from "node:crypto";
import { COLLECTION_KEYS, type AnyEntity, type ArchitectureModel } from "../schema.js";

/** JSON with object keys sorted, so equal data always hashes the same. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v,
  );
}

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Element key → short hash. Keys: entity/relationship ID, "Model", "TopologyNode:<id>", "TopologyConnection:<from>><to>:<type>". */
export function elementHashes(model: ArchitectureModel): Map<string, string> {
  const hashes = new Map<string, string>();
  const put = (key: string, value: unknown) => hashes.set(key, sha256(canonicalJson(value)).slice(0, 16));
  put("Model", { model_version: model.model_version, metadata: model.metadata });
  for (const key of COLLECTION_KEYS) for (const e of model.entities[key] as AnyEntity[]) put(e.id, e);
  for (const r of model.relationships) put(r.id, r);
  for (const n of model.deployment_topology?.nodes ?? []) put(`TopologyNode:${n.id}`, n);
  for (const c of model.deployment_topology?.connections ?? []) put(`TopologyConnection:${c.from}>${c.to}:${c.type}`, c);
  return hashes;
}

/** Fingerprint of the whole model: order-independent over its elements. */
export function modelFingerprint(model: ArchitectureModel): string {
  const hashes = elementHashes(model);
  return sha256([...hashes.keys()].sort().map((k) => `${k}=${hashes.get(k)}`).join("\n"));
}
