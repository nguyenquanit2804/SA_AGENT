// Shallow clones of remote Git repositories for discovery. Runs git directly (no shell), only over
// https or ssh, never prompts, and refuses URLs carrying credentials so no secret reaches evidence,
// logs or error messages. Private repos rely on the machine's git credential helper or SSH keys.
import { execFile } from "node:child_process";
import { BadRequestError, NotFoundError, UnprocessableError } from "../domain/errors.js";

export type RepoRef = {
  /** URL handed to `git clone`. */
  cloneUrl: string;
  /** Credential-free name used as the prefix of artifact URIs, e.g. https://github.com/org/repo. */
  label: string;
  /** Branch or tag from a pasted .../tree/<ref> URL. */
  ref?: string;
};

export interface GitClient {
  /** Clones `repo` into the empty directory `dest`. */
  clone(repo: RepoRef, dest: string): Promise<void>;
}

const SCP = /^([\w.-]+)@([\w.-]+):(.+)$/;
const SEGMENT = /^[\w.~-]+$/;
const REF = /^[\w.\/-]+$/;

/** True when the input looks like a repository URL rather than a folder path. */
export function isRepoUrl(input: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(input) || SCP.test(input);
}

/** Parses GitHub/GitLab (or any https/ssh Git host) URLs, including browser .../tree/<ref> links. */
export function parseRepoUrl(input: string): RepoRef {
  const raw = input.trim();
  const scp = SCP.exec(raw);
  if (scp) {
    const [, user, host, path] = scp;
    const segs = repoPath(path!, raw);
    return { cloneUrl: `${user}@${host}:${segs.join("/")}.git`, label: `${host}/${segs.join("/")}` };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestError(`URL repo không hợp lệ: "${raw}"`);
  }
  if (url.protocol !== "https:" && url.protocol !== "ssh:") throw new BadRequestError(`Chỉ hỗ trợ repo qua https:// hoặc ssh:// (nhận "${url.protocol}")`);
  if (url.password || (url.protocol === "https:" && url.username)) {
    throw new BadRequestError("Không nhập token/mật khẩu trong URL; repo private dùng git credential helper hoặc SSH key trên máy chạy BFF");
  }
  if (url.search || url.hash) throw new BadRequestError("URL repo không được có query hoặc #fragment");
  let path = decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g, "");
  let ref: string | undefined;
  const tree = /^(.+?)\/(?:-\/)?tree\/(.+)$/.exec(path);
  if (tree) {
    [, path, ref] = tree as unknown as [string, string, string];
    if (!REF.test(ref) || ref.startsWith("-") || ref.includes("..")) throw new BadRequestError(`Nhánh/tag không hợp lệ: "${ref}"`);
  }
  const segs = repoPath(path, raw);
  const user = url.username ? `${url.username}@` : "";
  const base = `${url.protocol}//${user}${url.host}/${segs.join("/")}`;
  return {
    cloneUrl: url.protocol === "https:" ? `${base}.git` : base,
    label: `${url.protocol === "https:" ? "https://" : ""}${url.host}/${segs.join("/")}`,
    ...(ref ? { ref } : {}),
  };
}

function repoPath(path: string, raw: string): string[] {
  const segs = path.replace(/\.git$/, "").split("/").filter(Boolean);
  if (segs.length < 2 || !segs.every((s) => SEGMENT.test(s) && !s.startsWith("-") && s !== "." && s !== "..")) {
    throw new BadRequestError(`URL repo phải có dạng <host>/<nhóm>/<repo>: "${raw}"`);
  }
  return segs;
}

export class ExecGitClient implements GitClient {
  constructor(private readonly timeoutMs = 180_000) {}

  clone(repo: RepoRef, dest: string): Promise<void> {
    const args = [
      "-c", "protocol.allow=never",
      "-c", "protocol.https.allow=always",
      "-c", "protocol.ssh.allow=always",
      "-c", "core.symlinks=false",
      "-c", "core.longpaths=true",
      "clone", "--depth", "1", "--single-branch", "--no-tags",
      ...(repo.ref ? ["--branch", repo.ref] : []),
      "--", repo.cloneUrl, dest,
    ];
    const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? "ssh -o BatchMode=yes" };
    return new Promise((done, fail) => {
      execFile("git", args, { env, timeout: this.timeoutMs, windowsHide: true, maxBuffer: 1_000_000 }, (err, _stdout, stderr) => {
        if (!err) return done();
        if ((err as NodeJS.ErrnoException).code === "ENOENT") return fail(new UnprocessableError("Không tìm thấy git trên máy chạy BFF"));
        if (err.killed) return fail(new UnprocessableError(`Clone ${repo.label} quá ${Math.round(this.timeoutMs / 1000)} giây`));
        const reason = String(stderr).trim().split(/\r?\n/).filter(Boolean).pop()?.slice(0, 300) ?? "";
        fail(new NotFoundError(`Không clone được ${repo.label}${reason ? `: ${reason}` : ""}. Repo private cần đăng nhập git (credential helper / SSH key) trên máy chạy BFF.`));
      });
    });
  }
}
