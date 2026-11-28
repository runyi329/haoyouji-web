import { defineConfig } from "vitest/config";
import { createRequire } from "node:module";
import path from "node:path";
const { d24Transform } = createRequire(import.meta.url)("./server/miban-architecture-d24-integration.cjs");
export default defineConfig({
  plugins: [{ name: "d24-pending-integration-only", enforce: "pre", transform(code, id) {
    const clean = id.split("?")[0];
    if (["/server/miban-settlement.ts", "/server/miban-settlement-statements.ts", "/shared/miban-settlement.ts"].some(p => clean.endsWith(p))) return { code: d24Transform(clean, code), map: null };
  } }],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  test: { environment: "node", include: ["server/miban-architecture-d24.test.ts"], maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
