// URD-06 giao diện review: JSON API bọc quanh review-ops.ts / baseline-ops.ts + trang tĩnh review-ui.html.
// Server không có logic nghiệp vụ riêng: quyền, validation, trạng thái đều do engine quyết; lỗi GovernanceError
// đổi thành HTTP status. Mỗi request đọc store + candidate từ đĩa, thao tác, rồi lưu (như CLI).
// Danh tính: header X-Actor (principal id) và X-Actor-Kind (human|ai_workflow|system). Đây là chọn vai khi chạy
// local, không phải xác thực; chỉ bind 127.0.0.1. Chống trang khác gọi vào: kiểm Host, POST bắt buộc application/json.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  GovernanceError, listAudit, loadStore, permissionsOf, requirePermission, saveStore,
  type Actor, type ActorKind, type BaselineStore, type ReviewDecision,
} from "./baseline-ops.ts";
import type { Baseline } from "./load.ts";
import type { ArchitectureChange } from "./model-ops.ts";
import {
  candidateDiff, candidateModel, changeStatus, comment, createChangeSet, decide, editChange, listItems, loadCandidate,
  markReady, openEvidence, openItems, requestDiscovery, revalidate, REVIEW_GROUPS, saveCandidate, updateChangeSet,
  validationFresh, type ReviewCandidate, type ReviewComment, type ReviewGroup,
} from "./review-ops.ts";
import { buildCtx } from "./rules.ts";
import type { LifecycleProfile } from "./types.ts";
import { generateViews, viewFileBase } from "./views.ts";
import { loadLlmConfig, updateLlmConfig, viewLlmConfig, type LlmConfigPatch } from "./llm-config.ts";
import { testConnection, type FetchLike } from "./llm-provider.ts";

// env/fetch: mặc định process.env và fetch của Node; test thay bằng giá trị giả.
export type ServerContext = {
  dir: string; baseline: Baseline; now?: () => Date; renderSvg?: boolean;
  env?: Record<string, string | undefined>; fetch?: FetchLike;
};
export type ApiRequest = { method: string; url: string; headers: Record<string, string | undefined>; body?: unknown };
export type ApiResponse = { status: number; body: unknown };

const HTTP: Record<string, number> = { forbidden: 403, not_human: 403, not_found: 404, invalid: 400, invalid_state: 409, conflict: 409, gate_failed: 422 };
class BadRequest extends Error {}
const bad = (m: string): never => { throw new BadRequest(m); };
const str = (b: Record<string, unknown>, k: string) => (typeof b[k] === "string" && (b[k] as string).trim() ? (b[k] as string) : bad(`Thiếu ${k}`));
const opt = (b: Record<string, unknown>, k: string) => (typeof b[k] === "string" ? (b[k] as string) : undefined);

function actorOf(h: ApiRequest["headers"]): Actor {
  const id = h["x-actor"]?.trim() || bad("Thiếu header X-Actor");
  const kind = (h["x-actor-kind"] ?? "human") as ActorKind;
  if (!["human", "ai_workflow", "system"].includes(kind)) bad(`X-Actor-Kind không hợp lệ: ${kind}`);
  return { id, kind };
}

function listCandidates(dir: string): string[] {
  const d = resolve(dir, "reviews");
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : [];
}

// Định tuyến API. Tách khỏi HTTP để test gọi thẳng.
export function api(ctx: ServerContext, req: ApiRequest): ApiResponse {
  const now = ctx.now?.() ?? new Date();
  const u = new URL(req.url, "http://127.0.0.1");
  let parts: string[];
  try { parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return { status: 400, body: { error: "bad_request", message: "URL không hợp lệ" } }; }
  const b = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const post = req.method === "POST";
  if (!existsSync(resolve(ctx.dir, "store.json"))) return { status: 500, body: { error: "no_store", message: `Chưa có store ở ${ctx.dir}` } };
  try {
    const s = loadStore(ctx.dir);
    const actor = actorOf(req.headers);
    const vo = (p?: string) => {
      if (p && !["draft", "review", "approved"].includes(p)) bad("profile phải là draft|review|approved");
      return { baseline: ctx.baseline, now, ...(p ? { profile: p as LifecycleProfile } : {}) };
    };
    // /api/session, /api/candidates, /api/audit
    if (parts[1] === "session" && !post) {
      return { status: 200, body: {
        project_id: s.project_id, actor, permissions: [...permissionsOf(s, actor.id, now)].sort(),
        principals: [...new Set(s.grants.map((g) => g.principal_id))].sort().map((p) => ({ id: p, roles: s.grants.filter((g) => g.principal_id === p).map((g) => g.role) })),
        groups: REVIEW_GROUPS, render_svg: !!ctx.renderSvg,
      } };
    }
    if (parts[1] === "candidates" && !post) requirePermission(s, actor, "model.read", now);
    if (parts[1] === "candidates" && !post) return { status: 200, body: listCandidates(ctx.dir).map((id) => { const c = loadCandidate(ctx.dir, id); return { id, status: c.status, base_version: c.base_version }; }) };
    // /api/llm-config: xem (model.read) và sửa (model.edit, chỉ người) cấu hình mô hình AI của discovery (URD-03).
    if (parts[1] === "llm-config" && !parts[2]) {
      const env = ctx.env ?? process.env;
      if (!post) return { status: 200, body: viewLlmConfig(s, ctx.dir, actor, now, env) };
      const patch = b.patch;
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) bad("Thiếu patch { provider?, base_url?, model?, ... }");
      const view = updateLlmConfig(s, ctx.dir, patch as LlmConfigPatch, actor, now, env);
      saveStore(ctx.dir, s);
      return { status: 200, body: view };
    }
    if (parts[1] === "audit" && !post) return { status: 200, body: listAudit(s, actor, now, { ...(u.searchParams.get("target") ? { target_id: u.searchParams.get("target")! } : {}) }) };
    if (parts[1] !== "c" || !parts[2]) return { status: 404, body: { error: "not_found", message: `Không có route ${u.pathname}` } };

    const c = loadCandidate(ctx.dir, parts[2]);
    const op = `${req.method} ${parts[3] ?? ""}`;
    const save = (out: unknown): ApiResponse => { saveStore(ctx.dir, s); saveCandidate(ctx.dir, c); return { status: 200, body: out }; };
    switch (op) {
      case "GET ":
        listItems(s, c, actor, now); // kiểm model.read
        return { status: 200, body: summary(s, c) };
      case "GET items": {
        const g = u.searchParams.get("group") as ReviewGroup | null;
        if (g && !REVIEW_GROUPS.includes(g)) bad(`group phải là ${REVIEW_GROUPS.join("|")}`);
        return { status: 200, body: {
          changes: listItems(s, c, actor, now, g ? { group: g } : {}).map((x) => ({ ...x, edits: c.edits.filter((e) => e.change_id === x.change.id) })),
          assertions: c.assertions.map((a) => ({ ...a, decisions: c.decisions.filter((d) => d.item.id === a.id), comments: c.comments.filter((m) => m.item.id === a.id) })),
        } };
      }
      case "GET diff": return { status: 200, body: candidateDiff(s, c, actor, now) };
      case "GET open-items": listItems(s, c, actor, now); return { status: 200, body: openItems(s, c) };
      case "GET views": return { status: 200, body: views(ctx, s, c, actor, now) };
      case "POST evidence": return save(openEvidence(s, c, str(b, "item"), actor, now)); // ghi audit evidence.open
      case "POST decide": {
        const id = str(b, "item");
        const d = str(b, "decision") as ReviewDecision;
        if (!["accept", "reject", "request_changes"].includes(d)) bad("decision phải là accept|reject|request_changes");
        const kind = c.assertions.some((a) => a.id === id) ? "assertion" : "proposed_change";
        return save(decide(s, c, { kind, id }, d, actor, now, opt(b, "rationale")));
      }
      case "POST comment": {
        const ik = str(b, "item_kind") as ReviewComment["item"]["kind"];
        if (!["assertion", "proposed_change", "finding", "change_set"].includes(ik)) bad("item_kind không hợp lệ");
        const k = (opt(b, "kind") ?? "comment") as ReviewComment["kind"];
        if (!["comment", "question"].includes(k)) bad("kind phải là comment|question");
        return save(comment(s, c, { kind: ik, id: str(b, "item") }, k, str(b, "text"), actor, now));
      }
      case "POST edit": {
        const patch = b.patch;
        if (!patch || typeof patch !== "object") bad("Thiếu patch { after?, before?, rationale? }");
        return save(editChange(s, c, str(b, "item"), patch as { after?: unknown }, actor, now, opt(b, "note")));
      }
      case "POST validate": return save(revalidate(s, c, actor, vo(opt(b, "profile"))));
      case "POST changeset": {
        const ids = Array.isArray(b.changes) ? (b.changes as unknown[]).filter((x): x is string => typeof x === "string") : bad("changes phải là mảng id");
        const f = b.update === true ? updateChangeSet : createChangeSet;
        return save(f(s, c, str(b, "id"), ids, actor, vo(opt(b, "profile"))));
      }
      case "POST ready": {
        const r = markReady(s, c, str(b, "change_set"), actor, { ...vo(opt(b, "profile")), acknowledge: b.acknowledge === true });
        return save({ change_set: r.change_set, version: r.version, open_items: r.open_items });
      }
      case "POST request-discovery": {
        const refs = Array.isArray(b.refs) ? (b.refs as ArchitectureChange["target"][]) : [];
        return save(requestDiscovery(s, c, str(b, "reason"), refs, actor, now));
      }
    }
    return { status: 404, body: { error: "not_found", message: `Không có route ${req.method} ${u.pathname}` } };
  } catch (e) {
    if (e instanceof GovernanceError) return { status: HTTP[e.code] ?? 400, body: { error: e.code, message: e.message, detail: e.detail } };
    if (e instanceof BadRequest) return { status: 400, body: { error: "bad_request", message: e.message } };
    throw e;
  }
}

// Route bất đồng bộ: POST /api/llm-config/test gọi ra mô hình (không tốn token). Route khác chuyển sang api().
// Cần model.edit và là người: thao tác này dùng key và gửi request ra ngoài. Thử cấu hình đã lưu, không nhận cấu hình tạm.
export async function apiAsync(ctx: ServerContext, req: ApiRequest): Promise<ApiResponse> {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  if (path !== "/api/llm-config/test") return api(ctx, req);
  if (req.method !== "POST") return { status: 405, body: { error: "bad_request", message: "Chỉ POST" } };
  if (!existsSync(resolve(ctx.dir, "store.json"))) return { status: 500, body: { error: "no_store", message: `Chưa có store ở ${ctx.dir}` } };
  try {
    const now = ctx.now?.() ?? new Date();
    const s = loadStore(ctx.dir);
    const actor = actorOf(req.headers);
    requirePermission(s, actor, "model.edit", now, true);
    const env = ctx.env ?? process.env;
    const r = await testConnection(loadLlmConfig(ctx.dir, env).config, env, ctx.fetch ?? (fetch as unknown as FetchLike));
    return { status: 200, body: r };
  } catch (e) {
    if (e instanceof GovernanceError) return { status: HTTP[e.code] ?? 400, body: { error: e.code, message: e.message, detail: e.detail } };
    if (e instanceof BadRequest) return { status: 400, body: { error: "bad_request", message: e.message } };
    throw e;
  }
}

function summary(s: BaselineStore, c: ReviewCandidate) {
  const counts: Record<string, number> = {};
  for (const p of c.proposed_changes) { const st = changeStatus(s, c, p.id); counts[st] = (counts[st] ?? 0) + 1; }
  const v = (n: string) => s.versions.find((x) => x.version === n);
  return {
    id: c.id, status: c.status, base_version: c.base_version, run_id: c.run_id, created_by: c.created_by, created_at: c.created_at,
    change_counts: counts, decisions: c.decisions.length, comments: c.comments.length, edits: c.edits.length,
    discovery_requests: c.discovery_requests,
    validation: c.validation ? { report: c.validation.report, fresh: validationFresh(s, c) } : undefined,
    change_sets: c.change_sets.map((d) => {
      const live = s.change_sets.find((x) => x.id === d.change_set.id);
      const cs = live ?? d.change_set;
      const ver = s.versions.find((x) => x.change_set_id === cs.id);
      return { ...d, change_set: cs, version: ver ? { version: ver.version, status: ver.status } : undefined };
    }),
    base: v(c.base_version) ? { version: c.base_version, status: v(c.base_version)!.status } : undefined,
  };
}

// V01–V06 của model candidate (generateViews, style MSB). renderSvg: thử mermaid-cli (mmdc) nếu máy có, không có thì bỏ qua.
function views(ctx: ServerContext, s: BaselineStore, c: ReviewCandidate, actor: Actor, now: Date) {
  listItems(s, c, actor, now); // kiểm model.read
  const { model, problems } = candidateModel(s, c);
  const gen = generateViews(buildCtx(model, ctx.baseline.catalogue));
  let svgNote: string | undefined;
  const svg: Record<string, string> = {};
  if (ctx.renderSvg) {
    const out = resolve(ctx.dir, "reviews", `${c.id}-views`);
    try {
      execFileSync("mmdc", ["--version"], { stdio: "ignore" });
      mkdirSync(out, { recursive: true });
      for (const g of gen) {
        const base = resolve(out, viewFileBase(g));
        writeFileSync(`${base}.mmd`, g.content);
        try { execFileSync("mmdc", ["-i", `${base}.mmd`, "-o", `${base}.svg`, "-q"], { stdio: "ignore", timeout: 60_000 }); svg[g.key] = readFileSync(`${base}.svg`, "utf8"); }
        catch { /* view này không render được: trang hiện mã .mmd */ }
      }
      svgNote = `SVG ghi ở ${out}`;
    } catch { svgNote = "Chưa cài mermaid-cli (mmdc); bỏ qua --render svg, trang dùng mermaid trong trình duyệt."; }
  }
  return {
    apply_problems: problems,
    views: gen.map((g) => ({ key: g.key, view_id: g.view_id, title: g.title, content: g.content, warnings: g.warnings, ...(svg[g.key] ? { svg: svg[g.key] } : {}) })),
    ...(svgNote ? { svg_note: svgNote } : {}),
  };
}

// ---------------------------------------------------------------- HTTP

const UI = resolve(dirname(fileURLToPath(import.meta.url)), "review-ui.html");
const MAX_BODY = 1_000_000;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, no) => {
    let n = 0; const chunks: Buffer[] = [];
    req.on("data", (d: Buffer) => { n += d.length; if (n > MAX_BODY) { no(new Error("too_large")); req.destroy(); } else chunks.push(d); });
    req.on("end", () => ok(Buffer.concat(chunks).toString("utf8")));
    req.on("error", no);
  });
}

export function startServer(ctx: ServerContext, port: number): Server {
  const host = "127.0.0.1";
  const server = createServer(async (req, res) => {
    const send = (status: number, body: unknown, type = "application/json; charset=utf-8") => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY" });
      res.end(typeof body === "string" ? body : JSON.stringify(body));
    };
    try {
      // Chặn DNS rebinding: chỉ nhận Host là chính địa chỉ local.
      const h = (req.headers.host ?? "").replace(/:\d+$/, "");
      if (!["127.0.0.1", "localhost"].includes(h)) return send(403, { error: "forbidden", message: "Host không hợp lệ" });
      const url = req.url ?? "/";
      if (req.method === "GET" && (url === "/" || url.startsWith("/?"))) return send(200, readFileSync(UI, "utf8"), "text/html; charset=utf-8");
      if (!url.startsWith("/api/")) return send(404, { error: "not_found" });
      let body: unknown;
      if (req.method === "POST") {
        // Form của trang khác không gửi được application/json mà không qua preflight CORS (server không trả CORS).
        if (!(req.headers["content-type"] ?? "").startsWith("application/json")) return send(415, { error: "bad_request", message: "POST cần application/json" });
        try { body = JSON.parse((await readBody(req)) || "{}"); } catch { return send(400, { error: "bad_request", message: "Body JSON không hợp lệ hoặc quá lớn" }); }
      } else if (req.method !== "GET") return send(405, { error: "bad_request", message: "Chỉ GET/POST" });
      const r = await apiAsync(ctx, { method: req.method!, url, headers: req.headers as Record<string, string | undefined>, body });
      send(r.status, r.body);
    } catch (e) {
      console.error(e);
      send(500, { error: "internal", message: "Lỗi server, xem log terminal" });
    }
  });
  server.listen(port, host);
  return server;
}
