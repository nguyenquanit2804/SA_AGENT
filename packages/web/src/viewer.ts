// Full-screen diagram viewer shared by every page: click a rendered diagram (.canvas svg) to open it,
// then zoom with the wheel or buttons and drag to move. Works on the SVG Mermaid already produced;
// nothing is re-rendered or sent anywhere. Importing this module installs the click handler once.

const MIN = 0.1;
const MAX = 12;

let overlay: HTMLElement | undefined;
let stage: HTMLElement;
let host: HTMLElement;
let label: HTMLElement;
let svgW = 0;
let svgH = 0;
let scale = 1;
let tx = 0;
let ty = 0;

function apply(): void {
  host.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  label.textContent = `${Math.round(scale * 100)}%`;
}

/** Zooms by `factor`, keeping the point (cx, cy) of the stage under the cursor still. */
function zoomAt(factor: number, cx: number, cy: number): void {
  const next = Math.min(MAX, Math.max(MIN, scale * factor));
  const k = next / scale;
  tx = cx - (cx - tx) * k;
  ty = cy - (cy - ty) * k;
  scale = next;
  apply();
}

function fit(): void {
  const r = stage.getBoundingClientRect();
  const pad = 24;
  scale = Math.min((r.width - pad * 2) / svgW, (r.height - pad * 2) / svgH, MAX);
  tx = (r.width - svgW * scale) / 2;
  ty = (r.height - svgH * scale) / 2;
  apply();
}

function actual(): void {
  const r = stage.getBoundingClientRect();
  scale = 1;
  tx = (r.width - svgW) / 2;
  ty = Math.max(16, (r.height - svgH) / 2);
  apply();
}

function center(): [number, number] {
  const r = stage.getBoundingClientRect();
  return [r.width / 2, r.height / 2];
}

function close(): void {
  overlay?.remove();
  overlay = undefined;
  document.body.style.overflow = "";
  document.removeEventListener("keydown", onKey);
}

function onKey(e: KeyboardEvent): void {
  if (e.key === "Escape") close();
  else if (e.key === "+" || e.key === "=") zoomAt(1.25, ...center());
  else if (e.key === "-") zoomAt(0.8, ...center());
  else if (e.key === "0") fit();
  else if (e.key === "1") actual();
}

function download(svg: SVGSVGElement, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  a.download = `${name}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function open(source: SVGSVGElement, title: string): void {
  close();
  const svg = source.cloneNode(true) as SVGSVGElement;
  const vb = source.viewBox.baseVal;
  const box = source.getBoundingClientRect();
  svgW = vb && vb.width ? vb.width : box.width || 800;
  svgH = vb && vb.height ? vb.height : box.height || 600;
  // Mermaid caps the size with an inline max-width; the viewer sizes the SVG at its natural size instead.
  svg.removeAttribute("style");
  svg.setAttribute("width", String(svgW));
  svg.setAttribute("height", String(svgH));

  overlay = document.createElement("div");
  overlay.className = "dv";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", `Xem sơ đồ ${title}`);
  overlay.innerHTML = `<div class="dv-bar">
      <b class="dv-t"></b>
      <button type="button" data-dv="out" title="Thu nhỏ (−)">−</button>
      <span class="dv-z">100%</span>
      <button type="button" data-dv="in" title="Phóng to (+)">+</button>
      <button type="button" data-dv="fit" title="Vừa màn hình (0)">Vừa màn hình</button>
      <button type="button" data-dv="one" title="Kích thước thật (1)">100%</button>
      <button type="button" data-dv="svg" title="Tải sơ đồ dạng SVG">Tải SVG</button>
      <button type="button" data-dv="close" title="Đóng (Esc)">Đóng ✕</button>
    </div>
    <div class="dv-stage"><div class="dv-host"></div></div>
    <p class="dv-hint">Lăn chuột để phóng to/thu nhỏ, kéo để di chuyển, bấm đúp để phóng to tại chỗ. Phím: + − 0 (vừa màn hình) 1 (100%) Esc (đóng).</p>`;
  (overlay.querySelector(".dv-t") as HTMLElement).textContent = title;
  stage = overlay.querySelector(".dv-stage") as HTMLElement;
  host = overlay.querySelector(".dv-host") as HTMLElement;
  label = overlay.querySelector(".dv-z") as HTMLElement;
  host.appendChild(svg);
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onKey);

  overlay.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dv]");
    if (!b) return;
    const a = b.dataset.dv;
    if (a === "in") zoomAt(1.25, ...center());
    else if (a === "out") zoomAt(0.8, ...center());
    else if (a === "fit") fit();
    else if (a === "one") actual();
    else if (a === "svg") download(svg, title.replace(/[^\p{L}\p{N}_-]+/gu, "-") || "so-do");
    else if (a === "close") close();
  });

  stage.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
  stage.addEventListener("dblclick", (e) => {
    const r = stage.getBoundingClientRect();
    zoomAt(2, e.clientX - r.left, e.clientY - r.top);
  });

  // Drag to pan (mouse, pen, one finger); two fingers pinch to zoom.
  const pts = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add("drag");
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  });
  stage.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) {
      tx += e.clientX - p.x;
      ty += e.clientY - p.y;
      apply();
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const r = stage.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a!.x + b!.x) / 2 - r.left, (a!.y + b!.y) / 2 - r.top);
      pinch = d;
    }
  });
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = 0;
    if (pts.size === 0) stage.classList.remove("drag");
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);

  fit();
  (overlay.querySelector('[data-dv="close"]') as HTMLElement).focus();
}

/** Title for the viewer: the nearest heading before the diagram, else a generic name. */
function titleFor(canvas: HTMLElement): string {
  let el: Element | null = canvas;
  while (el) {
    let prev = el.previousElementSibling;
    while (prev) {
      if (/^H[1-5]$/.test(prev.tagName)) return (prev.textContent ?? "").trim();
      prev = prev.previousElementSibling;
    }
    el = el.parentElement;
  }
  return "Sơ đồ";
}

document.addEventListener("click", (e) => {
  const canvas = (e.target as HTMLElement).closest<HTMLElement>(".canvas");
  const svg = canvas?.querySelector("svg");
  if (!canvas || !svg) return;
  e.preventDefault();
  open(svg, titleFor(canvas));
});
