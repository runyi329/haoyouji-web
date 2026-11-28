import { d07RecheckActorSession } from "./miban-architecture-d07-sessions";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, publicProcedure } from "./_core/trpc";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";

/** Older isolated callers may omit the two viewAs fields; an explicitly different
 * real actor is never allowed to inherit the target user's permissions. */
type MibanExecutionContext = {
  user: { id: number } | null;
  realUser?: { id: number } | null;
  isViewingAs?: boolean;
};

export function assertMibanExecutionIdentity(ctx: MibanExecutionContext): void {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录本人账户" });
  }
  if (ctx.isViewingAs || (ctx.realUser != null && ctx.realUser.id !== ctx.user.id)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "米伴私有资料与交易操作不支持身份代入，请切回本人账户",
    });
  }
}

/** Call within the actual authorization transaction, BEFORE supplier/order locks.
 * A locking current read cannot inherit a stale ctx role or an older RR snapshot.
 * This helper never owns another connection/transaction or modifies the actor. */
export async function readCurrentMibanActor(
  db: { execute(sql: string, values?: unknown[]): Promise<unknown> },
  actor: { id: number },
): Promise<{ id: number; role: string }> {
  if (!Number.isSafeInteger(actor.id) || actor.id <= 0) {
    throw new TRPCError({ code: "FORBIDDEN", message: "本人账户权限不可用" });
  }
  await d07RecheckActorSession(db, actor); // same executor, BEFORE any supplier/order locks
  const [rows] = await db.execute(
    "SELECT id,role FROM users WHERE id=? LIMIT 1 FOR SHARE",
    [actor.id],
  ) as [{ id: number; role: string }[], unknown];
  const current = rows[0];
  if (!current || Number(current.id) !== actor.id) {
    throw new TRPCError({ code: "FORBIDDEN", message: "本人账户权限不可用" });
  }
  return { id: actor.id, role: String(current.role) };
}

/** Put the identity-only guard BEFORE protectedProcedure's login-block DB read.
 * concat retains every original authentication middleware, rather than replacing
 * it or substituting realUser into a target super_admin. Public seller reads do
 * not use this builder. No role decisions or SQL happen in this helper. */
export const mibanProtectedProcedure = publicProcedure
  .use(({ ctx, next }) => {
    assertMibanExecutionIdentity(ctx);
    return next({ ctx });
  })
  // D09 is selection-only: original identity and authentication checks are retained.
  .concat(mibanD09ScopeProcedure)
  .concat(protectedProcedure);
