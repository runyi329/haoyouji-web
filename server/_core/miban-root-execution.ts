import { TRPCError } from "@trpc/server";
import { d07RequireRequestSession, d07ValidateSessionInExecutor } from "../miban-architecture-d07-sessions";
import { getDbTransactionConnection } from "../db";
import { assertD08RequestTablesReady } from "../miban-architecture-d08-runtime";
import { assertMibanExecutionIdentity } from "../miban-execution-identity";

import { assertRootWriteEnvironment } from "./miban-root-write-environment";
export { assertRootWriteEnvironment } from "./miban-root-write-environment";

/** Default D03 factory: every preflight/replay/attempt uses the SAME exclusive
 * executor and the genuine request device/version before any other SQL. It never
 * creates a second authorization connection inside the physical transaction. */
export function rootPaymentConnectionFactory(ctx: { req: object; user: { id: number } | null; realUser?: { id: number } | null; isViewingAs?: boolean }) {
  assertMibanExecutionIdentity(ctx);
  assertRootWriteEnvironment();
  const session = d07RequireRequestSession(ctx.req);
  if (!ctx.user || session.userId !== String(ctx.user.id) || session.mode !== "native")
    throw new TRPCError({ code: "FORBIDDEN", message: "必须使用当前本人设备会话" });
  return async () => {
    assertRootWriteEnvironment();
    const conn = await getDbTransactionConnection();
    if (!conn) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "本人付款连接不可用" });
    let started = false, verified = false;
    return {
      async beginTransaction() { await conn.beginTransaction(); started = true; verified = false; },
      async execute(statement: string, values: any[] = []) {
        if (started && !verified) {
          await d07ValidateSessionInExecutor(conn as any, session, Date.now(), true);
          verified = true;
        }
        // D03's legacy default preparation is adapted to D08 request identity.
        // No CREATE/ALTER executes here; migration remains explicit and offline.
        const create = statement.match(/^\s*CREATE TABLE(?: IF NOT EXISTS)?\s+`?(miban_d03_[a-z_]+)/i);
        if (create) { await assertD08RequestTablesReady(conn as any, [create[1]]); return [{ affectedRows: 0 }, []]; }
        if (/^\s*(CREATE|ALTER|DROP|TRUNCATE)\b/i.test(statement))
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "请求连接禁止DDL，需显式授权迁移" });
        return conn.execute(statement, values);
      },
      async commit() { await conn.commit(); started = false; },
      async rollback() { await conn.rollback(); started = false; },
      async release() { if ("release" in conn && typeof conn.release === "function") await conn.release(); else await conn.end(); },
    };
  };
}
export async function assertRootPaymentSessionInTransaction(db: { execute(statement: string, values?: any[]): Promise<any> }, ctx: { req: object; user: { id: number } | null }) {
  const session = d07RequireRequestSession(ctx.req);
  if (!ctx.user || session.userId !== String(ctx.user.id) || session.mode !== "native")
    throw new TRPCError({ code: "FORBIDDEN", message: "必须使用当前本人设备会话" });
  await d07ValidateSessionInExecutor(db, session, Date.now(), true);
}
