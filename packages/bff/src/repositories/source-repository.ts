// Source trees for discovery: any local folder, or a GitHub/GitLab repository cloned shallowly into
// a temporary directory that is removed after the scan. Setting ARCHI_SOURCE_ROOTS restricts local
// folders to those roots (realpath check, so ".." and symlinks cannot escape them).
import { existsSync, mkdtempSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { scanSources, type ScanResult } from "@sa-agent/engine";
import { BadRequestError, ForbiddenError, NotFoundError } from "../domain/errors.js";
import { ExecGitClient, isRepoUrl, parseRepoUrl, type GitClient } from "./git-client.js";

export interface SourceRepository {
  /** Scans one source: a folder path (absolute, or relative to cwd / an allowed root) or a repo URL. */
  scan(source: string): Promise<ScanResult>;
}

export type SourceOptions = {
  /** When non-empty, local folders must lie under one of these. Repo URLs are not affected. */
  roots?: string[];
  /** Names scanned folders in artifact URIs (as `archi discover` run from there would). */
  cwd?: string;
  git?: GitClient;
  /** Parent of temporary clones; defaults to the OS temp directory. */
  cloneDir?: string;
};

export class FsSourceRepository implements SourceRepository {
  private readonly roots: string[];
  private readonly cwd: string;
  private readonly git: GitClient;
  private readonly cloneDir: string;

  constructor(options: SourceOptions = {}) {
    this.roots = (options.roots ?? []).filter((r) => existsSync(r)).map((r) => realpathSync(r));
    this.cwd = options.cwd ?? process.cwd();
    this.git = options.git ?? new ExecGitClient();
    this.cloneDir = options.cloneDir ?? tmpdir();
  }

  async scan(source: string): Promise<ScanResult> {
    if (typeof source !== "string" || source.trim() === "" || source.includes("\0")) throw new BadRequestError("Nguồn trống hoặc không hợp lệ");
    const input = source.trim();
    if (isRepoUrl(input)) return this.scanRepo(input);
    const dir = this.resolve(input);
    return { ...scanSources(dir), root: this.label(dir) };
  }

  private async scanRepo(url: string): Promise<ScanResult> {
    const repo = parseRepoUrl(url);
    const work = mkdtempSync(join(this.cloneDir, "archi-clone-"));
    try {
      const dest = join(work, "repo");
      await this.git.clone(repo, dest);
      return { ...scanSources(dest), root: repo.label };
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  private resolve(path: string): string {
    const bases = this.roots.length > 0 ? this.roots : [this.cwd];
    const candidates = isAbsolute(path) ? [path] : bases.map((r) => resolve(r, path));
    const found = candidates.find((c) => existsSync(c));
    if (!found) throw new NotFoundError(`Không thấy thư mục nguồn "${path}"`);
    // realpath resolves symlinks and "..", so the containment check sees the real target.
    const real = realpathSync(found);
    if (this.roots.length > 0 && !this.roots.some((r) => inside(r, real))) throw new ForbiddenError(`"${path}" nằm ngoài các thư mục nguồn cho phép (ARCHI_SOURCE_ROOTS)`);
    if (!statSync(real).isDirectory()) throw new BadRequestError(`"${path}" không phải thư mục`);
    return real;
  }

  /** Server-independent name for URIs: relative to cwd when below it, else to its root, else the folder name. */
  private label(dir: string): string {
    if (inside(this.cwd, dir) && relative(this.cwd, dir)) return relative(this.cwd, dir).replace(/\\/g, "/");
    const root = this.roots.find((r) => inside(r, dir));
    return root ? relative(resolve(root, ".."), dir).replace(/\\/g, "/") : basename(dir);
  }
}

function inside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}
