import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root,
  resolve: { alias: [
    { find: /^\.\/_core\/env$/, replacement: path.resolve(root, "server/miban-architecture-d27-isolated-env.ts") },
    { find: "@", replacement: path.resolve(root, "client/src") },
    { find: "@shared", replacement: path.resolve(root, "shared") },
  ] },
  test: { environment: "node", include: ["server/miban-architecture-d27-*.test.ts"], maxWorkers: 1, minWorkers: 1, pool: "forks" },
});
