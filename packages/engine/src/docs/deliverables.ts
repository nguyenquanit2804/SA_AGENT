// Deliverable set (SAD, RTM, one .mmd per view), the manifest that links it to a
// model version (FR-12.12) and the staleness check against the current model (FR-12.13).
// Output is deterministic: no timestamps, so regenerating an unchanged model changes nothing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Catalog } from "../catalog.js";
import { ModelIndex } from "../project/model-index.js";
import { ArchitectureModel, type Lifecycle } from "../schema.js";
import { validateModel, type ValidationResult } from "../validate.js";
import { projectViews } from "../views/index.js";
import { elementHashes, modelFingerprint, sha256 } from "./fingerprint.js";
import { modelElementIds, type Decision } from "../governance/decision.js";
import { decisionHash, decisionKey, prepareDecisions, renderAdrLog } from "./adr.js";
import { named, noEvidence } from "./markdown.js";
import { rtmRows, rtmTable } from "./rtm.js";
import { renderSad } from "./sad.js";

export const MANIFEST_FILE = ".archi-manifest.json";

export type Deliverable = {
  /** Path relative to the output directory, always with forward slashes. */
  path: string;
  content: string;
  /** Element keys (see elementHashes) the content was derived from. */
  refs: string[];
};

export type Manifest = {
  manifest_version: 1;
  model: { id: string; name: string; lifecycle: Lifecycle; fingerprint: string };
  validation: { profile: Lifecycle; passed: boolean; errors: number; warnings: number };
  deliverables: { path: string; sha256: string; elements: Record<string, string> }[];
};

export class DocumentGenerationError extends Error {
  constructor(
    message: string,
    readonly validation: ValidationResult,
  ) {
    super(message);
  }
}

export type GenerateOptions = {
  catalog?: Catalog;
  profile?: Lifecycle;
  sadTemplate?: string;
  /** Architecture decisions (loadDecisions). When given, the SAD lists them and ADR.md is produced. */
  decisions?: Decision[];
};
/** One line per view: title, whether it has anything to draw, and the guidance when it does not. */
export type ViewSummary = { key: string; title: string; hasContent: boolean; guidance?: string };
export type Generated = { validation: ValidationResult; deliverables: Deliverable[]; manifest: Manifest; views: ViewSummary[] };

/** Builds every deliverable in memory. Requires a structurally valid model; semantic findings are reported inside the SAD. */
export function generateDeliverables(input: unknown, options: GenerateOptions = {}): Generated {
  const validation = validateModel(input, { catalog: options.catalog, profile: options.profile });
  const parsed = ArchitectureModel.safeParse(input);
  if (!validation.semantic_checks_run || !parsed.success) {
    throw new DocumentGenerationError("Model chưa đúng schema; sửa lỗi schema (archi validate) trước khi sinh tài liệu.", validation);
  }
  const model = parsed.data;
  const ix = new ModelIndex(model);
  const views = projectViews(model);
  const fingerprint = modelFingerprint(model);
  const hashes = elementHashes(model);

  // Only the SAD prints the model fingerprint: it covers the whole model anyway. Other
  // deliverables stay byte-identical until an element they depict changes; the manifest
  // records which model version each was generated from.
  const rows = rtmRows(ix);
  const rtm = [
    `# Ma trận truy vết yêu cầu (RTM) — ${model.metadata.name}`,
    rows.length ? rtmTable(ix, rows) : noEvidence("use case nào để truy vết"),
  ].join("\n\n");

  // Decisions live outside the model; their hashes join the element hashes so the SAD and
  // ADR log go stale when a decision is proposed, accepted, superseded or edited.
  const decisionDoc = options.decisions && prepareDecisions(options.decisions, modelElementIds(model));
  for (const d of decisionDoc?.decisions ?? []) hashes.set(decisionKey(d.id), decisionHash(d));
  const name = (id: string) => named(ix.name(id), id);

  const deliverables: Deliverable[] = [
    {
      path: "SAD.md",
      content: renderSad({ ix, views, validation, fingerprint, templatePath: options.sadTemplate, decisions: decisionDoc }),
      refs: [...hashes.keys()],
    },
    { path: "RTM.md", content: rtm + "\n", refs: rows.flatMap((r) => r.refs) },
    ...views.map((v) => ({ path: `views/${v.key}.mmd`, content: v.mermaid + "\n", refs: v.refs })),
  ];
  if (decisionDoc) {
    deliverables.push({
      path: "ADR.md",
      content: renderAdrLog(decisionDoc, model.metadata.name, name),
      refs: decisionDoc.decisions.flatMap((d) => [decisionKey(d.id), ...d.affected_elements]),
    });
  }

  const manifest: Manifest = {
    manifest_version: 1,
    model: { id: model.metadata.id, name: model.metadata.name, lifecycle: model.metadata.lifecycle, fingerprint },
    validation: { profile: validation.profile, passed: validation.passed, errors: validation.counts.ERROR, warnings: validation.counts.WARNING },
    deliverables: deliverables
      .map((d) => ({
        path: d.path,
        sha256: sha256(d.content),
        elements: Object.fromEntries([...new Set(d.refs)].filter((k) => hashes.has(k)).sort().map((k) => [k, hashes.get(k)!])),
      }))
      .sort((a, b) => (a.path < b.path ? -1 : 1)),
  };
  const summaries = views.map((v) => ({ key: v.key, title: v.title, hasContent: v.hasContent, ...(v.guidance ? { guidance: v.guidance } : {}) }));
  return { validation, deliverables, manifest, views: summaries };
}

export function writeDeliverables(outDir: string, generated: Generated): string[] {
  const written: string[] = [];
  for (const d of generated.deliverables) {
    const file = join(outDir, d.path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, d.content);
    written.push(d.path);
  }
  writeFileSync(join(outDir, MANIFEST_FILE), JSON.stringify(generated.manifest, null, 2) + "\n");
  return written;
}

export type DeliverableStatus = {
  path: string;
  /** current: matches the model; stale: model changed since generation; new: not generated yet; obsolete: no longer produced. */
  state: "current" | "stale" | "new" | "obsolete";
  /** The file on disk differs from what was generated (hand edits are overwritten by the next `archi doc`). */
  editedOnDisk: boolean;
  changed: string[];
  added: string[];
  removed: string[];
};

export type StatusReport = {
  generatedFrom: Manifest["model"];
  current: Manifest["model"];
  upToDate: boolean;
  deliverables: DeliverableStatus[];
};

export function readManifest(outDir: string): Manifest | undefined {
  const file = join(outDir, MANIFEST_FILE);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Manifest) : undefined;
}

/** Compares the deliverables recorded in `outDir` against what the current model would produce. */
export function deliverableStatus(outDir: string, manifest: Manifest, now: Generated): StatusReport {
  const before = new Map(manifest.deliverables.map((d) => [d.path, d]));
  const after = new Map(now.manifest.deliverables.map((d) => [d.path, d]));
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
  const deliverables = paths.map((path): DeliverableStatus => {
    const old = before.get(path);
    const cur = after.get(path);
    const file = join(outDir, path);
    const editedOnDisk = !!old && existsSync(file) && sha256(readFileSync(file, "utf8")) !== old.sha256;
    const oldEl = old?.elements ?? {};
    const curEl = cur?.elements ?? {};
    return {
      path,
      state: !old ? "new" : !cur ? "obsolete" : old.sha256 === cur.sha256 ? "current" : "stale",
      editedOnDisk,
      changed: Object.keys(curEl).filter((k) => k in oldEl && oldEl[k] !== curEl[k]),
      added: Object.keys(curEl).filter((k) => !(k in oldEl)),
      removed: Object.keys(oldEl).filter((k) => !(k in curEl)),
    };
  });
  return {
    generatedFrom: manifest.model,
    current: now.manifest.model,
    upToDate: deliverables.every((d) => d.state === "current" && !d.editedOnDisk),
    deliverables,
  };
}

const STATE_LABEL: Record<DeliverableStatus["state"], string> = {
  current: "ĐÚNG MODEL",
  stale: "ĐÃ CŨ",
  new: "CHƯA SINH",
  obsolete: "KHÔNG CÒN DÙNG",
};

export function formatStatus(report: StatusReport): string {
  const lines = [
    `Sinh từ model ${report.generatedFrom.id} @ ${report.generatedFrom.fingerprint.slice(0, 12)}; model hiện tại @ ${report.current.fingerprint.slice(0, 12)}`,
    "",
  ];
  const short = (ids: string[]) => (ids.length > 8 ? `${ids.slice(0, 8).join(", ")} … (+${ids.length - 8})` : ids.join(", "));
  for (const d of report.deliverables) {
    lines.push(`${STATE_LABEL[d.state].padEnd(15)} ${d.path}${d.editedOnDisk ? "  (file đã bị sửa tay)" : ""}`);
    if (d.changed.length) lines.push(`    thay đổi: ${short(d.changed)}`);
    if (d.added.length) lines.push(`    thêm:     ${short(d.added)}`);
    if (d.removed.length) lines.push(`    bỏ:       ${short(d.removed)}`);
  }
  lines.push("", report.upToDate ? "Tất cả tài liệu khớp với model." : "Có tài liệu đã cũ — chạy `archi doc` để sinh lại.");
  return lines.join("\n");
}
