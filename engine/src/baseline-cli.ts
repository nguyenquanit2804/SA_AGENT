#!/usr/bin/env -S npx tsx
// sa-baseline <lệnh> … : URD-07 version, ChangeSet, phê duyệt, publish, exception, ADR, rollback, audit, migration.
// Mọi lệnh ghi đều cần --store <dir> và --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
//   init      --store <dir> --project <id> [--grants <file>]                     tạo store, grants = ProjectAccessGrant[]
//   list      --store <dir> [--json]                                             FR-07.01 danh sách version
//   create    --store <dir> --model <file> --actor <id>                          FR-07.01 version draft mới
//   submit    --store <dir> --version <n> --actor <id>                           FR-07.07 draft → in_review
//   propose   --store <dir> --changes <file> --actor <id>                        FR-07.03/07.10 ChangeSet → version in_review
//   review    --store <dir> --change-set <id> --decision approve|reject --actor <id> [--rationale …]
//   approve   --store <dir> --version <n> --decision accept|reject|request_changes --actor <id> [--rationale …]   FR-07.09
//   gate      --store <dir> --version <n> [--views <dir>] [--required V01,V02,…] [--json]   FR-07.08 chỉ kiểm, không ghi
//   publish   --store <dir> --version <n> --actor <id> [--views <dir>] [--required …]       FR-07.08/07.15
//   diff      --store <dir> --from <n> --to <n> [--json]                         FR-07.04
//   rollback  --store <dir> --to <n> --actor <id> --rationale …                  FR-07.11 tạo version mới
//   exception-add    --store <dir> --file <file> --actor <id>                    FR-07.12
//   exception-revoke --store <dir> --id <id> --actor <id> --rationale …
//   adr-add   --store <dir> --file <file> --actor <id>                           FR-07.06
//   adr-set   --store <dir> --id <id> --status accepted|rejected|superseded --actor <id> [--rationale …]
//   audit     --store <dir> --actor <id> [--action …] [--target …] [--json]      FR-07.13
//   migrate   --model <file> --out <file> [--json]                               FR-07.14 v0.1 → v0.2, không ghi store
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, cổng, conflict), 2 sai tham số.
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  addDecision, addException, createVersion, expireExceptions, GovernanceError, initStore, listAudit, loadStore,
  migrateV01, publish, publishGate, recordApproval, revokeException, reviewChangeSet, rollback, saveStore,
  setDecisionStatus, submitChangeSet, submitVersion, versionModel,
  type Actor, type ActorKind, type ArchitectureDecision, type DecisionStatus, type GateOptions, type ProjectAccessGrant, type ReviewDecision,
} from "./baseline-ops.ts";
import { loadBaseline, readYaml } from "./load.ts";
import { diffModels, exportModel, type ChangeSet } from "./model-ops.ts";
import type { ArchitectureModel, GovernanceException } from "./types.ts";
import { loadViewDir } from "./view-check.ts";
import { VIEW_IDS, type ViewId } from "./views.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, project: { type: "string" }, grants: { type: "string" },
    model: { type: "string" }, out: { type: "string" }, changes: { type: "string" }, file: { type: "string" },
    version: { type: "string" }, from: { type: "string" }, to: { type: "string" },
    "change-set": { type: "string" }, decision: { type: "string" }, status: { type: "string" },
    id: { type: "string" }, rationale: { type: "string" },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" },
    views: { type: "string" }, required: { type: "string" }, baseline: { type: "string" },
    action: { type: "string" }, target: { type: "string" },
    json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run baseline -- init|list|create|submit|propose|review|approve|gate|publish|diff|rollback|exception-add|exception-revoke|adr-add|adr-set|audit|migrate … (xem đầu file src/baseline-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const now = new Date();

function actor(): Actor {
  const kind = values["actor-kind"] as ActorKind;
  if (!["human", "ai_workflow", "system"].includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
  return { id: need("actor"), kind };
}
function oneOf<T extends string>(k: keyof typeof values, allowed: readonly T[]): T {
  const v = need(k) as T;
  if (!allowed.includes(v)) fail(`--${k} phải là ${allowed.join("|")}`);
  return v;
}
function gateOpts(): GateOptions {
  const req = values.required?.split(",").map((x) => x.trim()).filter(Boolean) as ViewId[] | undefined;
  for (const r of req ?? []) if (!VIEW_IDS.includes(r)) fail(`--required: view không hợp lệ ${r}. Chọn: ${VIEW_IDS.join(", ")}`);
  return { baseline: loadBaseline(values.baseline), now, requiredViews: req, views: values.views ? loadViewDir(values.views) : undefined };
}

// Mỗi lệnh ghi: load → thao tác → save. Lỗi quản trị → exit 1, store không đổi trên đĩa.
function withStore(write: boolean, f: (s: ReturnType<typeof loadStore>) => void) {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run baseline -- init trước.`, 1);
  const s = loadStore(dir);
  if (write && expireExceptions(s, now).length) { /* audit đã ghi trong store */ }
  try { f(s); } catch (e) {
    if (e instanceof GovernanceError) {
      if (values.json) print({ error: e.code, message: e.message, detail: e.detail });
      else console.error(`[${e.code}] ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
  if (write) saveStore(dir, s);
}

switch (cmd) {
  case "init": {
    const dir = need("store");
    if (existsSync(resolve(dir, "store.json"))) fail(`Đã có store ở ${dir}; không ghi đè.`, 1);
    const grants = values.grants ? (readYaml(values.grants) as ProjectAccessGrant[]) : [];
    if (!Array.isArray(grants)) fail(`${values.grants}: cần danh sách ProjectAccessGrant`);
    saveStore(dir, initStore(need("project"), grants));
    console.log(`Đã tạo store project ${values.project} (${grants.length} grant) → ${dir}`);
    break;
  }
  case "list":
    withStore(false, (s) => {
      if (values.json) { print(s.versions); return; }
      for (const v of s.versions) console.log(`  ${v.version.padEnd(4)} ${v.status.padEnd(11)} parent ${(v.parent_version ?? "-").padEnd(4)} ${v.change_set_id ?? ""}${v.approved_by ? `  approved_by ${v.approved_by}` : ""}`);
    });
    break;
  case "create":
    withStore(true, (s) => {
      const v = createVersion(s, readYaml(need("model")) as ArchitectureModel, actor(), now);
      console.log(`Đã tạo version ${v.version} (${v.status})${v.parent_version ? `, parent ${v.parent_version}` : ""}`);
    });
    break;
  case "submit":
    withStore(true, (s) => { const v = submitVersion(s, need("version"), actor(), now); console.log(`Version ${v.version} → ${v.status}`); });
    break;
  case "propose":
    withStore(true, (s) => {
      const r = submitChangeSet(s, readYaml(need("changes")) as ChangeSet, actor(), now);
      console.log(`ChangeSet ${r.change_set.id} → ${r.change_set.status}; version ${r.version.version} (${r.version.status})`);
    });
    break;
  case "review":
    withStore(true, (s) => {
      const cs = reviewChangeSet(s, need("change-set"), oneOf("decision", ["approve", "reject"] as const), actor(), now, values.rationale);
      console.log(`ChangeSet ${cs.id} → ${cs.status}`);
    });
    break;
  case "approve":
    withStore(true, (s) => {
      const a = recordApproval(s, need("version"), oneOf("decision", ["accept", "reject", "request_changes"] as ReviewDecision[]), actor(), now, values.rationale);
      console.log(`Đã ghi ${a.id}: ${a.decision} version ${a.baseline_version}`);
    });
    break;
  case "gate":
  case "publish": {
    let ok = true;
    withStore(cmd === "publish", (s) => {
      const o = gateOpts();
      const g = cmd === "publish" ? publish(s, need("version"), actor(), o).gate : publishGate(s, need("version"), o);
      ok = g.result.passed;
      if (values.json) { print({ result: g.result, reasons: g.reasons, unresolved_assertions: g.unresolved_assertions }); return; }
      for (const [k, v] of Object.entries(g.result.checks)) console.log(`  ${v ? "OK  " : "FAIL"} ${k}`);
      for (const r of g.reasons) console.log(`  - ${r}`);
      if (g.unresolved_assertions.length) console.log(`  Assertion chưa giải quyết (không chặn): ${g.unresolved_assertions.join(", ")}`);
      console.log(`Report ${g.result.validation_report_id}: ${ok ? "PASS" : "FAIL"}${cmd === "publish" ? ` → version ${values.version} approved` : ""}`);
    });
    process.exit(ok ? 0 : 1);
  }
  case "diff":
    withStore(false, (s) => {
      const d = diffModels(versionModel(s, need("from")), versionModel(s, need("to")));
      if (values.json) { print(d); return; }
      for (const it of d.items) console.log(`  ${it.kind.padEnd(6)} ${"type" in it.ref ? `${it.ref.type}:${it.ref.id}` : `Rel:${it.ref.id}`}${it.changed_fields?.length ? `  [${it.changed_fields.join(", ")}]` : ""}`);
      const x = d.summary;
      console.log(`create ${x.create} / update ${x.update} / delete ${x.delete} / unchanged ${x.unchanged}`);
    });
    break;
  case "rollback":
    withStore(true, (s) => {
      const v = rollback(s, need("to"), actor(), now, need("rationale"));
      console.log(`Đã tạo version ${v.version} (draft) mang nội dung version ${values.to}. Cần submit, approve, publish lại.`);
    });
    break;
  case "exception-add":
    withStore(true, (s) => {
      const e = addException(s, readYaml(need("file")) as GovernanceException, actor(), now);
      console.log(`Exception ${e.id} (${e.rule_id}) → ${e.status}${e.expires_at ? `, hết hạn ${e.expires_at}` : ""}`);
    });
    break;
  case "exception-revoke":
    withStore(true, (s) => { const e = revokeException(s, need("id"), actor(), now, need("rationale")); console.log(`Exception ${e.id} → ${e.status}`); });
    break;
  case "adr-add":
    withStore(true, (s) => { const d = addDecision(s, readYaml(need("file")) as ArchitectureDecision, actor(), now); console.log(`ADR ${d.id} → ${d.status}`); });
    break;
  case "adr-set":
    withStore(true, (s) => {
      const d = setDecisionStatus(s, need("id"), oneOf("status", ["accepted", "rejected", "superseded"] as DecisionStatus[]), actor(), now, values.rationale);
      console.log(`ADR ${d.id} → ${d.status}`);
    });
    break;
  case "audit":
    withStore(false, (s) => {
      const recs = listAudit(s, actor(), now, { action: values.action, target_id: values.target });
      if (values.json) { print(recs); return; }
      for (const a of recs) console.log(`  ${a.occurred_at} ${a.actor_id}(${a.actor_kind}) ${a.action.padEnd(18)} ${a.target.kind}:${a.target.id}${a.rationale ? `  ${a.rationale}` : ""}`);
    });
    break;
  case "migrate": {
    const src = need("model"), out = need("out");
    if (resolve(src) === resolve(out)) fail("--out trùng file đầu vào. Ghi ra file mới.");
    const r = migrateV01(readYaml(src), { baseline: loadBaseline(values.baseline), now });
    if (values.json) print(r.report);
    else {
      console.log(`Migration ${r.report.from_schema_version} → ${r.report.to_schema_version}: ${r.report.migrated ? "OK" : "CÓ LỖI"}`);
      for (const c of r.changes) console.log(`  - ${c}`);
      for (const e of r.report.errors) console.log(`  ERROR ${e.rule_id.padEnd(12)} ${e.message}`);
    }
    if (r.report.migrated) { writeFileSync(out, exportModel(r.model)); console.log(`→ ${out} (lifecycle draft, cần review + phê duyệt như model mới)`); }
    process.exit(r.report.migrated ? 0 : 1);
  }
  default:
    fail(usage);
}
