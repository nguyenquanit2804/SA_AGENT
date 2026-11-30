// URD-03 FR-03.13/03.14: cấu hình mô hình AI cho discovery.
// Nguồn cấu hình, ưu tiên từ thấp đến cao: mặc định theo provider → biến môi trường SA_LLM_* → file <store>/llm-config.json
// (file do API/giao diện ghi). Key API chỉ được nhắc theo TÊN biến môi trường (api_key_env); giá trị key không bao giờ
// được lưu, trả về hay in ra. Hai danh sách cho phép đọc từ env (người có quyền vào máy mới đặt được) chặn việc dùng API
// để gửi key tới host lạ hoặc đọc biến môi trường khác:
//   SA_LLM_ALLOWED_KEY_ENVS  tên biến được dùng làm key (mặc định ANTHROPIC_API_KEY, OPENAI_API_KEY, SA_LLM_API_KEY)
//   SA_LLM_ALLOWED_ORIGINS   origin được nhận key (mặc định api.anthropic.com, api.openai.com, origin của SA_LLM_BASE_URL;
//                            loopback 127.0.0.1/localhost/::1 luôn được phép)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GovernanceError, recordAudit, requirePermission, type Actor, type BaselineStore } from "./baseline-ops.ts";
import type { DataClassification } from "./types.ts";

export type LlmProviderKind = "anthropic" | "openai_compatible" | "none";
export const LLM_PROVIDERS: LlmProviderKind[] = ["anthropic", "openai_compatible", "none"];
export type LlmEffort = "low" | "medium" | "high" | "xhigh" | "max";
export const LLM_EFFORTS: LlmEffort[] = ["low", "medium", "high", "xhigh", "max"];
const CLASSES: DataClassification[] = ["public", "internal", "confidential", "restricted"];

// [đề xuất] cấu hình AI của workflow discovery (FR-03.13). DiscoveryRun.reproducibility.ai_config lấy từ đây, không có key.
export type LlmConfig = {
  provider: LlmProviderKind;
  base_url: string;
  model: string;
  api_key_env?: string;                   // tên biến môi trường chứa key; không phải key
  timeout_ms: number;
  max_tokens: number;
  temperature?: number;                   // chỉ gửi cho openai_compatible (Claude API 2026-10-21 không nhận)
  effort?: LlmEffort;                     // chỉ gửi cho anthropic (output_config.effort)
  max_classification: DataClassification; // classification cao nhất của evidence được gửi cho model
};
export type LlmField = keyof LlmConfig;
export type LlmConfigPatch = Partial<{ [K in LlmField]: LlmConfig[K] | null }>; // null = bỏ giá trị trong file, quay về env/mặc định

export const DEFAULTS: Record<LlmProviderKind, Pick<LlmConfig, "base_url" | "model" | "api_key_env">> = {
  anthropic: { base_url: "https://api.anthropic.com", model: "claude-opus-5-5", api_key_env: "ANTHROPIC_API_KEY" },
  openai_compatible: { base_url: "http://127.0.0.1:11434/v1", model: "llama3.1" }, // Ollama; LM Studio: http://127.0.0.1:1234/v1
  none: { base_url: "", model: "" },
};
const DEFAULT_KEY_ENVS = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "SA_LLM_API_KEY"];
const DEFAULT_ORIGINS = ["https://api.anthropic.com", "https://api.openai.com"];
const ENV_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
const FILE = "llm-config.json";

type Env = Record<string, string | undefined>;
const bad = (m: string, detail?: unknown): never => { throw new GovernanceError("invalid", m, detail); };
const list = (v?: string) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export const isLoopback = (u: URL) => ["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname);
export function allowedKeyEnvs(env: Env): string[] {
  const base = list(env.SA_LLM_ALLOWED_KEY_ENVS).length ? list(env.SA_LLM_ALLOWED_KEY_ENVS) : DEFAULT_KEY_ENVS;
  return [...new Set([...base, ...(env.SA_LLM_API_KEY_ENV && ENV_NAME.test(env.SA_LLM_API_KEY_ENV) ? [env.SA_LLM_API_KEY_ENV] : [])])];
}
export function allowedOrigins(env: Env): string[] {
  const own = (() => { try { return env.SA_LLM_BASE_URL ? [new URL(env.SA_LLM_BASE_URL).origin] : []; } catch { return []; } })();
  return [...new Set([...(list(env.SA_LLM_ALLOWED_ORIGINS).length ? list(env.SA_LLM_ALLOWED_ORIGINS) : DEFAULT_ORIGINS), ...own])];
}
// Có được gửi key tới base_url này không.
export function keyAllowedFor(baseUrl: string, env: Env): boolean {
  try { const u = new URL(baseUrl); return isLoopback(u) || allowedOrigins(env).includes(u.origin); } catch { return false; }
}

function num(v: string | undefined, k: string): number | undefined {
  if (v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : bad(`${k} phải là số`);
}

// Đọc phần env thành patch (chỉ field có đặt).
export function envPatch(env: Env): LlmConfigPatch {
  const p: LlmConfigPatch = {};
  const set = <K extends LlmField>(k: K, v: LlmConfig[K] | undefined) => { if (v !== undefined && v !== "") p[k] = v; };
  set("provider", env.SA_LLM_PROVIDER as LlmProviderKind | undefined);
  set("base_url", env.SA_LLM_BASE_URL);
  set("model", env.SA_LLM_MODEL);
  set("api_key_env", env.SA_LLM_API_KEY_ENV);
  set("timeout_ms", num(env.SA_LLM_TIMEOUT_MS, "SA_LLM_TIMEOUT_MS"));
  set("max_tokens", num(env.SA_LLM_MAX_TOKENS, "SA_LLM_MAX_TOKENS"));
  set("temperature", num(env.SA_LLM_TEMPERATURE, "SA_LLM_TEMPERATURE"));
  set("effort", env.SA_LLM_EFFORT as LlmEffort | undefined);
  set("max_classification", env.SA_LLM_MAX_CLASSIFICATION as DataClassification | undefined);
  return p;
}

export function readFilePatch(dir: string): LlmConfigPatch {
  const p = resolve(dir, FILE);
  if (!existsSync(p)) return {};
  const x = JSON.parse(readFileSync(p, "utf8")) as unknown;
  if (!x || typeof x !== "object" || Array.isArray(x)) bad(`${FILE} phải là object`);
  return x as LlmConfigPatch;
}

const FIELDS: LlmField[] = ["provider", "base_url", "model", "api_key_env", "timeout_ms", "max_tokens", "temperature", "effort", "max_classification"];

// Kiểm một patch (từ env, file hay API). trusted=false: patch đến từ API, phải nằm trong danh sách cho phép.
export function checkPatch(p: LlmConfigPatch, env: Env, origin: string): void {
  const extra = Object.keys(p).filter((k) => !FIELDS.includes(k as LlmField));
  if (extra.length) bad(`${origin}: field không hỗ trợ: ${extra.join(", ")}`);
  const v = (k: LlmField) => (p[k] === null ? undefined : p[k]);
  if (v("provider") !== undefined && !LLM_PROVIDERS.includes(v("provider") as LlmProviderKind)) bad(`${origin}: provider phải là ${LLM_PROVIDERS.join("|")}`);
  if (v("base_url") !== undefined) {
    let u: URL | undefined;
    try { u = new URL(String(v("base_url"))); } catch { bad(`${origin}: base_url không phải URL`); }
    if (!["http:", "https:"].includes(u!.protocol)) bad(`${origin}: base_url chỉ nhận http/https`);
    if (u!.username || u!.password) bad(`${origin}: base_url không được chứa thông tin đăng nhập; dùng api_key_env`);
  }
  if (v("model") !== undefined && (typeof v("model") !== "string" || !/^[\w.:/@-]{1,128}$/.test(String(v("model"))))) bad(`${origin}: model không hợp lệ`);
  if (v("api_key_env") !== undefined && !ENV_NAME.test(String(v("api_key_env")))) bad(`${origin}: api_key_env phải là tên biến môi trường (A-Z, 0-9, _)`);
  const range = (k: LlmField, lo: number, hi: number) => {
    const x = v(k);
    if (x !== undefined && (typeof x !== "number" || x < lo || x > hi)) bad(`${origin}: ${k} phải trong ${lo}..${hi}`);
  };
  range("timeout_ms", 1000, 600_000);
  range("max_tokens", 256, 16_000); // không stream: giữ dưới ~16K để không chạm timeout HTTP
  range("temperature", 0, 2);
  if (v("effort") !== undefined && !LLM_EFFORTS.includes(v("effort") as LlmEffort)) bad(`${origin}: effort phải là ${LLM_EFFORTS.join("|")}`);
  if (v("max_classification") !== undefined && !CLASSES.includes(v("max_classification") as DataClassification)) bad(`${origin}: max_classification phải là ${CLASSES.join("|")}`);
}

// Kiểm thêm cho patch ghi qua API: chỉ chọn tên biến key trong danh sách cho phép, key chỉ đi tới origin cho phép.
function checkApiPatch(p: LlmConfigPatch, merged: LlmConfig, env: Env): void {
  if (p.api_key_env && !allowedKeyEnvs(env).includes(p.api_key_env)) {
    bad(`api_key_env ${p.api_key_env} không nằm trong SA_LLM_ALLOWED_KEY_ENVS`, { allowed: allowedKeyEnvs(env) });
  }
  if (merged.provider !== "none" && merged.api_key_env && !keyAllowedFor(merged.base_url, env)) {
    bad("base_url không thuộc SA_LLM_ALLOWED_ORIGINS nên không được nhận key. Dùng host loopback, bỏ api_key_env, hoặc thêm origin vào env.");
  }
}

export type ResolvedLlmConfig = { config: LlmConfig; sources: Record<LlmField, "default" | "env" | "file"> };

export function resolveLlmConfig(env: Env, file: LlmConfigPatch = {}): ResolvedLlmConfig {
  const e = envPatch(env);
  checkPatch(e, env, "env");
  checkPatch(file, env, FILE);
  const sources = {} as ResolvedLlmConfig["sources"];
  const pick = <K extends LlmField>(k: K, dflt: LlmConfig[K] | undefined, useEnv = true): LlmConfig[K] | undefined => {
    if (file[k] !== undefined && file[k] !== null) { sources[k] = "file"; return file[k] as LlmConfig[K]; }
    if (useEnv && e[k] !== undefined) { sources[k] = "env"; return e[k] as LlmConfig[K]; }
    sources[k] = "default"; return dflt;
  };
  const provider = pick("provider", "none")!;
  const d = DEFAULTS[provider];
  // base_url/model/key trong env thuộc provider của env; file chọn provider khác thì không dùng chúng (tránh gửi key sai chỗ).
  const envMatches = (e.provider ?? "none") === provider || e.provider === undefined;
  const base_url = pick("base_url", d.base_url, envMatches);
  const model = pick("model", d.model, envMatches);
  const api_key_env = pick("api_key_env", d.api_key_env, envMatches);
  const cfg: LlmConfig = {
    provider,
    base_url: String(base_url ?? "").replace(/\/+$/, ""),
    model: model ?? "",
    ...(api_key_env ? { api_key_env } : {}),
    timeout_ms: pick("timeout_ms", 120_000)!,
    max_tokens: pick("max_tokens", 8000)!,
    max_classification: pick("max_classification", "internal")!,
  };
  const t = pick("temperature", undefined); if (t !== undefined) cfg.temperature = t;
  const ef = pick("effort", undefined); if (ef !== undefined) cfg.effort = ef;
  if (cfg.provider !== "none" && (!cfg.base_url || !cfg.model)) bad(`provider ${cfg.provider} cần base_url và model`);
  return { config: cfg, sources };
}

export function loadLlmConfig(dir: string, env: Env = process.env): ResolvedLlmConfig {
  return resolveLlmConfig(env, readFilePatch(dir));
}

// Bản xem được: không bao giờ có giá trị key, chỉ có tên biến và có đặt hay chưa.
export type LlmConfigView = ResolvedLlmConfig & {
  key_present: boolean; key_allowed_for_base_url: boolean; allowed_key_envs: string[]; warnings: string[];
};
export function describeLlmConfig(r: ResolvedLlmConfig, env: Env = process.env): LlmConfigView {
  const c = r.config;
  const warnings: string[] = [];
  const keyPresent = !!(c.api_key_env && env[c.api_key_env]);
  let remote = false;
  try { remote = c.provider !== "none" && !isLoopback(new URL(c.base_url)); } catch { /* base_url rỗng khi none */ }
  if (c.provider === "anthropic" && !keyPresent) warnings.push(`Chưa đặt biến ${c.api_key_env ?? "(api_key_env)"}; discovery sẽ không gọi được Claude API.`);
  if (c.provider === "anthropic" && c.temperature !== undefined) warnings.push("temperature bị bỏ qua với Claude API.");
  if (c.provider === "openai_compatible" && c.effort !== undefined) warnings.push("effort chỉ dùng cho Claude API, bị bỏ qua.");
  if (remote && CLASSES.indexOf(c.max_classification) > CLASSES.indexOf("internal")) {
    warnings.push(`Model ở ngoài máy nhưng max_classification = ${c.max_classification}: evidence mật sẽ được gửi ra ngoài.`);
  }
  if (c.provider === "openai_compatible" && remote && c.base_url.startsWith("http:")) warnings.push("base_url ngoài máy dùng http, không mã hoá.");
  return {
    ...r, key_present: keyPresent, key_allowed_for_base_url: !c.api_key_env || keyAllowedFor(c.base_url, env),
    allowed_key_envs: allowedKeyEnvs(env), warnings,
  };
}

// Phần đưa vào DiscoveryRun.reproducibility.ai_config (FR-03.14): không có key, không có tên biến key.
export function aiConfigRecord(c: LlmConfig, workflow: string): { workflow: string; model: string; parameters: Record<string, unknown> } {
  const parameters: Record<string, unknown> = { provider: c.provider, max_tokens: c.max_tokens, max_classification: c.max_classification };
  if (c.provider === "openai_compatible" && c.temperature !== undefined) parameters.temperature = c.temperature;
  if (c.provider === "anthropic" && c.effort !== undefined) parameters.effort = c.effort;
  return { workflow, model: c.provider === "none" ? "deterministic" : c.model, parameters };
}

// Ghi cấu hình qua API/giao diện. [đề xuất] cần model.edit và phải là người (AI workflow không tự đổi model của mình).
// Ghi audit llm.config.update chỉ với tên field đã đổi (không ghi giá trị, không ghi host).
export function updateLlmConfig(s: BaselineStore, dir: string, patch: LlmConfigPatch, actor: Actor, now: Date, env: Env = process.env): LlmConfigView {
  requirePermission(s, actor, "model.edit", now, true);
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) bad("patch phải là object");
  checkPatch(patch, env, "patch");
  const file = { ...readFilePatch(dir) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete (file as Record<string, unknown>)[k];
    else (file as Record<string, unknown>)[k] = v;
  }
  // Đổi provider thì bỏ base_url/model/key cũ của file nếu patch không đặt lại, để không gửi key cũ tới provider mới.
  if (patch.provider) for (const k of ["base_url", "model", "api_key_env"] as const) if (!(k in patch)) delete file[k];
  const merged = resolveLlmConfig(env, file);
  checkApiPatch(patch, merged.config, env);
  writeFileSync(resolve(dir, FILE), JSON.stringify(file, null, 2) + "\n");
  recordAudit(s, actor, "llm.config.update", { kind: "llm_config", id: s.project_id }, now, { rationale: `fields: ${Object.keys(patch).sort().join(", ")}` });
  return describeLlmConfig(merged, env);
}

export function viewLlmConfig(s: BaselineStore, dir: string, actor: Actor, now: Date, env: Env = process.env): LlmConfigView {
  requirePermission(s, actor, "model.read", now);
  return describeLlmConfig(loadLlmConfig(dir, env), env);
}
