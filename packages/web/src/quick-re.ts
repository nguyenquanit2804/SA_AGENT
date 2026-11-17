// Review page for past Quick RE runs: pick a project, pick a run, read its report, SAD, RTM,
// diagrams (incl. ERD), ADR, the generated model and the change set. Read-only: nothing here
// writes to the server. Every run is unreviewed output; the page says so on every screen.
import "./viewer.js";
import { api, ApiError, type QuickRunDto, type QuickRunListItemDto, type WorkspaceDto } from "./api.js";
import { esc, markdown } from "./results.js";

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

type Tab = "report" | "sad" | "views" | "rtm" | "adr" | "model" | "changeset";
const TABS: [Tab, string][] = [
  ["report", "Báo cáo lần chạy"],
  ["sad", "Tài liệu SAD"],
  ["views", "Sơ đồ & ERD"],
  ["rtm", "Truy vết yêu cầu (RTM)"],
  ["adr", "ADR"],
  ["model", "Model tự sinh"],
  ["changeset", "Toàn bộ đề xuất"],
];

const S = {
  workspaces: [] as WorkspaceDto[],
  ws: "",
  runs: [] as QuickRunListItemDto[],
  run: undefined as QuickRunDto | undefined,
  tab: "report" as Tab,
  error: "",
  loading: false,
};

function errMsg(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return e instanceof Error ? e.message : String(e);
}

/* ---------- Mermaid (pinned, strict) ---------- */
const MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";
type Mermaid = { initialize(c: object): void; render(id: string, src: string): Promise<{ svg: string }> };
let mermaidP: Promise<Mermaid> | undefined;
let seq = 0;
const diagrams: string[] = [];
function loadMermaid(): Promise<Mermaid> {
  mermaidP ??= import(/* @vite-ignore */ MERMAID_URL as string).then((m: { default: Mermaid }) => {
    m.default.initialize({ startOnLoad: false, securityLevel: "strict", theme: "base", flowchart: { htmlLabels: false } });
    return m.default;
  });
  return mermaidP;
}
function diagram(src: string): string {
  diagrams.push(src);
  return `<div class="canvas" data-mmd="${diagrams.length - 1}"><p class="empty">Đang vẽ sơ đồ…</p></div>`;
}
async function fillDiagrams(): Promise<void> {
  const els = [...document.querySelectorAll<HTMLElement>("[data-mmd]")];
  if (!els.length) return;
  let m: Mermaid;
  try {
    m = await loadMermaid();
  } catch {
    els.forEach((el) => (el.innerHTML = '<p class="empty">Không tải được thư viện vẽ sơ đồ (cần mạng tới cdn.jsdelivr.net). Mã sơ đồ vẫn có trong file .mmd.</p>'));
    return;
  }
  for (const el of els) {
    try {
      el.innerHTML = (await m.render(`mm${seq++}`, diagrams[Number(el.dataset.mmd)]!)).svg;
    } catch {
      el.innerHTML = '<p class="empty">Không vẽ được sơ đồ này.</p>';
    }
  }
}

/* ---------- Helpers ---------- */
const file = (p: string) => S.run?.files.find((f) => f.path === p);
const stripMmdBanner = (s: string) => s.replace(/^%%[^\n]*\n/, "");

/** QRE-20261116004619 → 16/11/2026 00:46:19 (from created_at when run.json is there). */
function when(r: QuickRunListItemDto): string {
  const iso = r.summary?.created_at;
  const d = iso ? new Date(iso) : undefined;
  if (d && !Number.isNaN(d.getTime())) return d.toLocaleString("vi-VN");
  const m = /^QRE-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(r.id);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}:${m[6]} (UTC)` : r.id;
}

function download(path: string): void {
  const f = file(path);
  if (!f) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([f.content], { type: "text/plain;charset=utf-8" }));
  a.download = path.split("/").pop()!;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Views ---------- */
function runList(): string {
  if (!S.runs.length)
    return `<p class="empty">Dự án này chưa có lần chạy Quick RE nào. Về <a href="index.html">trang chính</a>, nhập nguồn rồi bấm “Quick RE: chạy một mạch, không duyệt”.</p>`;
  return `<div class="tbl"><table><thead><tr><th>Lần chạy</th><th>Thời điểm</th><th>AI</th><th>File đã đọc</th><th>Thành phần đưa vào</th><th>Bị loại</th><th>Sơ đồ vẽ được</th><th>Câu hỏi mở</th></tr></thead><tbody>${S.runs
    .map((r) => {
      const s = r.summary;
      const on = S.run?.id === r.id ? ' style="background:var(--accent-soft, #eef)"' : "";
      return `<tr${on}><td><a href="#${esc(r.id)}" data-run="${esc(r.id)}" class="mono">${esc(r.id)}</a></td><td>${esc(when(r))}</td>${
        s
          ? `<td>${esc(s.ai ?? "Không")}</td><td>${s.counts.included}</td><td>${s.counts.applied} / ${s.counts.proposed}</td><td>${s.counts.dropped}</td><td>${s.views.filter((v) => v.hasContent).length} / ${s.views.length}</td><td>${s.counts.questions}</td>`
          : '<td colspan="6" class="hint">Không có run.json (lần chạy cũ); mở để xem file.</td>'
      }</tr>`;
    })
    .join("")}</tbody></table></div>`;
}

function docTab(path: string, missing: string): string {
  const f = file(path);
  if (!f) return `<p class="empty">${missing}</p>`;
  return `<div class="row" style="margin:0 0 10px"><button class="btn sm" data-dl="${esc(path)}">Tải ${esc(path)}</button></div><div class="doc">${markdown(f.content, diagram)}</div>`;
}

function viewsTab(): string {
  const views = S.run?.summary?.views;
  const mmd = (S.run?.files ?? []).filter((f) => /^views\/.+\.mmd$/.test(f.path));
  if (!mmd.length && !views?.length) return '<p class="empty">Lần chạy này không sinh được sơ đồ (model không đúng schema). Xem tab “Báo cáo lần chạy”.</p>';
  // Prefer run.json (has titles and guidance for empty views); fall back to the .mmd files alone.
  const list = views?.length ? views : mmd.map((f) => ({ key: f.path.slice(6, -4), title: f.path.slice(6, -4), hasContent: true, guidance: undefined as string | undefined }));
  return (
    '<p class="hint">Sơ đồ vẽ từ model tự sinh, chưa có người duyệt. ERD là sơ đồ V06. Phần thiếu bằng chứng được vẽ là “chưa rõ”.</p>' +
    list
      .map((v) => {
        const path = `views/${v.key}.mmd`;
        const f = file(path);
        const head = `<h3 class="md-h">${esc(v.title)} <span class="k">${esc(v.key)}</span>${f ? ` <button class="btn sm" data-dl="${esc(path)}">Tải .mmd</button>` : ""}</h3>`;
        if (v.hasContent && f) return head + diagram(stripMmdBanner(f.content));
        return `${head}<div class="banner gap"><b>Chưa vẽ được.</b> ${esc(v.guidance ?? "Model chưa có đủ thông tin cho sơ đồ này.")}</div>`;
      })
      .join("")
  );
}

function rawTab(path: string, what: string): string {
  const f = file(path);
  if (!f) return `<p class="empty">Lần chạy này không có ${what}.</p>`;
  return `<div class="row" style="margin:0 0 10px"><button class="btn sm" data-dl="${esc(path)}">Tải ${esc(path)}</button></div><pre class="mono" style="white-space:pre-wrap;max-height:70vh;overflow:auto">${esc(f.content)}</pre>`;
}

function runDetail(): string {
  const r = S.run!;
  const s = r.summary;
  let out = `<h2 class="sec">Lần chạy <span class="mono">${esc(r.id)}</span></h2>
    <div class="banner gap"><b>Tự sinh, chưa có người duyệt.</b> Nội dung do công cụ${s?.ai ? ` và AI (${esc(s.ai)})` : ""} suy ra từ nguồn đầu vào. Mục là suy luận hoặc giả định cần SA kiểm tra trước khi dùng. Model chính thức của dự án không đổi. File nằm ở <code>workspaces/${esc(S.ws)}/quick-re/${esc(r.id)}/</code>.</div>`;
  if (s)
    out += `<div class="stats">
      <div class="stat"><span>File đã đọc</span><b>${s.counts.included}</b></div>
      <div class="stat"><span>Thành phần đưa vào</span><b>${s.counts.applied}</b></div>
      <div class="stat"><span>Bị loại</span><b>${s.counts.dropped}</b></div>
      <div class="stat"><span>Sơ đồ vẽ được</span><b>${s.views.filter((v) => v.hasContent).length} / ${s.views.length}</b></div>
      <div class="stat"><span>Lỗi / cảnh báo</span><b>${s.counts.errors} / ${s.counts.warnings}</b></div>
    </div>`;
  out += `<div class="tabs" role="tablist" style="margin-top:16px">${TABS.filter(([k]) => k !== "adr" || file("ADR.md"))
    .map(([k, n]) => `<button role="tab" class="${S.tab === k ? "on" : ""}" aria-selected="${S.tab === k}" data-tab="${k}">${n}</button>`)
    .join("")}</div><div class="tabbody">`;
  out +=
    S.tab === "report"
      ? docTab("QUICK-RE.md", "Lần chạy này không có báo cáo.")
      : S.tab === "sad"
        ? docTab("SAD.md", "Lần chạy này không sinh được SAD (model không đúng schema).")
        : S.tab === "views"
          ? viewsTab()
          : S.tab === "rtm"
            ? docTab("RTM.md", "Lần chạy này không có RTM.")
            : S.tab === "adr"
              ? docTab("ADR.md", "Không có ADR.")
              : S.tab === "model"
                ? rawTab("model.yaml", "model")
                : rawTab("changeset.yaml", "đề xuất nào");
  out += "</div>";
  out += `<details style="margin-top:14px"><summary>Mọi file của lần chạy (${r.files.length})</summary>${r.files
    .map((f) => `<div class="item"><span class="mono">${esc(f.path)}</span> <button class="btn sm" data-dl="${esc(f.path)}">Tải</button></div>`)
    .join("")}</details>`;
  return out;
}

function render(): void {
  diagrams.length = 0;
  const options = S.workspaces
    .filter((w) => !w.error)
    .map((w) => `<option value="${esc(w.id)}" ${w.id === S.ws ? "selected" : ""}>${esc(w.name ?? w.id)}</option>`)
    .join("");
  let out = `<h1 style="font-size:22px">Xem lại kết quả Quick RE</h1>
    <p class="hint" style="margin-top:4px">Mỗi lần chạy Quick RE ghi một bộ tài liệu riêng: báo cáo, SAD, sơ đồ, ERD, RTM, model tự sinh. Trang này chỉ để xem, không thay đổi gì.</p>
    <section class="panel"><h2>Dự án</h2>
      ${options ? `<div class="row"><select id="ws">${options}</select><button class="btn" data-act="reload">Tải lại danh sách</button></div>` : '<p class="empty">Chưa có dự án nào.</p>'}
    </section>`;
  if (S.error) out += `<div class="banner badb"><b>Không tải được.</b> ${esc(S.error)}</div>`;
  if (S.ws) out += `<section class="panel"><h2>Các lần chạy (${S.runs.length})</h2><p class="hint">Mới nhất ở trên. Bấm mã lần chạy để mở.</p>${runList()}</section>`;
  if (S.loading) out += '<p class="empty"><span class="spin"></span> Đang mở…</p>';
  else if (S.run) out += runDetail();
  $("#main").innerHTML = out;
  void fillDiagrams();
}

async function loadRuns(): Promise<void> {
  S.error = "";
  try {
    S.runs = S.ws ? await api.quickRuns(S.ws) : [];
  } catch (e) {
    S.runs = [];
    S.error = errMsg(e);
  }
}

async function openRun(id: string): Promise<void> {
  S.loading = true;
  S.error = "";
  render();
  try {
    S.run = await api.quickRun(S.ws, id);
    S.tab = "report";
    history.replaceState(null, "", `#${encodeURIComponent(S.ws)}/${encodeURIComponent(id)}`);
  } catch (e) {
    S.run = undefined;
    S.error = errMsg(e);
  } finally {
    S.loading = false;
    render();
  }
}

document.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-run],[data-tab],[data-dl],[data-act]");
  if (!el) return;
  if (el.dataset.run) {
    ev.preventDefault();
    void openRun(el.dataset.run);
  } else if (el.dataset.tab) {
    S.tab = el.dataset.tab as Tab;
    render();
  } else if (el.dataset.dl) download(el.dataset.dl);
  else if (el.dataset.act === "reload") void loadRuns().then(render);
});

document.addEventListener("change", (ev) => {
  const el = ev.target as HTMLElement;
  if (el.id === "ws") {
    S.ws = (el as HTMLSelectElement).value;
    S.run = undefined;
    history.replaceState(null, "", `#${encodeURIComponent(S.ws)}`);
    void loadRuns().then(render);
  }
});

async function boot(): Promise<void> {
  try {
    S.workspaces = await api.workspaces();
  } catch (e) {
    $("#main").innerHTML = `<div class="banner badb"><b>Không kết nối được máy chủ.</b> ${esc(errMsg(e))}<p class="hint">Chạy <code>pnpm bff</code> trong thư mục dự án rồi tải lại trang.</p></div>`;
    return;
  }
  // #<ws>/<run> opens a run directly (link from the main page after a Quick RE).
  const [wsHash, runHash] = decodeURIComponent(location.hash.slice(1)).split("/");
  const ok = (id?: string) => !!id && S.workspaces.some((w) => w.id === id && !w.error);
  S.ws = ok(wsHash) ? wsHash! : (S.workspaces.find((w) => !w.error)?.id ?? "");
  await loadRuns();
  if (runHash && S.runs.some((r) => r.id === runHash)) await openRun(runHash);
  else render();
}

void boot();
