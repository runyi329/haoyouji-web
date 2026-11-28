import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@shared": path.resolve(import.meta.dirname, "shared") } },
  test: { environment: "node", include: ["server/miban-architecture-d41*.test.ts"], maxWorkers: 1, minWorkers: 1, fileParallelism: false },
});
