// Small Markdown helpers shared by the generated documents.

/** One table cell: empty values render as an em dash, pipes and newlines are neutralised. */
export function cell(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  return String(value).replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
}

export function table(headers: string[], rows: unknown[][]): string {
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
  ].join("\n");
}

export const mermaidBlock = (code: string) => "```mermaid\n" + code + "\n```";

/** Placeholder for a section the model has no facts for. */
export const noEvidence = (what: string) => `_Chưa có bằng chứng — model chưa có ${what}._`;

/** "Name (ID)", the way documents refer to model elements. */
export const named = (name: string, id: string) => (name === id ? id : `${name} (${id})`);
