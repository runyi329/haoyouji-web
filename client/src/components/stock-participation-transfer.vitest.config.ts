import { defineConfig } from "vitest/config";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../..");
export default defineConfig({
  root,
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": path.join(root, "client/src"),
      "@shared": path.join(root, "shared"),
    },
  },
  test: {
    environment: "node",
    include: ["client/src/components/StockParticipationTransfer.test.tsx"],
    pool: "forks",
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
