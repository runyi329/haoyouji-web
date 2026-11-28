import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { assertMibanD10FullSupplierAccessInTransaction } from "./miban-architecture-d10";
import { readyD08Inventory } from "./miban-architecture-d08-runtime";
import { createHash } from "node:crypto";
import { d03CommandResultSchema, d03Unconfirmed, d03Confirmed } from "../shared/miban-architecture-d03-command";
import { TRPCError } from "@trpc/server";
import { getDbConnection, getDbTransactionConnection } from "./db";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { MIBAN_INVENTORY_DDL } from "./miban-inventory-schema";
import { bumpMibanStockVersionInTransaction, readMibanStockVersionInTransaction, type MibanStockExecutor } from "./miban-inventory-version";
import { updateMibanLimitedSkuStateInTransaction } from "./miban-inventory-safety";
import { MIBAN_INVENTORY_STOREFRONT as STORE, defaultMibanInventoryPermissions, inventoryPermissionsSchema, inventoryIdSchema, inventoryVersionSchema, inventoryScopeSchema, inventoryStockInputSchema, inventoryRuleInputSchema, inventoryGrantInputSchema, inventoryAuditsInputSchema, mibanInventoryLowState, type MibanInventoryPermissions, type MibanInventoryCatalog, type MibanInventoryCommandResult, type MibanInventoryAudit } from "../shared/miban-inventory";
export type MibanInventoryActor = { id: number; role?: string };
export type MibanInventoryConnection = MibanStockExecutor & { beginTransaction(): Promise<void>; commit(): Promise<void>; rollback(): Promise<void>; release?: () => void; end?: () => Promise<void> };
export type MibanInventoryFactory = () => Promise<MibanStockExecutor | null>;
export type MibanInventoryDependencies = { transactionFactory?: () => Promise<MibanInventoryConnection | null>; infrastructureFactory?: MibanInventoryFactory; now?: () => number };
const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const json = (v: any) => typeof v === "string" ? JSON.parse(v) : v;
const deny = (): never => { throw new TRPCError({ code: "FORBIDDEN", message: "当前本人账号无此商家库存权限或授权已撤销" }); };
const conflict = (): never => { throw new TRPCError({ code: "CONFLICT", message: "库存或规则版本已变动，请刷新核对，原输入无需丢弃" }); };
async function rows(db: MibanStockExecutor, sql: string, values: any[] = []): Promise<any[]> {
  const [found] = await db.execute(sql, values);
  if (!Array.isArray(found)) throw new Error("库存SQL读取结果异常");
  return found;
}
async function close(db: any): Promise<void> { if (db.release) db.release(); else if (db.end) await db.end(); }
/** Empty sidecars only. Never called by reads or within a borrowed business transaction. */
export async function ensureMibanInventoryInfrastructure(factory: MibanInventoryFactory = getDbConnection): Promise<void> {
  const db = await factory(); if (!db) throw new Error("库存基础设施不可用");
  try { for (const ddl of MIBAN_INVENTORY_DDL) await db.execute(ddl, []); } finally { await close(db); }
}
function increment(v: string): string {
  inventoryVersionSchema.parse(v);
  if (v === "18446744073709551615") throw new Error("库存规则版本耗尽");
  return (BigInt(v) + BigInt(1)).toString();
}
function persistedGrant(row: any): { permissions: MibanInventoryPermissions; version: string } {
  if (!row) return { permissions: defaultMibanInventoryPermissions(), version: "0" };
  const flag = row.can_manage_inventory;
  if (![true, false, 0, 1, "0", "1"].includes(flag)) deny();
  const permissions = inventoryPermissionsSchema.parse({ canManageInventory: flag === true || flag === 1 || flag === "1", scopeMode: row.scope_mode, productKeys: json(row.product_keys_json) });
  if (typeof row.version !== "string") throw new Error("库存授权版本证据异常");
  return { permissions, version: inventoryVersionSchema.parse(row.version) };
}
/** Role -> basics -> series -> supplier -> member -> independent permission; caller holds same transaction. */
export async function readMibanInventoryAccessInTransaction(db: MibanStockExecutor, actor: MibanInventoryActor, supplierId: string, options: { adminOnly?: boolean; allowDenied?: boolean; prepareMissing?: boolean } = {}) {
  inventoryScopeSchema.parse({ storefront: STORE, supplierId });
  const current = await readCurrentMibanActor(db, actor);
  if (options.adminOnly && current.role !== "super_admin") deny();
  const products = await getResolvedMibanLimitedProducts(db, true);
  const series = await rows(db, "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE");
  const suppliers = await rows(db, "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE");
  const members = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplierId,user_id AS userId,active FROM miban_supplier_members WHERE user_id=? ORDER BY supplier_id,user_id FOR UPDATE", [current.id]);
  const supplier = suppliers.find(s => s.id === supplierId);
  if (!supplier || ![1, "1", true].includes(supplier.active)) deny();
  if (current.role !== "super_admin") await assertMibanD10FullSupplierAccessInTransaction(db, supplierId);
  if (current.role !== "super_admin") await assertD11CapabilityInTransaction(db, current, supplierId, "inventory");
  if (current.role !== "super_admin" && !members.some(m => m.supplierId === supplierId && Number(m.userId) === current.id && [1, "1", true].includes(m.active))) deny();
  let found: any[];
  try { found = await rows(db, "SELECT CAST(version AS CHAR) AS version,can_manage_inventory,scope_mode,product_keys_json FROM miban_inventory_permissions WHERE supplier_id=? AND storefront=? FOR UPDATE", [supplierId, STORE]); }
  catch (error: any) { if (options.prepareMissing && options.adminOnly && current.role === "super_admin" && error?.code === "ER_NO_SUCH_TABLE") found = []; else throw error; }
  if (found.length > 1) throw new Error("库存授权证据重复");
  const grant = persistedGrant(found[0]);
  const identities = supplierProductPermissionIdentities();
  const assigned = series.filter(s => s.supplierId === supplierId).map(s => String(s.seriesKey));
  if (grant.permissions.productKeys.some(key => !identities.some(i => i.productKey === key))) deny();
  const allowed = products.filter(p => identities.some(i => i.productKey === p.key && assigned.includes(i.seriesKey)) && (current.role === "super_admin" || (grant.permissions.canManageInventory && (grant.permissions.scopeMode === "series" || grant.permissions.productKeys.includes(p.key)))));
  if (!options.allowDenied && !allowed.length) deny();
  return { current, products: allowed, assigned, grant };
}
export function createMibanInventoryService(dependencies: MibanInventoryDependencies = {}) {
  const factory = dependencies.transactionFactory ?? (getDbTransactionConnection as unknown as () => Promise<MibanInventoryConnection | null>);
  const now = dependencies.now ?? Date.now;
  async function transaction<T>(work: (db: MibanInventoryConnection) => Promise<T>): Promise<T> {
    const db = await factory(); if (!db) throw new Error("库存服务不可用，未执行操作");
    let begun = false; let committing = false;
    try { await db.beginTransaction(); begun = true; const result = await work(db); committing = true; await db.commit(); return result; }
    catch (error) {
      let rollbackUnknown = false;
      if (begun) { try { await db.rollback(); } catch { rollbackUnknown = true; } }
      if (committing || rollbackUnknown) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "事务结果待核对，请保留原请求编号，不要新建请求重复提交", cause: error });
      throw error;
    } finally { await close(db); }
  }
  async function audit(db: MibanStockExecutor, supplierId: string, actorId: number, requestId: string, productKey: string | null, skuId: string | null, event: string, before: unknown, after: unknown, note: string) {
    const observedAt = now(); if (!Number.isSafeInteger(observedAt) || observedAt < 0) throw new Error("库存审计时间无效");
    await db.execute("INSERT INTO miban_inventory_audits (supplier_id,product_key,sku_id,event_type,operator_id,request_id,before_json,after_json,note,observed_at_ms) VALUES (?,?,?,?,?,?,?,?,?,?)", [supplierId, productKey, skuId, event, actorId, requestId, JSON.stringify(before), JSON.stringify(after), note, observedAt]);
  }
  async function replay(db: MibanStockExecutor, input: any, actorId: number): Promise<MibanInventoryCommandResult | undefined> {
    const found = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id,input_hash,response_json FROM miban_inventory_requests WHERE storefront=? AND operator_id=? AND request_id=? FOR UPDATE", [STORE, actorId, input.requestId]);
    if (!found.length) return undefined;
    if (found.length !== 1 || String(found[0].supplier_id) !== input.supplierId || found[0].input_hash !== hash(input)) throw new TRPCError({ code: "BAD_REQUEST", message: "请求编号已用于其他参数，请核对原请求" });
    const result = json(found[0].response_json);
    if (result?.success !== true || !inventoryVersionSchema.safeParse(result.version).success) throw new Error("库存请求证据异常");
    return result;
  }
  async function saveRequest(db: MibanStockExecutor, input: any, actorId: number, result: MibanInventoryCommandResult) {
    await db.execute("INSERT INTO miban_inventory_requests (storefront,operator_id,request_id,supplier_id,input_hash,response_json) VALUES (?,?,?,?,?,?)", [STORE, actorId, input.requestId, input.supplierId, hash(input), JSON.stringify(result)]);
  }
  async function prepare(actor: MibanInventoryActor, input: any, adminOnly = false) {
    await transaction(async db => {
      const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { adminOnly, allowDenied: adminOnly, prepareMissing: adminOnly });
      if (!adminOnly && !access.products.some(p => p.key === input.productKey && p.skus.some(s => s.id === input.skuId))) deny();
    });
    await readyD08Inventory(dependencies.infrastructureFactory);
  }
  async function state(db: MibanStockExecutor, productKey: string, skuId: string) {
    const found = await rows(db, "SELECT stock_qty,is_active FROM miban_limited_sku_state WHERE product_key=? AND sku_id=? LIMIT 1 FOR UPDATE", [productKey, skuId]);
    const row = found[0];
    if (!row || row.stock_qty === null || !Number.isSafeInteger(Number(row.stock_qty)) || Number(row.stock_qty) < -1 || Number(row.stock_qty) > 2147483647) throw new Error("库存未配置或数量证据异常，请平台核对");
    return { stockQty: Number(row.stock_qty), isActive: [true, 1, "1"].includes(row.is_active) };
  }
  async function rule(db: MibanStockExecutor, supplierId: string, productKey: string, skuId: string) {
    const found = await rows(db, "SELECT threshold_qty,CAST(version AS CHAR) AS version FROM miban_inventory_rules WHERE supplier_id=? AND product_key=? AND sku_id=? FOR UPDATE", [supplierId, productKey, skuId]);
    if (!found.length) return { threshold: null as number | null, version: "0" };
    if (found.length !== 1 || typeof found[0].version !== "string") throw new Error("库存规则证据异常");
    const threshold = found[0].threshold_qty === null ? null : Number(found[0].threshold_qty);
    if (threshold !== null && (!Number.isSafeInteger(threshold) || threshold < 0 || threshold > 1000000)) throw new Error("低库存阈值证据异常");
    return { threshold, version: inventoryVersionSchema.parse(found[0].version) };
  }
  return {
    requestResult: (actor: MibanInventoryActor, raw: unknown) => {
      const query = d03CommandResultSchema.parse(raw);
      const input = inventoryStockInputSchema.safeParse(query.originalInput).success ? inventoryStockInputSchema.parse(query.originalInput)
        : inventoryRuleInputSchema.safeParse(query.originalInput).success ? inventoryRuleInputSchema.parse(query.originalInput)
        : inventoryGrantInputSchema.parse(query.originalInput);
      if (input.requestId !== query.requestId.toLowerCase()) throw new TRPCError({ code: "BAD_REQUEST", message: "原UUID与参数不符" });
      return transaction(async db => {
        const grant = "permissions" in input;
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { adminOnly: grant, allowDenied: grant });
        if ("productKey" in input && !access.products.some(p => p.key === input.productKey && p.skus.some(s => s.id === input.skuId))) deny();
        const response = await replay(db, input, actor.id);
        if (!response) return d03Unconfirmed(input.requestId);
        const records = await rows(db, "SELECT CAST(supplier_id AS CHAR) AS supplier_id,product_key,sku_id,event_type,after_json FROM miban_inventory_audits WHERE operator_id=? AND request_id=? FOR UPDATE", [actor.id, input.requestId]);
        if (records.length !== 1 || records[0].supplier_id !== input.supplierId) throw new Error("原库存UUID审计归属异常，结果待核对");
        const record = records[0];
        const after = json(record.after_json);
        if ("permissions" in input ? record.event_type !== "inventory_permission" || after.version !== response.version || hash(after.permissions) !== hash(input.permissions)
          : hash(after) !== hash(response) || record.event_type !== ("stockQty" in input ? "supplier_adjust" : "low_stock_rule")) throw new Error("原库存UUID审计与回执不符，结果待核对");
        if ("productKey" in input && (record.product_key !== input.productKey || record.sku_id !== input.skuId)) deny();
        return { ...d03Confirmed(input.requestId, response), originalAudit: { eventType: record.event_type, supplierId: record.supplier_id } };
      });
    },
    catalog: (actor: MibanInventoryActor, raw: unknown): Promise<MibanInventoryCatalog> => {
      const input = inventoryScopeSchema.parse(raw);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId);
        const skus: MibanInventoryCatalog["skus"] = [];
        for (const product of access.products) for (const sku of product.skus) {
          const stock = await state(db, product.key, sku.id);
          const version = await readMibanStockVersionInTransaction(db, { productKey: product.key, skuId: sku.id });
          const configured = await rule(db, input.supplierId, product.key, sku.id);
          skus.push({ productKey: product.key, productName: product.card.title, skuId: sku.id, skuName: sku.name, stockQty: stock.stockQty, stockVersion: version, threshold: configured.threshold, ruleVersion: configured.version, lowState: mibanInventoryLowState(stock.stockQty, configured.threshold), isActive: stock.isActive, baseActive: product.status === "on_sale" && sku.active === true, canManageInventory: true });
        }
        return { actorId: String(access.current.id), supplierId: input.supplierId, skus, observedAt: now() };
      });
    },
    permissions: (actor: MibanInventoryActor, raw: unknown) => {
      const input = inventoryScopeSchema.parse(raw);
      return transaction(async db => { const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { allowDenied: true }); return { actorId: String(access.current.id), supplierId: input.supplierId, ...access.grant, canAdminister: access.current.role === "super_admin" }; });
    },
    adminSavePermissions: async (actor: MibanInventoryActor, raw: unknown) => {
      const input = inventoryGrantInputSchema.parse(raw);
      if (input.permissions.canManageInventory && input.permissions.scopeMode === "series" && input.confirmFutureProducts !== true) throw new TRPCError({ code: "BAD_REQUEST", message: "整类库存授权会继承未来新增商品，必须显式确认" });
      await prepare(actor, input, true);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId, { adminOnly: true, allowDenied: true });
        const identities = supplierProductPermissionIdentities();
        if (input.permissions.productKeys.some(key => !identities.some(p => p.productKey === key && access.assigned.includes(p.seriesKey)))) throw new TRPCError({ code: "BAD_REQUEST", message: "库存授权商品不属于当前商家品类" });
        const old = await replay(db, input, actor.id); if (old) return old;
        if (input.expectedVersion !== access.grant.version) conflict();
        const version = increment(access.grant.version);
        await db.execute("INSERT INTO miban_inventory_permissions (supplier_id,storefront,version,can_manage_inventory,scope_mode,product_keys_json,operator_id,updated_at_ms) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE version=VALUES(version),can_manage_inventory=VALUES(can_manage_inventory),scope_mode=VALUES(scope_mode),product_keys_json=VALUES(product_keys_json),operator_id=VALUES(operator_id),updated_at_ms=VALUES(updated_at_ms)", [input.supplierId, STORE, version, input.permissions.canManageInventory ? 1 : 0, input.permissions.scopeMode, JSON.stringify(input.permissions.productKeys), actor.id, now()]);
        const result: MibanInventoryCommandResult = { success: true, version };
        await audit(db, input.supplierId, actor.id, input.requestId, null, null, "inventory_permission", access.grant, { permissions: input.permissions, version }, input.note);
        await saveRequest(db, input, actor.id, result); return result;
      });
    },
    updateStock: async (actor: MibanInventoryActor, raw: unknown) => {
      const input = inventoryStockInputSchema.parse(raw); await prepare(actor, input);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId);
        if (!access.products.some(p => p.key === input.productKey && p.skus.some(s => s.id === input.skuId && s.active === true))) deny();
        // D16 explicit platform-only unlimited switch; even permitted merchants cannot select -1.
        if (input.stockQty === -1 && access.current.role !== "super_admin") throw new TRPCError({ code: "FORBIDDEN", message: "商家不能自行设置实体不限量，请由平台核对许可" });
        const before = await state(db, input.productKey, input.skuId);
        const beforeVersion = await readMibanStockVersionInTransaction(db, input);
        const old = await replay(db, input, actor.id); if (old) return old;
        if (before.stockQty !== input.expectedStockQty || beforeVersion !== input.expectedVersion) conflict();
        await updateMibanLimitedSkuStateInTransaction(db, { productKey: input.productKey, skuId: input.skuId, stockQty: input.stockQty, expectedStockQty: input.expectedStockQty, note: input.note }, actor.id, bumpMibanStockVersionInTransaction);
        const version = await readMibanStockVersionInTransaction(db, input);
        const result: MibanInventoryCommandResult = { success: true, version, stockQty: input.stockQty };
        await audit(db, input.supplierId, actor.id, input.requestId, input.productKey, input.skuId, "supplier_adjust", { stockQty: before.stockQty, version: beforeVersion }, result, input.note);
        await saveRequest(db, input, actor.id, result); return result;
      });
    },
    saveLowStockRule: async (actor: MibanInventoryActor, raw: unknown) => {
      const input = inventoryRuleInputSchema.parse(raw); await prepare(actor, input);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId);
        if (!access.products.some(p => p.key === input.productKey && p.skus.some(s => s.id === input.skuId))) deny();
        await state(db, input.productKey, input.skuId);
        const before = await rule(db, input.supplierId, input.productKey, input.skuId);
        const old = await replay(db, input, actor.id); if (old) return old;
        if (before.version !== input.expectedVersion) conflict();
        const version = increment(before.version);
        await db.execute("INSERT INTO miban_inventory_rules (supplier_id,product_key,sku_id,threshold_qty,version) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE threshold_qty=VALUES(threshold_qty),version=VALUES(version)", [input.supplierId, input.productKey, input.skuId, input.threshold, version]);
        const result: MibanInventoryCommandResult = { success: true, version, threshold: input.threshold };
        await audit(db, input.supplierId, actor.id, input.requestId, input.productKey, input.skuId, "low_stock_rule", before, result, input.note);
        await saveRequest(db, input, actor.id, result); return result;
      });
    },
    audits: (actor: MibanInventoryActor, raw: unknown): Promise<{ actorId: string; supplierId: string; audits: MibanInventoryAudit[]; nextBeforeId: string | null }> => {
      const input = inventoryAuditsInputSchema.parse(raw);
      return transaction(async db => {
        const access = await readMibanInventoryAccessInTransaction(db, actor, input.supplierId);
        const keys = access.products.map(p => p.key);
        if (input.productKey && !keys.includes(input.productKey)) deny();
        if (input.skuId && !access.products.some(p => (!input.productKey || p.key === input.productKey) && p.skus.some(s => s.id === input.skuId))) deny();
        const where = ["supplier_id=?", `(product_key IN (${keys.map(() => "?").join(",")})${access.current.role === "super_admin" ? " OR product_key IS NULL" : ""})`];
        const values: any[] = [input.supplierId, ...keys];
        if (input.productKey) { where.push("product_key=?"); values.push(input.productKey); }
        if (input.skuId) { where.push("sku_id=?"); values.push(input.skuId); }
        if (input.beforeId) { where.push("id<?"); values.push(input.beforeId); }
        values.push(input.limit);
        const found = await rows(db, `SELECT CAST(id AS CHAR) AS id,CAST(supplier_id AS CHAR) AS supplier_id,product_key,sku_id,event_type,before_json,after_json,note,observed_at_ms FROM miban_inventory_audits WHERE ${where.join(" AND ")} ORDER BY id DESC LIMIT ?`, values);
        const audits = found.map(r => {
          if (typeof r.id !== "string" || typeof r.supplier_id !== "string" || r.supplier_id !== input.supplierId || !Number.isSafeInteger(Number(r.observed_at_ms)) || Number(r.observed_at_ms) < 0 || Number(r.observed_at_ms) > 8640000000000000) throw new Error("库存审计归属或时间证据异常");
          return { id: inventoryIdSchema.parse(r.id), supplierId: inventoryIdSchema.parse(r.supplier_id), productKey: r.product_key, skuId: r.sku_id, eventType: String(r.event_type), before: json(r.before_json), after: json(r.after_json), note: String(r.note), observedAt: Number(r.observed_at_ms) };
        });
        return { actorId: String(access.current.id), supplierId: input.supplierId, audits, nextBeforeId: audits.length === input.limit ? audits[audits.length - 1].id : null };
      });
    },
  };
}
export const mibanInventoryService = createMibanInventoryService();
