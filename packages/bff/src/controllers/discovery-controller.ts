// Discovery from source trees into a proposed change set, deterministic or AI-assisted.
import type { Route } from "../http/router.js";
import { toDiscoveryDto } from "../mappers/ui-mapper.js";
import type { DiscoveryService } from "../services/discovery-service.js";
import { DiscoverBody, Id, QuickReBody, WorkspaceParams } from "./schemas.js";
import { z } from "zod";

const QuickRunParams = z.object({ ws: Id, run: Id });

export function discoveryRoutes(discovery: DiscoveryService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/ai",
      // Which provider the server uses (kind, model, endpoint host); never a key or URL credentials.
      handler: () => ({ body: discovery.aiStatus() }),
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/discover",
      permission: "source.ingest",
      handler: async ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const input = DiscoverBody.parse(body);
        const { result, report, ai, preview } = await discovery.discover(ws, input);
        // 201 when a change set was saved; 200 when there was nothing new to propose.
        return { status: result.changeSet ? 201 : 200, body: toDiscoveryDto(result, report, ai, preview) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/quick-re",
      permission: "source.ingest",
      // Unattended run to documents; writes only <ws>/quick-re/<run>/, never the model.
      handler: async ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const input = QuickReBody.parse(body);
        const { result, report, ai, preview, run } = await discovery.quickRe(ws, input);
        return { status: 201, body: { ...toDiscoveryDto(result, report, ai, preview), run } };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/quick-re",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: discovery.listQuickRuns(ws) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/quick-re/:run",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws, run } = QuickRunParams.parse(params);
        return { body: discovery.getQuickRun(ws, run) };
      },
    },
  ];
}
