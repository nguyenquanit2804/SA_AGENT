// AI providers: HTTP (OpenAI-compatible, Anthropic Messages) against a local mock server,
// agent CLI command lines, env config. Keys must never leak into errors.
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AiResponseError,
  agentInvocation,
  aiProviderConfigFromEnv,
  checkAiBaseUrl,
  createAiProvider,
  describeAiProvider,
} from "@sa-agent/engine";

const KEY = "sk-test-not-real-123456";
const REQ = { system: "Hướng dẫn", user: "Nguồn", schema: { type: "object" } };

type Seen = { url: string; headers: IncomingMessage["headers"]; body: any };
let server: Server;
let base = "";
const seen: Seen[] = [];
let reply: (s: Seen) => { status: number; body: unknown } = () => ({ status: 200, body: {} });

beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const s = { url: req.url ?? "", headers: req.headers, body: JSON.parse(raw || "{}") };
      seen.push(s);
      const r = reply(s);
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(typeof r.body === "string" ? r.body : JSON.stringify(r.body));
    });
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

describe("HTTP providers", () => {
  it("speaks OpenAI chat completions with a Bearer key from env", async () => {
    reply = () => ({ status: 200, body: { choices: [{ finish_reason: "stop", message: { content: '{"elements":[]}' } }] } });
    const p = createAiProvider({ kind: "openai", baseUrl: `${base}/v1`, model: "gpt-x", apiKeyEnv: "MY_KEY" }, { MY_KEY: KEY });
    expect(await p.complete(REQ)).toBe('{"elements":[]}');
    const s = seen.at(-1)!;
    expect(s.url).toBe("/v1/chat/completions");
    expect(s.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(s.body.model).toBe("gpt-x");
    expect(s.body.messages.map((m: any) => m.role)).toEqual(["system", "user"]);
    expect(s.body.messages[0].content).toContain("JSON Schema");
    expect(p.id).toBe("openai-gpt-x");
  });

  it("speaks Anthropic Messages with x-api-key and joins text blocks", async () => {
    reply = () => ({ status: 200, body: { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "…" }, { type: "text", text: '{"elements"' }, { type: "text", text: ":[]}" }] } });
    const p = createAiProvider({ kind: "anthropic", baseUrl: base }, { ANTHROPIC_API_KEY: KEY });
    expect(await p.complete(REQ)).toBe('{"elements":[]}');
    const s = seen.at(-1)!;
    expect(s.url).toBe("/v1/messages");
    expect(s.headers["x-api-key"]).toBe(KEY);
    expect(s.headers["anthropic-version"]).toBe("2023-06-01");
    expect(s.body).toMatchObject({ model: "claude-opus-5-5", system: expect.stringContaining("Hướng dẫn") });
  });

  it("works without a key (local router) and reports refusals, truncation and HTTP errors without the key", async () => {
    reply = () => ({ status: 200, body: { choices: [{ finish_reason: "stop", message: { content: "ok" } }] } });
    const open = createAiProvider({ kind: "openai", baseUrl: base, model: "m" }, {});
    expect(await open.complete(REQ)).toBe("ok");
    expect(seen.at(-1)!.headers.authorization).toBeUndefined();

    const anth = createAiProvider({ kind: "anthropic", baseUrl: base }, { ANTHROPIC_API_KEY: KEY });
    reply = () => ({ status: 200, body: { stop_reason: "refusal", content: [] } });
    await expect(anth.complete(REQ)).rejects.toThrow(/từ chối/);
    reply = () => ({ status: 200, body: { stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] } });
    await expect(anth.complete(REQ)).rejects.toThrow(/bị cắt/);
    reply = () => ({ status: 401, body: `invalid key ${KEY}` });
    const err = await anth.complete(REQ).catch((e) => e as Error);
    expect(err).toBeInstanceOf(AiResponseError);
    expect(err.message).toContain("HTTP 401");
    expect(err.message).not.toContain(KEY);
  });

  it("allows https anywhere and http only to loopback, never credentials in the URL", () => {
    expect(checkAiBaseUrl("https://llm.bank.internal/v1").host).toBe("llm.bank.internal");
    expect(checkAiBaseUrl("http://localhost:8317/v1").port).toBe("8317");
    expect(() => checkAiBaseUrl("http://llm.example.test/v1")).toThrow(AiResponseError);
    expect(() => checkAiBaseUrl("https://user:pw@llm.example.test")).toThrow(/đăng nhập/);
    expect(() => checkAiBaseUrl("not a url")).toThrow(AiResponseError);
    // Opt-in http host (container reaching a proxy on the host machine); others stay refused.
    expect(checkAiBaseUrl("http://host.docker.internal:8317/v1", ["host.docker.internal"]).port).toBe("8317");
    expect(() => checkAiBaseUrl("http://other.test/v1", ["host.docker.internal"])).toThrow(AiResponseError);
    expect(aiProviderConfigFromEnv({ ARCHI_AI_PROVIDER: "openai", ARCHI_AI_ALLOW_HTTP_HOSTS: "host.docker.internal, a.test" })?.allowHttpHosts).toEqual(["host.docker.internal", "a.test"]);
    expect(() => createAiProvider({ kind: "openai", baseUrl: base }, {})).toThrow(/cần model/);
  });

  it("describes the provider without keys or URL paths", () => {
    expect(describeAiProvider({ kind: "openai", baseUrl: "http://localhost:8317/v1/x", model: "m" })).toEqual({ kind: "openai", model: "m", endpoint: "http://localhost:8317" });
    expect(describeAiProvider({ kind: "anthropic" })).toEqual({ kind: "anthropic", model: "claude-opus-5-5", endpoint: "https://api.anthropic.com" });
    expect(describeAiProvider({ kind: "codex" })).toMatchObject({ kind: "codex", endpoint: "codex" });
  });
});

describe("agent CLIs and env", () => {
  it("runs claude without tools and codex read-only, prompt on stdin", () => {
    expect(agentInvocation({ kind: "claude-code", model: "opus" }, "/w", "/w/a.txt")).toEqual({
      command: "claude",
      args: ["-p", "--output-format", "text", "--tools", "", "--no-session-persistence", "--model", "opus"],
    });
    const codex = agentInvocation({ kind: "codex" }, "/w", "/w/a.txt");
    expect(codex.command).toBe("codex");
    expect(codex.args).toEqual(["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "-C", "/w", "-o", "/w/a.txt", "-"]);
  });

  it("reads ARCHI_AI_* and stays off when unset", () => {
    expect(aiProviderConfigFromEnv({})).toBeUndefined();
    expect(aiProviderConfigFromEnv({ ARCHI_AI_PROVIDER: "openai", ARCHI_AI_BASE_URL: "http://localhost:8317/v1", ARCHI_AI_MODEL: "m", ARCHI_AI_API_KEY_ENV: "K", ARCHI_AI_TIMEOUT_MS: "5000" })).toMatchObject({
      kind: "openai",
      baseUrl: "http://localhost:8317/v1",
      model: "m",
      apiKeyEnv: "K",
      timeoutMs: 5000,
    });
    expect(aiProviderConfigFromEnv({ ARCHI_AI_PROVIDER: "command", ARCHI_AI_COMMAND: "node", ARCHI_AI_ARGS: "a.mjs  --x" })).toMatchObject({ command: "node", args: ["a.mjs", "--x"] });
    expect(() => aiProviderConfigFromEnv({ ARCHI_AI_PROVIDER: "gemini" })).toThrow(AiResponseError);
    expect(() => aiProviderConfigFromEnv({ ARCHI_AI_PROVIDER: "codex", ARCHI_AI_TIMEOUT_MS: "-1" })).toThrow(AiResponseError);
  });

  it("runs a command provider end to end", async () => {
    const p = createAiProvider({ kind: "command", command: process.execPath, args: ["-e", "process.stdin.on('data',()=>{});process.stdin.on('end',()=>process.stdout.write('{\"elements\":[]}'))"] });
    expect(await p.complete(REQ)).toBe('{"elements":[]}');
    expect(() => createAiProvider({ kind: "command" })).toThrow(AiResponseError);
  });
});
