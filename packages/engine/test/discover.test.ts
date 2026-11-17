// Discovery: scan classification and secret blocking, extraction from the synthetic shop-api
// fixture, the resulting change set passing checkChangeSet, and reproducible re-runs.
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { COLLECTION_KEYS, changeSetYaml, checkChangeSet, classify, proposeChangeSet, scanSources } from "@sa-agent/engine";

const SHOP = fileURLToPath(new URL("../../../fixtures/sources/shop-api", import.meta.url));
const NOW = "2026-11-02T00:00:00Z";
const MODEL = { model_version: "0.2", metadata: { id: "shop", name: "Shop", lifecycle: "draft" }, entities: Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])), relationships: [] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type M = any;

/** Copy of the fixture plus files that must never reach evidence. */
function sources(): string {
  const dir = join(mkdtempSync(join(tmpdir(), "archi-discover-")), "shop-api");
  cpSync(SHOP, dir, { recursive: true });
  mkdirSync(join(dir, "node_modules/express"), { recursive: true });
  writeFileSync(join(dir, "node_modules/express/index.js"), "module.exports = 'https://vendor.shop-partner.test';\n");
  writeFileSync(join(dir, ".env"), "DB_PASSWORD=not-a-real-one\n");
  writeFileSync(join(dir, "config/local.properties"), "db.password=s3cr3t-value\nsvc.url=https://leak.shop-partner.test\n");
  return dir;
}

const discover = (root: string, model: M = MODEL, extra: M = {}) => proposeChangeSet(model, [scanSources(root)], { now: NOW, changeSetId: "CS-DISC-1", ...extra });

describe("scanSources", () => {
  it("classifies files", () => {
    expect(classify("openapi.yaml", "openapi: 3.0.3")).toBe("api");
    expect(classify("db/migrations/001_init.sql", "")).toBe("db");
    expect(classify("k8s/deployment.yaml", "apiVersion: apps/v1\nkind: Deployment")).toBe("infra");
    expect(classify("test/orders.test.js", "")).toBe("test");
    expect(classify("package.json", "{}")).toBe("config");
    expect(classify(".env", "")).toBe("secret");
    expect(classify("docs/brd.md", "")).toBe("doc");
  });

  it("skips excluded directories and blocks secrets without keeping their content", () => {
    const scan = scanSources(sources());
    const paths = scan.files.map((f) => f.path);
    expect(paths.some((p) => p.startsWith("node_modules/"))).toBe(false);
    expect(scan.skipped.excluded).toBe(1);
    for (const p of [".env", "config/local.properties"]) {
      const f = scan.files.find((x) => x.path === p)!;
      expect(f.blocked).toBeTruthy();
      expect(f.included).toBe(false);
      expect(f.text).toBeUndefined();
      expect(f.sha256).toBeUndefined();
    }
    expect(scan.files.find((f) => f.path === "test/orders.test.js")!.included).toBe(false);
  });
});

describe("proposeChangeSet", () => {
  const root = sources();
  const r = discover(root);
  const cs = r.changeSet!;
  const after = (id: string) => cs.changes.find((c) => c.target.id === id)!.after as M;

  it("proposes Application, Interface, DataEntities and the foreign key", () => {
    expect(cs.changes.map((c) => `${c.target.type} ${c.target.id}`)).toEqual([
      "Interface IF-SHOP-API",
      "Application APP-SHOP-API",
      "DataEntity DE-CUSTOMER-ORDER",
      "DataEntity DE-ORDER-LINE",
      "Relationship REL-ORDER-LINE-CUSTOMER-ORDER",
    ]);
    expect(cs.status).toBe("proposed");
    expect(cs.project_id).toBe("shop");
    expect(after("IF-SHOP-API")).toMatchObject({ name: "Shop API", type: "rest", version: "1.4", protocol: "HTTPS" });
    expect(after("APP-SHOP-API")).toMatchObject({ name: "shop-api", type: "backend", status: "active" });
    expect(after("DE-ORDER-LINE").attributes).toEqual([
      { name: "order_id", role: "pk" },
      { name: "line_no", role: "pk" },
      { name: "sku" },
      { name: "qty" },
    ]);
    expect(after("DE-CUSTOMER-ORDER").attributes.map((a: M) => a.name)).toEqual(["id", "customer_id", "status", "total"]);
    expect(after("REL-ORDER-LINE-CUSTOMER-ORDER")).toMatchObject({
      type: "relates-to",
      source: { id: "DE-ORDER-LINE" },
      target: { id: "DE-CUSTOMER-ORDER" },
      attributes: { cardinality: "N:1" },
    });
  });

  it("marks what is not stated as inference or assumption, never fact", () => {
    const as = cs.evidence!.assertions;
    const app = as.filter((a) => a.subject?.id === "APP-SHOP-API");
    expect(app.map((a) => `${a.predicate}:${a.assessment}`)).toEqual(["exists:fact", "type:inference", "status:assumption"]);
    expect(app.find((a) => a.predicate === "status")!.status).toBe("needs_clarification");
    const hosts = as.filter((a) => a.predicate === "calls-host").map((a) => a.proposed_value);
    expect(hosts).toEqual(["payments.shop-partner.test", "stock.shop-partner.test"]);
    expect(as.filter((a) => a.predicate === "calls-host").every((a) => a.assessment === "inference" && !a.subject)).toBe(true);
    expect(as.find((a) => a.predicate === "deployed-as")!.status).toBe("needs_clarification");
  });

  it("keeps blocked files, excluded directories and secrets out of evidence", () => {
    const text = changeSetYaml(cs);
    for (const s of ["s3cr3t", "not-a-real-one", "leak.shop-partner", "vendor.shop-partner", "node_modules", ".env", "w3.org"]) expect(text).not.toContain(s);
    expect(r.blocked.map((b) => b.path.split("/").slice(-2).join("/"))).toEqual(["shop-api/.env", "config/local.properties"]);
    expect(text).not.toMatch(/&a\d|\*a\d/);
  });

  it("passes checkChangeSet at draft and is reproducible", () => {
    const report = checkChangeSet(MODEL, cs, { profile: "draft" });
    expect(report.findings.filter((f) => f.severity === "ERROR")).toEqual([]);
    expect(report.validation_after?.findings.filter((f: M) => f.severity === "ERROR")).toEqual([]);
    expect(report.passed).toBe(true);
    expect(changeSetYaml(discover(root).changeSet!)).toBe(changeSetYaml(cs));
    expect(parse(changeSetYaml(cs))).toEqual(JSON.parse(JSON.stringify(cs)));
  });

  it("does not propose again what the model or the evidence store already has", () => {
    const applied = checkChangeSet(MODEL, cs, { profile: "draft" }).after;
    const again = discover(root, applied, { store: cs.evidence });
    expect(again.changeSet).toBeUndefined();
    expect(again.existing.map((e) => e.target.id)).toEqual([
      "IF-SHOP-API",
      "APP-SHOP-API",
      "DE-CUSTOMER-ORDER",
      "DE-ORDER-LINE",
      "REL-ORDER-LINE-CUSTOMER-ORDER",
    ]);
  });

  it("suffixes IDs that clash with unrelated elements", () => {
    const model = { ...MODEL, entities: { ...MODEL.entities, systems: [{ id: "APP-SHOP-API", name: "Other" }] } };
    expect(discover(root, model).changeSet!.changes.find((c) => c.target.type === "Application")!.target.id).toBe("APP-SHOP-API-2");
  });
});
