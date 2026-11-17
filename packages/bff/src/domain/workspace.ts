// What the services know about a workspace. File paths stay inside the repositories.
import type { ChangeFinding, EvidenceStore } from "@sa-agent/engine";

/** IDs used in URLs: workspaces, change sets, flows. No dots or separators, so never a path. */
export const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export type Evidence = { store: EvidenceStore; findings: ChangeFinding[] };

/** A change-set file as read from `<workspace>/changes/`; `raw` is not schema-checked yet. */
export type StoredChangeSet = { id: string; fileName: string; raw: unknown };
