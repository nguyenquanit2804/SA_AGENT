// Static files for the SA Workbench UI (packages/web/dist), served from the same origin as /api.
// Read-only, GET/HEAD only, confined to one directory.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve } from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

// Mermaid loads from jsDelivr, fonts from Google; everything else is same-origin.
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

export type StaticFile = { status: number; headers: Record<string, string>; body: Buffer };

export class StaticFiles {
  private readonly root: string;

  constructor(dir: string) {
    this.root = realpathSync(resolve(dir));
  }

  static ifExists(dir: string | undefined): StaticFiles | undefined {
    return dir && existsSync(join(dir, "index.html")) ? new StaticFiles(dir) : undefined;
  }

  /** Returns undefined when the path is not a file under the root (the caller answers 404). */
  get(pathname: string): StaticFile | undefined {
    let rel: string;
    try {
      rel = decodeURIComponent(pathname);
    } catch {
      return undefined;
    }
    if (rel.includes("\0")) return undefined;
    if (rel === "/" || rel === "") rel = "/index.html";
    const target = resolve(this.root, "." + rel);
    if (!this.inside(target) || !existsSync(target)) return undefined;
    const real = realpathSync(target);
    if (!this.inside(real) || !statSync(real).isFile()) return undefined;

    const type = TYPES[extname(real).toLowerCase()];
    if (!type) return undefined;
    const headers: Record<string, string> = {
      "Content-Type": type,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    };
    if (type.startsWith("text/html")) {
      headers["Content-Security-Policy"] = CSP;
      headers["Referrer-Policy"] = "no-referrer";
    }
    return { status: 200, headers, body: readFileSync(real) };
  }

  private inside(p: string): boolean {
    const r = relative(this.root, p);
    return r === "" || (!r.startsWith("..") && !isAbsolute(r));
  }
}
