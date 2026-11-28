import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", setupFiles: ["client/src/pages/miban/miban-architecture-d05-dom-setup.ts"], include: ["client/src/pages/miban/miban-architecture-d05-problems.frontend.test.tsx"], pool: "forks", poolOptions: { forks: { singleFork: true } }, maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
