import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  root: path.resolve(import.meta.dirname),
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  test: {
    environment: "node", include: ["server/_core/miban-root-*.test.ts", "server/miban-architecture-d43-startup.test.ts", "server/miban-architecture-d08.test.ts", "server/miban-architecture-d12-paid-orders.test.ts", "server/miban-architecture-d03-payment.test.ts"],
    maxWorkers: 1, minWorkers: 1, fileParallelism: false,
  },
});
