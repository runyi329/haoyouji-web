import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { readMibanInventoryAccessInTransaction, ensureMibanInventoryInfrastructure, type MibanInventoryActor, type MibanInventoryDependencies, type MibanInventoryConnection } from "./miban-inventory";
import { updateMibanLimitedSkuStateInTransaction } from "./miban-inventory-safety";
import { readMibanStockVersionInTransaction, bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { inventoryScopeSchema, inventoryVersionSchema } from "../shared/miban-inventory";
import { d16CountInputSchema, d16PermitInputSchema, d16EpochSchema, type D16Catalog, type D16CommandResult, type D16CountInput, type D16PermitInput } from "../shared/miban-architecture-d16-stock-readiness";
import { MIBAN_D16_DDL } from "./miban-architecture-d16-schema";
import { d16Rows, d16Json, d16SpecificationHash, readMibanD16EvidenceInTransaction, readMibanD16ReadyInTransaction } from "./miban-architecture-d16-ready";
const conflict = (): never => { throw new TRPCError({ code: "CONFLICT", message: "盘点、库存或许可版本已变动，请刷新核对，保留原输入" }); };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function close(db: any) { if (db.release) await db.release(); else if (db.end) await db.end(); }
export function createMibanD16Service(dependencies: MibanInventoryDependencies = {}) {
  const factory = dependencies.transactionFactory ?? (getDbTransactionConnection as unknown as () => Promise<MibanInventoryConnection | null>);
  const now = () => d16EpochSchema.parse((dependencies.now ?? Date.now)());
  async function transaction<T>(work: (db: MibanInventoryConnection) => Promise<T>, readOnly = false): Promise<T> {
    const db = await factory(); if (!db) throw new Error("库存核对服务不可用，未执行操作");
    let begun = false; let committing = false; let rollbackAttempted = false;
    try { await db.beginTransaction(); begun = true; const result = await work(db); if (readOnly) { rollbackAttempted = true; await db.rollback(); } else { committing = true; await db.commit(); } return result; }
    catch (cause) { let unknown = false; if (begun && !rollbackAttempted) { try { await db.rollback(); } catch { unknown = true; } } else if (rollbackAttempted) unknown = true;
      if (committing || unknown) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "库存核对结果待核对，请保留原请求编号，不要换号重试", cause }); throw cause;
    } finally { await close(db); }
  }
  async function authorize(db: MibanInventoryConnection, actor: MibanInventoryActor, input: D16CountInput | D16PermitInput, platformOnly: boolean) {
    const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { adminOnly: platformOnly });
    const product = access.products.find(p => p.key === input.productKey); const sku = product?.skus.find(s => s.id === input.skuId && s.active === true);
    if (!product || !sku) throw new TRPCError({ code: "FORBIDDEN", message: "盘点规格不属于当前商家授权商品" });
    return { ...access, product, sku };
  }
  async function prepare(actor: MibanInventoryActor, input: D16CountInput | D16PermitInput, platformOnly: boolean) {
    // Confirm rollback and release of authorized SELECT preflight BEFORE all DDL.
    await transaction(db => authorize(db, actor, input, platformOnly), true);
    await ensureMibanInventoryInfrastructure(dependencies.infrastructureFactory);
    const db = await (dependencies.infrastructureFactory ?? getDbConnection)(); if (!db) throw new Error("库存核对基础设施不可用");
    try { for (const ddl of MIBAN_D16_DDL) await db.execute(ddl, []); } finally { await close(db); }
  }
  async function command(actor: MibanInventoryActor, input: D16CountInput | D16PermitInput, kind: "count" | "permit"): Promise<D16CommandResult> {
    await prepare(actor, input, kind === "permit");
    return transaction(async db => {
      const access = await authorize(db, actor, input, kind === "permit");
      const before = await readMibanD16ReadyInTransaction(db, input, input.supplierId);
      // Shared UUID namespace and audit source with existing inventory commands; current auth before replay.
      const requests = await d16Rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id,input_hash,response_json FROM miban_inventory_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [input.storefront, access.current.id, input.requestId]);
      const digest = hash({ d16: kind, input });
      if (requests.length) {
        if (requests.length !== 1 || requests[0].supplier_id !== input.supplierId || requests[0].input_hash !== digest) throw new TRPCError({ code: "BAD_REQUEST", message: "请求编号已用于其他参数，请核对原请求" });
        const result = d16Json(requests[0].response_json) as D16CommandResult;
        if (result?.success !== true || !inventoryVersionSchema.safeParse(result.version).success || result.readiness?.evidenceVersion !== result.version || !result.readiness || result.readiness.supplierId !== input.supplierId || result.readiness.productKey !== input.productKey || result.readiness.skuId !== input.skuId) throw new Error("库存核对原回执异常"); return result;
      }
      if (before.evidenceVersion !== input.expectedEvidenceVersion) conflict();
      if (before.evidenceVersion === "18446744073709551615") throw new Error("盘点证据版本耗尽");
      let count = before.count; let permit = before.permit;
      const time = now(); const spec = d16SpecificationHash(access.product, access.sku);
      if (kind === "count") {
        const c = input as D16CountInput;
        if (c.countedAtMs > time) throw new TRPCError({ code: "BAD_REQUEST", message: "盘点时间不能在未来" });
        if (before.stockQty === null || before.stockQty !== c.expectedStockQty || before.stockVersion !== c.expectedStockVersion) conflict();
        // Deliberately finite; neither count nor permit ever turns listing on.
        await updateMibanLimitedSkuStateInTransaction(db, { productKey: input.productKey, skuId: input.skuId, stockQty: c.sellableQty, expectedStockQty: c.expectedStockQty, note: input.note }, access.current.id, bumpMibanStockVersionInTransaction);
        const stockVersion = await readMibanStockVersionInTransaction(db, input);
        count = { countedAtMs: c.countedAtMs, recordedAtMs: time, sellableQty: c.sellableQty, responsibleId: String(access.current.id), evidenceVersion: c.evidenceVersion, evidenceRef: c.evidenceRef, channelMode: c.channelMode, channelExplanation: c.channelExplanation, specificationHash: spec, stockVersion };
      } else {
        const p = input as D16PermitInput;
        if (p.permitted && (!count || count.specificationHash !== spec || count.sellableQty === 0)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "实体不限量许可须先有当前规格非零实物盘点证据" });
        permit = { permitted: p.permitted, recordedAtMs: time, responsibleId: String(access.current.id), evidenceVersion: p.evidenceVersion, evidenceRef: p.evidenceRef, note: p.note, specificationHash: spec };
        if (!p.permitted && before.stockQty === -1) {
          await updateMibanLimitedSkuStateInTransaction(db, { productKey: input.productKey, skuId: input.skuId, isActive: false, note: input.note }, access.current.id);
        }
      }
      // Re-read because core manual quantity invalidation can advance evidence under this same lock.
      const currentEvidence = await readMibanD16EvidenceInTransaction(db, input);
      if (currentEvidence.version === "18446744073709551615") throw new Error("盘点证据版本耗尽");
      const version = (BigInt(currentEvidence.version) + BigInt(1)).toString();
      await db.execute("INSERT INTO miban_d16_stock_readiness (storefront,supplier_id,product_key,sku_id,version,count_json,permit_json) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE version=VALUES(version),count_json=VALUES(count_json),permit_json=VALUES(permit_json)", [input.storefront, input.supplierId, input.productKey, input.skuId, version, count === null ? null : JSON.stringify(count), permit === null ? null : JSON.stringify(permit)]);
      const readiness = await readMibanD16ReadyInTransaction(db, input, input.supplierId);
      if (readiness.stockQty === null) throw new Error("盘点库存未配置");
      const result: D16CommandResult = { success: true, version, stockQty: readiness.stockQty, readiness };
      await db.execute("INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)", [input.supplierId, input.productKey, input.skuId, `d16_${kind}`, access.current.id, input.requestId, JSON.stringify(before), JSON.stringify(result), input.note, time]);
      await db.execute("INSERT INTO miban_inventory_requests (storefront,operator_id,request_id,supplier_id,input_hash,response_json) VALUES (?,?,?,?,?,?)", [input.storefront, access.current.id, input.requestId, input.supplierId, digest, JSON.stringify(result)]);
      return result;
    });
  }
  return {
    catalog: (actor: MibanInventoryActor, raw: unknown): Promise<D16Catalog> => {
      const input = inventoryScopeSchema.parse(raw);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId);
        const skus: D16Catalog["skus"] = [];
        for (const product of access.products) for (const sku of product.skus) skus.push({ ...await readMibanD16ReadyInTransaction(db, { productKey: product.key, skuId: sku.id }, input.supplierId), productName: product.card.title, skuName: sku.name });
        return { actorId: String(access.current.id), supplierId: input.supplierId, canPermitUnlimited: access.current.role === "super_admin", skus };
      }, true);
    },
    recordCount: (actor: MibanInventoryActor, raw: unknown) => command(actor, d16CountInputSchema.parse(raw), "count"),
    platformPermitUnlimited: (actor: MibanInventoryActor, raw: unknown) => command(actor, d16PermitInputSchema.parse(raw), "permit"),
  };
}
