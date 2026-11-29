import { defineConfig } from "vitest/config";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../..");
// DOM regression needs jsdom. It can be supplied without altering the project lockfile:
// STOCK_BUY_EDIT_JSDOM_MODULE=/absolute/path/to/jsdom pnpm exec vitest run --config client/src/components/stock-entry-edit.vitest.config.ts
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
    include: [
      "client/src/components/StockTagBuyEditDialog.test.ts",
      "client/src/components/StockTagBuyEditDialog.dom.test.tsx",
      "client/src/components/stock-participation-entry-editor.test.ts",
    ],
    pool: "forks",
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
