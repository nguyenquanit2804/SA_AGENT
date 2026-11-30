#!/usr/bin/env -S npx tsx
// sa-context <lệnh> … : URD-09 khám phá bối cảnh kiến trúc → ArchitectureContextPackage, trên store của sa-baseline.
// Package lưu ở <store>/context/<id>.json [đề xuất]; audit ghi vào store.json chính.
// Mọi lệnh cần --store <dir>, --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
// --source <dir> (lặp được): store của project khác để tìm context; project actor không có model.read bị bỏ qua, không báo (BR1).
//   search   --text … [--type <EntityType|relationship type|view>] [--project …] [--json]                FR-09.02
//   build    --set REQSET-… [--id CTX-…] [--req a,b] [--domain-scope a,b] [--use-case a,b] [--system a,b]
//            [--constraints <file.json>] [--json]                                                      FR-09.01, 09.03..09.09, 09.11
//   list     [--json]
//   show     --id CTX-… [--json]                                                                       FR-09.08, 09.09
//   review   --id CTX-… --items CI-001,CI-002 --to accepted|rejected|needs_clarification [--note …]    FR-09.10 (human, change.review)
//   add      --id CTX-… --project … --ref <EntityType>/<id> | --rel REL-… [--req a,b]                  FR-09.10 (human)
//   confirm  --id CTX-…                                                                                FR-09.10 (human)
//   check    --id CTX-… [--json]   phát hiện stale, đánh dấu stale nếu cần                             FR-09.12
//   rerun    --id CTX-… [--new-id CTX-…] [--json]   dựng package mới, giữ item tay + quyết định reject  FR-09.12
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, tham chiếu), 2 sai tham số.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import { loadBaseline } from "./load.ts";
import { loadSet } from "./requirement-ops.ts";
import {
  addContextItem, buildContext, confirmContext, contextExists, contextStaleness, listContexts, loadContext, markContextStale,
  nextContextId, reviewContextItems, saveContext, searchContext, type ArchitectureContextPackage, type ConfiguredConstraint,
} from "./context-ops.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, source: { type: "string", multiple: true }, set: { type: "string" }, id: { type: "string" },
    "new-id": { type: "string" }, text: { type: "string" }, type: { type: "string" }, project: { type: "string" },
    req: { type: "string" }, "domain-scope": { type: "string" }, "use-case": { type: "string" }, system: { type: "string" },
    constraints: { type: "string" }, items: { type: "string" }, to: { type: "string" }, note: { type: "string" },
    ref: { type: "string" }, rel: { type: "string" },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run context -- search|build|list|show|review|add|confirm|check|rerun … (xem đầu file src/context-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const ids = (x?: string) => (x ?? "").split(",").map((t) => t.trim()).filter(Boolean);
const now = new Date();

function actor(): Actor {
  const kind = values["actor-kind"] as ActorKind;
  if (!["human", "ai_workflow", "system"].includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
  return { id: need("actor"), kind };
}
function storeDir() {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run project -- create trước.`, 1);
  return dir;
}
// Store nguồn chỉ đọc; không bao giờ ghi lại (BR5).
function sources(): BaselineStore[] {
  return (values.source ?? []).map((d) => {
    if (!existsSync(resolve(d, "store.json"))) fail(`--source ${d} không có store.json.`);
    return loadStore(d);
  });
}
function guard(f: () => void | Promise<void>) {
  const onErr = (e: unknown) => {
    if (e instanceof GovernanceError) {
      if (values.json) print({ error: e.code, message: e.message, detail: e.detail });
      else console.error(`[${e.code}] ${e.message}`);
      process.exit(1);
    }
    throw e;
  };
  try { const p = f(); if (p) p.catch(onErr); } catch (e) { onErr(e); }
}
function summary(p: ArchitectureContextPackage) {
  console.log(`${p.id} [${p.status}] ${p.requirement_set.id} v${p.requirement_set.version}; nguồn: ${p.sources.map((x) => `${x.project_id}@${x.baseline_version}`).join(", ")}`);
  console.log(`  scope: req=${p.scope.requirement_ids.join(",") || "-"} domain=${p.scope.domains.join(",") || "-"} uc=${p.scope.use_cases.join(",") || "-"} system=${p.scope.systems.join(",") || "-"}`);
  for (const i of p.items) console.log(`  ${i.id} ${i.kind.padEnd(12)} ${i.match.padEnd(10)} ${i.status.padEnd(19)} ${i.source_project_id}/${i.ref.id}${i.reusable ? " (reusable)" : ""}${i.overlap_with?.length ? ` trùng ${i.overlap_with.join(",")}` : ""}  ${i.name}  [${i.requirement_ids.join(",")}]`);
  for (const c of p.constraints) console.log(`  ${c.id} ${c.kind.padEnd(10)} ${c.mandatory ? "bắt buộc" : "gợi ý   "} ${c.text}`);
  for (const g of p.gaps) console.log(`  ${g.id} ${g.kind.padEnd(19)} ${g.description}`);
  console.log(`  ${p.impacted.length} element chịu tác động.`);
  for (const l of p.limitations) console.log(`  hạn chế: ${l}`);
  if (p.stale_reasons?.length) console.log(`  stale: ${p.stale_reasons.join("; ")}`);
}
function readConstraints(path?: string): ConfiguredConstraint[] | undefined {
  if (!path) return undefined;
  if (!existsSync(path)) fail(`Không có file ${path}.`);
  try {
    const x = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(x)) fail("--constraints phải là mảng JSON { id, text, mandatory, kind? }.");
    return x as ConfiguredConstraint[];
  } catch (e) { return fail(`--constraints không đọc được: ${(e as Error).message}`); }
}
// load store + package → thao tác → lưu package và store chính.
function mutate(f: (s: BaselineStore, p: ArchitectureContextPackage) => ArchitectureContextPackage, msg: (p: ArchitectureContextPackage) => string) {
  const dir = storeDir();
  const id = need("id");
  guard(() => {
    const s = loadStore(dir);
    const out = f(s, loadContext(dir, id));
    saveContext(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}

switch (cmd) {
  case "search": {
    const dir = storeDir();
    if (!values.text && !values.type) fail(`Cần --text hoặc --type. ${usage}`);
    guard(() => {
      const s = loadStore(dir);
      const catalogue = loadBaseline().catalogue;
      const hits = searchContext([s, ...sources()], actor(), now, { text: values.text, type: values.type, project: values.project, catalogue });
      if (values.json) return print(hits);
      console.log(`${hits.length} kết quả.`);
      for (const h of hits.slice(0, 50)) console.log(`  ${String(h.score).padStart(3)} ${h.project_id.padEnd(10)} ${h.kind.padEnd(12)} ${h.type.padEnd(18)} ${h.id.padEnd(20)} ${h.name}`);
    });
    break;
  }
  case "build": {
    const dir = storeDir();
    const setId = need("set");
    const cons = readConstraints(values.constraints);
    guard(() => {
      const s = loadStore(dir);
      const id = values.id ?? nextContextId(dir);
      if (contextExists(dir, id)) throw new GovernanceError("conflict", `Context package ${id} đã có; dùng rerun hoặc --id khác.`);
      const pkg = buildContext(s, {
        id, set: loadSet(dir, setId), sources: sources(), constraints: cons,
        scope: { requirement_ids: ids(values.req), domains: ids(values["domain-scope"]), use_cases: ids(values["use-case"]), systems: ids(values.system) },
      }, actor(), now);
      saveContext(dir, pkg);
      saveStore(dir, s);
      if (values.json) return print(pkg);
      console.log(`Đã dựng ${pkg.id} (draft): ${pkg.items.length} item, ${pkg.constraints.length} constraint, ${pkg.gaps.length} gap. Item ở trạng thái proposed, cần SA review.`);
    });
    break;
  }
  case "list": {
    const dir = storeDir();
    guard(() => {
      const ps = listContexts(dir).map((i) => loadContext(dir, i));
      if (values.json) return print(ps.map((p) => ({ id: p.id, status: p.status, requirement_set: p.requirement_set, items: p.items.length })));
      if (!ps.length) console.log("Chưa có context package.");
      for (const p of ps) console.log(`  ${p.id.padEnd(10)} ${p.status.padEnd(9)} ${p.requirement_set.id} v${p.requirement_set.version}  ${p.items.length} item`);
    });
    break;
  }
  case "show": {
    const dir = storeDir();
    guard(() => {
      const p = loadContext(dir, need("id"));
      if (values.json) return print(p);
      summary(p);
    });
    break;
  }
  case "review": {
    const to = need("to") as "accepted" | "rejected" | "needs_clarification";
    if (!["accepted", "rejected", "needs_clarification"].includes(to)) fail("--to phải là accepted, rejected hoặc needs_clarification");
    const list = ids(need("items"));
    mutate((s, p) => reviewContextItems(s, p, list, to, actor(), now, values.note), () => `Đã đặt ${list.join(", ")} → ${to}.`);
    break;
  }
  case "add": {
    const project = need("project");
    let ref: { type: string; id: string } | { id: string };
    if (values.rel) ref = { id: values.rel };
    else {
      const [type, eid] = need("ref").split("/");
      if (!type || !eid) fail("--ref phải dạng <EntityType>/<id>, ví dụ Service/SVC-FILE");
      ref = { type, id: eid };
    }
    const src = sources();
    mutate((s, p) => addContextItem(s, p, src, { project_id: project, ref: ref as never, requirement_ids: ids(values.req) }, actor(), now),
      (o) => `Đã thêm ${o.items[o.items.length - 1].id} (manual, accepted).`);
    break;
  }
  case "confirm":
    mutate((s, p) => confirmContext(s, p, actor(), now), (o) => `${o.id} → confirmed.`);
    break;
  case "check": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const p = loadContext(dir, need("id"));
      const reasons = contextStaleness(p, loadSet(dir, p.requirement_set.id), [s, ...sources()]);
      const out = markContextStale(s, p, reasons, actor(), now);
      if (out !== p) { saveContext(dir, out); saveStore(dir, s); }
      if (values.json) return print({ id: p.id, status: out.status, reasons });
      console.log(reasons.length ? `${p.id} stale: ${reasons.join("; ")}. Chạy rerun để dựng package mới.` : `${p.id} còn khớp requirement và baseline.`);
    });
    break;
  }
  case "rerun": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const prev = loadContext(dir, need("id"));
      const id = values["new-id"] ?? nextContextId(dir);
      if (contextExists(dir, id)) throw new GovernanceError("conflict", `Context package ${id} đã có.`);
      const pkg = buildContext(s, {
        id, set: loadSet(dir, prev.requirement_set.id), sources: sources(), previous: prev,
        scope: { ...prev.scope, requirement_ids: prev.scope.domains.length ? [] : prev.scope.requirement_ids },
      }, actor(), now);
      saveContext(dir, pkg);
      saveStore(dir, s);
      if (values.json) return print(pkg);
      console.log(`Đã chạy lại ${prev.id} → ${pkg.id} (draft): ${pkg.items.length} item, giữ item tay và quyết định reject của ${prev.id}.`);
    });
    break;
  }
  default:
    fail(usage);
}
