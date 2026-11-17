// Quick RE through the BFF: one call from sources to documents, written to <ws>/quick-re/<run>/,
// with the official model, change sets, docs and audit left untouched. Synthetic shop-api only.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { QUICK_RE_BANNER } from "@sa-agent/engine";
import { createApp } from "../src/app.js";

const seedOnly = (src: string) => !/[\\/]workspaces[\\/]napas[\\/](changes|evidence|docs|decisions|baselines|governance\.yaml|audit\.jsonl|project\.yaml|quick-re)([\\/]|$)/.test(src);
const repo = resolve(__dirname, "../../..");

let tmp: string;
let base: string;
let close: () => Promise<void>;

const post = async (path: string, body: unknown) => {
  const res = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};

/** Every file under `dir`, relative path → content. */
function snapshot(dir: string, prefix = ""): Record<string, string> {
  if (!existsSync(dir)) return {};
  const out: Record<string, string> = {};
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + e.name;
    if (e.isDirectory()) Object.assign(out, snapshot(join(dir, e.name), rel + "/"));
    else out[rel] = readFileSync(join(dir, e.name), "utf8");
  }
  return out;
}

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "archi-bff-qre-"));
  cpSync(join(repo, "workspaces/napas"), join(tmp, "workspaces/napas"), { recursive: true, filter: seedOnly });
  cpSync(join(repo, "fixtures/sources/shop-api"), join(tmp, "sources/shop-api"), { recursive: true });
  const { server } = createApp({
    workspacesDir: join(tmp, "workspaces"),
    sourceRoots: [join(tmp, "sources")],
    corsOrigins: [],
    cwd: tmp,
    now: () => new Date("2026-11-16T08:00:00Z"),
    logError: () => {},
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  close = () => new Promise<void>((d) => server.close(() => d()));
});

afterAll(async () => {
  await close();
  rmSync(tmp, { recursive: true, force: true });
});

describe("BFF Quick RE", () => {
  it("writes unreviewed documents to its own folder and leaves the official workspace as it was", async () => {
    const ws = join(tmp, "workspaces/napas");
    const before = snapshot(ws);

    const r = await post("/workspaces/napas/quick-re", { sources: ["shop-api"] });
    expect(r.status).toBe(201);
    expect(r.json.run.folder).toMatch(/^napas\/quick-re\/QRE-/);
    expect(r.json.run.files).toEqual(expect.arrayContaining(["SAD.md", "RTM.md", "model.yaml", "QUICK-RE.md"]));
    expect(r.json.run.applied.length).toBeGreaterThan(0);
    expect(r.json.preview.files.find((f: any) => f.path === "SAD.md").content).toContain(QUICK_RE_BANNER);
    // No absolute server path leaks into the response.
    expect(JSON.stringify(r.json)).not.toContain(tmp);

    const after = snapshot(ws);
    const added = Object.keys(after).filter((k) => !(k in before));
    expect(added.length).toBeGreaterThan(0);
    expect(added.every((k) => k.startsWith("quick-re/"))).toBe(true);
    for (const [k, v] of Object.entries(before)) expect(after[k]).toBe(v);
    const run = r.json.run.folder.split("/").pop();
    expect(readFileSync(join(ws, "quick-re", run, "SAD.md"), "utf8")).toContain("CHƯA có người duyệt");
  });

  it("refuses AI when the server has none configured", async () => {
    const r = await post("/workspaces/napas/quick-re", { sources: ["shop-api"], ai: true });
    expect(r.status).toBe(403);
    expect(r.json.error.details.code).toBe("AI_DISABLED");
  });

  it("lists past runs and reads one back, refusing ids that could leave the folder", async () => {
    const list = (await (await fetch(`${base}/workspaces/napas/quick-re`)).json()) as any[];
    expect(list.length).toBeGreaterThan(0);
    const first = list[0];
    expect(first.id).toMatch(/^QRE-/);
    expect(first.summary.reviewed).toBe(false);
    expect(first.summary.counts.applied).toBeGreaterThan(0);

    const res = await fetch(`${base}/workspaces/napas/quick-re/${first.id}`);
    expect(res.status).toBe(200);
    const run = (await res.json()) as any;
    const paths = run.files.map((f: any) => f.path);
    expect(paths).toEqual(expect.arrayContaining(["SAD.md", "QUICK-RE.md", "model.yaml"]));
    // run.json comes back parsed as `summary`, not as a file.
    expect(paths).not.toContain("run.json");
    expect(run.summary.id).toBe(first.id);
    expect(paths.some((p: string) => p.startsWith("views/"))).toBe(true);
    expect(JSON.stringify(run)).not.toContain(tmp);

    expect((await fetch(`${base}/workspaces/napas/quick-re/QRE-NOPE`)).status).toBe(404);
    expect((await fetch(`${base}/workspaces/napas/quick-re/..%2Fmodel`)).status).toBe(400);
  });

  it("rejects unknown body fields", async () => {
    const r = await post("/workspaces/napas/quick-re", { sources: ["shop-api"], approve: true });
    expect(r.status).toBe(400);
  });
});
