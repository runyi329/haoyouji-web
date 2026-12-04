import { TRPCError } from "@trpc/server";
import { supplierProductPermissionIdentities } from "../shared/miban-supplier-product-permissions";
import { readCurrentMibanActor } from "./miban-execution-identity";
import { hasMibanSupplierProfilesInTransaction } from "./miban-supplier-presence";
import { loadD08RuntimeManifest } from "./miban-architecture-d08-router";
import { d08Rows, inspectD08Schema, type D08Executor } from "./miban-architecture-d08-inspector";
import { assertD08WriteReadyInTransaction } from "./miban-architecture-d08-service";
import { MIBAN_BENEFITS_DDL } from "./miban-benefits-schema";
import { MIBAN_MERCHANT_DDL } from "./miban-merchant-schema";
import { MIBAN_PRODUCT_BASICS_DDL } from "./miban-product-basics-schema";
import { MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL } from "./miban-supplier-product-permissions-schema";
import { MIBAN_PRODUCT_LISTING_DDL } from "./miban-product-management-schema";
import { MIBAN_SETTLEMENT_DDL } from "./miban-settlement-schema";
import { MIBAN_SETTLEMENT_STATEMENTS_DDL } from "./miban-settlement-statements-schema";
import { MIBAN_LEGACY_RECONCILIATION_DDL } from "./miban-legacy-reconciliation-schema";
import { MIBAN_AFTERSALE_DDL } from "./miban-aftersale-schema";
import { MIBAN_AFTERSALE_ITEMS_DDL } from "./miban-aftersale-items-schema";
import { MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL } from "./miban-order-financial-evidence-schema";
import { MIBAN_INVENTORY_DDL } from "./miban-inventory-schema";
import { MIBAN_OPERATIONS_DDL } from "./miban-operations-schema";
const ddlReady = (ddl: readonly string[]) => (factory?: () => Promise<any>) => prepareD08ReadonlyFromDdl(factory, ddl);
export const readyD08Benefits = ddlReady(MIBAN_BENEFITS_DDL);
export const readyD08Merchant = ddlReady(MIBAN_MERCHANT_DDL);
export const readyD08ProductBasics = ddlReady(MIBAN_PRODUCT_BASICS_DDL);
export const readyD08ProductPermissions = ddlReady(MIBAN_SUPPLIER_PRODUCT_PERMISSIONS_DDL);
export const readyD08ProductListing = ddlReady(MIBAN_PRODUCT_LISTING_DDL);
export const readyD08Settlement = ddlReady(MIBAN_SETTLEMENT_DDL);
export const readyD08Statements = ddlReady(MIBAN_SETTLEMENT_STATEMENTS_DDL);
export const readyD08Legacy = ddlReady(MIBAN_LEGACY_RECONCILIATION_DDL);
export const readyD08Aftersale = ddlReady(MIBAN_AFTERSALE_DDL);
export const readyD08Inventory = ddlReady(MIBAN_INVENTORY_DDL);
export const readyD08Phase2 = ddlReady([...MIBAN_SETTLEMENT_DDL, ...MIBAN_OPERATIONS_DDL, ...MIBAN_AFTERSALE_ITEMS_DDL, ...MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL, ...MIBAN_INVENTORY_DDL]);
export const readyD08AftersaleItems = ddlReady([...MIBAN_AFTERSALE_ITEMS_DDL, ...MIBAN_ORDER_FINANCIAL_EVIDENCE_DDL]);
// These original modules have inline DDL; source-derived manifest remains their only structural fact source.
export const readyD08OrderInvoice = () => prepareD08ReadonlyInfrastructure(undefined, ["miban_order_invoice_requests"]);
export const readyD08InvoiceFavorites = () => prepareD08ReadonlyInfrastructure(undefined, ["miban_invoice_favorites"]);
export const readyD08WalletPayment = async (includeCrypto = false): Promise<void> => prepareD08ReadonlyInfrastructure(undefined, ["miban_order_wallet_payments", "miban_wallet_payment_quote_uses", ...(includeCrypto ? ["ai_wallet_asset_entries", "ai_wallet_asset_balances"] : [])]);
export async function readyD08LimitedProductManagementTables(): Promise<any> {
  await readyD08ProductBasics();
  if (process.env.NETWORK_FAIL_CLOSED) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "隔离环境不建立原请求连接" });
  const { getDbConnection } = await import("./db"); const db = await getDbConnection();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "库存基础设施不可用" });
  try { await assertD08RequestTablesReady(db, ["miban_limited_sku_state", "miban_limited_category_commission_state", "miban_limited_collection_state", "miban_limited_stock_movements", "miban_order_operation_logs"]); return db; }
  catch (error) { await (db as any).end?.(); throw error; }
}
export async function prepareD08ReadonlyFromDdl(factory: (() => Promise<any>) | undefined, ddl: readonly string[]): Promise<void> {
  const names = ddl.map(s => s.match(/^\s*CREATE TABLE(?: IF NOT EXISTS)?\s+`?(\w+)/i)?.[1]);
  if (names.some(n => !n)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "不完整就绪检查清单" });
  await prepareD08ReadonlyInfrastructure(factory, names as string[]);
}
/** Production request adapter; old explicit initializer exports remain available to authorized migration acceptance only. */
export async function prepareD08ReadonlyInfrastructure(factory: (() => Promise<any>) | undefined, tableNames: readonly string[]): Promise<void> {
  if (process.env.NETWORK_FAIL_CLOSED && !factory) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "隔离检查需要显式自有连接" });
  const getConnection = factory ?? (async () => { const { getDbConnection } = await import("./db"); return getDbConnection(); });
  const db = await getConnection(); if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "请求就绪检查连接不可用" });
  try { await assertD08RequestTablesReady(db, tableNames); } finally { if (db.release) db.release(); else await db.end?.(); }
}
/** Unconditional readonly replacement for request initializers. Migration ONLY lives in explicit approved CLI.
 * Does not gate ordinary rice/team rules or grant a release: it verifies selected original infrastructure. */
export async function assertD08RequestTablesReady(db: D08Executor, names: readonly string[]): Promise<void> {
  const manifest = await loadD08RuntimeManifest();
  if (names.some(name => !manifest.tables.some(t => t.name === name))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "部署清单未覆盖请求需要的表，不能自动建表" });
  const selected = { ...manifest, tables: manifest.tables.filter(t => names.includes(t.name)), unresolved: [] };
  const checks = await inspectD08Schema(db, selected);
  // Native money dependencies only matter for tables that store/use money; existing precision guard remains.
  const relevant = checks.filter(c => !c.key.endsWith(":native_precision") || names.some(n => /payment|financial|refund|wallet/.test(n)));
  if (!relevant.length || relevant.some(c => c.state !== "passed")) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "部署结构未就绪，需获授权迁移身份处理；请求身份只读检查，不自动执行DDL" });
}
/** Caller owns the same money transaction. Fresh actor + active assignment locks; seller profile/business checks remain in canonical createOrder. */
export async function assertD08RootCheckoutReady(db: D08Executor, actorId: number, entry: "annual" | "single" | "cart", productKeys: string[], assetCodes: string[]): Promise<void> {
  await readCurrentMibanActor(db, { id: actorId });
  // 尚未配置卖家档案的旧站点保留历史直营结算；配置卖家后恢复 D08 发布闸门。
  if (!(await hasMibanSupplierProfilesInTransaction(db))) return;
  const keys = Array.from(new Set(productKeys)).sort(); const identities = supplierProductPermissionIdentities(); const supplierIds: string[] = [];
  if (!keys.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "未取得真实商品归属，写入口关闭" });
  for (const key of keys) { const identity = identities.find(i => i.productKey === key); if (!identity) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "商品不在批准首发范围" }); const assigned = await d08Rows(db, "SELECT CAST(s.supplier_id AS CHAR) AS supplier_id,p.active FROM miban_supplier_series s JOIN miban_suppliers p ON p.id=s.supplier_id WHERE s.series_key=? FOR SHARE", [identity.seriesKey]); if (assigned.length !== 1 || ![1, "1", true].includes(assigned[0].active) || !assigned[0].supplier_id) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "销售商家归属未知或停用，不开放新单" }); supplierIds.push(String(assigned[0].supplier_id)); }
  const manifest = await loadD08RuntimeManifest();
  await assertD08WriteReadyInTransaction(db, { manifestHash: manifest.hash, actorId, entry, supplierIds, assetCodes });
}
/** Authenticated application read identity, no DDL or env/config mutation. Unknown never enables writes.
 * Application may still serve reads; all three paid roots independently consult persisted release gate. */
export async function inspectD08StartupReadiness(): Promise<{ state: "passed" | "unknown" | "blocked"; writeReleaseGranted: false; tableCount: number }> {
  if (process.env.NETWORK_FAIL_CLOSED || process.env.FAST_PREVIEW === "true" || process.env.PREVIEW_READONLY === "true" || process.env.DEV_BYPASS_AUTH === "true") return { state: "unknown", writeReleaseGranted: false, tableCount: 0 };
  let db: any;
  try { const manifest = await loadD08RuntimeManifest(); const { getDbConnection } = await import("./db"); db = await getDbConnection(); if (!db) throw new Error("D08_NO_CONNECTION"); const checks = await inspectD08Schema(db, manifest); return { state: checks.some(c => c.state === "blocked") ? "blocked" : checks.some(c => c.state !== "passed") ? "unknown" : "passed", writeReleaseGranted: false, tableCount: manifest.tables.length }; } catch { return { state: "unknown", writeReleaseGranted: false, tableCount: 0 }; } finally { if (db?.release) db.release(); else await db?.end?.(); }
}
