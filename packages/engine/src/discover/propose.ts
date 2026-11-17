// Deterministic discovery (AI-WORKFLOWS.md §3, EVIDENCE-SPECIFICATION.md §3): turns scanned
// sources into a proposed ChangeSet with its evidence. Only what a file states is proposed:
//   build manifests  → Application        (name is fact; type from the framework is inference)
//   API specs        → Interface          (title, version, protocol from servers)
//   SQL DDL          → DataEntity + relates-to for foreign keys
// Ownership (System, ServiceCapability, Service) is never guessed: the validator reports the
// gaps and the SA decides. Deployments and outbound hosts are recorded as assertions only.
// Pure: reads nothing, writes nothing.
import { parse, stringify } from "yaml";
import { COLLECTION_KEYS, COLLECTIONS, type CollectionKey } from "../schema.js";
import { sha256 } from "../docs/fingerprint.js";
import { fingerprintOf, type EvidenceStore } from "../change/changeset.js";
import type { ArchitectureChange, ChangeSet, ChangeTarget, DiscoveryAssertion, EvidenceFragment, SourceArtifact } from "../change/schema.js";
import { MANIFEST, SECRET_RE, type ScanResult, type ScannedFile, type SourceCategory } from "./scan.js";
import { moduleOf, parseJavaSource, type FeignClient, type JpaEntity, type RestController } from "./spring.js";

export type DiscoveryOptions = {
  /** ISO timestamp for created_at / ingested_at; pass one for reproducible output. */
  now: string;
  changeSetId?: string;
  createdBy?: string;
  /** Existing evidence store: records with the same ID are reused, not repeated. */
  store?: EvidenceStore;
};

export type DiscoveryResult = {
  /** Undefined when nothing new was found. */
  changeSet?: ChangeSet;
  /** Candidates already in the model (matched by type and name); not proposed again. */
  existing: { target: ChangeTarget; name: string; path: string }[];
  /** Assertions recorded without a model change (deployments, outbound hosts). */
  observations: { predicate: string; value: string; paths: string[] }[];
  /** Files read but not analysed by this extractor (documents, other DDL dialects, ...). */
  unanalysed: { path: string; category: SourceCategory }[];
  blocked: { path: string; reason: string }[];
  counts: { scanned: number; included: number; excluded: number };
};

const HOST_SKIP = /(localhost|127\.0\.0\.1|example\.|w3\.org|apache\.org|maven|xmlns|schema|github\.com|springframework|json-schema|oracle\.com|microsoft\.com|mozilla|npmjs|googleapis|openapis|swagger\.io|jcp\.org|eclipse\.org)/i;
const HOST_RE = /https?:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})/gi;

const SOURCE_TYPE: Partial<Record<SourceCategory, SourceArtifact["source_type"]>> = {
  api: "api_specification",
  db: "database_schema",
  infra: "configuration",
  config: "configuration",
  code: "source_code",
};

const BACKEND_DEPS: [string, string][] = [["express", "Express"], ["fastify", "Fastify"], ["@nestjs/core", "NestJS"], ["koa", "Koa"], ["hapi", "hapi"]];
const WEB_DEPS: [string, string][] = [["react", "React"], ["next", "Next.js"], ["vue", "Vue"], ["@angular/core", "Angular"]];

type Fragment = { locator: EvidenceFragment["locator"]; excerpt?: string };
type Claim = { predicate: string; value: unknown; assessment: DiscoveryAssertion["assessment"]; evidence: Fragment[]; confidence?: number; rationale?: string; clarify?: boolean };
type Candidate = { target: ChangeTarget; after: Record<string, unknown>; name: string; file: ScannedFile; root: string; claims: Claim[]; rationale: string };

const lineOf = (text: string, index: number) => text.slice(0, index).split("\n").length;
const at = (path: string, line: number, end?: number) => ({ type: "code_location" as const, value: `${path}:${line}${end && end !== line ? `-${end}` : ""}` });
/** Excerpts never carry anything that looks like a secret. */
const excerpt = (s: string) => (SECRET_RE.test(s) ? undefined : s.trim().slice(0, 200));
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "X";
const uriOf = (root: string, path: string) => `${root.replace(/\\/g, "/").replace(/\/$/, "")}/${path}`;
const short = (s: string) => sha256(s).slice(0, 10);

function lineMatching(text: string, re: RegExp): number | undefined {
  const m = re.exec(text);
  return m ? lineOf(text, m.index) : undefined;
}

// ---- Extractors ----------------------------------------------------------------------------

function fromManifest(f: ScannedFile, root: string): Candidate | undefined {
  const text = f.text!;
  const name = f.path.split("/").pop()!.toLowerCase();
  const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")).split("/").pop()! : root.replace(/\\/g, "/").split("/").filter(Boolean).pop() ?? "app";
  let appName: string | undefined;
  let nameFrag: Fragment | undefined;
  const stack: string[] = [];
  let type: "backend" | "web" | undefined;
  let typeFrag: Fragment | undefined;
  const dep = (label: string, line?: number) => (line ? { locator: at(f.path, line), excerpt: excerpt(text.split("\n")[line - 1] ?? label) } : undefined);

  if (name === "package.json") {
    stack.push("Node.js");
    let j: { name?: unknown; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    try {
      j = JSON.parse(text);
    } catch {
      return undefined;
    }
    if (typeof j.name === "string") {
      appName = j.name.replace(/^@[^/]+\//, "");
      nameFrag = { locator: { type: "json_path", value: "$.name" }, excerpt: `"name": "${j.name}"` };
    }
    const deps = { ...j.dependencies, ...j.devDependencies };
    for (const [list, kind] of [[BACKEND_DEPS, "backend"], [WEB_DEPS, "web"]] as const) {
      for (const [k, label] of list) {
        if (!(k in deps)) continue;
        stack.push(label);
        if (!type) {
          type = kind;
          const where = j.dependencies && k in j.dependencies ? "dependencies" : "devDependencies";
          typeFrag = { locator: { type: "json_path", value: `$.${where}['${k}']` }, excerpt: `"${k}": "${deps[k]}"` };
        }
      }
    }
  } else if (name === "pom.xml") {
    stack.push("Java", "Maven");
    const body = text.replace(/<parent>[\s\S]*?<\/parent>/, (m) => m.replace(/[^\n]/g, " "));
    const m = /<artifactId>([^<]+)<\/artifactId>/.exec(body);
    if (m) {
      appName = m[1]!.trim();
      nameFrag = dep(m[0], lineOf(text, m.index));
    }
    const sb = lineMatching(text, /spring-boot-starter-web(flux)?\b/);
    if (sb) {
      stack.push("Spring Boot");
      type = "backend";
      typeFrag = dep("spring-boot-starter-web", sb);
    }
  } else if (name === "go.mod") {
    stack.push("Go");
    const m = /^module\s+(\S+)/m.exec(text);
    if (m) {
      appName = m[1]!.split("/").pop();
      nameFrag = dep(m[0], lineOf(text, m.index));
    }
  } else if (/^build\.gradle/.test(name)) {
    stack.push("JVM", "Gradle");
    const sb = lineMatching(text, /spring-boot-starter-web(flux)?\b/);
    if (sb) {
      stack.push("Spring Boot");
      type = "backend";
      typeFrag = dep("spring-boot-starter-web", sb);
    }
  } else if (name === "requirements.txt" || name === "pyproject.toml") {
    stack.push("Python");
    for (const [k, label] of [["fastapi", "FastAPI"], ["django", "Django"], ["flask", "Flask"]] as const) {
      const line = lineMatching(text, new RegExp(`^\\s*["']?${k}\\b`, "im"));
      if (!line) continue;
      stack.push(label);
      type ??= "backend";
      typeFrag ??= dep(k, line);
    }
  } else if (name.endsWith(".csproj")) {
    stack.push(".NET");
    appName = f.path.split("/").pop()!.replace(/\.csproj$/i, "");
    nameFrag = { locator: at(f.path, 1), excerpt: f.path.split("/").pop() };
    if (/Sdk="Microsoft\.NET\.Sdk\.Web"/.test(text)) {
      type = "backend";
      typeFrag = dep("Microsoft.NET.Sdk.Web", lineMatching(text, /Microsoft\.NET\.Sdk\.Web/));
    }
  } else {
    return undefined;
  }

  const claims: Claim[] = [];
  const finalName = appName ?? dir;
  claims.push(
    nameFrag
      ? { predicate: "exists", value: { name: finalName }, assessment: "fact", evidence: [nameFrag] }
      : {
          predicate: "exists",
          value: { name: finalName },
          assessment: "inference",
          evidence: [{ locator: at(f.path, 1), excerpt: f.path.split("/").pop() }],
          confidence: 0.6,
          rationale: "Manifest không ghi tên; lấy tên thư mục.",
        },
  );
  if (type && typeFrag) {
    claims.push({ predicate: "type", value: type, assessment: "inference", evidence: [typeFrag], confidence: 0.7, rationale: `Phụ thuộc vào framework ${type === "backend" ? "phía server" : "giao diện web"}.` });
  } else {
    claims.push({ predicate: "type", value: "other", assessment: "unknown", evidence: [], clarify: true, rationale: "Manifest không cho biết loại ứng dụng." });
  }
  claims.push({
    predicate: "status",
    value: "active",
    assessment: "assumption",
    evidence: [],
    clarify: true,
    rationale: "Mã nguồn có trong repo; chưa có bằng chứng ứng dụng đang chạy production.",
  });
  return {
    target: { type: "Application", id: "" },
    name: finalName,
    after: { name: finalName, type: type ?? "other", architecture: stack.join(", "), status: "active" },
    file: f,
    root,
    claims,
    rationale: `Manifest ${f.path} khai báo ứng dụng ${finalName}.`,
  };
}

function fromApiSpec(f: ScannedFile, root: string): Candidate | undefined {
  const text = f.text!;
  const file = f.path.split("/").pop()!;
  const lower = file.toLowerCase();
  const claims: Claim[] = [];
  const after: Record<string, unknown> = {};
  let name = file;

  if (/\.(ya?ml|json)$/.test(lower)) {
    let doc: Record<string, unknown>;
    try {
      doc = (lower.endsWith(".json") ? JSON.parse(text) : parse(text)) as Record<string, unknown>;
    } catch {
      return undefined;
    }
    if (typeof doc !== "object" || doc === null) return undefined;
    const kind = "asyncapi" in doc ? "asyncapi" : "openapi" in doc ? "openapi" : "swagger" in doc ? "swagger" : undefined;
    if (!kind) return undefined;
    const info = (doc.info ?? {}) as { title?: unknown; version?: unknown };
    const titleFrag: Fragment[] = typeof info.title === "string" ? [{ locator: { type: "json_path", value: "$.info.title" }, excerpt: `title: ${info.title}` }] : [];
    if (typeof info.title === "string") name = info.title;
    after.name = name;
    after.type = kind === "asyncapi" ? "event" : "rest";
    const ops = Object.keys((kind === "asyncapi" ? doc.channels : doc.paths) ?? {}).length;
    claims.push({
      predicate: "exists",
      value: { name, operations: ops },
      assessment: "fact",
      evidence: titleFrag.length ? titleFrag : [{ locator: { type: "json_path", value: `$.${kind}` }, excerpt: `${kind}: ${String(doc[kind])}` }],
    });
    if (info.version !== undefined) {
      after.version = String(info.version);
      claims.push({ predicate: "version", value: String(info.version), assessment: "fact", evidence: [{ locator: { type: "json_path", value: "$.info.version" }, excerpt: `version: ${String(info.version)}` }] });
    }
    const servers = Array.isArray(doc.servers) ? (doc.servers as { url?: unknown }[]) : [];
    const url = typeof servers[0]?.url === "string" ? servers[0].url : undefined;
    const scheme = url && /^(https?|wss?|grpcs?):/i.exec(url)?.[1];
    if (scheme) {
      after.protocol = scheme.toUpperCase();
      claims.push({ predicate: "protocol", value: after.protocol, assessment: "fact", evidence: [{ locator: { type: "json_path", value: "$.servers[0].url" }, excerpt: excerpt(url!) }] });
    }
  } else if (lower.endsWith(".proto")) {
    const m = /^service\s+(\w+)/m.exec(text);
    if (!m) return undefined;
    name = m[1]!;
    Object.assign(after, { name, type: "grpc", protocol: "gRPC" });
    const pkg = /^package\s+([\w.]+)\s*;/m.exec(text);
    if (pkg) after.version = pkg[1]!.split(".").pop()!;
    claims.push({ predicate: "exists", value: { name, operations: (text.match(/^\s*rpc\s/gm) ?? []).length }, assessment: "fact", evidence: [{ locator: at(f.path, lineOf(text, m.index)), excerpt: excerpt(m[0]) }] });
  } else {
    return undefined;
  }
  after.contract = uriOf(root, f.path);
  return { target: { type: "Interface", id: "" }, name, after, file: f, root, claims, rationale: `Đặc tả ${f.path} mô tả interface ${name}.` };
}

/** Spring @RestController → one Interface per controller, listing the endpoints it declares. */
function fromController(c: RestController, mod: string, f: ScannedFile, root: string): Candidate {
  const name = `${c.className.replace(/(Rest)?Controller$/, "") || c.className} API (${mod})`;
  const listed = c.endpoints.slice(0, 15).map((e) => `${e.method} ${e.path}`);
  const more = c.endpoints.length - listed.length;
  return {
    target: { type: "Interface", id: "" },
    name,
    after: { name, description: `${c.endpoints.length} endpoint: ${listed.join(", ")}${more > 0 ? ` và ${more} endpoint khác` : ""}.`, type: "rest", protocol: "HTTP", contract: uriOf(root, f.path) },
    file: f,
    root,
    claims: [
      {
        predicate: "exists",
        value: { name, endpoints: c.endpoints.map((e) => `${e.method} ${e.path}`) },
        assessment: "fact",
        evidence: [{ locator: at(f.path, c.line), excerpt: excerpt(c.head) }, ...c.endpoints.slice(0, 9).map((e) => ({ locator: at(f.path, e.line), excerpt: excerpt(e.text) }))],
      },
    ],
    rationale: `${f.path} là @RestController khai báo ${c.endpoints.length} endpoint.`,
  };
}

type Table = { name: string; line: number; endLine: number; head: string; attributes: { name: string; role?: "pk" | "fk" }[]; fks: { columns: string[]; table: string; line: number; text: string; cardinality?: string }[] };

/** JPA @Entity → the same Table shape the DDL reader produces; join targets resolved by class name. */
function jpaTable(e: JpaEntity, tableOf: (cls: string) => string | undefined): Table {
  const fks: Table["fks"] = [];
  const attributes = e.fields.map((f) => {
    const target = f.join && tableOf(f.join.targetClass);
    if (f.join && target) fks.push({ columns: [f.column], table: target, line: f.line, text: f.text, cardinality: f.join.cardinality });
    return { name: f.column, ...(f.pk ? { role: "pk" as const } : f.join ? { role: "fk" as const } : {}) };
  });
  return { name: e.table, line: e.line, endLine: e.endLine, head: e.head, attributes, fks };
}

/** Blanks out SQL comments, keeping offsets so line numbers stay right. */
const stripSqlComments = (s: string) => s.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const ident = (s: string) => s.trim().replace(/^[`"[]|[`"\]]$/g, "");

function splitTopLevel(body: string, offset: number): { text: string; index: number }[] {
  const parts: { text: string; index: number }[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= body.length; i++) {
    const ch = body[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if ((ch === "," && depth === 0) || i === body.length) {
      parts.push({ text: body.slice(start, i), index: offset + start });
      start = i + 1;
    }
  }
  return parts.filter((p) => p.text.trim() !== "");
}

function parseTables(raw: string): Table[] {
  const sql = stripSqlComments(raw);
  const tables: Table[] = [];
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?([`"[]?[\w.]+[`"\]]?)\s*\(/gi;
  for (let m = re.exec(sql); m; m = re.exec(sql)) {
    const open = m.index + m[0].length;
    let depth = 1;
    let i = open;
    for (; i < sql.length && depth > 0; i++) depth += sql[i] === "(" ? 1 : sql[i] === ")" ? -1 : 0;
    const body = sql.slice(open, i - 1);
    const name = ident(m[1]!).split(".").pop()!;
    const table: Table = { name, line: lineOf(raw, m.index), endLine: lineOf(raw, i), head: raw.slice(m.index, open).replace(/\s+/g, " "), attributes: [], fks: [] };
    const pk = new Set<string>();
    const fk = new Set<string>();
    for (const part of splitTopLevel(body, open)) {
      const t = part.text.trim();
      const line = lineOf(raw, part.index + part.text.indexOf(t));
      const pkc = /^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i.exec(t);
      const fkc = /^(?:constraint\s+\S+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+([`"[]?[\w.]+[`"\]]?)/i.exec(t);
      if (pkc) pkc[1]!.split(",").forEach((c) => pk.add(ident(c)));
      else if (fkc) {
        const cols = fkc[1]!.split(",").map(ident);
        cols.forEach((c) => fk.add(c));
        table.fks.push({ columns: cols, table: ident(fkc[2]!).split(".").pop()!, line, text: t });
      } else if (/^(constraint|unique|check|index|key|exclude)\b/i.test(t)) continue;
      else {
        const col = ident(t.split(/\s+/)[0]!);
        table.attributes.push({ name: col });
        if (/\bprimary\s+key\b/i.test(t)) pk.add(col);
        const ref = /\breferences\s+([`"[]?[\w.]+[`"\]]?)/i.exec(t);
        if (ref) {
          fk.add(col);
          table.fks.push({ columns: [col], table: ident(ref[1]!).split(".").pop()!, line, text: t });
        }
      }
    }
    // pk wins over fk when a column is both (composite keys of child tables).
    for (const a of table.attributes) a.role = pk.has(a.name) ? "pk" : fk.has(a.name) ? "fk" : undefined;
    for (const a of table.attributes) if (!a.role) delete a.role;
    tables.push(table);
  }
  return tables;
}

// ---- Proposal ------------------------------------------------------------------------------

type RawModel = { metadata?: { id?: string }; entities?: Record<string, { id?: string; name?: string }[]>; relationships?: { id?: string; type?: string; source?: { id?: string }; target?: { id?: string } }[] };

const COLLECTION_OF = Object.fromEntries(COLLECTION_KEYS.map((k) => [COLLECTIONS[k].type, k])) as Record<string, CollectionKey>;

/** Builds a proposed change set from one or more scans. */
export function proposeChangeSet(modelInput: unknown, scans: ScanResult[], options: DiscoveryOptions): DiscoveryResult {
  const model = (modelInput ?? {}) as RawModel;
  const projectId = model.metadata?.id ?? "unknown";
  const store = options.store ?? { artifacts: [], fragments: [], assertions: [] };
  const result: DiscoveryResult = { existing: [], observations: [], unanalysed: [], blocked: [], counts: { scanned: 0, included: 0, excluded: 0 } };

  const usedIds = new Set<string>();
  for (const list of Object.values(model.entities ?? {})) for (const e of list ?? []) if (e?.id) usedIds.add(e.id);
  for (const r of model.relationships ?? []) if (r?.id) usedIds.add(r.id);
  const freshId = (base: string) => {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
    usedIds.add(id);
    return id;
  };
  const existingByName = (type: string, name: string) => (model.entities?.[COLLECTION_OF[type]!] ?? []).find((e) => typeof e?.name === "string" && norm(e.name) === norm(name));

  // Evidence records, deduplicated by content-derived ID.
  const bundle = { artifacts: new Map<string, SourceArtifact>(), fragments: new Map<string, EvidenceFragment>(), assertions: new Map<string, DiscoveryAssertion>() };
  const inStore = { artifacts: new Set(store.artifacts.map((r) => r.id)), fragments: new Set(store.fragments.map((r) => r.id)), assertions: new Set(store.assertions.map((r) => r.id)) };
  const artifactFor = (root: string, f: ScannedFile) => {
    const uri = uriOf(root, f.path);
    const id = `SA-${short(`${uri}\u0000${f.sha256}`)}`;
    if (!inStore.artifacts.has(id) && !bundle.artifacts.has(id)) {
      bundle.artifacts.set(id, {
        id,
        project_id: projectId,
        name: f.path.split("/").pop()!,
        source_type: SOURCE_TYPE[f.category] ?? "other",
        uri,
        checksum: `sha256:${f.sha256}`,
        ingested_at: options.now,
        metadata: { category: f.category },
      });
    }
    return id;
  };
  const fragmentFor = (artifactId: string, frag: Fragment) => {
    const id = `EV-${short(`${artifactId}\u0000${frag.locator.type}\u0000${frag.locator.value}`)}`;
    if (!inStore.fragments.has(id) && !bundle.fragments.has(id)) {
      bundle.fragments.set(id, { id, artifact_id: artifactId, locator: frag.locator, ...(frag.excerpt ? { excerpt: frag.excerpt } : {}) });
    }
    return id;
  };
  const assertionFor = (subject: ChangeTarget | undefined, claim: Claim, evidenceIds: string[]) => {
    const id = `AS-${short(JSON.stringify([subject ?? null, claim.predicate, claim.value, evidenceIds]))}`;
    if (!inStore.assertions.has(id) && !bundle.assertions.has(id)) {
      bundle.assertions.set(id, {
        id,
        project_id: projectId,
        ...(subject ? { subject } : {}),
        predicate: claim.predicate,
        proposed_value: claim.value,
        evidence_ids: evidenceIds,
        assessment: claim.assessment,
        ...(claim.confidence !== undefined ? { confidence: claim.confidence } : {}),
        status: claim.clarify ? "needs_clarification" : "proposed",
        ...(claim.rationale ? { rationale: claim.rationale } : {}),
        created_at: options.now,
      });
    }
    return id;
  };

  const candidates: Candidate[] = [];
  const tables: { table: Table; file: ScannedFile; root: string }[] = [];
  const hosts = new Map<string, { file: ScannedFile; root: string; line: number; text: string }[]>();
  const workloads: { kind: string; name: string; file: ScannedFile; root: string; line: number }[] = [];
  const jpa: { entity: JpaEntity; module: string; file: ScannedFile; root: string }[] = [];
  const feigns: { feign: FeignClient; module: string; file: ScannedFile; root: string }[] = [];

  for (const scan of scans) {
    result.counts.excluded += scan.skipped.excluded + scan.skipped.binary + scan.skipped.large;
    for (const f of scan.files) {
      result.counts.scanned++;
      if (f.blocked) result.blocked.push({ path: uriOf(scan.root, f.path), reason: f.blocked });
      if (!f.included || f.text === undefined) continue;
      result.counts.included++;
      const fname = f.path.split("/").pop()!;
      let used = false;
      if (MANIFEST.test(fname)) {
        const c = fromManifest(f, scan.root);
        if (c) candidates.push(c), (used = true);
      }
      if (f.category === "api") {
        const c = fromApiSpec(f, scan.root);
        if (c) candidates.push(c), (used = true);
      }
      if (f.category === "db" && /\.sql$/i.test(fname)) {
        const found = parseTables(f.text);
        for (const table of found) tables.push({ table, file: f, root: scan.root });
        used ||= found.length > 0;
      }
      if (f.category === "code" && /\.java$/i.test(fname)) {
        const facts = parseJavaSource(f.text);
        const mod = moduleOf(f.path, scan.root);
        if (facts.entity) jpa.push({ entity: facts.entity, module: mod, file: f, root: scan.root });
        if (facts.controller) candidates.push(fromController(facts.controller, mod, f, scan.root));
        if (facts.feign) feigns.push({ feign: facts.feign, module: mod, file: f, root: scan.root });
      }
      if (f.category === "infra") {
        for (const m of f.text.matchAll(/^kind:\s*(Deployment|StatefulSet|CronJob|DaemonSet)\s*$[\s\S]*?^\s+name:\s*["']?([\w.-]+)/gm)) {
          workloads.push({ kind: m[1]!, name: m[2]!, file: f, root: scan.root, line: lineOf(f.text, m.index) });
          used = true;
        }
      }
      if (f.category === "config" || f.category === "code" || f.category === "infra") {
        const lines = f.text.split("\n");
        lines.forEach((text, i) => {
          for (const m of text.matchAll(HOST_RE)) {
            const host = m[1]!.toLowerCase();
            if (HOST_SKIP.test(host)) continue;
            const list = hosts.get(host) ?? [];
            if (!list.some((h) => h.file === f && h.line === i + 1)) list.push({ file: f, root: scan.root, line: i + 1, text });
            hosts.set(host, list);
            used = true;
          }
        });
      }
      if (!used && f.category !== "code" && f.category !== "config") result.unanalysed.push({ path: uriOf(scan.root, f.path), category: f.category });
    }
  }

  // JPA entities join the DDL tables. A join target is looked up in the same module first.
  const classTable = new Map<string, string>();
  for (const j of jpa) {
    classTable.set(`${j.module}\u0000${j.entity.className}`, j.entity.table);
    if (!classTable.has(`\u0000${j.entity.className}`)) classTable.set(`\u0000${j.entity.className}`, j.entity.table);
  }
  for (const j of jpa) {
    tables.push({ table: jpaTable(j.entity, (cls) => classTable.get(`${j.module}\u0000${cls}`) ?? classTable.get(`\u0000${cls}`)), file: j.file, root: j.root });
  }

  // Tables → DataEntity candidates. The first definition of a table name wins.
  const tableIds = new Map<string, ChangeTarget>();
  for (const { table, file, root } of tables) {
    if (tableIds.has(norm(table.name))) continue;
    const c: Candidate = {
      target: { type: "DataEntity", id: "" },
      name: table.name,
      after: { name: table.name, attributes: table.attributes },
      file,
      root,
      claims: [{ predicate: "exists", value: { name: table.name, attributes: table.attributes.map((a) => a.name) }, assessment: "fact", evidence: [{ locator: at(file.path, table.line, table.endLine), excerpt: excerpt(table.head) }] }],
      rationale: /\.java$/i.test(file.path) ? `${file.path} là @Entity ánh xạ bảng ${table.name}.` : `DDL ${file.path} tạo bảng ${table.name}.`,
    };
    candidates.push(c);
    tableIds.set(norm(table.name), c.target);
  }

  const changes: ArchitectureChange[] = [];
  const prefix = { Application: "APP", Interface: "IF", DataEntity: "DE" } as Record<string, string>;
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = `${c.target.type}\u0000${norm(c.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const found = existingByName(c.target.type, c.name);
    if (found?.id) {
      c.target.id = found.id;
      result.existing.push({ target: { ...c.target }, name: c.name, path: uriOf(c.root, c.file.path) });
      continue;
    }
    c.target.id = freshId(`${prefix[c.target.type]}-${slug(c.name)}`);
    const artifactId = artifactFor(c.root, c.file);
    const assertionIds: string[] = [];
    const evidenceIds = new Set<string>();
    for (const claim of c.claims) {
      const ev = claim.evidence.map((e) => fragmentFor(artifactId, e));
      ev.forEach((e) => evidenceIds.add(e));
      assertionIds.push(assertionFor(c.target, claim, ev));
    }
    changes.push({ id: "", target: c.target, operation: "create", after: { id: c.target.id, ...c.after }, assertion_ids: assertionIds, evidence_ids: [...evidenceIds], rationale: c.rationale });
  }

  // Foreign keys → relates-to between known DataEntities (R23). Child N : parent 1.
  // A table declared twice (SQL DDL and a JPA entity) yields each link once: the first wins.
  const linked = new Set<string>();
  for (const { table, file, root } of tables) {
    const child = tableIds.get(norm(table.name));
    for (const fk of table.fks) {
      const parent = tableIds.get(norm(fk.table)) ?? (() => {
        const e = existingByName("DataEntity", fk.table);
        return e?.id ? { type: "DataEntity" as const, id: e.id } : undefined;
      })();
      if (!child || !parent || parent.id === child.id) continue;
      const linkKey = `${child.id}\u0000${parent.id}\u0000${fk.columns.map(norm).join("+")}`;
      if (linked.has(linkKey)) continue;
      linked.add(linkKey);
      const known = (model.relationships ?? []).find((r) => r?.type === "relates-to" && r.source?.id === child.id && r.target?.id === parent.id);
      if (known?.id) {
        result.existing.push({ target: { type: "Relationship", id: known.id }, name: `${table.name} → ${fk.table}`, path: uriOf(root, file.path) });
        continue;
      }
      const id = freshId(`REL-${slug(table.name)}-${slug(fk.table)}`);
      const target: ChangeTarget = { type: "Relationship", id };
      const artifactId = artifactFor(root, file);
      const ev = fragmentFor(artifactId, { locator: at(file.path, fk.line), excerpt: excerpt(fk.text) });
      const relation_name = `${table.name}.${fk.columns.join("+")} → ${fk.table}`;
      const as = assertionFor(target, { predicate: "references", value: { from: table.name, columns: fk.columns, to: fk.table }, assessment: "fact", evidence: [] }, [ev]);
      changes.push({
        id: "",
        target,
        operation: "create",
        after: { id, type: "relates-to", source: { type: "DataEntity", id: child.id }, target: { type: "DataEntity", id: parent.id }, attributes: { cardinality: fk.cardinality ?? "N:1", relation_name } },
        assertion_ids: [as],
        evidence_ids: [ev],
        rationale: `Khoá ngoại ${relation_name} trong ${file.path}.`,
      });
    }
  }

  // Observations: evidence and assertions only, no model change.
  for (const w of workloads) {
    const ev = fragmentFor(artifactFor(w.root, w.file), { locator: at(w.file.path, w.line), excerpt: `kind: ${w.kind} / name: ${w.name}` });
    assertionFor(undefined, { predicate: "deployed-as", value: { kind: w.kind, name: w.name }, assessment: "fact", evidence: [], clarify: true, rationale: "Chưa rõ môi trường (prod/dr) và target; chưa đưa vào deployment của model." }, [ev]);
    result.observations.push({ predicate: "deployed-as", value: `${w.kind} ${w.name}`, paths: [uriOf(w.root, w.file.path)] });
  }
  // Feign clients: the code states it calls a remote service; which System or Service that is
  // stays for the SA to decide, so this is an assertion only.
  for (const fe of feigns) {
    const c = fe.feign;
    const artifactId = artifactFor(fe.root, fe.file);
    const ev = [
      fragmentFor(artifactId, { locator: at(fe.file.path, c.line), excerpt: excerpt(c.head) }),
      ...c.endpoints.slice(0, 9).map((e) => fragmentFor(artifactId, { locator: at(fe.file.path, e.line), excerpt: excerpt(e.text) })),
    ];
    const target = c.name ?? c.className;
    assertionFor(undefined, { predicate: "calls-service", value: { from: fe.module, client: c.className, ...(c.name ? { name: c.name } : {}), ...(c.url ? { url: c.url } : {}), endpoints: c.endpoints.map((e) => `${e.method} ${e.path}`) }, assessment: "fact", evidence: [], clarify: true, rationale: "Feign client trong mã nguồn; chưa rõ service/hệ thống đích là gì trong model." }, ev);
    result.observations.push({ predicate: "calls-service", value: `${fe.module} gọi ${target}${c.url ? ` (${c.url})` : ""}, ${c.endpoints.length} endpoint`, paths: [uriOf(fe.root, fe.file.path)] });
  }
  for (const [host, refs] of [...hosts].sort(([a], [b]) => a.localeCompare(b))) {
    const ev = refs.map((r) => fragmentFor(artifactFor(r.root, r.file), { locator: at(r.file.path, r.line), excerpt: excerpt(r.text) }));
    assertionFor(undefined, { predicate: "calls-host", value: host, assessment: "inference", evidence: [], confidence: 0.5, clarify: true, rationale: "Mã nguồn/cấu hình có URL tới host này; chưa rõ là hệ thống nào và có thực sự được gọi không." }, ev);
    result.observations.push({ predicate: "calls-host", value: host, paths: [...new Set(refs.map((r) => uriOf(r.root, r.file.path)))] });
  }

  changes.forEach((c, i) => (c.id = `CHG-${i + 1}`));
  if (changes.length > 0) {
    result.changeSet = {
      id: options.changeSetId ?? `CS-DISC-${options.now.replace(/\D/g, "").slice(0, 14)}`,
      project_id: projectId,
      base_version: fingerprintOf(model),
      changes,
      status: "proposed",
      created_by: options.createdBy ?? "archi:discover",
      created_at: options.now,
      evidence: { artifacts: [...bundle.artifacts.values()], fragments: [...bundle.fragments.values()], assertions: [...bundle.assertions.values()] },
    };
  }
  return result;
}

export function formatDiscovery(r: DiscoveryResult, out?: string): string {
  const lines: string[] = [];
  lines.push(`Quét ${r.counts.scanned} file (đưa vào ${r.counts.included}), tự loại ${r.counts.excluded} (thư mục build, nhị phân, quá lớn).`);
  if (r.blocked.length) {
    lines.push("", "Chặn vì nghi chứa bí mật (không đọc nội dung, không ghi vào bằng chứng):");
    for (const b of r.blocked) lines.push(`  ${b.path}: ${b.reason}`);
  }
  const cs = r.changeSet;
  if (cs) {
    lines.push("", `Đề xuất ${cs.changes.length} thay đổi (change set ${cs.id}, status proposed${out ? `, ghi vào ${out}` : ""}):`);
    for (const c of cs.changes) {
      const a = c.after as { name?: string; type?: string };
      lines.push(`  + ${c.target.type} ${c.target.id}${a.name ? ` "${a.name}"` : a.type ? ` (${a.type})` : ""}`);
    }
    const ev = cs.evidence!;
    lines.push(`  Bằng chứng: ${ev.artifacts.length} artifact, ${ev.fragments.length} fragment, ${ev.assertions.length} assertion.`);
    const pending = ev.assertions.filter((a) => a.assessment !== "fact" || a.status === "needs_clarification").length;
    if (pending) lines.push(`  ${pending} assertion là suy luận/giả định hoặc cần làm rõ; SA xác nhận trước khi duyệt.`);
  } else {
    lines.push("", "Không có đề xuất mới cho model.");
  }
  if (r.existing.length) {
    lines.push("", "Đã có trong model (không đề xuất lại):");
    for (const e of r.existing) lines.push(`  = ${e.target.type} ${e.target.id} "${e.name}" (${e.path})`);
  }
  if (r.observations.length) {
    lines.push("", "Ghi nhận, chưa đưa vào model (chỉ là assertion):");
    for (const o of r.observations) lines.push(`  ? ${o.predicate} ${o.value} (${o.paths.join(", ")})`);
  }
  if (r.unanalysed.length) {
    lines.push("", "Chưa phân tích tự động:");
    for (const u of r.unanalysed) lines.push(`  ${u.path} [${u.category}]`);
  }
  return lines.join("\n");
}

/** YAML text of a proposed change set, ready for `archi change validate|apply`. */
export function changeSetYaml(cs: ChangeSet): string {
  return `# Sinh bởi archi discover; SA xem lại trước khi duyệt.\n${stringify(cs, { lineWidth: 0, aliasDuplicateObjects: false })}`;
}
