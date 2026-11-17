// Architecture decision records: list, propose, accept/reject.
import { NotFoundError } from "../domain/errors.js";
import type { Route } from "../http/router.js";
import { toDecisionDto, toDecisionListDto } from "../mappers/ui-mapper.js";
import type { DecisionService } from "../services/decision-service.js";
import { DecideBody, DecisionParams, ProposeDecisionBody, WorkspaceParams } from "./schemas.js";

export function decisionRoutes(decisions: DecisionService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces/:ws/decisions",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: toDecisionListDto(decisions.list(ws)) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/decisions/:id",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws, id } = DecisionParams.parse(params);
        const found = decisions.find(ws, id);
        if (!found) throw new NotFoundError(`Không có quyết định "${id}" trong workspace "${ws}"`);
        return { body: toDecisionDto(found.decision, found.findings) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/decisions",
      permission: "change.propose",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws } = WorkspaceParams.parse(params);
        const { actor, ...draft } = ProposeDecisionBody.parse(body);
        const created = decisions.propose(ws, draft, actor);
        const found = decisions.find(ws, created.id);
        return { status: 201, body: toDecisionDto(created, found?.findings ?? []) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/decisions/:id/decide",
      // The engine also requires the approver role; this only stops actors with no review right early.
      permission: "change.review",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws, id } = DecisionParams.parse(params);
        const d = DecideBody.parse(body);
        const r = decisions.decide(ws, id, d);
        return { body: { decision: toDecisionDto(r.decision, r.findings), superseded: r.superseded } };
      },
    },
  ];
}
