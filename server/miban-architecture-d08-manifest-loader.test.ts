import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { TRPCError } from "@trpc/server";
import ts from "typescript";

// Execute the exact production loader body with real filesystem I/O and a
// controlled module URL/cwd. Do not import the router, env, DB or app lifecycle.
const source = readFileSync(new URL("./miban-architecture-d08-router.ts", import.meta.url), "utf8");
const tree = ts.createSourceFile("miban-architecture-d08-router.ts", source, ts.ScriptTarget.Latest, true);
const loader = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "loadD08RuntimeManifest");
if (!loader || !ts.isFunctionDeclaration(loader)) throw new Error("D08_LOADER_SOURCE_UNAVAILABLE");
const loaderJs = ts.transpileModule(
  loader.getText(tree).replace(/^export\s+/, "").replace(/\bimport\.meta\.url\b/g, "moduleUrl"),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } },
).outputText;
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function manifest(marker: string) {
  const body = { format: 1, tables: [{ name: marker, columns: [], indexes: [], engine: "InnoDB", source: "offline-fixture", ddl: null }], sourceHashes: {}, unresolved: [] };
  return { ...body, hash: hash(body) };
}
function loadFrom(moduleDirectory: string, cwd: string, nodeEnv = "production"): (directory?: string) => Promise<any> {
  const scope: any = {
    readFile, join, URL, TRPCError, d08Hash: hash,
    moduleUrl: pathToFileURL(join(moduleDirectory, "index.js")).href,
    process: { env: { NODE_ENV: nodeEnv }, cwd: () => cwd },
  };
  runInNewContext(`${loaderJs}\nglobalThis.load = loadD08RuntimeManifest;`, scope, { timeout: 2000 });
  return scope.load;
}
const filename = "miban-architecture-d08-manifest.json";
let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "d08-loader-")); });
afterEach(async () => { if (root) await rm(root, { recursive: true, force: true }); });
async function put(directory: string, value: unknown) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, filename), JSON.stringify(value));
}

describe("D08 runtime manifest artifact path and fail-closed loading (offline)", () => {
  it("production uses the current bundle directory, independent of cwd and another release", async () => {
    const a = join(root, "release-a"), b = join(root, "release-b"), cwd = join(root, "application");
    await put(a, manifest("release_a"));
    await put(b, manifest("release_b"));
    await put(join(cwd, "scripts"), manifest("stale_cwd"));
    expect((await loadFrom(a, cwd)()).tables[0].name).toBe("release_a");
    expect((await loadFrom(b, cwd)()).tables[0].name).toBe("release_b");
    expect((await loadFrom(a, b)()).tables[0].name).toBe("release_a");
  });

  it("an explicit runtimeDirectory retains its scripts path even in production", async () => {
    const bundle = join(root, "release"), explicit = join(root, "explicit");
    await put(bundle, manifest("bundle"));
    await put(join(explicit, "scripts"), manifest("explicit"));
    expect((await loadFrom(bundle, root)(explicit)).tables[0].name).toBe("explicit");
  });

  it("non-production source defaults to cwd/scripts", async () => {
    await put(root, manifest("not_source_default"));
    await put(join(root, "scripts"), manifest("source_cwd"));
    expect((await loadFrom(root, root, "test")()).tables[0].name).toBe("source_cwd");
  });

  it("a missing production artifact rejects instead of falling back to a valid cwd manifest", async () => {
    await put(join(root, "scripts"), manifest("stale_but_valid"));
    await expect(loadFrom(join(root, "missing-release"), root)()).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("a missing explicit artifact rejects instead of falling back to the bundle", async () => {
    await put(root, manifest("valid_bundle"));
    await expect(loadFrom(root, root)(join(root, "missing-explicit"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each(["bad_hash", "wrong_format", "empty_tables"])("rejects %s without a cwd fallback", async mode => {
    const bundle = join(root, "release");
    const invalid: any = manifest("invalid");
    if (mode === "bad_hash") invalid.hash = "0".repeat(64);
    else {
      if (mode === "wrong_format") invalid.format = 2;
      else invalid.tables = [];
      const { hash: ignored, ...body } = invalid;
      invalid.hash = hash(body);
    }
    await put(bundle, invalid);
    await put(join(root, "scripts"), manifest("valid_fallback_forbidden"));
    await expect(loadFrom(bundle, root)()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("rejects malformed JSON without a cwd fallback", async () => {
    const bundle = join(root, "release");
    await mkdir(bundle, { recursive: true });
    await writeFile(join(bundle, filename), "{malformed");
    await put(join(root, "scripts"), manifest("valid_fallback_forbidden"));
    await expect(loadFrom(bundle, root)()).rejects.toThrow();
  });
});
