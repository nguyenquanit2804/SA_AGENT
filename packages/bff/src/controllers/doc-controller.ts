// Generated documents: freshness and regeneration.
import type { Route } from "../http/router.js";
import { toDocStatusDto, toValidationDto } from "../mappers/ui-mapper.js";
import type { DocService } from "../services/doc-service.js";
import { ProfileBody, WorkspaceParams } from "./schemas.js";

export function docRoutes(docs: DocService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces/:ws/docs/status",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: toDocStatusDto(docs.status(ws)) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/docs/generate",
      // Regenerating writes only derived files, so anyone who may validate may do it.
      permission: "model.validate",
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { profile } = ProfileBody.parse(body);
        const { generated, written } = docs.generate(ws, profile);
        return { body: { written, fingerprint: generated.manifest.model.fingerprint, validation: toValidationDto(generated.validation) } };
      },
    },
  ];
}
