import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { TRPCError } from "@trpc/server";
import { router } from "./_core/trpc";
import { mibanProtectedProcedure } from "./miban-execution-identity";
import { d08CommandSchema } from "../shared/miban-architecture-d08";
import { createD08ReleaseService, type D08Connection } from "./miban-architecture-d08-service";
import { d08Hash, type D08Manifest } from "./miban-architecture-d08-inspector";
export async function loadD08RuntimeManifest(runtimeDirectory?: string): Promise<D08Manifest> {
  // Production artifacts are version-coupled to this bundle, never a mutable cwd.
  // An explicit directory retains the source/scripts contract for offline callers.
  const manifestPath = runtimeDirectory !== undefined
    ? join(runtimeDirectory, "scripts/miban-architecture-d08-manifest.json")
    : process.env.NODE_ENV === "production"
      ? new URL("./miban-architecture-d08-manifest.json", import.meta.url)
      : join(process.cwd(), "scripts/miban-architecture-d08-manifest.json");
  const manifest: D08Manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const { hash, ...body } = manifest;
  if (body.format !== 1 || hash !== d08Hash(body) || !Array.isArray(body.tables) || !body.tables.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "完整迁移清单缺失或摘要不符，写入口关闭" });
  return manifest;
}
export function createD08ReleaseRouter(deps: { connection?: () => Promise<D08Connection | null>; manifest?: () => Promise<D08Manifest> } = {}) {
  const connection = deps.connection ?? (async () => { if (process.env.NETWORK_FAIL_CLOSED || process.env.FAST_PREVIEW === "true" || process.env.PREVIEW_READONLY === "true" || process.env.DEV_BYPASS_AUTH === "true") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "只读预览不访问生产发布存储" }); const { getDbTransactionConnection } = await import("./db"); return getDbTransactionConnection(); });
  const service = async () => createD08ReleaseService({ connection, manifest: await (deps.manifest ?? loadD08RuntimeManifest)() });
  return router({
    status: mibanProtectedProcedure.query(async ({ ctx }) => (await service()).status({ id: ctx.user!.id })),
    inspect: mibanProtectedProcedure.query(async ({ ctx }) => (await service()).inspect({ id: ctx.user!.id })),
    command: mibanProtectedProcedure.input(d08CommandSchema).mutation(async ({ ctx, input }) => (await service()).command({ id: ctx.user!.id }, input)),
  });
}
