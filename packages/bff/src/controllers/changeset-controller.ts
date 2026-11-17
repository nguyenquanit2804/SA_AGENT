// Change sets: list, read, check (dry run), review decisions and apply.
import type { Route } from "../http/router.js";
import { toChangeReportDto, toChangeSetDto, toChangeSetSummaryDto, toItemReviewDto, toReviewDto } from "../mappers/ui-mapper.js";
import type { ChangeSetService } from "../services/changeset-service.js";
import { ApplyBody, ChangeSetParams, ItemReviewBody, ProfileBody, ReviewBody, WorkspaceParams } from "./schemas.js";
import type { HttpRequest } from "../http/router.js";

/** submit = propose; request_changes = review; approve/reject = approval right. */
function reviewPermission(req: HttpRequest): string {
  const action = (req.body as { action?: unknown } | undefined)?.action;
  if (action === "submit") return "change.propose";
  if (action === "request_changes") return "change.review";
  return "baseline.approve";
}

export function changeSetRoutes(changeSets: ChangeSetService): Route[] {
  return [
    {
      method: "GET",
      path: "/api/workspaces/:ws/changesets",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws } = WorkspaceParams.parse(params);
        return { body: changeSets.list(ws).map(toChangeSetSummaryDto) };
      },
    },
    {
      method: "GET",
      path: "/api/workspaces/:ws/changesets/:id",
      permission: "model.read",
      handler: ({ params }) => {
        const { ws, id } = ChangeSetParams.parse(params);
        return { body: toChangeSetDto(changeSets.get(ws, id)) };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/changesets/:id/check",
      permission: "model.validate",
      handler: ({ params, body }) => {
        const { ws, id } = ChangeSetParams.parse(params);
        const { profile } = ProfileBody.parse(body);
        const { changeSet, report } = changeSets.check(ws, id, profile);
        return { body: { changeSet: toChangeSetDto(changeSet, report), report: toChangeReportDto(report) } };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/changesets/:id/apply",
      permission: "model.edit",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws, id } = ChangeSetParams.parse(params);
        const { profile, actor } = ApplyBody.parse(body);
        const { changeSet, report, applied, written } = changeSets.apply(ws, id, profile, actor);
        // A refused change set is a normal outcome (applied: false), not a transport error.
        return { body: { applied, written, changeSet: toChangeSetDto(changeSet, report), report: toChangeReportDto(report) } };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/changesets/:id/review",
      permission: reviewPermission,
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws, id } = ChangeSetParams.parse(params);
        const review = ReviewBody.parse(body);
        const { record, changeSet, report } = changeSets.review(ws, id, review);
        return {
          body: {
            review: toReviewDto(record),
            changeSet: toChangeSetDto(changeSet, report),
            ...(report ? { report: toChangeReportDto(report) } : {}),
          },
        };
      },
    },
    {
      method: "POST",
      path: "/api/workspaces/:ws/changesets/:id/items",
      permission: "change.review",
      takesActor: true,
      handler: ({ params, body }) => {
        const { ws, id } = ChangeSetParams.parse(params);
        const item = ItemReviewBody.parse(body);
        const { record, previous, changeSet } = changeSets.reviewItem(ws, id, item);
        return { body: { review: toItemReviewDto(record), previous, changeSet: toChangeSetDto(changeSet) } };
      },
    },
  ];
}
