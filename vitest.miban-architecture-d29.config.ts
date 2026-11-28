import { defineConfig } from "vitest/config";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
const root = import.meta.dirname;
const staged = "/home/ubuntu/miban-platform-architecture-implementation-20261128/d29-staged";
/** Isolated acceptance of the exact patch content. No production file is changed and no
 * authorization/business function is mocked. Unified integrated execution is still required. */
export default defineConfig({
  root,
  plugins: [{ name: "d29-contextual-patch-only", enforce: "pre", load(id) {
    const relative = path.relative(root, id.split("?")[0]);
    if (relative.startsWith("..")) return;
    const file = path.join(staged, relative);
    if (existsSync(file) && /\.[jt]sx?$/.test(file)) return readFileSync(file, "utf8");
  } }],
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: { environment: "node", include: ["server/miban-architecture-d29*.test.ts"], maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
