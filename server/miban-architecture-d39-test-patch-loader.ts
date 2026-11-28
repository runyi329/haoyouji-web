import { readFileSync } from "node:fs";
import path from "node:path";

/** Isolated integration test only. Existing repository files remain byte-for-byte untouched.
 * Apply exact unified diff hunks to memory, then let Vite transform the real production component. */
export function mibanD39PatchedSource(relative: string, root: string): string {
  const original = readFileSync(path.join(root, relative), "utf8");
  const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D39-integration.patch", "utf8");
  const header = `--- a/${relative}\n+++ b/${relative}\n`;
  const start = patch.indexOf(header);
  if (start < 0) throw new Error(`D39 integration patch lacks ${relative}`);
  const next = patch.indexOf("\n--- a/", start + header.length);
  const section = patch.slice(start + header.length, next < 0 ? undefined : next + 1);
  const hunks = section.split(/^@@.*@@.*\n/m).slice(1);
  let source = original;
  for (const hunk of hunks) {
    const lines = hunk.split("\n").filter(line => /^[ +\-]/.test(line));
    const before = lines.filter(line => line[0] !== "+").map(line => line.slice(1)).join("\n") + "\n";
    const after = lines.filter(line => line[0] !== "-").map(line => line.slice(1)).join("\n") + "\n";
    if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before)) throw new Error(`D39 patch hunk mismatch ${relative}: ${before.slice(0, 120)}`);
    source = source.replace(before, after);
  }
  return source;
}
