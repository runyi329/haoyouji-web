import { defineConfig } from "vitest/config";
import path from "node:path";
import { mibanD39PatchedSource } from "./server/miban-architecture-d39-test-patch-loader";
const root = import.meta.dirname;
export default defineConfig({
  root, resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  plugins: [{ name: "d39-in-memory-existing-cart-patch", enforce: "pre",
    async resolveId(id, importer) {
      if (id === "d39-patched-cart") return path.join(root, "client/src/pages/miban/miban-architecture-d39-patched-cart.tsx");
      if (id === "d39-patched-image") return path.join(root, "client/src/components/miban-architecture-d39-patched-image.tsx");
      if (id.startsWith(".") && importer?.includes("miban-architecture-d39-patched-")) {
        const absoluteImporter = importer.startsWith(root) ? importer : path.join(root, importer.replace(/^\//, ""));
        return this.resolve(path.resolve(path.dirname(absoluteImporter), id), importer, { skipSelf: true });
      }
    },
    load(id) {
      if (id.endsWith("/miban-architecture-d39-patched-cart.tsx")) return mibanD39PatchedSource("client/src/pages/miban/LimitedProductCart.tsx", root);
      if (id.endsWith("/miban-architecture-d39-patched-image.tsx")) return mibanD39PatchedSource("client/src/components/OrderCardImageDownload.tsx", root);
    },
  }],
  esbuild: { jsx: "automatic" },
  test: { environment: "node", include: ["server/miban-architecture-d39*.test.ts", "client/src/pages/miban/miban-architecture-d39*.test.tsx"],
    setupFiles: ["client/src/pages/miban/miban-architecture-d39-dom-setup.ts"], minWorkers: 1, maxWorkers: 1, fileParallelism: false },
});
