// One-screen SA Workbench, laid out as the workflow it is:
//   1. Chọn dự án → 2. Đưa nguồn → 3. Phân tích → 4. Xem kết quả → 5. Duyệt (bản đầy đủ).
// The server always runs the deterministic readers (manifests, OpenAPI, SQL, Spring/JPA) and, when
// AI is configured, splits the sources into parts read in parallel; the engine checks every AI claim
// against the files. The result is rendered by results.ts (shared with workbench.html). Project,
// sources and the last result are handed to the full workbench through sessionStorage, so it opens
// on the same project with the same inputs. Nothing is written to the model until review there.
import "./viewer.js";
import { api, ApiError, type AiStatusDto, type DiscoveryDto, type QuickReDto, type WorkspaceDto } from "./api.js";
import { downloadPreview, esc, readHandoff, resultView, saveHandoff, type ResultTab } from "./results.js";

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;

const S = {
  workspaces: [] as WorkspaceDto[],
  ws: "",
  ai: undefined as AiStatusDto | undefined,
  input: "",
  newName: "",
  creating: false,
  busy: false,
  startedAt: 0,
  error: "",
  result: undefined as DiscoveryDto | undefined,
  tab: "found" as ResultTab,
  /** Set when the last result came from Quick RE (unattended, unreviewed, written to its own folder). */
  run: undefined as QuickReDto["run"] | undefined,
  quick: false,
};

function errMsg(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return e instanceof Error ? e.message : String(e);
}

function persist(): void {
  if (S.ws) saveHandoff({ ws: S.ws, input: S.input, result: S.result });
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
    els.forEach((el) => (el.innerHTML = '<p class="empty">Không tải được thư viện vẽ sơ đồ (cần mạng tới cdn.jsdelivr.net). Nội dung khác vẫn dùng được.</p>'));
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

/* ---------- Workflow bar ---------- */
const STEPS = ["Chọn dự án", "Đưa nguồn vào", "Phân tích", "Xem kết quả", "Duyệt và ghi vào model"];
function currentStep(): number {
  if (!S.ws) return 0;
  if (S.busy) return 2;
  if (S.result) return 3;
  return S.input.trim() ? 2 : 1;
}
function stepper(): string {
  const cur = currentStep();
  return `<ol class="flow" aria-label="Các bước">${STEPS.map(
    (s, i) => `<li class="${i < cur ? "done" : i === cur ? "now" : ""}"${i === cur ? ' aria-current="step"' : ""}><span>${i < cur ? "✓" : i + 1}</span>${s}</li>`,
  ).join("")}</ol>`;
}

/* ---------- Progress while analysing ---------- */
function progress(): string {
  const secs = Math.floor((Date.now() - S.startedAt) / 1000);
  const ai = !!S.ai?.enabled;
  const steps = [
    "Quét nguồn: lấy danh sách file, bỏ thư mục build, chặn file có thể chứa mật khẩu",
    "Bộ đọc có sẵn: pom.xml / package.json, OpenAPI, SQL, Controller / Entity / Feign của Spring",
    ...(ai ? ["Chia nguồn thành nhiều phần theo module, AI đọc các phần song song", "Đối chiếu từng ý AI đưa ra với đúng dòng trong file, loại ý không khớp"] : []),
    "Dựng bản nháp sơ đồ, SAD và RTM",
  ];
  return `<section class="panel prog"><h2><span class="spin"></span> Đang phân tích… <span class="hint">${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}</span></h2>
    <p class="hint">Nguồn lớn có thể mất vài phút${ai ? " vì AI phải đọc từng phần" : ""}. Bạn có thể để trang mở và làm việc khác.</p>
    <ul>${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></section>`;
}

/* ---------- Page ---------- */
function render(): void {
  diagrams.length = 0;
  const useAi = !!S.ai?.enabled;
  const options = S.workspaces
    .filter((w) => !w.error)
    .map((w) => `<option value="${esc(w.id)}" ${w.id === S.ws ? "selected" : ""}>${esc(w.name ?? w.id)}</option>`)
    .join("");
  let out = `<h1 style="font-size:22px">Phân tích kiến trúc từ mã nguồn và tài liệu</h1>
    <p class="hint" style="margin-top:4px">Đưa vào thư mục dự án hoặc link repo. Công cụ đọc nguồn, liệt kê ứng dụng, API, bảng dữ liệu và quan hệ, rồi dựng bản nháp sơ đồ, SAD và RTM. Mọi thứ đều chỉ ra được chỗ trong nguồn, và chỉ ghi vào model sau khi được duyệt.</p>
    ${stepper()}
    <section class="panel">
      <h2><span class="n">1</span> Chọn dự án</h2>
      <p class="hint">Mỗi dự án giữ riêng model, bằng chứng và tài liệu. Chưa có thì tạo mới, chỉ cần đặt tên.</p>
      ${
        S.creating || !options
          ? `<form id="fnew" class="row"><input id="newname" type="text" placeholder="Tên dự án, vd. Chuyển tiền liên ngân hàng" value="${esc(S.newName)}" style="flex:1;min-width:220px" required>
             <button class="btn pri" type="submit">Tạo dự án</button>${options ? '<button class="btn" type="button" data-act="cancel-new">Huỷ</button>' : ""}</form>`
          : `<div class="row"><select id="ws" ${S.busy ? "disabled" : ""}>${options}</select><button class="btn" type="button" data-act="new" ${S.busy ? "disabled" : ""}>+ Dự án mới</button></div>`
      }
    </section>
    <form id="f" class="panel">
      <h2><span class="n">2</span> Đưa nguồn vào</h2>
      <label for="src" class="hint">Mỗi dòng một nguồn. Có thể đưa nhiều nguồn cùng lúc:</label>
      <ul class="hint tight">
        <li>Thư mục dự án trên máy, vd. <code>D:\\src\\payment-service</code> (dự án nhiều module thì đưa thư mục gốc)</li>
        <li>Link repo GitHub/GitLab, vd. <code>https://github.com/org/repo</code> (repo private dùng đăng nhập Git sẵn có trên máy)</li>
        <li>Thư mục tài liệu BRD/URD dạng .md hoặc .txt (Word/PDF chưa đọc được, hãy lưu thành .md)</li>
      </ul>
      <textarea id="src" rows="4" placeholder="D:\\src\\mobile-banking&#10;https://github.com/org/payment-service&#10;D:\\docs\\brd" ${S.busy ? "disabled" : ""}>${esc(S.input)}</textarea>
      <h2 style="margin-top:14px"><span class="n">3</span> Phân tích</h2>
      <div class="row"><button class="btn pri" type="submit" data-mode="review" ${S.busy || !S.ws || !S.input.trim() ? "disabled" : ""}>${S.busy && !S.quick ? '<span class="spin"></span> Đang phân tích…' : "Bắt đầu phân tích"}</button>
      <button class="btn" type="submit" data-mode="quick" ${S.busy || !S.ws || !S.input.trim() ? "disabled" : ""} title="Chạy một mạch tới SAD, sơ đồ, ERD, RTM, không chờ duyệt">${S.busy && S.quick ? '<span class="spin"></span> Đang chạy Quick RE…' : "Quick RE: chạy một mạch, không duyệt"}</button>
      <span class="hint">${
        !S.ws
          ? "Chọn hoặc tạo dự án trước."
          : !S.input.trim()
            ? "Nhập ít nhất một nguồn để bật nút."
            : useAi
              ? `Có dùng AI (${esc([S.ai!.kind, S.ai!.model].filter(Boolean).join(" "))}${S.ai!.endpoint ? `, qua ${esc(S.ai!.endpoint)}` : ""}). Nội dung nguồn sẽ được gửi tới AI này; file .env, khoá và dòng giống mật khẩu được che trước khi gửi.`
              : "Máy chủ chưa bật AI nên chỉ dùng bộ đọc có sẵn."
      }</span></div>
      <p class="hint" style="margin-top:8px"><b>Bắt đầu phân tích</b>: kết quả là đề xuất, người có thẩm quyền duyệt rồi mới ghi vào model. <b>Quick RE</b>: công cụ (và AI nếu bật) tự làm từ đầu đến cuối, bỏ mục không qua kiểm tra, sinh SAD, sơ đồ, ERD, RTM ngay. Kết quả ghi vào thư mục riêng <code>quick-re/</code> của dự án, có ghi rõ là chưa có người duyệt; model chính thức không đổi.</p>
    </form>`;
  if (S.busy) out += progress();
  if (S.error)
    out += `<div class="banner badb"><b>Không phân tích được.</b> ${esc(S.error)}<p class="hint" style="margin-top:6px">Kiểm tra lại đường dẫn hoặc link repo. Nếu lỗi do AI (hết thời gian, không kết nối được), thử lại hoặc đưa ít nguồn hơn.</p></div>`;
  if (S.result && S.run) out += `<h2 class="sec"><span class="n">4</span> Kết quả Quick RE</h2>` + quickBanner(S.run);
  if (S.result)
    out +=
      (S.run ? "" : `<h2 class="sec"><span class="n">4</span> Xem kết quả</h2>`) +
      resultView(S.result, {
        diagram,
        aiEnabled: useAi,
        tab: S.tab,
        reviewHint: (id) =>
          S.run
            ? `Đây là kết quả tự sinh, chưa duyệt. Muốn đưa vào model chính thức, bấm <b>Bắt đầu phân tích</b> với cùng nguồn rồi duyệt ở bản đầy đủ. Toàn bộ đề xuất của lần chạy này nằm ở <code>${esc(S.run.folder)}/changeset.yaml</code> (mã ${esc(id)}).`
            : `Khi đã ổn, mở <a href="workbench.html#model">bản đầy đủ</a> (đã điền sẵn dự án, nguồn và kết quả này) để người có thẩm quyền <b>duyệt</b> đề xuất <code>${esc(id)}</code> và ghi vào model. Trước khi duyệt, mọi thứ trên trang này chỉ là bản nháp.`,
      });
  $("#main").innerHTML = out;
  void fillDiagrams();
}

function quickBanner(run: QuickReDto["run"]): string {
  const dropped = run.dropped.length
    ? `<details><summary>${run.dropped.length} mục bị loại vì không qua kiểm tra</summary>${run.dropped
        .map((d) => `<div class="item"><b>${esc(d.target)}</b><p class="hint">${esc(d.reasons.join("; "))}</p></div>`)
        .join("")}</details>`
    : "";
  return `<div class="banner gap"><b>Tự sinh, chưa có người duyệt.</b> Đã đưa ${run.applied.length} mục vào model tự sinh${run.dropped.length ? `, loại ${run.dropped.length} mục` : ""}. Các file đã ghi vào <code>workspaces/${esc(run.folder)}/</code>: ${run.files.map((f) => `<code>${esc(f)}</code>`).join(", ")}. Mục là suy luận hoặc giả định cần SA kiểm tra trước khi dùng. Model chính thức của dự án không đổi. <a href="quick-re.html#${encodeURIComponent(S.ws)}/${encodeURIComponent(run.id)}">Mở trang xem lại lần chạy này</a>.${dropped}</div>`;
}

let ticker: ReturnType<typeof setInterval> | undefined;
async function analyse(quick = false): Promise<void> {
  const sources = S.input.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!sources.length || !S.ws) return;
  S.busy = true;
  S.startedAt = Date.now();
  S.error = "";
  S.result = undefined;
  S.run = undefined;
  S.quick = quick;
  render();
  ticker = setInterval(() => {
    const h = document.querySelector(".prog h2 .hint");
    if (h) {
      const secs = Math.floor((Date.now() - S.startedAt) / 1000);
      h.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    }
  }, 1000);
  try {
    if (quick) {
      const r = await api.quickRe(S.ws, sources, !!S.ai?.enabled);
      S.result = r;
      S.run = r.run;
    } else S.result = await api.discover(S.ws, sources, undefined, !!S.ai?.enabled);
    S.tab = "found";
  } catch (e) {
    S.error = errMsg(e);
  } finally {
    clearInterval(ticker);
    S.busy = false;
    persist();
    render();
  }
}

async function createProject(): Promise<void> {
  const name = S.newName.trim();
  if (!name) return;
  try {
    const w = await api.createWorkspace(name);
    S.workspaces = await api.workspaces();
    S.ws = w.id;
    S.creating = false;
    S.newName = "";
    S.result = undefined;
    S.error = "";
    persist();
  } catch (e) {
    S.error = errMsg(e);
  }
  render();
}

document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  if (form.id === "fnew") {
    S.newName = ($("#newname") as HTMLInputElement).value;
    void createProject();
  } else {
    S.input = ($("#src") as HTMLTextAreaElement).value;
    void analyse((ev as SubmitEvent).submitter?.dataset.mode === "quick");
  }
});

document.addEventListener("change", (ev) => {
  const el = ev.target as HTMLElement;
  if (el.id === "ws") {
    S.ws = (el as HTMLSelectElement).value;
    S.result = undefined;
    S.error = "";
    persist();
    render();
  }
});

document.addEventListener("input", (ev) => {
  const el = ev.target as HTMLElement;
  if (el.id === "newname") S.newName = (el as HTMLInputElement).value;
  if (el.id === "src") {
    const had = !!S.input.trim();
    S.input = (el as HTMLTextAreaElement).value;
    persist();
    // Re-render only when the button state changes, so typing keeps focus and caret.
    if (had !== !!S.input.trim()) {
      const pos = (el as HTMLTextAreaElement).selectionStart;
      render();
      const t = $("#src") as HTMLTextAreaElement;
      t.focus();
      t.setSelectionRange(pos, pos);
    }
  }
});

document.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-tab],[data-act],[data-dl]");
  if (!el) return;
  if (el.dataset.tab) {
    S.tab = el.dataset.tab as ResultTab;
    render();
  } else if (el.dataset.dl) downloadPreview(S.result, el.dataset.dl);
  else if (el.dataset.act === "new") {
    S.creating = true;
    render();
    ($("#newname") as HTMLInputElement | null)?.focus();
  } else if (el.dataset.act === "cancel-new") {
    S.creating = false;
    render();
  }
});

async function boot(): Promise<void> {
  try {
    S.workspaces = await api.workspaces();
    S.ai = await api.aiStatus().catch(() => undefined);
  } catch (e) {
    $("#main").innerHTML = `<div class="banner badb"><b>Không kết nối được máy chủ.</b> ${esc(errMsg(e))}<p class="hint">Chạy <code>pnpm bff</code> trong thư mục dự án rồi tải lại trang.</p></div>`;
    return;
  }
  // Coming back from the full workbench: keep the same project, sources and result.
  const h = readHandoff();
  const ok = (id: string) => S.workspaces.some((w) => w.id === id && !w.error);
  if (h && ok(h.ws)) {
    S.ws = h.ws;
    S.input = h.input;
    S.result = h.result;
  } else S.ws = S.workspaces.find((w) => !w.error)?.id ?? "";
  render();
}

void boot();
