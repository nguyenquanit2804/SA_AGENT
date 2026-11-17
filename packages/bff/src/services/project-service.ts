// Project metadata (`<ws>/project.yaml`): owner, scope, status. Policy (who may edit, rationale,
// owner must be a person) is enforced by the engine; this layer only sequences the calls.
import { checkProject, type Project, type ProjectFinding, type ProjectPatch, type ProjectUpdate } from "@sa-agent/engine";
import { NotFoundError } from "../domain/errors.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";

export type ProjectView = { project?: Project; findings: ProjectFinding[] };

export class ProjectService {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  get(ws: string): ProjectView {
    const project = this.workspaces.loadProject(ws);
    if (!project) return { findings: [] };
    return { project, findings: checkProject(project, this.workspaces.loadModel(ws) as Parameters<typeof checkProject>[1]) };
  }

  create(ws: string, fields: Pick<Project, "id" | "name" | "owner"> & ProjectPatch, actor: string, rationale?: string): ProjectView {
    this.workspaces.createProject(ws, fields, actor, rationale);
    return this.get(ws);
  }

  update(ws: string, patch: ProjectPatch, actor: string, rationale?: string): ProjectView & { changed: string[] } {
    if (!this.workspaces.loadProject(ws)) throw new NotFoundError(`Workspace "${ws}" chưa có project.yaml`);
    const r: ProjectUpdate = this.workspaces.updateProject(ws, patch, actor, rationale);
    return { ...this.get(ws), changed: r.changed };
  }
}
