// Model reads: summary, validation and diagram views. Read-only.
import {
  ArchitectureModel,
  VIEW_IDS,
  diffModels,
  parseModelForDiff,
  type ModelDiff,
  modelFingerprint,
  validateModel,
  type Deliverable,
  type Lifecycle,
  type ValidationResult,
  type ViewId,
} from "@sa-agent/engine";
import { BadRequestError, NotFoundError } from "../domain/errors.js";
import type { WorkspaceRepository } from "../repositories/workspace-repository.js";
import { generate } from "./generate.js";

export type WorkspaceInfo = { id: string; model?: unknown; error?: string };
export type ViewResult = { diagrams: Deliverable[]; guidance?: string };
export type LoadedModel = { model: unknown; fingerprint?: string };

export class ModelService {
  constructor(private readonly workspaces: WorkspaceRepository) {}

  listWorkspaces(): WorkspaceInfo[] {
    return this.workspaces.list().map((id) => {
      try {
        return { id, model: this.workspaces.loadModel(id) };
      } catch (e) {
        return { id, error: (e as Error).message };
      }
    });
  }

  createWorkspace(name: string): WorkspaceInfo {
    const id = this.workspaces.create(name);
    return { id, model: this.workspaces.loadModel(id) };
  }

  getModel(ws: string): LoadedModel {
    const model = this.workspaces.loadModel(ws);
    const parsed = ArchitectureModel.safeParse(model);
    return { model, fingerprint: parsed.success ? modelFingerprint(parsed.data) : undefined };
  }

  validate(ws: string, profile?: Lifecycle): ValidationResult {
    return validateModel(this.workspaces.loadModel(ws), { profile });
  }

  /** Baseline `version` (default: the latest) compared with the current model. */
  diff(ws: string, version?: number): { baseline: number; diff: ModelDiff } {
    const v = version ?? this.workspaces.listBaselines(ws).at(-1)?.version;
    if (v === undefined) throw new NotFoundError(`Workspace "${ws}" chưa có baseline nào để so sánh`);
    const from = this.workspaces.baselineModel(ws, v);
    let to: ArchitectureModel;
    try {
      to = parseModelForDiff(this.workspaces.loadModel(ws), ws);
    } catch (e) {
      throw new BadRequestError((e as Error).message);
    }
    return { baseline: v, diff: diffModels(from, to) };
  }

  /** Diagrams of one view; V05 has one per flow, narrowed by `flow`. */
  view(ws: string, viewId: string, flow?: string): ViewResult {
    if (!(VIEW_IDS as readonly string[]).includes(viewId)) throw new BadRequestError(`View phải là một trong ${VIEW_IDS.join(", ")}`);
    if (flow !== undefined && viewId !== "V05") throw new BadRequestError("Chỉ view V05 có tham số flow");
    const { deliverables, views } = generate(this.workspaces.loadModel(ws));
    const picked = deliverables.filter((d) => (flow ? d.path === `views/V05-${flow}.mmd` : d.path.startsWith(`views/${viewId as ViewId}`)));
    if (flow && picked.length === 0) throw new NotFoundError(`Không có flow "${flow}"`);
    const mine = views.filter((v) => v.key === viewId || v.key.startsWith(`${viewId}-`));
    // Views with nothing to draw are returned without diagrams, with the reason in plain words.
    const empty = mine.length === 0 || mine.every((v) => !v.hasContent);
    const guidance = empty ? (mine.find((v) => v.guidance)?.guidance ?? (viewId === "V05" ? "Model chưa có luồng nghiệp vụ (Flow) nào nên chưa vẽ được sơ đồ tuần tự. Cách làm: tạo Flow và các bước (FlowStep) cho từng luồng chính, mỗi bước chỉ ra ứng dụng gọi và ứng dụng được gọi." : undefined)) : undefined;
    return { diagrams: empty ? [] : picked, ...(guidance ? { guidance } : {}) };
  }
}
