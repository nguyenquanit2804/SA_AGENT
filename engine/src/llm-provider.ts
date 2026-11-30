// URD-03: client gọi mô hình AI cho discovery, theo LlmConfig (llm-config.ts). Chỉ dùng fetch của Node, không thêm package.
//   anthropic          POST {base}/v1/messages  (x-api-key, anthropic-version 2026-10-21, structured output qua output_config.format)
//   openai_compatible  POST {base}/chat/completions  (Ollama, LM Studio, vLLM…; Authorization: Bearer nếu có key)
//   none               không gọi mô hình; discovery chỉ chạy extractor tất định
// Key đọc từ env theo tên biến lúc gọi, không giữ trong object, không đưa vào lỗi hay log.
// Key chỉ được gửi tới origin cho phép (keyAllowedFor): chặn cả khi file cấu hình bị sửa tay.
import { keyAllowedFor, type LlmConfig } from "./llm-config.ts";

export const ANTHROPIC_VERSION = "2026-10-21";

export type LlmRequest = {
  system: string;            // chỉ thị của workflow (tin cậy)
  user: string;              // dữ liệu evidence (không tin cậy), đã bọc nhãn
  schema?: Record<string, unknown>; // JSON Schema của output mong muốn
};
export type LlmResult = { text: string; model: string; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
export type LlmClient = { kind: LlmConfig["provider"]; model: string; complete(req: LlmRequest): Promise<LlmResult> };
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string>;
}>;
type Env = Record<string, string | undefined>;

export class LlmError extends Error {
  constructor(public code: "no_provider" | "no_key" | "key_not_allowed" | "http" | "network" | "timeout" | "refusal" | "truncated" | "bad_response", message: string, public status?: number) {
    super(message);
  }
}

// Lấy key theo tên biến, kiểm origin. Trả undefined khi cấu hình không dùng key (local model).
function keyFor(c: LlmConfig, env: Env, required: boolean): string | undefined {
  if (!c.api_key_env) { if (required) throw new LlmError("no_key", "Cấu hình chưa có api_key_env."); return undefined; }
  if (!keyAllowedFor(c.base_url, env)) throw new LlmError("key_not_allowed", "base_url không thuộc SA_LLM_ALLOWED_ORIGINS; không gửi key.");
  const k = env[c.api_key_env];
  if (!k) { if (required) throw new LlmError("no_key", `Chưa đặt biến môi trường ${c.api_key_env}.`); return undefined; }
  return k;
}

// Nội dung lỗi từ server: cắt ngắn và che key nếu server lỡ trả lại.
function clip(text: string, key?: string): string {
  const t = key ? text.split(key).join("***") : text;
  return t.replace(/\s+/g, " ").slice(0, 300);
}

async function send(f: FetchLike, url: string, init: { method: string; headers: Record<string, string>; body?: string }, c: LlmConfig, key?: string): Promise<unknown> {
  let r: Awaited<ReturnType<FetchLike>>;
  try { r = await f(url, { ...init, signal: AbortSignal.timeout(c.timeout_ms) }); }
  catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new LlmError("timeout", `Quá ${c.timeout_ms} ms không có phản hồi.`);
    throw new LlmError("network", "Không kết nối được tới mô hình (kiểm base_url, model local đã chạy chưa).");
  }
  if (!r.ok) throw new LlmError("http", `HTTP ${r.status}: ${clip(await r.text().catch(() => ""), key)}`, r.status);
  try { return await r.json(); } catch { throw new LlmError("bad_response", "Phản hồi không phải JSON."); }
}

function anthropicHeaders(c: LlmConfig, key: string): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json", "x-api-key": key, "anthropic-version": ANTHROPIC_VERSION };
  // Fable 5.x có thể từ chối theo classifier: bật fallback phía server (beta) để chạy lại trên model dự phòng.
  if (c.model.startsWith("claude-fable")) h["anthropic-beta"] = "server-side-fallback-2026-07-01";
  return h;
}

function anthropicClient(c: LlmConfig, env: Env, f: FetchLike): LlmClient {
  return {
    kind: "anthropic", model: c.model,
    async complete(req) {
      const key = keyFor(c, env, true)!;
      const output_config: Record<string, unknown> = {};
      if (c.effort) output_config.effort = c.effort;
      if (req.schema) output_config.format = { type: "json_schema", schema: req.schema };
      // Không gửi temperature/top_p/top_k (API 2026-10-21 trả 400); không prefill; thinking để mặc định của model.
      const body: Record<string, unknown> = {
        model: c.model, max_tokens: c.max_tokens, system: req.system,
        messages: [{ role: "user", content: req.user }],
        ...(Object.keys(output_config).length ? { output_config } : {}),
        ...(c.model.startsWith("claude-fable") ? { fallbacks: "default" } : {}),
      };
      const j = await send(f, `${c.base_url}/v1/messages`, { method: "POST", headers: anthropicHeaders(c, key), body: JSON.stringify(body) }, c, key) as {
        model?: string; stop_reason?: string; content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number };
      };
      if (j.stop_reason === "refusal") throw new LlmError("refusal", "Mô hình từ chối yêu cầu (stop_reason=refusal).");
      if (j.stop_reason === "max_tokens") throw new LlmError("truncated", `Output bị cắt ở max_tokens=${c.max_tokens}; tăng SA_LLM_MAX_TOKENS hoặc thu hẹp phạm vi.`);
      const text = (j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
      if (!text) throw new LlmError("bad_response", "Phản hồi không có text.");
      return { text, model: j.model ?? c.model, ...(j.stop_reason ? { stop_reason: j.stop_reason } : {}), ...(j.usage ? { usage: j.usage } : {}) };
    },
  };
}

function openaiHeaders(key?: string): Record<string, string> {
  return { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) };
}

function openaiClient(c: LlmConfig, env: Env, f: FetchLike): LlmClient {
  return {
    kind: "openai_compatible", model: c.model,
    async complete(req) {
      const key = keyFor(c, env, false);
      // Không gửi response_format: mỗi server local hỗ trợ khác nhau. Schema được đưa vào chỉ thị, output được parse sau.
      const system = req.schema ? `${req.system}\n\nTrả về đúng một object JSON theo schema sau, không thêm chữ nào khác:\n${JSON.stringify(req.schema)}` : req.system;
      const body: Record<string, unknown> = {
        model: c.model, max_tokens: c.max_tokens, stream: false,
        messages: [{ role: "system", content: system }, { role: "user", content: req.user }],
        ...(c.temperature !== undefined ? { temperature: c.temperature } : {}),
      };
      const j = await send(f, `${c.base_url}/chat/completions`, { method: "POST", headers: openaiHeaders(key), body: JSON.stringify(body) }, c, key) as {
        model?: string; choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const ch = j.choices?.[0];
      if (ch?.finish_reason === "length") throw new LlmError("truncated", `Output bị cắt ở max_tokens=${c.max_tokens}.`);
      const text = ch?.message?.content ?? "";
      if (!text) throw new LlmError("bad_response", "Phản hồi không có choices[0].message.content.");
      return {
        text, model: j.model ?? c.model, ...(ch?.finish_reason ? { stop_reason: ch.finish_reason } : {}),
        ...(j.usage ? { usage: { input_tokens: j.usage.prompt_tokens, output_tokens: j.usage.completion_tokens } } : {}),
      };
    },
  };
}

// fetch của Node 22 khớp FetchLike; tham số f để test thay bằng server giả.
export function createLlmClient(c: LlmConfig, env: Env = process.env, f: FetchLike = fetch as unknown as FetchLike): LlmClient | undefined {
  if (c.provider === "anthropic") return anthropicClient(c, env, f);
  if (c.provider === "openai_compatible") return openaiClient(c, env, f);
  return undefined;
}

// Lấy object JSON đầu tiên trong text (model local hay bọc ```json … ```).
export function parseJsonOutput(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch { /* thử cắt theo ngoặc */ }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* rơi xuống lỗi */ } }
  throw new LlmError("bad_response", "Output của mô hình không phải JSON.");
}

export type ConnectionTest = { ok: boolean; provider: LlmConfig["provider"]; model: string; model_found?: boolean; latency_ms: number; error?: { code: LlmError["code"]; message: string } };

// Thử kết nối không tốn token: liệt kê model (GET /v1/models/{model} hoặc GET /models) và xem model đã cấu hình có không.
export async function testConnection(c: LlmConfig, env: Env = process.env, f: FetchLike = fetch as unknown as FetchLike): Promise<ConnectionTest> {
  const t0 = Date.now();
  const done = (x: Omit<ConnectionTest, "provider" | "model" | "latency_ms">): ConnectionTest => ({ provider: c.provider, model: c.model, latency_ms: Date.now() - t0, ...x });
  try {
    if (c.provider === "none") throw new LlmError("no_provider", "provider = none: discovery chỉ chạy extractor tất định.");
    if (c.provider === "anthropic") {
      const key = keyFor(c, env, true)!;
      try {
        await send(f, `${c.base_url}/v1/models/${encodeURIComponent(c.model)}`, { method: "GET", headers: anthropicHeaders(c, key) }, c, key);
        return done({ ok: true, model_found: true });
      } catch (e) {
        if (e instanceof LlmError && e.status === 404) return done({ ok: false, model_found: false, error: { code: "http", message: `Không có model ${c.model}.` } });
        throw e;
      }
    }
    const key = keyFor(c, env, false);
    const j = await send(f, `${c.base_url}/models`, { method: "GET", headers: openaiHeaders(key) }, c, key) as { data?: { id?: string }[] };
    const found = (j.data ?? []).some((m) => m.id === c.model || m.id?.split(":")[0] === c.model);
    return done({ ok: found, model_found: found, ...(found ? {} : { error: { code: "bad_response" as const, message: `Server chạy nhưng không có model ${c.model} (vd. ollama pull ${c.model}).` } }) });
  } catch (e) {
    if (e instanceof LlmError) return done({ ok: false, error: { code: e.code, message: e.message } });
    throw e;
  }
}
