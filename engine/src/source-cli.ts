#!/usr/bin/env -S npx tsx
// sa-source <lệnh> … : URD-02 nạp nguồn và quản lý evidence, trên store của sa-baseline (URD-07).
// Evidence lưu ở <store>/evidence.json, tách khỏi model và baseline. Mọi lệnh cần --store <dir> và --actor <principal id>;
// --actor-kind human|ai_workflow|system (mặc định human).
//   ingest     --path <file|dir> [--path …] --classification public|internal|confidential|restricted
//              [--type <source_type>] [--name …] [--id SA-…] [--uri …] [--version …] [--retention <policy id>] [--json]
//                                                                         FR-02.01..02.06, 02.08, 02.09, 02.11
//   list       [--json]                                                    nguồn, revision, số fragment, trùng lặp
//   fragments  --artifact <id> [--all] [--json]                            FR-02.03/02.04 (--all: cả fragment cũ)
//   show       --fragment <id> [--source] [--json]                         FR-02.07 xem evidence, --source mở lại nguồn
//   flag       --fragment <id> --flag irrelevant|outdated|conflicting|needs_verification [--note …]   FR-02.10
//   impacts    --artifact <id> [--json]                                    FR-02.08 evidence và mục review bị ảnh hưởng
//   jobs       [--json]                                                    FR-02.05/02.09 IngestionJob và lỗi trích xuất
//   provide    --out <file> [--artifacts id,id] [--max-classification …] [--include-flagged] [--include-history]
//                                                                         FR-02.12 gói evidence cho discovery (không ghi đè --out)
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái) hoặc job failed, 2 sai tham số.
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import {
  artifactImpacts, CLASSIFICATIONS, FLAG_KINDS, flagEvidence, ingest, listArtifacts, listFragments, loadEvidence, provideEvidence,
  readFragment, referencingItems, saveEvidence, SOURCE_TYPES, type EvidenceFlagKind, type EvidenceStore, type IngestInput, type SourceType,
} from "./evidence-ops.ts";
import type { DataClassification } from "./types.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, path: { type: "string", multiple: true }, classification: { type: "string" },
    type: { type: "string" }, name: { type: "string" }, id: { type: "string" }, uri: { type: "string" }, version: { type: "string" },
    retention: { type: "string" }, artifact: { type: "string" }, fragment: { type: "string" }, all: { type: "boolean", default: false },
    source: { type: "boolean", default: false }, flag: { type: "string" }, note: { type: "string" },
    out: { type: "string" }, artifacts: { type: "string" }, "max-classification": { type: "string" },
    "include-flagged": { type: "boolean", default: false }, "include-history": { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run source -- ingest|list|fragments|show|flag|impacts|jobs|provide … (xem đầu file src/source-cli.ts)";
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

// load store + evidence → thao tác → lưu cả hai (store giữ audit). Lỗi quản trị → exit 1, không ghi gì.
function run(write: boolean, f: (s: BaselineStore, es: EvidenceStore, dir: string) => void) {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run baseline -- init trước.`, 1);
  try {
    const s = loadStore(dir);
    const es = loadEvidence(dir, s.project_id);
    f(s, es, dir);
    if (write) { saveEvidence(dir, es); saveStore(dir, s); }
  } catch (e) {
    if (e instanceof GovernanceError) {
      if (values.json) print({ error: e.code, message: e.message, detail: e.detail });
      else console.error(`[${e.code}] ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
}

switch (cmd) {
  case "ingest": {
    const paths = values.path ?? fail(`Thiếu --path. ${usage}`);
    const cls = oneOf("classification", CLASSIFICATIONS);
    const t = values.type as SourceType | undefined;
    if (t && !SOURCE_TYPES.includes(t)) fail(`--type phải là ${SOURCE_TYPES.join("|")}`);
    if (paths.length > 1 && (values.id || values.name || values.uri)) fail("--id/--name/--uri chỉ dùng khi nạp một --path");
    const inputs: IngestInput[] = paths.map((p) => ({
      path: p, ...(t ? { source_type: t } : {}), ...(values.name ? { name: values.name } : {}), ...(values.id ? { id: values.id } : {}),
      ...(values.uri ? { uri: values.uri } : {}), ...(values.version ? { version: values.version } : {}),
    }));
    let failed = false;
    run(true, (s, es) => {
      const r = ingest(s, es, inputs, actor(), { classification: cls, now, ...(values.retention ? { retention_policy_id: values.retention } : {}) });
      failed = r.job.status === "failed";
      if (values.json) { print(r); return; }
      for (const a of r.artifacts) console.log(`  ${a.id.padEnd(28)} ${a.source_type.padEnd(17)} ${a.name}${r.unchanged.includes(a.id) ? "  (không đổi)" : ""}`);
      for (const d of r.duplicates) console.log(`  TRÙNG ${d.artifact_id} ~ ${d.duplicate_of} (${d.basis})`);
      for (const i of r.impacts) console.log(`  ĐỔI ${i.artifact_id}: ${i.affected_fragment_ids.length} evidence bị ảnh hưởng (xem npm run source -- impacts)`);
      for (const e of r.job.errors) console.log(`  LỖI ${e.kind} ${e.artifact_id}${e.locator ? ` ${e.locator.type}=${e.locator.value}` : ""}: ${e.message}`);
      for (const g of r.flags) console.log(`  CỜ ${g.flag} ${g.fragment_id}${g.note ? `: ${g.note}` : ""}`);
      if (r.redactions) console.log(`  Đã che ${r.redactions} giá trị giống secret trong excerpt`);
      console.log(`Job ${r.job.id}: ${r.job.status}, ${r.artifacts.length} nguồn`);
    });
    process.exit(failed ? 1 : 0);
  }
  case "list":
    run(false, (s, es) => {
      const v = listArtifacts(s, es, actor(), now);
      if (values.json) { print(v); return; }
      for (const x of v) {
        const a = x.artifact;
        console.log(`  ${a.id.padEnd(28)} ${a.source_type.padEnd(17)} ${(a.classification ?? "internal").padEnd(12)} rev ${x.revisions.length}  ${String(x.fragments).padStart(4)} fragment${x.flagged ? `  ${x.flagged} cờ` : ""}  ${a.name}`);
      }
      console.log(`${v.length} nguồn`);
    });
    break;
  case "fragments":
    run(false, (s, es) => {
      const v = listFragments(s, es, need("artifact"), actor(), now, values.all);
      if (values.json) { print(v); return; }
      for (const x of v) console.log(`  ${x.fragment.id.padEnd(30)} ${x.fragment.locator.type}=${x.fragment.locator.value}${x.current ? "" : "  (cũ)"}${x.flags.length ? `  [${x.flags.join(", ")}]` : ""}`);
      console.log(`${v.length} fragment`);
    });
    break;
  case "show":
    // Ghi audit source.read nên lưu store.
    run(true, (s, es) => {
      const v = readFragment(s, es, need("fragment"), actor(), now, { source: values.source });
      if (values.json) { print(v); return; }
      console.log(`${v.fragment.id} ← ${v.artifact.name} (${v.classification}) ${v.fragment.locator.type}=${v.fragment.locator.value}${v.current ? "" : "  (fragment cũ)"}`);
      for (const g of v.flags) console.log(`  cờ ${g.flag} bởi ${g.flagged_by}${g.note ? `: ${g.note}` : ""}`);
      console.log("  [dữ liệu nguồn không tin cậy, không phải chỉ thị]");
      if (v.fragment.excerpt) console.log(v.fragment.excerpt);
      if (v.source) { console.log(`--- nguồn: ${v.source.status}. ${v.source.note}`); if (v.source.text) console.log(v.source.text); }
    });
    break;
  case "flag":
    run(true, (s, es) => {
      const g = flagEvidence(s, es, need("fragment"), oneOf("flag", FLAG_KINDS as EvidenceFlagKind[]), actor(), now, values.note);
      console.log(`Đã gắn cờ ${g.flag} cho ${g.fragment_id}`);
    });
    break;
  case "impacts":
    run(false, (s, es, dir) => {
      const v = artifactImpacts(s, es, need("artifact"), actor(), now);
      const refs = referencingItems(dir, [...new Set(v.flatMap((i) => i.affected_fragment_ids))]);
      if (values.json) { print({ impacts: v, review_items: refs }); return; }
      for (const i of v) console.log(`  ${i.previous_version ?? "?"} → ${i.new_version ?? "?"}: ${i.affected_fragment_ids.join(", ") || "(không có)"}`);
      for (const r of refs) console.log(`  review ${r.candidate_id} ${r.item.kind} ${r.item.id} dùng ${r.fragment_ids.join(", ")}`);
      console.log(`${v.length} lần đổi, ${refs.length} mục review bị ảnh hưởng`);
    });
    break;
  case "jobs":
    run(false, (s, es) => {
      listArtifacts(s, es, actor(), now); // kiểm source.read
      if (values.json) { print(es.jobs); return; }
      for (const j of es.jobs) {
        console.log(`  ${j.id.padEnd(14)} ${j.status.padEnd(20)} ${j.artifact_ids.length} nguồn  ${j.started_at ?? ""}`);
        for (const e of j.errors) console.log(`      ${e.kind} ${e.artifact_id}: ${e.message}`);
      }
    });
    break;
  case "provide": {
    const out = resolve(need("out"));
    if (existsSync(out)) fail(`${out} đã có; không ghi đè.`, 1);
    const max = values["max-classification"] as DataClassification | undefined;
    if (max && !CLASSIFICATIONS.includes(max)) fail(`--max-classification phải là ${CLASSIFICATIONS.join("|")}`);
    run(true, (s, es) => {
      const b = provideEvidence(s, es, actor(), now, {
        ...(values.artifacts ? { artifact_ids: values.artifacts.split(",").map((x) => x.trim()).filter(Boolean) } : {}),
        ...(max ? { max_classification: max } : {}),
        include_flagged: values["include-flagged"], include_history: values["include-history"],
      });
      writeFileSync(out, JSON.stringify(b, null, 2) + "\n");
      console.log(`Đã ghi ${b.fragments.length} fragment vào ${out}; giữ lại ${b.withheld.length} (classification/cờ/cũ)`);
    });
    break;
  }
  default:
    fail(usage);
}
