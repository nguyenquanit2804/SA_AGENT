// Composition root: wires repositories → services → controllers → router → HTTP server.
// The only place that knows concrete classes; every layer below depends on interfaces.
import type { Server } from "node:http";
import { changeSetRoutes } from "./controllers/changeset-controller.js";
import { decisionRoutes } from "./controllers/decision-controller.js";
import { discoveryRoutes } from "./controllers/discovery-controller.js";
import { docRoutes } from "./controllers/doc-controller.js";
import { governanceRoutes } from "./controllers/governance-controller.js";
import { modelRoutes } from "./controllers/model-controller.js";
import { projectRoutes } from "./controllers/project-controller.js";
import { Router } from "./http/router.js";
import { createHttpServer } from "./http/server.js";
import { StaticFiles } from "./http/static.js";
import { FsSourceRepository, type SourceRepository } from "./repositories/source-repository.js";
import { FsWorkspaceRepository, type WorkspaceRepository } from "./repositories/workspace-repository.js";
import { ChangeSetService } from "./services/changeset-service.js";
import { DecisionService } from "./services/decision-service.js";
import { DiscoveryService, type AiSetup } from "./services/discovery-service.js";
import { DocService } from "./services/doc-service.js";
import { GovernanceService } from "./services/governance-service.js";
import { ModelService } from "./services/model-service.js";
import { ProjectService } from "./services/project-service.js";

export type AppConfig = {
  /** Directory holding one folder per workspace (`<ws>/model`, `evidence`, `changes`, `docs`). */
  workspacesDir: string;
  /** When non-empty, local folders discovery may scan; empty allows any folder. Repo URLs are always allowed. */
  sourceRoots: string[];
  corsOrigins: string[];
  /** Base for naming scanned roots in evidence URIs; defaults to process.cwd(). */
  cwd?: string;
  now?: () => Date;
  logError?: (e: unknown) => void;
  /** Built UI (packages/web/dist); not served when missing. */
  webDir?: string;
  /** Host header names accepted; defaults to loopback names. */
  allowedHosts?: string[];
  /** Bearer tokens (sha256 hex → actor ID). Empty or absent: no token auth, actors are self-declared. */
  tokens?: Map<string, string>;
  /** AI provider for discovery (env ARCHI_AI_*); absent means AI discovery is off. */
  ai?: AiSetup;
};

export type AppDeps = { workspaces: WorkspaceRepository; sources: SourceRepository };

export function createApp(config: AppConfig, deps?: Partial<AppDeps>): { router: Router; server: Server } {
  const workspaces = deps?.workspaces ?? new FsWorkspaceRepository(config.workspacesDir);
  const sources = deps?.sources ?? new FsSourceRepository({ roots: config.sourceRoots, cwd: config.cwd });

  const governance = new GovernanceService(workspaces, config.now);
  const router = new Router()
    .add([{ method: "GET", path: "/api/health", handler: () => ({ body: { status: "ok" } }) }])
    .add(modelRoutes(new ModelService(workspaces)))
    .add(changeSetRoutes(new ChangeSetService(workspaces)))
    .add(discoveryRoutes(new DiscoveryService(workspaces, sources, config.now, config.ai)))
    .add(docRoutes(new DocService(workspaces)))
    .add(governanceRoutes(governance))
    .add(decisionRoutes(new DecisionService(workspaces)))
    .add(projectRoutes(new ProjectService(workspaces)));

  const server = createHttpServer(router, {
    corsOrigins: config.corsOrigins,
    logError: config.logError,
    staticFiles: StaticFiles.ifExists(config.webDir),
    allowedHosts: config.allowedHosts,
    tokens: config.tokens,
    authorize: (ws, actor, permission) => governance.authorize(ws, actor, permission),
  });
  return { router, server };
}
