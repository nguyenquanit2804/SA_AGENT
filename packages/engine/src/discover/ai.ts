// AI-assisted discovery (AI-WORKFLOWS.md §3–4). Provider-agnostic and off unless a provider is
// given: where an LLM may run on bank data is still an open question, so the engine never picks
// one. The model only *suggests*; everything it returns is checked here, deterministically:
//   - every claim must cite a file and lines that were in the prompt, with a verbatim quote that
//     is really there (grounding); claims that fail are dropped and reported, never "fixed";
//   - AI output is never a fact: assessments are inference or assumption only;
//   - entity fields must pass the entity schema; IDs are assigned here, never by the model;
//   - elements that already exist (same type and name) are not proposed again.
// The result is an ordinary proposed ChangeSet (created_by "ai:<provider>"), which goes through
// checkChangeSet, review and approval like any other. Nothing here writes files.
// Providers (HTTP endpoints, local agents, external commands) live in ai-providers.ts.
import { z } from "zod";
import { COLLECTION_KEYS, COLLECTIONS, ENTITY_TYPES, RELATIONSHIP_TYPES, type CollectionKey } from "../schema.js";
import { sha256 } from "../docs/fingerprint.js";
import { fingerprintOf } from "../change/changeset.js";
import type { EvidenceStore } from "../change/changeset.js";
import type { ArchitectureChange, ChangeSet, ChangeTarget, DiscoveryAssertion, EvidenceFragment, SourceArtifact } from "../change/schema.js";
import { MANIFEST, SECRET_RE, type ScanResult, type ScannedFile } from "./scan.js";
import { moduleOf } from "./spring.js";
import { proposeChangeSet, type DiscoveryResult } from "./propose.js";

// ---- Provider -----------------------------------------------------------------------------

export type AiRequest = {
  /** Instructions (Vietnamese output, cite verbatim, no invention). */
  system: string;
  /** Existing model summary and numbered source lines. */
  user: string;
  /** JSON Schema the answer must follow. */
  schema: unknown;
};

/** Anything that turns a request into JSON text: an on-prem model, a private endpoint, a human. */
export interface AiProvider {
  /** Short name recorded in created_by (`ai:<id>`) and in assertion rationales. */
  readonly id: string;
  complete(request: AiRequest): Promise<string>;
}

export class AiResponseError extends Error {}

/** A saved answer (e.g. produced by an approved LLM outside this tool), replayed as-is. */
export function replayProvider(text: string, id = "replay"): AiProvider {
  return { id, complete: async () => text };
}

// ---- What the model may answer --------------------------------------------------------------

/** FlowStep is left out: steps need ordering and sources that excerpts rarely prove. */
const AI_ENTITY_TYPES = ENTITY_TYPES.filter((t) => t !== "FlowStep") as Exclude<(typeof ENTITY_TYPES)[number], "FlowStep">[];

const Citation = z.strictObject({
  /** File path exactly as shown in the prompt header (`root#n:path`). */
  file: z.string().min(1),
  line: z.number().int().min(1),
  end_line: z.number().int().min(1).optional(),
  /** Verbatim text from those lines. */
  quote: z.string().min(8).max(300),
});

const Endpoint = z.strictObject({
  type: z.enum(ENTITY_TYPES),
  /** An ID that exists in the model, or the name of an element proposed in the same answer. */
  ref: z.string().min(1),
});

export const AiProposal = z.strictObject({
  elements: z
    .array(
      z.strictObject({
        type: z.enum(AI_ENTITY_TYPES as [string, ...string[]]),
        name: z.string().min(1).max(200),
        /** Other entity fields (type, status, protocol, ...); `id` and `name` are not allowed here. */
        fields: z.record(z.string(), z.unknown()).default({}),
        assessment: z.enum(["inference", "assumption"]),
        confidence: z.number().min(0).max(1),
        rationale: z.string().min(1).max(2000),
        evidence: z.array(Citation).min(1).max(10),
      }),
    )
    .max(200)
    .default([]),
  relationships: z
    .array(
      z.strictObject({
        type: z.enum(RELATIONSHIP_TYPES),
        source: Endpoint,
        target: Endpoint,
        assessment: z.enum(["inference", "assumption"]),
        confidence: z.number().min(0).max(1),
        rationale: z.string().min(1).max(2000),
        evidence: z.array(Citation).min(1).max(10),
      }),
    )
    .max(400)
    .default([]),
  /** Things the model could not decide; recorded as unknown, never as model changes. */
  open_questions: z.array(z.string().min(1).max(1000)).max(100).default([]),
});
export type AiProposal = z.infer<typeof AiProposal>;

// ---- Prompt plan: priority order, chunks per module, every file exactly once ------------------

export type AiPromptOptions = {
  /** Character budget of source excerpts in one chunk (one AI call). Default 120 000. */
  maxChars?: number;
  /** Most chunks (AI calls) for one run; files past it are reported as skipped. Default 24. */
  maxChunks?: number;
  /** AI calls running at the same time. Default 4. */
  concurrency?: number;
};

export type AiChunk = {
  index: number;
  /** Modules (folder before src/, or top folder) whose files are in this chunk. */
  label: string;
  files: string[];
  chars: number;
  request: AiRequest;
};

/** What is sent: chunks, and every readable file that is not sent, with the reason (Vietnamese). */
export type AiPrompt = { request: AiRequest; files: string[]; truncated: string[] };

export type AiPlan = { chunks: AiChunk[]; files: string[]; skipped: { file: string; reason: string }[] };

const PROMPT_CATEGORIES = new Set(["doc", "api", "code", "infra", "db", "config", "model"]);
const IMPORTANT_CODE = /(controller|resource|endpoint|entity|model|domain|client|gateway|repository|dao|listener|consumer|producer|handler|route|router|config)/i;

/**
 * Lower is read first: manifests and contracts, then schemas and settings, then the code that
 * shows APIs, data and outbound calls, then the rest of the code, infrastructure and documents.
 */
export function aiFilePriority(f: Pick<ScannedFile, "path" | "category">): number {
  const base = f.path.split("/").pop()!;
  if (MANIFEST.test(base)) return 0;
  if (f.category === "api") return 1;
  if (f.category === "db") return 2;
  if (f.category === "config") return /^(application|bootstrap)[\w-]*\.(ya?ml|properties)$/i.test(base) ? 3 : 4;
  if (f.category === "code") return IMPORTANT_CODE.test(f.path) ? 5 : 6;
  if (f.category === "infra") return 7;
  if (f.category === "model") return 8;
  return 9;
}

const SYSTEM = `Bạn hỗ trợ Solution Architect khám phá kiến trúc hiện trạng từ tài liệu và mã nguồn.
Quy tắc bắt buộc:
- Chỉ đề xuất phần tử hoặc quan hệ mà các dòng nguồn được cung cấp nói rõ hoặc gợi ý trực tiếp. Không bịa hệ thống, API, tương tác hay dữ liệu.
- Mỗi đề xuất phải trích dẫn ít nhất một đoạn: "file" đúng như tiêu đề trong prompt, "line"/"end_line" theo số dòng, "quote" chép nguyên văn từ các dòng đó.
- "assessment" là "inference" khi nguồn gợi ý trực tiếp, "assumption" khi bạn phải giả định. Không có "fact": SA sẽ xác nhận.
- Không đề xuất lại phần tử đã có trong model (danh sách bên dưới, gồm cả phần tử công cụ tất định đã đọc được). Quan hệ được trỏ tới ID đã có hoặc tên phần tử bạn đề xuất trong cùng câu trả lời.
- Ưu tiên những gì công cụ tất định không suy ra được: System bao quanh các ứng dụng, Service và quan hệ "calls" giữa các service, ServiceCapability, Event, DataStore, Actor, UseCase.
- Bạn chỉ thấy một phần nguồn; phần khác do lượt khác đọc. Không kết luận về file không có trong prompt.
- Không có bằng chứng thì đưa vào "open_questions" thay vì đoán.
- Không chép mật khẩu, khoá hay token vào câu trả lời.
- Trả lời đúng một đối tượng JSON theo schema, không kèm văn bản khác. Rationale và open_questions viết bằng tiếng Việt.`;

type RawModel = { metadata?: { id?: string }; entities?: Record<string, { id?: string; name?: string }[] | undefined>; relationships?: { id?: string; type?: string; source?: { id?: string }; target?: { id?: string } }[] };

/** Prompt header for a file: `root#<n>:<path>` so citations name one file unambiguously. */
export const promptFileKey = (rootIndex: number, path: string) => `root#${rootIndex}:${path}`;

/**
 * Splits the readable sources into chunks, one AI call each. Files are grouped by module and a
 * module stays in one chunk when it fits; inside a chunk files keep priority order. Every readable
 * file lands in exactly one chunk or in `skipped` with the reason. Blocked files never appear;
 * lines that look like secrets are masked again.
 */
export function planAiPrompts(modelInput: unknown, scans: ScanResult[], o: AiPromptOptions = {}): AiPlan {
  const model = (modelInput ?? {}) as RawModel;
  const budget = o.maxChars ?? 120_000;
  const maxChunks = o.maxChunks ?? 24;
  const known = COLLECTION_KEYS.flatMap((k) => (model.entities?.[k] ?? []).filter((e) => e?.id).map((e) => `- ${COLLECTIONS[k].type} ${e.id}: ${e.name ?? ""}`));
  const rels = (model.relationships ?? []).filter((r) => r?.id).map((r) => `- ${r.source?.id} -${r.type}-> ${r.target?.id}`);
  const skipped: AiPlan["skipped"] = [];

  type Item = { key: string; module: string; priority: number; body: string; category: string };
  const groups = new Map<string, Item[]>();
  scans.forEach((scan, i) => {
    for (const f of scan.files) {
      if (!f.included || f.blocked || f.text === undefined || !PROMPT_CATEGORIES.has(f.category)) continue;
      const key = promptFileKey(i, f.path);
      const body = numbered(f.text);
      if (body.length > budget) {
        skipped.push({ file: key, reason: `file dài ${body.length.toLocaleString("en-US")} ký tự, quá giới hạn một lượt đọc (${budget.toLocaleString("en-US")})` });
        continue;
      }
      const module = `${scans.length > 1 ? `#${i} ` : ""}${moduleOf(f.path, scan.root)}`;
      groups.set(module, [...(groups.get(module) ?? []), { key, module, priority: aiFilePriority(f), body, category: f.category }]);
    }
  });

  // Modules in name order; each module's files by priority, then path.
  const packs: Item[][] = [];
  let current: Item[] = [];
  let used = 0;
  const flush = () => {
    if (current.length) packs.push(current);
    current = [];
    used = 0;
  };
  for (const module of [...groups.keys()].sort()) {
    const items = groups.get(module)!.sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key));
    const size = items.reduce((n, x) => n + x.body.length, 0);
    if (used + size > budget && size <= budget) flush();
    for (const it of items) {
      if (used + it.body.length > budget) flush();
      current.push(it);
      used += it.body.length;
    }
  }
  flush();

  const chunks: AiChunk[] = [];
  const files: string[] = [];
  packs.forEach((items, idx) => {
    if (idx >= maxChunks) {
      for (const it of items) skipped.push({ file: it.key, reason: `vượt số lượt đọc tối đa (${maxChunks})` });
      return;
    }
    const modules = [...new Set(items.map((x) => x.module))];
    const total = Math.min(packs.length, maxChunks);
    const parts = [
      `Model ${model.metadata?.id ?? "?"} hiện có ${known.length} phần tử:`, ...(known.length ? known : ["(chưa có)"]),
      ...(rels.length ? ["", `Quan hệ đã có (${rels.length}):`, ...rels] : []),
      "", `Nguồn — phần ${idx + 1}/${total} (module: ${modules.join(", ")}):`,
    ];
    for (const it of items) parts.push(`=== ${it.key} (${it.category}) ===`, it.body);
    files.push(...items.map((x) => x.key));
    chunks.push({
      index: idx + 1, label: modules.join(", "), files: items.map((x) => x.key), chars: items.reduce((n, x) => n + x.body.length, 0),
      request: { system: SYSTEM, user: parts.join("\n"), schema: z.toJSONSchema(AiProposal, { target: "draft-2020-12", io: "input" }) },
    });
  });
  return { chunks, files, skipped };
}

function numbered(text: string): string {
  return text
    .split("\n")
    .map((l, i) => `${i + 1}| ${SECRET_RE.test(l) ? "[đã ẩn]" : l.replace(/\r$/, "")}`)
    .join("\n");
}

// ---- Grounding and change-set building --------------------------------------------------------

export type AiDiscoveryOptions = {
  now: string;
  changeSetId?: string;
  store?: EvidenceStore;
  /** Files that were actually sent (AiPrompt.files); citations to anything else are dropped. */
  promptFiles?: string[];
};

export type AiDiscoveryResult = {
  provider: string;
  changeSet?: ChangeSet;
  /** Suggestions refused by the deterministic checks, with the reason (Vietnamese). */
  dropped: { item: string; reason: string }[];
  existing: { target: ChangeTarget; name: string }[];
  /** open_questions, kept as unknown assertions when a change set is written. */
  questions: string[];
};

/** Parses the raw answer: tolerates a ```json fence, nothing else. */
/**
 * Agent CLIs sometimes wrap the JSON in prose or a code fence. Candidates, in order: the whole
 * text, each fenced block, then each balanced top-level {...}. The first candidate that parses
 * and matches the schema wins; otherwise the last JSON that parsed is reported against the schema.
 */
function jsonCandidates(text: string): string[] {
  const out = [text.trim()];
  for (const m of text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) out.push(m[1]!.trim());
  for (let i = text.indexOf("{"); i !== -1; i = text.indexOf("{", i + 1)) {
    const end = balancedEnd(text, i);
    if (end !== -1) out.push(text.slice(i, end + 1));
  }
  return out;
}

/** Index of the brace closing the object that opens at `start`, skipping string contents; -1 if none. */
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}

export function parseAiProposal(text: string): AiProposal {
  let raw: unknown;
  let parsedAny = false;
  let firstError = "";
  for (const candidate of jsonCandidates(text)) {
    let value: unknown;
    try {
      value = JSON.parse(candidate);
    } catch (e) {
      firstError ||= (e as Error).message;
      continue;
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) continue;
    if (AiProposal.safeParse(value).success) {
      raw = value;
      parsedAny = true;
      break;
    }
    // Keep the first (outermost) object for the schema error; inner objects are its fragments.
    if (!parsedAny) raw = value;
    parsedAny = true;
  }
  if (!parsedAny) throw new AiResponseError(`Câu trả lời không chứa JSON hợp lệ: ${firstError || "không tìm thấy đối tượng JSON"}`);
  const parsed = AiProposal.safeParse(raw);
  if (!parsed.success) throw new AiResponseError(`Câu trả lời sai schema: ${parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  return parsed.data;
}

const COLLECTION_OF = Object.fromEntries(COLLECTION_KEYS.map((k) => [COLLECTIONS[k].type, k])) as Record<string, CollectionKey>;
const PREFIX: Record<string, string> = {
  System: "SYS", Application: "APP", ApplicationComponent: "CMP", Service: "SVC", ServiceCapability: "CAP", Interface: "IF",
  Event: "EVT", DataEntity: "DE", DataStore: "DS", Actor: "ACT", UseCase: "UC", Flow: "FLOW",
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "D").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "X";
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const short = (s: string) => sha256(s).slice(0, 10);
const uriOf = (root: string, path: string) => `${root.replace(/\\/g, "/").replace(/\/$/, "")}/${path}`;

/** Turns a parsed proposal into a change set, keeping only what the sources back up. Pure. */
export function groundAiProposal(modelInput: unknown, scans: ScanResult[], proposal: AiProposal, provider: string, o: AiDiscoveryOptions): AiDiscoveryResult {
  const model = (modelInput ?? {}) as RawModel;
  const projectId = model.metadata?.id ?? "unknown";
  const store = o.store ?? { artifacts: [], fragments: [], assertions: [] };
  const result: AiDiscoveryResult = { provider, dropped: [], existing: [], questions: proposal.open_questions };
  const sent = o.promptFiles ? new Set(o.promptFiles) : undefined;

  const files = new Map<string, { root: string; file: ScannedFile; lines: string[] }>();
  scans.forEach((scan, i) => {
    for (const f of scan.files) if (f.included && !f.blocked && f.text !== undefined) files.set(promptFileKey(i, f.path), { root: scan.root, file: f, lines: f.text.split("\n") });
  });

  const usedIds = new Set<string>();
  for (const list of Object.values(model.entities ?? {})) for (const e of list ?? []) if (e?.id) usedIds.add(e.id);
  for (const r of model.relationships ?? []) if (r?.id) usedIds.add(r.id);
  const freshId = (base: string) => {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    return id;
  };
  const byName = (type: string, name: string) => (model.entities?.[COLLECTION_OF[type]!] ?? []).find((e) => typeof e?.name === "string" && norm(e.name) === norm(name));
  const byId = (type: string, id: string) => (model.entities?.[COLLECTION_OF[type]!] ?? []).find((e) => e?.id === id);

  const bundle = { artifacts: new Map<string, SourceArtifact>(), fragments: new Map<string, EvidenceFragment>(), assertions: new Map<string, DiscoveryAssertion>() };
  const inStore = { artifacts: new Set(store.artifacts.map((r) => r.id)), fragments: new Set(store.fragments.map((r) => r.id)), assertions: new Set(store.assertions.map((r) => r.id)) };

  /** Evidence IDs for the citations, or the reason the first bad one fails. Same ID scheme as deterministic discovery. */
  const ground = (cites: z.infer<typeof Citation>[]): string[] | string => {
    const ids: string[] = [];
    for (const c of cites) {
      const src = files.get(c.file);
      if (!src || (sent && !sent.has(c.file))) return `trích dẫn file "${c.file}" không có trong prompt`;
      const end = c.end_line ?? c.line;
      if (end < c.line || end - c.line > 40 || end > src.lines.length) return `${c.file}: dòng ${c.line}-${end} không hợp lệ`;
      if (SECRET_RE.test(c.quote)) return `${c.file}: trích dẫn giống mật khẩu/khoá`;
      const span = squash(src.lines.slice(c.line - 1, end).join("\n"));
      if (!span.includes(squash(c.quote))) return `${c.file}:${c.line}${end !== c.line ? `-${end}` : ""}: không tìm thấy đoạn trích dẫn trong nguồn`;
      const uri = uriOf(src.root, src.file.path);
      const artifactId = `SA-${short(`${uri}\u0000${src.file.sha256}`)}`;
      if (!inStore.artifacts.has(artifactId) && !bundle.artifacts.has(artifactId)) {
        bundle.artifacts.set(artifactId, {
          id: artifactId, project_id: projectId, name: src.file.path.split("/").pop()!,
          source_type: src.file.category === "doc" ? "document" : src.file.category === "api" ? "api_specification" : src.file.category === "db" ? "database_schema" : src.file.category === "code" ? "source_code" : src.file.category === "config" || src.file.category === "infra" ? "configuration" : "other",
          uri, checksum: `sha256:${src.file.sha256}`, ingested_at: o.now, metadata: { category: src.file.category },
        });
      }
      const value = `${src.file.path}:${c.line}${end !== c.line ? `-${end}` : ""}`;
      const fragId = `EV-${short(`${artifactId}\u0000code_location\u0000${value}`)}`;
      if (!inStore.fragments.has(fragId) && !bundle.fragments.has(fragId)) {
        bundle.fragments.set(fragId, { id: fragId, artifact_id: artifactId, locator: { type: "code_location", value }, excerpt: c.quote.trim().slice(0, 200) });
      }
      if (!ids.includes(fragId)) ids.push(fragId);
    }
    return ids;
  };
  const assertion = (subject: ChangeTarget | undefined, predicate: string, value: unknown, evidence: string[], a: { assessment: DiscoveryAssertion["assessment"]; confidence?: number; rationale: string }) => {
    const id = `AS-${short(JSON.stringify(["ai", subject ?? null, predicate, value, evidence]))}`;
    if (!inStore.assertions.has(id) && !bundle.assertions.has(id)) {
      bundle.assertions.set(id, {
        id, project_id: projectId, ...(subject ? { subject } : {}), predicate, proposed_value: value, evidence_ids: evidence,
        assessment: a.assessment, ...(a.confidence !== undefined ? { confidence: a.confidence } : {}),
        // Low confidence or an assumption: the SA must clarify before it can count.
        status: a.assessment === "unknown" || a.assessment === "assumption" || (a.confidence ?? 1) < 0.5 ? "needs_clarification" : "proposed",
        rationale: `[${provider}] ${a.rationale}`, created_at: o.now,
      });
    }
    return id;
  };

  const changes: ArchitectureChange[] = [];
  const proposedByName = new Map<string, string>();
  for (const [i, el] of proposal.elements.entries()) {
    const label = `elements[${i}] ${el.type} "${el.name}"`;
    const key = `${el.type}\u0000${norm(el.name)}`;
    if (proposedByName.has(key)) {
      result.dropped.push({ item: label, reason: "trùng với phần tử khác trong cùng câu trả lời" });
      continue;
    }
    const found = byName(el.type, el.name);
    if (found?.id) {
      result.existing.push({ target: { type: el.type as ChangeTarget["type"], id: found.id }, name: el.name });
      proposedByName.set(key, found.id);
      continue;
    }
    if ("id" in el.fields || "name" in el.fields) {
      result.dropped.push({ item: label, reason: "fields không được chứa id hay name" });
      continue;
    }
    const evidence = ground(el.evidence);
    if (typeof evidence === "string") {
      result.dropped.push({ item: label, reason: evidence });
      continue;
    }
    const id = `${PREFIX[el.type]}-${slug(el.name)}`;
    const after = { id, name: el.name, ...el.fields };
    const check = COLLECTIONS[COLLECTION_OF[el.type]!].schema.safeParse(after);
    if (!check.success) {
      result.dropped.push({ item: label, reason: `sai schema ${el.type}: ${check.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}` });
      continue;
    }
    const target: ChangeTarget = { type: el.type as ChangeTarget["type"], id: freshId(id) };
    const as = assertion(target, "exists", { name: el.name, ...el.fields }, evidence, el);
    changes.push({ id: "", target, operation: "create", after: { ...(check.data as object), id: target.id }, assertion_ids: [as], evidence_ids: evidence, rationale: `[${provider}] ${el.rationale}` });
    proposedByName.set(key, target.id);
  }

  const resolve = (e: z.infer<typeof Endpoint>) => (byId(e.type, e.ref)?.id ? e.ref : proposedByName.get(`${e.type}\u0000${norm(e.ref)}`) ?? (byName(e.type, e.ref)?.id || undefined));
  for (const [i, r] of proposal.relationships.entries()) {
    const label = `relationships[${i}] ${r.source.ref} -${r.type}-> ${r.target.ref}`;
    const s = resolve(r.source);
    const t = resolve(r.target);
    if (!s || !t) {
      result.dropped.push({ item: label, reason: `không tìm thấy ${!s ? r.source.ref : r.target.ref} trong model hay trong các phần tử được giữ lại` });
      continue;
    }
    if ((model.relationships ?? []).some((x) => x?.type === r.type && x.source?.id === s && x.target?.id === t) || changes.some((c) => c.target.type === "Relationship" && JSON.stringify([(c.after as any).type, (c.after as any).source.id, (c.after as any).target.id]) === JSON.stringify([r.type, s, t]))) {
      result.dropped.push({ item: label, reason: "quan hệ đã có" });
      continue;
    }
    const evidence = ground(r.evidence);
    if (typeof evidence === "string") {
      result.dropped.push({ item: label, reason: evidence });
      continue;
    }
    const target: ChangeTarget = { type: "Relationship", id: freshId(`REL-${slug(s)}-${slug(r.type)}-${slug(t)}`) };
    const as = assertion(target, r.type, { source: s, target: t }, evidence, r);
    changes.push({
      id: "", target, operation: "create",
      after: { id: target.id, type: r.type, source: { type: r.source.type, id: s }, target: { type: r.target.type, id: t } },
      assertion_ids: [as], evidence_ids: evidence, rationale: `[${provider}] ${r.rationale}`,
    });
  }

  if (changes.length === 0) return result;
  for (const q of proposal.open_questions) assertion(undefined, "open-question", q, [], { assessment: "unknown", rationale: q });
  changes.forEach((c, i) => (c.id = `CHG-${i + 1}`));
  result.changeSet = {
    id: o.changeSetId ?? `CS-AI-${o.now.replace(/\D/g, "").slice(0, 14)}`,
    project_id: projectId,
    base_version: fingerprintOf(model),
    changes,
    status: "proposed",
    created_by: `ai:${provider}`,
    created_at: o.now,
    evidence: { artifacts: [...bundle.artifacts.values()], fragments: [...bundle.fragments.values()], assertions: [...bundle.assertions.values()] },
  };
  return result;
}

/** Single-prompt view of the plan (first chunk only); kept for callers that send one request. */
export function buildAiPrompt(modelInput: unknown, scans: ScanResult[], o: AiPromptOptions = {}): AiPrompt {
  const plan = planAiPrompts(modelInput, scans, { ...o, maxChunks: 1 });
  const first = plan.chunks[0];
  return {
    request: first?.request ?? { system: SYSTEM, user: "", schema: z.toJSONSchema(AiProposal, { target: "draft-2020-12", io: "input" }) },
    files: first?.files ?? [],
    truncated: plan.skipped.map((s) => s.file),
  };
}

/** How the sources were read: one entry per AI call, plus files never sent. */
export type AiCoverage = {
  chunks: { index: number; label: string; files: number; chars: number; ok: boolean; error?: string; elements: number; relationships: number }[];
  /** Readable files sent in some chunk (each exactly once). */
  sent: number;
  skipped: { file: string; reason: string }[];
};

export type AiRunResult = AiDiscoveryResult & { prompt: { files: number; truncated: string[] }; coverage: AiCoverage };

/** Runs `tasks` with at most `limit` in flight; results keep task order. */
async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = new Array(tasks.length);
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]!();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, tasks.length)) }, worker));
  return out;
}

/**
 * Drops items citing files outside the chunk they came from (the model never saw those), then
 * merges all chunks: elements by type + name (evidence joined, highest confidence kept),
 * relationships by type + endpoints, questions by text.
 */
function mergeProposals(parts: { chunk: AiChunk; proposal: AiProposal }[], dropped: AiDiscoveryResult["dropped"]): AiProposal {
  const elements = new Map<string, AiProposal["elements"][number]>();
  const relationships = new Map<string, AiProposal["relationships"][number]>();
  const questions = new Set<string>();
  const joinEvidence = <T extends { evidence: z.infer<typeof Citation>[]; confidence: number }>(a: T, b: T): T => {
    const seen = new Set(a.evidence.map((c) => `${c.file}:${c.line}:${c.quote}`));
    const evidence = [...a.evidence, ...b.evidence.filter((c) => !seen.has(`${c.file}:${c.line}:${c.quote}`))].slice(0, 10);
    return { ...(b.confidence > a.confidence ? b : a), evidence };
  };
  for (const { chunk, proposal } of parts) {
    const own = new Set(chunk.files);
    const outside = (cites: z.infer<typeof Citation>[]) => cites.find((c) => !own.has(c.file))?.file;
    for (const el of proposal.elements) {
      const bad = outside(el.evidence);
      if (bad) {
        dropped.push({ item: `phần ${chunk.index}: ${el.type} "${el.name}"`, reason: `trích dẫn file "${bad}" không thuộc phần nguồn đã gửi ở lượt này` });
        continue;
      }
      const key = `${el.type}\u0000${norm(el.name)}`;
      const prev = elements.get(key);
      elements.set(key, prev ? joinEvidence(prev, el) : el);
    }
    for (const r of proposal.relationships) {
      const bad = outside(r.evidence);
      if (bad) {
        dropped.push({ item: `phần ${chunk.index}: ${r.source.ref} -${r.type}-> ${r.target.ref}`, reason: `trích dẫn file "${bad}" không thuộc phần nguồn đã gửi ở lượt này` });
        continue;
      }
      const key = [r.type, r.source.type, norm(r.source.ref), r.target.type, norm(r.target.ref)].join("\u0000");
      const prev = relationships.get(key);
      relationships.set(key, prev ? joinEvidence(prev, r) : r);
    }
    for (const q of proposal.open_questions) questions.add(q.trim());
  }
  return { elements: [...elements.values()], relationships: [...relationships.values()], open_questions: [...questions] };
}

/**
 * Plan → one AI call per chunk (in parallel, `concurrency` at a time) → parse → merge → ground.
 * A chunk whose answer is unusable is reported in coverage; the run fails only if every chunk fails.
 */
export async function runAiDiscovery(modelInput: unknown, scans: ScanResult[], provider: AiProvider, o: AiDiscoveryOptions & AiPromptOptions): Promise<AiRunResult> {
  const plan = planAiPrompts(modelInput, scans, o);
  if (plan.chunks.length === 0) throw new AiResponseError("Không có file nào đưa được vào prompt (đã chặn hoặc không đọc được).");
  const answers = await pool(
    plan.chunks.map((chunk) => async () => {
      try {
        return { chunk, proposal: parseAiProposal(await provider.complete(chunk.request)) };
      } catch (e) {
        if (e instanceof AiResponseError) return { chunk, error: e.message };
        throw e;
      }
    }),
    o.concurrency ?? 4,
  );
  const ok = answers.filter((a): a is { chunk: AiChunk; proposal: AiProposal } => "proposal" in a);
  if (ok.length === 0) throw new AiResponseError((answers[0] as { error: string }).error);
  const dropped: AiDiscoveryResult["dropped"] = [];
  const merged = mergeProposals(ok, dropped);
  const r = groundAiProposal(modelInput, scans, merged, provider.id, { ...o, promptFiles: plan.files });
  r.dropped.unshift(...dropped);
  const coverage: AiCoverage = {
    chunks: answers.map((a) => ({
      index: a.chunk.index, label: a.chunk.label, files: a.chunk.files.length, chars: a.chunk.chars,
      ok: "proposal" in a, ...("error" in a ? { error: a.error } : {}),
      elements: "proposal" in a ? a.proposal?.elements.length ?? 0 : 0, relationships: "proposal" in a ? a.proposal?.relationships.length ?? 0 : 0,
    })),
    sent: plan.files.length,
    skipped: plan.skipped,
  };
  // Files of a failed chunk were not read by anyone: report them as skipped too.
  for (const a of answers) if ("error" in a) for (const f of a.chunk.files) coverage.skipped.push({ file: f, reason: `lượt đọc phần ${a.chunk.index} lỗi: ${a.error}` });
  return { ...r, prompt: { files: coverage.sent - answers.filter((a) => "error" in a).reduce((n, a) => n + a.chunk.files.length, 0), truncated: coverage.skipped.map((s) => s.file) }, coverage };
}

// ---- Deterministic + AI in one change set ---------------------------------------------------

/** The model with the change set's creates added, in memory; the AI then sees them as known. */
function withCreates(modelInput: unknown, cs: ChangeSet | undefined): unknown {
  const model = structuredClone((modelInput ?? {}) as RawModel) as { entities: Record<string, unknown[]>; relationships: unknown[] } & RawModel;
  model.entities ??= {};
  model.relationships ??= [];
  for (const c of cs?.changes ?? []) {
    if (c.operation !== "create") continue;
    if (c.target.type === "Relationship") model.relationships.push(c.after);
    else (model.entities[COLLECTION_OF[c.target.type]!] ??= []).push(c.after);
  }
  return model;
}

export type CombinedDiscovery = {
  deterministic: DiscoveryResult;
  ai: AiRunResult;
  /** Deterministic changes first, then AI changes; undefined when neither found anything. */
  changeSet?: ChangeSet;
};

/**
 * Always runs the deterministic reader, then AI on top: the AI prompt lists what was already
 * found, AI elements with the same type + name are not proposed again, and AI relationships may
 * point at deterministic IDs. Both end up in one proposed change set with one evidence bundle.
 */
export async function discoverWithAi(modelInput: unknown, scans: ScanResult[], provider: AiProvider, o: AiDiscoveryOptions & AiPromptOptions & { createdBy?: string }): Promise<CombinedDiscovery> {
  const deterministic = proposeChangeSet(modelInput, scans, { now: o.now, changeSetId: o.changeSetId, store: o.store });
  const det = deterministic.changeSet;
  const store = o.store ?? { artifacts: [], fragments: [], assertions: [] };
  const known = withCreates(modelInput, det);
  const detEv = det?.evidence ?? { artifacts: [], fragments: [], assertions: [] };
  const ai = await runAiDiscovery(known, scans, provider, {
    ...o,
    store: { artifacts: [...store.artifacts, ...detEv.artifacts], fragments: [...store.fragments, ...detEv.fragments], assertions: [...store.assertions, ...detEv.assertions] },
  });
  const changes = [...(det?.changes ?? []), ...(ai.changeSet?.changes ?? [])].map((c, i) => ({ ...c, id: `CHG-${i + 1}` }));
  if (changes.length === 0) return { deterministic, ai };
  const aiEv = ai.changeSet?.evidence ?? { artifacts: [], fragments: [], assertions: [] };
  const projectId = ((modelInput ?? {}) as RawModel).metadata?.id ?? "unknown";
  return {
    deterministic,
    ai,
    changeSet: {
      id: o.changeSetId ?? `CS-DISC-${o.now.replace(/\D/g, "").slice(0, 14)}`,
      project_id: projectId,
      base_version: fingerprintOf(modelInput),
      changes,
      status: "proposed",
      created_by: o.createdBy ?? `ai:${provider.id}`,
      created_at: o.now,
      evidence: {
        artifacts: [...detEv.artifacts, ...aiEv.artifacts],
        fragments: [...detEv.fragments, ...aiEv.fragments],
        // Questions are kept even when the AI found no change, as unknown assertions.
        assertions: [...detEv.assertions, ...aiEv.assertions, ...(ai.changeSet ? [] : ai.questions.map((q) => openQuestion(projectId, provider.id, q, o.now)))],
      },
    },
  };
}

function openQuestion(projectId: string, provider: string, q: string, now: string): DiscoveryAssertion {
  return {
    id: `AS-${short(JSON.stringify(["ai", null, "open-question", q, []]))}`, project_id: projectId, predicate: "open-question", proposed_value: q,
    evidence_ids: [], assessment: "unknown", status: "needs_clarification", rationale: `[${provider}] ${q}`, created_at: now,
  };
}

export function formatAiDiscovery(r: AiDiscoveryResult, out?: string): string {
  const lines = [`AI discovery (${r.provider}): ${r.changeSet ? `${r.changeSet.changes.length} thay đổi đề xuất${out ? `, ghi ${out}` : ""}` : "không có đề xuất nào qua kiểm tra; không ghi file"}.`];
  for (const e of r.existing) lines.push(`  Đã có: ${e.target.type} ${e.target.id} (${e.name})`);
  for (const d of r.dropped) lines.push(`  Bỏ: ${d.item}: ${d.reason}`);
  for (const q of r.questions) lines.push(`  Câu hỏi mở: ${q}`);
  return lines.join("\n");
}
