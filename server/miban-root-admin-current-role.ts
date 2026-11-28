import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";

/** Borrow the authorization/work transaction; never trust or replace a ctx role.
 * Retain the current actor's shared row lock until that transaction completes. */
export async function assertMibanRootAdminCurrentRole(
  transaction: { execute(sql: string, values?: unknown[]): Promise<unknown> },
  actorId: number,
): Promise<void> {
  const current = await readCurrentMibanActor(transaction, { id: actorId });
  if (current.role !== "super_admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "仅当前系统管理员可执行米伴管理操作",
    });
  }
}
