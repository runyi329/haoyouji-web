import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const patch = readFileSync("/home/ubuntu/miban-platform-architecture-implementation-20261128/D31-integration.patch", "utf8");
/** Test the EXACT integration patch in Vite's memory, never install it in shared source. */
function patchedSource(source: string, name: string): string | undefined {
  const markers: Record<string, string> = {
    "server/miban-aftersale-items.ts": "const logistics=createMibanD31AftersaleLogisticsReader",
    "server/miban-fulfillment.ts": "import { mibanD31SingleWaybillError }",
    "client/src/pages/miban/FulfillmentPanel.tsx": "import { MIBAN_D31_SINGLE_PACKAGE_NOTICE }",
    "client/src/pages/miban/fulfillmentModel.ts": "import { mibanD31SingleWaybillError }",
    "client/src/pages/miban/MibanAftersalePanel.tsx": "import { MibanD31AftersaleLogistics }",
  };
  if (markers[name] && source.includes(markers[name])) return undefined;
  const section = patch.split(/^--- a\//m).slice(1).find(part => part.startsWith(name + "\n"));
  if (!section) return undefined;
  const original = source.split("\n");
  const output: string[] = [];
  const lines = section.split("\n");
  let cursor = 0;
  for (let i = 0; i < lines.length; i++) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(lines[i]);
    if (!hunk) continue;
    const start = Number(hunk[1]) - 1;
    output.push(...original.slice(cursor, start)); cursor = start;
    for (i++; i < lines.length && !lines[i].startsWith("@@"); i++) {
      const line = lines[i];
      if (!line) continue;
      if (line[0] === " " || line[0] === "-") {
        if (original[cursor] !== line.slice(1)) throw new Error(`D31 patch context drift: ${name}:${cursor + 1}`);
        if (line[0] === " ") output.push(original[cursor]);
        cursor++;
      } else if (line[0] === "+") output.push(line.slice(1));
    }
    i--;
  }
  output.push(...original.slice(cursor));
  return output.join("\n");
}
export default defineConfig({
  root,
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  plugins: [{ name: "d31-exact-unified-patch-in-memory-only", enforce: "pre", transform(code, id) {
    const name = path.relative(root, id.split("?")[0]);
    const patched = patchedSource(code, name);
    return patched === undefined ? undefined : { code: patched, map: null };
  } }],
  test: {
    environment: "node",
    setupFiles: ["client/src/pages/miban/miban-architecture-d31-dom-setup.ts"],
    include: ["server/miban-architecture-d31.test.ts", "client/src/pages/miban/miban-architecture-d31.test.tsx"],
    minWorkers: 1, maxWorkers: 1, fileParallelism: false,
  },
});
