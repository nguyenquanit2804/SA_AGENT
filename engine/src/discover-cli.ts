#!/usr/bin/env -S npx tsx
// sa-discover <lệnh> … : URD-03 reverse engineering trên store của sa-baseline (URD-07) và evidence của sa-source (URD-02).
// Kết quả chỉ là candidate (ProposedModelChange + DiscoveryAssertion + DiscoveryIssue); không ghi model hay baseline.
// Run lưu ở <store>/discovery/<run id>.json, candidate ở <store>/discovery/candidates/<CAND-id>.json [đề xuất].
// Mọi lệnh cần --store <dir>; run cần --actor <principal id>, --actor-kind human|ai_workflow|system (mặc định human).
//   run          [--artifacts id,id] [--refs id,id] [--base-version N] [--run-id DR-…] [--no-llm] [--json]
//                                    FR-03.01..03.14. Cấu hình AI: env SA_LLM_* + <store>/llm-config.json (xem .env.example)
//   list         [--json]            các run, trạng thái, số change/assertion/issue
//   show         --run <id> [--json] chi tiết run: lỗi, cảnh báo, mục bị loại, việc cần người xử lý
//   empty-model  --id M-… --name … --out <file>   model rỗng v0.2 để tạo version đầu (sa-baseline version create)
// Sau run: npm run review -- open --store <dir> --package <store>/discovery/candidates/<CAND-id>.json
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái) hoặc run failed, 2 sai tham số.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { stringify } from "yaml";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind } from "./baseline-ops.ts";
import { emptyModel, listRuns, loadRun, nextRunId, runDiscovery, saveRun, type DiscoveryRun } from "./discovery-ops.ts";
import { loadEvidence } from "./evidence-ops.ts";
import { loadLlmConfig } from "./llm-config.ts";
import { createLlmClient } from "./llm-provider.ts";
import { loadBaseline } from "./load.ts";
import { candidateExists, loadCandidate, saveCandidate, type CandidatePackage } from "./review-ops.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, artifacts: { type: "string" }, refs: { type: "string" }, "base-version": { type: "string" },
    "run-id": { type: "string" }, "no-llm": { type: "boolean", default: false }, run: { type: "string" },
    id: { type: "string" }, name: { type: "string" }, out: { type: "string" },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run discover -- run|list|show|empty-model … (xem đầu file src/discover-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const list = (k: keyof typeof values) => (values[k] as string | undefined)?.split(",").map((x) => x.trim()).filter(Boolean);

function actor(): Actor {
  const kind = values["actor-kind"] as ActorKind;
  if (!["human", "ai_workflow", "system"].includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
  return { id: need("actor"), kind };
}
function storeDir() {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run baseline -- init trước.`, 1);
  return dir;
}
const pkgPath = (dir: string, id: string) => resolve(dir, "discovery", "candidates", `${id}.json`);
const line = (r: DiscoveryRun) =>
  `  ${r.id.padEnd(20)} ${r.status.padEnd(18)} v${r.base_model_version ?? "?"}  ${String(r.stats.proposed_changes).padStart(3)} change ${String(r.stats.assertions).padStart(3)} assertion ${String(r.stats.issues).padStart(3)} issue  ai=${r.reproducibility.ai_config.model}`;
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

switch (cmd) {
  case "run":
    guard(async () => {
      const dir = storeDir();
      const s = loadStore(dir);
      const es = loadEvidence(dir, s.project_id);
      const { config } = loadLlmConfig(dir, process.env);
      const llm = values["no-llm"] ? undefined : createLlmClient(config, process.env);
      if (!values["no-llm"] && config.provider !== "none" && !llm) console.error("Cảnh báo: có cấu hình AI nhưng không tạo được client (thiếu key?); chỉ chạy tất định.");
      // Candidate các run trước (FR-03.11): bản đã mở trong review được ưu tiên vì đầy đủ hơn.
      const previous: CandidatePackage[] = [];
      for (const r of listRuns(dir)) {
        if (!r.candidate_id) continue;
        if (candidateExists(dir, r.candidate_id)) previous.push(loadCandidate(dir, r.candidate_id));
        else if (existsSync(pkgPath(dir, r.candidate_id))) previous.push(JSON.parse(readFileSync(pkgPath(dir, r.candidate_id), "utf8")) as CandidatePackage);
      }
      const artifact_ids = list("artifacts"), refs = list("refs");
      const runId = values["run-id"] ?? nextRunId(dir);
      if (existsSync(resolve(dir, "discovery", `${runId}.json`))) fail(`Run ${runId} đã có; không ghi đè.`, 1);
      const res = await runDiscovery(s, es, actor(), {
        now: new Date(), baseline: loadBaseline(), config, ...(llm ? { llm } : {}), previous, run_id: runId,
        ...(values["base-version"] ? { base_version: values["base-version"] } : {}),
        scope: { all: !artifact_ids && !refs, ...(artifact_ids ? { artifact_ids } : {}), ...(refs ? { refs } : {}) },
        onProgress: (r) => { if (!values.json) console.error(`  … ${r.status} ${Math.round((r.progress ?? 0) * 100)}%`); },
      });
      saveRun(dir, res.run);
      mkdirSync(resolve(dir, "discovery", "candidates"), { recursive: true });
      writeFileSync(pkgPath(dir, res.candidate.id), JSON.stringify(res.candidate, null, 2) + "\n");
      // Đánh dấu superseded trên candidate cũ (gói file và bản review nếu đã mở).
      for (const sup of res.superseded) {
        const c = previous.find((p) => p.id === sup.candidate_id)!;
        if (candidateExists(dir, c.id)) saveCandidate(dir, c as Parameters<typeof saveCandidate>[1]);
        else writeFileSync(pkgPath(dir, c.id), JSON.stringify(c, null, 2) + "\n");
      }
      saveStore(dir, s);
      if (values.json) print(res);
      else {
        console.log(line(res.run));
        for (const e of res.run.errors) console.log(`  LỖI ${e}`);
        for (const w of res.run.warnings) console.log(`  CẢNH BÁO ${w}`);
        for (const x of res.run.rejected_items) console.log(`  LOẠI [${x.source}] ${x.item}: ${x.reason}`);
        for (const sup of res.superseded) console.log(`  THAY THẾ ${sup.change_ids.length} change của ${sup.candidate_id}`);
        for (const h of res.run.human_actions_required) console.log(`  CẦN XỬ LÝ ${h}`);
        console.log(`Candidate: ${pkgPath(dir, res.candidate.id)}`);
      }
      process.exit(res.run.status === "failed" ? 1 : 0);
    });
    break;
  case "list":
    guard(() => {
      const v = listRuns(storeDir());
      if (values.json) { print(v); return; }
      for (const r of v) console.log(line(r));
      console.log(`${v.length} run`);
    });
    break;
  case "show":
    guard(() => {
      const r = loadRun(storeDir(), need("run"));
      if (values.json) { print(r); return; }
      console.log(line(r));
      console.log(`  phạm vi: ${r.scope.all ? "toàn project" : [...(r.scope.artifact_ids ?? []), ...(r.scope.refs ?? [])].join(", ")}; ${r.input_fragment_ids.length} evidence`);
      console.log(`  schema ${r.reproducibility.schema_version}, rules ${r.reproducibility.rules_version}, catalogue ${r.reproducibility.catalogue_version}`);
      for (const e of r.errors) console.log(`  LỖI ${e}`);
      for (const w of r.warnings) console.log(`  CẢNH BÁO ${w}`);
      for (const x of r.rejected_items) console.log(`  LOẠI [${x.source}] ${x.item}: ${x.reason}`);
      for (const h of r.human_actions_required) console.log(`  CẦN XỬ LÝ ${h}`);
    });
    break;
  case "empty-model": {
    const out = need("out");
    if (existsSync(out)) fail(`${out} đã có; không ghi đè.`, 1);
    writeFileSync(out, stringify(emptyModel(need("id"), need("name"))));
    console.log(`Đã ghi ${out}`);
    break;
  }
  default:
    fail(usage);
}
