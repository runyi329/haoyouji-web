import { TRPCError } from "@trpc/server";

export function assertRootWriteEnvironment(env: Record<string, string | undefined> = process.env): void {
  if (env.NETWORK_FAIL_CLOSED === "1" || env.FAST_PREVIEW === "true" || env.PREVIEW_READONLY === "true" || env.DEV_BYPASS_AUTH === "true")
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "隔离或只读预览禁止业务写入；未访问生产存储" });
}
