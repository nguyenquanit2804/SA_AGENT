// Architecture decision records (URD-07 FR-07.06, GOVERNANCE.md §7, DECISION-LOG.md format).
// One YAML file per decision, `<workspace>/decisions/<id>.yaml`, beside the model rather than in
// it, so the 13 entity types of MODEL-SPECIFICATION stay as specified. Anyone, AI included, may
// propose; only approvers accept or reject. Acceptance is bound to a hash of the content, so an
// edit after acceptance is reported (DEC-APPROVAL) instead of passing silently.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, parseDocument, stringify } from "yaml";
import { z } from "zod";
import { editYamlSeq, setYamlFields } from "../change/yaml-edit.js";
import { canonicalJson, sha256 } from "../docs/fingerprint.js";
import { COLLECTION_KEYS } from "../schema.js";
import { appendAudit } from "./audit.js";
import { isApprover } from "./access.js";
import { GovernanceError } from "./review.js";
import { NON_HUMAN_ACTOR, type Governance } from "./schema.js";

/** Also the file name, so it must be safe on every filesystem. */
export const DECISION_ID = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const Id = z.string().min(1);
const Text = z.string().trim().min(1);

export const DECISION_STATUSES = ["proposed", "accepted", "rejected", "superseded"] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];
export const DECISION_ACTIONS = ["accept", "reject"] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

export const DecisionReview = z.strictObject({
  id: Id,
  action: z.enum(["accept", "reject", "supersede"]),
  actor: Id,
  at: Id,
  rationale: z.string().optional(),
  /** decisionContentHash at the time of the action. */
  content_hash: z.string().optional(),
});

export const Decision = z.strictObject({
  id: z.string().regex(DECISION_ID, "chỉ gồm chữ, số và . _ -, bắt đầu bằng chữ"),
  title: Text,
  status: z.enum(DECISION_STATUSES),
  /** Date of acceptance or rejection (YYYY-MM-DD). */
  date: z.string().optional(),
  decision_maker: Id.optional(),
  context: Text,
  options_considered: z.array(z.strictObject({ name: Text, summary: z.string().optional() })).optional(),
  decision: Text,
  rationale: z.array(Text).default([]),
  consequences: z.array(Text).default([]),
  /** Model element IDs (entities or relationships) the decision constrains. */
  affected_elements: z.array(Id).default([]),
  supersedes: z.array(Id).optional(),
  superseded_by: Id.optional(),
  related_change_sets: z.array(Id).optional(),
  evidence_ids: z.array(Id).optional(),
  created_by: Id,
  created_at: Id,
  reviews: z.array(DecisionReview).optional(),
});
export type Decision = z.infer<typeof Decision>;
export type DecisionReview = z.infer<typeof DecisionReview>;

/** What a proposer supplies; status, authorship and reviews are set by createDecision. */
export const DecisionDraft = Decision.pick({
  title: true,
  context: true,
  options_considered: true,
  decision: true,
  rationale: true,
  consequences: true,
  affected_elements: true,
  supersedes: true,
  related_change_sets: true,
  evidence_ids: true,
}).extend({ id: z.string().regex(DECISION_ID).optional() });
export type DecisionDraft = z.input<typeof DecisionDraft>;

/** Hash of the decision's substance. Status, approver, date and reviews are left out. */
export function decisionContentHash(d: Decision): string {
  return sha256(
    canonicalJson({
      id: d.id,
      title: d.title,
      context: d.context,
      options_considered: d.options_considered ?? null,
      decision: d.decision,
      rationale: d.rationale,
      consequences: d.consequences,
      affected_elements: d.affected_elements,
      supersedes: d.supersedes ?? null,
      related_change_sets: d.related_change_sets ?? null,
      evidence_ids: d.evidence_ids ?? null,
    }),
  );
}

export const decisionFileName = (id: string) => `${id}.yaml`;

export type DecisionLoad = { decisions: Decision[]; problems: { file: string; message: string }[] };

/** Reads every decision file in `dir`, in ID order. A missing directory means no decisions. */
export function loadDecisions(dir: string | undefined): DecisionLoad {
  const out: DecisionLoad = { decisions: [], problems: [] };
  if (!dir || !existsSync(dir)) return out;
  for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f)).sort()) {
    let raw: unknown;
    try {
      raw = parse(readFileSync(join(dir, file), "utf8"));
    } catch (e) {
      out.problems.push({ file, message: `không đọc được YAML: ${(e as Error).message}` });
      continue;
    }
    const parsed = Decision.safeParse(raw);
    if (!parsed.success) {
      out.problems.push({ file, message: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ") });
      continue;
    }
    if (file !== decisionFileName(parsed.data.id)) out.problems.push({ file, message: `tên file phải là ${decisionFileName(parsed.data.id)}` });
    out.decisions.push(parsed.data);
  }
  out.decisions.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

/** Entity and relationship IDs of a raw model, for checking `affected_elements`. */
export function modelElementIds(raw: unknown): Set<string> {
  const ids = new Set<string>();
  const m = raw as { entities?: Record<string, { id?: unknown }[] | undefined>; relationships?: { id?: unknown }[] } | undefined;
  for (const key of COLLECTION_KEYS) for (const e of m?.entities?.[key] ?? []) if (typeof e?.id === "string") ids.add(e.id);
  for (const r of m?.relationships ?? []) if (typeof r?.id === "string") ids.add(r.id);
  return ids;
}

export type DecisionFinding = { rule_id: string; severity: "ERROR" | "WARNING"; message: string; decision_id?: string };

/**
 * Deterministic checks over the decision log. `elementIds` (from modelElementIds) enables DEC-REF;
 * without it, references to the model are not checked.
 */
export function checkDecisions(load: DecisionLoad, elementIds?: Set<string>): DecisionFinding[] {
  const f: DecisionFinding[] = [];
  const err = (rule_id: string, message: string, decision_id?: string) => f.push({ rule_id, severity: "ERROR", message, decision_id });
  const warn = (rule_id: string, message: string, decision_id?: string) => f.push({ rule_id, severity: "WARNING", message, decision_id });
  for (const p of load.problems) err("DEC-SCHEMA", `${p.file}: ${p.message}`);

  const byId = new Map<string, Decision>();
  for (const d of load.decisions) {
    if (byId.has(d.id)) err("DEC-DUP", `Mã quyết định ${d.id} bị trùng.`, d.id);
    byId.set(d.id, d);
  }

  for (const d of load.decisions) {
    const decided = d.status === "accepted" || d.status === "superseded";
    if (elementIds) {
      for (const el of d.affected_elements) {
        if (elementIds.has(el)) continue;
        (decided ? err : warn)("DEC-REF", `${d.id} nhắc tới phần tử ${el} nhưng model không có phần tử này.`, d.id);
      }
    }
    if (d.rationale.length === 0) (decided ? err : warn)("DEC-RATIONALE", `${d.id} chưa có lý do (rationale).`, d.id);

    for (const old of d.supersedes ?? []) {
      if (!byId.has(old)) err("DEC-SUPERSEDE", `${d.id} thay thế ${old} nhưng không có quyết định ${old}.`, d.id);
      else if (d.status === "accepted" && byId.get(old)!.status !== "superseded") {
        err("DEC-SUPERSEDE", `${d.id} đã được chấp nhận nhưng ${old} chưa ở trạng thái superseded.`, d.id);
      }
    }
    if (d.status === "superseded") {
      const by = d.superseded_by && byId.get(d.superseded_by);
      if (!d.superseded_by) err("DEC-SUPERSEDE", `${d.id} ở trạng thái superseded nhưng thiếu superseded_by.`, d.id);
      else if (!by) err("DEC-SUPERSEDE", `${d.id} bị thay bởi ${d.superseded_by} nhưng không có quyết định đó.`, d.id);
      else if (by.status !== "accepted" && by.status !== "superseded") err("DEC-SUPERSEDE", `${d.id} bị thay bởi ${by.id}, nhưng ${by.id} chưa được chấp nhận.`, d.id);
      else if (!(by.supersedes ?? []).includes(d.id)) err("DEC-SUPERSEDE", `${by.id} không liệt kê ${d.id} trong supersedes.`, d.id);
    } else if (d.superseded_by) {
      err("DEC-SUPERSEDE", `${d.id} có superseded_by nhưng trạng thái là ${d.status}.`, d.id);
    }

    if (decided || d.status === "rejected") {
      const action = d.status === "rejected" ? "reject" : "accept";
      const review = [...(d.reviews ?? [])].reverse().find((r) => r.action === action);
      if (!review) err("DEC-APPROVAL", `${d.id} ở trạng thái ${d.status} nhưng không có bản ghi ${action} trong reviews.`, d.id);
      else if (NON_HUMAN_ACTOR.test(review.actor)) err("DEC-APPROVAL", `${d.id} được ${action} bởi ${review.actor}, là công cụ hoặc AI.`, d.id);
      else if (d.status !== "rejected" && review.actor !== d.decision_maker) err("DEC-APPROVAL", `decision_maker của ${d.id} khác người đã chấp nhận (${review.actor}).`, d.id);
      else if (decided && review.content_hash !== decisionContentHash(d)) {
        err("DEC-APPROVAL", `Nội dung ${d.id} đã bị sửa sau khi được chấp nhận; quyết định đã duyệt không được sửa, hãy tạo quyết định mới thay thế nó.`, d.id);
      }
    }
  }
  return f;
}

export function formatDecisionFindings(findings: DecisionFinding[]): string {
  if (findings.length === 0) return "Nhật ký quyết định không có lỗi.";
  return findings.map((x) => `${x.severity.padEnd(8)}${x.rule_id.padEnd(15)}${x.message}`).join("\n");
}

function nextId(decisions: Decision[]): string {
  const max = decisions.reduce((m, d) => Math.max(m, Number(/^ADR-(\d+)$/.exec(d.id)?.[1] ?? 0)), 0);
  return `ADR-${String(max + 1).padStart(3, "0")}`;
}

export type CreateDecisionOptions = { actor: string; at?: string; auditFile?: string };

/** Writes a new decision in status `proposed`. Refuses an ID that is already taken. */
export function createDecision(dir: string, draft: DecisionDraft, o: CreateDecisionOptions): { decision: Decision; file: string } {
  const parsedDraft = DecisionDraft.safeParse(draft);
  if (!parsedDraft.success) {
    throw new GovernanceError("CHECK_FAILED", `Quyết định chưa đúng schema: ${parsedDraft.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")}`);
  }
  const existing = loadDecisions(dir).decisions;
  const { id: wanted, ...body } = parsedDraft.data;
  const id = wanted ?? nextId(existing);
  if (existing.some((d) => d.id === id)) throw new GovernanceError("INVALID_STATE", `Đã có quyết định ${id}.`);
  const at = o.at ?? new Date().toISOString();
  const decision = Decision.parse({ id, ...body, status: "proposed", created_by: o.actor, created_at: at });

  mkdirSync(dir, { recursive: true });
  const file = join(dir, decisionFileName(id));
  try {
    writeFileSync(file, stringify(decision, { lineWidth: 0 }), { flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new GovernanceError("INVALID_STATE", `File ${decisionFileName(id)} đã tồn tại.`);
    throw e;
  }
  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at,
      actor: o.actor,
      action: "decision.propose",
      target: { type: "Decision", id },
      details: { title: decision.title, content_hash: decisionContentHash(decision) },
    });
  }
  return { decision, file };
}

export type DecideOptions = {
  action: DecisionAction;
  actor: string;
  rationale?: string;
  governance?: Governance;
  /** From modelElementIds; when given, accept refuses references to elements the model lacks. */
  elementIds?: Set<string>;
  at?: string;
  auditFile?: string;
};

export type DecideResult = { decision: Decision; superseded: string[]; findings: DecisionFinding[] };

/**
 * Accepts or rejects a proposed decision. Accepting a decision that lists `supersedes` also marks
 * those decisions superseded. Every written file is restored if the result fails the checks.
 */
export function decideDecision(dir: string, id: string, o: DecideOptions): DecideResult {
  if (!DECISION_ID.test(id)) throw new GovernanceError("NOT_FOUND", `Mã quyết định không hợp lệ: "${id}".`);
  const load = loadDecisions(dir);
  const d = load.decisions.find((x) => x.id === id);
  if (!d) throw new GovernanceError("NOT_FOUND", `Không có quyết định ${id}.`);
  if (d.status !== "proposed") throw new GovernanceError("INVALID_STATE", `${id} đang ở trạng thái "${d.status}"; chỉ quyết định proposed mới được ${o.action}.`);
  if (NON_HUMAN_ACTOR.test(o.actor)) throw new GovernanceError("FORBIDDEN", `"${o.actor}" là công cụ hoặc AI: chỉ được đề xuất quyết định, không được duyệt.`);
  if (!o.rationale?.trim()) throw new GovernanceError("RATIONALE_REQUIRED", "Cần ghi lý do cho quyết định duyệt.");
  if (!o.governance) throw new GovernanceError("NO_GOVERNANCE", "Chưa có governance.yaml nên chưa ai có quyền duyệt quyết định.");
  if (!isApprover(o.governance, o.actor)) throw new GovernanceError("FORBIDDEN", `${o.actor} không có trong danh sách approvers.`);
  if (o.action === "accept" && o.actor === d.created_by && !o.governance.allow_self_approval) {
    throw new GovernanceError("FORBIDDEN", `${o.actor} là người đề xuất ${id}; governance.yaml không cho tự duyệt.`);
  }

  const superseded = o.action === "accept" ? (d.supersedes ?? []) : [];
  if (o.action === "accept") {
    const blocking: DecisionFinding[] = [];
    if (d.rationale.length === 0) blocking.push({ rule_id: "DEC-RATIONALE", severity: "ERROR", message: `${id} chưa có lý do (rationale).`, decision_id: id });
    for (const el of d.affected_elements) {
      if (o.elementIds && !o.elementIds.has(el)) blocking.push({ rule_id: "DEC-REF", severity: "ERROR", message: `Model không có phần tử ${el}.`, decision_id: id });
    }
    for (const old of superseded) {
      const target = load.decisions.find((x) => x.id === old);
      if (!target) blocking.push({ rule_id: "DEC-SUPERSEDE", severity: "ERROR", message: `Không có quyết định ${old} để thay thế.`, decision_id: id });
      else if (target.status !== "accepted") blocking.push({ rule_id: "DEC-SUPERSEDE", severity: "ERROR", message: `${old} đang ở trạng thái ${target.status}; chỉ thay thế được quyết định đã chấp nhận.`, decision_id: id });
    }
    if (blocking.length) throw Object.assign(new GovernanceError("CHECK_FAILED", `${id} chưa chấp nhận được.`), { findings: blocking });
  }

  const at = o.at ?? new Date().toISOString();
  const rationale = o.rationale.trim();
  const touched = [id, ...superseded];
  const originals = new Map(touched.map((x) => [x, readFileSync(join(dir, decisionFileName(x)), "utf8")]));
  const appendReview = (file: string, current: Decision, review: Omit<DecisionReview, "id">) => {
    if (!parseDocument(readFileSync(file, "utf8")).has("reviews")) setYamlFields(file, { reviews: null });
    editYamlSeq(file, ["reviews"], [{ op: "create", value: { id: `REV-${(current.reviews?.length ?? 0) + 1}`, ...review } }]);
  };

  let findings: DecisionFinding[];
  try {
    const file = join(dir, decisionFileName(id));
    appendReview(file, d, { action: o.action, actor: o.actor, at, rationale, content_hash: decisionContentHash(d) });
    setYamlFields(file, { status: o.action === "accept" ? "accepted" : "rejected", ...(o.action === "accept" ? { decision_maker: o.actor } : {}), date: at.slice(0, 10) });
    for (const old of superseded) {
      const target = load.decisions.find((x) => x.id === old)!;
      const oldFile = join(dir, decisionFileName(old));
      appendReview(oldFile, target, { action: "supersede", actor: o.actor, at, rationale: `Bị thay bởi ${id}: ${rationale}`, content_hash: decisionContentHash(target) });
      setYamlFields(oldFile, { status: "superseded", superseded_by: id });
    }
    findings = checkDecisions(loadDecisions(dir), o.elementIds);
    const broken = findings.filter((x) => x.severity === "ERROR" && (!x.decision_id || touched.includes(x.decision_id)));
    if (broken.length) throw Object.assign(new GovernanceError("CHECK_FAILED", "Nhật ký quyết định đọc lại sau khi ghi không hợp lệ; đã khôi phục."), { findings: broken });
  } catch (e) {
    for (const [x, text] of originals) writeFileSync(join(dir, decisionFileName(x)), text);
    throw e;
  }

  if (o.auditFile) {
    appendAudit(o.auditFile, {
      at,
      actor: o.actor,
      action: `decision.${o.action}`,
      target: { type: "Decision", id },
      rationale,
      details: { content_hash: decisionContentHash(d), supersedes: superseded },
    });
    for (const old of superseded) {
      appendAudit(o.auditFile, { at, actor: o.actor, action: "decision.supersede", target: { type: "Decision", id: old }, rationale: `Bị thay bởi ${id}`, details: { superseded_by: id } });
    }
  }
  const after = loadDecisions(dir).decisions.find((x) => x.id === id)!;
  return { decision: after, superseded, findings };
}
