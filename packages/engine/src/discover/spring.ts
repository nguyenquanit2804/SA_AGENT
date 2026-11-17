// Deterministic reader for Spring / JPA Java sources. Pure: text in, facts out.
//   @Entity (+ @Table, @Column, @Id, @ManyToOne/@OneToOne + @JoinColumn) → table, columns, keys
//   @RestController (+ @RequestMapping, @Get/Post/Put/Delete/Patch/RequestMapping) → endpoints
//   @FeignClient(name, url) → outbound client and the endpoints it calls
// Only what the annotations say is reported; nothing is inferred from naming conventions.
// One top-level type per file (the Java convention); Kotlin is not read.

export type JpaField = { column: string; line: number; text: string; pk: boolean; join?: { targetClass: string; cardinality: "N:1" | "1:1" } };
export type JpaEntity = { className: string; table: string; line: number; endLine: number; head: string; fields: JpaField[] };
export type Endpoint = { method: string; path: string; line: number; text: string };
export type RestController = { className: string; basePath: string; line: number; head: string; endpoints: Endpoint[] };
export type FeignClient = { className: string; name?: string; url?: string; line: number; head: string; endpoints: Endpoint[] };
export type JavaFacts = { entity?: JpaEntity; controller?: RestController; feign?: FeignClient };

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;
const lineText = (text: string, line: number) => (text.split("\n")[line - 1] ?? "").trim();

/** Blanks comments (keeping offsets and newlines) without touching string literals such as "http://x". */
export function stripJavaComments(src: string): string {
  const out = src.split("");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") {
      for (i++; i < src.length && src[i] !== c && src[i] !== "\n"; i++) if (src[i] === "\\") i++;
    } else if (c === "/" && src[i + 1] === "/") {
      for (; i < src.length && src[i] !== "\n"; i++) out[i] = " ";
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      for (; i < stop; i++) if (src[i] !== "\n") out[i] = " ";
      i--;
    }
  }
  return out.join("");
}

/** Index just past the ")" matching the "(" at `open`, skipping string literals; -1 if unbalanced. */
function closeParen(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      for (i++; i < s.length && s[i] !== '"'; i++) if (s[i] === "\\") i++;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i + 1;
  }
  return -1;
}

type Annotation = { name: string; args: string; index: number };

/** Annotations in `s` (name without package, raw text inside the parentheses). */
function annotations(s: string, offset = 0): Annotation[] {
  const out: Annotation[] = [];
  for (const m of s.matchAll(/@([\w.]+)/g)) {
    const name = m[1]!.split(".").pop()!;
    let j = m.index + m[0].length;
    while (s[j] === " " || s[j] === "\t" || s[j] === "\n" || s[j] === "\r") j++;
    let args = "";
    if (s[j] === "(") {
      const end = closeParen(s, j);
      if (end !== -1) args = s.slice(j + 1, end - 1);
    }
    out.push({ name, args, index: offset + m.index });
  }
  return out;
}

const str = (args: string, key: string) => new RegExp(`\\b${key}\\s*=\\s*\\{?\\s*"([^"]*)"`).exec(args)?.[1];
/** The annotation's value: `"x"`, `{"x", ...}`, `value = "x"` or `path = "x"`. */
const value = (args: string) => (/^\s*\{?\s*"([^"]*)"/.exec(args)?.[1] ?? str(args, "value") ?? str(args, "path"));

const joinPath = (...parts: string[]) => "/" + parts.map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/");

const VERB: Record<string, string> = { GetMapping: "GET", PostMapping: "POST", PutMapping: "PUT", DeleteMapping: "DELETE", PatchMapping: "PATCH" };

function endpoints(raw: string, code: string, bodyStart: number, base: string): Endpoint[] {
  const out: Endpoint[] = [];
  for (const a of annotations(code.slice(bodyStart), bodyStart)) {
    if (!(a.name in VERB) && a.name !== "RequestMapping") continue;
    const method = VERB[a.name] ?? /RequestMethod\.(\w+)/.exec(a.args)?.[1] ?? "ANY";
    const line = lineOf(raw, a.index);
    out.push({ method, path: joinPath(base, value(a.args) ?? ""), line, text: lineText(raw, line) });
  }
  return out;
}

/** Statements at class-body level that end with ";" (fields), with their offset in `code`. */
function memberStatements(code: string, open: number): { text: string; index: number }[] {
  const out: { text: string; index: number }[] = [];
  let depth = 0;
  let paren = 0;
  let start = open + 1;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'") {
      for (i++; i < code.length && code[i] !== c; i++) if (code[i] === "\\") i++;
      continue;
    }
    if (c === "(") paren++;
    else if (c === ")") paren--;
    else if (paren > 0) continue;
    else if (c === "{") {
      depth++;
      if (depth === 1) start = i + 1;
    } else if (c === "}") {
      depth--;
      if (depth === 0) break;
      if (depth === 1) start = i + 1;
    } else if (c === ";" && depth === 1) {
      out.push({ text: code.slice(start, i), index: start });
      start = i + 1;
    }
  }
  return out;
}

function entityFields(raw: string, code: string, open: number): JpaField[] {
  const fields: JpaField[] = [];
  for (const st of memberStatements(code, open)) {
    const anns = annotations(st.text, st.index);
    // Remove annotations (with their arguments) to get the declaration itself.
    let decl = st.text;
    for (const a of [...anns].reverse()) {
      const local = a.index - st.index;
      let end = local + 1 + st.text.slice(local + 1).search(/[^\w.]/);
      if (end <= local) end = st.text.length;
      const rest = st.text.slice(end).match(/^\s*/)![0].length;
      if (st.text[end + rest] === "(") end = closeParen(st.text, end + rest);
      decl = decl.slice(0, local) + " ".repeat(Math.max(0, end - local)) + decl.slice(end);
    }
    const lhs = decl.split("=")[0]!;
    if (lhs.includes("(")) continue;
    const m = /^\s*((?:(?:private|protected|public|static|final|transient|volatile)\s+)*)([\w.<>,?\[\]\s]+?)\s+(\w+)\s*$/.exec(lhs);
    if (!m || /\bstatic\b|\btransient\b/.test(m[1]!)) continue;
    const has = (n: string) => anns.find((a) => a.name === n);
    if (has("Transient") || has("OneToMany") || has("ManyToMany")) continue;
    const one = has("OneToOne");
    if (one && str(one.args, "mappedBy")) continue;
    const join = has("ManyToOne") ? "N:1" : one ? "1:1" : undefined;
    const column = str(has("JoinColumn")?.args ?? "", "name") ?? str(has("Column")?.args ?? "", "name") ?? m[3]!;
    const line = lineOf(raw, st.index + lhs.lastIndexOf(m[3]!));
    const targetClass = m[2]!.replace(/<.*$/, "").trim().split(".").pop()!;
    fields.push({ column, line, text: lineText(raw, line), pk: !!(has("Id") || has("EmbeddedId")), ...(join ? { join: { targetClass, cardinality: join } } : {}) });
  }
  return fields;
}

/** Reads one .java file. Returns only what its annotations declare. */
export function parseJavaSource(raw: string): JavaFacts {
  const code = stripJavaComments(raw);
  const type = /^[ \t]*(?:(?:public|protected|private|abstract|final|sealed|non-sealed|static)\s+)*(class|interface|record)\s+(\w+)/m.exec(code);
  if (!type) return {};
  const className = type[2]!;
  const head = code.slice(0, type.index);
  const anns = annotations(head);
  const has = (n: string) => anns.find((a) => a.name === n);
  const open = code.indexOf("{", type.index);
  if (open === -1) return {};
  const line = lineOf(raw, type.index + type[0].indexOf(className));
  const facts: JavaFacts = {};
  const first = (n: string) => {
    const a = has(n);
    return a ? lineOf(raw, a.index) : line;
  };

  if (has("Entity")) {
    const table = str(has("Table")?.args ?? "", "name") ?? (has("Table") ? value(has("Table")!.args) : undefined) ?? className;
    const at = first("Entity");
    facts.entity = { className, table, line: at, endLine: lineOf(raw, code.lastIndexOf("}")), head: lineText(raw, has("Table") ? first("Table") : line), fields: entityFields(raw, code, open) };
  }
  if (has("RestController") || (has("Controller") && /@ResponseBody\b/.test(code))) {
    const base = value(has("RequestMapping")?.args ?? "") ?? "";
    const eps = endpoints(raw, code, open, base);
    if (eps.length) facts.controller = { className, basePath: base, line: first(has("RestController") ? "RestController" : "Controller"), head: lineText(raw, line), endpoints: eps };
  }
  const feign = has("FeignClient");
  if (feign) {
    const name = str(feign.args, "name") ?? str(feign.args, "value") ?? value(feign.args);
    const url = str(feign.args, "url");
    const base = str(feign.args, "path") ?? value(has("RequestMapping")?.args ?? "") ?? "";
    facts.feign = { className, ...(name ? { name } : {}), ...(url ? { url } : {}), line: lineOf(raw, feign.index), head: `@FeignClient(${feign.args.replace(/\s+/g, " ").trim()})`, endpoints: endpoints(raw, code, open, base) };
  }
  return facts;
}

/** Folder that holds `src/` (the Maven/Gradle module), or the scan root's name. */
export function moduleOf(path: string, root: string): string {
  const i = path.indexOf("/src/");
  if (i > 0) return path.slice(0, i).split("/").pop()!;
  if (path.startsWith("src/") || !path.includes("/")) return root.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? "app";
  return path.split("/")[0]!;
}
