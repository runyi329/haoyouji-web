import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
export default defineConfig({
  root,
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: { environment: "node", setupFiles: ["server/miban-architecture-d17-dom-setup.ts"], include: ["server/miban-architecture-d17.test.ts", "client/src/pages/miban/miban-architecture-d17.test.tsx"], pool: "forks", minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
