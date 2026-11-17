// SA Workbench UI on top of the BFF. Layout and CSS come from the UI-context prototype; every
// number, finding, change and diagram shown here comes from /api. Steps that need R2 skills
// (requirements, context, options, gates, export) have no backend yet and say so.
import "./viewer.js";
import {
  api,
  ApiError,
  setAuth,
  type AuditDto,
  type BaselineDto,
  type BaselineVerifyDto,
  type DecisionAction,
  type DecisionDto,
  type DecisionListDto,
  type ProposeDecisionBody,
  type GovernanceDto,
  type ItemState,
  type ItemVerdict,
  type ReviewAction,
  type ChangeDto,
  type ChangeReportDto,
  type ChangeSetDto,
  type ChangeSetSummaryDto,
  type DiffDto,
  type AiStatusDto,
  type DiscoveryDto,
  type DocStatusDto,
  type FindingDto,
  type ModelDto,
  type Profile,
  type ProjectBody,
  type ProjectDto,
  type ProjectStatus,
  type ValidationDto,
  type ViewDto,
  type WorkspaceDto,
} from "./api.js";
import { downloadPreview, readHandoff, resultView, saveHandoff, type ResultTab } from "./results.js";

// Pinned exact version; loaded on first diagram only.
const MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";

type StepId = "src" | "req" | "g1" | "ctx" | "opt" | "g2" | "model" | "assess" | "deliv" | "g3" | "export";
type Step = { id: StepId; n?: number; t: string; u?: string; gate?: boolean };
const STEPS: Step[] = [
  { id: "src", n: 0, t: "Nguồn đầu vào", u: "đọc mã nguồn, tài liệu" },
  { id: "req", n: 1, t: "Requirement Set", u: "URD-08" },
  { id: "g1", t: "G1 · Xác nhận yêu cầu", gate: true },
  { id: "ctx", n: 2, t: "Context Package", u: "URD-09" },
  { id: "opt", n: 3, t: "Phương án & ADR", u: "ghi quyết định thiết kế" },
  { id: "g2", t: "G2 · Chọn phương án", gate: true },
  { id: "model", n: 4, t: "Duyệt đề xuất & sơ đồ", u: "nhận/loại, duyệt, ghi vào model" },
  { id: "assess", n: 5, t: "Kiểm tra model", u: "tìm chỗ thiếu, sai" },
  { id: "deliv", n: 6, t: "Sinh tài liệu", u: "SAD, sơ đồ, ERD, RTM" },
  { id: "g3", t: "G3 · Chốt phiên bản", u: "baseline, nhật ký", gate: true },
  { id: "export", n: 7, t: "Xuất cho hội đồng" },
];

// What each step without a backend still needs, shown instead of mock data.
const PENDING: Partial<Record<StepId, [string, string, string]>> = {
  req: ["Bước 1 · URD-08", "Requirement Set", "Cần skill req-analyze (LLM) để tách yêu cầu và NFR từ BRD/URD, kèm evidence."],
  g1: ["Cổng duyệt của con người", "G1 · Xác nhận Requirement Set", "Cần Requirement Set (bước 1) và audit log phê duyệt."],
  ctx: ["Bước 2 · URD-09", "Architecture Context Package", "Cần nguồn baseline (CMDB, API catalog) và skill tra cứu context."],
  g2: ["Cổng duyệt của con người", "G2 · Chọn phương án", "Cần phương án (bước 3) và audit log phê duyệt."],
  export: ["Bước 7 · Hội đồng kiến trúc", "Xuất slide trình hội đồng", "Cần bộ dựng deck (PPTX/PDF) từ model, ADR và RTM."],
};

const VIEW_TABS: [string, string][] = [
  ["V01", "V01 · Application"],
  ["V02", "V02 · Integration"],
  ["V03", "V03 · Service capability"],
  ["V04", "V04 · Deployment"],
  ["V05", "V05 · Sequence"],
  ["V06", "V06 · Logical ERD"],
];

type Sel = { t: "chg" | "find" | "deliv" | "adr"; id: string };
type LogEntry = { t: string; kind: "sa" | "sys" | "bad"; text: string };

const S = {
  workspaces: [] as WorkspaceDto[],
  ws: "",
  step: "src" as StepId,
  model: undefined as ModelDto | undefined,
  modelError: "",
  profile: "draft" as Profile,
  validation: undefined as ValidationDto | undefined,
  sevFilter: "all" as "all" | "ERROR" | "WARN" | "INFO",
  changeSets: [] as ChangeSetSummaryDto[],
  cs: undefined as ChangeSetDto | undefined,
  report: undefined as ChangeReportDto | undefined,
  viewTab: "V01",
  views: {} as Record<string, ViewDto | string>,
  docs: undefined as DocStatusDto | undefined,
  discovery: undefined as DiscoveryDto | undefined,
  resultTab: "found" as ResultTab,
  aiStatus: undefined as AiStatusDto | undefined,
  srcInput: "",
  csIdInput: "",
  srcError: "",
  sel: undefined as Sel | undefined,
  itab: "detail" as "detail" | "log",
  log: [] as LogEntry[],
  busy: false,
  /** Declared reviewer identity (no SSO yet); remembered per browser. */
  actor: readActor(),
  token: readToken(),
  rationale: "",
  governance: undefined as GovernanceDto | undefined,
  baselines: [] as BaselineDto[],
  verify: {} as Record<number, BaselineVerifyDto | string>,
  /** Last baseline-vs-current comparison, or the error text. */
  diff: undefined as DiffDto | string | undefined,
  audit: undefined as AuditDto | undefined,
  decisions: undefined as DecisionListDto | undefined,
  /** Typed values of the propose-ADR form, kept across re-renders. */
  adrDraft: {} as Record<string, string>,
  /** ADR shown in full under the list. */
  adrSel: undefined as string | undefined,
  /** `<ws>/project.yaml` with its PRJ-* findings, or the load error. */
  project: undefined as ProjectDto | string | undefined,
  projectEdit: false,
};
setAuth({ actor: S.actor, token: S.token });

function readActor(): string {
  try {
    return localStorage.getItem("archi.actor") ?? "";
  } catch {
    return "";
  }
}
function saveActor(v: string) {
  try {
    localStorage.setItem("archi.actor", v);
  } catch {
    /* storage unavailable: keep it for this session only */
  }
  setAuth({ actor: v, token: S.token });
}
/** Bearer token, only when the BFF runs with ARCHI_TOKENS_FILE. Kept per tab (sessionStorage), never in localStorage. */
function readToken(): string {
  try {
    return sessionStorage.getItem("archi.token") ?? "";
  } catch {
    return "";
  }
}
function saveToken(v: string) {
  try {
    if (v) sessionStorage.setItem("archi.token", v);
    else sessionStorage.removeItem("archi.token");
  } catch {
    /* storage unavailable */
  }
  setAuth({ actor: S.actor, token: v });
}

/* ============ UTILITIES ============ */
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const now = () => new Date().toTimeString().slice(0, 5);
const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e));

function log(kind: LogEntry["kind"], text: string) {
  S.log.unshift({ t: now(), kind, text });
}

let toastTimer: number | undefined;
function toast(m: string) {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("on"), 2600);
}

const ST_VN: Record<string, string> = {
  proposed: "Đề xuất",
  in_review: "Chờ duyệt",
  reviewed: "Đã review",
  approved: "Đã duyệt",
  applied: "Đã áp dụng",
  rejected: "Đã loại",
  accepted: "Đã chấp nhận",
  superseded: "Bị thay thế",
  open: "Mở",
  current: "Mới nhất",
  stale: "Đã cũ",
  new: "Chưa sinh",
  obsolete: "Thừa",
  pass: "pass",
  warn: "warn",
  fail: "fail",
  unchecked: "chưa check",
  draft: "draft",
  review: "review",
};
const pill = (s: string) => `<span class="pill p-${esc(s)}">${esc(ST_VN[s] ?? s)}</span>`;
const head = (eb: string, t: string, p: string, act = "") =>
  `<div class="vhead"><div><span class="eb">${eb}</span><h2>${t}</h2>${p ? `<p>${p}</p>` : ""}</div><div class="act">${act}</div></div>`;
const banner = (title: string, text: string, bad = false) =>
  `<div class="banner ${bad ? "badb" : ""}"><b>${esc(title)}</b> ${esc(text)}</div>`;
const stat = (label: string, value: string | number, color?: string, note?: string) =>
  `<div class="stat"><span>${esc(label)}</span><b${color ? ` style="color:${color}"` : ""}>${esc(value)}</b>${note ? `<small>${esc(note)}</small>` : ""}</div>`;
const diffHtml = (d: string) =>
  d
    .split("\n")
    .map((l) => (l.startsWith("+ ") ? `<span class="a">${esc(l)}</span>` : l.startsWith("- ") ? `<span class="d">${esc(l)}</span>` : esc(l)))
    .join("\n");
const short = (fp?: string) => (fp ? fp.slice(0, 10) : "—");

/* ============ DATA LOADING ============ */
async function guard<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
  S.busy = true;
  render();
  try {
    return await fn();
  } catch (e) {
    log("bad", `${label}: ${errMsg(e)}`);
    toast(`${label}: ${errMsg(e)}`);
    return undefined;
  } finally {
    S.busy = false;
    render();
  }
}

async function loadWorkspace(id: string) {
  S.ws = id;
  S.model = undefined;
  S.modelError = "";
  S.validation = undefined;
  S.changeSets = [];
  S.cs = undefined;
  S.report = undefined;
  S.views = {};
  S.docs = undefined;
  S.discovery = undefined;
  S.sel = undefined;
  S.governance = undefined;
  S.baselines = [];
  S.verify = {};
  S.diff = undefined;
  S.audit = undefined;
  S.decisions = undefined;
  S.adrDraft = {};
  S.adrSel = undefined;
  S.project = undefined;
  S.projectEdit = false;
  try {
    S.model = await api.model(id);
    S.profile = (["draft", "review", "approved"] as const).find((p) => p === S.model!.lifecycle) ?? "draft";
  } catch (e) {
    S.modelError = errMsg(e);
  }
  await Promise.all([refreshValidation(), refreshChangeSets(), refreshDocs(), refreshGovernance(), refreshDecisions(), refreshProject()]);
  log("sys", `Mở workspace ${id}`);
}

async function refreshProject() {
  try {
    S.project = await api.project(S.ws);
  } catch (e) {
    S.project = errMsg(e);
  }
}

const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = { active: "đang làm", "on-hold": "tạm dừng", completed: "hoàn thành", archived: "lưu trữ" };

/** Project metadata (owner, scope, status) from project.yaml; editable by the owner or an approver. */
function projectPanel(): string {
  const v = S.project;
  if (v === undefined) return "";
  if (typeof v === "string") return banner("Không đọc được project.yaml.", v, true);
  const p = v.project;
  const findings = v.findings.length
    ? `<ul class="src">${v.findings.map((f) => `<li><span class="sev ${f.severity === "ERROR" ? "ERROR" : "WARN"}">${f.severity === "ERROR" ? "ERROR" : "WARN"}</span> <span class="mono">${esc(f.ruleId)}</span> ${esc(f.message)}</li>`).join("")}</ul>`
    : "";
  if (p && !S.projectEdit) {
    const list = (xs: string[]) => (xs.length ? xs.map(esc).join(", ") : "—");
    const frozen = p.status === "completed" || p.status === "archived";
    return `<div class="panel" style="margin-top:0"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <b>Project ${esc(p.name)} <span class="mono">(${esc(p.id)})</span></b>${pill(p.status)}
      <button class="btn sm" data-a="prj-edit">Sửa</button></div>
      <dl class="kv"><dt>Owner</dt><dd class="mono">${esc(p.owner)}</dd><dt>Trạng thái</dt><dd>${PROJECT_STATUS_LABEL[p.status]}</dd>
      <dt>Domain</dt><dd>${esc(p.businessDomain ?? "—")}</dd><dt>Mô tả</dt><dd>${esc(p.description ?? "—")}</dd>
      <dt>Mục tiêu</dt><dd>${list(p.objectives)}</dd><dt>System</dt><dd class="mono">${list(p.scope.systems)}</dd>
      <dt>Application</dt><dd class="mono">${list(p.scope.applications)}</dd><dt>Flow</dt><dd class="mono">${list(p.scope.flows)}</dd>
      <dt>Môi trường</dt><dd>${list(p.scope.environments)}</dd><dt>Giới hạn khảo sát</dt><dd>${list(p.scope.constraints)}</dd>
      <dt>Cập nhật</dt><dd class="mono">${esc(p.updatedBy ?? p.createdBy ?? "—")} ${esc(p.updatedAt ?? p.createdAt ?? "")}</dd></dl>
      ${frozen ? `<p class="src">Project đã ${PROJECT_STATUS_LABEL[p.status]}: chỉ đọc, mọi thay đổi model, change set và baseline bị từ chối. Owner hoặc approver có thể mở lại (đổi trạng thái, cần lý do).</p>` : ""}${findings}</div>`;
  }
  if (!p && !S.projectEdit)
    return `<div class="panel" style="margin-top:0;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      <span><b>Thông tin dự án</b> <span class="src">(tuỳ chọn, không cần để quét nguồn)</span>: chưa khai báo người phụ trách và phạm vi. Các thông tin này chỉ dùng cho quản trị và tài liệu.</span>
      <button class="btn sm" data-a="prj-edit" style="margin-left:auto">Khai báo</button></div>`;
  const val = (x?: string) => esc(x ?? "");
  const arr = (xs?: string[], sep = "\n") => esc((xs ?? []).join(sep));
  const status = p?.status ?? "active";
  return `<div class="panel" style="margin-top:0">${p ? "" : `<p class="src">Khai báo thông tin cho dự án <b>${esc(S.ws)}</b> đang chọn (không tạo dự án mới). Người phụ trách phải là người, không phải công cụ hay AI.</p>`}
    <form class="form" data-form="project">
      ${p ? `<label>Mã project<input type="text" value="${val(p.id)}" disabled></label>` : `<label>Mã project (trùng metadata.id của model)<input type="text" name="id" value="${val(S.model?.id)}" required pattern="[A-Za-z0-9][A-Za-z0-9_\\-]*"></label>`}
      <label>Tên<input type="text" name="name" value="${val(p?.name)}" required></label>
      <label>Owner<input type="text" name="owner" value="${val(p?.owner ?? S.actor)}" required></label>
      <label>Trạng thái<select name="status">${(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => `<option value="${s}" ${s === status ? "selected" : ""}>${PROJECT_STATUS_LABEL[s]}</option>`).join("")}</select></label>
      <label>Domain nghiệp vụ<input type="text" name="domain" value="${val(p?.businessDomain)}"></label>
      <label class="full" style="flex-direction:column;align-items:stretch">Mô tả<textarea rows="2" name="description">${val(p?.description)}</textarea></label>
      <label class="full" style="flex-direction:column;align-items:stretch">Mục tiêu (mỗi dòng một mục)<textarea rows="2" name="objectives">${arr(p?.objectives)}</textarea></label>
      <label>System trong phạm vi (mã, cách nhau bởi dấu phẩy)<input type="text" name="systems" value="${arr(p?.scope.systems, ", ")}"></label>
      <label>Application<input type="text" name="applications" value="${arr(p?.scope.applications, ", ")}"></label>
      <label>Flow<input type="text" name="flows" value="${arr(p?.scope.flows, ", ")}"></label>
      <label>Môi trường<input type="text" name="environments" value="${arr(p?.scope.environments, ", ")}" placeholder="vd. prod, dr"></label>
      <label class="full" style="flex-direction:column;align-items:stretch">Giới hạn khảo sát (mỗi dòng một mục)<textarea rows="2" name="constraints">${arr(p?.scope.constraints)}</textarea></label>
      <label class="full">Lý do (bắt buộc khi đổi trạng thái hoặc owner)<input type="text" name="rationale"></label>
      <div class="full"><button class="btn pri" type="submit" ${S.busy ? "disabled" : ""}>Lưu thông tin</button>
      <button class="btn" type="button" data-a="prj-cancel">Huỷ</button>
      <span class="src">Người thực hiện: <span class="mono">${esc(S.actor || "chưa nhập (nhập ở bước 4 hoặc G3)")}</span></span></div>
    </form>${findings}</div>`;
}

async function saveProject(form: HTMLFormElement) {
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  const f = new FormData(form);
  const s = (k: string) => String(f.get(k) ?? "").trim();
  const commaList = (k: string) => s(k).split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  const lineList = (k: string) => s(k).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const existing = typeof S.project === "object" ? S.project.project : undefined;
  const body: ProjectBody = {
    actor,
    name: s("name"),
    owner: s("owner"),
    status: s("status") as ProjectStatus,
    ...(s("domain") ? { business_domain: s("domain") } : {}),
    ...(s("description") ? { description: s("description") } : {}),
    objectives: lineList("objectives"),
    scope: { systems: commaList("systems"), applications: commaList("applications"), flows: commaList("flows"), environments: commaList("environments"), constraints: lineList("constraints") },
    ...(s("rationale") ? { rationale: s("rationale") } : {}),
  };
  await guard(existing ? "Cập nhật project" : "Tạo project", async () => {
    try {
      if (existing) {
        const r = await api.updateProject(S.ws, body);
        toast(r.changed?.length ? `Đã cập nhật: ${r.changed.join(", ")}` : "Không có gì thay đổi");
        log("sa", `Cập nhật project ${existing.id} bởi ${actor}${r.changed?.length ? `: ${r.changed.join(", ")}` : ""}`);
      } else {
        await api.createProject(S.ws, { ...body, id: s("id") });
        toast("Đã tạo project.yaml");
        log("sa", `Tạo project ${s("id")} bởi ${actor}`);
      }
      S.projectEdit = false;
    } catch (e) {
      throw new Error(governanceMessage(e));
    } finally {
      await Promise.all([refreshProject(), refreshGovernance()]);
    }
  });
}

async function refreshDecisions() {
  try {
    S.decisions = await api.decisions(S.ws);
  } catch (e) {
    S.decisions = undefined;
    log("bad", `ADR: ${errMsg(e)}`);
  }
}

async function refreshGovernance() {
  try {
    [S.governance, S.baselines, S.audit] = await Promise.all([api.governance(S.ws), api.baselines(S.ws), api.audit(S.ws)]);
  } catch (e) {
    log("bad", `Governance: ${errMsg(e)}`);
  }
}

async function refreshValidation() {
  try {
    S.validation = await api.validate(S.ws, S.profile);
  } catch (e) {
    S.validation = undefined;
    log("bad", `Validation: ${errMsg(e)}`);
  }
}
async function refreshChangeSets() {
  try {
    S.changeSets = await api.changeSets(S.ws);
  } catch (e) {
    log("bad", `Change set: ${errMsg(e)}`);
  }
}
async function refreshDocs() {
  try {
    S.docs = await api.docStatus(S.ws);
  } catch (e) {
    S.docs = undefined;
    log("bad", `Tài liệu: ${errMsg(e)}`);
  }
}
async function ensureView(viewId: string) {
  if (S.views[viewId] !== undefined) return;
  try {
    S.views[viewId] = await api.view(S.ws, viewId);
  } catch (e) {
    S.views[viewId] = errMsg(e);
  }
  render();
}

/** After the model changed on disk: everything derived from it is reloaded. */
async function refreshAfterModelChange() {
  S.views = {};
  try {
    S.model = await api.model(S.ws);
  } catch (e) {
    S.modelError = errMsg(e);
  }
  await Promise.all([refreshValidation(), refreshChangeSets(), refreshDocs(), refreshGovernance()]);
}

/* ============ MERMAID ============ */
type Mermaid = {
  initialize(c: object): void;
  render(id: string, src: string): Promise<{ svg: string }>;
};
let mermaidP: Promise<Mermaid> | undefined;
const svgCache = new Map<string, string>();
let mseq = 0;

function loadMermaid(): Promise<Mermaid> {
  mermaidP ??= import(/* @vite-ignore */ MERMAID_URL as string).then((m: { default: Mermaid }) => {
    m.default.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      flowchart: { htmlLabels: false },
      themeVariables: {
        fontFamily: "IBM Plex Sans, system-ui, sans-serif",
        fontSize: "13px",
        primaryColor: "#eef3fb",
        primaryBorderColor: "#1e4c9a",
        primaryTextColor: "#16202c",
        lineColor: "#5a6676",
      },
    });
    return m.default;
  });
  return mermaidP;
}

const diagramSrc: string[] = [];
async function fillDiagrams(root: HTMLElement) {
  const els = [...root.querySelectorAll<HTMLElement>("[data-mmd]")];
  if (!els.length) return;
  let mermaid: Mermaid;
  try {
    mermaid = await loadMermaid();
  } catch {
    for (const el of els) el.innerHTML = '<p class="empty">Không tải được Mermaid (cần mạng tới cdn.jsdelivr.net).</p>';
    return;
  }
  for (const el of els) {
    const src = diagramSrc[Number(el.dataset.mmd)];
    if (src === undefined) continue;
    let svg = svgCache.get(src);
    if (svg === undefined) {
      try {
        svg = (await mermaid.render(`m${mseq++}`, src)).svg;
      } catch {
        svg = '<p class="empty">Không render được sơ đồ.</p>';
      }
      svgCache.set(src, svg);
    }
    if (el.isConnected) el.innerHTML = svg;
  }
}
function diagram(src: string): string {
  diagramSrc.push(src);
  return `<div class="canvas" data-mmd="${diagramSrc.length - 1}"><p class="empty">Đang vẽ sơ đồ…</p></div>`;
}

/* ============ STEP STATE ============ */
type Badge = { done?: boolean; b?: string | number; c?: string };
function stepInfo(id: StepId): Badge {
  switch (id) {
    case "src":
      return S.discovery ? { done: true } : { b: "quét", c: "todo" };
    case "model": {
      const n = S.changeSets.filter((c) => c.status === "proposed" || c.status === "in_review" || c.status === "approved").length;
      return n ? { b: n, c: "todo" } : { done: true };
    }
    case "g3": {
      if (!S.governance) return { b: "?", c: "wait" };
      if (!S.governance.configured) return { b: "chưa cấu hình", c: "wait" };
      if (S.audit && !S.audit.intact) return { b: "audit lỗi", c: "err" };
      const latest = S.baselines.at(-1);
      return latest && latest.fingerprint === S.model?.fingerprint ? { done: true } : { b: latest ? `v${latest.version}+` : "chưa có", c: "todo" };
    }
    case "assess": {
      if (!S.validation) return { b: "?", c: "wait" };
      const { ERROR, WARN } = S.validation.counts;
      return ERROR ? { b: ERROR, c: "err" } : WARN ? { b: WARN, c: "todo" } : { done: true };
    }
    case "deliv": {
      if (!S.docs) return { b: "?", c: "wait" };
      if (!S.docs.generated) return { b: "chưa sinh", c: "todo" };
      const n = S.docs.deliverables.filter((d) => d.state !== "current").length;
      return n ? { b: n, c: "err" } : { done: true };
    }
    default:
      return { b: "R2", c: "wait" };
  }
}

/* ============ FRAME ============ */
function renderChips() {
  const v = S.validation;
  const staleDocs = S.docs?.deliverables.filter((d) => d.state !== "current").length ?? 0;
  const wsOptions = S.workspaces
    .map((w) => `<option value="${esc(w.id)}" ${w.id === S.ws ? "selected" : ""}>${esc(w.id)}${w.error ? " (lỗi)" : ""}</option>`)
    .join("");
  $("#chips").innerHTML = `
    <label class="chip">Workspace <select data-a="ws" aria-label="Chọn workspace">${wsOptions}</select></label>
    <span class="chip">Model <b>${esc(short(S.model?.fingerprint))}</b></span>
    <span class="chip ${v ? (v.counts.ERROR ? "bad" : "okc") : ""}">Validation <b>${v ? (v.counts.ERROR ? `${v.counts.ERROR} ERROR` : `${esc(v.profile)} ✓`) : "—"}</b></span>
    <span class="chip ${S.docs?.generated && staleDocs ? "bad" : ""}">Tài liệu <b>${!S.docs ? "—" : !S.docs.generated ? "chưa sinh" : staleDocs ? `${staleDocs} cũ` : "mới nhất"}</b></span>
    <button class="btn" data-a="reload" ${S.busy ? "disabled" : ""}>Tải lại</button>`;
  $("#proj").innerHTML = S.model
    ? `<b>${esc(S.model.name)}</b><span>${esc(S.model.id)} · lifecycle <b>${esc(S.model.lifecycle)}</b> · dữ liệu từ BFF</span>`
    : `<b>${esc(S.ws || "Chưa có workspace")}</b><span>${esc(S.modelError || "Đang tải…")}</span>`;
}

function renderPipe() {
  let h = "<h4>Quy trình R2</h4>";
  STEPS.forEach((s, i) => {
    const inf = stepInfo(s.id);
    if (i) h += '<div class="rail"></div>';
    h += `<button class="step ${s.gate ? "gate" : ""} ${inf.done ? "done" : ""} ${S.step === s.id ? "on" : ""}" data-a="go" data-s="${s.id}" aria-current="${S.step === s.id ? "step" : "false"}">
      <span class="n"><span>${inf.done ? "✓" : s.gate ? "G" : s.n}</span></span>
      <span class="t">${esc(s.t)}${s.u ? `<small>${esc(s.u)}</small>` : ""}</span>
      ${inf.done ? "" : `<span class="badge ${inf.c ?? ""}">${esc(inf.b)}</span>`}</button>`;
  });
  h += `<div class="legend"><span><i class="dot" style="background:var(--accent)"></i>Có backend (engine tất định)</span><span><i class="dot" style="background:var(--muted)"></i>R2: chờ skill AI</span><span><i class="dot" style="background:var(--gate)"></i>Cổng duyệt của con người</span></div>`;
  $("#pipe").innerHTML = h;
}

function render() {
  renderChips();
  renderPipe();
  diagramSrc.length = 0;
  const main = $("#main");
  main.classList.toggle("busy", S.busy);
  main.innerHTML = S.ws ? guideBox(S.step) + VIEWS[S.step]() : head("SA Workbench", "Chưa có workspace", "Tạo thư mục <code>workspaces/&lt;id&gt;/model</code> rồi tải lại.");
  renderInsp();
  void fillDiagrams(main);
}

/* ============ GUIDE ============ */
// What each step is for and what to do, in plain words; shown at the top of the step.
type Guide = { what: string; todo: string[]; next?: [StepId, string] };
const GUIDE: Partial<Record<StepId, Guide>> = {
  src: {
    what: "Đưa mã nguồn và tài liệu của dự án vào để công cụ đọc. Kết quả là một bộ đề xuất (change set): ứng dụng, API, bảng dữ liệu, quan hệ…, mỗi mục chỉ ra được chỗ trong nguồn. Bước này chưa ghi gì vào model.",
    todo: [
      "Kiểm tra dự án đang chọn ở ô Workspace trên cùng.",
      "Nhập nguồn, mỗi dòng một thư mục hoặc link repo GitHub/GitLab. Nếu đã phân tích ở trang chính, nguồn và kết quả đã được điền sẵn.",
      "Bấm “Quét nguồn” (chỉ bộ đọc có sẵn) hoặc “Discover bằng AI” (AI đọc thêm để suy ra hệ thống, service, quan hệ gọi nhau).",
      "Đọc kết quả bên dưới, rồi sang bước 4 để duyệt đề xuất.",
    ],
    next: ["model", "Sang bước 4: duyệt đề xuất"],
  },
  opt: {
    what: "Ghi lại các quyết định thiết kế quan trọng (ADR), ví dụ chọn Kafka hay gọi REST trực tiếp, kèm các phương án đã cân nhắc và lý do. ADR đã chấp nhận sẽ vào tài liệu SAD.",
    todo: [
      "Điền form “Đề xuất ADR mới” ở cuối trang: tiêu đề, bối cảnh, phương án, quyết định.",
      "Người có quyền duyệt (khai trong governance.yaml) mở ADR, nhập tên và lý do, rồi bấm Chấp nhận hoặc Từ chối. Không tự duyệt ADR mình tạo.",
    ],
    next: ["model", "Sang bước 4: duyệt đề xuất"],
  },
  model: {
    what: "Biến đề xuất thành dữ liệu chính thức. Mỗi đề xuất (change set) phải được người có thẩm quyền xem và duyệt, rồi mới ghi (Apply) vào model. Phía dưới là sơ đồ của model hiện tại, tức phần đã ghi.",
    todo: [
      "Bấm một đề xuất trong bảng để mở. Bấm từng mục để xem chi tiết và bằng chứng ở cột bên phải.",
      "Với từng mục: Chấp nhận, Loại (không ghi mục này) hoặc Cần làm rõ (chặn duyệt cho tới khi có quyết định).",
      "Bấm “Check (chạy thử)” để xem model sẽ ra sao nếu ghi; bước này không thay đổi gì.",
      "Nhập tên người duyệt và lý do, bấm “Duyệt”. Người tạo đề xuất (hoặc AI) không tự duyệt được.",
      "Bấm “Apply vào model”. Sơ đồ bên dưới và tài liệu sẽ cập nhật theo.",
    ],
    next: ["deliv", "Sang bước 6: sinh tài liệu"],
  },
  assess: {
    what: "Kiểm tra model theo bộ luật: thiếu quan hệ, thiếu người sở hữu, tham chiếu sai… Có 3 mức khắt khe dần: draft (nháp), review (trình duyệt), approved (chốt).",
    todo: [
      "Chọn mức ở ô Profile, bấm “Chạy lại validation”.",
      "ERROR phải sửa trước khi lên mức đó; WARN nên xem; INFO chỉ để biết.",
      "Bấm một dòng để xem chi tiết. Sửa bằng cách phân tích lại hoặc tạo đề xuất mới, không sửa trực tiếp ở đây.",
    ],
    next: ["deliv", "Sang bước 6: sinh tài liệu"],
  },
  deliv: {
    what: "Sinh tài liệu bàn giao từ model đã ghi: SAD, sơ đồ, ERD, ADR, RTM, vào thư mục docs/ của dự án. Khi model đổi, công cụ chỉ ra tài liệu nào đã cũ.",
    todo: [
      "Bấm “Sinh tài liệu” (hoặc “Sinh lại” khi có mục đã cũ).",
      "Mở thư mục workspaces/<dự án>/docs/ bằng VS Code để xem; sơ đồ là mã Mermaid, VS Code hoặc mermaid.live vẽ được.",
      "Bấm một tài liệu trong bảng để xem phần tử nào làm nó cũ.",
    ],
    next: ["g3", "Sang G3: chốt phiên bản"],
  },
  g3: {
    what: "Chốt model hiện tại thành một phiên bản đóng băng (baseline), không sửa được, làm mốc bàn giao. Xem ai có quyền duyệt và nhật ký mọi thao tác.",
    todo: [
      "Model không được còn ERROR ở mức approved (xem bước 5).",
      "Nhập tên người duyệt và lý do, bấm “Publish baseline”.",
      "Dùng “So với hiện tại” để xem model đã đổi gì kể từ baseline.",
    ],
  },
};

function guideBox(id: StepId): string {
  const g = GUIDE[id];
  if (!g) return "";
  return `<details class="panel guide" open style="margin-top:0;margin-bottom:14px"><summary><b>Bước này làm gì?</b></summary>
    <p>${esc(g.what)}</p><ol>${g.todo.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
    ${g.next ? `<button class="btn sm" data-a="go" data-s="${g.next[0]}">${esc(g.next[1])} →</button>` : ""}</details>`;
}

/* ============ VIEWS ============ */
function pendingView(id: StepId): string {
  const [eb, t, why] = PENDING[id]!;
  return head(eb, t, "") + banner("Chưa có backend.", `${why} Bước này không hiển thị dữ liệu mẫu để tránh nhầm với dữ liệu thật.`);
}

function findingRows(list: FindingDto[], selectable: boolean): string {
  if (!list.length) return '<p class="empty">Không có finding.</p>';
  return `<div class="tbl"><table><thead><tr><th>Mức</th><th>Rule</th><th>Mô tả</th><th>Phần tử</th></tr></thead><tbody>
  ${list
    .map(
      (f) => `<tr ${selectable ? `tabindex="0" data-a="sel" data-t="find" data-id="${esc(f.id)}"` : ""} class="${S.sel?.t === "find" && S.sel.id === f.id ? "sel" : ""}">
      <td><span class="sev ${f.sev}">${f.sev}</span></td><td class="mono">${esc(f.ruleId)}</td><td>${esc(f.msg)}</td><td class="mono">${esc(f.el || "—")}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}

const VIEWS: Record<StepId, () => string> = {
  src() {
    const d = S.discovery;
    let out =
      head(
        "Bước 0 · archi discover",
        "Nguồn đầu vào",
        "Đọc mã nguồn và tài liệu từ thư mục trên máy hoặc repo GitHub/GitLab (tải về tạm, xoá sau khi đọc). Mọi thành phần tìm được đều kèm bằng chứng và chờ duyệt ở bước 4.",
      ) +
      projectPanel() +
      `<div class="panel"><form class="form" data-form="discover">
        <label class="full" style="flex-direction:column;align-items:stretch">Nguồn (mỗi dòng một đường dẫn thư mục hoặc URL repo GitHub/GitLab)
          <textarea rows="3" name="sources" placeholder="D:\\src\\payment-service&#10;https://github.com/org/repo&#10;https://gitlab.com/group/repo/-/tree/develop" required>${esc(S.srcInput)}</textarea></label>
        <label>Mã change set (tuỳ chọn)<input type="text" name="csid" value="${esc(S.csIdInput)}" placeholder="tự sinh nếu bỏ trống" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]*"></label>
        <div class="full"><button class="btn pri" type="submit" ${S.busy ? "disabled" : ""}>Quét nguồn</button>
        ${
          S.aiStatus?.enabled
            ? `<button class="btn" type="submit" name="ai" value="1" ${S.busy ? "disabled" : ""}>Discover bằng AI</button> <span class="src">AI: ${esc([S.aiStatus.kind, S.aiStatus.model, S.aiStatus.endpoint].filter(Boolean).join(" · "))}. Nội dung file đã quét (trừ file/dòng secret) được gửi tới provider này.</span><br>`
            : ""
        }
        <span class="src">File secret (.env, khoá, mật khẩu) bị chặn, không vào evidence. Repo private dùng git credential / SSH key của máy chạy BFF, không nhập token vào URL.</span></div>
      </form></div>`;
    if (S.srcError) out += banner("Không quét được.", S.srcError, true);
    if (!d) return out;

    out += d.changeSet
      ? `<div class="banner"><b>Đã lưu đề xuất ${esc(d.changeSet.id)}</b> với ${d.changeSet.changes.length} mục (${d.report?.passed ? "chạy thử không lỗi" : "chạy thử còn lỗi"}). <button class="btn sm" data-a="cs-open" data-id="${esc(d.changeSet.id)}">Mở ở bước 4 để duyệt</button></div>`
      : banner("Không có gì mới.", "Mọi thành phần tìm thấy đã có trong model; không ghi file nào.");
    out += resultView(d, {
      diagram,
      aiEnabled: !!S.aiStatus?.enabled,
      tab: S.resultTab,
      reviewHint: (id) => `Sang <a href="#model" data-a="cs-open" data-id="${esc(id)}">bước 4</a> để xem từng mục, duyệt đề xuất <code>${esc(id)}</code> và ghi vào model. Trước khi duyệt, mọi thứ ở đây chỉ là bản nháp.`,
    });
    return out;
  },

  model() {
    const m = S.model;
    let out = head(
      "Bước 4 · URD-10, 11",
      "Model, change set và view",
      "Thay đổi model chỉ đi qua change set: check (chạy thử, không ghi file) rồi apply. Apply ghi đúng bản ghi bị đổi trong YAML và đánh dấu tài liệu liên quan là đã cũ.",
    );
    if (!m) return out + banner("Không đọc được model.", S.modelError, true);

    const counts = Object.entries(m.counts).filter(([, n]) => n > 0);
    out += `<div class="stats">${counts.map(([k, n]) => stat(k, n)).join("") || stat("Phần tử", 0)}</div>`;

    out += `<div class="group-t">Các đề xuất (change set) (${S.changeSets.length})</div>`;
    out += S.changeSets.length
      ? `<div class="tbl"><table><thead><tr><th>ID</th><th>Trạng thái</th><th>Thay đổi</th><th>Tạo bởi</th><th>Lúc</th></tr></thead><tbody>${S.changeSets
          .map(
            (c) => `<tr tabindex="0" class="${S.cs?.id === c.id ? "sel" : ""}" data-a="cs-open" data-id="${esc(c.id)}">
            <td class="id">${esc(c.id)}</td><td>${c.error ? `<span class="flag">${esc(c.error)}</span>` : pill(c.status)}</td><td class="mono">${c.changes}</td><td>${esc(c.createdBy ?? "—")}</td><td class="mono">${esc(c.createdAt ?? "—")}</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : '<p class="empty">Chưa có đề xuất nào. Sang bước 0 để đọc nguồn.</p>';

    if (S.cs) out += changeSetPanel(S.cs, S.report);

    const v = S.views[S.viewTab];
    out += `<div class="group-t">Sơ đồ của model đã ghi</div><p class="src">Chỉ gồm phần đã được duyệt và Apply. Sơ đồ nháp của đề xuất chưa duyệt xem ở bước 0, tab “Sơ đồ”.</p><div class="panel"><div class="tabs" role="tablist">${VIEW_TABS.map(
      ([k, n]) => `<button role="tab" class="${S.viewTab === k ? "on" : ""}" aria-selected="${S.viewTab === k}" data-a="vtab" data-k="${k}">${n}</button>`,
    ).join("")}</div>`;
    if (v === undefined) {
      void ensureView(S.viewTab);
      out += '<p class="empty">Đang tải view…</p>';
    } else if (typeof v === "string") {
      out += banner("Không chiếu được view.", v, true);
    } else {
      out += v.diagrams.length
        ? v.diagrams.map((dg) => `${dg.flow ? `<div class="src">Flow <b class="mono">${esc(dg.flow)}</b></div>` : ""}${diagram(dg.mermaid)}`).join("") +
          '<p class="src">Phần thiếu bằng chứng được vẽ là "chưa rõ", không suy diễn.</p>'
        : `<div class="banner"><b>Chưa vẽ được.</b> ${esc(v.guidance ?? "Model chưa có dữ liệu cho sơ đồ này.")}</div>`;
    }
    return out + "</div>";
  },

  assess() {
    const v = S.validation;
    const profiles = (["draft", "review", "approved"] as const)
      .map((p) => `<option value="${p}" ${S.profile === p ? "selected" : ""}>${p}</option>`)
      .join("");
    let out = head(
      "Bước 5 · URD-12",
      "Validation",
      "Engine tất định chạy validation-rules.yaml theo profile. Kết quả giống hệt <code>archi validate</code>.",
      `<label class="chip">Profile <select data-a="profile" aria-label="Profile">${profiles}</select></label><button class="btn pri" data-a="validate" ${S.busy ? "disabled" : ""}>Chạy lại validation</button>`,
    );
    if (!v) return out + banner("Chưa có kết quả.", "Bấm chạy lại validation.", true);
    const list = v.findings.filter((f) => S.sevFilter === "all" || f.sev === S.sevFilter);
    out += `<div class="stats">${stat("ERROR", v.counts.ERROR, v.counts.ERROR ? "var(--bad)" : "var(--ok)")}${stat("WARN", v.counts.WARN)}${stat("INFO", v.counts.INFO)}${stat("Profile", v.profile, undefined, v.passed ? "đạt" : "chưa đạt")}${stat("Rule ngữ nghĩa", v.semanticChecksRun ? "đã chạy" : "bỏ qua", undefined, v.semanticChecksRun ? "" : "schema lỗi")}</div>`;
    out += `<div class="filters" role="group" aria-label="Lọc theo mức">${(["all", "ERROR", "WARN", "INFO"] as const)
      .map((k) => `<button class="${S.sevFilter === k ? "on" : ""}" data-a="sev" data-k="${k}">${k === "all" ? "Tất cả" : k}</button>`)
      .join("")}</div>`;
    return out + findingRows(list, true);
  },

  deliv() {
    const d = S.docs;
    const stale = d?.deliverables.filter((x) => x.state !== "current").length ?? 0;
    let out = head(
      "Bước 6 · URD-12",
      "SAD, RTM và sơ đồ",
      "Tài liệu sinh tất định từ model (template <code>sad.vi.md</code>). Manifest lưu hash từng phần tử nên biết chính xác tài liệu nào đã cũ sau mỗi thay đổi.",
      `<button class="btn pri" data-a="docs-gen" ${S.busy ? "disabled" : ""}>${!d?.generated ? "Sinh tài liệu" : stale ? `Sinh lại (${stale} mục cũ)` : "Sinh lại"}</button>`,
    );
    if (!d) return out + banner("Không đọc được trạng thái tài liệu.", "", true);
    out += `<div class="stats">${stat("Model hiện tại", short(d.current.fingerprint))}${stat("Sinh từ", short(d.generatedFrom?.fingerprint))}${stat("Trạng thái", !d.generated ? "chưa sinh" : d.upToDate ? "khớp" : "đã cũ", d.generated && !d.upToDate ? "var(--bad)" : undefined)}</div>`;
    if (!d.generated) return out + '<p class="empty">Chưa sinh lần nào. Đầu ra ghi vào <code>docs/</code> của workspace.</p>';
    return (
      out +
      `<div class="tbl"><table><thead><tr><th>Tài liệu</th><th>Trạng thái</th><th>Phần tử đổi</th><th>Sửa tay trên đĩa</th></tr></thead><tbody>${d.deliverables
        .map(
          (x) => `<tr tabindex="0" class="${S.sel?.t === "deliv" && S.sel.id === x.path ? "sel" : ""}" data-a="sel" data-t="deliv" data-id="${esc(x.path)}">
          <td class="mono">${esc(x.path)}</td><td>${pill(x.state)}</td><td class="mono">${x.changed.length + x.added.length + x.removed.length || "—"}</td><td>${x.editedOnDisk ? '<span class="flag">có</span>' : "—"}</td></tr>`,
        )
        .join("")}</tbody></table></div>
      <p class="src">Xuất DOCX qua Pandoc sẽ có khi có template SAD của ngân hàng.</p>`
    );
  },

  req: () => pendingView("req"),
  g1: () => pendingView("g1"),
  ctx: () => pendingView("ctx"),
  opt: () => decisionsView(),
  g2: () => pendingView("g2"),
  g3: () => governanceView(),
  export: () => pendingView("export"),
};

/** Who is acting and why; shared by review and publish. There is no SSO, so the ID is declared. */
function actorFields(): string {
  const g = S.governance;
  const me = g?.me
    ? `<p class="src">${g.authenticated ? "Đã xác thực bằng token" : "Danh tính tự khai"}: <span class="mono">${esc(g.me.actor)}</span> · vai trò [${g.me.roles.map(esc).join(", ") || "không có"}] · quyền [${g.me.permissions.map(esc).join(", ") || "không có"}]${g.rbac ? "" : " (governance chưa khai báo members: chỉ kiểm tra approvers)"}</p>`
    : "";
  return `<div class="grid2" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,2fr);gap:8px;margin:8px 0">
    <label>Người thực hiện<input type="text" data-a="actor" value="${esc(S.actor)}" placeholder="vd. sa.lead" autocomplete="off"></label>
    <label>Token (nếu máy chủ bật)<input type="password" data-a="token" value="${esc(S.token)}" placeholder="để trống nếu không dùng" autocomplete="off"></label>
    <label>Lý do<textarea data-a="rationale" rows="2" placeholder="Bắt buộc khi duyệt, từ chối, yêu cầu sửa và publish">${esc(S.rationale)}</textarea></label></div>${me}`;
}

function reviewSection(cs: ChangeSetDto): string {
  const g = S.governance;
  const can = (from: string[]) => (from.includes(cs.status) && !S.busy ? "" : "disabled");
  const history = cs.reviews.length
    ? `<div class="tbl"><table><thead><tr><th>Mã</th><th>Quyết định</th><th>Người</th><th>Lúc</th><th>Lý do</th></tr></thead><tbody>${cs.reviews
        .map((r) => `<tr><td class="mono">${esc(r.id)}</td><td>${esc(r.action)}</td><td class="mono">${esc(r.actor)}</td><td class="mono">${esc(r.at)}</td><td>${esc(r.rationale ?? "")}</td></tr>`)
        .join("")}</tbody></table></div>`
    : '<p class="empty">Chưa có quyết định nào.</p>';
  if (cs.status === "applied" || cs.status === "rejected") return `<div class="group-t">Lịch sử duyệt</div>${history}`;
  return `<div class="group-t">Duyệt</div>
    ${g && !g.configured ? banner("Chưa có governance.yaml.", "Chưa ai có quyền duyệt. Thêm danh sách approvers vào <workspace>/governance.yaml.", true) : g ? `<p class="src">Approvers: <span class="mono">${g.approvers.map(esc).join(", ")}</span>. AI và công cụ (ai:, skill:, archi:…) chỉ được gửi duyệt.</p>` : ""}
    ${cs.status === "approved" && !cs.approvalValid ? banner("Phê duyệt không còn hiệu lực.", "Nội dung change set đã đổi sau khi duyệt; cần duyệt lại.", true) : ""}
    ${actorFields()}
    <div class="acts" style="margin:6px 0 10px">
      <button class="btn" data-a="cs-review" data-k="submit" ${can(["proposed"])}>Gửi duyệt</button>
      <button class="btn okb" data-a="cs-review" data-k="approve" ${can(["proposed", "in_review"])}>Duyệt</button>
      <button class="btn" data-a="cs-review" data-k="request_changes" ${can(["proposed", "in_review", "approved"])}>Yêu cầu sửa</button>
      <button class="btn" data-a="cs-review" data-k="reject" ${can(["proposed", "in_review", "approved"])}>Từ chối</button></div>
    ${history}`;
}

function governanceView(): string {
  const g = S.governance;
  const latest = S.baselines.at(-1);
  const same = latest && latest.fingerprint === S.model?.fingerprint;
  let out = head(
    "Cổng duyệt của con người",
    "G3 · Baseline và audit",
    "Approver publish model hiện tại thành baseline bất biến (<code>baselines/&lt;n&gt;.json</code>, không ghi đè). Model phải qua profile approved. Mọi quyết định được ghi vào <code>audit.jsonl</code> có chuỗi hash.",
    `<button class="btn pri" data-a="bl-publish" ${S.busy || same || !g?.configured ? "disabled" : ""} title="${same ? "Model không đổi so với baseline mới nhất" : ""}">Publish baseline${latest ? ` v${latest.version + 1}` : " v1"}</button>`,
  );
  if (!g) return out + banner("Không đọc được governance.", "", true);
  if (!g.configured) out += banner("Chưa có governance.yaml.", "Chưa ai có quyền duyệt hay publish. Tạo <workspace>/governance.yaml với danh sách approvers.", true);
  else out += `<p class="src">Approvers: <span class="mono">${g.approvers.map(esc).join(", ")}</span></p>`;
  out += `<div class="stats">${stat("Baseline", latest ? `v${latest.version}` : "chưa có")}${stat("Model hiện tại", short(S.model?.fingerprint), undefined, latest ? (same ? "trùng baseline" : "khác baseline") : "")}${stat("Audit", S.audit ? `${S.audit.entries.length} mục` : "?", S.audit && !S.audit.intact ? "var(--bad)" : undefined, S.audit ? (S.audit.intact ? "chuỗi hash nguyên vẹn" : "đã bị sửa") : "")}</div>`;
  out += actorFields();
  out += `<p class="src">Ký Git tag cho baseline (<code>git tag -s</code>) và SSO cho người duyệt chưa làm; danh tính hiện là do người dùng tự khai.</p>`;
  out += `<div class="group-t">Baseline</div>`;
  out += S.baselines.length
    ? `<div class="tbl"><table><thead><tr><th>Version</th><th>Fingerprint</th><th>Người duyệt</th><th>Lúc</th><th>Change set</th><th>Lý do</th><th>Kiểm tra</th></tr></thead><tbody>${[...S.baselines]
        .reverse()
        .map((b) => {
          const v = S.verify[b.version];
          const res = v === undefined ? "" : typeof v === "string" ? `<span class="flag">${esc(v)}</span>` : v.intact ? `nguyên vẹn${v.matchesCurrent ? " · trùng model" : ""}` : `<span class="flag">${esc(v.problems.join(" "))}</span>`;
          return `<tr><td class="mono">v${b.version}</td><td class="mono">${esc(short(b.fingerprint))}</td><td class="mono">${esc(b.approvedBy)}</td><td class="mono">${esc(b.approvedAt)}</td><td class="mono">${b.changeSetIds.map(esc).join(", ") || "—"}</td><td>${esc(b.rationale)}</td><td><button class="btn sm" data-a="bl-verify" data-k="${b.version}" ${S.busy ? "disabled" : ""}>Kiểm tra</button> <button class="btn sm" data-a="bl-diff" data-k="${b.version}" ${S.busy ? "disabled" : ""}>So với hiện tại</button> ${res}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : '<p class="empty">Chưa có baseline nào.</p>';
  out += diffSection();
  out += `<div class="group-t">Nhật ký audit</div>`;
  const a = S.audit;
  if (a?.problems.length) out += banner("Nhật ký audit đã bị sửa.", a.problems.map((p) => `dòng ${p.line}: ${p.message}`).join("; "), true);
  out += a?.entries.length
    ? `<div class="tbl"><table><thead><tr><th>Lúc</th><th>Người</th><th>Hành động</th><th>Đối tượng</th><th>Lý do</th></tr></thead><tbody>${[...a.entries]
        .reverse()
        .map((e) => `<tr><td class="mono">${esc(e.at)}</td><td class="mono">${esc(e.actor)}</td><td class="mono">${esc(e.action)}</td><td class="mono">${esc(e.target.type)} ${esc(e.target.id)}</td><td>${esc(e.rationale ?? "")}</td></tr>`)
        .join("")}</tbody></table></div>`
    : '<p class="empty">Nhật ký trống.</p>';
  return out;
}

const ADR_FIELDS: [key: string, label: string, rows: number, hint: string][] = [
  ["title", "Tiêu đề", 1, "Bắt buộc"],
  ["context", "Bối cảnh", 3, "Bắt buộc: vấn đề và ràng buộc"],
  ["options", "Phương án đã cân nhắc", 3, "Mỗi dòng một phương án: tên: tóm tắt"],
  ["decision", "Quyết định", 3, "Bắt buộc"],
  ["rationale", "Lý do chọn", 3, "Mỗi dòng một ý"],
  ["consequences", "Hệ quả", 3, "Mỗi dòng một ý"],
  ["affected", "Phần tử bị ảnh hưởng", 2, "ID phần tử trong model, mỗi dòng hoặc cách nhau dấu phẩy"],
  ["supersedes", "Thay thế ADR", 1, "vd. ADR-001; ADR cũ thành superseded khi ADR này được chấp nhận"],
];

function decisionsView(): string {
  const L = S.decisions;
  let out = head(
    "Bước 3 · URD-10",
    "Quyết định kiến trúc (ADR)",
    "Mỗi ADR là một file <code>decisions/&lt;id&gt;.yaml</code> ngoài model. Ai cũng đề xuất được (kể cả AI); chỉ approver trong <code>governance.yaml</code> chấp nhận hoặc từ chối, kèm lý do. ADR đã chấp nhận đi vào SAD (mục 9), <code>ADR.md</code> và baseline kế tiếp.",
  );
  out += banner("Chưa có skill design-options.", "Phương án và nháp ADR do SA nhập tay; sinh phương án bằng LLM chưa có backend.");
  if (!L) return out + banner("Không đọc được danh sách ADR.", "", true);
  const errs = L.findings.filter((f) => f.severity === "ERROR").length;
  const count = (s: string) => L.decisions.filter((d) => d.status === s).length;
  out += `<div class="stats">${stat("Đã chấp nhận", count("accepted"))}${stat("Đề xuất", count("proposed"))}${stat("Bị thay thế", count("superseded"))}${stat("Lỗi kiểm tra", errs, errs ? "var(--bad)" : undefined, "DEC-*")}</div>`;
  if (L.findings.length) out += `<div class="group-t">Kiểm tra ADR</div>${decisionFindingRows(L.findings)}`;
  out += `<div class="group-t">Danh sách</div>`;
  out += L.decisions.length
    ? `<div class="tbl"><table><thead><tr><th>ID</th><th>Tiêu đề</th><th>Trạng thái</th><th>Người quyết</th><th>Phần tử</th><th>Hợp lệ</th></tr></thead><tbody>${L.decisions
        .map(
          (d) => `<tr tabindex="0" class="${S.adrSel === d.id ? "sel" : ""}" data-a="adr-sel" data-id="${esc(d.id)}"><td class="mono">${esc(d.id)}</td><td>${esc(d.title)}</td><td>${pill(d.status)}</td><td class="mono">${esc(d.decisionMaker ?? "—")}</td><td class="mono">${d.affectedElements.length || "—"}</td><td>${d.valid ? "có" : '<span class="flag">không</span>'}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : '<p class="empty">Chưa có ADR nào.</p>';
  const sel = L.decisions.find((d) => d.id === S.adrSel);
  if (sel) out += decisionPanel(sel);
  out += `<div class="group-t">Đề xuất ADR mới</div><form data-form="adr" class="panel">${ADR_FIELDS.map(
    ([k, label, rows, hint]) =>
      `<label style="display:block;margin:6px 0">${esc(label)}${rows === 1 ? `<input type="text" data-adr="${k}" value="${esc(S.adrDraft[k] ?? "")}" placeholder="${esc(hint)}" autocomplete="off">` : `<textarea data-adr="${k}" rows="${rows}" placeholder="${esc(hint)}">${esc(S.adrDraft[k] ?? "")}</textarea>`}</label>`,
  ).join("")}
    <label style="display:block;margin:6px 0">Người đề xuất<input type="text" data-a="actor" value="${esc(S.actor)}" placeholder="vd. sa.lead" autocomplete="off"></label>
    <div class="acts"><button class="btn pri" type="submit" ${S.busy ? "disabled" : ""}>Tạo ADR (proposed)</button></div></form>`;
  return out;
}

function decisionFindingRows(fs: DecisionDto["findings"]): string {
  return `<div class="tbl"><table><tbody>${fs
    .map((f) => `<tr><td><span class="sev ${f.severity === "ERROR" ? "ERROR" : "WARN"}">${esc(f.severity)}</span></td><td class="mono">${esc(f.ruleId)}</td><td class="mono">${esc(f.decisionId ?? "")}</td><td>${esc(f.message)}</td></tr>`)
    .join("")}</tbody></table></div>`;
}

function decisionPanel(d: DecisionDto): string {
  const list = (title: string, xs: string[]) => (xs.length ? `<dt>${title}</dt><dd><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></dd>` : "");
  const ids = (title: string, xs: string[]) => (xs.length ? `<dt>${title}</dt><dd class="mono">${xs.map(esc).join(", ")}</dd>` : "");
  const open = d.status === "proposed" && !S.busy ? "" : "disabled";
  const g = S.governance;
  return `<div class="panel"><h3>${esc(d.id)} · ${esc(d.title)} ${pill(d.status)}</h3>
    ${d.valid ? "" : banner("ADR không hợp lệ.", "Xem các finding bên dưới; ADR đã chấp nhận mà bị sửa sau khi duyệt thì không còn hiệu lực.", true)}
    <dl class="kv"><dt>Bối cảnh</dt><dd>${esc(d.context)}</dd>
    ${d.optionsConsidered.length ? `<dt>Phương án</dt><dd><ul>${d.optionsConsidered.map((o) => `<li><b>${esc(o.name)}</b>${o.summary ? `: ${esc(o.summary)}` : ""}</li>`).join("")}</ul></dd>` : ""}
    <dt>Quyết định</dt><dd>${esc(d.decision)}</dd>
    ${list("Lý do", d.rationale)}${list("Hệ quả", d.consequences)}
    ${ids("Phần tử", d.affectedElements)}${ids("Thay thế", d.supersedes)}${d.supersededBy ? `<dt>Bị thay bởi</dt><dd class="mono">${esc(d.supersededBy)}</dd>` : ""}
    ${ids("Change set", d.relatedChangeSets)}${ids("Evidence", d.evidenceIds)}
    <dt>Tạo</dt><dd>${esc(d.createdBy)} · <span class="mono">${esc(d.createdAt)}</span></dd>
    ${d.decisionMaker ? `<dt>Người quyết</dt><dd>${esc(d.decisionMaker)} · <span class="mono">${esc(d.date ?? "")}</span></dd>` : ""}</dl>
    ${d.findings.length ? decisionFindingRows(d.findings) : ""}
    ${
      d.status === "proposed"
        ? `<div class="group-t">Quyết định</div>
    ${g && !g.configured ? banner("Chưa có governance.yaml.", "Chưa ai có quyền chấp nhận ADR.", true) : g ? `<p class="src">Approvers: <span class="mono">${g.approvers.map(esc).join(", ")}</span>. Không tự duyệt ADR mình tạo.</p>` : ""}
    ${actorFields()}
    <div class="acts"><button class="btn okb" data-a="adr-decide" data-k="accept" ${open}>Chấp nhận</button><button class="btn" data-a="adr-decide" data-k="reject" ${open}>Từ chối</button></div>`
        : ""
    }
    ${d.reviews.length ? `<div class="group-t">Lịch sử</div><div class="tbl"><table><tbody>${d.reviews.map((r) => `<tr><td class="mono">${esc(r.id)}</td><td>${esc(r.action)}</td><td class="mono">${esc(r.actor)}</td><td class="mono">${esc(r.at)}</td><td>${esc(r.rationale ?? "")}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>`;
}

function changeSetPanel(cs: ChangeSetDto, report: ChangeReportDto | undefined): string {
  const open = cs.status !== "applied" && cs.status !== "rejected";
  const counts = report?.validationAfter?.counts;
  const approved = cs.status === "approved" && cs.approvalValid;
  const applyReady = open && approved && !!report?.passed;
  const applyWhy = !approved ? "Cần approver duyệt change set trước khi apply." : !report?.passed ? "Chạy check và qua trước khi apply." : "";
  return `<div class="panel"><h3>Change set ${esc(cs.id)} ${pill(cs.status)}</h3>
    <dl class="kv"><dt>Base</dt><dd class="mono">${esc(cs.baseVersion)}${report ? (report.base.matches ? " · khớp model" : ` · model đã đổi (${esc(short(report.base.current))})`) : ""}</dd>
    <dt>Tạo</dt><dd>${esc(cs.createdBy)} · <span class="mono">${esc(cs.createdAt)}</span></dd>
    <dt>Evidence mới</dt><dd>${cs.evidence.artifacts} artifact · ${cs.evidence.fragments} fragment · ${cs.evidence.assertions} assertion</dd>
    ${cs.appliedVersion ? `<dt>Đã áp dụng</dt><dd class="mono">${esc(cs.appliedVersion)}</dd>` : ""}</dl>
    ${
      report
        ? `<div class="banner ${report.passed ? "" : "badb"}" style="margin-top:10px"><b>${report.passed ? "Check qua." : "Check lỗi."}</b> ${report.findings.length} finding change set · sau khi áp dụng: ${counts ? `${counts.ERROR} ERROR, ${counts.WARN} WARN` : "không tính được"} · ${report.introduced.length} finding mới, ${report.resolved.length} được gỡ · ${report.deliverables.length} tài liệu sẽ đổi.</div>`
        : ""
    }
    <div class="acts" style="margin:10px 0"><button class="btn" data-a="cs-check" ${open && !S.busy ? "" : "disabled"}>Check (chạy thử)</button>
      <button class="btn okb" data-a="cs-apply" ${applyReady && !S.busy ? "" : "disabled"} title="${esc(applyWhy)}">Apply vào model</button></div>
    ${applyReady || !open ? "" : `<p class="src">${esc(applyWhy)}</p>`}
    <div class="tbl">${cs.changes.map(changeRow).join("") || '<p class="empty">Không có thay đổi.</p>'}</div>
    ${report?.findings.length ? `<div class="group-t">Finding của change set</div>${findingRows(report.findings, true)}` : ""}
    ${reviewSection(cs)}</div>`;
}

function changeRow(c: ChangeDto): string {
  return `<div class="chg ${S.sel?.t === "chg" && S.sel.id === c.id ? "sel" : ""}" tabindex="0" data-a="sel" data-t="chg" data-id="${esc(c.id)}">
    <span class="op ${c.op}">${c.op}</span>
    <div><b><span class="mono" style="color:var(--accent)">${esc(c.id)}</span> · ${esc(c.kind)}: ${esc(c.target)}</b><p>${esc(c.desc)}</p></div>
    <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end"><span class="src">${c.as.length} assertion · ${c.ev.length} evidence</span><span>${itemPill(c.item.state)} ${pill(c.val)}</span></div></div>`;
}

const ITEM_VN: Record<ItemState, string> = { pending: "Chưa xét", accept: "Chấp nhận", reject: "Loại", clarify: "Cần làm rõ" };
const itemPill = (s: ItemState) => `<span class="pill p-${s === "accept" ? "pass" : s === "reject" ? "fail" : s === "clarify" ? "warn" : "unchecked"}">${ITEM_VN[s]}</span>`;

/** Per-change verdict controls (URD-06 FR-06.05); only while the change set is proposed or in review. */
function itemReviewSection(c: ChangeDto): string {
  const cs = S.cs;
  if (!cs) return "";
  const history = cs.itemReviews.filter((r) => r.changeId === c.id);
  const hist = history.length
    ? `<div class="mono" style="font-size:12px">${history.map((r) => `${esc(r.id)} · ${esc(ITEM_VN[r.verdict])} · ${esc(r.actor)} · ${esc(r.at)}${r.rationale ? ` · ${esc(r.rationale)}` : ""}`).join("<br>")}</div>`
    : '<span class="empty">Chưa có quyết định cho mục này.</span>';
  const open = cs.status === "proposed" || cs.status === "in_review";
  const dis = open && !S.busy ? "" : "disabled";
  return `<div class="isec"><h4>Quyết định từng mục</h4><p>${itemPill(c.item.state)}</p>
    ${open ? `${actorFields()}<div class="acts"><button class="btn okb sm" data-a="item-review" data-k="accept" data-id="${esc(c.id)}" ${dis}>Chấp nhận</button><button class="btn sm" data-a="item-review" data-k="clarify" data-id="${esc(c.id)}" ${dis}>Cần làm rõ</button><button class="btn sm" data-a="item-review" data-k="reject" data-id="${esc(c.id)}" ${dis}>Loại</button></div>
    <p class="src">Mục bị loại vẫn nằm trong change set nhưng không được áp dụng. Mục cần làm rõ chặn việc duyệt cho tới khi có quyết định mới.</p>` : `<p class="src">${cs.status === "approved" ? "Đã duyệt: yêu cầu sửa trước khi đổi quyết định từng mục." : "Change set đã đóng."}</p>`}
    ${hist}</div>`;
}

/* ============ INSPECTOR ============ */
const HELP: Partial<Record<StepId, string>> = {
  src: "Nhập thư mục nguồn tương đối với nguồn được phép trên server. Kết quả quét là change set ở trạng thái proposed, chưa đổi model.",
  model: "Chọn một change set để xem từng thay đổi. Check chạy thử toàn bộ validation. Người trong danh sách approvers (governance.yaml) duyệt kèm lý do; Apply chỉ bật khi change set đã duyệt, nội dung chưa đổi sau khi duyệt và check qua.",
  g3: "Publish đóng băng model hiện tại thành baseline mới, chỉ khi model qua profile approved. Baseline không sửa hay ghi đè được; Kiểm tra so hash nội dung với bản ghi. Nhật ký audit nối hash từng dòng nên phát hiện được dòng bị sửa.",
  assess: "Chọn một finding để xem rule và phần tử liên quan. Đổi profile để xem điều kiện của review hoặc approved.",
  deliv: "Chọn một tài liệu để xem phần tử nào làm nó cũ. Sinh lại sẽ ghi đè thư mục docs/ của workspace.",
};

function renderInsp() {
  const tabs = `<div class="itabs" role="tablist"><button role="tab" class="${S.itab === "detail" ? "on" : ""}" data-a="itab" data-k="detail">Chi tiết</button><button role="tab" class="${S.itab === "log" ? "on" : ""}" data-a="itab" data-k="log">Nhật ký (${S.log.length})</button></div>`;
  let b: string;
  if (S.itab === "log") {
    b = `<div class="isec"><h4>Nhật ký phiên (chỉ trên trình duyệt này)</h4><div class="log">${
      S.log.map((l) => `<div><time>${l.t}</time><span><span class="w ${l.kind}">${l.kind === "sa" ? "SA" : l.kind === "bad" ? "Lỗi" : "Hệ thống"}</span> ${esc(l.text)}</span></div>`).join("") ||
      '<span class="empty">Chưa có thao tác.</span>'
    }</div></div>`;
  } else {
    b = selectionDetail() ?? `<div class="isec"><div class="help">${esc(HELP[S.step] ?? "Bước này chưa có backend.")}</div></div>`;
  }
  $("#insp").innerHTML = tabs + `<div class="ibody">${b}</div>`;
}

function selectionDetail(): string | undefined {
  const sel = S.sel;
  if (!sel) return undefined;
  if (sel.t === "chg") {
    const c = S.cs?.changes.find((x) => x.id === sel.id);
    if (!c) return undefined;
    return `<div class="isec"><h4>${c.op} · ${esc(c.kind)}</h4><span class="mono" style="color:var(--accent)">${esc(c.id)}</span> ${pill(c.val)}</div>
      <div class="isec"><h4>Đích</h4><dl class="kv"><dt>Phần tử</dt><dd class="mono">${esc(c.target)}</dd>${c.parent ? `<dt>Cha</dt><dd class="mono">${esc(c.parent)}</dd>` : ""}</dl><p class="src">${esc(c.desc)}</p></div>
      ${c.warn ? `<div class="isec"><h4 style="color:var(--warn)">Cảnh báo</h4><p>${esc(c.warn)}</p></div>` : ""}
      <div class="isec"><h4>Diff</h4><div class="diff">${diffHtml(c.diff)}</div></div>
      <div class="isec"><h4>Assertion (${c.as.length})</h4>${c.as.length ? `<div class="mono" style="font-size:12px;overflow-wrap:anywhere">${c.as.map(esc).join("<br>")}</div>` : '<span class="empty">Không có.</span>'}</div>
      <div class="isec"><h4>Evidence (${c.ev.length})</h4>${c.ev.length ? `<div class="mono" style="font-size:12px;overflow-wrap:anywhere">${c.ev.map(esc).join("<br>")}</div>` : '<span class="empty">Không có.</span>'}</div>
      ${S.report ? `<div class="isec"><h4>Finding của thay đổi này</h4>${findingRows(S.report.findings.filter((f) => f.el === c.id), false)}</div>` : ""}
      ${itemReviewSection(c)}`;
  }
  if (sel.t === "find") {
    const all = [...(S.validation?.findings ?? []), ...(S.report?.findings ?? [])];
    const f = all.find((x) => x.id === sel.id);
    if (!f) return undefined;
    return `<div class="isec"><h4>Finding</h4><span class="sev ${f.sev}">${f.sev}</span> <span class="mono">${esc(f.ruleId)}</span></div>
      <div class="isec"><h4>Mô tả</h4><p>${esc(f.msg)}</p></div>
      <div class="isec"><h4>Phần tử liên quan</h4>${f.refs.length ? `<dl class="kv">${f.refs.map((r) => `<dt>${esc(r.type)}</dt><dd class="mono">${esc(r.id)}</dd>`).join("")}</dl>` : '<span class="empty">Finding ở mức model.</span>'}</div>
      <div class="isec"><p class="src">Sửa bằng một change set mới (discover hoặc skill R2), không sửa trực tiếp ở đây.</p></div>`;
  }
  const d = S.docs?.deliverables.find((x) => x.path === sel.id);
  if (!d) return undefined;
  const list = (title: string, ids: string[]) =>
    ids.length ? `<div class="isec"><h4>${title} (${ids.length})</h4><div class="mono" style="font-size:12px;overflow-wrap:anywhere">${ids.map(esc).join("<br>")}</div></div>` : "";
  return `<div class="isec"><h4>Tài liệu</h4><span class="mono">${esc(d.path)}</span> ${pill(d.state)}</div>
    ${d.editedOnDisk ? '<div class="isec"><p class="flag">File đã bị sửa tay sau lần sinh trước; sinh lại sẽ ghi đè.</p></div>' : ""}
    ${list("Phần tử đã đổi", d.changed)}${list("Phần tử mới", d.added)}${list("Phần tử đã xoá", d.removed)}
    ${d.changed.length + d.added.length + d.removed.length === 0 ? '<div class="isec"><span class="empty">Không có phần tử nào đổi.</span></div>' : ""}`;
}

/* ============ ACTIONS ============ */
async function openChangeSet(id: string) {
  S.step = "model";
  location.hash = "model";
  S.sel = undefined;
  S.report = undefined;
  await guard("Mở change set", async () => {
    S.cs = await api.changeSet(S.ws, id);
  });
}

async function checkChangeSet() {
  const cs = S.cs;
  if (!cs) return;
  await guard("Check", async () => {
    const r = await api.check(S.ws, cs.id, S.profile);
    S.cs = r.changeSet;
    S.report = r.report;
    log("sa", `Check ${cs.id}: ${r.report.passed ? "qua" : "lỗi"}`);
  });
}

async function applyChangeSet() {
  const cs = S.cs;
  if (!cs) return;
  if (!confirm(`Áp dụng change set ${cs.id} (${cs.changes.length} thay đổi) vào model của workspace ${S.ws}?\nThao tác này ghi file model và evidence.`)) return;
  await guard("Apply", async () => {
    const r = await api.apply(S.ws, cs.id, S.profile, S.actor.trim() || undefined);
    S.cs = r.changeSet;
    S.report = r.report;
    if (r.applied) {
      log("sa", `Apply ${cs.id}: ghi ${r.written.length} file`);
      toast(`Đã áp dụng ${cs.id}`);
      await refreshAfterModelChange();
    } else {
      log("bad", `Apply ${cs.id} bị từ chối`);
      toast("Change set không qua check, chưa ghi gì");
    }
  });
}

const ACTION_VN: Record<ReviewAction, string> = { submit: "Gửi duyệt", approve: "Duyệt", reject: "Từ chối", request_changes: "Yêu cầu sửa" };

/** Shows why the engine refused (policy code, failing check) instead of a bare HTTP status. */
function governanceMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return errMsg(e);
  const d = e.details as { code?: string; report?: ChangeReportDto } | undefined;
  if (d?.report) S.report = d.report;
  return d?.code ? `${e.message} (${d.code})` : e.message;
}

async function reviewChangeSet(action: ReviewAction) {
  const cs = S.cs;
  if (!cs) return;
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  if (action !== "submit" && !S.rationale.trim()) return toast("Nhập lý do cho quyết định");
  if (action === "reject" && !confirm(`Từ chối change set ${cs.id}? Change set bị từ chối không áp dụng được nữa.`)) return;
  await guard(ACTION_VN[action], async () => {
    try {
      const r = await api.review(S.ws, cs.id, action, actor, S.rationale.trim() || undefined, S.profile);
      S.cs = r.changeSet;
      if (r.report) S.report = r.report;
      S.rationale = "";
      log("sa", `${ACTION_VN[action]} ${cs.id} (${r.review.id}) bởi ${actor}`);
      toast(`${ACTION_VN[action]}: ${cs.id} giờ là ${ST_VN[r.changeSet.status] ?? r.changeSet.status}`);
      await Promise.all([refreshChangeSets(), refreshGovernance()]);
    } catch (e) {
      throw new Error(governanceMessage(e));
    }
  });
}

async function reviewItem(changeId: string, verdict: ItemVerdict) {
  const cs = S.cs;
  if (!cs) return;
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  if (verdict !== "accept" && !S.rationale.trim()) return toast("Nhập lý do khi loại hoặc yêu cầu làm rõ");
  await guard("Quyết định từng mục", async () => {
    try {
      const r = await api.reviewItem(S.ws, cs.id, changeId, verdict, actor, S.rationale.trim() || undefined);
      S.cs = r.changeSet;
      S.report = undefined;
      S.rationale = "";
      log("sa", `${changeId}: ${ITEM_VN[r.previous as ItemState] ?? r.previous} → ${ITEM_VN[verdict]} (${r.review.id}) bởi ${actor}`);
      toast(`${changeId}: ${ITEM_VN[verdict]}. Chạy check lại.`);
      await refreshGovernance();
    } catch (e) {
      throw new Error(governanceMessage(e));
    }
  });
}

async function publishBaseline() {
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  if (!S.rationale.trim()) return toast("Nhập lý do publish");
  if (!confirm(`Publish model hiện tại của workspace ${S.ws} thành baseline mới? Baseline không sửa hay xoá được.`)) return;
  await guard("Publish baseline", async () => {
    try {
      const r = await api.publish(S.ws, actor, S.rationale.trim());
      S.rationale = "";
      log("sa", `Publish baseline v${r.baseline.version} bởi ${actor}`);
      toast(`Đã publish baseline v${r.baseline.version}`);
    } catch (e) {
      const d = e instanceof ApiError ? (e.details as { validation?: ValidationDto } | undefined) : undefined;
      if (d?.validation) S.validation = d.validation;
      throw new Error(governanceMessage(e) + (d?.validation ? " Xem bước 5 Validation." : ""));
    } finally {
      await refreshGovernance();
    }
  });
}

const lines = (s?: string) => (s ?? "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const idList = (s?: string) => (s ?? "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
const orUndef = <T>(xs: T[]) => (xs.length ? xs : undefined);

async function proposeDecision() {
  const f = S.adrDraft;
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  if (!f.title?.trim() || !f.context?.trim() || !f.decision?.trim()) return toast("Cần tiêu đề, bối cảnh và quyết định");
  const body: ProposeDecisionBody = {
    actor,
    title: f.title.trim(),
    context: f.context.trim(),
    decision: f.decision.trim(),
    options_considered: orUndef(
      lines(f.options).map((l) => {
        const i = l.indexOf(":");
        return i > 0 ? { name: l.slice(0, i).trim(), summary: l.slice(i + 1).trim() || undefined } : { name: l };
      }),
    ),
    rationale: orUndef(lines(f.rationale)),
    consequences: orUndef(lines(f.consequences)),
    affected_elements: orUndef(idList(f.affected)),
    supersedes: orUndef(idList(f.supersedes)),
  };
  await guard("Tạo ADR", async () => {
    const d = await api.proposeDecision(S.ws, body);
    S.adrDraft = {};
    S.adrSel = d.id;
    log("sa", `Tạo ${d.id} (proposed) bởi ${actor}`);
    toast(`Đã tạo ${d.id}`);
    await Promise.all([refreshDecisions(), refreshGovernance()]);
  });
}

async function decide(action: DecisionAction) {
  const id = S.adrSel;
  if (!id) return;
  const actor = S.actor.trim();
  if (!actor) return toast("Nhập người thực hiện");
  if (!S.rationale.trim()) return toast("Nhập lý do cho quyết định");
  if (action === "reject" && !confirm(`Từ chối ${id}? ADR bị từ chối không chấp nhận lại được.`)) return;
  await guard(action === "accept" ? "Chấp nhận ADR" : "Từ chối ADR", async () => {
    try {
      const r = await api.decide(S.ws, id, action, actor, S.rationale.trim());
      S.rationale = "";
      const sup = r.superseded.length ? `; thay thế ${r.superseded.join(", ")}` : "";
      log("sa", `${action === "accept" ? "Chấp nhận" : "Từ chối"} ${id} bởi ${actor}${sup}`);
      toast(`${id} giờ là ${ST_VN[r.decision.status] ?? r.decision.status}${sup}`);
    } catch (e) {
      const d = e instanceof ApiError ? (e.details as { findings?: { message: string }[] } | undefined) : undefined;
      throw new Error(governanceMessage(e) + (d?.findings?.length ? ` ${d.findings.map((x) => x.message).join("; ")}` : ""));
    } finally {
      await Promise.all([refreshDecisions(), refreshGovernance(), refreshDocs()]);
    }
  });
}

const DIFF_VN: Record<string, string> = { added: "Thêm", changed: "Sửa", removed: "Xoá", unchanged: "Giữ nguyên" };
const diffValue = (v: unknown) => {
  if (v === undefined) return "—";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 80 ? s.slice(0, 77) + "…" : s;
};

function diffSection(): string {
  const d = S.diff;
  if (d === undefined) return "";
  let out = `<div class="group-t">So sánh model</div>`;
  if (typeof d === "string") return out + banner("Không so sánh được.", esc(d), true);
  out += `<p class="src">Baseline v${d.baseline} → model hiện tại: thêm ${d.counts.added}, sửa ${d.counts.changed}, xoá ${d.counts.removed}, giữ nguyên ${d.counts.unchanged}.</p>`;
  if (d.identical) return out + '<p class="empty">Model hiện tại trùng baseline này.</p>';
  return (
    out +
    `<div class="tbl"><table><thead><tr><th>Thay đổi</th><th>Loại</th><th>ID</th><th>Tên</th><th>Trường đổi</th></tr></thead><tbody>${d.elements
      .filter((e) => e.status !== "unchanged")
      .map(
        (e) =>
          `<tr><td>${DIFF_VN[e.status]}</td><td class="mono">${esc(e.type)}</td><td class="mono">${esc(e.key)}</td><td>${esc(e.name ?? "")}</td><td class="mono">${(e.fields ?? [])
            .map((f) => `${esc(f.field)}: ${esc(diffValue(f.before))} → ${esc(diffValue(f.after))}`)
            .join("<br/>")}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
  );
}

async function diffBaseline(version: number) {
  await guard("So sánh baseline", async () => {
    try {
      S.diff = await api.diff(S.ws, version);
    } catch (e) {
      S.diff = errMsg(e);
    }
  });
}

async function verifyBaseline(version: number) {
  await guard("Kiểm tra baseline", async () => {
    try {
      S.verify[version] = await api.verifyBaseline(S.ws, version);
    } catch (e) {
      S.verify[version] = errMsg(e);
    }
  });
}

async function runDiscover(form: HTMLFormElement, ai = false) {
  const data = new FormData(form);
  S.srcInput = String(data.get("sources") ?? "");
  S.csIdInput = String(data.get("csid") ?? "").trim();
  const sources = S.srcInput.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!sources.length) return toast("Nhập ít nhất một nguồn");
  S.srcError = "";
  await guard(ai ? "Discover bằng AI" : "Discover", async () => {
    try {
      S.discovery = await api.discover(S.ws, sources, S.csIdInput || undefined, ai);
    } catch (e) {
      S.srcError = errMsg(e);
      throw e;
    }
    const n = S.discovery.changeSet?.changes.length ?? 0;
    log("sa", `Discover${ai ? " (AI)" : ""} ${sources.join(", ")}: ${n} thay đổi đề xuất${S.discovery.ai ? `, engine bỏ ${S.discovery.ai.dropped.length}` : ""}`);
    S.resultTab = "found";
    saveHandoff({ ws: S.ws, input: S.srcInput, result: S.discovery });
    if (S.discovery.changeSet) {
      S.csIdInput = "";
      await refreshChangeSets();
    }
  });
}

document.addEventListener("click", (ev) => {
  const rt = (ev.target as HTMLElement).closest<HTMLElement>("[data-tab],[data-dl]");
  if (rt?.dataset.tab) {
    S.resultTab = rt.dataset.tab as ResultTab;
    render();
    return;
  }
  if (rt?.dataset.dl) return downloadPreview(S.discovery, rt.dataset.dl);
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-a]");
  if (!el || el.tagName === "SELECT") return;
  const a = el.dataset.a;
  const id = el.dataset.id ?? "";
  switch (a) {
    case "go":
      S.step = el.dataset.s as StepId;
      S.sel = undefined;
      location.hash = S.step;
      render();
      $("#main").focus();
      break;
    case "sel":
      S.sel = { t: el.dataset.t as Sel["t"], id };
      S.itab = "detail";
      render();
      break;
    case "itab":
      S.itab = el.dataset.k as "detail" | "log";
      renderInsp();
      break;
    case "vtab":
      S.viewTab = el.dataset.k ?? "V01";
      render();
      break;
    case "sev":
      S.sevFilter = el.dataset.k as typeof S.sevFilter;
      render();
      break;
    case "cs-open":
      void openChangeSet(id);
      break;
    case "cs-check":
      void checkChangeSet();
      break;
    case "cs-apply":
      void applyChangeSet();
      break;
    case "cs-review":
      void reviewChangeSet(el.dataset.k as ReviewAction);
      break;
    case "item-review":
      void reviewItem(id, el.dataset.k as ItemVerdict);
      break;
    case "bl-publish":
      void publishBaseline();
      break;
    case "prj-edit":
      S.projectEdit = true;
      render();
      break;
    case "prj-cancel":
      S.projectEdit = false;
      render();
      break;
    case "adr-sel":
      S.adrSel = S.adrSel === id ? undefined : id;
      render();
      break;
    case "adr-decide":
      void decide(el.dataset.k as DecisionAction);
      break;
    case "bl-verify":
      void verifyBaseline(Number(el.dataset.k));
      break;
    case "bl-diff":
      void diffBaseline(Number(el.dataset.k));
      break;
    case "validate":
      void guard("Validation", async () => {
        await refreshValidation();
        log("sa", `Validation profile ${S.profile}`);
      });
      break;
    case "docs-gen":
      void guard("Sinh tài liệu", async () => {
        const r = await api.generateDocs(S.ws, S.profile);
        log("sa", `Sinh ${r.written.length} tài liệu từ model ${short(r.fingerprint)}`);
        toast(`Đã sinh ${r.written.length} tài liệu`);
        await refreshDocs();
      });
      break;
    case "reload":
      void guard("Tải lại", () => loadWorkspace(S.ws));
      break;
  }
});

document.addEventListener("change", (ev) => {
  const el = ev.target as HTMLSelectElement;
  if (el.dataset.a === "ws") void guard("Mở workspace", () => loadWorkspace(el.value));
  if (el.dataset.a === "profile") {
    S.profile = el.value as Profile;
    void guard("Validation", refreshValidation);
  }
});

// Keep typed actor and rationale across re-renders without re-rendering on each key.
document.addEventListener("input", (ev) => {
  const el = ev.target as HTMLInputElement | HTMLTextAreaElement;
  if (el.dataset.a === "actor") {
    S.actor = el.value;
    saveActor(el.value.trim());
  }
  if (el.dataset.a === "token") {
    S.token = el.value.trim();
    saveToken(S.token);
  }
  if (el.dataset.a === "rationale") S.rationale = el.value;
  if (el.dataset.adr) S.adrDraft[el.dataset.adr] = el.value;
});

document.addEventListener("submit", (ev) => {
  const form = ev.target as HTMLFormElement;
  if (form.dataset.form === "discover") {
    ev.preventDefault();
    const submitter = (ev as SubmitEvent).submitter as HTMLButtonElement | null;
    void runDiscover(form, submitter?.name === "ai");
  }
  if (form.dataset.form === "adr") {
    ev.preventDefault();
    void proposeDecision();
  }
  if (form.dataset.form === "project") {
    ev.preventDefault();
    void saveProject(form);
  }
});

// Rows and cards act like buttons from the keyboard.
document.addEventListener("keydown", (ev) => {
  const el = ev.target as HTMLElement;
  if ((ev.key === "Enter" || ev.key === " ") && el.dataset.a && el.tagName !== "BUTTON" && el.tagName !== "SELECT" && el.tagName !== "TEXTAREA" && el.tagName !== "INPUT") {
    ev.preventDefault();
    el.click();
  }
});

window.addEventListener("hashchange", () => {
  const h = location.hash.slice(1) as StepId;
  if (STEPS.some((s) => s.id === h) && h !== S.step) {
    S.step = h;
    S.sel = undefined;
    render();
  }
});

/* ============ BOOT ============ */
async function boot() {
  const h = location.hash.slice(1) as StepId;
  if (STEPS.some((s) => s.id === h)) S.step = h;
  render();
  try {
    S.workspaces = await api.workspaces();
  } catch (e) {
    $("#main").innerHTML = head("SA Workbench", "Không kết nối được BFF", esc(errMsg(e)));
    return;
  }
  // AI discovery is shown only when the server has a provider configured.
  S.aiStatus = await api.aiStatus().catch(() => undefined);
  // Carry over project, sources and result from the simple page (same browser tab).
  const ho = readHandoff();
  const first = S.workspaces.find((w) => !w.error && w.id === ho?.ws) ?? S.workspaces.find((w) => !w.error) ?? S.workspaces[0];
  if (first) {
    await guard("Mở workspace", () => loadWorkspace(first.id));
    if (ho && ho.ws === first.id) {
      S.srcInput = ho.input;
      S.discovery = ho.result;
      if (ho.result) log("sys", "Lấy lại nguồn và kết quả phân tích từ trang chính");
      render();
    }
  } else render();
}

void boot();
