// Ways to reach an LLM for AI discovery. Two families, both run on the SA's machine:
//   1. HTTP: an OpenAI-compatible endpoint (cloud API key, cliproxy, a local router) or an
//      Anthropic Messages endpoint. Keys are read from an environment variable named in the
//      config, never stored in files, logs or change sets. Plain http is allowed only to loopback.
//   2. Local agent CLI: `claude -p` (Claude Code) or `codex exec`, using whatever login the CLI
//      already has. Tools are disabled / sandboxed read-only and the agent runs in an empty temp
//      directory: everything it may read is in the prompt.
// Plus `command` (any program: request JSON on stdin, answer on stdout).
// Every provider only returns text; ai.ts parses and grounds it. Nothing here decides anything.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AiResponseError, type AiProvider, type AiRequest } from "./ai.js";

export const AI_PROVIDER_KINDS = ["openai", "anthropic", "claude-code", "codex", "command"] as const;
export type AiProviderKind = (typeof AI_PROVIDER_KINDS)[number];

export type AiProviderConfig = {
  kind: AiProviderKind;
  /** HTTP: base URL. openai: up to `/v1` (…/chat/completions is appended); anthropic: host (…/v1/messages appended). */
  baseUrl?: string;
  model?: string;
  /** HTTP: name of the environment variable holding the key (default OPENAI_API_KEY / ANTHROPIC_API_KEY). */
  apiKeyEnv?: string;
  /** Agent CLI or command: executable (default `claude` / `codex`). */
  command?: string;
  /** `command` only: arguments. */
  args?: string[];
  timeoutMs?: number;
  /** HTTP: max output tokens (default 16000). */
  maxTokens?: number;
  /** HTTP: extra host names allowed over plain http besides loopback (e.g. host.docker.internal inside a container). */
  allowHttpHosts?: string[];
};

const DEFAULT_TIMEOUT = 600_000;
const DEFAULTS = {
  openai: { baseUrl: "https://api.openai.com/v1", apiKeyEnv: "OPENAI_API_KEY" },
  anthropic: { baseUrl: "https://api.anthropic.com", apiKeyEnv: "ANTHROPIC_API_KEY", model: "claude-opus-5-5" },
} as const;

/** One prompt for agents and HTTP chat: instructions, the answer schema, then the sources. */
export function flattenAiRequest(r: AiRequest): { system: string; user: string } {
  return { system: `${r.system}\n\nJSON Schema của câu trả lời:\n${JSON.stringify(r.schema)}`, user: r.user };
}

/** Builds a provider from config; `env` supplies API keys (default process.env). */
export function createAiProvider(cfg: AiProviderConfig, env: Record<string, string | undefined> = process.env): AiProvider {
  const timeoutMs = cfg.timeoutMs ?? DEFAULT_TIMEOUT;
  switch (cfg.kind) {
    case "openai":
    case "anthropic":
      return httpProvider(cfg, env, timeoutMs);
    case "claude-code":
    case "codex":
      return agentProvider(cfg, timeoutMs);
    case "command": {
      if (!cfg.command) throw new AiResponseError("Provider command cần `command`.");
      return commandProvider(cfg.command, cfg.args ?? [], { timeoutMs });
    }
  }
}

/**
 * Reads `ARCHI_AI_*` variables: PROVIDER (kind), BASE_URL, MODEL, API_KEY_ENV, COMMAND,
 * ARGS (space-separated), TIMEOUT_MS. Undefined when ARCHI_AI_PROVIDER is unset: AI stays off.
 */
export function aiProviderConfigFromEnv(env: Record<string, string | undefined> = process.env): AiProviderConfig | undefined {
  const kind = env.ARCHI_AI_PROVIDER?.trim();
  if (!kind) return undefined;
  if (!(AI_PROVIDER_KINDS as readonly string[]).includes(kind)) throw new AiResponseError(`ARCHI_AI_PROVIDER phải là một trong ${AI_PROVIDER_KINDS.join(", ")}`);
  const timeout = env.ARCHI_AI_TIMEOUT_MS ? Number(env.ARCHI_AI_TIMEOUT_MS) : undefined;
  if (timeout !== undefined && !(Number.isInteger(timeout) && timeout > 0)) throw new AiResponseError("ARCHI_AI_TIMEOUT_MS phải là số nguyên dương");
  return {
    kind: kind as AiProviderKind,
    baseUrl: env.ARCHI_AI_BASE_URL || undefined,
    model: env.ARCHI_AI_MODEL || undefined,
    apiKeyEnv: env.ARCHI_AI_API_KEY_ENV || undefined,
    command: env.ARCHI_AI_COMMAND || undefined,
    args: env.ARCHI_AI_ARGS ? env.ARCHI_AI_ARGS.split(/\s+/).filter(Boolean) : undefined,
    timeoutMs: timeout,
    allowHttpHosts: env.ARCHI_AI_ALLOW_HTTP_HOSTS ? env.ARCHI_AI_ALLOW_HTTP_HOSTS.split(/[\s,]+/).filter(Boolean) : undefined,
  };
}

/** What the UI may show about the configured provider: no URL credentials, no key. */
export function describeAiProvider(cfg: AiProviderConfig): { kind: AiProviderKind; model?: string; endpoint?: string } {
  const out: { kind: AiProviderKind; model?: string; endpoint?: string } = { kind: cfg.kind, model: cfg.model };
  if (cfg.kind === "openai" || cfg.kind === "anthropic") {
    const u = new URL(cfg.baseUrl ?? DEFAULTS[cfg.kind].baseUrl);
    out.endpoint = `${u.protocol}//${u.host}`;
    out.model ??= cfg.kind === "anthropic" ? DEFAULTS.anthropic.model : undefined;
  } else out.endpoint = cfg.command ?? (cfg.kind === "command" ? undefined : cfg.kind === "claude-code" ? "claude" : "codex");
  return out;
}

// ---- HTTP -----------------------------------------------------------------------------------

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * https anywhere; http only to loopback (cliproxy, local routers) or to hosts listed in `allowHttpHosts`
 * (opt-in, e.g. host.docker.internal when the server runs in a container). No credentials in the URL.
 */
export function checkAiBaseUrl(raw: string, allowHttpHosts: readonly string[] = []): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new AiResponseError(`Base URL không hợp lệ: ${raw}`);
  }
  if (u.username || u.password) throw new AiResponseError("Base URL không được chứa thông tin đăng nhập; dùng biến môi trường cho key.");
  if (u.protocol === "https:") return u;
  if (u.protocol === "http:" && (LOOPBACK.has(u.hostname) || allowHttpHosts.some((h) => h.toLowerCase() === u.hostname))) return u;
  throw new AiResponseError("Chỉ cho phép https, hoặc http tới localhost (proxy/router trên máy).");
}

function httpProvider(cfg: AiProviderConfig, env: Record<string, string | undefined>, timeoutMs: number): AiProvider {
  const kind = cfg.kind as "openai" | "anthropic";
  const d = DEFAULTS[kind];
  const base = checkAiBaseUrl(cfg.baseUrl ?? d.baseUrl, cfg.allowHttpHosts).href.replace(/\/$/, "");
  const model = cfg.model ?? (kind === "anthropic" ? DEFAULTS.anthropic.model : undefined);
  if (!model) throw new AiResponseError("Provider openai cần model (--ai-model / ARCHI_AI_MODEL).");
  const key = env[cfg.apiKeyEnv ?? d.apiKeyEnv];
  const maxTokens = cfg.maxTokens ?? 16_000;
  const id = `${kind}-${model}`.replace(/[^\w.-]/g, "-");

  return {
    id,
    async complete(request) {
      const { system, user } = flattenAiRequest(request);
      const url = kind === "openai" ? `${base}/chat/completions` : `${base}/v1/messages`;
      const headers: Record<string, string> = { "content-type": "application/json" };
      let body: unknown;
      if (kind === "openai") {
        if (key) headers.authorization = `Bearer ${key}`;
        body = { model, max_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
      } else {
        if (key) headers["x-api-key"] = key;
        headers["anthropic-version"] = "2023-06-01";
        body = { model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] };
      }
      let res: Response;
      try {
        res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
      } catch (e) {
        throw new AiResponseError(`${id}: không gọi được ${new URL(url).host} (${(e as Error).message})`);
      }
      const text = await res.text();
      if (!res.ok) throw new AiResponseError(`${id}: HTTP ${res.status}: ${redact(text, key).slice(0, 500)}`);
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        throw new AiResponseError(`${id}: phản hồi không phải JSON`);
      }
      if (kind === "openai") {
        const choice = json?.choices?.[0];
        if (choice?.finish_reason === "length") throw new AiResponseError(`${id}: câu trả lời bị cắt (max_tokens); giảm số file hoặc tăng --max-tokens`);
        const content = choice?.message?.content;
        if (typeof content !== "string" || !content.trim()) throw new AiResponseError(`${id}: phản hồi không có nội dung`);
        return content;
      }
      if (json?.stop_reason === "refusal") throw new AiResponseError(`${id}: model từ chối yêu cầu`);
      if (json?.stop_reason === "max_tokens") throw new AiResponseError(`${id}: câu trả lời bị cắt (max_tokens); giảm số file hoặc tăng --max-tokens`);
      const out = (Array.isArray(json?.content) ? json.content : []).filter((b: any) => b?.type === "text").map((b: any) => b.text).join("");
      if (!out.trim()) throw new AiResponseError(`${id}: phản hồi không có nội dung`);
      return out;
    },
  };
}

const redact = (s: string, key?: string) => (key ? s.split(key).join("[key]") : s);

// ---- Local agent CLIs ----------------------------------------------------------------------

/** The exact command line used for an agent CLI (exposed for tests and `--dry-run`-style checks). */
export function agentInvocation(cfg: AiProviderConfig, workDir: string, outFile: string): { command: string; args: string[] } {
  const model = cfg.model ? ["--model", cfg.model] : [];
  if (cfg.kind === "claude-code") {
    // Print mode, no tools (sources are in the prompt), no saved session.
    return { command: cfg.command ?? "claude", args: ["-p", "--output-format", "text", "--tools", "", "--no-session-persistence", ...model] };
  }
  // codex: read-only sandbox, no git check, no session files; final message written to outFile; prompt from stdin.
  return {
    command: cfg.command ?? "codex",
    args: ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "-C", workDir, "-o", outFile, ...model, "-"],
  };
}

function agentProvider(cfg: AiProviderConfig, timeoutMs: number): AiProvider {
  const id = `${cfg.kind}${cfg.model ? `-${cfg.model}` : ""}`.replace(/[^\w.-]/g, "-");
  return {
    id,
    async complete(request) {
      const { system, user } = flattenAiRequest(request);
      const workDir = mkdtempSync(join(tmpdir(), "archi-ai-"));
      const outFile = join(workDir, "answer.txt");
      try {
        const { command, args } = agentInvocation(cfg, workDir, outFile);
        const stdout = await runProcess(id, command, args, `${system}\n\n${user}`, { cwd: workDir, timeoutMs });
        if (cfg.kind === "codex") {
          try {
            return readFileSync(outFile, "utf8");
          } catch {
            throw new AiResponseError(`${id}: codex không ghi câu trả lời cuối`);
          }
        }
        return stdout;
      } finally {
        rmSync(workDir, { recursive: true, force: true });
      }
    },
  };
}

// ---- External command ----------------------------------------------------------------------

/** Runs a program: the request as JSON on stdin, the answer on stdout. */
export function commandProvider(command: string, args: string[] = [], o: { id?: string; timeoutMs?: number } = {}): AiProvider {
  const id = o.id ?? `command-${command.replace(/^.*[\\/]/, "").replace(/\.\w+$/, "").replace(/[^\w.-]/g, "") || "x"}`;
  return { id, complete: (request) => runProcess(id, command, args, JSON.stringify(request), { timeoutMs: o.timeoutMs ?? DEFAULT_TIMEOUT }) };
}

function runProcess(id: string, command: string, args: string[], stdin: string, o: { cwd?: string; timeoutMs: number }): Promise<string> {
  return new Promise((resolveText, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true, cwd: o.cwd });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let done = false;
    const finish = (f: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      f();
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(() => reject(new AiResponseError(`${id}: quá thời gian ${o.timeoutMs} ms`)));
    }, o.timeoutMs);
    child.stdout.on("data", (b: Buffer) => out.push(b));
    child.stderr.on("data", (b: Buffer) => err.push(b));
    child.stdin.on("error", () => {});
    child.on("error", (e) => finish(() => reject(new AiResponseError(`${id}: không chạy được ${command} (${e.message})`))));
    child.on("close", (code) =>
      finish(() =>
        code === 0
          ? resolveText(Buffer.concat(out).toString("utf8"))
          : reject(new AiResponseError(`${id}: thoát với mã ${code}: ${Buffer.concat(err).toString("utf8").slice(0, 500)}`)),
      ),
    );
    child.stdin.end(stdin);
  });
}
