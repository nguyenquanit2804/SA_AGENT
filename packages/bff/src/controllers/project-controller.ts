// Project metadata: owner, scope, status (`<ws>/project.yaml`). Who may write is decided by the
// engine (project owner or approver), so a completed project can still be reopened by its owner.
import type { Route } from "../http/router.js";
import { toProjectDto } from "../mappers/ui-mapper.js";
import type { ProjectService } from "../services/project-service.js";
import { CreateProjectBody, UpdateProjectBody, WorkspaceParams } from "./schemas.js";

export function projectRoutes(projects: ProjectService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces/:ws/project",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: toProjectDto(projects.get(ws)) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/project",
      permission: "model.read",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { actor, rationale, ...fields } = CreateProjectBody.parse(body);
        return { status: 201, body: toProjectDto(projects.create(ws, fields as Parameters<ProjectService["create"]>[1], actor, rationale)) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/project/update",
      permission: "model.read",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { actor, rationale, ...patch } = UpdateProjectBody.parse(body);
        const r = projects.update(ws, patch as Parameters<ProjectService["update"]>[1], actor, rationale);
        return { body: { ...toProjectDto(r), changed: r.changed } };
      },
    },
  ];
}
