import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
export default defineConfig({
  root,
  resolve: { alias: { "@": path.resolve(root, "client/src"), "@shared": path.resolve(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", include: ["server/miban-architecture-d21.test.ts", "server/miban-architecture-d21-ui.test.tsx"], maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
