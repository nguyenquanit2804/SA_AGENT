// Generated documents (SAD, RTM, ADR log, views) under `<workspace>/docs`: freshness against the
// current model and decision log, and regeneration.
import type { Generated, Lifecycle, Manifest, StatusReport } from "@sa-agent/engine";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";
import { generate } from "./generate.js";

/** `report` is undefined until documents were generated once. */
export type DocStatus = { generated: Generated; manifest?: Manifest; report?: StatusReport };

export class DocService {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  status(ws: string): DocStatus {
    const generated = generate(this.workspaces.loadModel(ws), undefined, this.workspaces.loadDecisions(ws));
    const manifest = this.workspaces.readManifest(ws);
    return { generated, manifest, report: manifest ? this.workspaces.docStatus(ws, manifest, generated) : undefined };
  }

  generate(ws: string, profile?: Lifecycle): { generated: Generated; written: string[] } {
    const generated = generate(this.workspaces.loadModel(ws), profile, this.workspaces.loadDecisions(ws));
    return { generated, written: this.workspaces.writeDeliverables(ws, generated) };
  }
}
