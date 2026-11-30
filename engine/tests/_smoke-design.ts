import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createVersion, initStore, GovernanceError, type Actor } from "../src/baseline-ops.ts";
import { readYaml, loadBaseline } from "../src/load.ts";
import { ingestRequirements } from "../src/requirement-ops.ts";
import { buildContext, reviewContextItems, confirmContext } from "../src/context-ops.ts";
import * as D from "../src/design-ops.ts";
const now = new Date("2026-11-23T00:00:00Z");
const g = (p: string, r: any) => ({ id: "G-" + p, project_id: "PRJ-KBM", principal_id: p, role: r, granted_by: "o", granted_at: "2026-01-01T00:00:00Z" });
const s = initStore("PRJ-KBM", [g("arch", "architect"), g("rev", "reviewer"), g("ai", "architect")]);
const arch: Actor = { id: "arch", kind: "human" }, rev: Actor = { id: "rev", kind: "human" };
const m: any = readYaml(resolve("../architecture_ai_vi/DEMO-KBM/04-model.yaml"));
m.entities.use_cases.find((u: any) => u.id === "UC-01").requirement_refs = ["REQ-KBM-001"];
createVersion(s, m, arch, now).status = "approved";
const set = ingestRequirements(s, undefined, { id: "REQSET-KBM", name: "n", business_domain: "d", initiative: "i" }, [{ name: "requirements.md", text: readFileSync("../architecture_ai_vi/DEMO-KBM/r2/requirements.md", "utf8") }], arch, now).set;
let ctx = buildContext(s, { id: "CTX-001", set, scope: { requirement_ids: ["REQ-KBM-001","REQ-KBM-002","REQ-KBM-003","REQ-KBM-004","REQ-KBM-005"] }, sources: [] }, arch, now);
ctx = reviewContextItems(s, ctx, ctx.items.filter((x) => x.status !== "accepted" && x.status !== "rejected").map((x) => x.id), "accepted", rev, now);
ctx = confirmContext(s, ctx, rev, now);
const b = loadBaseline();
let ws = D.createWorkspace(s, { id: "DW-001", name: "w", set, context: ctx }, arch, now);
const svc = ctx.items.find((i) => i.ref.id === "SVC-FILE")!;
try {
ws = D.addOption(s, ws, { id: "OPT-02", name: "Cap", summary: "x", elements: [
  { ref: { type: "ServiceCapability", id: "CAP-NEW" }, disposition: "create", rationale: "r", requirement_ids: ["REQ-KBM-004"], after: { name: "Quản lý version tài liệu" } },
  { ref: { id: "REL-NEW" }, disposition: "create", rationale: "r", after: { type: "provides", source: { type: "Service", id: "SVC-FILE" }, target: { type: "ServiceCapability", id: "CAP-NEW" } } },
  { ref: { type: "Service", id: "SVC-FILE" }, disposition: "extend", context_item_id: svc.id, rationale: "desc", after: { description: "thêm versioning" } } as any,
] } as any, arch, now, { baseline: b });
} catch (e) { console.log("ADD", (e as any).code, (e as Error).message); }
console.log(ws.options.map((o) => o.id + " " + o.change_ids));
ws = D.selectOption(s, ws, "OPT-02", arch, now);
let r = D.validateOption(s, ws, "OPT-02", ctx, set, arch, { baseline: b, now }); ws = r.workspace;
console.log("cons", r.validation.consistency.map((f) => f.rule_id + " " + f.severity), "err", r.validation.report.findings.filter((f) => f.severity === "ERROR").map((f) => f.rule_id));
try { const x = D.submitOption(s, ws, arch, now); console.log("sub", x.candidate.id, x.workspace.status); } catch (e) { console.log("SUB", (e as any).code, (e as Error).message); }
