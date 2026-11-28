import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root,
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", include: ["server/miban-architecture-d20*.test.ts"], minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
