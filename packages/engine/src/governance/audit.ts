// Audit trail (GOVERNANCE.md §8): one JSON object per line in `<workspace>/audit.jsonl`, append only.
// Each entry carries the hash of the line before it, so a removed or edited line breaks the chain
// and `verifyAudit` reports where.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import { canonicalJson, sha256 } from "../docs/fingerprint.js";

export const AUDIT_ACTIONS = [
  "changeset.submit",
  "changeset.approve",
  "changeset.reject",
  "changeset.request_changes",
  "changeset.apply",
  "changeset.item.accept",
  "changeset.item.reject",
  "changeset.item.clarify",
  "baseline.publish",
  "decision.propose",
  "decision.accept",
  "decision.reject",
  "decision.supersede",
  "project.create",
  "project.update",
] as const;

export const AuditEntry = z.strictObject({
  at: z.string().min(1),
  actor: z.string().min(1),
  action: z.enum(AUDIT_ACTIONS),
  target: z.strictObject({ type: z.enum(["ChangeSet", "Baseline", "Decision", "Project"]), id: z.string().min(1) }),
  /** Model fingerprint after the action (apply, publish) or the one the decision was made on. */
  version: z.string().optional(),
  rationale: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
  /** sha256 of the previous line, or "" for the first entry. */
  prev: z.string(),
});
export type AuditEntry = z.infer<typeof AuditEntry>;
export type AuditInput = Omit<AuditEntry, "prev">;

const lines = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() !== "");

/** Appends one entry, chained to the last line of the file. */
export function appendAudit(file: string, entry: AuditInput): AuditEntry {
  const existing = existsSync(file) ? lines(readFileSync(file, "utf8")) : [];
  const last = existing.at(-1);
  const full = AuditEntry.parse({ ...entry, prev: last === undefined ? "" : sha256(last) });
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, canonicalJson(full) + "\n");
  return full;
}

export type AuditReport = { entries: AuditEntry[]; problems: { line: number; message: string }[] };

/** Reads the log and checks each line's schema and hash chain. A missing file is an empty log. */
export function readAudit(file: string): AuditReport {
  const report: AuditReport = { entries: [], problems: [] };
  if (!existsSync(file)) return report;
  let prev = "";
  lines(readFileSync(file, "utf8")).forEach((line, i) => {
    let parsed: ReturnType<typeof AuditEntry.safeParse>;
    try {
      parsed = AuditEntry.safeParse(JSON.parse(line));
    } catch {
      report.problems.push({ line: i + 1, message: "không phải JSON" });
      prev = sha256(line);
      return;
    }
    if (!parsed.success) report.problems.push({ line: i + 1, message: parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") });
    else {
      if (parsed.data.prev !== prev) report.problems.push({ line: i + 1, message: "chuỗi hash bị đứt: dòng trước đã bị sửa hoặc xoá" });
      report.entries.push(parsed.data);
    }
    prev = sha256(line);
  });
  return report;
}
