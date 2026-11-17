// Architecture decisions in the generated documents: the SAD section and the full ADR log.
// Decisions live outside the model (`<ws>/decisions`); a decision whose record fails the
// deterministic checks (e.g. edited after acceptance) is printed as invalid, never as accepted.
import { canonicalJson, sha256 } from "./fingerprint.js";
import { table } from "./markdown.js";
import { checkDecisions, type Decision, type DecisionFinding } from "../governance/decision.js";

export const DECISION_STATUS_LABEL: Record<Decision["status"], string> = {
  proposed: "Đang chờ duyệt",
  accepted: "Đã chấp nhận",
  rejected: "Đã loại",
  superseded: "Đã bị thay thế",
};

/** Manifest key of a decision, next to the model element keys. */
export const decisionKey = (id: string) => `Decision:${id}`;

/** Short hash over the whole record, status and reviews included: accepting a decision makes the SAD stale. */
export const decisionHash = (d: Decision) => sha256(canonicalJson(d)).slice(0, 16);

export type DecisionDoc = {
  decisions: Decision[];
  /** Errors from checkDecisions, by decision ID. */
  invalid: Map<string, DecisionFinding[]>;
};

/** Sorts by ID and runs the checks once, so the SAD and ADR log agree on which records are invalid. */
export function prepareDecisions(decisions: Decision[], elementIds?: Set<string>): DecisionDoc {
  const sorted = [...decisions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const invalid = new Map<string, DecisionFinding[]>();
  for (const f of checkDecisions({ decisions: sorted, problems: [] }, elementIds)) {
    if (f.severity !== "ERROR" || !f.decision_id) continue;
    invalid.set(f.decision_id, [...(invalid.get(f.decision_id) ?? []), f]);
  }
  return { decisions: sorted, invalid };
}

const bullets = (items: string[]) => items.map((x) => `- ${x}`).join("\n");

/** One decision in full. `name` turns a model element ID into "Name (ID)". */
export function renderDecision(d: Decision, heading: string, name: (id: string) => string, problems: DecisionFinding[] = []): string {
  const status = problems.length ? `${DECISION_STATUS_LABEL[d.status]} — **KHÔNG HỢP LỆ**` : DECISION_STATUS_LABEL[d.status];
  const parts = [
    heading,
    table(
      ["Thuộc tính", "Giá trị"],
      [
        ["Trạng thái", status],
        ["Ngày quyết định", d.date],
        ["Người quyết định", d.decision_maker],
        ["Người đề xuất", d.created_by],
        ["Phần tử liên quan", d.affected_elements.map(name).join(", ")],
        ["Thay thế", d.supersedes?.join(", ")],
        ["Bị thay bởi", d.superseded_by],
        ["Change set liên quan", d.related_change_sets?.join(", ")],
        ["Bằng chứng", d.evidence_ids?.join(", ")],
      ],
    ),
  ];
  if (problems.length) parts.push(`> Bản ghi không qua kiểm tra:\n${problems.map((p) => `> - ${p.rule_id}: ${p.message}`).join("\n")}`);
  parts.push(`**Bối cảnh.** ${d.context}`, `**Quyết định.** ${d.decision}`);
  if (d.options_considered?.length) {
    parts.push("**Phương án đã cân nhắc.**", table(["Phương án", "Tóm tắt"], d.options_considered.map((o) => [o.name, o.summary])));
  }
  parts.push("**Lý do.**", d.rationale.length ? bullets(d.rationale) : "_Chưa ghi lý do._");
  if (d.consequences.length) parts.push("**Hệ quả.**", bullets(d.consequences));
  return parts.join("\n\n");
}

/**
 * SAD section: accepted decisions in full, the rest as one table. Pending or invalid decisions
 * are also reported through `gap`.
 */
export function decisionsSection(doc: DecisionDoc, sectionNo: string, name: (id: string) => string, gap: (text: string) => void): string {
  if (doc.decisions.length === 0) return "_Chưa có quyết định kiến trúc nào được ghi nhận._";
  const accepted = doc.decisions.filter((d) => d.status === "accepted" && !doc.invalid.has(d.id));
  const others = doc.decisions.filter((d) => !accepted.includes(d));
  for (const d of others) {
    if (doc.invalid.has(d.id)) gap(`Quyết định ${d.id} không qua kiểm tra (${doc.invalid.get(d.id)!.map((p) => p.rule_id).join(", ")}).`);
    else if (d.status === "proposed") gap(`Quyết định ${d.id} (${d.title}) đang chờ duyệt.`);
  }
  const parts = accepted.map((d, i) => renderDecision(d, `### ${sectionNo}.${i + 1}. ${d.id} — ${d.title}`, name));
  if (accepted.length === 0) parts.push("_Chưa có quyết định nào được chấp nhận._");
  if (others.length) {
    parts.push(
      `### ${sectionNo}.${accepted.length + 1}. Quyết định khác`,
      table(
        ["ID", "Tiêu đề", "Trạng thái", "Ghi chú"],
        others.map((d) => [
          d.id,
          d.title,
          DECISION_STATUS_LABEL[d.status],
          doc.invalid.has(d.id) ? "KHÔNG HỢP LỆ" : d.superseded_by ? `bị thay bởi ${d.superseded_by}` : undefined,
        ]),
      ),
    );
  }
  return parts.join("\n\n");
}

/** The ADR log (ADR.md): every decision in full, in ID order. */
export function renderAdrLog(doc: DecisionDoc, modelName: string, name: (id: string) => string): string {
  const head = `# Nhật ký quyết định kiến trúc (ADR) — ${modelName}`;
  if (doc.decisions.length === 0) return `${head}\n\n_Chưa có quyết định kiến trúc nào được ghi nhận._\n`;
  const summary = table(
    ["ID", "Tiêu đề", "Trạng thái", "Ngày"],
    doc.decisions.map((d) => [d.id, d.title, doc.invalid.has(d.id) ? `${DECISION_STATUS_LABEL[d.status]} (không hợp lệ)` : DECISION_STATUS_LABEL[d.status], d.date]),
  );
  const body = doc.decisions.map((d) => renderDecision(d, `## ${d.id} — ${d.title}`, name, doc.invalid.get(d.id)));
  return [head, summary, ...body].join("\n\n") + "\n";
}
