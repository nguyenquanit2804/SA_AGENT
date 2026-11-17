// Workspaces, model, validation and views.
import { z } from "zod";
import type { ViewId } from "@sa-agent/engine";
import type { Route } from "../http/router.js";
import { toDiffDto, toModelDto, toValidationDto, toViewDto, toWorkspaceDto } from "../mappers/ui-mapper.js";
import type { ModelService } from "../services/model-service.js";
import { Id, ProfileBody, ViewParams, WorkspaceParams } from "./schemas.js";

const ViewQuery = z.object({ flow: Id.optional() });
const CreateWorkspaceBody = z.strictObject({ name: z.string().trim().min(1).max(120) });
const DiffQuery = z.object({ baseline: z.coerce.number().int().positive().optional() });

export function modelRoutes(models: ModelService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces",
      handler: () => ({ body: models.listWorkspaces().map(toWorkspaceDto) }),
    },
    {
      method: "POST",
      path: "/api/workspaces",
      // A new, empty draft workspace; only its display name is asked for.
      handler: ({ body }) => {
        const { name } = CreateWorkspaceBody.parse(body);
        return { status: 201, body: toWorkspaceDto(models.createWorkspace(name)) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/model",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: toModelDto(models.getModel(ws)) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/validate",
      permission: "model.validate",
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { profile } = ProfileBody.parse(body);
        return { body: toValidationDto(models.validate(ws, profile)) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/views/:viewId",
      permission: "model.read",
      handler: ({ params, query }) => {
        const { ws, viewId } = ViewParams.parse(params);
        const { flow } = ViewQuery.parse(Object.fromEntries(query));
        return { body: toViewDto(viewId as ViewId, models.view(ws, viewId, flow)) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/diff",
      permission: "model.read",
      handler: ({ params, query }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { baseline } = DiffQuery.parse(Object.fromEntries(query));
        const r = models.diff(ws, baseline);
        return { body: toDiffDto(r.baseline, r.diff) };
      },
    },
  ];
}
