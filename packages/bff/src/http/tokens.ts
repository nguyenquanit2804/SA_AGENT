// Bearer tokens for the BFF. The file holds only sha256 hashes, never the tokens themselves:
// one `<actor-id> <sha256-hex>` pair per line; blank lines and `#` comments are ignored.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const LINE = /^([\w.@:/-]{1,128})\s+([0-9a-f]{64})$/i;

export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** A new random token (base64url, 32 bytes) and the line to put in the tokens file. */
export function newToken(actor: string): { token: string; line: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, line: `${actor} ${hashToken(token)}` };
}

/** Parses the tokens file text; throws on a malformed line or a hash given to two actors. */
export function parseTokens(text: string): Map<string, string> {
  const tokens = new Map<string, string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const m = LINE.exec(line);
    if (!m) throw new Error(`tokens dòng ${i + 1}: cần "<actor> <sha256-hex>"`);
    const hash = m[2]!.toLowerCase();
    if (tokens.has(hash) && tokens.get(hash) !== m[1]) throw new Error(`tokens dòng ${i + 1}: hash đã gán cho ${tokens.get(hash)}`);
    tokens.set(hash, m[1]!);
  });
  return tokens;
}

export function loadTokens(file: string | undefined): Map<string, string> | undefined {
  return file ? parseTokens(readFileSync(file, "utf8")) : undefined;
}
