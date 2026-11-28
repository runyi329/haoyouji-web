import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../../../..");
export default defineConfig({
  root,
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: { environment: "node", setupFiles: ["client/src/pages/miban/miban-architecture-d13-dom-setup.ts"], include: ["client/src/pages/miban/miban-architecture-d13-frontend.test.tsx"], pool: "forks", maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
