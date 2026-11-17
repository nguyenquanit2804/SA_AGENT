// Source scan for discovery (EVIDENCE-SPECIFICATION.md §2): walks a source tree, drops build
// output, binaries and oversized files, classifies what is left and blocks anything that looks
// like a key or password before its content is kept. Ported from step 0 of the SA Workbench
// prototype. Only reads; the extraction that turns files into proposals is in propose.ts.
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SOURCE_CATEGORIES = ["doc", "api", "code", "infra", "db", "model", "config", "test", "other", "secret"] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

/** Categories read into the scan by default; test, other and secret are listed but not used. */
export const DEFAULT_INCLUDED: readonly SourceCategory[] = ["doc", "api", "code", "infra", "db", "model", "config"];

export const DEFAULT_EXCLUDES = [
  "node_modules/", ".git/", "dist/", "build/", "target/", "out/", "vendor/", ".idea/", ".vscode/",
  "bin/", "obj/", "coverage/", "__pycache__/", ".next/", ".gradle/", ".venv/",
];

const BINARY = /\.(png|jpe?g|gif|bmp|ico|webp|mp4|mov|avi|mp3|wav|zip|tar|gz|tgz|7z|rar|jar|war|ear|class|exe|dll|so|dylib|o|a|bin|woff2?|ttf|eot|otf|lock|psd|iso|dmg)$/i;
/** Office and PDF documents: listed, never read as text. */
const DOC_BINARY = /\.(docx?|pdf|pptx?|xlsx?)$/i;
export const SECRET_RE =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----|AKIA[0-9A-Z]{16}|(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["']?[^\s"'$<{%]{6,}/i;
export const MANIFEST = /^(package\.json|pom\.xml|build\.gradle(\.kts)?|go\.mod|requirements\.txt|pyproject\.toml|.*\.csproj|gemfile|composer\.json)$/i;

export type ScannedFile = {
  /** Path relative to the scan root, `/`-separated. */
  path: string;
  size: number;
  category: SourceCategory;
  included: boolean;
  /** Why the file was blocked; a blocked file keeps no content. */
  blocked?: string;
  sha256?: string;
  /** Text content, kept only for included files that discovery can read. */
  text?: string;
};

export type ScanResult = {
  /** The root as the caller named it; becomes the prefix of artifact URIs. */
  root: string;
  files: ScannedFile[];
  skipped: { excluded: number; binary: number; large: number };
  truncated?: number;
};

export type ScanOptions = {
  excludes?: string[];
  include?: readonly SourceCategory[];
  maxFileBytes?: number;
  maxFiles?: number;
};

const TEXT_LIMIT = 512_000;

function isExcluded(path: string, excludes: string[]): boolean {
  const q = "/" + path;
  return excludes.some((x) =>
    x.endsWith("/") ? q.includes("/" + x) : x.startsWith("*.") ? path.toLowerCase().endsWith(x.slice(1).toLowerCase()) : x !== "" && q.includes(x),
  );
}

export function classify(path: string, head: string): SourceCategory {
  const n = path.split("/").pop()!.toLowerCase();
  const lp = path.toLowerCase();
  if (/^\.env(\.|$)|\.(pem|key|p12|pfx|jks|keystore)$|^id_(rsa|ed25519|ecdsa)$|^credentials(\.|$)/.test(n)) return "secret";
  if ((/(^|\/)(model|requirements|decisions)\//.test(lp) && /\.(ya?ml|md)$/.test(n)) || /^adr-.*\.md$/.test(n)) return "model";
  if (
    /\.(proto|wsdl|graphql|gql|avsc|raml)$/.test(n) ||
    /(openapi|swagger|asyncapi)/.test(n) ||
    (/\.(ya?ml|json)$/.test(n) && /^\s*["']?(openapi|swagger|asyncapi)["']?\s*:/m.test(head))
  )
    return "api";
  if (/\.(docx?|pdf|pptx?|xlsx?|md|adoc|rst|txt)$/.test(n) && !MANIFEST.test(n)) return "doc";
  if (/(^|\/)(tests?|__tests__|spec|e2e)\//.test(lp) || /\.(test|spec)\.\w+$/.test(n) || /tests?\.(java|kt|go|py|cs)$/.test(n)) return "test";
  if (
    n === "dockerfile" ||
    /^docker-compose/.test(n) ||
    /\.tf$/.test(n) ||
    n === "jenkinsfile" ||
    n === ".gitlab-ci.yml" ||
    n === "chart.yaml" ||
    (/(^|\/)(helm|k8s|kubernetes|deploy|manifests|charts|\.github\/workflows)\//.test(lp) && /\.ya?ml$/.test(n)) ||
    (/\.ya?ml$/.test(n) && /^apiVersion:/m.test(head) && /^kind:/m.test(head))
  )
    return "infra";
  if (/\.(sql|prisma)$/.test(n) || /(^|\/)(migrations?|flyway|liquibase)\//.test(lp)) return "db";
  if (/\.(java|kt|kts|scala|ts|tsx|js|jsx|mjs|cjs|py|go|cs|rb|php|swift|dart|vue|c|cpp|h|rs)$/.test(n)) return "code";
  if (MANIFEST.test(n) || /\.(ya?ml|json|xml|properties|toml|ini|conf|gradle|env\.example)$/.test(n)) return "config";
  return "other";
}

function walk(root: string, rel: string, excludes: string[], out: { path: string; size: number }[], skipped: ScanResult["skipped"]): void {
  for (const name of readdirSync(join(root, rel)).sort()) {
    const path = rel ? `${rel}/${name}` : name;
    const st = lstatSync(join(root, path));
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      if (isExcluded(path + "/", excludes)) skipped.excluded++;
      else walk(root, path, excludes, out, skipped);
    } else if (st.isFile()) {
      out.push({ path, size: st.size });
    }
  }
}

/** Scans one source tree. Deterministic: files are visited in sorted order. */
export function scanSources(root: string, options: ScanOptions = {}): ScanResult {
  const excludes = options.excludes ?? DEFAULT_EXCLUDES;
  const include = new Set(options.include ?? DEFAULT_INCLUDED);
  const maxBytes = options.maxFileBytes ?? 2_000_000;
  const skipped = { excluded: 0, binary: 0, large: 0 };
  const listed: { path: string; size: number }[] = [];
  walk(root, "", excludes, listed, skipped);

  let keep = listed.filter((f) => {
    if (isExcluded(f.path, excludes)) return skipped.excluded++, false;
    if (BINARY.test(f.path)) return skipped.binary++, false;
    if (!DOC_BINARY.test(f.path) && f.size > maxBytes) return skipped.large++, false;
    return true;
  });
  const result: ScanResult = { root, files: [], skipped };
  const maxFiles = options.maxFiles ?? 20_000;
  if (keep.length > maxFiles) {
    result.truncated = keep.length;
    keep = keep.slice(0, maxFiles);
  }

  for (const f of keep) {
    const readable = !DOC_BINARY.test(f.path) && f.size <= TEXT_LIMIT;
    const bytes = readable ? readFileSync(join(root, f.path)) : undefined;
    const text = bytes?.toString("utf8") ?? "";
    const category = classify(f.path, text.slice(0, 65_536));
    const file: ScannedFile = { path: f.path, size: f.size, category, included: include.has(category) };
    if (category === "secret") file.blocked = "Tệp khoá hoặc biến môi trường";
    else if (SECRET_RE.test(text)) file.blocked = "Nội dung giống mật khẩu / khoá";
    if (file.blocked) file.included = false;
    else if (bytes) {
      file.sha256 = createHash("sha256").update(bytes).digest("hex");
      if (file.included) file.text = text;
    }
    result.files.push(file);
  }
  return result;
}
