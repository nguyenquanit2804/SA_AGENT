// Comment-preserving edits to YAML sequences of `{ id, ... }` records. Model and evidence files
// carry provenance comments and hand formatting (see workspaces/napas), so edits are spliced into
// the original text: only the records that change are re-rendered, every other byte stays as it was.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Document, isMap, isScalar, isSeq, type Node, parseDocument, visit, YAMLMap, YAMLSeq } from "yaml";

/** No line folding: a record is rendered on as few lines as its style allows. */
const STRINGIFY = { lineWidth: 0 } as const;

export type SeqEdit =
  | { op: "create"; value: unknown }
  | { op: "update"; id: string; value: unknown }
  | { op: "delete"; id: string };

/** The hand-written style: `{ type, id }` references and `[A, B]` id lists on one line. */
function compact(node: unknown): void {
  if (!isMap(node)) return;
  for (const key of ["source", "target", "subject", "reference", "locator", "proposed_value"]) {
    const child = node.get(key, true);
    if (isMap(child)) child.flow = true;
  }
  visit(node, {
    Seq(_, seq) {
      if (seq.items.every(isScalar)) seq.flow = true;
    },
  });
}

/**
 * Renders `value` as the body of a sequence item whose `- ` ends at `column`, styled like the node it
 * replaces (or a neighbour) where there is one. Comments inside a replaced block record are not kept.
 * The yaml library pads
 * flow sequences (`[ A ]`) the same as flow maps; the files write `[A]`, so plain id lists are
 * unpadded. applyChangeSet re-reads what it wrote, so a mangled string could not slip through.
 */
function render(value: unknown, like: Node | undefined, column: number, nl: string): string {
  const doc = new Document(value);
  compact(doc.contents);
  if (like) copyStyle(like, doc.contents);
  return doc
    .toString(STRINGIFY)
    .trimEnd()
    .replace(/\[ ((?:[\w.:/-]+, )*[\w.:/-]+) \]/g, "[$1]")
    .split("\n")
    .join(nl + " ".repeat(column));
}

/** Carries the old record's styling (flow collections, quoted scalars) over to the parts that remain. */
function copyStyle(from: unknown, to: unknown): void {
  if (isScalar(from) && isScalar(to)) {
    if (from.value === to.value) to.type = from.type;
  } else if ((isMap(from) && isMap(to)) || (isSeq(from) && isSeq(to))) {
    to.flow = from.flow;
    if (isSeq(from)) to.items.forEach((item, i) => copyStyle(from.items[i], item));
    else for (const pair of (to as YAMLMap).items) copyStyle(from.get(pair.key, true), pair.value);
  }
}

const lineStart = (text: string, at: number) => text.lastIndexOf("\n", at - 1) + 1;

function indexOf(seq: YAMLSeq, id: string): number {
  const i = seq.items.findIndex((item) => isMap(item) && item.get("id") === id);
  if (i < 0) throw new Error(`no record with id "${id}"`);
  return i;
}

/**
 * One edit as a text splice on a block sequence of mappings, or undefined when the sequence has
 * another shape (empty, flow, scalars) and the caller must restructure the document instead.
 */
function splice(text: string, seq: YAMLSeq, e: SeqEdit): string | undefined {
  if (seq.flow || seq.items.length === 0) return undefined;
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const item = seq.items[e.op === "create" ? seq.items.length - 1 : indexOf(seq, e.id)];
  if (!isMap(item) || !item.range) return undefined;
  const [start, valueEnd, nodeEnd] = item.range;
  const prefix = text.slice(lineStart(text, start), start);
  if (!/^ *- +$/.test(prefix)) return undefined;
  // A flow record ends at `}` (its trailing comment stays); a block record's span includes its newline.
  const body = (v: unknown) =>
    render(v, item, prefix.length, nl) + (text[valueEnd - 1] === "\n" ? nl : "");
  // End of the item's last line, trailing comment and newline included.
  let lineEnd = item.flow ? nodeEnd : valueEnd;
  if (text[lineEnd - 1] !== "\n") {
    const i = text.indexOf("\n", lineEnd);
    lineEnd = i < 0 ? text.length : i + 1;
  }

  if (e.op === "update") return text.slice(0, start) + body(e.value) + text.slice(valueEnd);
  if (e.op === "delete") return text.slice(0, lineStart(text, start)) + text.slice(lineEnd);
  const head = text.slice(0, lineEnd) + (text[lineEnd - 1] === "\n" ? "" : nl);
  const line = prefix + render(e.value, item.flow ? Object.assign(new YAMLMap(), { flow: true }) : undefined, prefix.length, nl) + nl;
  return head + line + text.slice(lineEnd);
}

function seqAt(doc: Document, path: string[]): YAMLSeq {
  const existing = path.length ? doc.getIn(path, true) : doc.contents;
  if (isSeq(existing)) return existing;
  const empty = existing == null || (isScalar(existing) && existing.value == null);
  if (!empty) {
    throw new Error(`${path.join(".") || "(root)"}: expected a sequence`);
  }
  const seq = new YAMLSeq();
  if (path.length) {
    if (!isMap(doc.contents)) doc.contents = new YAMLMap() as never;
    doc.setIn(path, seq);
  } else {
    doc.contents = seq as never;
  }
  return seq;
}

/** Fallback for sequences that cannot be spliced: edit the document tree and re-render it. */
function restructure(text: string, path: string[], e: SeqEdit): string {
  const doc = parseDocument(text);
  // First record of a new top-level list (an evidence file): append, keeping any header comment.
  if (e.op === "create" && path.length === 0 && doc.contents == null) {
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const head = text === "" || text.endsWith("\n") ? text : text + nl;
    return head + "- " + render(e.value, undefined, 2, nl) + nl;
  }
  // First record under an empty top-level key (`reviews:` / `item_reviews: null`): rewrite only that
  // line, so the rest of the file keeps its formatting.
  if (e.op === "create" && path.length === 1 && isMap(doc.contents) && !doc.contents.flow) {
    const pair = doc.contents.items.find((p) => isScalar(p.key) && p.key.value === path[0]);
    const v = pair?.value;
    if (pair && isScalar(pair.key) && pair.key.range && (v == null || (isScalar(v) && v.value == null && !v.comment))) {
      const nl = text.includes("\r\n") ? "\r\n" : "\n";
      const keyEnd = pair.key.range[1];
      let end = text.indexOf("\n", keyEnd);
      if (end < 0) end = text.length;
      else if (text[end - 1] === "\r") end -= 1;
      return text.slice(0, keyEnd) + ":" + nl + "  - " + render(e.value, undefined, 4, nl) + text.slice(end);
    }
  }
  const seq = seqAt(doc, path);
  if (e.op === "delete") {
    seq.items.splice(indexOf(seq, e.id), 1);
  } else {
    const node = doc.createNode(e.value);
    compact(node);
    if (e.op === "create") seq.items.push(node);
    else seq.items[indexOf(seq, e.id)] = node;
  }
  return doc.toString(STRINGIFY);
}

/** Applies `edits` to the sequence at `path` inside `file` (created if missing). */
export function editYamlSeq(file: string, path: string[], edits: SeqEdit[]): void {
  let text = existsSync(file) ? readFileSync(file, "utf8") : "";
  for (const e of edits) {
    const doc = parseDocument(text);
    const seq = path.length ? doc.getIn(path, true) : doc.contents;
    text = (isSeq(seq) ? splice(text, seq, e) : undefined) ?? restructure(text, path, e);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

/** Sets scalar fields of the top-level mapping in `file`, keeping every other line as it was. */
export function setYamlFields(file: string, fields: Record<string, unknown>): void {
  let text = readFileSync(file, "utf8");
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  for (const [k, v] of Object.entries(fields)) {
    const doc = parseDocument(text);
    const node = isMap(doc.contents) ? doc.contents.get(k, true) : undefined;
    const scalar = new Document(v).toString(STRINGIFY).trimEnd();
    if (isScalar(node) && node.range) {
      text = text.slice(0, node.range[0]) + scalar + text.slice(node.range[1]);
    } else if (node === undefined && isMap(doc.contents) && !doc.contents.flow) {
      text += (text === "" || text.endsWith("\n") ? "" : nl) + `${k}: ${scalar}${nl}`;
    } else {
      doc.set(k, v);
      text = doc.toString(STRINGIFY);
    }
  }
  writeFileSync(file, text);
}
