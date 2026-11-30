#!/usr/bin/env -S npx tsx
// sa-review <lệnh> … : URD-06 review candidate do AI đề xuất, trên store của sa-baseline (URD-07).
// Candidate lưu ở <store>/reviews/<id>.json. Mọi lệnh cần --store <dir> và --actor <principal id>;
// --actor-kind human|ai_workflow|system (mặc định human). Lệnh thao tác candidate cần --candidate <id> (trừ open).
//   open       --package <file> --actor <id>                                       nạp CandidatePackage (YAML/JSON) vào review
//   items      --candidate <id> [--group entities|relationships|data|flows|interfaces|topology] [--status …] [--json]   FR-06.01/06.08
//   diff       --candidate <id> [--json]                                           FR-06.02 candidate vs base version
//   evidence   --candidate <id> --item <id> [--json]                               FR-06.03/06.04
//   decide     --candidate <id> --item <id> --decision accept|reject|request_changes [--rationale …]   FR-06.05
//   comment    --candidate <id> --item <id> --item-kind assertion|proposed_change|finding|change_set --text … [--kind comment|question]   FR-06.09
//   edit       --candidate <id> --item <id> --file <patch> [--note …]              FR-06.06 patch = { after?, before?, rationale? }
//   add        --candidate <id> --file <change>                                    FR-06.06 thêm ArchitectureChange tự viết
//   validate   --candidate <id> [--profile draft|review|approved] [--json]         FR-06.07
//   open-items --candidate <id> [--json]                                           FR-06.10
//   changeset  --candidate <id> --id <cs id> --changes <id,id,…> [--update]        FR-06.11 tạo/cập nhật ChangeSet nháp
//   ready      --candidate <id> --change-set <cs id> [--acknowledge] [--json]      FR-06.13 gửi ChangeSet sang URD-07 (in_review)
//   request-discovery --candidate <id> --reason … [--refs Type:ID,Rel:ID,…]        FR-06.13
//   show       --candidate <id> [--json]                                           trạng thái candidate, quyết định, ChangeSet
//   serve      [--port 4317] [--render svg]                                        giao diện web local (127.0.0.1); không cần --actor
// Audit (FR-06.12) đọc bằng sa-baseline audit. Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, mục mở), 2 sai tham số.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore, type ReviewDecision } from "./baseline-ops.ts";
import { loadBaseline, readYaml } from "./load.ts";
import { countBySeverity } from "./report.ts";
import type { ArchitectureChange } from "./model-ops.ts";
import {
  addChange, candidateDiff, candidateExists, changeStatus, comment, createChangeSet, decide, editChange, listItems, loadCandidate,
  markReady, openCandidate, openEvidence, openItems, requestDiscovery, revalidate, REVIEW_GROUPS, saveCandidate, updateChangeSet,
  type CandidatePackage, type ReviewCandidate, type ReviewComment, type ReviewGroup, type ReviewValidateOptions,
} from "./review-ops.ts";
import { startServer } from "./review-server.ts";
import type { LifecycleProfile } from "./types.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, candidate: { type: "string" }, package: { type: "string" }, file: { type: "string" },
    item: { type: "string" }, "item-kind": { type: "string" }, kind: { type: "string", default: "comment" },
    decision: { type: "string" }, rationale: { type: "string" }, text: { type: "string" }, note: { type: "string" },
    group: { type: "string" }, status: { type: "string" }, profile: { type: "string" },
    id: { type: "string" }, changes: { type: "string" }, update: { type: "boolean", default: false },
    "change-set": { type: "string" }, acknowledge: { type: "boolean", default: false },
    reason: { type: "string" }, refs: { type: "string" },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, baseline: { type: "string" },
    json: { type: "boolean", default: false }, port: { type: "string", default: "4317" }, render: { type: "string" },
  },
});

const usage = "Cách dùng: npm run review -- open|items|diff|evidence|decide|comment|edit|add|validate|open-items|changeset|ready|request-discovery|show|serve … (xem đầu file src/review-cli.ts)";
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
function vopts(): ReviewValidateOptions {
  const p = values.profile as LifecycleProfile | undefined;
  if (p && !["draft", "review", "approved"].includes(p)) fail("--profile phải là draft|review|approved");
  return { baseline: loadBaseline(values.baseline), now, ...(p ? { profile: p } : {}) };
}
const ids = (k: keyof typeof values) => need(k).split(",").map((x) => x.trim()).filter(Boolean);
function parseRef(x: string): ArchitectureChange["target"] {
  const [t, id] = x.split(":");
  if (!t || !id) fail(`Ref không hợp lệ: ${x} (dạng Type:ID hoặc Rel:ID)`);
  return t === "Rel" ? { id } : ({ type: t, id } as ArchitectureChange["target"]);
}
const refText = (t: ArchitectureChange["target"]) => ("type" in t ? `${t.type}:${t.id}` : `Rel:${t.id}`);

// load store + candidate → thao tác → lưu cả hai. Lỗi quản trị → exit 1, không ghi gì.
function run(write: boolean, f: (s: BaselineStore, c: ReviewCandidate) => void, opts: { candidate?: boolean } = {}) {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run baseline -- init trước.`, 1);
  const s = loadStore(dir);
  let c: ReviewCandidate = undefined as never;
  try {
    if (opts.candidate !== false) c = loadCandidate(dir, need("candidate"));
    f(s, c);
    if (write) { saveStore(dir, s); if (c) saveCandidate(dir, c); }
  } catch (e) {
    if (e instanceof GovernanceError) {
      if (values.json) print({ error: e.code, message: e.message, detail: e.detail });
      else {
        console.error(`[${e.code}] ${e.message}`);
        if (Array.isArray(e.detail)) for (const d of e.detail) console.error(`  - ${typeof d === "string" ? d : (d as { message?: string }).message ?? JSON.stringify(d)}`);
      }
      process.exit(1);
    }
    throw e;
  }
}

switch (cmd) {
  case "open": {
    const dir = need("store");
    const pkg = readYaml(need("package")) as CandidatePackage;
    if (!pkg?.id) fail(`${values.package}: thiếu id của candidate`);
    if (existsSync(resolve(dir, "store.json")) && candidateExists(dir, pkg.id)) fail(`Candidate ${pkg.id} đã có; không ghi đè.`, 1);
    run(true, (s) => {
      const c = openCandidate(s, pkg, actor(), now);
      saveCandidate(dir, c);
      console.log(`Đã mở candidate ${c.id} trên version ${c.base_version}: ${c.proposed_changes.length} change, ${c.assertions.length} assertion, ${c.fragments?.length ?? 0} evidence`);
    }, { candidate: false });
    break;
  }
  case "items":
    run(false, (s, c) => {
      const g = values.group as ReviewGroup | undefined;
      if (g && !REVIEW_GROUPS.includes(g)) fail(`--group phải là ${REVIEW_GROUPS.join("|")}`);
      const v = listItems(s, c, actor(), now, { ...(g ? { group: g } : {}), ...(values.status ? { status: values.status as never } : {}) });
      if (values.json) { print(v); return; }
      for (const x of v) {
        const a = x.assertions.map((y) => `${y.assessment}${y.confidence !== undefined ? ` ${y.confidence}` : ""}`).join("; ");
        console.log(`  ${x.change.id.padEnd(12)} ${x.status.padEnd(10)} ${x.group.padEnd(13)} ${x.change.operation.padEnd(6)} ${refText(x.change.target)}${a ? `  [${a}]` : ""}${x.edited ? "  (đã sửa)" : ""}`);
      }
      console.log(`${v.length} mục`);
    });
    break;
  case "diff":
    run(false, (s, c) => {
      const d = candidateDiff(s, c, actor(), now);
      if (values.json) { print(d); return; }
      for (const it of d.items) console.log(`  ${it.kind.padEnd(6)} ${"type" in it.ref ? `${it.ref.type}:${it.ref.id}` : `Rel:${it.ref.id}`}${it.changed_fields?.length ? `  [${it.changed_fields.join(", ")}]` : ""}`);
      const x = d.summary;
      console.log(`create ${x.create} / update ${x.update} / delete ${x.delete} / unchanged ${x.unchanged}`);
    });
    break;
  case "evidence":
    // Ghi audit evidence.open nên lưu store.
    run(true, (s, c) => {
      const e = openEvidence(s, c, need("item"), actor(), now);
      if (values.json) { print(e); return; }
      console.log(`${e.item.kind} ${e.item.id}: assessment ${e.assessment ?? "-"}, confidence ${e.confidence ?? "-"} (chỉ tham khảo, không thay bằng chứng)`);
      if (e.rationale) console.log(`  rationale: ${e.rationale}`);
      for (const f of e.fragments) console.log(`  ${f.id} ← ${f.artifact?.name ?? f.artifact_id} ${f.locator.type}=${f.locator.value}${f.excerpt ? `\n      "${f.excerpt}"` : ""}`);
      if (e.missing_evidence_ids.length) console.log(`  Không mở được: ${e.missing_evidence_ids.join(", ")}`);
      for (const i of e.conflicts) console.log(`  MÂU THUẪN ${i.id}: ${i.description}`);
    });
    break;
  case "decide":
    run(true, (s, c) => {
      const id = need("item");
      const kind = c.assertions.some((a) => a.id === id) ? "assertion" : "proposed_change";
      const d = decide(s, c, { kind, id }, oneOf("decision", ["accept", "reject", "request_changes"] as ReviewDecision[]), actor(), now, values.rationale);
      console.log(`${d.id}: ${d.decision} ${kind} ${id}${kind === "proposed_change" ? ` → ${changeStatus(s, c, id)}` : ` → ${c.assertions.find((a) => a.id === id)!.status}`}`);
    });
    break;
  case "comment":
    run(true, (s, c) => {
      const ik = oneOf("item-kind", ["assertion", "proposed_change", "finding", "change_set"] as const);
      const m = comment(s, c, { kind: ik, id: need("item") }, oneOf("kind", ["comment", "question"] as ReviewComment["kind"][]), need("text"), actor(), now);
      console.log(`${m.id}: ${m.kind} trên ${ik} ${m.item.id}`);
    });
    break;
  case "edit":
    run(true, (s, c) => {
      const patch = readYaml(need("file")) as { after?: unknown; before?: unknown; rationale?: string };
      if (!patch || typeof patch !== "object") fail(`${values.file}: cần object { after?, before?, rationale? }`);
      const e = editChange(s, c, need("item"), patch, actor(), now, values.note);
      console.log(`${e.id}: đã sửa ${e.change_id} → in_review, cần quyết định lại và chạy lại validation`);
    });
    break;
  case "add":
    run(true, (s, c) => {
      const p = addChange(s, c, readYaml(need("file")) as ArchitectureChange, actor(), now);
      console.log(`Đã thêm ${p.id} (${p.operation} ${refText(p.target)}) → ${p.status}`);
    });
    break;
  case "validate": {
    let ok = true;
    run(true, (s, c) => {
      const v = revalidate(s, c, actor(), vopts());
      ok = countBySeverity(v.report).ERROR === 0;
      if (values.json) { print(v.report); return; }
      for (const f of v.report.findings) console.log(`  ${f.severity.padEnd(7)} ${f.rule_id.padEnd(12)} ${f.message}${f.exception_id ? `  (exception ${f.exception_id})` : ""}`);
      const x = countBySeverity(v.report);
      console.log(`Report ${v.report.id} (${v.report.profile}): ${x.ERROR} ERROR / ${x.WARNING} WARNING / ${x.INFO} INFO`);
    });
    process.exit(ok ? 0 : 1);
  }
  case "open-items":
    run(false, (s, c) => {
      const o = openItems(s, c);
      if (values.json) { print(o); return; }
      for (const x of o) console.log(`  ${x.kind.padEnd(19)} ${(x.severity ?? "").padEnd(7)} ${(x.ref ?? "").padEnd(12)} ${x.message}`);
      console.log(`${o.length} mục chưa xử lý`);
    });
    break;
  case "changeset":
    run(true, (s, c) => {
      const f = values.update ? updateChangeSet : createChangeSet;
      const d = f(s, c, need("id"), ids("changes"), actor(), vopts());
      const x = countBySeverity(d.validation.report);
      console.log(`ChangeSet ${d.change_set.id} (${d.change_set.status}): ${d.change_set.changes.length} change; validation ${x.ERROR} ERROR / ${x.WARNING} WARNING`);
    });
    break;
  case "ready":
    run(true, (s, c) => {
      const r = markReady(s, c, need("change-set"), actor(), { ...vopts(), acknowledge: values.acknowledge });
      if (values.json) { print({ change_set: r.change_set, version: r.version, open_items: r.open_items }); return; }
      console.log(`ChangeSet ${r.change_set.id} → ${r.change_set.status}; version ${r.version.version} (${r.version.status}). Candidate ${c.id} → ${c.status}`);
      if (r.open_items.length) console.log(`  ${r.open_items.length} mục mở đã xác nhận khi gửi`);
      console.log("Bước tiếp theo thuộc URD-07: npm run baseline -- review / approve / publish.");
    });
    break;
  case "request-discovery":
    run(true, (s, c) => {
      const refs = values.refs ? ids("refs").map(parseRef) : [];
      const r = requestDiscovery(s, c, need("reason"), refs, actor(), now);
      console.log(`${r.id}: candidate ${c.id} → ${c.status}`);
    });
    break;
  case "show":
    run(false, (s, c) => {
      if (values.json) { print(c); return; }
      console.log(`Candidate ${c.id} (${c.status}) trên version ${c.base_version}, tạo bởi ${c.created_by} lúc ${c.created_at}`);
      const counts: Record<string, number> = {};
      for (const p of c.proposed_changes) { const st = changeStatus(s, c, p.id); counts[st] = (counts[st] ?? 0) + 1; }
      console.log(`  change: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") || "0"}`);
      console.log(`  quyết định ${c.decisions.length}, comment ${c.comments.length}, lần sửa ${c.edits.length}, yêu cầu discovery ${c.discovery_requests.length}`);
      for (const d of c.change_sets) console.log(`  ChangeSet ${d.change_set.id} ${d.change_set.status}${d.submitted ? " (đã gửi URD-07)" : ""}: ${d.change_set.changes.map((x) => x.id).join(", ")}`);
      console.log(`  validation: ${c.validation ? `${c.validation.report.id} ${countBySeverity(c.validation.report).ERROR} ERROR` : "chưa chạy"}`);
    });
    break;
  case "serve": {
    const dir = need("store");
    if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run baseline -- init trước.`, 1);
    const port = Number(values.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) fail("--port phải là số 1..65535");
    if (values.render && values.render !== "svg") fail("--render chỉ nhận svg");
    const srv = startServer({ dir: resolve(dir), baseline: loadBaseline(values.baseline), renderSvg: values.render === "svg" }, port);
    srv.on("listening", () => console.log(`SA Review: http://127.0.0.1:${port}/  (Ctrl+C để dừng)`));
    srv.on("error", (e) => fail(`Không mở được cổng ${port}: ${(e as Error).message}`, 1));
    break;
  }
  default:
    fail(usage);
}
