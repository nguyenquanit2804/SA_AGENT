// Token auth and role-based permissions on the BFF (synthetic workspace, not NAPAS).
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { hashToken, newToken, parseTokens } from "../src/http/tokens.js";

const repo = resolve(__dirname, "../../..");
const GOV = `members:
  - { id: an.sa, roles: [architect] }
  - { id: binh.approver, roles: [approver] }
  - { id: dung.viewer, roles: [viewer] }
  - { id: em.old, roles: [approver], expires_at: "2020-01-01" }
`;
const TOKENS: Record<string, string> = { "an.sa": "tok-an", "binh.approver": "tok-binh", "dung.viewer": "tok-dung", "em.old": "tok-em" };

let tmp: string;
const servers: Server[] = [];
let withTokens: string;
let declared: string;

async function start(tokens?: Map<string, string>): Promise<string> {
  const { server } = createApp({
    workspacesDir: join(tmp, "workspaces"),
    sourceRoots: [join(tmp, "sources")],
    corsOrigins: [],
    cwd: tmp,
    now: () => new Date("2026-11-14T08:00:00Z"),
    logError: () => {},
    tokens,
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "archi-auth-"));
  mkdirSync(join(tmp, "workspaces/w/model"), { recursive: true });
  mkdirSync(join(tmp, "sources"));
  cpSync(join(repo, "fixtures/models/complete.yaml"), join(tmp, "workspaces/w/model/model.yaml"));
  writeFileSync(join(tmp, "workspaces/w/governance.yaml"), GOV);
  withTokens = await start(new Map(Object.entries(TOKENS).map(([actor, t]) => [hashToken(t), actor])));
  declared = await start();
});

afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise<void>((done) => s.close(() => done()))));
  rmSync(tmp, { recursive: true, force: true });
});

async function call(base: string, method: "GET" | "POST", path: string, opts: { token?: string; actor?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.actor) headers["X-Archi-Actor"] = opts.actor;
  if (method === "POST") headers["Content-Type"] = "application/json";
  const res = await fetch(base + path, { method, headers, body: method === "POST" ? JSON.stringify(opts.body ?? {}) : undefined });
  return { status: res.status, json: (await res.json()) as any };
}

describe("token auth", () => {
  it("needs a valid token for everything but /health", async () => {
    expect((await call(withTokens, "GET", "/health")).status).toBe(200);
    expect((await call(withTokens, "GET", "/workspaces/w/model")).status).toBe(401);
    expect((await call(withTokens, "GET", "/workspaces/w/model", { token: "wrong" })).status).toBe(401);
    expect((await call(withTokens, "GET", "/workspaces/w/model", { token: "tok-dung" })).status).toBe(200);
  });

  it("applies role permissions, deny by default", async () => {
    // viewer: read only
    expect((await call(withTokens, "POST", "/workspaces/w/validate", { token: "tok-dung" })).status).toBe(403);
    expect((await call(withTokens, "GET", "/workspaces/w/audit", { token: "tok-dung" })).json.error.details).toEqual({ permission: "audit.read" });
    // architect: validate and audit, but not publish
    expect((await call(withTokens, "POST", "/workspaces/w/validate", { token: "tok-an" })).status).toBe(200);
    expect((await call(withTokens, "GET", "/workspaces/w/audit", { token: "tok-an" })).status).toBe(200);
    expect((await call(withTokens, "POST", "/workspaces/w/baselines", { token: "tok-an", body: { rationale: "x" } })).status).toBe(403);
    // an expired approver grant gives nothing
    expect((await call(withTokens, "GET", "/workspaces/w/model", { token: "tok-em" })).status).toBe(403);
  });

  it("takes the actor from the token and refuses acting for someone else", async () => {
    const other = await call(withTokens, "POST", "/workspaces/w/baselines", { token: "tok-binh", body: { actor: "an.sa", rationale: "x" } });
    expect(other.status).toBe(403);
    const pub = await call(withTokens, "POST", "/workspaces/w/baselines", { token: "tok-binh", body: { rationale: "Baseline đầu tiên" } });
    expect(pub.status).toBe(201);
    expect(pub.json.baseline.approvedBy).toBe("binh.approver");
  });

  it("reports who the caller is and what they may do", async () => {
    const me = await call(withTokens, "GET", "/workspaces/w/governance", { token: "tok-an" });
    expect(me.json).toMatchObject({ configured: true, rbac: true, authenticated: true, approvers: ["binh.approver"] });
    expect(me.json.me).toMatchObject({ actor: "an.sa", roles: ["architect"] });
    expect(me.json.me.permissions).toContain("change.propose");
    expect(me.json.me.permissions).not.toContain("baseline.publish");
    expect(me.json.members.find((m: any) => m.id === "em.old").active).toBe(false);
  });
});

describe("declared actors (no tokens)", () => {
  it("still applies RBAC from governance.yaml", async () => {
    expect((await call(declared, "GET", "/workspaces/w/model")).status).toBe(403);
    expect((await call(declared, "GET", "/workspaces/w/model", { actor: "dung.viewer" })).status).toBe(200);
    expect((await call(declared, "GET", "/workspaces/w/model", { actor: "nobody" })).status).toBe(403);
    expect((await call(declared, "GET", "/workspaces/w/model", { token: "tok-dung" })).status).toBe(401);
    const me = await call(declared, "GET", "/workspaces/w/governance", { actor: "binh.approver" });
    expect(me.json).toMatchObject({ authenticated: false, me: { actor: "binh.approver", roles: ["approver"] } });
  });
});

describe("tokens file", () => {
  it("holds hashes only and refuses malformed lines", () => {
    const { token, line } = newToken("an.sa");
    expect(line).not.toContain(token);
    expect(parseTokens(`# comment\n\n${line}\n`).get(hashToken(token))).toBe("an.sa");
    expect(() => parseTokens("an.sa not-a-hash")).toThrow(/dòng 1/);
    const h = hashToken("x");
    expect(() => parseTokens(`a ${h}\nb ${h}`)).toThrow(/đã gán/);
  });
});
