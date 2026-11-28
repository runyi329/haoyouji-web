import { z } from "zod";
export const d03CommandResultSchema = z.object({ requestId: z.string().uuid(), originalInput: z.unknown() }).strict();
export const d03StatementResultSchema = z.object({ requestId: z.string().uuid(), supplierId: z.number().int().positive(), operation: z.enum(["generate", "revise", "command"]), originalInput: z.unknown() }).strict();
export function d03Unconfirmed(requestId: string) {
  return { requestId, status: "unconfirmed" as const, retryAllowed: false as const, message: "未取得原UUID确认记录；不代表确定失败。保留原参数，核对真实流水、库存版本与审计，勿换号重做" };
}
export function d03Confirmed(requestId: string, response: unknown) {
  return { requestId, status: "confirmed" as const, response };
}
