#!/usr/bin/env -S npx tsx
// sa-project <lệnh> … : URD-01 quản lý project và workspace, trên store của sa-baseline (URD-07).
// Thông tin project và scope lưu ở <store>/project.json [đề xuất]; thành viên là grant trong store.json.
// Mọi lệnh cần --store <dir> và --actor <principal id>; --actor-kind human|ai_workflow|system (mặc định human).
// Quản trị project (update, member-*, status) cần người có grant project_owner [đề xuất, cần ADR].
//   create          --id … --name … --domain … [--description …] [--objective …]… [--owner …]
//                   [--system …]… [--application …]… [--flow …]… [--env …]… [--limit …]…
//                   [--member <principal>:<role>]… [--template <file.json>] [--json]      FR-01.01..01.04, 01.09
//                   (không chạy nếu --store đã có store.json hoặc project.json)
//   show            [--json]                                                              FR-01.02/01.03
//   update          [--name …] [--domain …] [--description …] [--objective …]… [--owner …] [--rationale …]   FR-01.02
//   scope           [--system …]… [--application …]… [--flow …]… [--env …]… [--limit …]… [--rationale …]  FR-01.03
//   member-add      --principal … --role … [--permissions p,p] [--expires <ISO>] [--principal-kind …]     FR-01.04
//   member-revoke   --grant G-… --rationale …                                             FR-01.04
//   members         [--all] [--json]                                                      FR-01.04
//   status          --to active|on-hold|completed|archived [--rationale …]                FR-01.07
//   template-export --out <file.json> --template-id … --template-name …                   FR-01.09 (không ghi đè --out)
//   summary         [--json]                                                              FR-01.05/01.06
//   links           [--json]                                                              FR-01.06 tài nguyên gắn sai project
// Exit: 0 thành công, 1 bị chặn (quyền, trạng thái) hoặc links có lỗi, 2 sai tham số.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GovernanceError, loadStore, saveStore, type Actor, type ActorKind, type BaselineStore } from "./baseline-ops.ts";
import {
  addMember, checkTemplate, createProject, linkIssues, listMembers, loadProject, PROJECT_STATUSES, projectExists, revokeMember,
  saveProject, setScope, setStatus, templateFrom, updateProject, viewProject, workspaceSummary,
  type MemberInput, type ProjectFile, type ProjectPatch, type ProjectStatus, type ProjectTemplate, type ScopeInput,
} from "./project-ops.ts";
import type { Permission, ProjectRole } from "./baseline-ops.ts";

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    store: { type: "string" }, id: { type: "string" }, name: { type: "string" }, domain: { type: "string" },
    description: { type: "string" }, objective: { type: "string", multiple: true }, owner: { type: "string" },
    system: { type: "string", multiple: true }, application: { type: "string", multiple: true }, flow: { type: "string", multiple: true },
    env: { type: "string", multiple: true }, limit: { type: "string", multiple: true }, member: { type: "string", multiple: true },
    template: { type: "string" }, principal: { type: "string" }, role: { type: "string" }, permissions: { type: "string" },
    expires: { type: "string" }, "principal-kind": { type: "string", default: "human" }, grant: { type: "string" },
    to: { type: "string" }, rationale: { type: "string" }, out: { type: "string" }, "template-id": { type: "string" },
    "template-name": { type: "string" }, all: { type: "boolean", default: false },
    actor: { type: "string" }, "actor-kind": { type: "string", default: "human" }, json: { type: "boolean", default: false },
  },
});

const usage = "Cách dùng: npm run project -- create|show|update|scope|member-add|member-revoke|members|status|template-export|summary|links … (xem đầu file src/project-cli.ts)";
const fail = (msg: string, code = 2): never => { console.error(msg); process.exit(code); };
const need = (k: keyof typeof values) => (values[k] as string | undefined) ?? fail(`Thiếu --${k}. ${usage}`);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const now = new Date();
const KINDS = ["human", "ai_workflow", "system"];

function actor(): Actor {
  const kind = values["actor-kind"] as ActorKind;
  if (!KINDS.includes(kind)) fail(`--actor-kind không hợp lệ: ${kind}`);
  return { id: need("actor"), kind };
}
function scopeInput(): ScopeInput {
  const sc: ScopeInput = {};
  if (values.system) sc.systems = values.system;
  if (values.application) sc.applications = values.application;
  if (values.flow) sc.business_flows = values.flow;
  if (values.env) sc.environments = values.env;
  if (values.limit) sc.limits = values.limit;
  return sc;
}
function guard(f: () => void) {
  try { f(); } catch (e) {
    if (e instanceof GovernanceError) {
      if (values.json) print({ error: e.code, message: e.message, detail: e.detail });
      else console.error(`[${e.code}] ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
}
// load store + project.json → thao tác → lưu cả hai. Lỗi quản trị → exit 1, không ghi gì.
function run(write: boolean, f: (s: BaselineStore, pf: ProjectFile, dir: string) => void) {
  const dir = need("store");
  if (!existsSync(resolve(dir, "store.json"))) fail(`Chưa có store ở ${dir}. Chạy npm run project -- create trước.`, 1);
  guard(() => {
    const s = loadStore(dir);
    const pf = loadProject(dir, s);
    f(s, pf, dir);
    if (write) { saveProject(dir, s, pf); saveStore(dir, s); }
  });
}

switch (cmd) {
  case "create": {
    const dir = need("store");
    if (existsSync(resolve(dir, "store.json")) || projectExists(dir)) fail(`${dir} đã có store hoặc project.json; không ghi đè.`, 1);
    const members = (values.member ?? []).map((m) => {
      const [principal_id, role] = m.split(":");
      if (!principal_id || !role) fail(`--member phải dạng <principal>:<role>, nhận: ${m}`);
      return { principal_id, role: role as ProjectRole };
    });
    let template: ProjectTemplate | undefined;
    if (values.template) {
      let raw: unknown;
      try { raw = JSON.parse(readFileSync(values.template, "utf8")); } catch (e) { fail(`Không đọc được --template: ${(e as Error).message}`); }
      guard(() => { template = checkTemplate(raw); });
    }
    const a = actor();
    guard(() => {
      const { store, file } = createProject({
        id: need("id"), name: values.name as string, business_domain: values.domain as string, description: values.description,
        objectives: values.objective, owner: values.owner, scope: scopeInput(), members,
      }, a, now, template);
      mkdirSync(dir, { recursive: true });
      saveStore(dir, store);
      saveProject(dir, store, file);
      if (values.json) print(file);
      else console.log(`Đã tạo project ${file.project.id} (${file.project.status}), owner ${file.project.owner}, ${store.grants.length} grant. Store: ${dir}`);
    });
    break;
  }
  case "show":
    run(false, (s, pf) => {
      const v = viewProject(s, pf, actor(), now);
      if (values.json) return print(v);
      const p = v.project, sc = v.scope;
      console.log(`${p.id} · ${p.name} [${p.status}]  domain=${p.business_domain} owner=${p.owner}${p.template_id ? ` template=${p.template_id}` : ""}`);
      if (p.description) console.log(`  ${p.description}`);
      if (p.objectives?.length) console.log(`  mục tiêu: ${p.objectives.join("; ")}`);
      for (const k of ["systems", "applications", "business_flows", "environments", "limits"] as const)
        if (sc[k].length) console.log(`  ${k}: ${sc[k].join(", ")}`);
      console.log(`  thành viên active: ${v.members.length}`);
    });
    break;
  case "update":
    run(true, (s, pf) => {
      const patch: ProjectPatch = {};
      if (values.name !== undefined) patch.name = values.name;
      if (values.domain !== undefined) patch.business_domain = values.domain;
      if (values.description !== undefined) patch.description = values.description;
      if (values.objective) patch.objectives = values.objective;
      if (values.owner !== undefined) patch.owner = values.owner;
      if (!Object.keys(patch).length) fail(`update cần ít nhất một trong --name --domain --description --objective --owner.`);
      const p = updateProject(s, pf, patch, actor(), now, values.rationale);
      console.log(`Đã cập nhật ${p.id}.`);
    });
    break;
  case "scope":
    run(true, (s, pf) => {
      const sc = scopeInput();
      if (!Object.keys(sc).length) fail(`scope cần ít nhất một --system/--application/--flow/--env/--limit.`);
      const r = setScope(s, pf, sc, actor(), now, values.rationale);
      if (values.json) print(r); else console.log(`Đã cập nhật scope của ${r.project_id}.`);
    });
    break;
  case "member-add":
    run(true, (s, pf) => {
      const pk = values["principal-kind"] as ActorKind;
      if (!KINDS.includes(pk)) fail(`--principal-kind không hợp lệ: ${pk}`);
      const m: MemberInput = { principal_id: need("principal"), role: need("role") as ProjectRole, principal_kind: pk };
      if (values.permissions) m.permissions = values.permissions.split(",").map((x) => x.trim()).filter(Boolean) as Permission[];
      if (values.expires) m.expires_at = values.expires;
      const g = addMember(s, pf, m, actor(), now);
      if (values.json) print(g); else console.log(`Đã cấp ${g.id}: ${g.principal_id} → ${g.role}${g.expires_at ? ` (hết hạn ${g.expires_at})` : ""}.`);
    });
    break;
  case "member-revoke":
    run(true, (s, pf) => {
      const g = revokeMember(s, pf, need("grant"), actor(), now, need("rationale"));
      console.log(`Đã thu hồi ${g.id} (${g.principal_id}, ${g.role}); grant giữ lại để truy vết.`);
    });
    break;
  case "members":
    run(false, (s) => {
      const ms = listMembers(s, actor(), now, values.all);
      if (values.json) return print(ms);
      for (const m of ms) console.log(`${m.id}  ${m.principal_id.padEnd(12)} ${m.role.padEnd(14)} ${m.active ? "active" : "inactive"}  ${m.effective_permissions.join(",")}`);
    });
    break;
  case "status":
    run(true, (s, pf) => {
      const to = need("to") as ProjectStatus;
      if (!PROJECT_STATUSES.includes(to)) fail(`--to phải là ${PROJECT_STATUSES.join("|")}`);
      const p = setStatus(s, pf, to, actor(), now, values.rationale);
      console.log(`${p.id} → ${p.status}.`);
    });
    break;
  case "template-export":
    run(false, (s, pf) => {
      const out = need("out");
      if (existsSync(out)) fail(`${out} đã tồn tại; không ghi đè.`);
      viewProject(s, pf, actor(), now);
      const t = templateFrom(pf, need("template-id"), need("template-name"));
      writeFileSync(out, JSON.stringify(t, null, 2) + "\n");
      console.log(`Đã ghi template ${t.id} vào ${out}.`);
    });
    break;
  case "summary":
    run(false, (s, _pf, dir) => {
      const w = workspaceSummary(dir, s, actor(), now);
      if (values.json) return print(w);
      console.log(`Workspace ${w.project_id}`);
      console.log(`  nguồn: ${w.sources.total} ${JSON.stringify(w.sources.by_ingest_status)}`);
      console.log(`  discovery: run cuối ${w.discovery.last_run_id ?? "-"}, assertion mở ${w.discovery.open_assertions}`);
      console.log(`  model: version ${w.model.current_version ?? "-"}, change set chờ ${w.model.candidate_change_sets}`);
      console.log(`  validation: ${w.validation.last_report_id ?? "-"} (${w.validation.errors} error, ${w.validation.warnings} warning)`);
      console.log(`  review: ${w.review.pending_items} mục chờ`);
      console.log(`  baseline approved: ${w.baseline.latest_approved_version ?? "-"}`);
    });
    break;
  case "links":
    run(false, (s, _pf, dir) => {
      const issues = linkIssues(dir, s, actor(), now);
      if (values.json) print(issues);
      else if (!issues.length) console.log(`Mọi tài nguyên đều thuộc ${s.project_id}.`);
      else for (const i of issues) console.log(`${i.kind} ${i.id} mang project_id=${i.project_id}`);
      if (issues.length) process.exitCode = 1;
    });
    break;
  default:
    fail(usage);
}
