import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  root: path.resolve(import.meta.dirname, ".."),
  resolve: { alias: { "@shared": path.resolve(import.meta.dirname, "../shared") } },
  test: { include: ["server/miban-architecture-d28.test.ts"], environment: "node", pool: "forks", minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
