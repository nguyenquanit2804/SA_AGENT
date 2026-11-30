#!/usr/bin/env -S npx tsx
// sa-design <lệnh> … : URD-10 thiết kế solution architecture có AI hỗ trợ → DesignWorkspace, trên store của sa-baseline.
// Workspace lưu ở <store>/design/<id>.json [đề xuất]; audit ghi vào store.json chính. Không ghi baseline (BR7, BR8).
// Mọi lệnh cần --store <dir>, --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
//   create   --set REQSET-… --context CTX-… --name … [--id DW-…] [--criteria <file.json>] [--json]        FR-10.01, 10.02
//   list     [--json]
//   show     --id DW-… [--option OPT-…] [--json]                                                      FR-10.04..10.09
//   driver   --id DW-… --items DRV-001,… --to accepted|rejected|needs_clarification [--note …]        FR-10.02 (human)
//   driver   --id DW-… --kind concern|driver|constraint|question|assumption|dependency --text … [--req a,b]
//   criteria --id DW-… --file <criteria.json>                                                         FR-10.08 (human)
//   propose  --id DW-… [--no-llm] [--json]    option tất định + (tuỳ chọn) AI: env SA_LLM_* + <store>/llm-config.json  FR-10.03
//   add      --id DW-… --file <option.json> [--json]                                                  FR-10.03..10.07, 10.09
//   edit     --id DW-… --option OPT-… --file <patch.json> [--note …]                                  FR-10.14 (human)
//   score    --id DW-… --option OPT-… --file <scores.json>                                            FR-10.08 (AI → gợi ý)
//   confirm-score --id DW-… --option OPT-… --criteria a,b                                             FR-10.08, BR4 (human)
//   feasibility   --id DW-… --option OPT-… --level unproven|analysed|evidenced --note … [--evidence a,b]  BR3 (human)
//   review   --id DW-… --option OPT-…                       option → under_review (human)
//   reject   --id DW-… --option OPT-… --note …              BR9 (human)
//   select   --id DW-… --option OPT-…                       BR1 (human)
//   decision --id DW-… --adr ADR-… --title … --rationale "a|b" [--decision …] [--consequences "a|b"]  FR-10.10, BR5
//   validate --id DW-… --option OPT-… [--json]                                                        FR-10.13, 10.15
//   views    --id DW-… --option OPT-… [--out <dir>] [--json]   --out không ghi đè file có sẵn         FR-10.12
//   diff     --id DW-… --left OPT-…[@rev] --right OPT-…[@rev] [--json]                                FR-10.14
//   submit   --id DW-… [--candidate RC-…] [--json]   option đã chọn → ReviewCandidate (URD-06)        FR-10.16 (human)
//   check    --id DW-… [--json]                      phát hiện stale, đánh dấu stale nếu cần          BR7
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, tham chiếu), 2 sai tham số.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import { loadContext } from "./context-ops.ts";
import { loadBaseline } from "./load.ts";
import { loadLlmConfig } from "./llm-config.ts";
import { createLlmClient } from "./llm-provider.ts";
import { loadSet } from "./requirement-ops.ts";
import { candidateExists, saveCandidate } from "./review-ops.ts";
import {
  addDriver, addOption, aiProposeOptions, confirmScores, createWorkspace, designExists, designStaleness, diffOptions, DRIVER_KINDS,
  editOption, FEASIBILITY_LABEL, listDesigns, loadDesign, markDesignStale, markUnderReview, nextDesignId, optionViews, proposeOptions,
  recordDesignDecision, rejectOption, reviewDrivers, saveDesign, scoreOption, selectOption, setCriteria, setFeasibility, submitOption,
  validateOption, weightedScore, type DesignWorkspace, type DriverKind, type EvaluationCriterion, type Feasibility, type OptionDraft,
  type ScoreDraft, type SolutionOption,
} from "./design-ops.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, id: { type: "string" }, set: { type: "string" }, context: { type: "string" }, name: { type: "string" },
    criteria: { type: "string" }, option: { type: "string" }, file: { type: "string" }, items: { type: "string" }, to: { type: "string" },
    note: { type: "string" }, kind: { type: "string" }, text: { type: "string" }, req: { type: "string" }, level: { type: "string" },
    evidence: { type: "string" }, adr: { type: "string" }, title: { type: "string" }, rationale: { type: "string" }, decision: { type: "string" },
    consequences: { type: "string" }, out: { type: "string" }, left: { type: "string" }, right: { type: "string" }, candidate: { type: "string" },
    "no-llm": { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run design -- create|list|show|driver|criteria|propose|add|edit|score|confirm-score|feasibility|review|reject|select|decision|validate|views|diff|submit|check … (xem đầu file src/design-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const ids = (x?: string) => (x ?? "").split(",").map((t) => t.trim()).filter(Boolean);
const bars = (x?: string) => (x ?? "").split("|").map((t) => t.trim()).filter(Boolean);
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
const fmtScore = (ws: DesignWorkspace, o: SolutionOption) => {
  const w = weightedScore(ws, o);
  return w.total === undefined ? "chưa chấm" : `${w.total}/5 (phủ ${w.coverage}${w.confirmed ? "" : ", gợi ý chưa xác nhận"})`;
};
function summary(ws: DesignWorkspace) {
  console.log(`${ws.id} [${ws.status}] "${ws.name}" ${ws.requirement_set.id} v${ws.requirement_set.version}, ${ws.context_package_id}, base ${ws.base_version ?? "greenfield"}`);
  console.log(`  tiêu chí: ${ws.criteria.map((c) => `${c.id}=${c.weight}`).join(", ")}`);
  for (const d of ws.drivers) console.log(`  ${d.id} ${d.kind.padEnd(10)} ${d.status.padEnd(19)} ${d.statement}  [${d.requirement_ids.join(",")}]`);
  for (const o of ws.options) {
    const n = (k: string) => o.elements.filter((e) => e.disposition === k).length;
    console.log(`  ${o.id} r${o.revision} ${o.status.padEnd(12)} ${o.origin.padEnd(6)} "${o.name}" reuse=${n("reuse")} extend=${n("extend")} create=${n("create")} change=${o.change_ids.length} điểm ${fmtScore(ws, o)}; khả thi: ${FEASIBILITY_LABEL[o.feasibility]}`);
  }
  if (ws.decision_ids.length) console.log(`  ADR: ${ws.decision_ids.join(", ")}`);
  if (ws.candidate_id) console.log(`  candidate: ${ws.candidate_id}`);
  for (const l of ws.limitations) console.log(`  hạn chế: ${l}`);
  if (ws.stale_reasons?.length) console.log(`  stale: ${ws.stale_reasons.join("; ")}`);
}
function detail(ws: DesignWorkspace, o: SolutionOption) {
  console.log(`${o.id} r${o.revision} [${o.status}] ${o.origin} "${o.name}": ${o.summary}`);
  for (const e of o.elements) {
    const ref = "type" in e.ref ? `${e.ref.type}/${e.ref.id}` : `rel/${e.ref.id}`;
    console.log(`  ${e.disposition.padEnd(7)} ${ref.padEnd(40)} ${e.assessment.padEnd(10)} ${e.rationale}${e.context_item_id ? ` (${e.context_item_id})` : ""}  [${e.requirement_ids.join(",")}]`);
  }
  const notes = (label: string, l: { id: string; text: string; assessment: string }[]) => { for (const n of l) console.log(`  ${label} ${n.id} (${n.assessment}) ${n.text}`); };
  notes("assumption", o.assumptions); notes("unresolved", o.unresolved); notes("dependency", o.dependencies); notes("risk", o.risks);
  for (const p of o.pros) console.log(`  + ${p}`);
  for (const c of o.cons) console.log(`  - ${c}`);
  for (const x of o.scores) console.log(`  điểm ${x.criterion_id}=${x.score} ${x.confirmed_by ? `xác nhận bởi ${x.confirmed_by}` : "gợi ý AI"}: ${x.rationale}`);
  console.log(`  tổng: ${fmtScore(ws, o)}; khả thi: ${FEASIBILITY_LABEL[o.feasibility]}${o.feasibility_note?.text ? ` (${o.feasibility_note.text})` : ""}`);
  if (o.validation) console.log(`  validate r${o.validation.revision}: ${o.validation.report.findings.length} finding, ${o.validation.consistency.length} consistency, ${o.validation.unverifiable.length} điểm chưa xác minh`);
}
// load store + workspace → thao tác → lưu workspace và store chính.
function mutate(f: (s: BaselineStore, ws: DesignWorkspace, dir: string) => DesignWorkspace, msg: (ws: DesignWorkspace) => string) {
  const dir = storeDir();
  const id = need("id");
  guard(() => {
    const s = loadStore(dir);
    const out = f(s, loadDesign(dir, id), dir);
    saveDesign(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}
const inputs = (dir: string, ws: DesignWorkspace) => ({ set: loadSet(dir, ws.requirement_set.id), ctx: loadContext(dir, ws.context_package_id) });
const revRef = (x: string) => { const [id, r] = x.split("@"); return r === undefined ? { id } : { id, revision: Number(r) }; };

switch (cmd) {
  case "create": {
    const dir = storeDir();
    const setId = need("set"), ctxId = need("context"), name = need("name");
    const criteria = values.criteria ? readJson<EvaluationCriterion[]>(values.criteria, "--criteria") : undefined;
    guard(() => {
      const s = loadStore(dir);
      const id = values.id ?? nextDesignId(dir);
      if (designExists(dir, id)) throw new GovernanceError("conflict", `Workspace ${id} đã có; dùng --id khác.`);
      const ws = createWorkspace(s, { id, name, set: loadSet(dir, setId), context: loadContext(dir, ctxId), criteria }, actor(), now);
      saveDesign(dir, ws);
      saveStore(dir, s);
      if (values.json) return print(ws);
      console.log(`Đã tạo ${ws.id} (drafting): ${ws.scope_requirement_ids.length} requirement, ${ws.drivers.length} driver (proposed, cần SA review), base ${ws.base_version ?? "greenfield"}.`);
      for (const l of ws.limitations) console.log(`  hạn chế: ${l}`);
    });
    break;
  }
  case "list": {
    const dir = storeDir();
    guard(() => {
      const ws = listDesigns(dir).map((i) => loadDesign(dir, i));
      if (values.json) return print(ws.map((w) => ({ id: w.id, status: w.status, name: w.name, options: w.options.length, selected: w.selected_option_id })));
      if (!ws.length) console.log("Chưa có design workspace.");
      for (const w of ws) console.log(`  ${w.id.padEnd(8)} ${w.status.padEnd(16)} ${w.options.length} option${w.selected_option_id ? `, chọn ${w.selected_option_id}` : ""}  ${w.name}`);
    });
    break;
  }
  case "show": {
    const dir = storeDir();
    guard(() => {
      const ws = loadDesign(dir, need("id"));
      const o = values.option ? ws.options.find((x) => x.id === values.option) : undefined;
      if (values.option && !o) throw new GovernanceError("not_found", `Workspace ${ws.id} không có option ${values.option}.`);
      if (values.json) return print(o ?? ws);
      if (o) detail(ws, o); else summary(ws);
    });
    break;
  }
  case "driver": {
    if (values.items) {
      const to = need("to") as "accepted" | "rejected" | "needs_clarification";
      if (!["accepted", "rejected", "needs_clarification"].includes(to)) fail("--to phải là accepted, rejected hoặc needs_clarification");
      const list = ids(values.items);
      mutate((s, ws) => reviewDrivers(s, ws, list, to, actor(), now, values.note), () => `Đã đặt ${list.join(", ")} → ${to}.`);
    } else {
      const kind = need("kind") as DriverKind;
      if (!DRIVER_KINDS.includes(kind)) fail(`--kind phải là ${DRIVER_KINDS.join("|")}`);
      const text = need("text");
      mutate((s, ws) => addDriver(s, ws, { kind, statement: text, requirement_ids: ids(values.req) }, actor(), now),
        (o) => `Đã thêm ${o.drivers[o.drivers.length - 1].id} (manual, accepted).`);
    }
    break;
  }
  case "criteria": {
    const list = readJson<EvaluationCriterion[]>(need("file"), "--file");
    mutate((s, ws) => setCriteria(s, ws, list, actor(), now), (o) => `Tiêu chí: ${o.criteria.map((c) => `${c.id}=${c.weight}`).join(", ")}.`);
    break;
  }
  case "propose": {
    const dir = storeDir();
    guard(async () => {
      const s = loadStore(dir);
      const ws = loadDesign(dir, need("id"));
      const { set, ctx } = inputs(dir, ws);
      const baseline = loadBaseline();
      const a = actor();
      const r = proposeOptions(s, ws, ctx, set, a, now, { baseline });
      let out = r.workspace, added = [...r.added];
      const rejected: { index: number; name?: string; reason: string }[] = [];
      const { config } = loadLlmConfig(dir, process.env);
      const llm = values["no-llm"] ? undefined : createLlmClient(config, process.env);
      if (!values["no-llm"] && config.provider !== "none" && !llm) console.error("Cảnh báo: có cấu hình AI nhưng không tạo được client (thiếu key?); chỉ chạy tất định.");
      if (llm) {
        const x = await aiProposeOptions(s, out, ctx, set, llm, a, now, { baseline });
        out = x.workspace; added = [...added, ...x.added]; rejected.push(...x.rejected);
      }
      saveDesign(dir, out);
      saveStore(dir, s);
      if (values.json) return print({ added, rejected, limitations: r.limitations });
      console.log(`Đã thêm ${added.length} option (origin ai, proposed): ${added.join(", ") || "-"}. SA review, chấm điểm và chọn.`);
      for (const x of rejected) console.log(`  loại option AI #${x.index}${x.name ? ` "${x.name}"` : ""}: ${x.reason}`);
      for (const l of r.limitations) console.log(`  hạn chế: ${l}`);
    });
    break;
  }
  case "add": {
    const draft = readJson<OptionDraft>(need("file"), "--file");
    mutate((s, ws) => addOption(s, ws, draft, actor(), now, { baseline: loadBaseline() }),
      (o) => { const x = o.options[o.options.length - 1]; return `Đã thêm ${x.id} (${x.origin}, proposed): ${x.elements.length} element, ${x.change_ids.length} change.`; });
    break;
  }
  case "edit": {
    const opt = need("option");
    const patch = readJson<Partial<OptionDraft>>(need("file"), "--file");
    mutate((s, ws) => editOption(s, ws, opt, patch, actor(), now, values.note, loadBaseline()),
      (o) => `${opt} → r${o.options.find((x) => x.id === opt)!.revision}; chạy lại validate.`);
    break;
  }
  case "score": {
    const opt = need("option");
    const list = readJson<ScoreDraft[]>(need("file"), "--file");
    mutate((s, ws) => scoreOption(s, ws, opt, list, actor(), now, loadBaseline()),
      (o) => `${opt} điểm: ${fmtScore(o, o.options.find((x) => x.id === opt)!)}.`);
    break;
  }
  case "confirm-score": {
    const opt = need("option"), list = ids(need("criteria"));
    mutate((s, ws) => confirmScores(s, ws, opt, list, actor(), now), (o) => `${opt}: đã xác nhận ${list.join(", ")}; tổng ${fmtScore(o, o.options.find((x) => x.id === opt)!)}.`);
    break;
  }
  case "feasibility": {
    const opt = need("option"), level = need("level") as Feasibility;
    mutate((s, ws) => setFeasibility(s, ws, opt, level, { text: values.note ?? "", evidence_ids: ids(values.evidence) }, actor(), now),
      () => `${opt} khả thi: ${FEASIBILITY_LABEL[level] ?? level}.`);
    break;
  }
  case "review": {
    const opt = need("option");
    mutate((s, ws) => markUnderReview(s, ws, opt, actor(), now), () => `${opt} → under_review.`);
    break;
  }
  case "reject": {
    const opt = need("option"), note = need("note");
    mutate((s, ws) => rejectOption(s, ws, opt, note, actor(), now), () => `${opt} → rejected.`);
    break;
  }
  case "select": {
    const opt = need("option");
    mutate((s, ws) => selectOption(s, ws, opt, actor(), now), (o) => `${opt} → selected; workspace ${o.status}. Ghi ADR (decision), validate rồi submit.`);
    break;
  }
  case "decision": {
    const adr = need("adr"), title = need("title"), rationale = bars(need("rationale"));
    mutate((s, ws) => recordDesignDecision(s, ws, { id: adr, title, decision: values.decision, rationale, consequences: bars(values.consequences) }, actor(), now).workspace,
      () => `Đã ghi ${adr} (proposed) vào store; phê duyệt ADR là việc của approver.`);
    break;
  }
  case "validate": {
    const opt = need("option");
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDesign(dir, need("id"));
      const { set, ctx } = inputs(dir, ws);
      const { workspace, validation: v } = validateOption(s, ws, opt, ctx, set, actor(), { baseline: loadBaseline(), now });
      saveDesign(dir, workspace);
      saveStore(dir, s);
      if (values.json) return print(v);
      const errs = v.report.findings.filter((f) => f.severity === "ERROR").length;
      console.log(`${opt} r${v.revision}: ${v.report.findings.length} finding (${errs} ERROR), ${v.consistency.length} consistency.`);
      for (const f of v.consistency) console.log(`  ${f.rule_id} ${f.severity.padEnd(7)} ${f.message}`);
      for (const f of v.report.findings.filter((x) => x.severity === "ERROR").slice(0, 20)) console.log(`  ${f.rule_id} ERROR   ${f.message}`);
      for (const u of v.unverifiable) console.log(`  chưa xác minh: ${u}`);
    });
    break;
  }
  case "views": {
    const opt = need("option");
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDesign(dir, need("id"));
      const vs = optionViews(s, ws, opt, actor(), now, loadBaseline());
      if (values.out) {
        const files = vs.map((x) => ({ p: resolve(values.out!, `${ws.id}-${opt}-${x.view.key}.mmd`), c: x.view.content }));
        const taken = files.filter((f) => existsSync(f.p));
        if (taken.length) fail(`Không ghi đè: ${taken.map((f) => f.p).join(", ")}.`, 1);
        mkdirSync(values.out, { recursive: true });
        for (const f of files) writeFileSync(f.p, f.c);
      }
      if (values.json) return print(vs.map((x) => ({ key: x.view.key, title: x.view.title, touches: x.touches, warnings: x.view.warnings.length })));
      for (const x of vs) console.log(`  ${x.view.key.padEnd(12)} ${x.touches ? "có element của option" : "-".padEnd(21)}  ${x.view.title}`);
      if (values.out) console.log(`Đã ghi ${vs.length} file Mermaid vào ${values.out}.`);
    });
    break;
  }
  case "diff": {
    const dir = storeDir();
    const l = revRef(need("left")), r = revRef(need("right"));
    guard(() => {
      const s = loadStore(dir);
      const d = diffOptions(s, loadDesign(dir, need("id")), l, r, actor(), now);
      if (values.json) return print(d);
      console.log(`${d.left.option_id}@${d.left.revision} → ${d.right.option_id}@${d.right.revision}`);
      for (const k of d.elements.added) console.log(`  + ${k}`);
      for (const k of d.elements.removed) console.log(`  - ${k}`);
      for (const k of d.elements.disposition_changed) console.log(`  ~ ${k} (disposition)`);
      for (const x of d.scores) if (x.left !== x.right) console.log(`  điểm ${x.criterion_id}: ${x.left ?? "-"} → ${x.right ?? "-"}`);
      console.log(`  model: create ${d.model.summary.create}, update ${d.model.summary.update}, delete ${d.model.summary.delete}`);
    });
    break;
  }
  case "submit": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDesign(dir, need("id"));
      const { workspace, candidate } = submitOption(s, ws, actor(), now, { candidate_id: values.candidate });
      if (candidateExists(dir, candidate.id)) throw new GovernanceError("conflict", `Candidate ${candidate.id} đã có; không ghi đè.`);
      saveCandidate(dir, candidate);
      saveDesign(dir, workspace);
      saveStore(dir, s);
      if (values.json) return print({ workspace: workspace.id, status: workspace.status, candidate: candidate.id });
      console.log(`${ws.id} → submitted. Đã mở ${candidate.id} trên ${candidate.base_version}; tiếp tục bằng npm run review (URD-06) rồi approval/publish (URD-07).`);
    });
    break;
  }
  case "check": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDesign(dir, need("id"));
      const { set, ctx } = inputs(dir, ws);
      const reasons = designStaleness(s, ws, set, ctx);
      const out = markDesignStale(s, ws, reasons, actor(), now);
      if (out !== ws) { saveDesign(dir, out); saveStore(dir, s); }
      if (values.json) return print({ id: ws.id, status: out.status, reasons });
      console.log(reasons.length ? `${ws.id} stale: ${reasons.join("; ")}. Tạo workspace mới.` : `${ws.id} còn khớp requirement, context và baseline.`);
    });
    break;
  }
  default:
    fail(usage);
}
