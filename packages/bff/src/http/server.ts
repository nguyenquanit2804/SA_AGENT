// HTTP transport: CORS, JSON bodies, routing and the mapping from domain errors to status codes.
// Holds no business logic.
import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ZodError } from "zod";
import { AppError, BadGatewayError, BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnprocessableError } from "../domain/errors.js";
import type { Router } from "./router.js";
import type { StaticFiles } from "./static.js";

export type ServerOptions = {
  /** Origins allowed to call the API from a browser. Requests from any other Origin are refused. */
  corsOrigins: string[];
  maxBodyBytes?: number;
  /** Where unexpected errors are reported; the client only gets a generic message. */
  logError?: (e: unknown) => void;
  /** UI files served for non-/api GET requests; omitted when the UI is not built. */
  staticFiles?: StaticFiles;
  /** Host header names accepted (DNS-rebinding guard); defaults to loopback names. */
  allowedHosts?: string[];
  /**
   * Bearer tokens: sha256 hex of the token → actor ID. When non-empty every /api call except
   * /api/health needs a valid token, and the token's actor replaces any actor in the body.
   */
  tokens?: Map<string, string>;
  /** Permission check for routes that declare one; returns a reason to refuse, or undefined. */
  authorize?: (ws: string, actor: string | undefined, permission: string) => string | undefined;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

const STATUS = new Map<Function, number>([
  [BadRequestError, 400],
  [ForbiddenError, 403],
  [NotFoundError, 404],
  [ConflictError, 409],
  [UnprocessableError, 422],
  [BadGatewayError, 502],
]);

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function createHttpServer(router: Router, options: ServerOptions): Server {
  const maxBody = options.maxBodyBytes ?? 1_000_000;
  const logError = options.logError ?? ((e) => console.error(e));
  const origins = new Set(options.corsOrigins);
  const hosts = new Set((options.allowedHosts ?? LOOPBACK).map((h) => h.toLowerCase()));

  const tokens = options.tokens ?? new Map<string, string>();

  /**
   * Token auth when tokens are configured; otherwise the declared actor (body `actor`, else the
   * X-Archi-Actor header). A body actor that differs from the token's actor is refused.
   */
  function resolveCaller(req: IncomingMessage, body: unknown, pathname: string): { actor?: string; authenticated: boolean } {
    const declared = isRecord(body) && typeof body.actor === "string" ? body.actor : headerActor(req);
    const auth = req.headers.authorization;
    if (tokens.size === 0) {
      if (auth !== undefined) throw new HttpError(401, "UNAUTHORIZED", "Máy chủ chưa bật xác thực bằng token; bỏ header Authorization.");
      return declared ? { actor: declared, authenticated: false } : { authenticated: false };
    }
    if (pathname === "/api/health") return { authenticated: false };
    const token = /^Bearer\s+(\S+)$/i.exec(auth ?? "")?.[1];
    const actor = token ? tokens.get(createHash("sha256").update(token).digest("hex")) : undefined;
    if (!actor) throw new HttpError(401, "UNAUTHORIZED", token ? "Token không hợp lệ." : "Cần header Authorization: Bearer <token>.");
    if (isRecord(body) && typeof body.actor === "string" && body.actor !== actor) {
      throw new HttpError(403, "FORBIDDEN", `Token thuộc về ${actor}, không thể hành động thay ${body.actor}.`);
    }
    return { actor, authenticated: true };
  }

  return createServer((req, res) => {
    void handle(req, res).catch((e) => {
      logError(e);
      if (!res.headersSent) send(res, 500, { error: { code: "INTERNAL", message: "Lỗi máy chủ" } });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const host = (req.headers.host ?? "").toLowerCase().replace(/:\d+$/, "");
    if (!hosts.has(host)) return send(res, 403, { error: { code: "FORBIDDEN", message: `Host "${host}" không được phép` } });
    const origin = req.headers.origin;
    // Browsers send Origin on same-origin POSTs too; the bundled UI is always allowed.
    const sameOrigin = origin !== undefined && origin === `http://${req.headers.host}`;
    if (origin !== undefined && !sameOrigin) {
      // A browser on another site could still send a request; refuse it instead of relying on CORS alone.
      if (!origins.has(origin)) return send(res, 403, { error: { code: "FORBIDDEN", message: `Origin "${origin}" không được phép` } });
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Archi-Actor");
      res.setHeader("Access-Control-Max-Age", "600");
      res.writeHead(204).end();
      return;
    }

    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/") && (req.method === "GET" || req.method === "HEAD") && options.staticFiles) {
      const file = options.staticFiles.get(url.pathname);
      if (file) {
        res.writeHead(file.status, file.headers);
        res.end(req.method === "HEAD" ? undefined : file.body);
        return;
      }
    }
    try {
      const match = router.match(req.method ?? "GET", url.pathname);
      if (match.kind === "not-found") throw new HttpError(404, "NOT_FOUND", `Không có endpoint ${req.method} ${url.pathname}`);
      if (match.kind === "method-not-allowed") {
        res.setHeader("Allow", match.allowed.join(", "));
        throw new HttpError(405, "METHOD_NOT_ALLOWED", `Endpoint không nhận ${req.method}`);
      }
      const body = req.method === "POST" ? await readJson(req, maxBody) : undefined;
      const caller = resolveCaller(req, body, url.pathname);
      const request = { params: match.params, query: url.searchParams, body, caller };
      if (caller.authenticated && isRecord(body) && match.takesActor) body.actor = caller.actor;
      if (match.permission && match.params.ws !== undefined && options.authorize) {
        const permission = typeof match.permission === "function" ? match.permission(request) : match.permission;
        const problem = options.authorize(match.params.ws, caller.actor, permission);
        if (problem) throw new HttpError(403, "FORBIDDEN", problem, { permission });
      }
      const out = await match.handler(request);
      send(res, out.status ?? 200, out.body);
    } catch (e) {
      const [status, payload] = toError(e);
      if (status === 500) logError(e);
      send(res, status, payload);
    }
  }
}

const ACTOR_HEADER = /^[\w.@:/-]{1,128}$/;

function headerActor(req: IncomingMessage): string | undefined {
  const v = req.headers["x-archi-actor"];
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s && ACTOR_HEADER.test(s) ? s : undefined;
}

/** POST bodies must be JSON: the content type forces a CORS preflight for cross-site callers. */
async function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
  const type = (req.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "PAYLOAD_TOO_LARGE", `Body vượt quá ${limit} byte`);
    chunks.push(chunk);
  }
  if (type !== "application/json") throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "POST phải có Content-Type: application/json");
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "BAD_REQUEST", "Body không phải JSON hợp lệ");
  }
}

function toError(e: unknown): [number, unknown] {
  if (e instanceof HttpError) return [e.status, { error: { code: e.code, message: e.message, details: e.details } }];
  if (e instanceof ZodError) {
    const issues = e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return [400, { error: { code: "BAD_REQUEST", message: "Tham số không hợp lệ", details: issues } }];
  }
  if (e instanceof AppError) {
    return [STATUS.get(e.constructor) ?? 500, { error: { code: e.code, message: e.message, details: e.details } }];
  }
  return [500, { error: { code: "INTERNAL", message: "Lỗi máy chủ" } }];
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = status === 204 ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(text);
}
