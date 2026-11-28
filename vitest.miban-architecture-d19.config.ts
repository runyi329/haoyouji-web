import { defineConfig } from "vitest/config";
import path from "node:path";
import { readFileSync } from "node:fs";

const root = import.meta.dirname;
const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D19-integration.patch";
/** Test-only: exercise the EXACT deliverable patch in memory while parallel-owned
 * existing repository files remain strictly read-only. No alias replaces any guard.
 * This does NOT mount the patch into the running application or prove MySQL behavior. */
function d19PatchedSource() {
  const lines = readFileSync(patchPath, "utf8").split("\n");
  const files = new Map<string, { before: string; after: string }[]>();
  let target = "";
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("+++ b/")) { target = lines[i].slice(6); files.set(target, []); }
    if (!lines[i].startsWith("@@ ")) continue;
    const before: string[] = []; const after: string[] = [];
    for (++i; i < lines.length && !lines[i].startsWith("@@ ") && !lines[i].startsWith("--- a/"); i++) {
      const line = lines[i];
      if (line.startsWith(" ") || line.startsWith("-")) before.push(line.slice(1));
      if (line.startsWith(" ") || line.startsWith("+")) after.push(line.slice(1));
    }
    i--;
    files.get(target)!.push({ before: before.join("\n"), after: after.join("\n") });
  }
  return {
    name: "d19-read-only-deliverable-patch", enforce: "pre" as const,
    load(id: string) {
      const relative = path.relative(root, id.split("?")[0]);
      const hunks = files.get(relative);
      if (!hunks) return null;
      let code = readFileSync(path.join(root, relative), "utf8");
      for (const hunk of hunks) {
        const first = code.indexOf(hunk.before);
        if (first < 0) {
          // Unified integrator may already have mounted this exact hunk on disk.
          const applied = code.indexOf(hunk.after);
          if (applied >= 0 && code.indexOf(hunk.after, applied + 1) < 0) continue;
          throw new Error(`D19 patch context missing: ${relative}`);
        }
        if (code.indexOf(hunk.before, first + 1) >= 0) throw new Error(`D19 patch context ambiguous: ${relative}`);
        code = code.slice(0, first) + hunk.after + code.slice(first + hunk.before.length);
      }
      return code;
    },
  };
}
export default defineConfig({
  root, plugins: [d19PatchedSource()],
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: { environment: "node", include: ["server/miban-architecture-d19*.test.ts"], minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
