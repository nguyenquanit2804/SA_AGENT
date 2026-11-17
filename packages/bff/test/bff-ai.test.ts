// AI discovery through the BFF: off unless the server is started with a provider; the answer is
// grounded by the engine and saved as an ordinary proposed change set. Synthetic shop-api only.
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { replayProvider, type AiProvider } from "@sa-agent/engine";
import { createApp } from "../src/app.js";

// Copy only the seed model of the real workspace, not change sets or docs left by local runs.
const seedOnly = (src: string) => !/[\\/]workspaces[\\/]napas[\\/](changes|evidence|docs|decisions|baselines|governance\.yaml|audit\.jsonl|project\.yaml)([\\/]|$)/.test(src);
const repo = resolve(__dirname, "../../..");
const cite = { file: "root#0:src/clients/payments.js", line: 3, quote: 'const PAYMENTS_URL = "https://payments.shop-partner.test/v1";' };
const answer = {
  elements: [
    { type: "System", name: "Payments Partner", fields: { type: "external", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "Gọi URL đối tác.", evidence: [cite] },
    { type: "System", name: "Ledger", fields: { type: "external", category: "business", status: "active" }, assessment: "inference", confidence: 0.7, rationale: "x", evidence: [{ ...cite, quote: "không có trong file" }] },
  ],
  open_questions: ["Đối tác thanh toán là ai?"],
};

let tmp: string;
const servers: { base: string; close: () => Promise<void> }[] = [];

async function start(ai?: { provider: AiProvider; info: { kind: string; model?: string; endpoint?: string } }) {
  const { server } = createApp({
    workspacesDir: join(tmp, "workspaces"),
    sourceRoots: [join(tmp, "sources")],
    corsOrigins: [],
    cwd: tmp,
    now: () => new Date("2026-11-14T08:00:00Z"),
    logError: () => {},
    ai,
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const s = { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`, close: () => new Promise<void>((d) => server.close(() => d())) };
  servers.push(s);
  return s.base;
}

const post = async (base: string, path: string, body: unknown) => {
  const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "archi-bff-ai-"));
  cpSync(join(repo, "workspaces/napas"), join(tmp, "workspaces/napas"), { recursive: true, filter: seedOnly });
  cpSync(join(repo, "fixtures/sources/shop-api"), join(tmp, "sources/shop-api"), { recursive: true });
});

afterAll(async () => {
  for (const s of servers) await s.close();
  rmSync(tmp, { recursive: true, force: true });
});

describe("BFF AI discovery", () => {
  it("is off by default", async () => {
    const base = await start();
    expect(await (await fetch(`${base}/ai`)).json()).toEqual({ enabled: false });
    const r = await post(base, "/workspaces/napas/discover", { sources: ["shop-api"], ai: true });
    expect(r.status).toBe(403);
    expect(r.json.error.details.code).toBe("AI_DISABLED");
  });

  it("grounds the provider's answer and saves a proposed change set", async () => {
    const base = await start({ provider: replayProvider(JSON.stringify(answer), "test"), info: { kind: "openai", model: "m", endpoint: "http://127.0.0.1:8317" } });
    const status = await (await fetch(`${base}/ai`)).json();
    expect(status).toEqual({ enabled: true, kind: "openai", model: "m", endpoint: "http://127.0.0.1:8317" });
    expect(JSON.stringify(status)).not.toMatch(/key/i);

    const r = await post(base, "/workspaces/napas/discover", { sources: ["shop-api"], changeSetId: "CS-AI-BFF", ai: true });
    expect(r.status).toBe(201);
    expect(r.json.changeSet.id).toBe("CS-AI-BFF");
    expect(r.json.ai.provider).toBe("test");
    expect(r.json.ai.dropped.map((d: any) => d.item)).toEqual(['elements[1] System "Ledger"']);
    expect(r.json.ai.questions).toEqual(["Đối tác thanh toán là ai?"]);
    expect(r.json.ai.files).toBeGreaterThan(0);

    const saved = await (await fetch(`${base}/workspaces/napas/changesets/CS-AI-BFF`)).json();
    expect(saved.status).toBe("proposed");
  });

  it("reports a failing provider as 502 and saves nothing", async () => {
    const base = await start({ provider: replayProvider("xin chào", "bad"), info: { kind: "command" } });
    const r = await post(base, "/workspaces/napas/discover", { sources: ["shop-api"], changeSetId: "CS-AI-BAD", ai: true });
    expect(r.status).toBe(502);
    expect(r.json.error.details.code).toBe("AI_FAILED");
    expect((await fetch(`${base}/workspaces/napas/changesets/CS-AI-BAD`)).status).toBe(404);
  });
});
