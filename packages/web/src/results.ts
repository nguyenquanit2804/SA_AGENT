// Plain-Vietnamese rendering of a discovery result, shared by the simple page (index.html) and the
// full workbench (workbench.html) so both show the same thing in the same words. Pure HTML strings:
// each page supplies how diagrams are drawn and what "go review" links to.
import type { ChangeDto, DiscoveryDto } from "./api.js";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const KIND_VN: Record<string, string> = {
  System: "Hệ thống",
  Application: "Ứng dụng",
  ApplicationComponent: "Thành phần ứng dụng",
  Interface: "API / giao diện tích hợp",
  Event: "Sự kiện",
  DataEntity: "Bảng / thực thể dữ liệu",
  DataStore: "Kho dữ liệu",
  Service: "Dịch vụ (service)",
  ServiceCapability: "Năng lực nghiệp vụ",
  Actor: "Người dùng / tác nhân",
  UseCase: "Use case",
  Flow: "Luồng nghiệp vụ",
  FlowStep: "Bước trong luồng",
  Relationship: "Quan hệ giữa các thành phần",
};

const OBS_VN: Record<string, string> = {
  "calls-service": "Gọi sang service khác",
  "calls-host": "Có địa chỉ tới hệ thống bên ngoài",
  "deployed-as": "Cấu hình triển khai",
};

export type ResultTab = "found" | "diagrams" | "sad" | "rtm" | "notes" | "coverage";
export const RESULT_TABS: [ResultTab, string][] = [
  ["found", "Thành phần tìm thấy"],
  ["diagrams", "Sơ đồ"],
  ["sad", "Tài liệu SAD"],
  ["rtm", "Truy vết yêu cầu (RTM)"],
  ["notes", "Ghi nhận & câu hỏi"],
  ["coverage", "Mức độ đọc nguồn"],
];

export type ResultCtx = {
  /** Returns a placeholder element for a Mermaid source; the page renders it after insertion. */
  diagram: (src: string) => string;
  /** The server has an AI provider configured. */
  aiEnabled: boolean;
  tab: ResultTab;
  /** HTML of the last "next step": where to review the saved change set. */
  reviewHint: (changeSetId: string) => string;
};

const plural = (n: number, what: string) => `${n.toLocaleString("vi-VN")} ${what}`;

/* ---------- Minimal Markdown (headings, tables, lists, quotes, code, mermaid) ---------- */
function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|\W)_([^_]+)_(?=\W|$)/g, "$1<i>$2</i>");
}
export function markdown(md: string, diagram: (src: string) => string): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const fence = /^```(\w*)/.exec(l);
    if (fence) {
      const body: string[] = [];
      while (++i < lines.length && !lines[i]!.startsWith("```")) body.push(lines[i]!);
      out.push(fence[1] === "mermaid" ? diagram(body.join("\n")) : `<pre class="mono">${esc(body.join("\n"))}</pre>`);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)/.exec(l);
    if (h) {
      const n = Math.min(h[1]!.length + 1, 5);
      out.push(`<h${n} class="md-h">${inline(h[2]!)}</h${n}>`);
      continue;
    }
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      for (; i < lines.length && lines[i]!.startsWith("|"); i++) {
        const cells = lines[i]!.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
      }
      i--;
      const [head, ...body] = rows;
      out.push(
        `<div class="tbl"><table><thead><tr>${(head ?? []).map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(l)) {
      const items: string[] = [];
      for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]!); i++) items.push(`<li>${inline(lines[i]!.replace(/^\s*[-*]\s+/, ""))}</li>`);
      i--;
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }
    if (l.startsWith(">")) {
      out.push(`<blockquote class="hint">${inline(l.replace(/^>\s?/, ""))}</blockquote>`);
      continue;
    }
    if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  return out.join("\n");
}

/** Saves a preview file (SAD.md, RTM.md…) from the result as a download. */
export function downloadPreview(d: DiscoveryDto | undefined, path: string): void {
  const f = d?.preview?.files.find((x) => x.path === path);
  if (!f) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([f.content], { type: "text/markdown;charset=utf-8" }));
  a.download = path.split("/").pop()!;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Summary and next steps ---------- */
function summary(d: DiscoveryDto, x: ResultCtx): string {
  const changes = d.changeSet?.changes ?? [];
  const byKind = new Map<string, number>();
  for (const c of changes) byKind.set(c.kind, (byKind.get(c.kind) ?? 0) + 1);
  const found = [...byKind].map(([k, n]) => `${n} ${KIND_VN[k] ?? k}`).join(", ");
  const cov = d.ai?.coverage;
  const failed = cov?.chunks.filter((c) => !c.ok).length ?? 0;
  const lines = [
    `Đã quét <b>${plural(d.counts.scanned, "file")}</b>, đọc nội dung <b>${plural(d.counts.included, "file")}</b>${d.counts.excluded ? `; bỏ qua ${plural(d.counts.excluded, "file")} thư mục build, file nhị phân hoặc quá lớn` : ""}.`,
    changes.length ? `Tìm thấy <b>${plural(changes.length, "thành phần mới")}</b>: ${esc(found)}.` : "Không tìm thấy thành phần nào mới so với những gì dự án đã có.",
    cov
      ? `AI đã đọc ${plural(cov.sent, "file")}, chia thành ${plural(cov.chunks.length, "phần")} đọc song song${failed ? `; <b>${failed} phần bị lỗi</b>, xem tab "Mức độ đọc nguồn"` : ""}. Mỗi ý AI đưa ra đều được đối chiếu với đúng dòng trong file; ý không khớp đã bị loại.`
      : x.aiEnabled
        ? ""
        : "Lần này chỉ dùng bộ đọc có sẵn (không có AI), nên chưa suy ra được hệ thống, service hay luồng nghiệp vụ.",
  ].filter(Boolean);
  return `<section class="panel sum"><h2>Kết quả</h2>${lines.map((l) => `<p>${l}</p>`).join("")}
    <div class="stats">
      <div class="stat"><span>File đã đọc</span><b>${d.counts.included}</b></div>
      <div class="stat"><span>Thành phần mới</span><b>${changes.length}</b></div>
      <div class="stat"><span>Sơ đồ vẽ được</span><b>${d.preview ? `${d.preview.views.filter((v) => v.hasContent).length} / ${d.preview.views.length}` : "—"}</b></div>
      <div class="stat"><span>Câu hỏi cần trả lời</span><b>${d.ai?.questions.length ?? 0}</b></div>
    </div></section>`;
}

function nextSteps(d: DiscoveryDto, x: ResultCtx): string {
  const todo: string[] = [];
  const empty = d.preview?.views.filter((v) => !v.hasContent) ?? [];
  if (empty.length) todo.push(`Còn <b>${empty.length} sơ đồ</b> chưa vẽ được vì thiếu thông tin (${esc(empty.map((v) => v.title).join(", "))}). Tab <b>Sơ đồ</b> giải thích từng sơ đồ thiếu gì và cách bổ sung.`);
  if (d.ai?.questions.length) todo.push(`Trả lời <b>${d.ai.questions.length} câu hỏi</b> mà nguồn chưa đủ bằng chứng (tab <b>Ghi nhận & câu hỏi</b>).`);
  if (d.observations.length) todo.push(`Xác nhận <b>${d.observations.length} ghi nhận</b> như lời gọi sang service khác hoặc địa chỉ bên ngoài. Đây là dấu hiệu trong mã, chưa đưa vào model.`);
  const skipped = d.ai?.coverage.skipped.length ?? 0;
  if (skipped) todo.push(`<b>${skipped} file</b> chưa được AI đọc (tab <b>Mức độ đọc nguồn</b> ghi lý do). Nếu file quan trọng, hãy tách nhỏ hoặc đưa riêng thư mục đó vào.`);
  if (d.changeSet) todo.push(x.reviewHint(d.changeSet.id));
  if (!todo.length) return "";
  return `<section class="panel next"><h2>Việc nên làm tiếp</h2><ol>${todo.map((t) => `<li>${t}</li>`).join("")}</ol></section>`;
}

/* ---------- Tabs ---------- */
function changeCard(c: ChangeDto): string {
  const name = c.target.includes(" · ") ? c.target.split(" · ").slice(1).join(" · ") : c.target;
  return `<div class="item"><h4>${esc(name)} <span class="k">${esc(KIND_VN[c.kind] ?? c.kind)}</span></h4>
    ${c.desc ? `<p>${esc(c.desc)}</p>` : ""}
    <p class="hint">${c.ev.length ? `Có ${c.ev.length} chỗ trong nguồn làm bằng chứng` : "Chưa có bằng chứng"}${c.warn ? ` · ${esc(c.warn)}` : ""}</p></div>`;
}

function foundTab(d: DiscoveryDto): string {
  const changes = d.changeSet?.changes ?? [];
  const groups = new Map<string, ChangeDto[]>();
  for (const c of changes) groups.set(c.kind, [...(groups.get(c.kind) ?? []), c]);
  let out = changes.length
    ? `<p class="hint">Mỗi mục dưới đây đều chỉ ra được chỗ trong nguồn. Mục do AI suy luận cần người xác nhận khi duyệt.</p>` +
      [...groups].map(([k, list]) => `<h3 class="md-h">${esc(KIND_VN[k] ?? k)} (${list.length})</h3>${list.map(changeCard).join("")}`).join("")
    : '<p class="empty">Không tìm thấy gì mới so với những gì dự án đã có.</p>';
  if (d.existing.length)
    out += `<details><summary>Đã có trong dự án từ trước, không đề xuất lại (${d.existing.length})</summary>${d.existing.map((x) => `<div class="item">${esc(x.target)} <span class="k">${esc(KIND_VN[x.kind] ?? x.kind)}</span></div>`).join("")}</details>`;
  return out;
}

function diagramsTab(d: DiscoveryDto, x: ResultCtx): string {
  const views = d.preview?.views ?? [];
  if (!views.length) return '<p class="empty">Chưa vẽ được sơ đồ vì model còn lỗi cấu trúc. Xem bước "Kiểm tra model" để biết lỗi.</p>';
  return (
    '<p class="hint">Bản nháp: sơ đồ vẽ từ đề xuất chưa duyệt. Sơ đồ chính thức nằm ở bước "Duyệt đề xuất" sau khi đã ghi vào model.</p>' +
    views
      .map((v) => {
        const file = d.preview!.files.find((f) => f.path === `views/${v.key}.mmd`);
        const head = `<h3 class="md-h">${esc(v.title)} <span class="k">${esc(v.key)}</span></h3>`;
        if (v.hasContent && file) return head + x.diagram(file.content);
        return `${head}<div class="banner gap"><b>Chưa vẽ được.</b> ${esc(v.guidance ?? "Model chưa có đủ thông tin cho sơ đồ này.")}</div>`;
      })
      .join("")
  );
}

function docTab(d: DiscoveryDto, path: string, missing: string, x: ResultCtx): string {
  const f = d.preview?.files.find((p) => p.path === path);
  if (!f) return `<p class="empty">${missing}</p>`;
  return `<div class="row" style="margin:0 0 10px"><button class="btn sm" data-dl="${esc(path)}">Tải ${esc(path)}</button>
    <span class="hint">Bản nháp: tính từ đề xuất chưa duyệt. Phần ghi "Chưa có bằng chứng" là chỗ nguồn chưa nói tới.</span></div><div class="doc">${markdown(f.content, x.diagram)}</div>`;
}

function notesTab(d: DiscoveryDto): string {
  const q = d.ai?.questions ?? [];
  let out = `<h3 class="md-h">Câu hỏi cần SA hoặc đội dự án trả lời (${q.length})</h3>`;
  out += q.length ? q.map((s) => `<div class="item"><p>${esc(s)}</p></div>`).join("") : '<p class="empty">Không có câu hỏi mở.</p>';
  out += `<h3 class="md-h">Ghi nhận trong mã, chưa đưa vào model (${d.observations.length})</h3>`;
  out += d.observations.length
    ? `<p class="hint">Đây là dấu hiệu tìm thấy trong mã hoặc cấu hình. Chưa chắc là quan hệ thật, nên cần người xác nhận rồi mới thêm vào model.</p>` +
      d.observations.map((o) => `<div class="item"><h4>${esc(o.value)} <span class="k">${esc(OBS_VN[o.predicate] ?? o.predicate)}</span></h4><p class="hint mono">${esc(o.paths.join(", "))}</p></div>`).join("")
    : '<p class="empty">Không có.</p>';
  if (d.ai?.dropped.length)
    out += `<details><summary>Ý AI đưa ra nhưng bị loại vì không khớp nguồn (${d.ai.dropped.length})</summary><p class="hint">Bị loại nghĩa là trích dẫn không có thật trong file, sai định dạng hoặc trùng. Không cần làm gì, chỉ để đối chiếu.</p>${d.ai.dropped.map((s) => `<div class="item"><b>${esc(s.item)}</b><p class="hint">${esc(s.reason)}</p></div>`).join("")}</details>`;
  return out;
}

function coverageTab(d: DiscoveryDto): string {
  let out = `<p>Đã quét ${plural(d.counts.scanned, "file")}; đọc nội dung ${plural(d.counts.included, "file")}.</p>`;
  const cov = d.ai?.coverage;
  if (cov) {
    out += `<p class="hint">Nguồn được chia thành nhiều phần theo module, mỗi phần một lượt AI đọc song song. Mỗi file nằm trong đúng một phần. Trong mỗi phần, file quan trọng (pom.xml, package.json, OpenAPI, SQL, application.yml) được đọc trước, tài liệu đọc sau.</p>
      <div class="tbl"><table><thead><tr><th>Phần</th><th>Module</th><th>Số file</th><th>Ký tự</th><th>Kết quả</th></tr></thead><tbody>${cov.chunks
        .map(
          (c) =>
            `<tr><td>${c.index}</td><td>${esc(c.label)}</td><td>${c.files}</td><td>${c.chars.toLocaleString("vi-VN")}</td><td>${
              c.ok ? `Đọc xong: ${c.elements} thành phần, ${c.relationships} quan hệ được nêu` : `<span class="bad">Lỗi: ${esc(c.error)}</span>`
            }</td></tr>`,
        )
        .join("")}</tbody></table></div>`;
    out += cov.skipped.length
      ? `<h3 class="md-h">File AI chưa đọc (${cov.skipped.length})</h3>${cov.skipped.map((s) => `<div class="item"><span class="mono">${esc(s.file.replace(/^root#\d+:/, ""))}</span><p class="hint">${esc(s.reason)}</p></div>`).join("")}`
      : '<p class="ok">Mọi file đọc được đều đã gửi cho AI, không sót file nào.</p>';
  }
  if (d.unanalysed.length)
    out += `<details><summary>File bộ đọc có sẵn chưa phân tích được (${d.unanalysed.length})</summary><p class="hint">Thường là tài liệu hoặc mã chưa có bộ đọc riêng. Nếu có AI, nội dung này vẫn được AI đọc.</p>${d.unanalysed.map((u) => `<div class="item mono">${esc(u.path)}</div>`).join("")}</details>`;
  if (d.blocked.length)
    out += `<details open><summary>File không đọc vì có thể chứa mật khẩu hoặc khoá (${d.blocked.length})</summary><p class="hint">Nội dung các file này không được đọc, không gửi cho AI và không ghi vào bằng chứng.</p>${d.blocked.map((b) => `<div class="item mono">${esc(b.path)}</div>`).join("")}</details>`;
  return out;
}

/** Summary, next steps and the result tabs. Tab buttons carry `data-tab`, downloads `data-dl`. */
export function resultView(d: DiscoveryDto, x: ResultCtx): string {
  let out = summary(d, x) + nextSteps(d, x);
  out += `<div class="tabs" role="tablist" style="margin-top:16px">${RESULT_TABS.map(([k, n]) => `<button role="tab" class="${x.tab === k ? "on" : ""}" aria-selected="${x.tab === k}" data-tab="${k}">${n}</button>`).join("")}</div><div class="tabbody">`;
  out +=
    x.tab === "found"
      ? foundTab(d)
      : x.tab === "diagrams"
        ? diagramsTab(d, x)
        : x.tab === "sad"
          ? docTab(d, "SAD.md", "Chưa sinh được SAD vì model còn lỗi cấu trúc.", x)
          : x.tab === "rtm"
            ? docTab(d, "RTM.md", "Chưa sinh được RTM.", x)
            : x.tab === "notes"
              ? notesTab(d)
              : coverageTab(d);
  return out + "</div>";
}

/* ---------- Hand-off between the two pages (same tab, sessionStorage) ---------- */
export type Handoff = { ws: string; input: string; result?: DiscoveryDto };
const HANDOFF_KEY = "archi.handoff";
export function saveHandoff(h: Handoff): void {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(h));
  } catch {
    // Too large or storage blocked: retry without the result, so at least project and sources carry over.
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ ws: h.ws, input: h.input }));
    } catch {
      /* storage unavailable */
    }
  }
}
export function readHandoff(): Handoff | undefined {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return undefined;
    const h = JSON.parse(raw) as Handoff;
    return typeof h?.ws === "string" && typeof h.input === "string" ? h : undefined;
  } catch {
    return undefined;
  }
}
