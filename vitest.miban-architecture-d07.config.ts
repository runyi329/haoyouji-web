import { defineConfig } from "vitest/config";
import fs from "node:fs";
import path from "node:path";
const root = import.meta.dirname;
const staged = "/home/ubuntu/miban-platform-architecture-implementation-20261128/d07-staged";
const integrationFiles = ["server/_core/sdk.ts", "server/_core/context.ts", "server/_core/cookies.ts", "server/_core/trpc.ts"];
export default defineConfig({
  root,
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  plugins: [{
    name: "d07-isolated-patch-fixture", enforce: "pre",
    load(id) {
      const relative = path.relative(root, id.split("?")[0]);
      if (integrationFiles.includes(relative)) return fs.readFileSync(path.join(staged, relative), "utf8");
    },
  }],
  test: { environment: "node", include: ["server/miban-architecture-d07*.test.ts"], minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
