import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname);
const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D15-integration.patch";
/** Isolated prospective integration only. Existing workspace files remain read-only. */
function patchedSources() {
  const sections = readFileSync(patchPath, "utf8").split(/(?=^--- a\/)/m);
  const sources = new Map<string, string>();
  for (const section of sections) {
    const name = /^--- a\/(.+)$/m.exec(section)?.[1]; if (!name) continue;
    const file = path.join(root, name); const original = readFileSync(file, "utf8").split("\n");
    const result: string[] = []; let cursor = 0; let active = false;
    for (const line of section.split("\n")) {
      const header = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(line);
      if (header) { const start = Number(header[1]) - 1; result.push(...original.slice(cursor, start)); cursor = start; active = true; continue; }
      if (!active || !line) continue;
      if (line[0] === " " || line[0] === "-") { if (original[cursor] !== line.slice(1)) throw new Error(`D15 patch context mismatch ${name}:${cursor + 1}`); cursor++; }
      if (line[0] === " " || line[0] === "+") result.push(line.slice(1));
    }
    result.push(...original.slice(cursor)); sources.set(file, result.join("\n"));
  }
  return sources;
}
const sources = patchedSources();
export default defineConfig({
  root,
  plugins: [{ name: "d15-in-memory-accurate-integration-patch", enforce: "pre", load(id) { return sources.get(id.split("?")[0]); } }],
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: { environment: "node", include: ["server/miban-architecture-d15.test.ts"], maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
