#!/usr/bin/env -S npx tsx
// sa-requirement <lệnh> … : URD-08 nạp, phân tích, review và xuất requirement, trên store của sa-baseline.
// Requirement set lưu ở <store>/requirements/<set-id>.json [đề xuất]; audit ghi vào store.json như R1.
// Mọi lệnh cần --store <dir>, --actor <principal id>, --set <set-id> (trừ list); --actor-kind human|ai_workflow|system (mặc định human).
//   ingest   --file <path>… --name … --domain … [--initiative …] [--format markdown|csv|json] [--map key=col,…] [--json]  FR-08.01..08.04, 08.12
//   list     [--json]                                                                       FR-08.02
//   show     [--json]                                                                       FR-08.03
//   analyze  [--no-llm] [--json]                                                            FR-08.05..08.09 (AI: env SA_LLM_* + <store>/llm-config.json)
//   review   --id REQ-… --to accepted|rejected|needs_clarification [--note …]               FR-08.10 (human, change.review)
//            hoặc --from REQ-… --rel depends_on|conflicts_with|refines|traces_to --to-req REQ-… --to …   (review quan hệ)
//   edit     --id REQ-… [--text …] [--type …] [--priority …] [--owner …] [--domain-of …] [--commitment true|false] [--rationale …]  FR-08.10
//   add      --text … [--id …] [--type …] [--parent …] [--priority …] [--owner …]           FR-08.10 (nhập tay)
//   issue-add   --kind ambiguous|incomplete|conflict|duplicate|unverifiable --ids a,b --rationale …   FR-08.06
//   issue-close --issue RI-… --to resolved|dismissed --note …                               FR-08.06
//   answer   --question CQ-… --text …                                                      FR-08.09
//   relate   --from REQ-… --rel … --to-req REQ-…                                            FR-08.08
//   link     --id REQ-… --kind evidence|use_case|element|decision|validation_criterion --target <id | Type/ID | text>   FR-08.11
//   query    [--type …] [--priority …] [--domain-of …] [--status …] [--completeness …] [--origin …] [--nfr …] [--text …] [--json]   FR-08.13
//   commit   [--rationale …]                                                                FR-08.12 (chốt chỉnh sửa thành version mới)
//   diff     --from-version N --to-version M [--json]                                       FR-08.12
//   export   --what catalogue|rtm-csv|rtm-md --out <file>                                   FR-08.14 (không ghi đè --out)
// Mọi thay đổi chưa commit vẫn được lưu vào file set; commit chỉ tạo snapshot version mới.
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, tham chiếu), 2 sai tham số.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { parseArgs } from "node:util";
import { currentApproved, GovernanceError, loadStore, saveStore, versionModel, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import { loadLlmConfig } from "./llm-config.ts";
import { createLlmClient } from "./llm-provider.ts";
import {
  addIssue, addLink, addManualRequirement, addRelation, analyze, answerQuestion, closeIssue, commitVersion, diffVersions, editRequirement,
  exportCatalogue, exportRtm, ingestRequirements, listSets, loadSet, queryRequirements, reviewItem, saveSet, setExists, useCaseRefs,
  type ColumnMapping, type IssueKind, type LinkContext, type LinkTarget, type RelationType, type RequirementFilter, type RequirementLink,
  type RequirementSet, type RequirementType, type SourceFormat,
} from "./requirement-ops.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, set: { type: "string" }, file: { type: "string", multiple: true }, name: { type: "string" },
    domain: { type: "string" }, initiative: { type: "string" }, format: { type: "string" }, map: { type: "string" },
    id: { type: "string" }, to: { type: "string" }, note: { type: "string" }, from: { type: "string" }, rel: { type: "string" },
    "to-req": { type: "string" }, text: { type: "string" }, type: { type: "string" }, priority: { type: "string" }, owner: { type: "string" },
    "domain-of": { type: "string" }, commitment: { type: "string" }, rationale: { type: "string" }, parent: { type: "string" },
    kind: { type: "string" }, ids: { type: "string" }, issue: { type: "string" }, question: { type: "string" }, target: { type: "string" },
    status: { type: "string" }, completeness: { type: "string" }, origin: { type: "string" }, nfr: { type: "string" },
    "from-version": { type: "string" }, "to-version": { type: "string" }, what: { type: "string" }, out: { type: "string" },
    "no-llm": { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run requirement -- ingest|list|show|analyze|review|edit|add|issue-add|issue-close|answer|relate|link|query|commit|diff|export … (xem đầu file src/requirement-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const now = new Date();

function actor(): Actor {
  const kind = values["actor-kind"] as ActorKind;
  if (!["human", "ai_workflow", "system"].includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
  return { id: need("actor"), kind };
}
function storeDir() {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run project -- create hoặc npm run baseline -- init trước.`, 1);
  return dir;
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
// Model đối chiếu: baseline approved hiện tại (nếu có).
function approvedModel(s: BaselineStore) {
  const v = currentApproved(s);
  return v ? versionModel(s, v.version) : undefined;
}
function modelLinks(s: BaselineStore, set: RequirementSet): RequirementLink[] {
  const m = approvedModel(s);
  return m ? useCaseRefs(m as unknown as Parameters<typeof useCaseRefs>[0], set) : [];
}
// load store + set → thao tác (trả set mới) → lưu set và store. Lỗi → exit 1, không ghi gì.
function mutate(f: (s: BaselineStore, set: RequirementSet) => RequirementSet | Promise<RequirementSet>, msg: (set: RequirementSet) => string) {
  const dir = storeDir();
  const id = need("set");
  guard(async () => {
    const s = loadStore(dir);
    const set = loadSet(dir, id);
    const out = await f(s, set);
    saveSet(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}
function parseMap(x?: string): ColumnMapping | undefined {
  if (!x) return undefined;
  const m: Record<string, string> = {};
  for (const kv of x.split(",")) {
    const [k, v] = kv.split("=").map((t) => t.trim());
    if (!k || !v || !["id", "text", "owner", "priority", "status", "type", "domain"].includes(k)) fail(`--map phải dạng key=cột với key thuộc id,text,owner,priority,status,type,domain; nhận: ${kv}`);
    m[k] = v;
  }
  return m as ColumnMapping;
}
const ids = (x: string) => x.split(",").map((t) => t.trim()).filter(Boolean);

switch (cmd) {
  case "ingest": {
    const dir = storeDir();
    const id = need("set");
    const files = values.file ?? fail(`Thiếu --file. ${usage}`);
    if (values.format && !["markdown", "csv", "json"].includes(values.format)) fail(`--format không hợp lệ: ${values.format}`);
    const inputs = files.map((f) => {
      if (!existsSync(f)) fail(`Không có file ${f}.`);
      return { name: basename(f), text: readFileSync(f, "utf8"), format: values.format as SourceFormat | undefined, mapping: parseMap(values.map) };
    });
    guard(() => {
      const s = loadStore(dir);
      const existing = setExists(dir, id) ? loadSet(dir, id) : undefined;
      const r = ingestRequirements(s, existing, { id, name: need("name"), business_domain: need("domain"), initiative: values.initiative }, inputs, actor(), now);
      saveSet(dir, r.set);
      saveStore(dir, s);
      if (values.json) return print({ set: r.set.id, version: r.set.version, diff: r.diff, warnings: r.warnings });
      const t = (k: string) => r.set.requirements.filter((x) => x.type === k).length;
      console.log(`Set ${r.set.id} version ${r.set.version}: ${r.set.requirements.length} requirement (functional ${t("functional")}, non-functional ${t("non-functional")}, constraint ${t("constraint")}), ${r.set.issues.filter((i) => i.status === "open").length} issue mở, ${r.set.questions.length} câu hỏi.`);
      if (r.diff) console.log(`  so với v${r.diff.from_version}: +${r.diff.added.length} −${r.diff.removed.length} ~${r.diff.changed.length}, ${r.diff.impacted.length} liên kết bị ảnh hưởng`);
      for (const w of r.warnings) console.log(`  cảnh báo: ${w}`);
    });
    break;
  }
  case "list": {
    const dir = storeDir();
    guard(() => {
      queryRequirements(loadStore(dir), { requirements: [] } as unknown as RequirementSet, actor(), now); // kiểm model.read
      const sets = listSets(dir).map((i) => loadSet(dir, i));
      if (values.json) return print(sets.map((x) => ({ id: x.id, name: x.name, version: x.version, requirements: x.requirements.length })));
      if (!sets.length) console.log("Chưa có requirement set.");
      for (const x of sets) console.log(`  ${x.id.padEnd(16)} v${x.version}  ${String(x.requirements.length).padStart(3)} req  ${x.name} (${x.business_domain})`);
    });
    break;
  }
  case "show": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const set = loadSet(dir, need("set"));
      const rs = queryRequirements(s, set, actor(), now);
      if (values.json) return print(set);
      console.log(`${set.id} · ${set.name} v${set.version}  domain=${set.business_domain}${set.initiative ? ` initiative=${set.initiative}` : ""}`);
      for (const r of rs) console.log(`  ${r.id.padEnd(16)} ${r.type.padEnd(15)} ${r.status.padEnd(20)} ${r.completeness.padEnd(12)} ${r.origin === "ai" ? "[AI] " : ""}${r.text}`);
      const open = set.issues.filter((i) => i.status === "open");
      if (open.length) console.log(`Issue mở:`);
      for (const i of open) console.log(`  ${i.id} ${i.kind.padEnd(13)} ${i.requirement_ids.join(",")}: ${i.rationale}`);
      if (set.questions.length) console.log(`Câu hỏi:`);
      for (const q of set.questions) console.log(`  ${q.id} ${q.question}${q.answer ? ` → ${q.answer}` : ""}`);
    });
    break;
  }
  case "analyze": {
    const dir = storeDir();
    const id = need("set");
    guard(async () => {
      const s = loadStore(dir);
      const set = loadSet(dir, id);
      const { config } = loadLlmConfig(dir, process.env);
      const llm = values["no-llm"] ? undefined : createLlmClient(config, process.env);
      if (!values["no-llm"] && config.provider !== "none" && !llm) console.error("Cảnh báo: có cấu hình AI nhưng không tạo được client (thiếu key?); chỉ chạy tất định.");
      const r = await analyze(s, set, actor(), now, llm);
      saveSet(dir, r.set);
      saveStore(dir, s);
      if (values.json) return print({ added: r.added, rejected: r.rejected, warnings: r.warnings });
      console.log(`Phân tích ${id}: +${r.added.requirements.length} requirement AI, +${r.added.issues.length} issue, +${r.added.relations} quan hệ, +${r.added.questions.length} câu hỏi; ${r.rejected.length} item AI bị loại. Item AI ở trạng thái proposed, cần review.`);
      for (const w of r.warnings) console.log(`  cảnh báo: ${w}`);
    });
    break;
  }
  case "review": {
    const to = need("to") as "accepted" | "rejected" | "needs_clarification";
    const target = values.rel
      ? { kind: "relation" as const, from: need("from"), to: need("to-req"), type: values.rel as RelationType }
      : { kind: "requirement" as const, id: need("id") };
    mutate((s, set) => reviewItem(s, set, target, to, actor(), now, values.note), () => `Đã đặt ${target.kind === "requirement" ? target.id : `${target.from} ${target.type} ${target.to}`} → ${to}.`);
    break;
  }
  case "edit": {
    const id = need("id");
    if (values.commitment && !["true", "false"].includes(values.commitment)) fail("--commitment phải là true hoặc false");
    const patch = {
      ...(values.text !== undefined ? { text: values.text } : {}), ...(values.type !== undefined ? { type: values.type as RequirementType } : {}),
      ...(values.priority !== undefined ? { priority: values.priority } : {}), ...(values.owner !== undefined ? { owner: values.owner } : {}),
      ...(values["domain-of"] !== undefined ? { domain: values["domain-of"] } : {}),
      ...(values.commitment !== undefined ? { commitment: values.commitment === "true" } : {}),
    };
    mutate((s, set) => editRequirement(s, set, id, patch, actor(), now, values.rationale), (o) => `Đã sửa ${id}; status ${o.requirements.find((r) => r.id === id)?.status}.`);
    break;
  }
  case "add": {
    const text = need("text");
    mutate((s, set) => addManualRequirement(s, set, { id: values.id, text, type: values.type as RequirementType | undefined, parent_id: values.parent, priority: values.priority, owner: values.owner }, actor(), now),
      (o) => `Đã thêm ${o.requirements[o.requirements.length - 1].id} (manual, proposed).`);
    break;
  }
  case "issue-add": {
    const kind = need("kind") as IssueKind, list = ids(need("ids")), why = need("rationale");
    mutate((s, set) => addIssue(s, set, kind, list, why, actor(), now), () => `Đã thêm issue ${kind} cho ${list.join(", ")}.`);
    break;
  }
  case "issue-close": {
    const iid = need("issue"), to = need("to") as "resolved" | "dismissed", note = need("note");
    if (!["resolved", "dismissed"].includes(to)) fail("--to phải là resolved hoặc dismissed");
    mutate((s, set) => closeIssue(s, set, iid, to, actor(), now, note), () => `Issue ${iid} → ${to}.`);
    break;
  }
  case "answer": {
    const qid = need("question"), text = need("text");
    mutate((s, set) => answerQuestion(s, set, qid, text, actor(), now), () => `Đã ghi câu trả lời cho ${qid}.`);
    break;
  }
  case "relate": {
    const rel = { from: need("from"), to: need("to-req"), type: need("rel") as RelationType };
    mutate((s, set) => addRelation(s, set, rel, actor(), now), () => `Đã thêm quan hệ ${rel.from} ${rel.type} ${rel.to}.`);
    break;
  }
  case "link": {
    const id = need("id"), kind = need("kind"), t = need("target");
    let target: LinkTarget;
    if (kind === "element") {
      const [type, eid] = t.split("/");
      if (!type || !eid) fail("--target cho element phải dạng <entity-type>/<id>, ví dụ services/SVC-FILE");
      target = { kind: "element", ref: { type, id: eid } };
    } else if (kind === "validation_criterion") target = { kind, text: t };
    else if (["evidence", "use_case", "decision"].includes(kind)) target = { kind: kind as "evidence" | "use_case" | "decision", id: t };
    else fail(`--kind không hợp lệ: ${kind}`);
    mutate((s, set) => {
      const m = approvedModel(s);
      const ctx: LinkContext = { decisionIds: new Set(s.decisions.map((d) => d.id)), ...(m ? { model: m as unknown as LinkContext["model"] } : {}) };
      return addLink(s, set, id, target!, actor(), now, ctx);
    }, () => `Đã liên kết ${id} → ${kind}:${t}.`);
    break;
  }
  case "query": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const set = loadSet(dir, need("set"));
      const f: RequirementFilter = {};
      if (values.type) f.type = values.type as RequirementType;
      if (values.priority) f.priority = values.priority;
      if (values["domain-of"]) f.domain = values["domain-of"];
      if (values.status) f.status = values.status as RequirementFilter["status"];
      if (values.completeness) f.completeness = values.completeness as RequirementFilter["completeness"];
      if (values.origin) f.origin = values.origin as RequirementFilter["origin"];
      if (values.nfr) f.nfr_category = values.nfr as RequirementFilter["nfr_category"];
      if (values.text) f.text = values.text;
      const rs = queryRequirements(s, set, actor(), now, f);
      if (values.json) return print(rs);
      console.log(`${rs.length} requirement khớp.`);
      for (const r of rs) console.log(`  ${r.id.padEnd(16)} ${r.type.padEnd(15)} ${(r.priority ?? "-").padEnd(8)} ${r.status.padEnd(20)} ${r.completeness.padEnd(12)} ${r.text}`);
    });
    break;
  }
  case "commit":
    mutate((s, set) => commitVersion(s, set, actor(), now, values.rationale).set, (o) => `Set ${o.id} ở version ${o.version}.`);
    break;
  case "diff": {
    const dir = storeDir();
    const from = Number(need("from-version")), to = Number(need("to-version"));
    if (!Number.isInteger(from) || !Number.isInteger(to)) fail("--from-version/--to-version phải là số nguyên");
    guard(() => {
      const s = loadStore(dir);
      const set = loadSet(dir, need("set"));
      queryRequirements(s, set, actor(), now); // kiểm model.read
      const d = diffVersions(set, from, to);
      if (values.json) return print(d);
      console.log(`${set.id} v${from} → v${to}: thêm [${d.added.join(", ")}], bỏ [${d.removed.join(", ")}]`);
      for (const c of d.changed) console.log(`  đổi ${c.id}: ${c.fields.join(", ")}`);
      for (const i of d.impacted) console.log(`  ảnh hưởng: ${i.requirement_id} → ${JSON.stringify(i.target)}`);
    });
    break;
  }
  case "export": {
    const dir = storeDir();
    const what = need("what"), out = need("out");
    if (!["catalogue", "rtm-csv", "rtm-md"].includes(what)) fail(`--what phải là catalogue, rtm-csv hoặc rtm-md`);
    if (existsSync(out)) fail(`${out} đã tồn tại; không ghi đè.`, 1);
    guard(() => {
      const s = loadStore(dir);
      const set = loadSet(dir, need("set"));
      const extra = modelLinks(s, set);
      const a = actor();
      const text = what === "catalogue" ? exportCatalogue(s, set, a, now, extra) : exportRtm(s, set, a, now, what === "rtm-csv" ? "csv" : "markdown", extra);
      writeFileSync(out, text);
      console.log(`Đã xuất ${what} của ${set.id} v${set.version} → ${out}`);
    });
    break;
  }
  default:
    fail(usage);
}
