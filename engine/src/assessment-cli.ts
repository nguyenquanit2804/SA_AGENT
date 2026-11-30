#!/usr/bin/env -S npx tsx
// sa-assessment <lệnh> … : URD-12 đánh giá kiến trúc + sinh deliverable → AssessmentRun, Deliverable, trên store của sa-baseline.
// Lưu ở <store>/assessment/<id>.json, <store>/deliverables/<id>.json, <store>/assessment-criteria.json [đề xuất].
// Không sửa model, không ghi baseline. AI chỉ thêm finding origin "ai", status "proposed".
// Mọi lệnh cần --store <dir>, --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
// Model đích: --target version:<V> | candidate:<RC-…>.
//   criteria show [--json] | criteria set --file <criteria.json>                                     FR-12.06 (set: human)
//   run      --set REQSET-… --target … [--context CTX-…] [--design DW-…] [--datamodel DM-…] [--decisions a,b] [--id ASM-…] [--no-llm] [--json]
//                                                                                                     FR-12.01..12.07
//   list     [--json]
//   show     --id ASM-… [--json]                                                                     FR-12.02, 12.07
//   report   --id ASM-… [--out <file.md>]   --out không ghi đè                                       FR-12.07
//   finding  add    --id ASM-… --file <finding-draft.json>                                           FR-12.03
//   finding  review --id ASM-… --finding AF-… --action confirm|adjust|reject|needs_expert [--note …] [--severity …] [--rationale …]  FR-12.09 (human)
//   remediation --id ASM-… --finding AF-… --description … [--changes PMC-…,…]                         FR-12.08
//   check    --id ASM-… [--json]                                                                     FR-12.13 stale khi model/requirement đổi
//   rerun    --id ASM-… [--new-id ASM-…] [--json]                                                    FR-12.16
//   deliverable generate --kind sad|diagrams|rtm|decision_log|data_model --set … --target … [--run ASM-…] [--context …] [--design …] [--datamodel …] [--decisions a,b] [--template …] [--id DLV-…]  FR-12.10..12.12
//   deliverable list|show --id DLV-… [--json]
//   deliverable manual --id DLV-… --section <key> --file <content.md> [--title …]                    FR-12.15 (human)
//   deliverable regenerate --id DLV-… [--run ASM-…] [--json]                                         FR-12.16, BR7/BR8
//   deliverable submit|approve --id DLV-… [--note …]                                                 approve: human baseline.approve (BR10)
//   deliverable export --id DLV-… --format md|mmd|csv [--out <file>]   --out không ghi đè            FR-12.14
//   deliverable check --id DLV-… [--json]                                                            FR-12.13
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, tham chiếu), 2 sai tham số.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import { loadContext } from "./context-ops.ts";
import { loadDataModel } from "./datamodel-ops.ts";
import { loadDesign } from "./design-ops.ts";
import { loadBaseline } from "./load.ts";
import { loadLlmConfig } from "./llm-config.ts";
import { createLlmClient } from "./llm-provider.ts";
import { loadSet } from "./requirement-ops.ts";
import { loadCandidate } from "./review-ops.ts";
import { modelFingerprint } from "./views.ts";
import {
  addManualFinding, addRemediation, aiAssess, approveDeliverable, assessmentExists, assessmentReport, assessmentStaleness, DELIVERABLE_KINDS,
  deliverableExists, deliverableStaleness, effectiveRationale, effectiveSeverity, exportDeliverable, generateDeliverable, listAssessments,
  listDeliverables, loadAssessment, loadCriteria, loadDeliverable, markAssessmentStale, markDeliverableStale, nextAssessmentId, nextDeliverableId,
  regenerateDeliverable, rerunAssessment, reviewFinding, runAssessment, saveAssessment, saveDeliverable, setCriteria, setManualSection,
  submitDeliverable, targetModel,
  type AssessmentCriterion, type AssessmentRun, type Deliverable, type DeliverableKind, type ExportFormat, type FindingDraft, type FindingReview, type TargetInput,
} from "./assessment-ops.ts";
import type { Severity } from "./types.ts";

const [cmd, ...rest0] = process.argv.slice(2);
const sub = ["criteria", "finding", "deliverable"].includes(cmd) && rest0[0] && !rest0[0].startsWith("--") ? rest0[0] : undefined;
const rest = sub ? rest0.slice(1) : rest0;
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, id: { type: "string" }, "new-id": { type: "string" }, set: { type: "string" }, target: { type: "string" },
    context: { type: "string" }, design: { type: "string" }, datamodel: { type: "string" }, decisions: { type: "string" },
    file: { type: "string" }, finding: { type: "string" }, action: { type: "string" }, note: { type: "string" },
    severity: { type: "string" }, rationale: { type: "string" }, description: { type: "string" }, changes: { type: "string" },
    out: { type: "string" }, kind: { type: "string" }, run: { type: "string" }, template: { type: "string" }, section: { type: "string" },
    title: { type: "string" }, format: { type: "string" },
    "no-llm": { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run assessment -- criteria show|set|run|list|show|report|finding add|review|remediation|check|rerun|deliverable generate|list|show|manual|regenerate|submit|approve|export|check … (xem đầu file src/assessment-cli.ts)";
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
function readJson<T>(path: string, what: string): T {
  if (!existsSync(path)) fail(`Không có file ${path}.`);
  try { return JSON.parse(readFileSync(path, "utf8")) as T; } catch (e) { return fail(`${what} không đọc được: ${(e as Error).message}`); }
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
const noOverwrite = (p: string) => { if (existsSync(p)) fail(`Không ghi đè: ${p}.`, 1); };
function targetOf(x: string): TargetInput {
  const m = /^(version|candidate):(.+)$/.exec(x) ?? fail(`--target phải là version:<V> hoặc candidate:<RC-…>, nhận "${x}".`);
  return { kind: m[1] as TargetInput["kind"], id: m[2] };
}
// Nạp các workspace đầu vào từ store theo ID.
function inputsOf(dir: string, o: { set: string; target: TargetInput; context?: string; design?: string; datamodel?: string }) {
  return {
    target: o.target, set: loadSet(dir, o.set),
    ...(o.target.kind === "candidate" ? { candidate: loadCandidate(dir, o.target.id) } : {}),
    ...(o.context ? { context: loadContext(dir, o.context) } : {}),
    ...(o.design ? { design: loadDesign(dir, o.design) } : {}),
    ...(o.datamodel ? { datamodel: loadDataModel(dir, o.datamodel) } : {}),
  };
}
const runInputs = (dir: string, r: AssessmentRun) => inputsOf(dir, {
  set: r.requirement_set.id, target: { kind: r.target.kind, id: r.target.id },
  context: r.context_package_id, design: r.design_workspace_id, datamodel: r.data_workspace_id,
});
function currentFingerprint(dir: string, s: BaselineStore, t: TargetInput) {
  return modelFingerprint(targetModel(s, t, t.kind === "candidate" ? loadCandidate(dir, t.id) : undefined));
}
function runSummary(r: AssessmentRun) {
  const live = r.findings.filter((f) => f.status !== "rejected");
  console.log(`${r.id} [${r.status}] ${r.target.kind} ${r.target.id}, ${r.requirement_set.id} v${r.requirement_set.version}${r.rerun_of ? `, chạy lại từ ${r.rerun_of}` : ""}`);
  console.log(`  dimension đánh giá: ${r.dimensions_checked.join(", ")}`);
  for (const d of r.dimensions_skipped) console.log(`  chưa đánh giá: ${d.dimension} (${d.reason})`);
  for (const c of r.coverage) console.log(`  ${c.requirement_id.padEnd(14)} ${c.status.padEnd(12)} ${c.via.padEnd(17)} ${c.covered_by.map((x) => ("kind" in x ? `decision/${x.id}` : `${x.type}/${x.id}`)).join(", ") || "-"}`);
  for (const sev of ["ERROR", "WARNING", "INFO"] as Severity[]) {
    const l = live.filter((f) => effectiveSeverity(f) === sev);
    if (l.length) console.log(`  ${sev}: ${l.length}`);
  }
  for (const f of live) console.log(`  ${f.id} ${f.rule_id.padEnd(13)} ${effectiveSeverity(f).padEnd(7)} ${f.dimension.padEnd(12)} ${f.origin.padEnd(6)} ${f.status.padEnd(12)} ${effectiveRationale(f)}`);
  for (const l of r.limitations) console.log(`  hạn chế: ${l}`);
  if (r.stale_reasons?.length) console.log(`  stale: ${r.stale_reasons.join("; ")}`);
}
function dlvSummary(d: Deliverable) {
  const i = d.inputs;
  console.log(`${d.id} rev${d.revision} [${d.status}] ${d.kind} (${d.template_id}) từ ${i.model.kind} ${i.model.id}, ${i.requirement_set.id} v${i.requirement_set.version}${i.assessment_run_id ? `, ${i.assessment_run_id}` : ""}${d.approved_by ? `, duyệt bởi ${d.approved_by}` : ""}`);
  for (const k of d.sections) console.log(`  ${k.key.padEnd(14)} ${k.origin.padEnd(9)} ${String(k.sources.length).padStart(3)} nguồn${k.gaps.length ? `  ${k.gaps.join("; ")}` : ""}`);
  if (d.stale_reasons?.length) console.log(`  stale: ${d.stale_reasons.join("; ")}`);
}
function mutateRun(f: (s: BaselineStore, r: AssessmentRun, dir: string) => AssessmentRun, msg: (r: AssessmentRun) => string) {
  const dir = storeDir();
  guard(() => {
    const s = loadStore(dir);
    const out = f(s, loadAssessment(dir, need("id")), dir);
    saveAssessment(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}
function mutateDlv(f: (s: BaselineStore, d: Deliverable, dir: string) => Deliverable, msg: (d: Deliverable) => string) {
  const dir = storeDir();
  guard(() => {
    const s = loadStore(dir);
    const out = f(s, loadDeliverable(dir, need("id")), dir);
    saveDeliverable(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}

function deliverable() {
  switch (sub) {
    case "generate": {
      const dir = storeDir();
      const kind = need("kind") as DeliverableKind;
      if (!DELIVERABLE_KINDS.includes(kind)) fail(`--kind phải là ${DELIVERABLE_KINDS.join("|")}.`);
      guard(() => {
        const s = loadStore(dir);
        const id = values.id ?? nextDeliverableId(dir);
        if (deliverableExists(dir, id)) throw new GovernanceError("conflict", `Deliverable ${id} đã có; không ghi đè.`);
        const d = generateDeliverable(s, {
          id, kind, ...(values.template ? { template_id: values.template } : {}),
          ...inputsOf(dir, { set: need("set"), target: targetOf(need("target")), context: values.context, design: values.design, datamodel: values.datamodel }),
          ...(values.run ? { run: loadAssessment(dir, values.run) } : {}), decision_ids: ids(values.decisions),
        }, actor(), now, { baseline: loadBaseline() });
        saveDeliverable(dir, d);
        saveStore(dir, s);
        if (values.json) return print(d);
        dlvSummary(d);
        console.log(`Xuất bằng: deliverable export --id ${d.id} --format md${d.kind === "rtm" ? "|csv" : d.kind === "diagrams" || d.kind === "data_model" ? "|mmd" : ""}.`);
      });
      return;
    }
    case "list": {
      const dir = storeDir();
      guard(() => {
        const l = listDeliverables(dir).map((id) => loadDeliverable(dir, id));
        if (values.json) return print(l.map((d) => ({ id: d.id, kind: d.kind, revision: d.revision, status: d.status })));
        if (!l.length) console.log("Chưa có deliverable.");
        for (const d of l) console.log(`${d.id} rev${d.revision} [${d.status}] ${d.kind} ${d.inputs.model.kind} ${d.inputs.model.id}`);
      });
      return;
    }
    case "show": {
      const dir = storeDir();
      guard(() => { const d = loadDeliverable(dir, need("id")); if (values.json) print(d); else dlvSummary(d); });
      return;
    }
    case "manual": {
      const path = need("file");
      if (!existsSync(path)) fail(`Không có file ${path}.`);
      const content = readFileSync(path, "utf8");
      const key = need("section");
      return mutateDlv((s, d) => setManualSection(s, d, key, { content, ...(values.title ? { title: values.title } : {}) }, actor(), now),
        (d) => `${d.id}: section ${key} → thủ công. Tái sinh sẽ giữ nguyên phần này (BR7).`);
    }
    case "regenerate": {
      const dir = storeDir();
      guard(() => {
        const s = loadStore(dir);
        const d = loadDeliverable(dir, need("id"));
        const i = d.inputs;
        const runId = values.run ?? i.assessment_run_id;
        const run = runId ? loadAssessment(dir, runId) : undefined;
        const r = regenerateDeliverable(s, d, {
          ...inputsOf(dir, { set: i.requirement_set.id, target: { kind: i.model.kind, id: i.model.id },
            context: values.context ?? run?.context_package_id, design: values.design ?? run?.design_workspace_id, datamodel: values.datamodel ?? run?.data_workspace_id }),
          ...(run ? { run } : {}), decision_ids: ids(values.decisions).length ? ids(values.decisions) : i.decision_ids,
        }, actor(), now, { baseline: loadBaseline() });
        saveDeliverable(dir, r.deliverable);
        saveStore(dir, s);
        if (values.json) return print({ id: r.deliverable.id, revision: r.deliverable.revision, warnings: r.warnings });
        console.log(`${d.id} → rev${r.deliverable.revision} draft.`);
        for (const w of r.warnings) console.log(`  cảnh báo ${w.section_key}: ${w.message}`);
      });
      return;
    }
    case "submit":
      return mutateDlv((s, d) => submitDeliverable(s, d, actor(), now), (d) => `${d.id} rev${d.revision} → in_review.`);
    case "approve":
      return mutateDlv((s, d) => approveDeliverable(s, d, actor(), now, values.note), (d) => `${d.id} rev${d.revision} → approved bởi ${d.approved_by}.`);
    case "export": {
      const dir = storeDir();
      const format = need("format") as ExportFormat;
      if (values.out) noOverwrite(values.out);
      guard(() => {
        const s = loadStore(dir);
        const text = exportDeliverable(s, loadDeliverable(dir, need("id")), actor(), now, format);
        if (values.out) { writeFileSync(values.out, text); console.log(`Đã ghi ${values.out}.`); } else process.stdout.write(text);
      });
      return;
    }
    case "check": {
      const dir = storeDir();
      guard(() => {
        const s = loadStore(dir);
        const d = loadDeliverable(dir, need("id"));
        const i = d.inputs;
        const run = i.assessment_run_id ? loadAssessment(dir, i.assessment_run_id) : undefined;
        const reasons = deliverableStaleness(d, { model_fingerprint: currentFingerprint(dir, s, { kind: i.model.kind, id: i.model.id }), set: loadSet(dir, i.requirement_set.id), ...(run ? { run } : {}) });
        const out = markDeliverableStale(s, d, reasons, actor(), now);
        if (out !== d) { saveDeliverable(dir, out); saveStore(dir, s); }
        if (values.json) return print({ id: d.id, status: out.status, reasons });
        console.log(reasons.length ? `${d.id} stale: ${reasons.join("; ")}. Chạy deliverable regenerate.` : `${d.id} còn khớp model, requirement${run ? " và assessment" : ""}.`);
      });
      return;
    }
    default:
      fail(usage);
  }
}

switch (cmd) {
  case "criteria": {
    const dir = storeDir();
    if (sub === "show") {
      const l = loadCriteria(dir);
      if (values.json) print(l); else for (const c of l) console.log(`${c.id.padEnd(15)} ${c.dimension.padEnd(13)} ${c.kind.padEnd(9)} ${c.severity.padEnd(7)} ${c.text}`);
    } else if (sub === "set") {
      const list = readJson<AssessmentCriterion[]>(need("file"), "Criteria");
      guard(() => {
        const s = loadStore(dir);
        const l = setCriteria(s, dir, list, actor(), now);
        saveStore(dir, s);
        console.log(`Đã lưu ${l.length} criterion: ${[...new Set(l.map((c) => c.dimension))].join(", ")}.`);
      });
    } else fail(usage);
    break;
  }
  case "run": {
    const dir = storeDir();
    guard(async () => {
      const s = loadStore(dir);
      const baseline = loadBaseline();
      const a = actor();
      const id = values.id ?? nextAssessmentId(dir);
      if (assessmentExists(dir, id)) throw new GovernanceError("conflict", `Assessment ${id} đã có; không ghi đè.`);
      const criteria = loadCriteria(dir);
      const x = inputsOf(dir, { set: need("set"), target: targetOf(need("target")), context: values.context, design: values.design, datamodel: values.datamodel });
      let run = runAssessment(s, { id, ...x, criteria, decision_ids: ids(values.decisions) }, a, now, { baseline });
      const { config } = loadLlmConfig(dir, process.env);
      const llm = values["no-llm"] ? undefined : createLlmClient(config, process.env);
      if (!values["no-llm"] && config.provider !== "none" && !llm) console.error("Cảnh báo: có cấu hình AI nhưng không tạo được client (thiếu key?); chỉ chạy rule.");
      let ai: { added: string[]; rejected: { index: number; reason: string }[] } | undefined;
      if (llm) {
        const r = await aiAssess(s, run, llm, a, now, { set: x.set, model: targetModel(s, x.target, x.candidate), baseline, criteria });
        run = r.run; ai = { added: r.added, rejected: r.rejected };
      }
      saveAssessment(dir, run);
      saveStore(dir, s);
      if (values.json) return print({ ...run, ...(ai ? { ai } : {}) });
      runSummary(run);
      if (ai) { console.log(`AI thêm ${ai.added.length} finding (proposed): ${ai.added.join(", ") || "-"}.`); for (const r of ai.rejected) console.log(`  loại đề xuất #${r.index}: ${r.reason}`); }
      console.log(`Reviewer xác nhận finding bằng: finding review --id ${run.id} --finding AF-… --action confirm|adjust|reject|needs_expert.`);
    });
    break;
  }
  case "list": {
    const dir = storeDir();
    guard(() => {
      const l = listAssessments(dir).map((id) => loadAssessment(dir, id));
      if (values.json) return print(l.map((r) => ({ id: r.id, status: r.status, target: r.target, findings: r.findings.length })));
      if (!l.length) console.log("Chưa có assessment.");
      for (const r of l) console.log(`${r.id} [${r.status}] ${r.target.kind} ${r.target.id} ${r.requirement_set.id} v${r.requirement_set.version}, ${r.findings.length} finding`);
    });
    break;
  }
  case "show": {
    const dir = storeDir();
    guard(() => { const r = loadAssessment(dir, need("id")); if (values.json) print(r); else runSummary(r); });
    break;
  }
  case "report": {
    const dir = storeDir();
    if (values.out) noOverwrite(values.out);
    guard(() => {
      const text = assessmentReport(loadAssessment(dir, need("id")));
      if (values.out) { writeFileSync(values.out, text); console.log(`Đã ghi ${values.out}.`); } else process.stdout.write(text);
    });
    break;
  }
  case "finding": {
    if (sub === "add") {
      const d = readJson<FindingDraft>(need("file"), "Finding");
      mutateRun((s, r, dir) => {
        const x = runInputs(dir, r);
        return addManualFinding(s, r, d, actor(), now, { set: x.set, model: targetModel(s, x.target, x.candidate), baseline: loadBaseline(), criteria: loadCriteria(dir) });
      }, (r) => `${r.id}: thêm ${r.findings[r.findings.length - 1].id} (proposed).`);
    } else if (sub === "review") {
      const action = need("action") as FindingReview["action"];
      if (!["confirm", "adjust", "reject", "needs_expert"].includes(action)) fail("--action phải là confirm|adjust|reject|needs_expert.");
      const fid = need("finding");
      mutateRun((s, r) => reviewFinding(s, r, fid, { action, note: values.note, severity: values.severity as Severity | undefined, rationale: values.rationale }, actor(), now),
        (r) => `${r.id}: ${fid} → ${r.findings.find((f) => f.id === fid)!.status}.`);
    } else fail(usage);
    break;
  }
  case "remediation": {
    const fid = need("finding");
    const description = need("description");
    const changes = ids(values.changes);
    mutateRun((s, r, dir) => addRemediation(s, r, fid, { description, change_ids: changes }, actor(), now, r.target.kind === "candidate" ? loadCandidate(dir, r.target.id) : undefined),
      (r) => { const f = r.findings.find((x) => x.id === fid)!; return `${r.id}: ${f.remediation[f.remediation.length - 1].id} cho ${fid}.`; });
    break;
  }
  case "check": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const r = loadAssessment(dir, need("id"));
      const reasons = assessmentStaleness(r, { model_fingerprint: currentFingerprint(dir, s, { kind: r.target.kind, id: r.target.id }), set: loadSet(dir, r.requirement_set.id) });
      const out = markAssessmentStale(s, r, reasons, actor(), now);
      if (out !== r) { saveAssessment(dir, out); saveStore(dir, s); }
      if (values.json) return print({ id: r.id, status: out.status, reasons });
      console.log(reasons.length ? `${r.id} stale: ${reasons.join("; ")}. Chạy rerun.` : `${r.id} còn khớp model và requirement.`);
    });
    break;
  }
  case "rerun": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const old = loadAssessment(dir, need("id"));
      const id = values["new-id"] ?? nextAssessmentId(dir);
      if (assessmentExists(dir, id)) throw new GovernanceError("conflict", `Assessment ${id} đã có; không ghi đè.`);
      const run = rerunAssessment(s, old, { id, ...runInputs(dir, old), criteria: loadCriteria(dir), decision_ids: old.decision_ids }, actor(), now, { baseline: loadBaseline() });
      saveAssessment(dir, run);
      saveStore(dir, s);
      if (values.json) return print(run);
      runSummary(run);
      console.log(`Giữ kết quả review của ${run.findings.filter((f) => f.reviewer).length} finding giống ${old.id}.`);
    });
    break;
  }
  case "deliverable":
    deliverable();
    break;
  default:
    fail(usage);
}
