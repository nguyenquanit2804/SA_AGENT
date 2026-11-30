#!/usr/bin/env -S npx tsx
// sa-datamodel <lệnh> … : URD-11 data model logic có AI hỗ trợ → DataModelWorkspace, trên store của sa-baseline.
// Workspace lưu ở <store>/datamodel/<id>.json [đề xuất]; audit ghi vào store.json chính. Không ghi baseline (BR7).
// Mọi lệnh cần --store <dir>, --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
//   create   --set REQSET-… --context CTX-… --name … [--id DM-…] [--design DW-… --option OPT-…] [--concepts "a|b"]  FR-11.01, 11.02
//   list     [--json]
//   show     --id DM-… [--json]                                                                     FR-11.02..11.05
//   concepts --id DM-… --concepts "a|b"                                                             FR-11.03 (human)
//   entity   add    --id DM-… --file <entity-draft.json>                                            FR-11.03, 11.04, 11.07
//   entity   edit   --id DM-… --entity DE-… --file <patch.json> [--note …]                          FR-11.08 (human)
//   entity   remove --id DM-… --entity DE-… [--note …]                                              FR-11.08 (human)
//   relation add    --id DM-… --file <relation-draft.json>                                          FR-11.05
//   relation edit   --id DM-… --relation REL-… --file <patch.json> [--note …]                       FR-11.08 (human)
//   relation remove --id DM-… --relation REL-… [--note …]                                           FR-11.08 (human)
//   start-review --id DM-…                                                                          drafting → in_review (human)
//   review   --id DM-… --items DE-…,REL-…,PM-… --to accepted|rejected|needs_clarification [--note …] FR-11.12, BR2 (human)
//   layout   --id DM-… --file <layout.json>         {positions:{DE-…:{x,y}}, hidden:[…]}           FR-11.08
//   physical --id DM-… --to on|off                                                                  FR-11.11 (human)
//   mapping  --id DM-… --file <mapping.json>                                                        FR-11.10
//   issues   --id DM-… [--scope live|accepted] [--json]                                             FR-11.06, 11.09
//   erd      --id DM-… [--entities a,b] [--workspace-only] [--out <file.mmd>] [--json]  --out không ghi đè  FR-11.07
//   sync     --id DM-… --file <erd.mmd> [--json]                                                     FR-11.09
//   decision --id DM-… --adr ADR-… --title … --decision … --rationale "a|b" [--consequences "a|b"] [--entities a,b]  FR-11.12
//   diff     --id DM-… [--from base|N] [--to base|N] [--json]                                        FR-11.13
//   export   --id DM-… [--scope live|accepted] [--out <file.json>] [--json]                          FR-11.14
//   propose  --id DM-… [--no-llm] [--json]   concept tất định + (tuỳ chọn) AI: env SA_LLM_* + <store>/llm-config.json  FR-11.03..11.05
//   validate --id DM-… [--json]                                                                       FR-11.15
//   submit   --id DM-… [--candidate RC-…] [--json]                                                    FR-11.15 → URD-06
//   check    --id DM-… [--json]                                                                       stale khi requirement/context/baseline/option đổi
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái, tham chiếu), 2 sai tham số.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import { loadContext } from "./context-ops.ts";
import { loadDesign } from "./design-ops.ts";
import { loadBaseline } from "./load.ts";
import { loadLlmConfig } from "./llm-config.ts";
import { createLlmClient } from "./llm-provider.ts";
import { loadSet } from "./requirement-ops.ts";
import { candidateExists, saveCandidate } from "./review-ops.ts";
import {
  addEntity, addRelation, aiProposeDataModel, checkErdSync, createDataModel, dataModelExists, dataModelIssues, dataModelStaleness,
  diffDataModel, editEntity, editRelation, erdView, exportDataModel, listDataModels, loadDataModel, markDataModelStale, nextDataModelId,
  proposeFromConcepts, proposeMapping, recordDataDecision, removeEntity, removeRelation, reviewDataItems, saveDataModel, setConcepts,
  setLayout, setPhysicalMapping, startReview, submitDataModel, validateDataModel,
  type DataModelIssue, type DataModelWorkspace, type EntityDraft, type EntityPatch, type ErdLayout, type MappingDraft, type RelationDraft,
} from "./datamodel-ops.ts";

const [cmd, ...rest0] = process.argv.slice(2);
// entity/relation có lệnh con.
const sub = (cmd === "entity" || cmd === "relation") && rest0[0] && !rest0[0].startsWith("--") ? rest0[0] : undefined;
const rest = sub ? rest0.slice(1) : rest0;
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, id: { type: "string" }, set: { type: "string" }, context: { type: "string" }, name: { type: "string" },
    design: { type: "string" }, option: { type: "string" }, concepts: { type: "string" }, file: { type: "string" },
    entity: { type: "string" }, relation: { type: "string" }, items: { type: "string" }, to: { type: "string" }, from: { type: "string" },
    note: { type: "string" }, scope: { type: "string" }, entities: { type: "string" }, out: { type: "string" },
    adr: { type: "string" }, title: { type: "string" }, decision: { type: "string" }, rationale: { type: "string" },
    consequences: { type: "string" }, candidate: { type: "string" },
    "workspace-only": { type: "boolean", default: false }, "no-llm": { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run datamodel -- create|list|show|concepts|entity add|edit|remove|relation add|edit|remove|start-review|review|layout|physical|mapping|issues|erd|sync|decision|diff|export|propose|validate|submit|check … (xem đầu file src/datamodel-cli.ts)";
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
const scopeOf = () => {
  const x = values.scope ?? "live";
  if (x !== "live" && x !== "accepted") fail("--scope phải là live hoặc accepted");
  return x as "live" | "accepted";
};
const revOf = (x: string | undefined, dflt: "base" | number): "base" | number => {
  if (x === undefined) return dflt;
  if (x === "base") return "base";
  const n = Number(x);
  if (!Number.isInteger(n) || n < 0) fail(`Revision không hợp lệ: ${x} (base hoặc số).`);
  return n;
};
function summary(ws: DataModelWorkspace) {
  console.log(`${ws.id} r${ws.revision} [${ws.status}] "${ws.name}" ${ws.requirement_set.id} v${ws.requirement_set.version}, ${ws.context_package_id}${ws.option_id ? `, ${ws.option_id}` : ""}, base ${ws.base_model.version ?? "greenfield"}`);
  if (ws.business_concepts.length) console.log(`  concept: ${ws.business_concepts.join(", ")}`);
  for (const r of ws.reusable) console.log(`  tái sử dụng ${r.ref.id} (${r.context_item_id}) [${r.matched_requirement_ids.join(",")}]`);
  for (const e of ws.entities) {
    const pk = e.entity.attributes.filter((a) => a.role === "pk").map((a) => a.name).join(",");
    console.log(`  ${e.entity.id.padEnd(24)} ${e.mode.padEnd(6)} ${e.origin.padEnd(6)} ${e.status.padEnd(19)} ${e.assessment.padEnd(10)} "${e.entity.name}" ${e.entity.attributes.length} attr, pk ${pk || "-"}${e.owner_service ? `, owner ${e.owner_service}` : ""}`);
  }
  for (const r of ws.relations) console.log(`  ${r.id.padEnd(24)} ${r.origin.padEnd(13)} ${r.status.padEnd(19)} ${r.source} -[${r.cardinality} ${r.relation_name}]-> ${r.target}`);
  console.log(`  mapping vật lý: ${ws.physical_mapping_enabled ? "bật" : "tắt"}`);
  for (const m of ws.mappings) console.log(`  ${m.id.padEnd(24)} ${m.origin.padEnd(13)} ${m.status.padEnd(19)} ${m.entity_id} → ${m.data_store.type}/${m.data_store.id}${m.structure ? ` (${m.structure})` : ""}`);
  if (ws.validation) {
    const errs = ws.validation.report.findings.filter((f) => f.severity === "ERROR").length;
    console.log(`  validate r${ws.validation.revision}: ${ws.validation.report.findings.length} finding (${errs} ERROR), ${ws.validation.issues.length} issue`);
  }
  if (ws.decision_ids.length) console.log(`  ADR: ${ws.decision_ids.join(", ")}`);
  if (ws.candidate_id) console.log(`  candidate: ${ws.candidate_id}`);
  for (const l of ws.limitations) console.log(`  hạn chế: ${l}`);
  if (ws.stale_reasons?.length) console.log(`  stale: ${ws.stale_reasons.join("; ")}`);
}
const printIssues = (l: DataModelIssue[]) => {
  if (!l.length) console.log("  không có issue.");
  for (const i of l) console.log(`  ${i.id} ${i.severity.padEnd(7)} ${i.kind.padEnd(20)} ${(i.rule_id ?? "-").padEnd(9)} ${i.message}  [${i.targets.join(",")}]`);
};
// load store + workspace → thao tác → lưu workspace và store chính.
function mutate(f: (s: BaselineStore, ws: DataModelWorkspace, dir: string) => DataModelWorkspace, msg: (ws: DataModelWorkspace) => string) {
  const dir = storeDir();
  const id = need("id");
  guard(() => {
    const s = loadStore(dir);
    const out = f(s, loadDataModel(dir, id), dir);
    saveDataModel(dir, out);
    saveStore(dir, s);
    if (values.json) print(out); else console.log(msg(out));
  });
}
const inputs = (dir: string, ws: DataModelWorkspace) => ({ set: loadSet(dir, ws.requirement_set.id), ctx: loadContext(dir, ws.context_package_id) });
// Option đã chọn của URD-10; ws.option_id dạng OPT-… nên cần biết design workspace qua --design.
function optionRef(dir: string, design: string, option: string) {
  const dw = loadDesign(dir, design);
  const o = dw.options.find((x) => x.id === option) ?? fail(`Design ${design} không có option ${option}.`, 1);
  return { id: o.id, status: o.status, workspace_id: dw.id };
}
const noOverwrite = (p: string) => { if (existsSync(p)) fail(`Không ghi đè: ${p}.`, 1); };

switch (cmd) {
  case "create": {
    const dir = storeDir();
    const setId = need("set"), ctxId = need("context"), name = need("name");
    if (!!values.design !== !!values.option) fail("--design và --option phải đi cùng nhau.");
    guard(() => {
      const s = loadStore(dir);
      const id = values.id ?? nextDataModelId(dir);
      if (dataModelExists(dir, id)) throw new GovernanceError("conflict", `Workspace ${id} đã có; dùng --id khác.`);
      const option = values.design ? optionRef(dir, values.design, values.option!) : undefined;
      const ws = createDataModel(s, { id, name, set: loadSet(dir, setId), context: loadContext(dir, ctxId), option, business_concepts: bars(values.concepts) }, actor(), now);
      saveDataModel(dir, ws);
      saveStore(dir, s);
      if (values.json) return print(ws);
      console.log(`Đã tạo ${ws.id} (drafting): ${ws.scope_requirement_ids.length} requirement, ${ws.reusable.length} DataEntity tái sử dụng, ${ws.business_concepts.length} concept, base ${ws.base_model.version ?? "greenfield"}.`);
      for (const l of ws.limitations) console.log(`  hạn chế: ${l}`);
    });
    break;
  }
  case "list": {
    const dir = storeDir();
    guard(() => {
      const ws = listDataModels(dir).map((i) => loadDataModel(dir, i));
      if (values.json) return print(ws.map((w) => ({ id: w.id, status: w.status, revision: w.revision, name: w.name, entities: w.entities.length, relations: w.relations.length })));
      if (!ws.length) console.log("Chưa có data model workspace.");
      for (const w of ws) console.log(`  ${w.id.padEnd(8)} r${w.revision} ${w.status.padEnd(10)} ${w.entities.length} entity, ${w.relations.length} relation  ${w.name}`);
    });
    break;
  }
  case "show": {
    const dir = storeDir();
    guard(() => {
      const ws = loadDataModel(dir, need("id"));
      if (values.json) return print(ws);
      summary(ws);
    });
    break;
  }
  case "concepts": {
    const list = bars(need("concepts"));
    mutate((s, ws) => setConcepts(s, ws, list, actor(), now), (o) => `Concept: ${o.business_concepts.join(", ")}. Chạy propose để AI đề xuất entity.`);
    break;
  }
  case "entity": {
    const baseline = loadBaseline();
    const o = { baseline, note: values.note };
    if (sub === "add") {
      const d = readJson<EntityDraft>(need("file"), "--file");
      mutate((s, ws) => addEntity(s, ws, d, actor(), now, o), (w) => { const e = w.entities[w.entities.length - 1]; return `Đã thêm ${e.entity.id} (${e.mode}, ${e.origin}, ${e.status}) → r${w.revision}.`; });
    } else if (sub === "edit") {
      const id = need("entity");
      const p = readJson<EntityPatch>(need("file"), "--file");
      mutate((s, ws) => editEntity(s, ws, id, p, actor(), now, o), (w) => `${id} → ${w.entities.find((x) => x.entity.id === id)?.mode}, r${w.revision}; chạy lại validate.`);
    } else if (sub === "remove") {
      const id = need("entity");
      mutate((s, ws) => removeEntity(s, ws, id, actor(), now, o), (w) => `Đã gỡ ${id} khỏi workspace → r${w.revision}.`);
    } else fail(`entity add|edit|remove. ${usage}`);
    break;
  }
  case "relation": {
    const baseline = loadBaseline();
    const o = { baseline, note: values.note };
    if (sub === "add") {
      const d = readJson<RelationDraft>(need("file"), "--file");
      mutate((s, ws) => addRelation(s, ws, d, actor(), now, o), (w) => { const r = w.relations[w.relations.length - 1]; return `Đã thêm ${r.id} (${r.origin}, ${r.status}) → r${w.revision}.`; });
    } else if (sub === "edit") {
      const id = need("relation");
      const p = readJson<Partial<RelationDraft>>(need("file"), "--file");
      mutate((s, ws) => editRelation(s, ws, id, p, actor(), now, o), (w) => `${id} → r${w.revision}; chạy lại validate.`);
    } else if (sub === "remove") {
      const id = need("relation");
      mutate((s, ws) => removeRelation(s, ws, id, actor(), now, o), (w) => `Đã gỡ ${id} → r${w.revision}.`);
    } else fail(`relation add|edit|remove. ${usage}`);
    break;
  }
  case "review": {
    const to = need("to") as "accepted" | "rejected" | "needs_clarification";
    if (!["accepted", "rejected", "needs_clarification"].includes(to)) fail("--to phải là accepted, rejected hoặc needs_clarification");
    const list = ids(need("items"));
    mutate((s, ws) => reviewDataItems(s, ws, list, to, actor(), now, values.note),
      (w) => `Đã đặt ${list.join(", ")} → ${to} (${w.status}, r${w.revision}).`);
    break;
  }
  case "start-review": {
    mutate((s, ws) => startReview(s, ws, actor(), now), (w) => `${w.id} → ${w.status} (r${w.revision}); reviewer duyệt bằng lệnh review.`);
    break;
  }
  case "layout": {
    const l = readJson<Partial<ErdLayout>>(need("file"), "--file");
    mutate((s, ws) => setLayout(s, ws, l, actor(), now), (w) => `Bố cục: ${Object.keys(w.layout.positions).length} vị trí, ${w.layout.hidden.length} ẩn (không đổi revision).`);
    break;
  }
  case "physical": {
    const to = need("to");
    if (to !== "on" && to !== "off") fail("--to phải là on hoặc off");
    mutate((s, ws) => setPhysicalMapping(s, ws, to === "on", actor(), now), (w) => `Mapping vật lý: ${w.physical_mapping_enabled ? "bật" : "tắt"}.`);
    break;
  }
  case "mapping": {
    const d = readJson<MappingDraft>(need("file"), "--file");
    mutate((s, ws) => proposeMapping(s, ws, d, actor(), now, { baseline: loadBaseline(), note: values.note }),
      (w) => { const m = w.mappings[w.mappings.length - 1]; return `Đã thêm ${m.id}: ${m.entity_id} → ${m.data_store.id} (${m.origin}, ${m.status}).`; });
    break;
  }
  case "issues": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const l = dataModelIssues(s, loadDataModel(dir, need("id")), { baseline: loadBaseline(), scope: scopeOf() });
      if (values.json) return print(l);
      printIssues(l);
    });
    break;
  }
  case "erd": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const v = erdView(s, ws, { baseline: loadBaseline(), entities: values.entities ? ids(values.entities) : undefined, workspace_only: values["workspace-only"] });
      if (values.out) { noOverwrite(values.out); writeFileSync(values.out, v.content); }
      if (values.json) return print({ key: v.key, title: v.title, element_refs: v.element_refs.length, warnings: v.warnings, out: values.out });
      if (values.out) console.log(`Đã ghi ${v.key} (${v.element_refs.length} element) vào ${values.out}.`);
      else console.log(v.content);
      for (const w of v.warnings) console.error(`  ${w.rule_id} ${w.message}`);
    });
    break;
  }
  case "sync": {
    const dir = storeDir();
    const file = need("file");
    if (!existsSync(file)) fail(`Không có file ${file}.`);
    const content = readFileSync(file, "utf8");
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const l = checkErdSync(s, ws, content, { baseline: loadBaseline(), entities: values.entities ? ids(values.entities) : undefined, workspace_only: values["workspace-only"] });
      if (values.json) return print({ in_sync: !l.length, issues: l });
      console.log(l.length ? `ERD lệch model (${l.length}); sinh lại bằng erd.` : "ERD khớp model.");
      printIssues(l.length ? l : []);
    });
    break;
  }
  case "decision": {
    const dir = storeDir();
    const id = need("id");
    const x = { id: need("adr"), title: need("title"), decision: need("decision"), rationale: bars(need("rationale")), consequences: bars(values.consequences), entity_ids: ids(values.entities) };
    guard(() => {
      const s = loadStore(dir);
      const { workspace, decision } = recordDataDecision(s, loadDataModel(dir, id), x, actor(), now);
      saveDataModel(dir, workspace);
      saveStore(dir, s);
      if (values.json) return print(decision);
      console.log(`Đã ghi ${decision.id} (${decision.status}) cho ${workspace.id}.`);
    });
    break;
  }
  case "diff": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const d = diffDataModel(s, ws, revOf(values.from, "base"), revOf(values.to, ws.revision));
      if (values.json) return print(d);
      console.log(`${d.from} → ${d.to}`);
      for (const k of d.entities.added) console.log(`  + ${k}`);
      for (const k of d.entities.removed) console.log(`  - ${k}`);
      for (const k of d.entities.changed) console.log(`  ~ ${k}`);
      for (const a of d.attributes) console.log(`    ${a.entity_id}: +[${a.added.join(",")}] -[${a.removed.join(",")}] ~[${a.changed.join(",")}]`);
      for (const k of d.relations.added) console.log(`  + rel ${k}`);
      for (const k of d.relations.removed) console.log(`  - rel ${k}`);
      for (const k of d.relations.changed) console.log(`  ~ rel ${k}`);
    });
    break;
  }
  case "export": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const x = exportDataModel(s, ws, { baseline: loadBaseline(), scope: scopeOf(), entities: values.entities ? ids(values.entities) : undefined, workspace_only: values["workspace-only"] });
      if (values.out) {
        noOverwrite(values.out);
        writeFileSync(values.out, JSON.stringify(x, null, 2) + "\n");
        if (!values.json) return console.log(`Đã xuất ${x.data.data_entities.length} DataEntity, ${x.data.relationships.length} relationship (${x.workspace.scope}) vào ${values.out}.`);
      }
      print(x);
    });
    break;
  }
  case "propose": {
    const dir = storeDir();
    guard(async () => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const baseline = loadBaseline();
      const a = actor();
      const r = proposeFromConcepts(s, ws, a, now, baseline);
      let out = r.workspace;
      const added = [...r.added], rejected = [...r.rejected], warnings = [...r.warnings];
      const { config } = loadLlmConfig(dir, process.env);
      const llm = values["no-llm"] ? undefined : createLlmClient(config, process.env);
      if (!values["no-llm"] && config.provider !== "none" && !llm) console.error("Cảnh báo: có cấu hình AI nhưng không tạo được client (thiếu key?); chỉ chạy tất định.");
      if (llm) {
        const x = await aiProposeDataModel(s, out, inputs(dir, ws).set, a, now, { llm, baseline });
        out = x.workspace; added.push(...x.added); rejected.push(...x.rejected); warnings.push(...x.warnings);
      }
      saveDataModel(dir, out);
      saveStore(dir, s);
      if (values.json) return print({ added, rejected, warnings });
      console.log(`Đã thêm ${added.length} mục (origin ai, proposed): ${added.join(", ") || "-"}. SA review bằng lệnh review.`);
      for (const x of rejected) console.log(`  loại đề xuất #${x.index}: ${x.reason}`);
      for (const w of warnings) console.log(`  cảnh báo: ${w}`);
    });
    break;
  }
  case "validate": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const { workspace, validation: v } = validateDataModel(s, loadDataModel(dir, need("id")), actor(), { baseline: loadBaseline(), now });
      saveDataModel(dir, workspace);
      saveStore(dir, s);
      if (values.json) return print(v);
      const errs = v.report.findings.filter((f) => f.severity === "ERROR");
      console.log(`${workspace.id} r${v.revision}: ${v.report.findings.length} finding (${errs.length} ERROR), ${v.issues.length} issue.`);
      for (const f of errs.slice(0, 20)) console.log(`  ${f.rule_id} ERROR   ${f.message}`);
      printIssues(v.issues);
    });
    break;
  }
  case "submit": {
    const dir = storeDir();
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const { workspace, candidate } = submitDataModel(s, ws, actor(), now, { candidate_id: values.candidate });
      if (candidateExists(dir, candidate.id)) throw new GovernanceError("conflict", `Candidate ${candidate.id} đã có; không ghi đè.`);
      saveCandidate(dir, candidate);
      saveDataModel(dir, workspace);
      saveStore(dir, s);
      if (values.json) return print({ workspace: workspace.id, status: workspace.status, candidate: candidate.id });
      console.log(`${ws.id} → submitted. Đã mở ${candidate.id} trên ${candidate.base_version}; tiếp tục bằng npm run review (URD-06) rồi approval/publish (URD-07).`);
    });
    break;
  }
  case "check": {
    const dir = storeDir();
    if (!!values.design !== !!values.option) fail("--design và --option phải đi cùng nhau.");
    guard(() => {
      const s = loadStore(dir);
      const ws = loadDataModel(dir, need("id"));
      const { set, ctx } = inputs(dir, ws);
      const option = values.design ? optionRef(dir, values.design, values.option!) : undefined;
      const reasons = dataModelStaleness(s, ws, set, ctx, option);
      const out = markDataModelStale(s, ws, reasons, actor(), now);
      if (out !== ws) { saveDataModel(dir, out); saveStore(dir, s); }
      if (values.json) return print({ id: ws.id, status: out.status, reasons });
      console.log(reasons.length ? `${ws.id} stale: ${reasons.join("; ")}. Tạo workspace mới.` : `${ws.id} còn khớp requirement, context, baseline${option ? " và option" : ""}.`);
    });
    break;
  }
  default:
    fail(usage);
}
