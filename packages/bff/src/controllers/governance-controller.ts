// Governance: approvers, baselines (publish, list, verify) and the audit log.
import type { Route } from "../http/router.js";
import { toAuditDto, toBaselineDto, toBaselineVerifyDto, toValidationDto } from "../mappers/ui-mapper.js";
import type { GovernanceService } from "../services/governance-service.js";
import { BaselineParams, PublishBody, WorkspaceParams } from "./schemas.js";

export function governanceRoutes(governance: GovernanceService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces/:ws/governance",
      // No permission: anyone may learn who they are and what they may do (deny-by-default applies to the rest).
      handler: ({ params, caller }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: { ...governance.access(ws, caller.actor), authenticated: caller.authenticated } };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/baselines",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: governance.baselines(ws).map(toBaselineDto) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/baselines",
      permission: "baseline.publish",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { actor, rationale } = PublishBody.parse(body);
        const { record, validation } = governance.publish(ws, actor, rationale);
        return { status: 201, body: { baseline: toBaselineDto(record), validation: toValidationDto(validation) } };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/baselines/:version/verify",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws, version } = BaselineParams.parse(params);
        return { body: toBaselineVerifyDto(governance.verify(ws, version)) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/audit",
      permission: "audit.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: toAuditDto(governance.audit(ws)) };
      },
    },
  ];
}
