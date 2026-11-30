#!/usr/bin/env -S npx tsx
// sa-trace: Cross-URD truy vết một mắt xích (artifact, fragment, assertion, change, ChangeSet, version, approval, id entity/relationship).
//   npm run trace -- --store <dir> --id <id> --actor <principal> [--actor-kind human|ai_workflow|system] [--json]
// Cần model.read; chi tiết nguồn chỉ hiện khi có source.read. Ghi audit trace.read vào store (chỉ thêm audit, không đổi gì khác).
// Exit: 0 thành công, 1 bị chặn (quyền, không tìm thấy), 2 sai tham số.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, saveStore, type ActorKind } from "./baseline-ops.ts";
import { loadTraceSources, trace, type TraceNode } from "./trace-ops.ts";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    store: { type: "string" }, id: { type: "string" }, actor: { type: "string" },
    "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});
const usage = "Cách dùng: npm run trace -- --store <dir> --id <id> --actor <principal> [--actor-kind human|ai_workflow|system] [--json]";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: "store" | "id" | "actor") => values[k] ?? fail(`Thiếu --${k}. ${usage}`);

const dir = need("store");
const kind = values["actor-kind"] as ActorKind;
if (!["human", "ai_workflow", "system"].includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}.`, 1);

const src = loadTraceSources(dir);
try {
  const r = trace(src, need("id"), { id: need("actor"), kind }, new Date());
  saveStore(dir, src.store);
  if (values.json) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  const line = (n: TraceNode) => `  ${n.kind.padEnd(28)} ${n.id}${n.status ? `  [${n.status}]` : ""}${n.withheld ? "  (ẩn chi tiết: cần source.read)" : n.label ? `  ${n.label}` : ""}`;
  console.log(`Truy vết ${r.root}`);
  console.log(`Phía trước (nguồn gốc): ${r.upstream.length}`);
  r.upstream.forEach((n) => console.log(line(n)));
  console.log(`Phía sau (đã dùng tới): ${r.downstream.length}`);
  r.downstream.forEach((n) => console.log(line(n)));
} catch (e) {
  if (e instanceof GovernanceError) {
    if (values.json) console.log(JSON.stringify({ error: e.code, message: e.message }, null, 2));
    else console.error(`[${e.code}] ${e.message}`);
    process.exit(1);
  }
  throw e;
}
