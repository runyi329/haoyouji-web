import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", setupFiles: ["/home/ubuntu/miban-platform-phase1-validation-20261128/E-dom-setup.mts"], include: ["client/src/pages/miban/MibanArchitectureD16StockPanel.test.tsx"], pool: "forks", poolOptions: { forks: { singleFork: true } } },
});
