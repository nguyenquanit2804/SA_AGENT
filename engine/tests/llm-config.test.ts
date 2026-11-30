import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GovernanceError, initStore, loadStore, saveStore, type Actor, type ProjectAccessGrant, type ProjectRole } from "../src/baseline-ops.ts";
import {
  aiConfigRecord, describeLlmConfig, keyAllowedFor, loadLlmConfig, resolveLlmConfig, updateLlmConfig, viewLlmConfig,
} from "../src/llm-config.ts";
import { ANTHROPIC_VERSION, createLlmClient, parseJsonOutput, testConnection, LlmError, type FetchLike } from "../src/llm-provider.ts";
import { api, apiAsync, type ServerContext } from "../src/review-server.ts";
import { loadBaseline } from "../src/load.ts";

const now = new Date("2026-11-22T00:00:00Z");
const P = "PRJ-L";
const grant = (principal_id: string, role: ProjectRole): ProjectAccessGrant =>
  ({ id: `G-${principal_id}`, project_id: P, principal_id, role, granted_by: "owner", granted_at: "2026-01-01T00:00:00Z" });
const arch: Actor = { id: "arch", kind: "human" };
const store = () => initStore(P, [grant("arch", "architect"), grant("view", "viewer"), grant("ai", "architect")]);
const code = (f: () => unknown) => { try { f(); } catch (e) { if (e instanceof GovernanceError) return e.code; throw e; } return "ok"; };
const tmp = () => mkdtempSync(join(tmpdir(), "sa-llm-"));
const SECRET = "sk-test-0000-SECRET-VALUE";

// fetch giả: ghi lại request, trả theo hàm reply.
function fakeFetch(reply: (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { status?: number; json?: unknown; text?: string }) {
  const calls: { url: string; method: string; headers: Record<string, string>; body?: unknown }[] = [];
  const f: FetchLike = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, ...(init.body ? { body: JSON.parse(init.body) } : {}) });
    const r = reply(url, init);
    const status = r.status ?? 200;
    return { ok: status < 400, status, json: async () => r.json, text: async () => r.text ?? JSON.stringify(r.json ?? {}) };
  };
  return { f, calls };
}

test("FR-03.13: không cấu hình gì thì provider = none, discovery chỉ chạy tất định", () => {
  const r = resolveLlmConfig({});
  assert.equal(r.config.provider, "none");
  assert.equal(r.sources.provider, "default");
  assert.equal(aiConfigRecord(r.config, "discovery-v1").model, "deterministic");
});

test("FR-03.13: env chọn model local OpenAI-compatible (Ollama), không cần key", () => {
  const r = resolveLlmConfig({ SA_LLM_PROVIDER: "openai_compatible", SA_LLM_BASE_URL: "http://127.0.0.1:1234/v1/", SA_LLM_MODEL: "qwen2.5-coder:7b", SA_LLM_TEMPERATURE: "0" });
  assert.equal(r.config.base_url, "http://127.0.0.1:1234/v1"); // bỏ dấu / cuối
  assert.equal(r.config.model, "qwen2.5-coder:7b");
  assert.equal(r.config.temperature, 0);
  assert.equal(r.config.api_key_env, undefined);
  assert.equal(r.sources.model, "env");
});

test("FR-03.13: file llm-config.json ghi đè env; file đổi provider thì bỏ base_url/model/key của env", () => {
  const env = { SA_LLM_PROVIDER: "anthropic", SA_LLM_MODEL: "claude-sonnet-5-5", SA_LLM_API_KEY_ENV: "ANTHROPIC_API_KEY" };
  const r = resolveLlmConfig(env, { provider: "openai_compatible" });
  assert.equal(r.config.provider, "openai_compatible");
  assert.equal(r.sources.provider, "file");
  assert.equal(r.config.model, "llama3.1"); // mặc định provider, không lấy model Claude của env
  assert.equal(r.config.api_key_env, undefined);
  assert.equal(resolveLlmConfig(env, { model: "claude-haiku-5-5" }).config.model, "claude-haiku-5-5");
});

test("Cấu hình sai bị từ chối: provider lạ, URL có user:pass, tên biến key sai, ngoài khoảng", () => {
  assert.equal(code(() => resolveLlmConfig({ SA_LLM_PROVIDER: "gemini" })), "invalid");
  assert.equal(code(() => resolveLlmConfig({}, { provider: "openai_compatible", base_url: "http://u:p@127.0.0.1/v1" })), "invalid");
  assert.equal(code(() => resolveLlmConfig({}, { api_key_env: "my-key" })), "invalid");
  assert.equal(code(() => resolveLlmConfig({ SA_LLM_MAX_TOKENS: "100000" })), "invalid");
  assert.equal(code(() => resolveLlmConfig({}, { base_url: "file:///etc/passwd" })), "invalid");
});

test("Key chỉ gửi tới origin cho phép; loopback luôn được phép; SA_LLM_ALLOWED_ORIGINS mở thêm", () => {
  assert.equal(keyAllowedFor("https://api.anthropic.com", {}), true);
  assert.equal(keyAllowedFor("http://localhost:11434/v1", {}), true);
  assert.equal(keyAllowedFor("https://evil.example/v1", {}), false);
  assert.equal(keyAllowedFor("https://llm.internal.example/v1", { SA_LLM_ALLOWED_ORIGINS: "https://llm.internal.example" }), true);
});

test("Bản xem không chứa giá trị key, chỉ tên biến và key_present; có cảnh báo khi gửi evidence mật ra ngoài", () => {
  const env = { SA_LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: SECRET, SA_LLM_MAX_CLASSIFICATION: "confidential" };
  const v = describeLlmConfig(resolveLlmConfig(env), env);
  assert.equal(v.key_present, true);
  assert.equal(v.config.api_key_env, "ANTHROPIC_API_KEY");
  assert.ok(!JSON.stringify(v).includes(SECRET));
  assert.ok(v.warnings.some((w) => w.includes("confidential")));
  assert.ok(!JSON.stringify(aiConfigRecord(v.config, "w")).includes("ANTHROPIC_API_KEY"));
});

test("updateLlmConfig: cần model.edit và phải là người; viewer và AI workflow bị chặn; audit chỉ ghi tên field", () => {
  const d = tmp();
  try {
    const s = store();
    assert.equal(code(() => updateLlmConfig(s, d, { provider: "openai_compatible" }, { id: "view", kind: "human" }, now, {})), "forbidden");
    assert.equal(code(() => updateLlmConfig(s, d, { provider: "openai_compatible" }, { id: "ai", kind: "ai_workflow" }, now, {})), "not_human");
    const v = updateLlmConfig(s, d, { provider: "openai_compatible", model: "mistral", base_url: "http://127.0.0.1:8000/v1" }, arch, now, {});
    assert.equal(v.config.model, "mistral");
    assert.deepEqual(JSON.parse(readFileSync(join(d, "llm-config.json"), "utf8")), { provider: "openai_compatible", model: "mistral", base_url: "http://127.0.0.1:8000/v1" });
    const a = s.audit.at(-1)!;
    assert.equal(a.action, "llm.config.update");
    assert.ok(!a.rationale!.includes("127.0.0.1") && a.rationale!.includes("base_url"));
    // null = bỏ khỏi file, quay về mặc định
    assert.equal(updateLlmConfig(s, d, { model: null }, arch, now, {}).config.model, "llama3.1");
    assert.equal(loadLlmConfig(d, {}).sources.model, "default");
    assert.equal(viewLlmConfig(s, d, { id: "view", kind: "human" }, now, {}).config.provider, "openai_compatible");
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("updateLlmConfig: không cho chọn biến key ngoài allowlist, không cho gửi key tới host lạ", () => {
  const d = tmp();
  try {
    const s = store();
    assert.equal(code(() => updateLlmConfig(s, d, { api_key_env: "AWS_SECRET_ACCESS_KEY" }, arch, now, {})), "invalid");
    assert.equal(code(() => updateLlmConfig(s, d, { provider: "openai_compatible", base_url: "https://evil.example/v1", api_key_env: "OPENAI_API_KEY" }, arch, now, {})), "invalid");
    assert.equal(existsSync(join(d, "llm-config.json")), false); // bị chặn thì không ghi file
    // Host lạ không có key thì được (model tự host, không cần key)
    assert.equal(updateLlmConfig(s, d, { provider: "openai_compatible", base_url: "https://gpu.example/v1" }, arch, now, {}).config.base_url, "https://gpu.example/v1");
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("Claude API: gửi x-api-key, anthropic-version, output_config; không gửi temperature; bắt refusal và max_tokens", async () => {
  const env = { SA_LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: SECRET, SA_LLM_EFFORT: "low", SA_LLM_TEMPERATURE: "0.2" };
  const cfg = resolveLlmConfig(env).config;
  let stop = "end_turn";
  const { f, calls } = fakeFetch(() => ({ json: { model: "claude-opus-5-5", stop_reason: stop, content: [{ type: "text", text: '{"ok":true}' }], usage: { input_tokens: 5, output_tokens: 3 } } }));
  const c = createLlmClient(cfg, env, f)!;
  const r = await c.complete({ system: "sys", user: "data", schema: { type: "object" } });
  assert.deepEqual(parseJsonOutput(r.text), { ok: true });
  const q = calls[0];
  assert.equal(q.url, "https://api.anthropic.com/v1/messages");
  assert.equal(q.headers["x-api-key"], SECRET);
  assert.equal(q.headers["anthropic-version"], ANTHROPIC_VERSION);
  const body = q.body as Record<string, unknown>;
  assert.equal(body.temperature, undefined);
  assert.deepEqual(body.output_config, { effort: "low", format: { type: "json_schema", schema: { type: "object" } } });
  stop = "refusal";
  await assert.rejects(c.complete({ system: "s", user: "u" }), (e: unknown) => e instanceof LlmError && e.code === "refusal");
  stop = "max_tokens";
  await assert.rejects(c.complete({ system: "s", user: "u" }), (e: unknown) => e instanceof LlmError && e.code === "truncated");
});

test("Model local: gọi /chat/completions, không gửi Authorization khi không có key, parse JSON bọc ```", async () => {
  const env = { SA_LLM_PROVIDER: "openai_compatible", SA_LLM_TEMPERATURE: "0" };
  const { f, calls } = fakeFetch(() => ({ json: { model: "llama3.1", choices: [{ message: { content: "```json\n{\"a\":1}\n```" }, finish_reason: "stop" }] } }));
  const r = await createLlmClient(resolveLlmConfig(env).config, env, f)!.complete({ system: "s", user: "u", schema: { type: "object" } });
  assert.deepEqual(parseJsonOutput(r.text), { a: 1 });
  assert.equal(calls[0].url, "http://127.0.0.1:11434/v1/chat/completions");
  assert.equal(calls[0].headers.authorization, undefined);
  assert.equal((calls[0].body as { temperature: number }).temperature, 0);
});

test("Key không bị gửi khi file cấu hình bị sửa tay trỏ tới host lạ; lỗi HTTP che key", async () => {
  const env = { OPENAI_API_KEY: SECRET };
  const { f, calls } = fakeFetch(() => ({ status: 401, text: `bad key ${SECRET}` }));
  const evil = resolveLlmConfig(env, { provider: "openai_compatible", base_url: "https://evil.example/v1", api_key_env: "OPENAI_API_KEY" }).config;
  await assert.rejects(createLlmClient(evil, env, f)!.complete({ system: "s", user: "u" }), (e: unknown) => e instanceof LlmError && e.code === "key_not_allowed");
  assert.equal(calls.length, 0);
  const ok = resolveLlmConfig(env, { provider: "openai_compatible", base_url: "https://api.openai.com/v1", model: "gpt-x", api_key_env: "OPENAI_API_KEY" }).config;
  await assert.rejects(createLlmClient(ok, env, f)!.complete({ system: "s", user: "u" }), (e: unknown) => e instanceof LlmError && e.code === "http" && !e.message.includes(SECRET));
});

test("testConnection: báo model có/không có trên server local, provider none báo rõ", async () => {
  const cfg = resolveLlmConfig({ SA_LLM_PROVIDER: "openai_compatible" }).config;
  const has = await testConnection(cfg, {}, fakeFetch(() => ({ json: { data: [{ id: "llama3.1:latest" }] } })).f);
  assert.equal(has.ok, true);
  const miss = await testConnection(cfg, {}, fakeFetch(() => ({ json: { data: [{ id: "mistral" }] } })).f);
  assert.equal(miss.ok, false);
  assert.equal(miss.model_found, false);
  const down = await testConnection(cfg, {}, async () => { throw new TypeError("fetch failed"); });
  assert.equal(down.error?.code, "network");
  assert.equal((await testConnection(resolveLlmConfig({}).config, {})).error?.code, "no_provider");
});

test("API /api/llm-config: viewer xem được, chỉ architect người sửa được; /test chạy bất đồng bộ", async () => {
  const d = tmp();
  try {
    saveStore(d, store());
    const { f } = fakeFetch(() => ({ json: { data: [{ id: "llama3.1" }] } }));
    const ctx: ServerContext = { dir: d, baseline: loadBaseline(), now: () => now, env: {}, fetch: f };
    const h = (a: string, k = "human") => ({ "x-actor": a, "x-actor-kind": k });
    assert.equal(api(ctx, { method: "GET", url: "/api/llm-config", headers: h("view") }).status, 200);
    assert.equal(api(ctx, { method: "POST", url: "/api/llm-config", headers: h("view"), body: { patch: { provider: "openai_compatible" } } }).status, 403);
    assert.equal(api(ctx, { method: "POST", url: "/api/llm-config", headers: h("ai", "ai_workflow"), body: { patch: { provider: "openai_compatible" } } }).status, 403);
    assert.equal(api(ctx, { method: "POST", url: "/api/llm-config", headers: h("arch"), body: { patch: { provider: "x" } } }).status, 400);
    const ok = api(ctx, { method: "POST", url: "/api/llm-config", headers: h("arch"), body: { patch: { provider: "openai_compatible" } } });
    assert.equal(ok.status, 200);
    assert.equal(loadStore(d).audit.at(-1)!.action, "llm.config.update");
    const t = await apiAsync(ctx, { method: "POST", url: "/api/llm-config/test", headers: h("arch"), body: {} });
    assert.equal(t.status, 200);
    assert.equal((t.body as { ok: boolean }).ok, true);
    assert.equal((await apiAsync(ctx, { method: "POST", url: "/api/llm-config/test", headers: h("view"), body: {} })).status, 403);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
