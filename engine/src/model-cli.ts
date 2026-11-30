#!/usr/bin/env -S npx tsx
// sa-model <lệnh> … : phần còn lại của URD-04.
//   diff      --from <file> --to <file> [--json]                          FR-04.14 so sánh hai model
//   impact    --model <file> --changes <file> [--profile …] [--json]      FR-04.11 xem tác động trước khi áp dụng
//   apply     --model <file> --changes <file> --out <file>                FR-04.05 áp dụng ChangeSet ra file mới
//   import    --model <file> [--json]                                     FR-04.13 kiểm schema version + field không hỗ trợ
//   export    --model <file> [--format yaml|json] [--out <file>]          FR-04.13 xuất tất định
//   find      --model <file> [--id|--name|--type|--domain|--status] [--offset N] [--limit N]   FR-04.03
//   neighbors --model <file> --id <entity id>                             FR-04.04 quan hệ vào/ra
// File changes: một ChangeSet (có key `changes`) hoặc một danh sách ArchitectureChange.
// Không bao giờ ghi đè file model đầu vào (URD-04 §4).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadBaseline, readYaml } from "./load.ts";
import {
  analyzeImpact, applyChanges, diffModels, exportModel, findEntities, importModel, neighborhood,
  type ArchitectureChange, type ChangeSet, type DiffRef,
} from "./model-ops.ts";
import { buildCtx, COLLECTIONS } from "./rules.ts";
import type { ArchitectureModel, EntityType, LifecycleProfile } from "./types.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    model: { type: "string" }, from: { type: "string" }, to: { type: "string" },
    changes: { type: "string" }, out: { type: "string" }, profile: { type: "string" },
    format: { type: "string", default: "yaml" }, baseline: { type: "string" },
    id: { type: "string" }, name: { type: "string" }, type: { type: "string" },
    domain: { type: "string" }, status: { type: "string" },
    offset: { type: "string" }, limit: { type: "string" },
    json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: sa-model diff|impact|apply|import|export|find|neighbors … (xem đầu file src/model-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const model = (p: string) => readYaml(p) as ArchitectureModel;
const show = (r: DiffRef) => ("type" in r ? `${r.type}:${r.id}` : `Rel:${r.id}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));

function loadChanges(p: string): { changes: ArchitectureChange[]; set?: ChangeSet } {
  const d = readYaml(p) as ChangeSet | ArchitectureChange[];
  if (Array.isArray(d)) return { changes: d };
  if (Array.isArray(d?.changes)) return { changes: d.changes, set: d };
  return fail(`${p}: cần ChangeSet (key changes) hoặc danh sách ArchitectureChange`);
}

const baseline = () => loadBaseline(values.baseline);

switch (cmd) {
  case "diff": {
    const d = diffModels(model(need("from")), model(need("to")));
    if (values.json) { print(d); break; }
    for (const it of d.items) console.log(`  ${it.kind.padEnd(6)} ${show(it.ref)}${it.changed_fields?.length ? `  [${it.changed_fields.join(", ")}]` : ""}`);
    const s = d.summary;
    console.log(`create ${s.create} / update ${s.update} / delete ${s.delete} / unchanged ${s.unchanged}`);
    break;
  }
  case "impact": {
    const m = model(need("model"));
    const { changes } = loadChanges(need("changes"));
    const r = analyzeImpact(m, changes, { baseline: baseline(), profile: values.profile as LifecycleProfile | undefined });
    if (values.json) { print({ impact: r.impact, diff: r.diff, problems: r.apply.problems }); break; }
    if (r.apply.problems.length) {
      console.log("Không áp dụng được ChangeSet:");
      for (const p of r.apply.problems) console.log(`  ${p.kind.padEnd(9)} ${p.change_id}: ${p.message}`);
      process.exit(1);
    }
    const i = r.impact;
    console.log(`Change: ${i.change_refs.join(", ")}`);
    console.log(`Entity bị ảnh hưởng (${i.affected_entities.length}): ${i.affected_entities.map(show).join(", ")}`);
    console.log(`Relationship bị ảnh hưởng (${i.affected_relationships.length}): ${i.affected_relationships.map((x) => x.catalogue_id ? `${x.id}(${x.catalogue_id})` : x.id).join(", ")}`);
    console.log(`View sẽ outdated (${i.affected_views.length}): ${i.affected_views.join(", ")}`);
    console.log(`Finding mới (${i.new_findings.length}):`);
    for (const f of i.new_findings) console.log(`  ${f.severity.padEnd(7)} ${f.rule_id.padEnd(13)} ${f.message}`);
    console.log(`Finding được giải (${i.resolved_findings.length}): ${i.resolved_findings.join(", ")}`);
    console.log(`Validation: ${r.before_passed ? "PASS" : "FAIL"} → ${r.after_passed ? "PASS" : "FAIL"}`);
    break;
  }
  case "apply": {
    const src = need("model"), out = need("out");
    if (resolve(src) === resolve(out)) fail("--out trùng file model đầu vào. Ghi ra file mới; không sửa trực tiếp model gốc.");
    const m = model(src);
    const { changes, set } = loadChanges(need("changes"));
    if (set && set.status !== "approved") console.error(`Cảnh báo: ChangeSet ${set.id} đang ${set.status}, chưa approved. Kết quả chỉ là candidate.`);
    const r = applyChanges(m, changes);
    if (r.problems.length) {
      for (const p of r.problems) console.error(`  ${p.kind.padEnd(9)} ${p.change_id}: ${p.message}`);
      fail(`Không áp dụng (${r.problems.length} lỗi). Model không đổi.`, 1);
    }
    writeFileSync(out, exportModel(r.model, out.endsWith(".json") ? "json" : "yaml"));
    console.log(`Đã áp dụng ${r.applied.length} change → ${out}`);
    break;
  }
  case "import": {
    const r = importModel(readYaml(need("model")), { baseline: baseline() });
    if (values.json) { print(r); process.exit(r.accepted ? 0 : 1); }
    console.log(`Schema version ${r.schema_version} → ${r.accepted ? "ACCEPTED" : "REJECTED"}`);
    if (r.unsupported_fields.length) console.log(`Field không hỗ trợ:\n${r.unsupported_fields.map((x) => `  ${x}`).join("\n")}`);
    for (const f of r.findings.filter((x) => x.severity === "ERROR")) console.log(`  ERROR   ${f.rule_id.padEnd(13)} ${f.message}`);
    process.exit(r.accepted ? 0 : 1);
  }
  case "export": {
    const fmt = values.format === "json" ? "json" : "yaml";
    let text: string;
    try { text = exportModel(model(need("model")), fmt); } catch (e) { fail((e as Error).message, 1); }
    if (values.out) { writeFileSync(values.out, text!); console.log(`Đã xuất → ${values.out}`); } else process.stdout.write(text!);
    break;
  }
  case "find": {
    const t = values.type as EntityType | undefined;
    if (t && !Object.values(COLLECTIONS).includes(t)) fail(`--type không hợp lệ: ${t}. Chọn: ${Object.values(COLLECTIONS).join(", ")}`);
    const r = findEntities(buildCtx(model(need("model")), baseline().catalogue), {
      id: values.id, name: values.name, type: t, domain: values.domain, status: values.status,
      offset: values.offset ? Number(values.offset) : undefined, limit: values.limit ? Number(values.limit) : undefined,
    });
    if (values.json) { print(r); break; }
    for (const h of r.items) console.log(`  ${h.type.padEnd(20)} ${h.id.padEnd(22)} ${h.name ?? ""}${h.status ? `  (${h.status})` : ""}`);
    console.log(`${r.offset + 1}–${r.offset + r.items.length} / ${r.total}`);
    break;
  }
  case "neighbors": {
    const id = need("id");
    const n = neighborhood(buildCtx(model(need("model")), baseline().catalogue), id) ?? fail(`Không có entity ${id}`, 1);
    if (values.json) { print(n); break; }
    console.log(`${show(n.entity)}`);
    console.log(`  Vào (${n.incoming.length}):`);
    for (const r of n.incoming) console.log(`    ${r.id.padEnd(12)} ${show(r.source)} -${r.type}->`);
    console.log(`  Ra (${n.outgoing.length}):`);
    for (const r of n.outgoing) console.log(`    ${r.id.padEnd(12)} -${r.type}-> ${show(r.target)}`);
    break;
  }
  default:
    fail(usage);
}
