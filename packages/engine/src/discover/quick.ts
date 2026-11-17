// Quick RE: one unattended run from sources to documents, with no human approval.
//   scan results → deterministic readers (+ AI when a provider is given) → proposed change set
//   → dry-run → drop every change the checks reject → documents from the resulting model.
// The official model, evidence store, baselines and audit are never touched: the caller writes
// `files` to a separate folder. Every document says it was generated without human review.
// Pure apart from the provider calls: reads nothing, writes nothing.
import { stringify } from "yaml";
import { checkChangeSet, type EvidenceStore } from "../change/changeset.js";
import type { ChangeSet } from "../change/schema.js";
import { generateDeliverables, type Generated } from "../docs/deliverables.js";
import { validateModel, type ValidationResult } from "../validate.js";
import type { ScanResult } from "./scan.js";
import { proposeChangeSet, type DiscoveryResult } from "./propose.js";
import { discoverWithAi, type AiPromptOptions, type AiProvider, type AiRunResult } from "./ai.js";

export type QuickReOptions = AiPromptOptions & {
  now: string;
  runId?: string;
  store?: EvidenceStore;
};

export type QuickReDropped = { change_id: string; target: string; reasons: string[] };

export type QuickReResult = {
  runId: string;
  deterministic: DiscoveryResult;
  ai?: AiRunResult;
  /** Everything proposed (deterministic + AI), as a change set; undefined when nothing was found. */
  changeSet?: ChangeSet;
  /** Change ids kept in the generated model. */
  applied: string[];
  /** Changes left out because a check failed on them, with the reasons. */
  dropped: QuickReDropped[];
  /** The model the documents were generated from (base model plus the kept changes). */
  model: unknown;
  validation: ValidationResult;
  /** Undefined when even the base model fails its schema. */
  generated?: Generated;
  /** Files of the run, relative paths: docs, views, model snapshot, change set, report. */
  files: { path: string; content: string }[];
};

export const QUICK_RE_BANNER =
  "> **Quick RE: tài liệu do công cụ và AI tự sinh, CHƯA có người duyệt.** Nội dung suy ra từ mã nguồn và tài liệu đầu vào; mục là suy luận (inference) hoặc giả định (assumption) cần SA kiểm tra trước khi dùng. Không phải model chính thức của dự án.";

const MAX_ROUNDS = 10;

function label(t: { type: string; id: string }): string {
  return `${t.type} ${t.id}`;
}

/** Runs discovery and generation end to end; failed changes are dropped, never forced in. */
export async function quickReverseEngineer(model: unknown, scans: ScanResult[], provider: AiProvider | undefined, o: QuickReOptions): Promise<QuickReResult> {
  const runId = o.runId ?? `QRE-${o.now.replace(/\D/g, "").slice(0, 14)}`;
  let deterministic: DiscoveryResult;
  let ai: AiRunResult | undefined;
  let changeSet: ChangeSet | undefined;
  if (provider) {
    const r = await discoverWithAi(model, scans, provider, { ...o, now: o.now, changeSetId: `CS-${runId}`, store: o.store, createdBy: `ai:${provider.id}` });
    deterministic = r.deterministic;
    ai = r.ai;
    changeSet = r.changeSet;
  } else {
    deterministic = proposeChangeSet(model, scans, { now: o.now, changeSetId: `CS-${runId}`, store: o.store, createdBy: "archi:quick-re" });
    changeSet = deterministic.changeSet;
  }

  const { after: settled, dropped } = changeSet ? keepPassing(model, changeSet, o.store) : { after: model, dropped: [] as QuickReDropped[] };
  const droppedIds = new Set(dropped.map((d) => d.change_id));
  let after: unknown = settled;
  const applied = (changeSet?.changes ?? []).map((c) => c.id).filter((id) => !droppedIds.has(id));
  if (applied.length === 0) after = model;

  const validation = validateModel(after, { profile: "draft" });
  let generated: Generated | undefined;
  try {
    generated = generateDeliverables(after, { profile: "draft" });
  } catch {
    generated = undefined;
  }

  const files: { path: string; content: string }[] = [];
  for (const d of generated?.deliverables ?? []) {
    const stamp = d.path.endsWith(".md") ? withBanner(d.content) : d.path.endsWith(".mmd") ? `%% Quick RE: tự sinh, chưa có người duyệt\n${d.content}` : d.content;
    files.push({ path: d.path, content: stamp });
  }
  files.push({ path: "model.yaml", content: `# Quick RE ${runId}: model tự sinh, chưa duyệt. Không phải model chính thức.\n${stringify(after, { lineWidth: 0, aliasDuplicateObjects: false })}` });
  if (changeSet) files.push({ path: "changeset.yaml", content: `# Quick RE ${runId}: mọi đề xuất (kể cả mục bị loại), chưa duyệt.\n${stringify(changeSet, { lineWidth: 0, aliasDuplicateObjects: false })}` });
  const result: QuickReResult = { runId, deterministic, ai, changeSet, applied, dropped, model: after, validation, generated, files };
  files.push({ path: "QUICK-RE.md", content: quickReport(result) });
  files.push({ path: "run.json", content: JSON.stringify(quickRunSummary(result, o.now), null, 2) + "\n" });
  return result;
}

/**
 * Dry-runs `changeSet` on `model`, drops every change carrying an ERROR (or breaking the schema) and
 * repeats until the rest passes. Returns the resulting model and the dropped changes with reasons.
 */
export function keepPassing(model: unknown, changeSet: ChangeSet, store?: EvidenceStore): { after: unknown; dropped: QuickReDropped[] } {
  const dropped = new Map<string, QuickReDropped>();
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const kept = { ...changeSet, changes: changeSet.changes.filter((c) => !dropped.has(c.id)) };
    if (kept.changes.length === 0) return { after: model, dropped: [...dropped.values()] };
    const r = checkChangeSet(model, kept, { profile: "draft", store });
    const bad = new Map<string, string[]>();
    const add = (id: string, why: string) => bad.set(id, [...(bad.get(id) ?? []), why]);
    for (const f of r.findings) if (f.severity === "ERROR" && f.change_id) add(f.change_id, `${f.rule_id}: ${f.message}`);
    if (!r.validation_after?.semantic_checks_run) {
      // Schema errors: blame the change whose element the finding names.
      const byTarget = new Map(kept.changes.map((c) => [c.target.id, c.id]));
      for (const f of r.validation_after?.findings ?? []) {
        if (f.severity !== "ERROR") continue;
        for (const ref of f.affected_refs) {
          const id = byTarget.get(ref.id);
          if (id) add(id, `${f.rule_id}: ${f.message}`);
        }
      }
      // Nothing attributable to one change: drop everything left rather than guess.
      if (bad.size === 0) for (const c of kept.changes) add(c.id, "Model sau khi gộp không đúng schema; không xác định được mục gây lỗi.");
    }
    if (bad.size === 0) return { after: r.after, dropped: [...dropped.values()] };
    for (const [id, reasons] of bad) {
      const c = kept.changes.find((x) => x.id === id)!;
      dropped.set(id, { change_id: id, target: label(c.target), reasons });
    }
  }
  // Did not settle: keep nothing rather than documents from an unchecked model.
  for (const c of changeSet.changes) if (!dropped.has(c.id)) dropped.set(c.id, { change_id: c.id, target: label(c.target), reasons: ["Kiểm tra không ổn định sau nhiều vòng loại mục lỗi."] });
  return { after: model, dropped: [...dropped.values()] };
}

/** Summary saved as `run.json` beside the documents, so past runs can be listed without re-reading everything. */
export type QuickRunSummary = {
  id: string;
  created_at: string;
  reviewed: false;
  ai?: string;
  counts: { scanned: number; included: number; proposed: number; applied: number; dropped: number; questions: number; errors: number; warnings: number };
  views: { key: string; title: string; hasContent: boolean; guidance?: string }[];
};

export function quickRunSummary(r: QuickReResult, now: string): QuickRunSummary {
  return {
    id: r.runId,
    created_at: now,
    reviewed: false,
    ...(r.ai ? { ai: r.ai.provider } : {}),
    counts: {
      scanned: r.deterministic.counts.scanned,
      included: r.deterministic.counts.included,
      proposed: r.changeSet?.changes.length ?? 0,
      applied: r.applied.length,
      dropped: r.dropped.length,
      questions: r.ai?.questions.length ?? 0,
      errors: r.validation.counts.ERROR,
      warnings: r.validation.counts.WARNING,
    },
    views: r.generated?.views ?? [],
  };
}

function withBanner(md: string): string {
  const lines = md.split("\n");
  const at = lines[0]?.startsWith("# ") ? 1 : 0;
  lines.splice(at, 0, "", QUICK_RE_BANNER, "");
  return lines.join("\n");
}

/** Vietnamese run report: what was read, what was kept, dropped, asked and not read. */
export function quickReport(r: QuickReResult): string {
  const c = r.deterministic.counts;
  const out: string[] = [`# Báo cáo Quick RE ${r.runId}`, "", QUICK_RE_BANNER, ""];
  out.push("## Tóm tắt", "");
  out.push(`- Đã quét ${c.scanned} file, đọc nội dung ${c.included} file, bỏ qua ${c.excluded} file (build, nhị phân, quá lớn).`);
  out.push(`- Đề xuất: ${r.changeSet?.changes.length ?? 0} mục; đưa vào model tự sinh: ${r.applied.length}; bị loại do không qua kiểm tra: ${r.dropped.length}.`);
  out.push(`- AI: ${r.ai ? `có (${r.ai.provider}), ${r.ai.coverage.chunks.length} phần đọc song song, ${r.ai.coverage.sent} file đã gửi` : "không dùng, chỉ bộ đọc có sẵn"}.`);
  out.push(`- Kiểm tra model tự sinh (mức draft): ${r.validation.counts.ERROR} lỗi, ${r.validation.counts.WARNING} cảnh báo.`);
  out.push(`- Tài liệu: ${r.generated ? r.generated.deliverables.map((d) => d.path).join(", ") : "không sinh được vì model không đúng schema"}.`);
  if (r.generated) {
    const empty = r.generated.views.filter((v) => !v.hasContent);
    if (empty.length) out.push("", "## Sơ đồ chưa vẽ được", "", ...empty.map((v) => `- ${v.title} (${v.key}): ${v.guidance ?? "thiếu dữ liệu"}`));
  }
  if (r.dropped.length) out.push("", "## Mục bị loại", "", "| Mục | Phần tử | Lý do |", "|---|---|---|", ...r.dropped.map((d) => `| ${d.change_id} | ${d.target} | ${d.reasons.join("; ").replace(/\|/g, "/")} |`));
  if (r.ai?.questions.length) out.push("", "## Câu hỏi mở (nguồn chưa đủ bằng chứng)", "", ...r.ai.questions.map((q) => `- ${q}`));
  if (r.ai?.dropped.length) out.push("", "## Ý AI bị engine loại (không khớp nguồn)", "", ...r.ai.dropped.map((d) => `- ${d.item}: ${d.reason}`));
  if (r.deterministic.observations.length)
    out.push("", "## Ghi nhận trong mã, chưa đưa vào model", "", ...r.deterministic.observations.map((o) => `- ${o.predicate}: ${o.value} (${o.paths.join(", ")})`));
  if (r.ai) {
    out.push("", "## Mức độ đọc nguồn của AI", "", "| Phần | Module | File | Ký tự | Kết quả |", "|---|---|---|---|---|");
    for (const ch of r.ai.coverage.chunks) out.push(`| ${ch.index} | ${ch.label} | ${ch.files} | ${ch.chars} | ${ch.ok ? `${ch.elements} thành phần, ${ch.relationships} quan hệ` : `Lỗi: ${(ch.error ?? "").replace(/\|/g, "/")}`} |`);
    if (r.ai.coverage.skipped.length) out.push("", "File AI chưa đọc:", "", ...r.ai.coverage.skipped.map((s) => `- ${s.file}: ${s.reason}`));
  }
  if (r.deterministic.blocked.length) out.push("", "## File không đọc (có thể chứa mật khẩu/khoá)", "", ...r.deterministic.blocked.map((b) => `- ${b.path}: ${b.reason}`));
  if (r.deterministic.unanalysed.length) out.push("", "## File bộ đọc có sẵn chưa phân tích", "", ...r.deterministic.unanalysed.map((u) => `- ${u.path} (${u.category})`));
  return out.join("\n") + "\n";
}
