import { TRPCError } from "@trpc/server";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { d02FundingPolicySchema, type D02FundingPolicy } from "../shared/miban-architecture-d02-policy";

export interface D02PolicyExecutor { execute(sql: string, values?: any[]): Promise<any> }
const denied = (message: string): never => { throw new TRPCError({ code: "FORBIDDEN", message }); };
/** Caller owns current editor/admin + supplier lock and the SAME transaction.
 * Runs before UUID replay too: a revoked responsible person may not be replay-authorized.
 * No connector, DDL, transaction owner, funds writes or new policy fact source. */
export async function assertD02FundingPolicyInTransaction(db: D02PolicyExecutor, supplierId: number, raw: unknown, nowMs: number): Promise<D02FundingPolicy> {
  const policy = d02FundingPolicySchema.parse(raw);
  if (!Number.isSafeInteger(nowMs) || policy.contractCheckedAtMs > nowMs) throw new TRPCError({ code: "BAD_REQUEST", message: "合同核对时间不能在未来" });
  const [suppliers] = await db.execute("SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!Array.isArray(suppliers) || String(suppliers[0]?.id) !== String(supplierId) || Number(suppliers[0]?.active) !== 1) denied("当前商家不可配置资金政策");
  const supplierActor = await readCurrentMibanActor(db, { id: Number(policy.supplierResponsibleId) });
  const [members] = await db.execute("SELECT supplier_id,user_id,active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, supplierActor.id]);
  if (!Array.isArray(members) || String(members[0]?.supplier_id) !== String(supplierId) || String(members[0]?.user_id) !== policy.supplierResponsibleId || Number(members[0]?.active) !== 1) denied("商家资金负责人必须是当前活动成员");
  const supervisor = await readCurrentMibanActor(db, { id: Number(policy.platformSupervisorId) });
  if (supervisor.role !== "super_admin") denied("平台督办人必须具备当前平台权限");
  // Text references attest operator-recorded evidence, not automated proof of contract authenticity.
  return policy;
}
