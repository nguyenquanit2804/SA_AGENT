#!/usr/bin/env node
// Entry point: reads configuration from the environment and starts the BFF on loopback only.
// Token auth is optional (ARCHI_TOKENS_FILE); without it actors are self-declared, so the server
// must not be exposed beyond the SA's own machine.
//
// `node dist/main.js token <actor>` prints a new token and the line to add to the tokens file.
import { delimiter, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { aiProviderConfigFromEnv, createAiProvider, describeAiProvider } from "@sa-agent/engine";
import { createApp } from "./app.js";
import type { AiSetup } from "./services/discovery-service.js";
import { loadTokens, newToken } from "./http/tokens.js";

if (process.argv[2] === "token") {
  const actor = process.argv[3];
  if (!actor || !/^[\w.@:/-]{1,128}$/.test(actor)) {
    console.error("Cách dùng: archi-bff token <actor-id>");
    process.exit(2);
  }
  const { token, line } = newToken(actor);
  console.log(`Token (chỉ hiện một lần, đưa cho ${actor}): ${token}`);
  console.log(`Thêm dòng sau vào file tokens (ARCHI_TOKENS_FILE):\n${line}`);
  process.exit(0);
}

const list = (value: string | undefined, fallback: string[]): string[] =>
  value === undefined ? fallback : value.split(/[,;]|\s+/).filter(Boolean);

const port = Number(process.env.PORT ?? 4310);
const host = process.env.HOST ?? "127.0.0.1";
const tokens = loadTokens(process.env.ARCHI_TOKENS_FILE);
// AI discovery stays off unless ARCHI_AI_PROVIDER is set. Keys come from the env variable the
// config names (ARCHI_AI_API_KEY_ENV, default OPENAI_API_KEY / ANTHROPIC_API_KEY), never from files.
let ai: AiSetup | undefined;
try {
  const aiConfig = aiProviderConfigFromEnv(process.env);
  if (aiConfig) ai = { provider: createAiProvider(aiConfig, process.env), info: describeAiProvider(aiConfig) };
} catch (e) {
  console.error(`Cấu hình AI không hợp lệ: ${(e as Error).message}`);
  process.exit(2);
}
const config = {
  workspacesDir: process.env.ARCHI_WORKSPACES_DIR ?? "workspaces",
  sourceRoots: (process.env.ARCHI_SOURCE_ROOTS ?? "").split(delimiter).filter(Boolean),
  corsOrigins: list(process.env.ARCHI_CORS_ORIGINS, ["http://localhost:5173", "http://127.0.0.1:5173"]),
  webDir: process.env.ARCHI_WEB_DIR ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../web/dist"),
  allowedHosts: process.env.ARCHI_ALLOWED_HOSTS === undefined ? undefined : list(process.env.ARCHI_ALLOWED_HOSTS, []),
  tokens,
  ai,
};

const { server } = createApp(config);
server.listen(port, host, () => {
  const auth = tokens?.size ? `xác thực token (${tokens.size} token)` : "chưa bật xác thực, actor tự khai";
  const aiText = ai ? `AI: ${ai.info.kind}${ai.info.model ? ` ${ai.info.model}` : ""}` : "AI tắt";
  console.log(`archi BFF: http://${host}:${port}/ (UI) · /api  (workspaces=${config.workspacesDir}, nguồn local=${config.sourceRoots.join(delimiter) || "mọi thư mục"}, ${auth}, ${aiText})`);
});
