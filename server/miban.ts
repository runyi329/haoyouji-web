import { assertRootPaymentSessionInTransaction, rootPaymentConnectionFactory, assertRootWriteEnvironment } from "./_core/miban-root-execution";
import { assertD08RequestTablesReady, assertD08RootCheckoutReady, readyD08LimitedProductManagementTables } from "./miban-architecture-d08-runtime";
import { readyD08Benefits, readyD08Inventory, readyD08Legacy, readyD08Merchant, readyD08OrderInvoice, readyD08Phase2, readyD08ProductBasics, readyD08Statements, readyD08WalletPayment } from "./miban-architecture-d08-runtime";
import { assertMibanD14LegacyCommissionOnly } from "./miban-architecture-d14-legacy-stock";
import { assertD17OrderEvidenceRetainedInTransaction } from "./miban-architecture-d17";
import { isD19PhysicalQuotaSellable } from "../shared/miban-architecture-d19-physical-quota";
import { createD33ReviewRouter } from "./miban-architecture-d33-router";
import { COOKIE_NAME } from "../shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { d26LegacyOrdersCsv, D26_TEXT_IMPORT_GUIDANCE } from "../shared/miban-architecture-d26-export";
import { z } from "zod";
import { runMibanD03Payment, readMibanD03PaymentResult, d03ResultInputSchema, d03RequestIdSchema } from "./miban-architecture-d03-payment";
import { randomUUID } from "node:crypto";
import { mibanD41CartRouter } from "./miban-architecture-d41-router";
import { d41WithAiBudget, d41AttentionInTransaction, d41AssertRuntimeReady } from "./miban-architecture-d41-security";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  mibanSavedRecipes,
  mibanRiceVarieties,
  mibanPresetRecipes,
  mibanHealthProfiles,
  mibanUserRecipes,
  mibanOrders,
  mibanCommissionConfig,
  mibanCommissions,
  mibanFavorites,
  users,
} from "../drizzle/schema";
import { publicProcedure as unscopedPublicProcedure, router } from "./_core/trpc";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";
const publicProcedure = unscopedPublicProcedure.concat(mibanD09ScopeProcedure);
import { mibanProtectedProcedure as protectedProcedure, assertMibanExecutionIdentity } from "./miban-execution-identity";
import { assertMibanRootAdminCurrentRole } from "./miban-root-admin-current-role";
import { ensureMibanPlatformPhase2Infrastructure, recordMibanCreatedOrderInTransaction, syncMibanOrderOperationsInTransaction, assertMibanOrderMayBeHardDeleted } from "./miban-platform-phase2-hooks";
import { completeMibanD12PaidOrdersInTransaction } from "./miban-architecture-d12-paid-orders";
import { ensureMibanInventoryInfrastructure } from "./miban-inventory";
import { recordMibanOrderStockEvidenceInTransaction, recordMibanRestockedOrderAuditInTransaction } from "./miban-platform-phase3-stock-audit";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import { invokeLLM } from "./_core/llm";
import { TRPCError } from "@trpc/server";
import { getDb, getDbConnection, getDbTransactionConnection } from "./db";
import { sdk } from "./_core/sdk";
import { ONE_YEAR_MS } from "@shared/const";
import {
  adminAdjustCnyBalance,
  addUserBalance,
} from "./db-recharge";
import {
  assertGlobalWalletDebit,
  debitGlobalWallet,
  fundingAmountText,
  getGlobalWalletFundingBalance,
  withGlobalWalletTransaction,
} from "./wallet-funding-guard";
import {
  adjustMultiAssetBalance,
  ensureMultiAssetWalletInfrastructure,
  getMultiAssetBalancesForUsers,
  getUserMultiAssetHistory,
  getUserMultiAssetHistoryPage,
  revokeMultiAssetAdminAdjustment,
  updateMultiAssetAdminAdjustmentNote,
} from "./db-multi-asset-wallet";
import { freezeWalletManually, getWalletManualFreezeState, releaseWalletManually, hasWalletManualFreezeActions } from "./db-wallet-manual-freezes";
import { AI_WALLET_ASSETS, AI_WALLET_SETTLEMENT_ASSETS } from "../shared/ai-wallet-assets";
import { buildWalletAssetFilterSql } from "../shared/wallet-asset-filters";
import { getUsdtCnyRate } from "./price-scanner";
import {
  createMibanAfGiftForAnnualInTransaction,
  createMibanAfGiftForOrderInTransaction,
  getMibanAfGiftQuote,
  listMibanAfGiftLinksForAdmin,
  mibanGiftBaseFromCny,
  mibanAfGiftLineKey,
  readMibanAfGiftSettings,
  readyMibanAfGiftInfrastructure,
  saveMibanAfGiftSettings,
  voidMibanAfGiftForCancelledOrderInTransaction,
} from "./miban-af-gift";
import { assertAiWalletOperationEnabled } from "./ai-wallet-router";
import { ensureLedger37WalletInfrastructure } from "./ledger37-wallet";
import { readMibanFruitSales } from "./miban-fruit-sales";
import { getMibanWalletPaymentQuote } from "./miban-wallet-payment-quote";
import {
  ensureMibanWalletPaymentInfrastructure, prepareMibanWalletPayment,
  mibanFundingDeductionAmounts, debitMibanWalletPayment,
  readMibanOrderWalletPayments, cancelMibanOrderWithWalletRefund,
  mibanWalletPaymentSalesValue, debitMibanLegacyCartWalletPayment,
} from "./miban-wallet-payment-service";
import { PAYMENT_SCALE, paymentDecimalUnits, paymentUnitsText, splitMibanPaymentDeductions, type MibanPaymentDeduction } from "../shared/miban-wallet-payment";
import { splitMibanPaymentDeductionsByTotals } from "../shared/miban-cart-checkout";
import { getMibanD20CartAllocationQuote, mibanD20CartAllocationInputSchema, buildMibanD20AllocationComposition, assertMibanD20AllocationQuote } from "./miban-architecture-d20-cart-allocation";
import { readCurrentMibanActor } from "./miban-execution-identity";
import {
  ensureMibanBenefitsInfrastructure, getMibanBenefitQuote, assertMibanBenefitQuote,
  recordMibanBenefitUse, restoreMibanBenefitsForCancelledOrder,
  assertMibanBenefitOrderCanDelete, getMibanBenefitsCatalog,
  getMibanBenefitActivityRules,
} from "./miban-benefits";
import { findRuleConflicts } from "../shared/miban-activity-conflicts";
import { splitMibanBenefitPeriodCents, mibanBenefitLineSnapshot } from "./miban-benefits-order";
import { mibanReceiverPhoneSchema } from "../shared/miban-shipping";
import { d36AddressFieldsSchema, d36AddressIdSchema, d36ReceiverNameSchema, d36ReceiverAddressSchema } from "../shared/miban-architecture-d36-address";
import { addD36AddressInTransaction, updateD36AddressInTransaction, setD36DefaultInTransaction, deleteD36AddressInTransaction, lockD36AddressOwner, assertD36CheckoutAddressInTransaction, assertD36DefaultConnectionAllowed } from "./miban-architecture-d36-address";
import { assertD36BuyerOrderAddress } from "./miban-architecture-d36-order-address";
const d36AddressProcedure = publicProcedure.use(({ ctx, next }) => {
  assertMibanExecutionIdentity(ctx);
  assertD36DefaultConnectionAllowed();
  return next({ ctx });
}).concat(protectedProcedure);
import { mibanLimitedBrands, mibanLimitedAttentionSlugs } from "../shared/miban-limited-brand-config";
import { mibanInvoiceRequestSchema } from "../shared/miban-invoice";
import { getMibanLimitedProductCollectionSlug } from "../shared/miban-limited-collections";
import {
  ensureMibanLimitedCollectionTables, readMibanLimitedCollections,
  readMibanLimitedCollectionStates, updateMibanLimitedCollectionState,
  assertMibanLimitedCollectionActive, isMibanLimitedProductCollectionActive,
  mibanLimitedPreviewInputSchema, isMibanLimitedPreviewAdministrator,
  buildMibanLimitedPublicAvailability, applyMibanLimitedInventoryReadiness,
} from "./miban-limited-collections";
import {
  ensureMibanOrderInvoiceInfrastructure,
  insertMibanOrderInvoiceRequest,
  readMibanOrderInvoiceRequests,
} from "./miban-order-invoice";
import { readMibanInvoiceFavorites, rememberMibanInvoice } from "./miban-invoice-favorites";
import { getMibanD16PublicAvailability } from "./miban-architecture-d16-ready";
import { MIDANIANG_ANNUAL_MONTHS, getMidaniangAnnualShipDates } from "./midaniang-annual-plan";
import { readBrandAttention, recordBrandAttention } from "./miban-brand-attention";
import { readProductAttention, recordProductAttention } from "./miban-product-attention";
import {
  ensureClassificationTables,
  readClassificationAdminCatalog,
  readClassificationTaxonomy,
  readPublicClassificationTags,
  saveClassificationDimension,
  saveClassificationOption,
  saveClassificationBatch,
  saveProductClassification,
} from "./miban-product-classification";
import { resolveSupplierOrderScope } from "../shared/miban-supplier";
import { snapshotMibanSupplierOrderScope } from "./miban-supplier";
import { rejectLegacyFulfillment } from "./miban-fulfillment";
import { assertMibanOrderNoOpenAftersale } from "./miban-aftersale";
import {
  reserveMibanLimitedSkuLinesInTransaction,
  recordMibanLimitedStockDeductionsInTransaction,
  restockMibanLimitedOrderInTransaction,
  updateMibanLimitedSkuStateInTransaction,
  lockMibanOrderInTransaction,
  confirmMibanReceiptInTransaction,
  updateMibanOrderAddressInTransaction,
  updateMibanAdminOrderStatusInTransaction,
} from "./miban-inventory-safety";
import { getMyOrderLogistics } from "./miban-logistics-order";
import { getShipmentLogistics, getLogisticsConfigurationStatus, getLogisticsServiceHealth } from "./miban-logistics";
import { settleCommerceDistributionForSource } from "./commerce-distribution";
export { mibanSupplierRouter } from "./miban-supplier";
import {
  getMibanLimitedProduct,
  getMibanLimitedProductSku,
  getMibanLimitedProductSkuIncludingInactive,
  mibanLimitedProducts,
} from "../shared/miban-limited-products";

import {
  ensureMibanProductBasicsInfrastructure,
  getResolvedMibanLimitedProducts,
  getResolvedMibanLimitedProduct,
} from "./miban-product-basics";
import {
  assertMibanProductBasicsCheckout,
  assertMibanProductShippingForCheckout,
  mibanProductBasicsOrderSnapshot,
} from "./miban-product-basics-checkout";
import { freezeD30OrderIngredientsInTransaction } from "./miban-architecture-d30";
import { ensureMibanMerchantInfrastructure, snapshotMibanOrderSeller, readMibanOrderSellers } from "./miban-merchant";
import { unknownMibanSeller } from "../shared/miban-merchant";
import { assertMibanNewTradeSellerInTransaction } from "./miban-merchant";
import { assertMibanD01NewTradeProtocol, assertMibanD01OrdinaryRiceNewTradeClosed,
  assertMibanD01NewOrderScope, assertMibanD01CurrentPaymentQuoteInTransaction } from "./miban-architecture-d01-new-trade";

/** Real SELECT-only quote admission, before D03 persists a new pending attempt.
 * D03 already checked current actor/device, original receipt/input and unresolved
 * attempts. All current-price/seller/address/debit gates still repeat in business. */
async function admitMibanD03NewPayment(db: { execute(sql: string, values?: any[]): Promise<any> }, userId: number,
  input: Parameters<typeof assertMibanD01NewTradeProtocol>[0] & { cartAllocationQuoteToken?: string },
  items: Array<{ productKey: string; skuId: string; quantity: number }>, mode: "once" | "annual"): Promise<void> {
  assertMibanD01NewTradeProtocol(input);
  try {
    await assertMibanD01CurrentPaymentQuoteInTransaction(db, userId, input.paymentQuoteToken);
    const benefits = await assertMibanBenefitQuote(db, userId, items, mode, input.benefitsQuoteToken);
    const payment = prepareMibanWalletPayment({ userId, totalCny: paymentUnitsText(BigInt(benefits.totalCents) * BigInt("10000000000000000")), paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken });
    if (!payment) throw new Error("新交易必须使用签名钱包报价");
    if (input.cartAllocationQuoteToken !== undefined) {
      const allocationInput = { items, paymentAssets: input.paymentAssets!, paymentQuoteToken: input.paymentQuoteToken!, benefitsQuoteToken: input.benefitsQuoteToken! };
      const catalog = await getResolvedMibanLimitedProducts(db);
      const composition = buildMibanD20AllocationComposition(allocationInput, benefits, catalog, payment.deductions);
      assertMibanD20AllocationQuote(input.cartAllocationQuoteToken, userId, allocationInput, composition, process.env.JWT_SECRET ?? "");
    }
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: error instanceof Error ? error.message : "付款签名暂不可核验，未开始新交易", cause: error });
  }
}

/** D01 mutation-only authorization/ownership preflight must rollback AND release before DDL.
 * Re-run all gates on the physical business executor, never trust a preflight snapshot. */
async function preflightMibanD01NewTrade(ctx: { req: object; user: { id: number } | null }, userId: number, paymentQuoteToken: string | undefined,
  groups: Array<{ seriesKey: string; productKeys: string[] }>): Promise<void> {
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "当前付款身份与卖家暂不可核验" });
  const db = conn as any;
  let started = false, rollbackAttempted = false;
  try {
    await db.beginTransaction(); started = true;
    await assertRootPaymentSessionInTransaction(db, ctx);
    await assertMibanD01CurrentPaymentQuoteInTransaction(db, userId, paymentQuoteToken);
    for (const group of [...groups].sort((a,b) => a.seriesKey.localeCompare(b.seriesKey)))
      await assertMibanNewTradeSellerInTransaction(db, group.seriesKey, group.productKeys);
    rollbackAttempted = true; await db.rollback();
  } catch (error) {
    if (started && !rollbackAttempted) {
      try { await db.rollback(); }
      catch (rollbackError) { throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "成交预检回滚未确认，未执行初始化或新交易", cause: rollbackError }); }
    }
    throw error;
  } finally {
    if (typeof db.release === "function") await db.release();
    else if (typeof db.end === "function") await db.end();
    else throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "成交预检连接释放未确认，未执行初始化或新交易" });
  }
}
function mibanD01TrustedGroups(lines: Array<{ productKey: string; skuId: string; quantity: number }>, catalog: Awaited<ReturnType<typeof getResolvedMibanLimitedProducts>>) {
  const groups = new Map<string, string[]>();
  for (const line of lines) {
    const scope = resolveSupplierOrderScope([{ ...line, kind: "limited_product" }], catalog);
    assertMibanD01NewOrderScope(scope, true);
    if (scope.kind !== "series") throw new Error("可信系列不可用");
    groups.set(scope.seriesKey, [...(groups.get(scope.seriesKey) ?? []), line.productKey]);
  }
  return Array.from(groups, ([seriesKey, keys]) => ({ seriesKey, productKeys: Array.from(new Set(keys)) }));
}

// 管理员中间件：米伴管理操作必须在服务端验证系统管理员身份。
// 前端页面隐藏只改善体验，不能作为资金、订单和用户数据的授权边界。
const mibanAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if ((ctx.user as any).role !== "super_admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "仅系统管理员可执行米伴管理操作",
    });
  }
  // Preflight must finish AND release before next(): downstream wallet/product
  // transactions cannot run while an outer authorization row lock is retained.
  const conn = await getDbTransactionConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "管理员权限暂不可核验" });
  try {
    await (conn as any).beginTransaction();
    await assertMibanRootAdminCurrentRole(conn as any, ctx.user!.id);
    await (conn as any).commit();
  } catch (error) {
    try { await (conn as any).rollback(); } catch {}
    throw error;
  } finally { await closeLimitedStockTransactionConnection(conn); }
  return next({ ctx });
});

// ─── DB 辅助函数 ─────────────────────────────────────────────────────────────

async function getRiceVarieties(category?: string) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [eq(mibanRiceVarieties.isActive, true)];
  if (category) conditions.push(eq(mibanRiceVarieties.category, category));
  return db
    .select()
    .from(mibanRiceVarieties)
    .where(and(...conditions))
    .orderBy(mibanRiceVarieties.sortOrder);
}

async function getRiceVarietyById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(mibanRiceVarieties)
    .where(eq(mibanRiceVarieties.id, id))
    .limit(1);
  return result[0];
}

async function upsertRiceVariety(
  data: Partial<typeof mibanRiceVarieties.$inferInsert> & { id?: number }
) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  if (data.id) {
    const { id, ...rest } = data;
    await db
      .update(mibanRiceVarieties)
      .set(rest)
      .where(eq(mibanRiceVarieties.id, id));
    return id;
  } else {
    const result = await db
      .insert(mibanRiceVarieties)
      .values(data as typeof mibanRiceVarieties.$inferInsert);
    return (result[0] as any).insertId as number;
  }
}

async function getPresetRecipes() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(mibanPresetRecipes)
    .where(eq(mibanPresetRecipes.isActive, true))
    .orderBy(mibanPresetRecipes.sortOrder);
}

async function getHealthProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(mibanHealthProfiles)
    .where(eq(mibanHealthProfiles.userId, userId))
    .limit(1);
  return result[0];
}

async function upsertHealthProfile(
  data: typeof mibanHealthProfiles.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const existing = await getHealthProfile(data.userId);
  if (existing) {
    await db
      .update(mibanHealthProfiles)
      .set(data)
      .where(eq(mibanHealthProfiles.userId, data.userId));
    return existing.id;
  } else {
    const result = await db.insert(mibanHealthProfiles).values(data);
    return (result[0] as any).insertId as number;
  }
}

async function getUserRecipes(userId: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "配方暂时无法读取，请重试" });
  return db
    .select()
    .from(mibanUserRecipes)
    .where(eq(mibanUserRecipes.userId, userId))
    .orderBy(desc(mibanUserRecipes.createdAt));
}

async function saveUserRecipe(data: typeof mibanUserRecipes.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const result = await db.insert(mibanUserRecipes).values(data);
  return (result[0] as any).insertId as number;
}

async function deleteUserRecipe(id: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db
    .delete(mibanUserRecipes)
    .where(
      and(eq(mibanUserRecipes.id, id), eq(mibanUserRecipes.userId, userId))
    );
}

/**
 * D12 的 canonicalEvidence 只适用于存在已核实卖家档案的订单。
 * 旧站点直营/卖家尚未建档的精选单只写 supplier scope，不写 miban_order_sellers；
 * 这类订单仍需完成 paid 快照，但不能伪造卖家证据。
 */
async function hasCanonicalMibanSellerSnapshot(transaction: any, orderId: number): Promise<boolean> {
  try {
    const [rows] = (await transaction.execute(
      "SELECT supplier_id AS supplierId FROM miban_order_sellers WHERE order_id = ? LIMIT 1",
      [orderId]
    )) as any[];
    return Number(rows?.[0]?.supplierId) > 0;
  } catch (error: any) {
    if (error?.code === "ER_NO_SUCH_TABLE") return false;
    throw error;
  }
}

function mibanOrderRecipeName(title: string, skuName?: string) {
  const parts = [title, skuName].map(part => String(part ?? "").trim()).filter(Boolean);
  const chars = Array.from(parts.join(" · "));
  return chars.length > 64 ? `${chars.slice(0, 63).join("")}…` : chars.join("");
}

async function createOrder(
  data: typeof mibanOrders.$inferInsert,
  transaction?: any
) {
  const db = transaction ? drizzle(transaction) : await getDb();
  if (!db) throw new Error("DB not available");
  try {
    // Trusted dynamic SKU catalog is resolved on the same physical transaction.
    const resolvedCatalog = transaction ? await getResolvedMibanLimitedProducts(transaction) : undefined;
    const scope = resolveSupplierOrderScope(data.ingredients, resolvedCatalog);
    if (scope.kind === "denied") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "订单商品无法安全确定供货系列" });
    }
    if (scope.kind === "series" && !transaction) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "精选订单必须在原下单事务中创建" });
    }
    assertMibanD01NewOrderScope(scope, transaction);
    if (scope.kind === "series") {
      const lines = typeof data.ingredients === "string" ? JSON.parse(data.ingredients) : data.ingredients;
      await assertMibanNewTradeSellerInTransaction(transaction, scope.seriesKey, Array.from(new Set((lines as Array<{ productKey: string }>).map(line => line.productKey))));
    }
    if (scope.kind === "series") {
      // D30 uses this SAME checkout executor and the existing ingredients fact source.
      // Per-period deadline uses explicit shipping terms, never internal reminder hours.
      data = { ...data, ingredients: await freezeD30OrderIngredientsInTransaction(transaction, {
        ingredients: data.ingredients, subscriptionIndex: data.subscriptionIndex, scheduledShipDate: data.scheduledShipDate,
      }) as any };
    }
    const result = await db.insert(mibanOrders).values(data);
    const orderId = (result[0] as any).insertId as number;
    if (scope.kind === "series") {
      await snapshotMibanSupplierOrderScope(transaction, orderId, data.ingredients, data.userId);
      // Immutable legal seller is captured before SKU locks and committed with this order/payment.
      await snapshotMibanOrderSeller(transaction, orderId, data.ingredients, data.userId);
    }
    return orderId;
  } catch (e: any) {
    console.error("[Miban] createOrder ERROR:", e?.message);
    throw e;
  }
}

// 米伴商城沿用账本订单的六码可读编号：两个大写字母 + 四位数字（如 AB1234）。
// 下单前查重，数据库唯一索引仍是并发情况下的最终保护。
async function createUniqueMibanOrderNo() {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = "0123456789";

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const orderNo =
      letters[Math.floor(Math.random() * letters.length)] +
      letters[Math.floor(Math.random() * letters.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)] +
      digits[Math.floor(Math.random() * digits.length)];
    const existing = await db
      .select({ id: mibanOrders.id })
      .from(mibanOrders)
      .where(eq(mibanOrders.orderNo, orderNo))
      .limit(1);
    if (!existing.length) return orderNo;
  }

  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "订单编号生成失败，请稍后再试",
  });
}

type LimitedProductLine = {
  productKey: string;
  skuId: string;
  quantity: number;
  // 只读成交展示快照；不参与购买校验、库存身份或资金计算。
  readonly name?: string;
  readonly skuName?: string;
  readonly unitLabel?: string;
};

type LimitedCommissionLine = LimitedProductLine & {
  brand: string;
  category: string;
  commissionBaseCny: number;
};

let limitedProductManagementSchemaReady = false;
let limitedProductManagementSchemaPromise: Promise<void> | null = null;

function readLimitedProductLines(order: any): LimitedProductLine[] {
  try {
    const ingredients = JSON.parse(String(order?.ingredients ?? "[]"));
    if (!Array.isArray(ingredients)) return [];
    const unique = new Map<string, LimitedProductLine>();
    const readSnapshotText = (value: unknown): string | undefined =>
      typeof value === "string" && value.trim() ? value.trim() : undefined;
    for (const line of ingredients) {
      const productKey = String(line?.productKey ?? "").trim();
      const skuId = String(line?.skuId ?? "").trim();
      const quantity = Number(line?.quantity);
      if (
        line?.kind !== "limited_product" ||
        !productKey ||
        !skuId ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        continue;
      }
      const key = `${productKey}:${skuId}`;
      // 新订单会在创建前拒绝重复行；这里合并可安全读取早期或人工导入的重复数据。
      const previous = unique.get(key);
      // 单商品和合单均将这三个字段直接写入 ingredients 行。重复行保留首个
      // 有效快照，后续行仅补缺；展示快照绝不替换 productKey / skuId。
      const name = previous?.name ?? readSnapshotText(line?.name);
      const skuName = previous?.skuName ?? readSnapshotText(line?.skuName);
      const unitLabel = previous?.unitLabel ?? readSnapshotText(line?.unitLabel);
      unique.set(key, {
        productKey,
        skuId,
        quantity: (previous?.quantity ?? 0) + quantity,
        ...(name ? { name } : {}),
        ...(skuName ? { skuName } : {}),
        ...(unitLabel ? { unitLabel } : {}),
      });
    }
    return Array.from(unique.values());
  } catch {
    return [];
  }
}

// 兼容既有单商品调用点；新合单功能应使用 readLimitedProductLines。
function readLimitedProductLine(order: any): LimitedProductLine | null {
  return readLimitedProductLines(order)[0] ?? null;
}

// 限时商品的奖金资格和参与金额在下单时写入 ingredients 快照。历史限时订单没有该
// 快照，一律不补发奖金；这样日后调整分类或规格开关也不会影响已成交订单。
function getLimitedOrderCommissionBaseCny(order: any): number | null {
  try {
    const ingredients = JSON.parse(String(order?.ingredients ?? "[]"));
    if (!Array.isArray(ingredients)) return null;
    const limitedLines = ingredients.filter(
      (line: any) => line?.kind === "limited_product"
    );
    if (limitedLines.length === 0) return null;
    const total = limitedLines.reduce((sum: number, line: any) => {
      if (line?.commissionEligible !== true) return sum;
      const snapshotAmount = Number(
        line?.commissionBaseCny ?? line?.lineTotalCny
      );
      return Number.isFinite(snapshotAmount) && snapshotAmount > 0
        ? sum + snapshotAmount
        : sum;
    }, 0);
    return Number(total.toFixed(2));
  } catch {
    return null;
  }
}

function getCommissionableOrderAmount(order: any) {
  const limitedCommissionBase = getLimitedOrderCommissionBaseCny(order);
  return limitedCommissionBase === null
    ? positiveOrderAmount(order?.totalPrice)
    : limitedCommissionBase;
}

// 统计口径以中国自然日归集。MySQL 的无时区 DATETIME 已按业务库本地时间存储，
// 带时区的 ISO 时间则显式换算到 Asia/Shanghai，避免服务器时区影响日切分。
function getShanghaiDateKey(value: unknown): string | null {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:\s|$)/.test(value)) {
    return value.slice(0, 10);
  }
  const date = value instanceof Date ? value : new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  const year = part("year");
  const month = part("month");
  const day = part("day");
  return year && month && day ? `${year}-${month}-${day}` : null;
}

function shiftDateKey(dateKey: string, offsetDays: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offsetDays))
    .toISOString()
    .slice(0, 10);
}

function positiveOrderAmount(value: unknown) {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function roundSalesAmount(value: number, digits: number) {
  return Number(value.toFixed(digits));
}

export async function ensureLimitedProductManagementTables() {
  // 在库存/钱包事务之前建表，避免首次编辑与下单间出现无锁窗口。
  await ensureMibanProductBasicsInfrastructure();
  const conn = await getDbConnection();
  if (!conn)
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "限时商品管理服务暂不可用",
    });
  if (!limitedProductManagementSchemaReady) {
    if (!limitedProductManagementSchemaPromise) {
      limitedProductManagementSchemaPromise = (async () => {
        await (conn as any)
          .execute(`CREATE TABLE IF NOT EXISTS miban_limited_sku_state (
          product_key VARCHAR(80) NOT NULL,
          sku_id VARCHAR(80) NOT NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 0,
          stock_qty INT NOT NULL DEFAULT 0,
          commission_enabled TINYINT(1) NOT NULL DEFAULT 0,
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (product_key, sku_id),
          KEY idx_miban_limited_sku_active (is_active, product_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        // 兼容已上线的库存管理表；历史 SKU 默认不参与奖金，必须由管理员显式开启。
        try {
          await (conn as any).execute(
            `ALTER TABLE miban_limited_sku_state
             ADD COLUMN commission_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER stock_qty`
          );
        } catch {}
        await (conn as any)
          .execute(`CREATE TABLE IF NOT EXISTS miban_limited_category_commission_state (
          brand VARCHAR(80) NOT NULL,
          category VARCHAR(80) NOT NULL,
          commission_enabled TINYINT(1) NOT NULL DEFAULT 0,
          updated_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (brand, category)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        await assertD08RequestTablesReady(conn as any, ["miban_limited_collection_state"]);
        await (conn as any)
          .execute(`CREATE TABLE IF NOT EXISTS miban_limited_stock_movements (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          product_key VARCHAR(80) NOT NULL,
          sku_id VARCHAR(80) NOT NULL,
          event_type VARCHAR(32) NOT NULL,
          delta_qty INT NOT NULL,
          stock_before INT NOT NULL,
          stock_after INT NOT NULL,
          order_id INT NULL,
          operator_user_id INT NULL,
          note VARCHAR(500) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_miban_limited_stock_event (event_type, order_id, product_key, sku_id),
          KEY idx_miban_limited_stock_sku (product_key, sku_id, created_at),
          KEY idx_miban_limited_stock_order (order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        await (conn as any)
          .execute(`CREATE TABLE IF NOT EXISTS miban_order_operation_logs (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          order_id INT NOT NULL,
          operation_type VARCHAR(40) NOT NULL,
          operator_user_id INT NOT NULL,
          reason VARCHAR(500) NULL,
          before_data JSON NULL,
          after_data JSON NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_miban_order_operation (order_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
        limitedProductManagementSchemaReady = true;
      })().finally(() => {
        limitedProductManagementSchemaPromise = null;
      });
    }
    await limitedProductManagementSchemaPromise;
  }

  // 仅正式上架商品在 mutation 初始化时补齐状态。缺行（包括静态 SKU）一律
  // 零库存下架；INSERT IGNORE 保留既有显式运营配置，不会重置历史库存。
  // 旺咔指定 SKU 例外：首次注册直接写用户确认的有限库存，不经过 -1 窗口。
  const { isWangkaInitialStockSku, initializeWangkaInitialStock } = await import("./wangka-initial-stock");
  for (const product of await getResolvedMibanLimitedProducts(conn as any)) {
    if (product.status !== "on_sale") continue;
    await (conn as any).execute(
      `INSERT IGNORE INTO miban_limited_category_commission_state
       (brand, category, commission_enabled) VALUES (?, ?, 0)`,
      [product.brand, product.category]
    );
    for (const sku of product.skus) {
      if (isWangkaInitialStockSku(product.key, sku.id)) {
        // conn 可能是共享池包装；库存与审计必须使用同一条独占事务连接。
        const initialStockConn = await getDbTransactionConnection();
        if (!initialStockConn) throw new Error("旺咔初始库存服务暂不可用");
        try {
          await initializeWangkaInitialStock(initialStockConn, {
            productKey: product.key,
            skuId: sku.id,
            isActive: product.status === "on_sale" && sku.active,
          });
        } finally {
          await closeLimitedStockTransactionConnection(initialStockConn);
        }
        continue;
      }
      await (conn as any).execute(
        `INSERT IGNORE INTO miban_limited_sku_state (product_key, sku_id, is_active, stock_qty)
         VALUES (?, ?, ?, ?)`,
        [
          product.key,
          sku.id,
          0,
          0,
        ]
      );
    }
  }
  return conn;
}

type LimitedStockTransactionConnection = NonNullable<
  Awaited<ReturnType<typeof getDbTransactionConnection>>
>;

async function getLimitedStockTransactionConnection(): Promise<LimitedStockTransactionConnection> {
  // DDL 和默认状态补齐必须在事务开始前完成，不能导致库存或钱包事务隐式提交。
  const preparation = await readyD08LimitedProductManagementTables();
  await (preparation as any).end();
  await readyD08Inventory();
  const conn = await getDbTransactionConnection();
  if (!conn) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "限时商品管理服务暂不可用",
    });
  }
  return conn;
}

async function closeLimitedStockTransactionConnection(
  conn: LimitedStockTransactionConnection
) {
  try {
    if ("release" in conn) conn.release();
    else await conn.end();
  } catch {}
}

async function snapshotLimitedCommissionLines(lines: LimitedCommissionLine[]) {
  const conn = await readyD08LimitedProductManagementTables();
  try {
    const categoryStates = new Map<string, boolean>();
    const skuStates = new Map<string, boolean>();
    for (const line of lines) {
      const categoryKey = `${line.brand}:${line.category}`;
      if (!categoryStates.has(categoryKey)) {
        const [rows] = await (conn as any).execute(
          `SELECT commission_enabled FROM miban_limited_category_commission_state
           WHERE brand = ? AND category = ? LIMIT 1`,
          [line.brand, line.category]
        );
        categoryStates.set(
          categoryKey,
          Number((rows as any[])[0]?.commission_enabled ?? 0) === 1
        );
      }
      const skuKey = `${line.productKey}:${line.skuId}`;
      if (!skuStates.has(skuKey)) {
        const [rows] = await (conn as any).execute(
          `SELECT commission_enabled FROM miban_limited_sku_state
           WHERE product_key = ? AND sku_id = ? LIMIT 1`,
          [line.productKey, line.skuId]
        );
        skuStates.set(
          skuKey,
          Number((rows as any[])[0]?.commission_enabled ?? 0) === 1
        );
      }
    }
    return lines.map(line => {
      const eligible =
        categoryStates.get(`${line.brand}:${line.category}`) === true &&
        skuStates.get(`${line.productKey}:${line.skuId}`) === true;
      return {
        ...line,
        commissionEligible: eligible,
        commissionBaseCny: eligible ? line.commissionBaseCny : 0,
      };
    });
  } finally {
    try {
      await (conn as any).end();
    } catch {}
  }
}

async function getCommissionTriggerSnapshotForBuyer(buyerUserId: number) {
  let triggerEvent = "order_confirmed";
  const conn = await getDbConnection();
  if (!conn) return triggerEvent;
  try {
    const [chainRows] = await (conn as any).execute(
      `WITH RECURSIVE chain AS (
        SELECT id, invited_by_user_id, 0 AS depth FROM users WHERE id = ?
        UNION ALL
        SELECT u.id, u.invited_by_user_id, c.depth + 1
        FROM users u INNER JOIN chain c ON u.id = c.invited_by_user_id
        WHERE c.depth < 20
      )
      SELECT id FROM chain ORDER BY depth ASC`,
      [buyerUserId]
    );
    const chainIds = (chainRows as any[]).map((row: any) => row.id);
    if (!chainIds.length) return triggerEvent;
    const placeholders = chainIds.map(() => "?").join(",");
    const [teamRows] = await (conn as any).execute(
      `SELECT p.trigger_event
       FROM miban_teams t
       LEFT JOIN miban_commission_plans p ON t.commission_plan_id = p.id
       WHERE t.root_user_id IN (${placeholders}) LIMIT 1`,
      chainIds
    );
    const candidate = (teamRows as any[])[0]?.trigger_event;
    if (candidate === "order_placed" || candidate === "order_confirmed") {
      triggerEvent = candidate;
    }
    return triggerEvent;
  } catch (error: any) {
    console.warn(
      "[Miban] 获取奖金触发时机失败，使用确认收货后触发:",
      error?.message
    );
    return triggerEvent;
  } finally {
    try {
      await (conn as any).end();
    } catch {}
  }
}

function mysqlDateToBeijingIso(v: any) {
  // MySQL DATETIME 存的是北京时间；mysql2 以本机 UTC 解释成 Date。
  // 直接 toISOString() 会多出 8 小时；superjson 还会把 Date 原样还原成 UTC，
  // 所以统一输出带 +08:00 的字符串，让浏览器按北京时间解析。
  if (!(v instanceof Date)) return v ?? null;
  return `${v.toISOString().slice(0, 19)}+08:00`;
}

function serializeOrder(o: any) {
  const dateToStr = mysqlDateToBeijingIso;
  return {
    ...o,
    shippedAt: dateToStr(o.shippedAt),
    autoConfirmAt: dateToStr(o.autoConfirmAt),
    confirmedAt: dateToStr(o.confirmedAt),
    createdAt: dateToStr(o.createdAt),
    updatedAt: dateToStr(o.updatedAt),
  };
}

/** Call only after the enclosing order query has applied buyer/admin authorization. */
async function readAuthorizedMibanOrderSellers(orderIds: number[], existingConnection?: any) {
  if (!orderIds.length) return new Map<number, ReturnType<typeof unknownMibanSeller>>();
  const connection = existingConnection ?? await getDbConnection();
  if (!connection) return new Map<number, ReturnType<typeof unknownMibanSeller>>();
  try {
    return await readMibanOrderSellers(orderIds, connection);
  } finally {
    if (!existingConnection) {
      try { await connection.end(); } catch {}
    }
  }
}

async function getUserOrders(userId: number) {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "本人订单暂时无法读取，请重试" });
  const rows = await db
    .select()
    .from(mibanOrders)
    .where(eq(mibanOrders.userId, userId))
    .orderBy(desc(mibanOrders.createdAt));
  const payments = await readMibanOrderWalletPayments(rows.map(row => row.id));
  const invoiceRequests = await readMibanOrderInvoiceRequests(rows.map(row => row.id));
  const sellers = await readAuthorizedMibanOrderSellers(rows.map(row => row.id));
  // 活动米单关联：仅用于在买家订单卡片上提供进入52号账本米单的入口。
  const afGiftByOrder = new Map<number, number>();
  try {
    if (rows.length) {
      const conn = await getDbConnection();
      if (conn) {
        try {
          const placeholders = rows.map(() => "?").join(",");
          const [linkRows]: any = await (conn as any).execute(
            `SELECT miban_order_id, af_order_id FROM miban_af_gift_links WHERE miban_order_id IN (${placeholders})`,
            rows.map(row => row.id)
          );
          for (const link of Array.isArray(linkRows) ? linkRows : []) {
            afGiftByOrder.set(Number(link.miban_order_id), Number(link.af_order_id));
          }
        } finally {
          try { await (conn as any).end(); } catch {}
        }
      }
    }
  } catch { /* 活动关联表尚未初始化时不影响本人订单列表。 */ }
  return rows.map(row => ({ ...serializeOrder(row), walletPayments: payments.get(row.id) ?? [], invoiceRequest: invoiceRequests.get(row.id) ?? null, seller: sellers.get(row.id) ?? unknownMibanSeller(), afGiftOrderId: afGiftByOrder.get(row.id) ?? null }));
}

const WANGKA_GLOBAL_ORDER_STATUS: Record<string, string> = {
  pending_payment: "pending",
  proof_submitted: "confirmed",
  paid: "confirmed",
  refund_requested: "confirmed",
  shipped: "shipped",
  completed: "delivered",
  cancelled: "cancelled",
};

const WANGKA_GLOBAL_ORDER_STATUS_LABEL: Record<string, string> = {
  pending_payment: "待付款",
  proof_submitted: "待确认收款",
  paid: "待发货",
  refund_requested: "退款申请中",
  shipped: "已发货",
  completed: "已完成",
  cancelled: "已取消",
  revoked: "已撤销",
};

/** 米伴平台整体订单管理需要同时看到旺咔商城的订单，操作仍回到旺咔后台。 */
async function getWangkaOrdersForGlobalAdmin(conn: any): Promise<any[]> {
  let rows: any[];
  try {
    const [result]: any = await conn.execute(
      `SELECT o.*, u.name AS user_name, u.username AS user_username, u.avatar AS user_avatar
       FROM wangka_orders o
       LEFT JOIN users u ON u.id=o.user_id
       WHERE o.deleted_at IS NULL
       ORDER BY o.created_at DESC LIMIT 1000`
    );
    rows = Array.isArray(result) ? result : [];
  } catch (error: any) {
    if (/doesn't exist|does not exist/i.test(String(error?.message || ""))) return [];
    throw error;
  }
  if (!rows.length) return [];

  const ids = rows.map((row) => Number(row.id)).filter((id) => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return [];
  const placeholders = ids.map(() => "?").join(",");
  const [itemRows]: any = await conn.execute(
    `SELECT * FROM wangka_order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
    ids
  );
  let walletRows: any[] = [];
  try {
    const [result]: any = await conn.execute(
      `SELECT order_id, asset_code, amount, cny_value
       FROM wangka_order_wallet_payments WHERE order_id IN (${placeholders}) ORDER BY order_id, asset_code`,
      ids
    );
    walletRows = Array.isArray(result) ? result : [];
  } catch {
    // 老环境可能还没有旺咔钱包支付表，订单仍然应该出现在全局列表里。
  }

  const itemsByOrder = new Map<number, any[]>();
  for (const item of Array.isArray(itemRows) ? itemRows : []) {
    const orderId = Number(item.order_id);
    const list = itemsByOrder.get(orderId) || [];
    list.push(item);
    itemsByOrder.set(orderId, list);
  }
  const walletByOrder = new Map<number, any[]>();
  for (const payment of walletRows) {
    const orderId = Number(payment.order_id);
    const list = walletByOrder.get(orderId) || [];
    list.push(payment);
    walletByOrder.set(orderId, list);
  }

  return rows.map((row) => {
    const orderId = Number(row.id);
    const items = itemsByOrder.get(orderId) || [];
    const walletPayments = (walletByOrder.get(orderId) || []).map((payment) => ({
      assetCode: String(payment.asset_code || ""),
      amount: String(payment.amount || "0"),
      cnyValue: String(payment.cny_value || "0"),
    }));
    const walletDeductUsdt = walletPayments
      .filter((payment) => payment.assetCode === "USDT")
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    const walletDeductCny = walletPayments.reduce(
      (sum, payment) => sum + Number(payment.cnyValue || 0),
      0
    );
    const sourceStatus = String(row.status || "");
    const ingredients = items.map((item) => ({
      kind: "limited_product",
      name: String(item.name || ""),
      productKey: String(item.product_key || ""),
      skuId: String(item.sku_id || ""),
      quantity: Number(item.qty || 0),
      unitLabel: "件",
      netContentText: String(item.name || ""),
      imageUrl: String(item.image_url || ""),
    }));
    return {
      id: orderId,
      source: "wangka",
      sourceStatus,
      sourceStatusLabel: WANGKA_GLOBAL_ORDER_STATUS_LABEL[sourceStatus] || sourceStatus,
      orderNo: String(row.order_no || ""),
      status: WANGKA_GLOBAL_ORDER_STATUS[sourceStatus] || "pending",
      totalPrice: Number(row.total_cny || 0),
      recipeName: String(items[0]?.name || "旺咔商品"),
      productImg: String(items[0]?.image_url || ""),
      ingredients: JSON.stringify(ingredients),
      receiverName: String(row.receiver_name || ""),
      receiverPhone: String(row.receiver_phone || ""),
      receiverAddress: String(row.receiver_address || ""),
      trackingNo: String(row.tracking_no || ""),
      trackingCompany: "",
      userNote: String(row.buyer_note || ""),
      adminNote: row.refund_reason ? `退款申请：${String(row.refund_reason)}` : "",
      userId: Number(row.user_id || 0),
      userName: String(row.user_name || ""),
      userUsername: String(row.user_username || ""),
      userAvatar: String(row.user_avatar || ""),
      // created_at 等由 Node 写入，存的是 UTC 时刻，保持原样由前端格式化；
      // shipped_at 由 SQL NOW() 写入，存的是北京时间，需要按 +08:00 解析。
      createdAt: row.created_at,
      paidAt: row.paid_at,
      shippedAt: mysqlDateToBeijingIso(row.shipped_at),
      completedAt: row.completed_at,
      walletPayments,
      walletDeductCny,
      walletDeductUsdt,
      invoiceRequest: null,
      commissionPreviewVisible: false,
      commissionTrigger: "not_eligible",
      wangkaAdminUrl: `/p/proj_cg22u3/admin?tab=orders&orderId=${orderId}`,
    };
  });
}

async function getAllOrders() {
  const conn = await getDbConnection();
  if (!conn) return [];
  try {
    const [rows]: any = await (conn as any).execute(
      `SELECT o.*, u.name AS userName, u.username AS userUsername, u.avatar AS userAvatar
       FROM miban_orders o
       LEFT JOIN users u ON u.id = o.userId
       ORDER BY o.createdAt DESC`
    );
    // 奖金预览入口按“当前商品开关”控制：管理员关闭某分类或规格后，
    // 既有相关订单也不再显示预览。这里只影响后台显示，不改写订单快照、钱包或已结算奖金。
    let currentStatesAvailable = false;
    const skuCommissionStates = new Map<string, boolean>();
    const categoryCommissionStates = new Map<string, boolean>();
    try {
      const [skuRows] = await (conn as any).execute(
        `SELECT product_key, sku_id, commission_enabled
         FROM miban_limited_sku_state`
      );
      const [categoryRows] = await (conn as any).execute(
        `SELECT brand, category, commission_enabled
         FROM miban_limited_category_commission_state`
      );
      for (const row of Array.isArray(skuRows) ? skuRows : []) {
        skuCommissionStates.set(
          `${row.product_key}:${row.sku_id}`,
          Number(row.commission_enabled) === 1
        );
      }
      for (const row of Array.isArray(categoryRows) ? categoryRows : []) {
        categoryCommissionStates.set(
          `${row.brand}:${row.category}`,
          Number(row.commission_enabled) === 1
        );
      }
      currentStatesAvailable = true;
    } catch {
      // 兼容管理表尚未初始化的旧环境：退回到订单自身的历史资格判断。
    }
    const productByKey = new Map(
      mibanLimitedProducts.map(product => [product.key, product])
    );

    const walletPayments = await readMibanOrderWalletPayments((Array.isArray(rows) ? rows : []).map((row: any) => Number(row.id)), conn);
    const invoiceRequests = await readMibanOrderInvoiceRequests((Array.isArray(rows) ? rows : []).map((row: any) => Number(row.id)), conn);
    const sellers = await readAuthorizedMibanOrderSellers((Array.isArray(rows) ? rows : []).map((row: any) => Number(row.id)), conn);
    const mibanOrders = (Array.isArray(rows) ? rows : []).map((o: any) => {
      const limitedLines = readLimitedProductLines(o);
      let commissionPreviewVisible = true;
      if (limitedLines.length > 0) {
        const snapshotBase = getLimitedOrderCommissionBaseCny(o);
        // 早期订单没有资格快照，或下单时本来就未参与奖金，一律不提供预览入口。
        commissionPreviewVisible =
          snapshotBase !== null &&
          snapshotBase > 0 &&
          o.commissionTrigger !== "not_eligible";
        // 若当前分类或任一已购规格被关闭，整张合单也不再显示奖金预览。
        if (commissionPreviewVisible && currentStatesAvailable) {
          commissionPreviewVisible = limitedLines.every(line => {
            const product = productByKey.get(line.productKey);
            return (
              Boolean(product) &&
              categoryCommissionStates.get(
                `${product!.brand}:${product!.category}`
              ) === true &&
              skuCommissionStates.get(`${line.productKey}:${line.skuId}`) ===
                true
            );
          });
        }
      }
      return {
        ...serializeOrder(o),
        walletPayments: walletPayments.get(Number(o.id)) ?? [],
        invoiceRequest: invoiceRequests.get(Number(o.id)) ?? null,
        seller: sellers.get(Number(o.id)) ?? unknownMibanSeller(),
        userName: null,
        userUsername: null,
        commissionPreviewVisible,
      };
    });
    const wangkaOrders = await getWangkaOrdersForGlobalAdmin(conn);
    return [...mibanOrders, ...wangkaOrders].sort((a: any, b: any) => {
      const aTime = new Date(a.createdAt || 0).getTime();
      const bTime = new Date(b.createdAt || 0).getTime();
      return bTime - aTime;
    });
  } finally {
    try {
      await (conn as any).end();
    } catch {}
  }
}

async function updateOrderStatus(
  id: number,
  status: "pending" | "confirmed" | "packing" | "shipped" | "delivered" | "cancelled",
  actorId: number,
  trackingNo?: string,
  trackingCompany?: string,
  adminNote?: string
) {
  if (status === "shipped" || trackingNo !== undefined || trackingCompany !== undefined) rejectLegacyFulfillment();
  await readyD08Phase2();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("DB not available");
  try {
    await (conn as any).beginTransaction();
    await assertMibanRootAdminCurrentRole(conn as any, actorId);
    await updateMibanAdminOrderStatusInTransaction(conn as any, id, status, adminNote);
    await syncMibanOrderOperationsInTransaction(conn as any, id, actorId, `admin-status:${id}:${randomUUID()}`);
    await (conn as any).commit();
  } catch (error) {
    try { await (conn as any).rollback(); } catch {}
    throw error;
  } finally { await closeLimitedStockTransactionConnection(conn); }
}

async function getAllCommissionConfigs() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(mibanCommissionConfig)
    .orderBy(mibanCommissionConfig.agentId);
}

async function setCommissionConfig(
  agentId: number | null,
  payoutRateMultiplier: number,
  note: string | undefined,
  updatedBy: number,
  planId?: number
) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  // commissionRate 字段保留但固定为0（已由 plan_id + payout_rate_multiplier 替代）
  const baseFields = {
    commissionRate: "0" as any,
    planId: planId ?? null,
    payoutRateMultiplier: payoutRateMultiplier.toString() as any,
    note,
    updatedBy,
  };
  if (agentId === null) {
    const [existing] = await db
      .select({ id: mibanCommissionConfig.id })
      .from(mibanCommissionConfig)
      .where(isNull(mibanCommissionConfig.agentId));
    if (existing) {
      await db
        .update(mibanCommissionConfig)
        .set(baseFields)
        .where(eq(mibanCommissionConfig.id, existing.id));
    } else {
      await db
        .insert(mibanCommissionConfig)
        .values({ agentId: null, ...baseFields });
    }
  } else {
    const [existing] = await db
      .select({ id: mibanCommissionConfig.id })
      .from(mibanCommissionConfig)
      .where(eq(mibanCommissionConfig.agentId, agentId));
    if (existing) {
      await db
        .update(mibanCommissionConfig)
        .set(baseFields)
        .where(eq(mibanCommissionConfig.id, existing.id));
    } else {
      await db.insert(mibanCommissionConfig).values({ agentId, ...baseFields });
    }
  }
}

async function deleteCommissionConfig(id: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db
    .delete(mibanCommissionConfig)
    .where(eq(mibanCommissionConfig.id, id));
}

async function getAgentCommissions(agentUserId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(mibanCommissions)
    .where(eq(mibanCommissions.agentId, agentUserId))
    .orderBy(desc(mibanCommissions.createdAt));
}

async function getAgentMonthlyStats(agentUserId: number) {
  const conn = await getDbConnection();
  if (!conn)
    return {
      totalCommission: 0,
      pendingCommission: 0,
      settledCommission: 0,
      orderCount: 0,
    };
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  try {
    const [rows] = (await (conn as any).execute(
      `SELECT
        COALESCE(SUM(commission_amount), 0) AS total,
        COALESCE(SUM(CASE WHEN status='pending' THEN commission_amount ELSE 0 END), 0) AS pending,
        COALESCE(SUM(CASE WHEN status='settled' THEN commission_amount ELSE 0 END), 0) AS settled,
        COUNT(*) AS orderCount
       FROM miban_commissions
       WHERE agent_id = ? AND created_at >= ?`,
      [agentUserId, monthStart]
    )) as any[];
    const r = Array.isArray(rows) ? rows[0] : rows;
    return {
      totalCommission: parseFloat(r?.total ?? "0"),
      pendingCommission: parseFloat(r?.pending ?? "0"),
      settledCommission: parseFloat(r?.settled ?? "0"),
      orderCount: Number(r?.orderCount ?? 0),
    };
  } catch (e) {
    console.warn("[miban] getAgentMonthlyStats failed:", (e as any)?.message);
    return {
      totalCommission: 0,
      pendingCommission: 0,
      settledCommission: 0,
      orderCount: 0,
    };
  }
}

// ─── 无限级分佣引擎（含直级奖压缩制） ────────────────────────────────────────────
async function triggerMultiLevelCommission(params: {
  orderId: number;
  orderNo: string;
  buyerUserId: number;
  orderAmount: number;
  ingredients?: { riceId: number; weightJin: number; percentage: number }[];
}) {
  const { orderId, orderNo, buyerUserId, orderAmount, ingredients } = params;
  const dbConn = await getDbConnection();
  if (!dbConn) return;

  // 1. 检查是否已经发过佣金（幂等保护）
  const [existRows] = await (dbConn as any).execute(
    `SELECT id FROM miban_commissions WHERE order_id = ? LIMIT 1`,
    [orderId]
  );
  if ((existRows as any[]).length > 0) {
    console.log(`[Commission] 订单 ${orderNo} 已发过佣金，跳过`);
    return;
  }

  // 2. 查找买家所属团队（通过推荐链往上找，看哪个祖先节点是某个团队的根节点）
  let teamPlanId: number | null = null;
  let teamMultiplier = 1.0;
  let teamId: number | null = null;
  let chainIds: number[] = [];
  try {
    // 获取买家的完整推荐链（最多20层）
    const [chainRows] = await (dbConn as any).execute(
      `
      WITH RECURSIVE chain AS (
        SELECT id, invited_by_user_id, 0 AS depth FROM users WHERE id = ?
        UNION ALL
        SELECT u.id, u.invited_by_user_id, c.depth + 1
        FROM users u INNER JOIN chain c ON u.id = c.invited_by_user_id
        WHERE c.depth < 20
      )
      SELECT id FROM chain ORDER BY depth ASC
    `,
      [buyerUserId]
    );
    chainIds = (chainRows as any[]).map((r: any) => r.id);

    if (chainIds.length > 0) {
      const ph = chainIds.map(() => "?").join(",");
      const [teamRows] = await (dbConn as any).execute(
        `SELECT id, commission_plan_id, COALESCE(payout_rate_multiplier, 1.0) AS multiplier
         FROM miban_teams WHERE root_user_id IN (${ph}) LIMIT 1`,
        chainIds
      );
      if ((teamRows as any[]).length > 0) {
        const team = (teamRows as any[])[0];
        teamId = team.id;
        teamPlanId = team.commission_plan_id;
        teamMultiplier = parseFloat(team.multiplier ?? "1");
      }
    }
  } catch (e: any) {
    console.warn("[Commission] 查找团队失败:", e?.message);
  }

  // 3. 获取制度层级配置（代数佣金）
  let planLevels: { levelIndex: number; rate: number }[] = [];
  // 3b. 获取直级奖配置（按职级天花板，压缩制）
  let rankBonusConfig: {
    rankIndex: number;
    rankName: string;
    bonusRate: number;
  }[] = [];
  // 3c. 获取分红配置
  let dividendRate = 0;
  let salesRate = 0;
  // 3d. 结算方式（auto=立即打款，manual=写pending等管理员确认）
  let planSettlement: "auto" | "manual" = "auto";

  if (teamPlanId) {
    try {
      const [lvRows] = await (dbConn as any).execute(
        `SELECT level_index, rate FROM miban_commission_plan_levels WHERE plan_id = ? ORDER BY level_index ASC`,
        [teamPlanId]
      );
      planLevels = (lvRows as any[]).map((r: any) => ({
        levelIndex: Number(r.level_index),
        rate: parseFloat(r.rate),
      }));
    } catch (e: any) {
      console.warn("[Commission] 获取层级配置失败:", e?.message);
    }

    // 获取直级奖配置（按 rank_index 升序）
    try {
      const [rankRows] = await (dbConn as any).execute(
        `SELECT rank_index, name, bonus_rate FROM miban_plan_ranks WHERE plan_id = ? ORDER BY rank_index ASC`,
        [teamPlanId]
      );
      rankBonusConfig = (rankRows as any[]).map((r: any) => ({
        rankIndex: Number(r.rank_index),
        rankName: String(r.name),
        bonusRate: parseFloat(r.bonus_rate ?? "0"),
      }));
    } catch (e: any) {
      console.warn("[Commission] 获取直级奖配置失败:", e?.message);
    }

    // 获取销售提成率和分红率
    try {
      const [planRows] = await (dbConn as any).execute(
        `SELECT sales_rate, dividend_rate, settlement FROM miban_commission_plans WHERE id = ? LIMIT 1`,
        [teamPlanId]
      );
      if ((planRows as any[]).length > 0) {
        salesRate = parseFloat((planRows as any[])[0]?.sales_rate ?? "0") || 0;
        dividendRate =
          parseFloat((planRows as any[])[0]?.dividend_rate ?? "0") || 0;
        planSettlement = (planRows as any[])[0]?.settlement ?? "auto";
      }
    } catch (e: any) {
      console.warn("[Commission] 获取制度基本配置失败:", e?.message);
    }
  }

  // 如果没有制度层级，走全局兜底配置
  if (planLevels.length === 0) {
    // 兜底：读取全局配置的 plan_id + payout_rate_multiplier
    try {
      const [cfgRows] = await (dbConn as any).execute(
        `SELECT plan_id, COALESCE(payout_rate_multiplier, 1.0) AS multiplier FROM miban_commission_config WHERE agent_id IS NULL LIMIT 1`
      );
      if ((cfgRows as any[]).length > 0) {
        const fallbackPlanId = (cfgRows as any[])[0].plan_id;
        const fallbackMultiplier = parseFloat(
          (cfgRows as any[])[0].multiplier ?? "1"
        );
        if (fallbackPlanId) {
          // 用兜底制度的拨出系数覆盖 teamMultiplier
          teamMultiplier = fallbackMultiplier;
          // 读取制度层级
          const [lvFb] = await (dbConn as any).execute(
            `SELECT level_index, rate FROM miban_commission_plan_levels WHERE plan_id = ? ORDER BY level_index ASC`,
            [fallbackPlanId]
          );
          planLevels = (lvFb as any[]).map((r: any) => ({
            levelIndex: Number(r.level_index),
            rate: parseFloat(r.rate),
          }));
          // 读取直级奖
          const [rkFb] = await (dbConn as any).execute(
            `SELECT rank_index, name, bonus_rate FROM miban_plan_ranks WHERE plan_id = ? ORDER BY rank_index ASC`,
            [fallbackPlanId]
          );
          rankBonusConfig = (rkFb as any[]).map((r: any) => ({
            rankIndex: Number(r.rank_index),
            rankName: String(r.name),
            bonusRate: parseFloat(r.bonus_rate ?? "0"),
          }));
          // 读取兜底制度的 settlement
          const [planFb] = await (dbConn as any).execute(
            `SELECT settlement FROM miban_commission_plans WHERE id = ? LIMIT 1`,
            [fallbackPlanId]
          );
          planSettlement = (planFb as any[])[0]?.settlement ?? "auto";
          console.log(
            `[Commission] 订单 ${orderNo} 走兜底制度 plan_id=${fallbackPlanId} multiplier=${fallbackMultiplier} settlement=${planSettlement}`
          );
        }
      }
    } catch (e: any) {
      console.warn("[Commission] 读取兜底配置失败:", e?.message);
    }
  }

  if (planLevels.length === 0 && rankBonusConfig.length === 0) {
    console.log(`[Commission] 订单 ${orderNo} 无制度层级配置，跳过分佣`);
    return;
  }

  // ── 计算拨出池：按每种米的 total_payout_rate 加权 ──────────────────────────────
  // 如果 ingredients 有效且有 riceId，则按产品拨出系数计算拨出池
  // 否则 payoutPool = orderAmount（向后兼容，等同于拨出系数100%）
  let payoutPool = orderAmount;
  try {
    if (ingredients && ingredients.length > 0) {
      const riceIds = [
        ...new Set(ingredients.filter(i => i.riceId > 0).map(i => i.riceId)),
      ];
      if (riceIds.length > 0) {
        const ph = riceIds.map(() => "?").join(",");
        const [rateRows2] = (await (dbConn as any).execute(
          `SELECT id, COALESCE(total_payout_rate, 0) AS payout_rate FROM miban_rice_catalog WHERE id IN (${ph})`,
          riceIds
        )) as [any[], any];
        const rateMap: Record<number, number> = {};
        for (const r of rateRows2 as any[])
          rateMap[Number(r.id)] = parseFloat(r.payout_rate ?? "0");
        // 按每种米的金额比例加权计算拨出池
        let poolSum = 0;
        for (const ing of ingredients) {
          if (ing.riceId <= 0) continue;
          const rate = rateMap[ing.riceId] ?? 0;
          const ingAmount = orderAmount * (ing.percentage / 100);
          poolSum += ingAmount * rate;
        }
        if (poolSum > 0) {
          payoutPool = parseFloat(poolSum.toFixed(2));
          console.log(
            `[Commission] 订单 ${orderNo} 拨出池: ¥${payoutPool} (订单总额 ¥${orderAmount})`
          );
        } else {
          // 所有米种拨出系数为0，不分佣
          console.log(
            `[Commission] 订单 ${orderNo} 所有米种拨出系数为0，跳过分佣`
          );
          return;
        }
      }
    }
  } catch (e: any) {
    console.error("[Commission] 拨出池计算失败，使用订单全额:", e?.message);
  }

  // 查询下单时锁定的 CNY/USDT 汇率（兜底用 7.2）
  let cnyRate = 6.7;
  try {
    const [rateRows] = (await (dbConn as any).execute(
      `SELECT usdtCnyRateAtOrder FROM miban_orders WHERE id = ? LIMIT 1`,
      [orderId]
    )) as any[];
    cnyRate =
      parseFloat((rateRows as any[])[0]?.usdtCnyRateAtOrder ?? "6.7") || 6.7;
  } catch {
    /* 用默认值 */
  }

  // ── 辅助函数：写入佣金（manual时写pending不打款，auto时立即结算打款） ──────────
  async function settleCommission(
    agentId: number,
    commCny: number,
    levelIdx: number,
    note: string
  ) {
    if (commCny <= 0) return;
    const isManual = planSettlement === "manual";
    const status = isManual ? "pending" : "settled";
    const commUsdt = parseFloat((commCny / cnyRate).toFixed(6));
    await (dbConn as any).execute(
      `INSERT INTO miban_commissions (agent_id, order_id, order_no, buyer_id, buyer_user_id, order_amount, commission_rate, commission_amount, status, team_id, level_index)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        agentId,
        orderId,
        orderNo,
        buyerUserId,
        buyerUserId,
        orderAmount.toFixed(2),
        (commCny / orderAmount).toFixed(4),
        commCny.toFixed(2),
        status,
        teamId,
        levelIdx,
      ]
    );
    if (!isManual) {
      await addUserBalance(
        agentId,
        commUsdt,
        "commission",
        orderId,
        `${note} +${commUsdt.toFixed(4)} USDT (¥${commCny.toFixed(2)})`
      );
      console.log(
        `[Commission] ${note} agentId=${agentId} +${commUsdt.toFixed(4)} USDT (¥${commCny.toFixed(2)})`
      );
    } else {
      console.log(
        `[Commission][待结算] ${note} agentId=${agentId} ¥${commCny.toFixed(2)} (需管理员手动结算)`
      );
    }
  }

  // 4. 代数佣金：沿推荐链逐层发放
  let currentUserId: number | null = buyerUserId;
  let totalGenCny = 0;

  for (const level of planLevels) {
    const [parentRows] = (await (dbConn as any).execute(
      `SELECT invited_by_user_id FROM users WHERE id = ? LIMIT 1`,
      [currentUserId]
    )) as [any[], any];
    const parentId: number | null =
      (parentRows as any[])[0]?.invited_by_user_id ?? null;
    if (!parentId) break;

    const commCny = parseFloat(
      (payoutPool * level.rate * teamMultiplier).toFixed(2)
    );
    if (commCny > 0) {
      try {
        await settleCommission(
          parentId,
          commCny,
          level.levelIndex,
          `米伴代数佣金 第${level.levelIndex}层 订单#${orderNo}`
        );
        totalGenCny += commCny;
      } catch (e: any) {
        console.error(
          `[Commission] 代数佣金第${level.levelIndex}层失败:`,
          e?.message
        );
      }
    }
    currentUserId = parentId;
  }

  // 5. 直级奖（压缩制）：按职级天花板差额计算
  // 规则：每个上级拿「自己职级天花板 - 下方最近有资格人的职级天花板」的差额
  // 遇同级截断（同级不再往上传递）
  if (rankBonusConfig.length > 0) {
    try {
      // 构建推荐链（买家→上级1→上级2→...），每人带职级
      const upChain: {
        userId: number;
        rankIndex: number;
        bonusRate: number;
      }[] = [];
      let cur: number | null = buyerUserId;
      while (cur) {
        const [uRows] = (await (dbConn as any).execute(
          `SELECT invited_by_user_id, COALESCE(miban_rank_index, 1) AS rank_idx FROM users WHERE id = ? LIMIT 1`,
          [cur]
        )) as [any[], any];
        const uRow = (uRows as any[])[0] as any;
        if (!uRow) break;
        const parentId2: number | null = uRow.invited_by_user_id ?? null;
        if (!parentId2) break;
        const rankIdx = Number(uRow.rank_idx ?? 1);
        const rankCfg = rankBonusConfig.find(r => r.rankIndex === rankIdx);
        const bonusRate = rankCfg?.bonusRate ?? 0;
        upChain.push({ userId: parentId2, rankIndex: rankIdx, bonusRate });
        cur = parentId2;
        if (upChain.length >= 20) break; // 安全截断
      }

      // 压缩制计算：从买家往上遍历，记录「已分配天花板」
      // 买家自己的天花板（通常是0，因为买家不参与直级奖）
      let allocatedRate = 0; // 已分配出去的天花板比例
      let prevRankIdx = 0; // 上一个有资格人的职级

      for (let i = 0; i < upChain.length; i++) {
        const person = upChain[i];
        const myRate = person.bonusRate;
        if (myRate <= allocatedRate) continue; // 天花板不超过已分配，跳过（被压缩）

        const diff = parseFloat((myRate - allocatedRate).toFixed(4));
        const commCny = parseFloat(
          (payoutPool * diff * teamMultiplier).toFixed(2)
        );

        if (commCny > 0) {
          try {
            await settleCommission(
              person.userId,
              commCny,
              100 + i, // level_index 100+ 表示直级奖
              `米伴直级奖 ${person.bonusRate * 100}%档(差额${(diff * 100).toFixed(1)}%) 订单#${orderNo}`
            );
          } catch (e: any) {
            console.error(
              `[Commission] 直级奖失败 userId=${person.userId}:`,
              e?.message
            );
          }
        }

        allocatedRate = myRate;
        // 遇同级截断：如果下一个人职级 >= 当前人职级，停止
        if (
          i + 1 < upChain.length &&
          upChain[i + 1].rankIndex >= person.rankIndex
        ) {
          console.log(`[Commission] 直级奖：遇同级(${person.rankIndex})截断`);
          break;
        }
      }
    } catch (e: any) {
      console.error("[Commission] 直级奖计算失败:", e?.message);
    }
  }

  // 6. 分红：米庄(rank_index=4)及以上解锁，固定比例
  if (dividendRate > 0) {
    try {
      // 查找推荐链中所有米庄及以上用户
      if (chainIds.length > 0) {
        const ph2 = chainIds.map(() => "?").join(",");
        const [divUsers] = await (dbConn as any).execute(
          `SELECT id FROM users WHERE id IN (${ph2}) AND COALESCE(miban_rank_index, 1) >= 4`,
          chainIds
        );
        for (const divUser of divUsers as any[]) {
          const divCny = parseFloat(
            (payoutPool * dividendRate * teamMultiplier).toFixed(2)
          );
          if (divCny > 0) {
            try {
              await settleCommission(
                divUser.id,
                divCny,
                200, // level_index 200 表示分红
                `米伴分红 ${dividendRate * 100}% 订单#${orderNo}`
              );
            } catch (e: any) {
              console.error(
                `[Commission] 分红失败 userId=${divUser.id}:`,
                e?.message
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.error("[Commission] 分红计算失败:", e?.message);
    }
  }

  console.log(`[Commission] 订单 ${orderNo} 全部分佣完成`);
}

async function getAllAgentStats() {
  const db = await getDb();
  if (!db) return [];
  const agents = await db
    .select({
      id: users.id,
      name: users.name,
      inviteCount: users.inviteCount,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.mibanRole, "parent"));
  const result = await Promise.all(
    agents.map(async agent => {
      const commRows = await db
        .select()
        .from(mibanCommissions)
        .where(eq(mibanCommissions.agentId, agent.id));
      const total = commRows.reduce(
        (s, r) => s + Number(r.commissionAmount),
        0
      );
      const pending = commRows
        .filter(r => r.status === "pending")
        .reduce((s, r) => s + Number(r.commissionAmount), 0);
      return {
        ...agent,
        totalCommission: total,
        pendingCommission: pending,
        orderCount: commRows.length,
      };
    })
  );
  return result;
}

async function getAllUsers(targetUserId?: number) {
  // 使用原生 SQL，避免 Drizzle ORM 列名映射问题（生产库用 snake_case，schema 用 camelCase）
  const conn = await getDbConnection();
  if (!conn) {
    if (targetUserId !== undefined) throw new Error("数据库不可用，钱包快照读取失败");
    return [];
  }
  try {
    // 步骤1: 查询用户基本信息（使用生产库实际列名）
    // 单用户快照只缩小查询范围，后续余额和冻结口径与全局列表完全共用。
    const [userRows] = (await (conn as any).execute(
      `SELECT
        u.id, u.name, u.username, u.openId, u.role, u.avatar,
        u.miban_role AS mibanRole,
        COALESCE(u.miban_rank_index, 1) AS mibanRankIndex,
        u.invite_code AS inviteCode,
        u.invite_count AS inviteCount,
        u.invited_by_user_id AS invitedByUserId,
        u.createdAt, u.lastSignedIn,
        u.balance, u.points
       FROM users u
       ${targetUserId !== undefined ? "WHERE u.id = ?" : ""}
       ORDER BY u.createdAt DESC`,
      targetUserId !== undefined ? [targetUserId] : []
    )) as any[];
    const userList: any[] = Array.isArray(userRows) ? userRows : [];
    if (userList.length === 0) return [];
    const ids = userList.map((u: any) => u.id);
    const placeholders = ids.map(() => "?").join(",");

    // 步骤2: 订单数量
    const orderCountMap = new Map<number, number>();
    const orderAmountMap = new Map<number, number>();
    const lastOrderAtMap = new Map<number, string | null>();
    try {
      const [orderRows] = (await (conn as any).execute(
        `SELECT userId,
                COUNT(*) AS orderCount,
                COALESCE(SUM(CASE WHEN status <> 'cancelled' THEN totalPrice ELSE 0 END), 0) AS orderAmount,
                MAX(createdAt) AS lastOrderAt
           FROM miban_orders
          WHERE userId IN (${placeholders})
          GROUP BY userId`,
        ids
      )) as any[];
      for (const r of Array.isArray(orderRows) ? orderRows : []) {
        const userId = Number(r.userId);
        orderCountMap.set(userId, Number(r.orderCount));
        orderAmountMap.set(userId, Number(r.orderAmount ?? 0));
        lastOrderAtMap.set(userId, r.lastOrderAt ?? null);
      }
    } catch (e) {
      if (targetUserId !== undefined) throw e;
      console.warn(
        "[miban] getAllUsers: miban_orders query failed:",
        (e as any)?.message
      );
    }

    // 步骤3: USDT 余额
    let usdtMap = new Map<number, number>();
    try {
      const [usdtRows] = (await (conn as any).execute(
        `SELECT u.id AS userId,
          COALESCE(u.balance, 0) + COALESCE(m.manualSum, 0) AS usdtBalance
         FROM users u
         LEFT JOIN (
           SELECT user_id, SUM(amount) AS manualSum
            FROM af_manual_balances
            WHERE user_id IN (${placeholders})
              AND COALESCE(note, '') NOT LIKE '[CNY]%'
              AND COALESCE(note, '') NOT LIKE '[BALANCE_BASE]%'
            GROUP BY user_id
         ) m ON m.user_id = u.id
         WHERE u.id IN (${placeholders})`,
        [...ids, ...ids]
      )) as any[];
      for (const r of Array.isArray(usdtRows) ? usdtRows : []) {
        usdtMap.set(
          Number(r.userId),
          parseFloat(r.usdtBalance?.toString() || "0")
        );
      }
    } catch (e) {
      if (targetUserId !== undefined) throw e;
      console.warn(
        "[miban] getAllUsers: USDT balance query failed:",
        (e as any)?.message
      );
    }

    // 步骤4: CNY 余额（统一读取实际调账写入的 cny_balance 字段）
    let cnyMap = new Map<number, number>();
    try {
      const [cnyRows] = (await (conn as any).execute(
        `SELECT u.id AS userId,
          COALESCE(u.cny_balance, 0) + COALESCE(c.cnySum, 0) AS cnyBalance
         FROM users u
         LEFT JOIN (
           SELECT user_id, SUM(amount) AS cnySum
           FROM af_manual_balances
           WHERE user_id IN (${placeholders}) AND note LIKE '[CNY]%'
           GROUP BY user_id
         ) c ON c.user_id = u.id
         WHERE u.id IN (${placeholders})`,
        [...ids, ...ids]
      )) as any[];
      for (const r of Array.isArray(cnyRows) ? cnyRows : []) {
        cnyMap.set(
          Number(r.userId),
          parseFloat(r.cnyBalance?.toString() || "0")
        );
      }
    } catch (e) {
      if (targetUserId !== undefined) throw e;
      console.warn(
        "[miban] getAllUsers: CNY balance query failed:",
        (e as any)?.message
      );
    }

    // 步骤5：法币冻结不改变总余额，只占用可用额。这里按当前用户批量汇总，
    // 避免管理员调账页在选择用户后再产生逐人查询。
    const fundingFrozenMap = new Map<
      number,
      { usdtFrozen: number; cnyFrozen: number }
    >();
    try {
      const [frozenRows] = (await (conn as any).execute(
        `SELECT h.user_id AS userId,
                h.asset_code AS assetCode,
                COALESCE(SUM(GREATEST(0, h.amount - COALESCE(h.released_amount, 0))), 0) AS frozen
           FROM ai_wallet_project_holds h
          WHERE h.user_id IN (${placeholders})
            AND h.asset_code IN ('USDT', 'CNY')
            AND h.status = 'active'
          GROUP BY h.user_id, h.asset_code`,
        ids
      )) as any[];
      for (const row of Array.isArray(frozenRows) ? frozenRows : []) {
        const userId = Number(row.userId);
        if (!Number.isInteger(userId) || userId <= 0) continue;
        const current = fundingFrozenMap.get(userId) ?? {
          usdtFrozen: 0,
          cnyFrozen: 0,
        };
        const frozen = Math.max(0, parseFloat(row.frozen?.toString() || "0"));
        if (String(row.assetCode).toUpperCase() === "USDT")
          current.usdtFrozen = frozen;
        if (String(row.assetCode).toUpperCase() === "CNY")
          current.cnyFrozen = frozen;
        fundingFrozenMap.set(userId, current);
      }
    } catch (e) {
      if (targetUserId !== undefined) throw e;
      // 钱包冻结台账尚未初始化或临时不可用时，不影响既有调账与余额读取。
      console.warn(
        "[miban] getAllUsers: funding freeze query failed:",
        (e as any)?.message
      );
    }

    // 步骤6：第二阶段独立数字资产余额。只返回实际非零余额，避免在管理和用户端
    // 制造一排 0.0000 的空资产；失败不影响既有 CNY / USDT 管理能力。
    let multiAssetMap = new Map<number, any[]>();
    try {
      multiAssetMap = await getMultiAssetBalancesForUsers(ids);
    } catch (e) {
      if (targetUserId !== undefined) throw e;
      console.warn(
        "[miban] getAllUsers: multi-asset balance query failed:",
        (e as any)?.message
      );
    }

    return userList.map((u: any) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      avatar: u.avatar ?? null,
      openId: u.openId,
      role: u.role,
      mibanRole: u.mibanRole ?? "baby",
      mibanRankIndex: Number(u.mibanRankIndex ?? 1),
      inviteCode: u.inviteCode,
      inviteCount: u.inviteCount ?? 0,
      invitedByUserId: u.invitedByUserId,
      createdAt: u.createdAt,
      lastSignedIn: u.lastSignedIn,
      balance: u.balance,
      points: u.points ?? 0,
      orderCount: orderCountMap.get(u.id) ?? 0,
      orderAmount: orderAmountMap.get(u.id) ?? 0,
      lastOrderAt: lastOrderAtMap.get(u.id) ?? null,
      usdtBalance: usdtMap.get(u.id) ?? parseFloat(String(u.balance ?? "0")),
      cnyBalance: cnyMap.get(u.id) ?? 0,
      usdtFrozen: fundingFrozenMap.get(Number(u.id))?.usdtFrozen ?? 0,
      cnyFrozen: fundingFrozenMap.get(Number(u.id))?.cnyFrozen ?? 0,
      multiAssetBalances: multiAssetMap.get(Number(u.id)) ?? [],
    }));
  } catch (e) {
    console.error("[miban] getAllUsers failed:", (e as any)?.message);
    if (targetUserId !== undefined) throw e;
    return [];
  }
}

/**
 * 为全局流水当前页的 USDT 记录重建“调后余额”。
 * 口径严格对齐 afGetMyRechargeHistory：已完成充值、非 CNY/基础余额的手动调账、
 * 去重后的旧 balance_history 三类事件按时间正序累计。该查询按当前页用户批量执行，
 * 绝不影响全局流水本身的分页返回。
 */
async function getUnifiedUsdtBalanceAfterByHistoryId(
  conn: any,
  userIds: number[]
) {
  const result = new Map<number, number>();
  const ids = Array.from(
    new Set(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0))
  );
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => "?").join(",");
  try {
    const [rechargeRows] = (await conn.execute(
      `SELECT r.id AS order_id, r.user_id, h.id AS history_id, h.amount AS actual_amount,
              COALESCE(r.completed_at, r.created_at) AS occurred_at
       FROM recharge_orders r
       INNER JOIN balance_history h ON h.user_id = r.user_id
         AND h.type = 'recharge' AND h.related_id = r.id
       WHERE r.user_id IN (${placeholders}) AND r.status = 'completed'
       ORDER BY COALESCE(r.completed_at, r.created_at) ASC, r.id ASC`,
      ids
    )) as any[];
    const [manualRows] = (await conn.execute(
      `SELECT id, user_id, amount, note, created_at
       FROM af_manual_balances
       WHERE user_id IN (${placeholders})
         AND note NOT LIKE '[CNY]%'
         AND note NOT LIKE '[BALANCE_BASE]%'
         AND COALESCE(note, '') NOT LIKE '[AF52本金冻结迁移-%'
       ORDER BY created_at ASC, id ASC`,
      ids
    )) as any[];
    const [historyRows] = (await conn.execute(
      `SELECT id, user_id, amount, type, currency, related_id, description, created_at
       FROM balance_history
       WHERE user_id IN (${placeholders})
         AND (currency IS NULL OR currency = '' OR UPPER(currency) = 'USDT')
         AND (type <> 'withdraw' OR related_id IS NULL)
       ORDER BY created_at ASC, id ASC`,
      ids
    )) as any[];
    const rechargeList = Array.isArray(rechargeRows) ? rechargeRows : [];
    const manualList = Array.isArray(manualRows) ? manualRows : [];
    const historyList = Array.isArray(historyRows) ? historyRows : [];
    const toMs = (value: unknown) => new Date(String(value)).getTime();

    for (const userId of ids) {
      type BalanceEvent = {
        key: string;
        amount: number;
        createdAt: unknown;
        historyId?: number;
      };
      const userRecharges: BalanceEvent[] = rechargeList
        .filter((row: any) => Number(row.user_id) === userId)
        .map((row: any) => ({
          key: `r_${row.order_id}`,
          amount: Number(row.actual_amount ?? 0),
          createdAt: row.occurred_at,
          historyId: Number(row.history_id),
        }));
      const userManuals: BalanceEvent[] = manualList
        .filter((row: any) => Number(row.user_id) === userId)
        .map((row: any) => ({
          key: `m_${row.id}`,
          amount: Number(row.amount ?? 0),
          createdAt: row.created_at,
        }));
      const duplicateHistoryToManualKey = new Map<number, string>();
      const userHistory: BalanceEvent[] = historyList
        .filter((row: any) => Number(row.user_id) === userId)
        .filter(
          (row: any) =>
            !(String(row.type) === "recharge" && row.related_id != null)
        )
        .filter(
          (row: any) =>
            !String(row.description ?? "").includes("[迁移自af_manual_balances")
        )
        .filter((row: any) => {
          const matchingManual = userManuals.find(
            manual =>
              Math.abs(toMs(manual.createdAt) - toMs(row.created_at)) <= 2000 &&
              Math.abs(
                Math.abs(manual.amount) - Math.abs(Number(row.amount ?? 0))
              ) < 0.001
          );
          if (matchingManual)
            duplicateHistoryToManualKey.set(Number(row.id), matchingManual.key);
          return !matchingManual;
        })
        .map((row: any) => ({
          key: `bh_${row.id}`,
          amount: Number(row.amount ?? 0),
          createdAt: row.created_at,
          historyId: Number(row.id),
        }));
      const merged = [...userRecharges, ...userManuals, ...userHistory].sort(
        (a, b) => toMs(a.createdAt) - toMs(b.createdAt)
      );
      let running = 0;
      const balanceByKey = new Map<string, number>();
      for (const item of merged) {
        running += item.amount;
        const balanceAfter = Number(running.toFixed(8));
        balanceByKey.set(item.key, balanceAfter);
        if (item.historyId != null) result.set(item.historyId, balanceAfter);
      }
      for (const [historyId, manualKey] of Array.from(
        duplicateHistoryToManualKey.entries()
      )) {
        const balanceAfter = balanceByKey.get(manualKey);
        if (balanceAfter != null) result.set(historyId, balanceAfter);
      }
    }
  } catch (error) {
    // 单页重建失败时仍返回流水，前端会对该行显示“暂不可用”而不是旧快照。
    console.warn(
      "[miban] unified global wallet balance reconstruction failed:",
      (error as any)?.message
    );
  }
  return result;
}

/**
 * 为全局钱包流水的当前页重建每笔 USDT 事件后的累计余额。
 *
 * 全局流水不能只查询 balance_history：谷底增筹下单、卖出结算、管理费、撤单退款等
 * 已实际影响钱包的事件主要写在 af_manual_balances。此函数与用户流水采用同一三源合并
 * 原则：已完成充值、非基础余额的 af_manual_balances、去重后的 balance_history。
 */
async function getUnifiedWalletBalanceAfterByEventKey(
  conn: any,
  userIds: number[]
) {
  const result = new Map<string, number>();
  const ids = Array.from(
    new Set(userIds.map(Number).filter(id => Number.isInteger(id) && id > 0))
  );
  if (ids.length === 0) return result;
  const placeholders = ids.map(() => "?").join(",");
  try {
    const [rechargeRows] = (await conn.execute(
      `SELECT r.id AS order_id, r.user_id, h.id AS history_id, h.amount AS actual_amount,
              COALESCE(r.completed_at, r.created_at) AS occurred_at
       FROM recharge_orders r
       INNER JOIN balance_history h ON h.user_id = r.user_id
         AND h.type = 'recharge' AND h.related_id = r.id
       WHERE r.user_id IN (${placeholders}) AND r.status = 'completed'
       ORDER BY COALESCE(r.completed_at, r.created_at) ASC, r.id ASC`,
      ids
    )) as any[];
    const [manualRows] = (await conn.execute(
      `SELECT id, user_id, amount, created_at
       FROM af_manual_balances
       WHERE user_id IN (${placeholders})
         AND COALESCE(note, '') NOT LIKE '[CNY]%'
         AND COALESCE(note, '') NOT LIKE '[BALANCE_BASE]%'
         AND COALESCE(note, '') NOT LIKE '[AF52本金冻结迁移-%'
       ORDER BY created_at ASC, id ASC`,
      ids
    )) as any[];
    const [historyRows] = (await conn.execute(
      `SELECT id, user_id, amount, type, currency, related_id, description, created_at
       FROM balance_history
       WHERE user_id IN (${placeholders})
         AND (currency IS NULL OR currency = '' OR UPPER(currency) = 'USDT')
       ORDER BY created_at ASC, id ASC`,
      ids
    )) as any[];
    const rechargeList = Array.isArray(rechargeRows) ? rechargeRows : [];
    const manualList = Array.isArray(manualRows) ? manualRows : [];
    const historyList = Array.isArray(historyRows) ? historyRows : [];
    const toMs = (value: unknown) => new Date(String(value)).getTime();

    for (const userId of ids) {
      type WalletEvent = { key: string; amount: number; createdAt: unknown };
      const userRecharges: WalletEvent[] = rechargeList
        .filter((row: any) => Number(row.user_id) === userId)
        .map((row: any) => ({
          key: `r_${row.order_id}`,
          amount: Number(row.actual_amount ?? 0),
          createdAt: row.occurred_at,
        }));
      const userManuals: WalletEvent[] = manualList
        .filter((row: any) => Number(row.user_id) === userId)
        .map((row: any) => ({
          key: `m_${row.id}`,
          amount: Number(row.amount ?? 0),
          createdAt: row.created_at,
        }));
      const userHistory: WalletEvent[] = historyList
        .filter((row: any) => Number(row.user_id) === userId)
        // 已完成充值在上面以 recharge_orders 的实际到账金额呈现，避免同一笔重复。
        .filter(
          (row: any) =>
            !(String(row.type) === "recharge" && row.related_id != null)
        )
        .filter(
          (row: any) =>
            !String(row.description ?? "").includes("[迁移自af_manual_balances")
        )
        .filter(
          (row: any) =>
            !userManuals.some(
              manual =>
                Math.abs(toMs(manual.createdAt) - toMs(row.created_at)) <=
                  2000 &&
                Math.abs(
                  Math.abs(manual.amount) - Math.abs(Number(row.amount ?? 0))
                ) < 0.001
            )
        )
        .map((row: any) => ({
          key: `bh_${row.id}`,
          amount: Number(row.amount ?? 0),
          createdAt: row.created_at,
        }));
      const merged = [...userRecharges, ...userManuals, ...userHistory].sort(
        (a, b) => toMs(a.createdAt) - toMs(b.createdAt)
      );
      let running = 0;
      for (const item of merged) {
        running += item.amount;
        result.set(item.key, Number(running.toFixed(8)));
      }
    }
  } catch (error) {
    // 单页余额重建失败时仍返回全部流水；前端将显示该条原始余额或“暂不可用”。
    console.warn(
      "[miban] unified global wallet event balance reconstruction failed:",
      (error as any)?.message
    );
  }
  return result;
}

/**
 * 以当前统一钱包余额倒推每日结束时的余额。
 *
 * 余额表的 USDT 口径为 users.balance + 非 CNY / 非 [BALANCE_BASE] 的手动账本；
 * CNY 口径为 users.cny_balance + [CNY] 手动账本。这里按同一口径使用当前余额减去
 * 后续真实变动，因此无需把历史数据库快照当作唯一事实，也不会把辅助日志重复计入。
 */
async function getWalletDailyBalanceTrend(
  conn: any,
  daysInput: number,
  userId?: number
) {
  const days = Math.max(7, Math.min(70, Math.floor(Number(daysInput) || 30)));
  const normalizedUserId =
    Number.isInteger(Number(userId)) && Number(userId) > 0
      ? Number(userId)
      : null;
  const userWhereSql = normalizedUserId ? "WHERE u.id = ?" : "";
  const [currentRows] = (await conn.execute(
    `SELECT
       COALESCE(SUM(COALESCE(u.balance, 0) + COALESCE(usdt_manual.manual_sum, 0)), 0) AS usdt_balance,
       COALESCE(SUM(COALESCE(u.cny_balance, 0) + COALESCE(cny_manual.manual_sum, 0)), 0) AS cny_balance
     FROM users u
     LEFT JOIN (
       SELECT user_id, SUM(amount) AS manual_sum
       FROM af_manual_balances
       WHERE COALESCE(note, '') NOT LIKE '[CNY]%'
         AND COALESCE(note, '') NOT LIKE '[BALANCE_BASE]%'
       GROUP BY user_id
     ) usdt_manual ON usdt_manual.user_id = u.id
     LEFT JOIN (
       SELECT user_id, SUM(amount) AS manual_sum
       FROM af_manual_balances
       WHERE COALESCE(note, '') LIKE '[CNY]%'
       GROUP BY user_id
     ) cny_manual ON cny_manual.user_id = u.id
     ${userWhereSql}`,
    normalizedUserId ? [normalizedUserId] : []
  )) as any[];
  const current = Array.isArray(currentRows) ? currentRows[0] : currentRows;
  const currentUsdt = Number(current?.usdt_balance ?? 0);
  const currentCny = Number(current?.cny_balance ?? 0);
  // 数字资产总持有 = 可用 + 担保冻结。担保锁定只在两者间搬移，不改变该币种总资产。
  const currentMultiAssets: Record<string, number> = {};
  try {
    const [multiAssetRows] = (await conn.execute(
      `SELECT UPPER(asset_code) AS asset_code,
              COALESCE(SUM(COALESCE(available_balance, 0) + COALESCE(frozen_balance, 0)), 0) AS total_balance
         FROM ai_wallet_asset_balances
         ${normalizedUserId ? "WHERE user_id = ?" : ""}
        GROUP BY UPPER(asset_code)`,
      normalizedUserId ? [normalizedUserId] : []
    )) as any[];
    for (const row of Array.isArray(multiAssetRows) ? multiAssetRows : []) {
      const assetCode = String(row?.asset_code ?? "")
        .trim()
        .toUpperCase();
      const total = Number(row?.total_balance ?? 0);
      if (assetCode && Number.isFinite(total))
        currentMultiAssets[assetCode] = total;
    }
  } catch (error: any) {
    // 兼容数字资产表尚未初始化的旧环境；USDT / 人民币趋势仍可正常返回。
    console.warn(
      "[miban] load multi-asset wallet trend balances failed:",
      error?.message
    );
  }

  // 与全局流水和用户流水相同的三源合并去重规则：实际充值、业务/手动账本、未重复的旧余额流水。
  const usdtEventsSql = `
    SELECT r.user_id, h.amount, COALESCE(r.completed_at, r.created_at) AS created_at
    FROM recharge_orders r
    INNER JOIN balance_history h ON h.user_id = r.user_id
      AND h.type = 'recharge' AND h.related_id = r.id
    WHERE r.status = 'completed'
    UNION ALL
    SELECT m.user_id, m.amount, m.created_at
    FROM af_manual_balances m
    WHERE COALESCE(m.note, '') NOT LIKE '[CNY]%'
      AND COALESCE(m.note, '') NOT LIKE '[BALANCE_BASE]%'
      AND COALESCE(m.note, '') NOT LIKE '[AF52本金冻结迁移-%'
    UNION ALL
    SELECT bh.user_id, bh.amount, bh.created_at
    FROM balance_history bh
    WHERE NOT (bh.type = 'recharge' AND bh.related_id IS NOT NULL)
      AND (bh.currency IS NULL OR bh.currency = '' OR UPPER(bh.currency) = 'USDT')
      AND COALESCE(bh.description, '') NOT LIKE '%[迁移自af_manual_balances%'
      AND NOT (
        (bh.currency IS NULL OR bh.currency = '' OR UPPER(bh.currency) = 'USDT')
        AND EXISTS (
          SELECT 1 FROM af_manual_balances duplicate_manual
          WHERE duplicate_manual.user_id = bh.user_id
            AND COALESCE(duplicate_manual.note, '') NOT LIKE '[CNY]%'
            AND COALESCE(duplicate_manual.note, '') NOT LIKE '[BALANCE_BASE]%'
            AND ABS(TIMESTAMPDIFF(SECOND, duplicate_manual.created_at, bh.created_at)) <= 2
            AND ABS(ABS(duplicate_manual.amount) - ABS(bh.amount)) < 0.001
        )
      )
  `;
  // CNY 当前余额由 users.cny_balance 与 [CNY] 手动账本组成；两类来源的历史事件都必须回放。
  const cnyEventsSql = `
    SELECT m.user_id, m.amount, m.created_at
    FROM af_manual_balances m
    WHERE COALESCE(m.note, '') LIKE '[CNY]%'
    UNION ALL
    SELECT bh.user_id, bh.amount, bh.created_at
    FROM balance_history bh
    WHERE UPPER(bh.currency) = 'CNY'
      AND COALESCE(bh.description, '') NOT LIKE '%[迁移自af_manual_balances%'
  `;
  const scopedFilterSql = normalizedUserId
    ? "AND wallet_event.user_id = ?"
    : "";
  const [eventRows] = (await conn.execute(
    `SELECT DATE(wallet_event.created_at) AS day,
            SUM(wallet_event.usdt_amount) AS usdt_delta,
            SUM(wallet_event.cny_amount) AS cny_delta
     FROM (
       SELECT user_id, amount AS usdt_amount, 0 AS cny_amount, created_at FROM (${usdtEventsSql}) usdt_event
       UNION ALL
       SELECT user_id, 0 AS usdt_amount, amount AS cny_amount, created_at FROM (${cnyEventsSql}) cny_event
     ) wallet_event
     WHERE wallet_event.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       ${scopedFilterSql}
     GROUP BY DATE(wallet_event.created_at)
     ORDER BY day ASC`,
    normalizedUserId ? [days - 1, normalizedUserId] : [days - 1]
  )) as any[];
  const [todayRows] = (await conn.execute(
    `SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today`
  )) as any[];
  const today = String(
    (Array.isArray(todayRows) ? todayRows[0] : todayRows)?.today || ""
  );
  const dayToDelta = new Map(
    (Array.isArray(eventRows) ? eventRows : []).map((row: any) => [
      String(
        row.day instanceof Date ? row.day.toISOString().slice(0, 10) : row.day
      ),
      { usdt: Number(row.usdt_delta ?? 0), cny: Number(row.cny_delta ?? 0) },
    ])
  );
  const multiAssetDayToDelta = new Map<string, Record<string, number>>();
  try {
    const [multiAssetEventRows] = (await conn.execute(
      `SELECT DATE(created_at) AS day,
              UPPER(asset_code) AS asset_code,
              COALESCE(SUM(amount), 0) AS asset_delta
         FROM ai_wallet_asset_entries
        WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
          AND COALESCE(event_type, '') NOT IN ('collateral_lock', 'collateral_release')
          ${normalizedUserId ? "AND user_id = ?" : ""}
        GROUP BY DATE(created_at), UPPER(asset_code)
        ORDER BY day ASC, asset_code ASC`,
      normalizedUserId ? [days - 1, normalizedUserId] : [days - 1]
    )) as any[];
    for (const row of Array.isArray(multiAssetEventRows)
      ? multiAssetEventRows
      : []) {
      const day = String(
        row?.day instanceof Date
          ? row.day.toISOString().slice(0, 10)
          : (row?.day ?? "")
      );
      const assetCode = String(row?.asset_code ?? "")
        .trim()
        .toUpperCase();
      const delta = Number(row?.asset_delta ?? 0);
      if (!day || !assetCode || !Number.isFinite(delta)) continue;
      const existing = multiAssetDayToDelta.get(day) ?? {};
      existing[assetCode] = Number(existing[assetCode] ?? 0) + delta;
      multiAssetDayToDelta.set(day, existing);
    }
  } catch (error: any) {
    console.warn(
      "[miban] load multi-asset wallet trend events failed:",
      error?.message
    );
  }
  const dates: string[] = [];
  const anchor = new Date(`${today}T00:00:00`);
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(anchor);
    date.setDate(anchor.getDate() - offset);
    dates.push(
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    );
  }

  let usdtBalance = currentUsdt;
  let cnyBalance = currentCny;
  const multiAssetBalances: Record<string, number> = { ...currentMultiAssets };
  const reversed = [...dates].reverse().map(date => {
    const delta = dayToDelta.get(date) || { usdt: 0, cny: 0 };
    const multiAssetDelta = multiAssetDayToDelta.get(date) ?? {};
    const point = {
      date,
      usdt: Number(usdtBalance.toFixed(8)),
      cny: Number(cnyBalance.toFixed(2)),
      multiAssets: Object.fromEntries(
        Object.entries(multiAssetBalances).map(([assetCode, total]) => [
          assetCode,
          Number(total.toFixed(8)),
        ])
      ),
      usdtDelta: Number(delta.usdt.toFixed(8)),
      cnyDelta: Number(delta.cny.toFixed(2)),
      isToday: date === today,
    };
    usdtBalance -= delta.usdt;
    cnyBalance -= delta.cny;
    for (const [assetCode, amount] of Object.entries(multiAssetDelta)) {
      multiAssetBalances[assetCode] =
        Number(multiAssetBalances[assetCode] ?? 0) - Number(amount ?? 0);
    }
    return point;
  });
  const series = reversed.reverse();
  const start = series[0] || { usdt: currentUsdt, cny: currentCny };
  return {
    days,
    userId: normalizedUserId,
    current: {
      usdt: Number(currentUsdt.toFixed(8)),
      cny: Number(currentCny.toFixed(2)),
      multiAssets: Object.fromEntries(
        Object.entries(currentMultiAssets).map(([assetCode, total]) => [
          assetCode,
          Number(total.toFixed(8)),
        ])
      ),
    },
    change: {
      usdt: Number(
        (currentUsdt - Number(start.usdt ?? currentUsdt)).toFixed(8)
      ),
      cny: Number((currentCny - Number(start.cny ?? currentCny)).toFixed(2)),
    },
    series,
  };
}

async function updateUserMibanRole(userId: number, role: "parent" | "baby") {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  await db.update(users).set({ mibanRole: role }).where(eq(users.id, userId));
}

async function getOrCreateInviteInfo(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const [user] = await db
    .select({
      id: users.id,
      inviteCode: users.inviteCode,
      invitedByUserId: users.invitedByUserId,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw new Error("用户不存在");
  if (!user.inviteCode) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    for (let i = 0; i < 10; i++) {
      const candidate = Array.from({ length: 6 }, () =>
        chars.charAt(Math.floor(Math.random() * chars.length))
      ).join("");
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.inviteCode, candidate));
      if (!existing) {
        code = candidate;
        break;
      }
    }
    if (!code) throw new Error("生成邀请码失败");
    await db
      .update(users)
      .set({ inviteCode: code })
      .where(eq(users.id, userId));
    user.inviteCode = code;
  }
  const [countRow] = await db
    .select({ cnt: count() })
    .from(users)
    .where(eq(users.invitedByUserId, userId));
  return {
    inviteCode: user.inviteCode,
    inviteCount: Number(countRow?.cnt ?? 0),
    invitedByUserId: user.invitedByUserId,
  };
}

async function findUserByInviteCode(inviteCode: string) {
  const db = await getDb();
  if (!db) return null;
  const [user] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.inviteCode, inviteCode));
  return user ?? null;
}

async function bindInviter(
  userId: number,
  invitedByUserId: number
): Promise<{ success: boolean; alreadyBound: boolean }> {
  const db = await getDb();
  if (!db) throw new Error("DB not available");
  const [me] = await db
    .select({ invitedByUserId: users.invitedByUserId })
    .from(users)
    .where(eq(users.id, userId));
  if (me?.invitedByUserId) return { success: false, alreadyBound: true };
  await db.update(users).set({ invitedByUserId }).where(eq(users.id, userId));
  await db.execute(
    sql`UPDATE users SET invite_count = invite_count + 1 WHERE id = ${invitedByUserId}`
  );
  return { success: true, alreadyBound: false };
}

async function getMyInvitedUsers(agentUserId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: users.id,
      name: users.name,
      createdAt: users.createdAt,
      inviteCount: users.inviteCount,
    })
    .from(users)
    .where(eq(users.invitedByUserId, agentUserId))
    .orderBy(desc(users.createdAt));
}

// ─── 收藏配方 Router ─────────────────────────────────────────────────────────
export const savedRecipesRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "收藏配方暂时无法读取，请重试" });
    return db
      .select()
      .from(mibanSavedRecipes)
      .where(eq(mibanSavedRecipes.userId, ctx.user!.openId!))
      .orderBy(mibanSavedRecipes.createdAt);
  }),
  save: protectedProcedure
    .input(
      z.object({
        recipeName: z.string().min(1).max(100),
        purpose: z.string().default("rice"),
        preferences: z.array(z.string()).default([]),
        aiReason: z.string().optional(),
        items: z.array(
          z.object({
            riceId: z.string(),
            riceName: z.string(),
            ratio: z.number(),
            pricePerJin: z.string(),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db.insert(mibanSavedRecipes).values({
        userId: ctx.user!.openId!,
        recipeName: input.recipeName,
        purpose: input.purpose,
        preferences: JSON.stringify(input.preferences),
        aiReason: input.aiReason ?? null,
        items: JSON.stringify(input.items),
      });
      return { success: true };
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db
        .delete(mibanSavedRecipes)
        .where(
          and(
            eq(mibanSavedRecipes.id, input.id),
            eq(mibanSavedRecipes.userId, ctx.user!.openId!)
          )
        );
      return { success: true };
    }),
});

// ─── 各子路由（独立导出，供 appRouter 直接注册）────────────────────────────────
export const mibanRiceRouter = router({
  list: publicProcedure
    .input(z.object({ category: z.string().optional() }).optional())
    .query(({ input }) => getRiceVarieties(input?.category)),
  detail: publicProcedure
    .input(z.object({ id: z.number() }))
    .query(({ input }) => getRiceVarietyById(input.id)),
  upsert: mibanAdminProcedure
    .input(
      z.object({
        id: z.number().optional(),
        name: z.string().min(1),
        category: z.string().min(1),
        subCategory: z.string().optional(),
        origin: z.string().optional(),
        pricePerJin: z.number().positive(),
        totalPayoutRate: z.number().min(0).max(1).default(0),
        giValue: z.number().optional(),
        sugarLevel: z.string().optional(),
        fiberLevel: z.string().optional(),
        proteinLevel: z.string().optional(),
        taste: z.string().optional(),
        suitableFor: z.array(z.string()).optional(),
        healthTags: z.array(z.string()).optional(),
        description: z.string().optional(),
        colorHex: z.string().optional(),
        colorName: z.string().optional(),
        stock: z.number().optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().optional(),
      })
    )
    .mutation(({ input }) => {
      const data = {
        ...input,
        suitableFor: input.suitableFor
          ? (JSON.stringify(input.suitableFor) as any)
          : undefined,
        healthTags: input.healthTags
          ? (JSON.stringify(input.healthTags) as any)
          : undefined,
        pricePerJin: input.pricePerJin.toString() as any,
        totalPayoutRate: input.totalPayoutRate.toString() as any,
      };
      return upsertRiceVariety(data);
    }),
  // 管理员接口：查询所有米种（含未激活）
  adminList: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) return [];
    const [rows]: any = await (conn as any).execute(
      `SELECT v.id, v.name, v.description, v.price_per_jin AS pricePerJin, COALESCE(v.total_payout_rate, 0) AS totalPayoutRate, v.image_url AS img, v.is_active AS isActive, v.sort_order AS sortOrder, v.catalogId, v.nutritionJson, v.tagsJson, v.created_at AS createdAt, COALESCE(s.stock_jin, 0) AS stockJin FROM \`miban_rice_varieties\` v LEFT JOIN \`miban_inventory_stock\` s ON s.catalog_id = v.catalogId ORDER BY v.sort_order ASC, v.id ASC`
    );
    return (Array.isArray(rows) ? rows : []).map((r: any) => ({
      ...r,
      pricePerJin: parseFloat(r.pricePerJin ?? "0"),
      totalPayoutRate: parseFloat(r.totalPayoutRate ?? "0"),
      stockJin: parseFloat(r.stockJin ?? "0"),
      isActive: Boolean(r.isActive),
      nutritionJson: r.nutritionJson
        ? typeof r.nutritionJson === "string"
          ? JSON.parse(r.nutritionJson)
          : r.nutritionJson
        : null,
      tagsJson: r.tagsJson
        ? typeof r.tagsJson === "string"
          ? JSON.parse(r.tagsJson)
          : r.tagsJson
        : null,
      catalogId: r.catalogId ? Number(r.catalogId) : null,
    }));
  }),
  // 管理员接口：删除米种
  delete: mibanAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db
        .delete(mibanRiceVarieties)
        .where(eq(mibanRiceVarieties.id, input.id));
      return { success: true };
    }),
  // 管理员接口：切换激活状态
  toggleActive: mibanAdminProcedure
    .input(z.object({ id: z.number(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await db
        .update(mibanRiceVarieties)
        .set({ isActive: input.isActive })
        .where(eq(mibanRiceVarieties.id, input.id));
      return { success: true };
    }),
  // 管理员接口：上传图片
  uploadImg: mibanAdminProcedure
    .input(
      z.object({
        id: z.number(),
        base64: z.string(),
        mimeType: z.string().default("image/webp"),
      })
    )
    .mutation(async ({ input }) => {
      const { uploadFileToCOS } = await import("./cos-upload");
      const sharp = (await import("sharp")).default;
      // 压缩到 400x400 WebP，节省存储和加载流量
      const rawBuf = Buffer.from(input.base64, "base64");
      const compressed = await sharp(rawBuf)
        .resize(400, 400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const origKB = Math.round(rawBuf.length / 1024);
      const newKB = Math.round(compressed.length / 1024);
      console.log(`[miban] 米种图片压缩: ${origKB}KB → ${newKB}KB`);
      const filename = `rice_db_${input.id}_${Date.now()}.webp`;
      const url = await uploadFileToCOS(
        compressed,
        "assets/miban",
        filename,
        "image/webp"
      );
      const db = await getDb();
      if (db)
        await db
          .update(mibanRiceVarieties)
          .set({ img: url } as any)
          .where(eq(mibanRiceVarieties.id, input.id));
      return { url };
    }),

  // ─── 标准米种仓库接口 ─────────────────────────────────────────────────────
  // 公开：获取仓库列表（用于 DIY 页面选择米种）
  catalogList: publicProcedure
    .input(
      z
        .object({
          category: z.string().optional(),
          onlyActive: z.boolean().optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) return [];
      try {
        let sql2 =
          "SELECT c.*, COALESCE(s.stock_jin, 0) AS stockJin FROM `miban_rice_catalog` c LEFT JOIN `miban_inventory_stock` s ON s.catalog_id = c.id";
        const params: any[] = [];
        const conditions: string[] = [];
        if (input?.onlyActive !== false) conditions.push("c.isActive = 1");
        if (input?.category) {
          conditions.push("c.category = ?");
          params.push(input.category);
        }
        if (conditions.length) sql2 += " WHERE " + conditions.join(" AND ");
        sql2 += " ORDER BY c.sortOrder ASC, c.id ASC";
        const [rows]: any = await (conn as any).execute(sql2, params);
        return (Array.isArray(rows) ? rows : []).map((r: any) => ({
          ...r,
          pricePerJin: parseFloat(r.price_per_jin ?? r.pricePerJin ?? "0"),
          totalPayoutRate: parseFloat(r.total_payout_rate ?? "0"),
          stockJin: parseFloat(r.stockJin ?? "0"),
          nutritionJson:
            typeof r.nutritionJson === "string"
              ? JSON.parse(r.nutritionJson)
              : (r.nutritionJson ?? null),
          tagsJson:
            typeof r.tagsJson === "string"
              ? JSON.parse(r.tagsJson)
              : (r.tagsJson ?? []),
          isActive: Boolean(r.isActive),
        }));
      } catch (e) {
        console.warn("[miban] catalogList error:", (e as any)?.message);
        return [];
      }
    }),
  // 管理员：仓库 upsert
  catalogUpsert: mibanAdminProcedure
    .input(
      z.object({
        id: z.number().optional(),
        stdName: z.string().min(1),
        category: z.string().min(1),
        subCategory: z.string().optional(),
        origin: z.string().optional(),
        gbStandard: z.string().optional(),
        colorHex: z.string().optional(),
        description: z.string().optional(),
        nutritionJson: z
          .object({
            protein: z.number().optional(),
            carbs: z.number().optional(),
            fat: z.number().optional(),
            fiber: z.number().optional(),
            calories: z.number().optional(),
          })
          .optional(),
        tagsJson: z.array(z.string()).optional(),
        sortOrder: z.number().optional(),
        isActive: z.boolean().optional(),
        pricePerJin: z.number().min(0).optional(),
        totalPayoutRate: z.number().min(0).max(1).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const {
        id,
        nutritionJson,
        tagsJson,
        pricePerJin,
        totalPayoutRate,
        ...rest
      } = input;
      // 将 undefined 替换为 null，避免 MySQL bind 参数报错
      const fields: Record<string, any> = Object.fromEntries(
        Object.entries(rest).map(([k, v]) => [k, v === undefined ? null : v])
      );
      if (pricePerJin !== undefined) fields.price_per_jin = pricePerJin;
      if (totalPayoutRate !== undefined)
        fields.total_payout_rate = totalPayoutRate;
      if (nutritionJson !== undefined)
        fields.nutritionJson = JSON.stringify(nutritionJson);
      if (tagsJson !== undefined) fields.tagsJson = JSON.stringify(tagsJson);
      if (id) {
        fields.updatedAt = new Date()
          .toISOString()
          .slice(0, 19)
          .replace("T", " ");
        const setClauses = Object.keys(fields)
          .map(k => `\`${k}\` = ?`)
          .join(", ");
        await (conn as any).execute(
          `UPDATE \`miban_rice_catalog\` SET ${setClauses} WHERE id = ?`,
          [...Object.values(fields), id]
        );
        return { id };
      } else {
        const keys = Object.keys(fields);
        const placeholders = keys.map(() => "?").join(", ");
        const [result]: any = await (conn as any).execute(
          `INSERT INTO \`miban_rice_catalog\` (${keys.map(k => `\`${k}\``).join(", ")}) VALUES (${placeholders})`,
          Object.values(fields)
        );
        return { id: result.insertId };
      }
    }),
  // 管理员：批量更新仓库条目单个字段
  catalogBatchUpdate: mibanAdminProcedure
    .input(
      z.object({
        field: z.enum([
          "pricePerJin",
          "origin",
          "category",
          "totalPayoutRate",
          "stockJin",
        ]),
        items: z.array(z.object({ id: z.number(), value: z.string() })),
      })
    )
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const colMap: Record<string, string> = {
        pricePerJin: "price_per_jin",
        origin: "origin",
        category: "category",
        totalPayoutRate: "total_payout_rate",
      };
      let count = 0;
      for (const item of input.items) {
        if (item.value === "" || item.value === undefined) continue;
        if (input.field === "stockJin") {
          // 库存存在 miban_inventory_stock 表，直接用 catalog_id
          const [catRows]: any = await (conn as any).execute(
            "SELECT id, stdName FROM `miban_rice_catalog` WHERE id = ?",
            [item.id]
          );
          const catRow = Array.isArray(catRows) ? catRows[0] : catRows;
          if (!catRow?.id) continue;
          const stockVal = parseFloat(item.value);
          if (isNaN(stockVal)) continue;
          await (conn as any).execute(
            `INSERT INTO \`miban_inventory_stock\` (catalog_id, rice_name, stock_jin) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE stock_jin = VALUES(stock_jin), rice_name = VALUES(rice_name)`,
            [catRow.id, catRow.stdName, stockVal]
          );
          count++;
        } else {
          const col = colMap[input.field];
          let val: any = item.value;
          if (input.field === "pricePerJin")
            val = parseFloat(item.value) || null;
          if (input.field === "totalPayoutRate")
            val = item.value ? parseFloat(item.value) / 100 : null;
          if (val === null || val === undefined) continue;
          // 所有字段（pricePerJin、totalPayoutRate、origin、category）都直接更新 miban_rice_catalog 表
          await (conn as any).execute(
            `UPDATE \`miban_rice_catalog\` SET \`${col}\` = ?, updatedAt = NOW() WHERE id = ?`,
            [val, item.id]
          );
          count++;
        }
      }
      return { count };
    }),
  // 管理员：删除仓库条目
  catalogDelete: mibanAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await (conn as any).execute(
        "DELETE FROM `miban_rice_catalog` WHERE id = ?",
        [input.id]
      );
      return { success: true };
    }),
  // 管理员：仓库条目上传图片
  catalogUploadImg: mibanAdminProcedure
    .input(
      z.object({
        id: z.number(),
        base64: z.string(),
        mimeType: z.string().default("image/webp"),
      })
    )
    .mutation(async ({ input }) => {
      const { uploadFileToCOS } = await import("./cos-upload");
      const sharp = (await import("sharp")).default;
      // 压缩到 400x400 WebP，节省存储和加载流量
      const rawBuf = Buffer.from(input.base64, "base64");
      const compressed = await sharp(rawBuf)
        .resize(400, 400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const origKB = Math.round(rawBuf.length / 1024);
      const newKB = Math.round(compressed.length / 1024);
      console.log(`[miban] 仓库米种图片压缩: ${origKB}KB → ${newKB}KB`);
      const filename = `rice_catalog_${input.id}_${Date.now()}.webp`;
      const url = await uploadFileToCOS(
        compressed,
        "assets/miban/catalog",
        filename,
        "image/webp"
      );
      const conn = await getDbConnection();
      if (conn)
        await (conn as any).execute(
          "UPDATE `miban_rice_catalog` SET img = ? WHERE id = ?",
          [url, input.id]
        );
      return { url };
    }),
  // 管理员：从仓库添加到本店米库（创建 miban_rice_varieties 记录）
  catalogAddToStore: mibanAdminProcedure
    .input(
      z.object({
        catalogId: z.number(),
        pricePerJin: z.number().positive(),
      })
    )
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [rows]: any = await (conn as any).execute(
        "SELECT * FROM `miban_rice_catalog` WHERE id = ?",
        [input.catalogId]
      );
      const catalog = Array.isArray(rows) ? rows[0] : rows;
      if (!catalog)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "仓库中未找到该米种",
        });
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // 改用 catalogId 做重复检测（更准确）
      const [existRows]: any = await (conn as any).execute(
        "SELECT id FROM `miban_rice_varieties` WHERE catalogId = ?",
        [input.catalogId]
      );
      const existArr = Array.isArray(existRows) ? existRows : [existRows];
      if (existArr.length > 0 && existArr[0])
        throw new TRPCError({
          code: "CONFLICT",
          message: `「${catalog.stdName}」已在本店米库中`,
        });
      // 同步营养数据、标签、catalogId
      const nutritionStr = catalog.nutritionJson
        ? typeof catalog.nutritionJson === "string"
          ? catalog.nutritionJson
          : JSON.stringify(catalog.nutritionJson)
        : null;
      const tagsStr = catalog.tagsJson
        ? typeof catalog.tagsJson === "string"
          ? catalog.tagsJson
          : JSON.stringify(catalog.tagsJson)
        : null;
      const [result]: any = await (conn as any).execute(
        "INSERT INTO `miban_rice_varieties` (name, description, price_per_jin, image_url, is_active, sort_order, catalogId, nutritionJson, tagsJson) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)",
        [
          catalog.stdName,
          catalog.description ?? "",
          input.pricePerJin,
          catalog.img ?? null,
          catalog.sortOrder ?? 0,
          input.catalogId,
          nutritionStr,
          tagsStr,
        ]
      );
      return { id: result.insertId, name: catalog.stdName };
    }),
});

export const mibanPresetRouter = router({
  list: publicProcedure.query(() => getPresetRecipes()),
});

export const mibanHealthRouter = router({
  getProfile: protectedProcedure.query(({ ctx }) =>
    getHealthProfile(ctx.user!.id)
  ),
  saveProfile: protectedProcedure
    .input(
      z.object({
        age: z.number().optional(),
        gender: z.enum(["male", "female", "other"]).optional(),
        weight: z.number().optional(),
        height: z.number().optional(),
        bloodSugar: z.enum(["normal", "prediabetes", "diabetes"]).optional(),
        bloodPressure: z.enum(["normal", "high", "low"]).optional(),
        dietGoal: z
          .enum(["lose_weight", "gain_muscle", "maintain", "health"])
          .optional(),
        allergies: z.array(z.string()).optional(),
        healthConditions: z.array(z.string()).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const data = {
        userId: ctx.user!.id,
        ...input,
        weight: input.weight?.toString() as any,
        height: input.height?.toString() as any,
        allergies: input.allergies
          ? (JSON.stringify(input.allergies) as any)
          : undefined,
        healthConditions: input.healthConditions
          ? (JSON.stringify(input.healthConditions) as any)
          : undefined,
      };
      return upsertHealthProfile(data);
    }),
  generateAiProfile: protectedProcedure
    .input(
      z.object({
        age: z.number().optional(),
        gender: z.enum(["male", "female", "other"]).optional(),
        weight: z.number().optional(),
        height: z.number().optional(),
        bloodSugar: z.enum(["normal", "prediabetes", "diabetes"]).optional(),
        bloodPressure: z.enum(["normal", "high", "low"]).optional(),
        dietGoal: z
          .enum(["lose_weight", "gain_muscle", "maintain", "health"])
          .optional(),
        allergies: z.array(z.string()).optional(),
        healthConditions: z.array(z.string()).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const genderMap = { male: "男性", female: "女性", other: "其他" };
      const bloodSugarMap = {
        normal: "正常",
        prediabetes: "糖尿病前期",
        diabetes: "糖尿病",
      };
      const bloodPressureMap = {
        normal: "正常",
        high: "高血压",
        low: "低血压",
      };
      const dietGoalMap = {
        lose_weight: "减脂",
        gain_muscle: "增肌",
        maintain: "维持健康",
        health: "改善健康",
      };
      const prompt = `你是一位专业的营养师，请根据以下用户健康信息，生成一份个性化的健康档案分析和大米搭配推荐。\n\n用户信息：\n- 年龄：${input.age ?? "未填写"}岁\n- 性别：${input.gender ? genderMap[input.gender] : "未填写"}\n- 体重：${input.weight ?? "未填写"}kg\n- 身高：${input.height ?? "未填写"}cm\n- 血糖状况：${input.bloodSugar ? bloodSugarMap[input.bloodSugar] : "未填写"}\n- 血压状况：${input.bloodPressure ? bloodPressureMap[input.bloodPressure] : "未填写"}\n- 饮食目标：${input.dietGoal ? dietGoalMap[input.dietGoal] : "未填写"}\n- 过敏情况：${input.allergies?.join("、") ?? "无"}\n- 健康状况：${input.healthConditions?.join("、") ?? "无特殊"}\n\n请按以下格式输出（使用Markdown）：\n\n## 您的健康画像\n（2-3句话概括用户的健康状况和主要关注点）\n\n## 饮食建议\n（针对用户情况的具体饮食建议，3-4条）\n\n## 专属米种推荐\n（推荐3-5种最适合的米种，每种说明推荐理由和建议占比）\n\n| 米种 | 建议占比 | 推荐理由 |\n|------|---------|----------|\n| ... | ...% | ... |\n\n## 配方小贴士\n（1-2条使用建议）\n\n请用温暖、专业的语气，避免过于医疗化的表述。`;
      const result = await invokeLLM({
        messages: [{ role: "user", content: prompt }],
      });
      const rawContent = result.choices?.[0]?.message?.content ?? "";
      const fullText =
        typeof rawContent === "string"
          ? rawContent
          : ((rawContent as any)?.[0]?.text ?? "");
      await upsertHealthProfile({
        userId: ctx.user!.id,
        ...input,
        weight: input.weight?.toString() as any,
        height: input.height?.toString() as any,
        allergies: input.allergies
          ? (JSON.stringify(input.allergies) as any)
          : undefined,
        healthConditions: input.healthConditions
          ? (JSON.stringify(input.healthConditions) as any)
          : undefined,
        aiProfile: fullText,
      });
      return { aiProfile: fullText };
    }),
});

export const mibanDiyRouter = router({
  aiRecommend: protectedProcedure
    .input(z.object({ need: z.string().min(1).max(100) }))
    .mutation(async ({ input, ctx }) => d41WithAiBudget(ctx, async () => {
      const riceList = [
        { id: "white", name: "白米", desc: "软糯香甜，日常主食，GI值高" },
        { id: "black", name: "黑米", desc: "花青素丰富，补肾益气，GI值低" },
        { id: "red", name: "红米", desc: "铁元素高，补血养颜，GI值中" },
        { id: "brown", name: "糙米", desc: "膳食纤维高，控糖减脂，GI值低" },
        { id: "purple", name: "紫米", desc: "花青素+铁，美容养颜，GI值低" },
        { id: "millet", name: "小米", desc: "健脾养胃，易消化，GI值中" },
        { id: "mung", name: "绿豆", desc: "清热解毒，消暑降火" },
        { id: "coix", name: "薏米", desc: "祛湿消肿，美白润肤" },
      ];
      const prompt = `你是一位专业的营养师和大米搭配专家。用户的需求是：「${input.need}」。\n\n可选的米种有：\n${riceList.map(r => `- ${r.id}（${r.name}）：${r.desc}`).join("\n")}\n\n请根据用户需求，从以上米种中选出2-4种最合适的组合，并给出简短的推荐理由（不超过50字）。\n\n请严格按照以下JSON格式输出，不要输出任何其他内容：\n{\n  "recommended": ["id1", "id2", "id3"],\n  "reason": "推荐理由，简短说明为什么这个组合适合用户需求"\n}`;
      const result = await invokeLLM({
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" } as any,
        maxTokens: 512,
      });
      const rawContent = result.choices?.[0]?.message?.content ?? "{}";
      const parsed = JSON.parse(
        typeof rawContent === "string" ? rawContent : JSON.stringify(rawContent)
      );
      return {
        recommended: (parsed.recommended ?? []) as string[],
        reason: (parsed.reason ?? "") as string,
      };
    })),
  aiRatio: protectedProcedure
    .input(
      z.object({
        selectedIds: z.array(z.string().min(1).max(32)).min(1).max(8),
        purpose: z.enum(["rice", "porridge"]).default("rice"),
        preferences: z.array(z.string().max(60)).max(8).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => d41WithAiBudget(ctx, async () => {
      const riceMap: Record<string, { name: string; desc: string }> = {
        white: { name: "白米", desc: "软糯香甜，GI值高，口感好" },
        black: { name: "黑米", desc: "花青素丰富，补肾益气，GI值低" },
        red: { name: "红米", desc: "铁元素高，补血养颜，GI值中" },
        brown: { name: "糙米", desc: "膳食纤维高，控糖减脂，GI值低" },
        purple: { name: "紫米", desc: "花青素+铁，美容养颜，GI值低" },
        millet: { name: "小米", desc: "健脾养胃，易消化，GI值中" },
        mung: { name: "绿豆", desc: "清热解毒，消暑降火" },
        coix: { name: "薏米", desc: "祛湿消肿，美白润肤" },
      };
      const selected = input.selectedIds.map(id => ({
        id,
        name: riceMap[id]?.name ?? id,
        desc: riceMap[id]?.desc ?? "",
      }));
      const purposeText = input.purpose === "porridge" ? "煮粥" : "蒸饭";
      const prefText =
        input.preferences && input.preferences.length > 0
          ? `用户的口感偏好是：${input.preferences.join("、")}。请在配比中充分体现这些偏好。`
          : "用户没有特定口感偏好，请根据营养均衡原则推荐。";
      const riceLines = selected
        .map(r => `- ${r.id}（${r.name}）：${r.desc}`)
        .join("\n");
      const prompt = `你是一位专业的营养师和大米搭配专家。用户已选择以下 ${selected.length} 种米种，用途是「${purposeText}」。\n\n${prefText}\n\n可用米种：\n${riceLines}\n\n请根据营养均衡、口感搭配、用途和用户偏好，为这 ${selected.length} 种米种推荐最佳配比（各种米的百分比，总和必须等于100）。\n\n要求：\n1. 比例必须是整数，总和严格等于100\n2. 给出简短的推荐理由（不超过60字），重点说明如何满足用户的口感偏好\n3. 每种米的比例都要大于0\n\n请严格按照以下JSON格式输出，不要输出任何其他内容：\n{\n  "ratios": {"id1": 比例数字, "id2": 比例数字},\n  "reason": "推荐理由"\n}`;
      const result = await invokeLLM({
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" } as any,
        maxTokens: 512,
      });
      const rawContent = result.choices?.[0]?.message?.content ?? "{}";
      const parsed = JSON.parse(
        typeof rawContent === "string" ? rawContent : JSON.stringify(rawContent)
      );
      const ratios = parsed.ratios ?? {};
      const total = Object.values(ratios).reduce(
        (s: number, v) => s + Number(v),
        0
      );
      if (total !== 100 && total > 0) {
        const factor = 100 / (total as number);
        const adjusted: Record<string, number> = {};
        let sum = 0;
        const keys = Object.keys(ratios);
        keys.forEach((k, i) => {
          if (i === keys.length - 1) {
            adjusted[k] = 100 - sum;
          } else {
            const v = Math.round(Number(ratios[k]) * factor);
            adjusted[k] = v;
            sum += v;
          }
        });
        return { ratios: adjusted, reason: (parsed.reason ?? "") as string };
      }
      return {
        ratios: ratios as Record<string, number>,
        reason: (parsed.reason ?? "") as string,
      };
    })),
});

export const mibanRecipeRouter = router({
  list: protectedProcedure.query(({ ctx }) => getUserRecipes(ctx.user!.id)),
  save: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1, "配方名称不能为空"),
        ingredients: z.array(
          z.object({
            riceId: z.number(),
            name: z.string(),
            percentage: z.number(),
            colorHex: z.string(),
          })
        ),
        totalPricePerJin: z.number().optional(),
        notes: z.string().optional(),
      })
    )
    .mutation(({ input, ctx }) =>
      saveUserRecipe({
        userId: ctx.user!.id,
        name: input.name,
        ingredients: JSON.stringify(input.ingredients) as any,
        totalPricePerJin: input.totalPricePerJin?.toString() as any,
        notes: input.notes,
      })
    ),
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(({ input, ctx }) => deleteUserRecipe(input.id, ctx.user!.id)),
});

export const mibanOrderRouter = router({
  walletPaymentQuote: protectedProcedure.query(({ ctx }) => getMibanWalletPaymentQuote(ctx.user!.id)),
  create: d36AddressProcedure
    .input(
      z.object({
        recipeName: z.string().optional(),
        ingredients: z.array(
          z.object({
            riceId: z.number(),
            name: z.string(),
            percentage: z.number(),
            colorHex: z.string(),
            weightJin: z.number(),
          })
        ),
        totalWeightJin: z.number().min(1, "重量不能为0"),
        totalPrice: z.number().finite().positive("订单金额必须大于0"),
        receiverName: d36ReceiverNameSchema,
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: d36ReceiverAddressSchema,
        addressId: d36AddressIdSchema.optional(),
        addressConfirmed: z.boolean().optional(),
        userNote: z.string().optional(),
        invoiceRequest: mibanInvoiceRequestSchema.optional(),
        productImg: z.string().url().optional(),
        subscriptionMonths: z
          .union([z.literal(3), z.literal(6), z.literal(12)])
          .optional(), // 订阅期数
        // 未传时保持历史“优先扣人民币”的兼容行为；新结算页会传入用户指定的人民币分配额。
        cnyAmount: z.number().finite().min(0).optional(),
        paymentAssets: z.array(z.object({ assetCode: z.string(), amount: z.string() })).min(1).max(36).optional(),
        paymentQuoteToken: z.string().max(16000).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      assertMibanD01OrdinaryRiceNewTradeClosed();
      await assertAiWalletOperationEnabled(
        "version:proj_hzxm2t",
        "order_debit"
      );
      const userId = ctx.user!.id;
      const singleCny = input.totalPrice; // 单期金额（人民币）
      // 旧梨页仍走通用订单接口，不能仅依赖前端 fruits 门禁。
      const containsLegacyPear = input.ingredients.some(ingredient => ingredient.riceId === 47);
      if (containsLegacyPear) {
        const collectionConn = await getDbConnection();
        if (!collectionConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "精选分类暂不可用" });
        try {
          await assertD08RequestTablesReady(collectionConn as any, ["miban_limited_collection_state"]);
          await assertMibanLimitedCollectionActive(collectionConn as any, "fruits");
        } finally { await (collectionConn as any).end(); }
      }
      const subMonths = input.subscriptionMonths ?? null; // 订阅期数（null=单次）
      const totalCny = Number(
        (subMonths !== null ? singleCny * subMonths : singleCny).toFixed(2)
      ); // 本次实际扣款总额
      if (!Number.isFinite(totalCny) || totalCny <= 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "订单金额必须大于0且有效" });
      }

      // 1. 仅预检全局钱包可用余额；扣款时会在锁定用户行的事务内再次校验。
      const payment = prepareMibanWalletPayment({ userId, totalCny, paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken });
      if (payment) await readyD08WalletPayment(payment.deductions.some(row => row.assetCode !== "CNY" && row.assetCode !== "USDT"));
      if (input.invoiceRequest) await readyD08OrderInvoice();
      const funding = payment ? mibanFundingDeductionAmounts(payment.deductions) : null;
      const cnyBalance = (await getGlobalWalletFundingBalance(userId, "CNY")).available;
      const usdtBalance = (await getGlobalWalletFundingBalance(userId, "USDT")).available;
      const usdtRate = payment ? Number(payment.usdtCnyRate) : Number(Number(await getUsdtCnyRate()).toFixed(4)); // 1 USDT = ? CNY
      if (!Number.isFinite(usdtRate) || usdtRate <= 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "当前汇率暂不可用，请稍后再试",
        });
      }

      // 2. 用户可指定本次使用的人民币；剩余金额由 U 按订单时汇率支付。
      // 老客户端不传 cnyAmount 时，继续采用历史的“优先扣人民币”规则。
      const requestedCny = input.cnyAmount ?? Math.max(0, Math.min(cnyBalance, totalCny));
      const deductCny = funding ? Number(funding.cnyAmount) : Number(requestedCny.toFixed(2));
      if (deductCny > totalCny || (deductCny > 0 && deductCny > cnyBalance)) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `人民币钱包余额不足，本次最多可使用 ¥${Math.max(0, Math.min(totalCny, cnyBalance)).toFixed(2)}`,
        });
      }
      const remainingCnyForUsdt = Number((totalCny - deductCny).toFixed(2));
      const deductUsdt = funding ? Number(funding.usdtAmount) : Number((remainingCnyForUsdt / usdtRate).toFixed(8));
      if (deductUsdt > 0 && deductUsdt > usdtBalance) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `U 钱包余额不足，需要 ${deductUsdt.toFixed(4)} U，当前可用 ${usdtBalance.toFixed(4)} U`,
        });
      }

      // 4. 查询买家所属团队的制度触发时机，快照到订单中
      let commissionTriggerSnapshot: string = "order_confirmed";
      try {
        const dbConn = await getDbConnection();
        if (dbConn) {
          const [chainRows] = await (dbConn as any).execute(
            `
            WITH RECURSIVE chain AS (
              SELECT id, invited_by_user_id, 0 AS depth FROM users WHERE id = ?
              UNION ALL
              SELECT u.id, u.invited_by_user_id, c.depth + 1
              FROM users u INNER JOIN chain c ON u.id = c.invited_by_user_id
              WHERE c.depth < 20
            )
            SELECT id FROM chain ORDER BY depth ASC
          `,
            [userId]
          );
          const chainIds = (chainRows as any[]).map((r: any) => r.id);
          if (chainIds.length > 0) {
            const ph = chainIds.map(() => "?").join(",");
            const [teamRows] = await (dbConn as any).execute(
              `SELECT t.id, p.trigger_event FROM miban_teams t
               LEFT JOIN miban_commission_plans p ON t.commission_plan_id = p.id
               WHERE t.root_user_id IN (${ph}) LIMIT 1`,
              chainIds
            );
            if (
              (teamRows as any[]).length > 0 &&
              (teamRows as any[])[0].trigger_event
            ) {
              commissionTriggerSnapshot = (teamRows as any[])[0].trigger_event;
            }
          }
        }
      } catch (e: any) {
        console.warn("[Miban] 获取制度触发时机失败，使用默认值:", e?.message);
      }

      // 5. 生成订单（订阅时生成多期，每期间隔一个月）
      const totalPeriods = subMonths !== null ? subMonths : 1;
      // 生成订阅组ID（订阅时使用，单次为null）
      const subscriptionGroupId =
        subMonths !== null ? `SUB${Date.now()}${userId}` : null;

      const orderIds: number[] = [];
      const orderNos: string[] = [];
      const periodPayments = payment ? splitMibanPaymentDeductions(payment.deductions, totalPeriods) : [];

      await readyD08Phase2();
      // 所有订阅期订单与两币扣款共用一个事务，任一步失败均整体回滚。
      await withGlobalWalletTransaction(userId, async transaction => {
        await assertD36CheckoutAddressInTransaction(transaction, { userId, openId: ctx.user!.openId }, input);
        if (containsLegacyPear) await assertMibanLimitedCollectionActive(transaction, "fruits", true);
        for (let i = 0; i < totalPeriods; i++) {
          const letters = Array.from({ length: 2 }, () =>
            String.fromCharCode(65 + Math.floor(Math.random() * 26))
          ).join("");
          const digits = String(Math.floor(Math.random() * 9000) + 1000);
          const orderNo =
            letters + digits + (totalPeriods > 1 ? `P${i + 1}` : "");

          // 计划发货日期：第1期立即，后续每期+1个月
          const shipDate = new Date();
          shipDate.setMonth(shipDate.getMonth() + i);
          const scheduledShipDateStr = shipDate.toISOString().slice(0, 10); // YYYY-MM-DD

          // 每期向下分摊，最后一期承接精度尾差，保证总和准确且不出现负数分摊。
          const cnyPerPeriod = Math.floor((deductCny / totalPeriods) * 100) / 100;
          const usdtPerPeriod = Math.floor((deductUsdt / totalPeriods) * 1e8) / 1e8;
          const perPeriodDeductCny =
            i === totalPeriods - 1
              ? Number((deductCny - cnyPerPeriod * (totalPeriods - 1)).toFixed(2))
              : cnyPerPeriod;
          const perPeriodDeductUsdt =
            i === totalPeriods - 1
              ? Number(
                  (deductUsdt - usdtPerPeriod * (totalPeriods - 1)).toFixed(8)
                )
              : usdtPerPeriod;

          const orderId = await createOrder({
            orderNo,
            userId,
            recipeName: input.recipeName,
            ingredients: JSON.stringify(input.ingredients) as any,
            totalWeightJin: input.totalWeightJin.toString() as any,
            totalPrice: singleCny.toString() as any,
            receiverName: input.receiverName,
            receiverPhone: input.receiverPhone,
            receiverAddress: input.receiverAddress,
            userNote: input.userNote,
            productImg: input.productImg,
            walletDeductCny: (payment ? mibanFundingDeductionAmounts(periodPayments[i]).cnyAmount : perPeriodDeductCny.toString()) as any,
            walletDeductUsdt: (payment ? mibanFundingDeductionAmounts(periodPayments[i]).usdtAmount : perPeriodDeductUsdt.toString()) as any,
            usdtCnyRateAtOrder: usdtRate.toString() as any,
            commissionTrigger: commissionTriggerSnapshot,
            subscriptionGroupId: subscriptionGroupId ?? undefined,
            subscriptionMonths: subMonths ?? undefined,
            subscriptionIndex: i + 1,
            scheduledShipDate:
              subMonths !== null ? (scheduledShipDateStr as any) : undefined,
          }, transaction);
          if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });
          orderIds.push(orderId);
          orderNos.push(orderNo);
        }

        const deductNote =
          subMonths !== null
            ? `米伴订阅${subMonths}期扣款 #${subscriptionGroupId}`
            : `米伴订单扣款 #${orderNos[0]}`;
        if (payment) await debitMibanWalletPayment({ transaction, userId, payment,
          orders: orderIds.map((orderId, index) => ({ orderId, deductions: periodPayments[index] })) });
        else await debitGlobalWallet({
          transaction,
          userId,
          cnyAmount: deductCny,
          usdtAmount: deductUsdt,
          note: deductNote,
          usdtDescription: `${deductNote} (-${deductUsdt.toFixed(6)} USDT ≈ ¥${(deductUsdt * usdtRate).toFixed(2)})`,
          relatedId: orderIds[0],
        });
        for (const orderId of orderIds) await recordMibanCreatedOrderInTransaction(transaction, orderId, userId);
      });

      console.log(
        `[Miban] 订单创建并扣款成功: orderIds=${orderIds.join(",")}, totalCny=${totalCny}, deductCny=${deductCny}, deductUsdt=${deductUsdt}, subMonths=${subMonths}`
      );
      return {
        orderId: orderIds[0],
        orderNo: orderNos[0],
        subscriptionMonths: subMonths ?? undefined,
        subscriptionGroupId: subscriptionGroupId ?? undefined,
        orderCount: totalPeriods,
        deductCny,
        deductUsdt,
        usdtCnyRateAtOrder: payment?.usdtCnyRate ?? usdtRate,
        walletPayments: payment?.deductions ?? [],
      };
    }),
  myOrders: protectedProcedure.query(({ ctx }) => getUserOrders(ctx.user!.id)),
  logistics: protectedProcedure
    // trackingVersion only partitions the client cache after a carrier/waybill correction;
    // lookup and external request always use the owned order's SERVER-side values.
    .input(z.object({ orderId: z.number().int().positive().max(2147483647), trackingVersion: z.string().max(200).optional() }))
    .query(({ ctx, input }) => getMyOrderLogistics(ctx.user!.id, input.orderId)),
  logisticsConfiguration: mibanAdminProcedure.query(() => getLogisticsConfigurationStatus()),
  logisticsHealth: mibanAdminProcedure.query(() => getLogisticsServiceHealth()),
  logisticsTest: mibanAdminProcedure
    .input(z.object({
      trackingCompany: z.string().trim().min(1).max(32),
      trackingNo: z.string().trim().regex(/^[A-Za-z0-9-]{6,32}$/),
      phone: z.string().trim().max(30).regex(/^[0-9+\- ]*$/).optional(),
    }))
    .mutation(({ input }) => getShipmentLogistics({ ...input, phone: input.phone || undefined })),
  allOrders: mibanAdminProcedure.query(() => getAllOrders()),
  updateStatus: mibanAdminProcedure
    .input(
      z.object({
        id: z.number(),
        status: z.enum([
          "pending",
          "confirmed",
          "packing",
          "shipped",
          "delivered",
          "cancelled",
        ]),
        trackingNo: z.string().optional(),
        trackingCompany: z.string().optional(),
        adminNote: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (input.status === "shipped" || input.trackingNo !== undefined || input.trackingCompany !== undefined) rejectLegacyFulfillment();
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "DB not available",
        });

      if (input.status === "cancelled") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "请使用“取消订单（退款）”操作，确保退款与库存同步处理",
        });
      }

      await updateOrderStatus(
        input.id,
        input.status,
        ctx.user!.id,
        input.trackingNo,
        input.trackingCompany,
        input.adminNote
      );

      // 如果是确认订单（商家确认付款），且订单快照触发时机为 order_placed，则立即触发分佣
      if (input.status === "confirmed") {
        try {
          const [orderForCommission] = await db
            .select()
            .from(mibanOrders)
            .where(eq(mibanOrders.id, input.id))
            .limit(1);
          if (orderForCommission) {
            const triggerMode =
              (orderForCommission as any).commissionTrigger ??
              "order_confirmed";
            if (triggerMode === "order_placed") {
              const commissionBaseCny =
                getCommissionableOrderAmount(orderForCommission);
              if (commissionBaseCny <= 0) return;
              await triggerMultiLevelCommission({
                orderId: orderForCommission.id,
                orderNo: orderForCommission.orderNo,
                buyerUserId: orderForCommission.userId,
                orderAmount: commissionBaseCny,
                ingredients: (() => {
                  try {
                    return JSON.parse(
                      String(orderForCommission.ingredients ?? "[]")
                    );
                  } catch {
                    return [];
                  }
                })(),
              });
              console.log(
                `[Miban] 订单 ${orderForCommission.orderNo} 触发时机为 order_placed，商家确认后已触发分佣`
              );
            }
          }
        } catch (e: any) {
          console.error("[Miban] order_placed 分佣引擎错误:", e?.message);
        }
      }
    }),

  // 管理员手动确认收货：与 15 天到期自动确认一致，提前结束倒计时
  adminConfirmReceipt: mibanAdminProcedure
    .input(z.object({ orderId: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB not available" });
      const [order] = await db
        .select({ userId: mibanOrders.userId, status: mibanOrders.status })
        .from(mibanOrders)
        .where(eq(mibanOrders.id, input.orderId))
        .limit(1);
      if (!order) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
      if (order.status !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "只有已发货订单才能确认完成" });
      await readyD08Phase2();
      await withGlobalWalletTransaction(order.userId, async transaction => {
        const current = await lockMibanOrderInTransaction(transaction, input.orderId, order.userId);
        if (current.status !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "订单状态不允许确认完成" });
        await assertMibanOrderNoOpenAftersale(transaction, input.orderId);
        const now = new Date();
        const [updated] = await transaction.execute(
          "UPDATE miban_orders SET status='delivered', confirmedAt=?, receiptSource='admin', receiptConfirmedAtMs=? WHERE id=? AND status='shipped'",
          [now, now.getTime(), input.orderId],
        );
        if (Number(updated?.affectedRows) !== 1) throw new TRPCError({ code: "CONFLICT", message: "订单状态已变动，请刷新后重试" });
        await syncMibanOrderOperationsInTransaction(transaction, input.orderId, ctx.user!.id, `admin-receipt:${input.orderId}`);
      });
      return { success: true };
    }),

  // 用户确认收货
  confirmReceipt: protectedProcedure
    .input(z.object({ orderId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const userId = ctx.user!.id;
      // Preflight must complete rollback/release before any infrastructure DDL.
      // The actual receipt transaction still rechecks current actor/order/dispute.
      const preflight = await getDbTransactionConnection();
      if (!preflight) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "收货授权核对不可用" });
      try {
        await preflight.beginTransaction();
        await readCurrentMibanActor(preflight, { id: userId });
        const currentOrder = await lockMibanOrderInTransaction(preflight, input.orderId, userId);
        if (currentOrder.status !== "shipped") throw new TRPCError({ code: "BAD_REQUEST", message: "订单状态不允许确认收货" });
        await preflight.rollback();
      } catch (error) {
        try { await preflight.rollback(); } catch {}
        throw error;
      } finally {
        if ("release" in preflight && typeof preflight.release === "function") preflight.release(); else await preflight.end?.();
      }
      await readyD08Phase2();
      const order = await withGlobalWalletTransaction(userId, async transaction => {
        await lockMibanOrderInTransaction(transaction, input.orderId, userId);
        await assertMibanOrderNoOpenAftersale(transaction, input.orderId);
        const confirmed = await confirmMibanReceiptInTransaction(transaction, input.orderId, userId);
        await syncMibanOrderOperationsInTransaction(transaction, input.orderId, userId, `buyer-receipt:${input.orderId}`);
        return confirmed;
      });

      // 收货后自动把商品款和分销佣金结算到各店铺账户；失败只记日志，不影响收货结果。
      await settleCommerceDistributionForSource("miban", input.orderId);

      // ── 无限级分佣引擎 ──────────────────────────────────────────────────────
      // 按订单快照的触发时机决定是否在确认收货时触发分佣
      const triggerMode = (order as any).commissionTrigger ?? "order_confirmed";
      if (triggerMode === "order_confirmed") {
        try {
          const commissionBaseCny = getCommissionableOrderAmount(order);
          if (commissionBaseCny <= 0) return { success: true };
          await triggerMultiLevelCommission({
            orderId: order.id,
            orderNo: order.orderNo,
            buyerUserId: order.userId,
            orderAmount: commissionBaseCny,
            ingredients: (() => {
              try {
                return JSON.parse(String(order.ingredients ?? "[]"));
              } catch {
                return [];
              }
            })(),
          });
        } catch (e: any) {
          console.error("[Miban] 分佣引擎错误（不影响确认收货）:", e?.message);
        }
      } else {
        console.log(
          `[Miban] 订单 ${order.orderNo} 触发时机为 order_placed，确认收货不再重复触发分佣`
        );
      }

      return { success: true };
    }),

  updateAddress: d36AddressProcedure
    .input(
      z.object({
        orderId: z.number(),
        receiverName: d36ReceiverNameSchema,
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: d36ReceiverAddressSchema,
      })
    )
    .mutation(async ({ input, ctx }) => {
      await withGlobalWalletTransaction(ctx.user!.id, async transaction => {
        await lockD36AddressOwner(transaction, { userId: ctx.user!.id, openId: ctx.user!.openId });
        const order = await lockMibanOrderInTransaction(transaction, input.orderId, ctx.user!.id);
        if (order.status !== "pending") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "仅待确认订单可修改地址" });
        }
        assertD36BuyerOrderAddress(order, input);
        await updateMibanOrderAddressInTransaction(transaction, order, input);
      });
      return { success: true };
    }),

  // 限时商品管理员可代客修正尚未发货的订单地址；不修改用户地址簿，并保留前后快照。
  adminUpdateAddress: mibanAdminProcedure
    .input(
      z.object({
        orderId: z.number(),
        receiverName: z.string().trim().min(1).max(64),
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: z.string().trim().min(5).max(500),
        reason: z.string().trim().min(1, "请填写修改说明").max(500),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const conn = await getLimitedStockTransactionConnection();
      try {
        await (conn as any).beginTransaction();
        await assertMibanRootAdminCurrentRole(conn as any, ctx.user!.id);
        const [rows] = await (conn as any).execute(
          `SELECT id, userId, orderNo, status, ingredients, receiverName, receiverPhone, receiverAddress
           FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE`,
          [input.orderId]
        );
        const order = (rows as any[])[0];
        if (!order)
          throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
        if (!readLimitedProductLine(order)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "仅限时商品订单可在此处修改地址",
          });
        }
        if (
          !["pending", "confirmed", "packing"].includes(String(order.status))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "订单已发货、完成或取消，不能再修改地址",
          });
        }
        await updateMibanOrderAddressInTransaction(conn as any, order, input);
        await (conn as any).execute(
          `INSERT INTO miban_order_operation_logs
           (order_id, operation_type, operator_user_id, reason, before_data, after_data)
           VALUES (?, 'address_update', ?, ?,
             JSON_OBJECT('receiverName', ?, 'receiverPhone', ?, 'receiverAddress', ?),
             JSON_OBJECT('receiverName', ?, 'receiverPhone', ?, 'receiverAddress', ?))`,
          [
            input.orderId,
            ctx.user!.id,
            input.reason,
            order.receiverName,
            order.receiverPhone,
            order.receiverAddress,
            input.receiverName,
            input.receiverPhone,
            input.receiverAddress,
          ]
        );
        await (conn as any).commit();
        return { success: true };
      } catch (error) {
        try {
          await (conn as any).rollback();
        } catch {}
        throw error;
      } finally {
        await closeLimitedStockTransactionConnection(conn);
      }
    }),

  // 奖金预览：模拟分佣计算但不写入数据库
  commissionPreview: mibanAdminProcedure
    .input(z.object({ orderId: z.number() }))
    .query(async ({ input }) => {
      const dbConn = await getDbConnection();
      if (!dbConn)
        return {
          items: [],
          planName: null,
          teamName: null,
          isFallback: false,
          totalCny: 0,
        };

      // 1. 查订单基本信息
      const [orderRows] = (await (dbConn as any).execute(
        `SELECT id, orderNo, userId, totalPrice, ingredients, commission_trigger AS commissionTrigger,
                usdtCnyRateAtOrder FROM miban_orders WHERE id = ? LIMIT 1`,
        [input.orderId]
      )) as [any[], any];
      const order = (orderRows as any[])[0];
      if (!order)
        return {
          items: [],
          planName: null,
          teamName: null,
          isFallback: false,
          totalCny: 0,
        };

      const buyerUserId = order.userId;
      const originalOrderAmount = positiveOrderAmount(order.totalPrice);
      const limitedCommissionBase = getLimitedOrderCommissionBaseCny(order);
      const orderAmount = getCommissionableOrderAmount(order);
      if (
        limitedCommissionBase !== null &&
        (order.commissionTrigger === "not_eligible" || orderAmount <= 0)
      ) {
        return {
          items: [],
          planName: null,
          teamName: null,
          isFallback: false,
          totalCny: 0,
          noConfig: false,
          notEligible: true,
          limitedCommission: true,
          orderAmount: 0,
          originalOrderAmount,
        };
      }
      const cnyRate = parseFloat(order.usdtCnyRateAtOrder ?? "6.7") || 6.7;
      // 计算拨出池：按每种米的 total_payout_rate 加权
      let payoutPool = orderAmount;
      try {
        const ings = (() => {
          try {
            return JSON.parse(String(order.ingredients ?? "[]"));
          } catch {
            return [];
          }
        })();
        if (Array.isArray(ings) && ings.length > 0) {
          const riceIds2 = [
            ...new Set(
              (ings as any[])
                .filter((i: any) => i.riceId > 0)
                .map((i: any) => i.riceId)
            ),
          ] as number[];
          if (riceIds2.length > 0) {
            const ph2 = riceIds2.map(() => "?").join(",");
            const [rateRows3] = (await (dbConn as any).execute(
              `SELECT id, COALESCE(total_payout_rate, 0) AS payout_rate FROM miban_rice_catalog WHERE id IN (${ph2})`,
              riceIds2
            )) as [any[], any];
            const rateMap2: Record<number, number> = {};
            for (const r of rateRows3 as any[])
              rateMap2[Number(r.id)] = parseFloat(r.payout_rate ?? "0");
            let poolSum2 = 0;
            for (const ing of ings as any[]) {
              if (!ing.riceId || ing.riceId <= 0) continue;
              const rate2 = rateMap2[ing.riceId] ?? 0;
              const ingAmt = orderAmount * ((ing.percentage ?? 0) / 100);
              poolSum2 += ingAmt * rate2;
            }
            if (poolSum2 > 0) payoutPool = parseFloat(poolSum2.toFixed(2));
          }
        }
      } catch {
        /* 使用订单全额 */
      }
      // 2. 查找团队
      let teamPlanId: number | null = null;
      let teamMultiplier = 1.0;
      let teamName: string | null = null;
      let planName: string | null = null;
      let isFallback = false;

      const [chainRows] = (await (dbConn as any).execute(
        `
        WITH RECURSIVE chain AS (
          SELECT id, invited_by_user_id, 0 AS depth FROM users WHERE id = ?
          UNION ALL
          SELECT u.id, u.invited_by_user_id, c.depth + 1
          FROM users u INNER JOIN chain c ON u.id = c.invited_by_user_id
          WHERE c.depth < 20
        )
        SELECT id FROM chain ORDER BY depth ASC
      `,
        [buyerUserId]
      )) as [any[], any];
      const chainIds = (chainRows as any[]).map((r: any) => r.id);

      if (chainIds.length > 0) {
        const ph = chainIds.map(() => "?").join(",");
        const [teamRows] = (await (dbConn as any).execute(
          `SELECT t.id, t.name, t.commission_plan_id, COALESCE(t.payout_rate_multiplier, 1.0) AS multiplier, p.name AS plan_name
           FROM miban_teams t
           LEFT JOIN miban_commission_plans p ON t.commission_plan_id = p.id
           WHERE t.root_user_id IN (${ph}) LIMIT 1`,
          chainIds
        )) as [any[], any];
        if ((teamRows as any[]).length > 0) {
          const team = (teamRows as any[])[0];
          teamPlanId = team.commission_plan_id;
          teamMultiplier = parseFloat(team.multiplier ?? "1");
          teamName = team.name;
          planName = team.plan_name;
        }
      }

      // 3. 获取制度层级配置
      let planLevels: { levelIndex: number; rate: number }[] = [];
      let rankBonusConfig: {
        rankIndex: number;
        rankName: string;
        bonusRate: number;
      }[] = [];

      if (teamPlanId) {
        const [lvRows] = (await (dbConn as any).execute(
          `SELECT level_index, rate FROM miban_commission_plan_levels WHERE plan_id = ? ORDER BY level_index ASC`,
          [teamPlanId]
        )) as [any[], any];
        planLevels = (lvRows as any[]).map((r: any) => ({
          levelIndex: Number(r.level_index),
          rate: parseFloat(r.rate),
        }));

        const [rankRows] = (await (dbConn as any).execute(
          `SELECT rank_index, name, bonus_rate FROM miban_plan_ranks WHERE plan_id = ? ORDER BY rank_index ASC`,
          [teamPlanId]
        )) as [any[], any];
        rankBonusConfig = (rankRows as any[]).map((r: any) => ({
          rankIndex: Number(r.rank_index),
          rankName: String(r.name),
          bonusRate: parseFloat(r.bonus_rate ?? "0"),
        }));
      }

      // 全局兜底配置：读取 plan_id + payout_rate_multiplier
      if (planLevels.length === 0) {
        const [cfgRows] = (await (dbConn as any).execute(
          `SELECT plan_id, COALESCE(payout_rate_multiplier, 1.0) AS multiplier FROM miban_commission_config WHERE agent_id IS NULL LIMIT 1`
        )) as [any[], any];
        if ((cfgRows as any[]).length > 0) {
          const globalPlanId = (cfgRows as any[])[0].plan_id;
          const globalMultiplier = parseFloat(
            (cfgRows as any[])[0].multiplier ?? "1"
          );
          if (globalPlanId) {
            isFallback = true;
            teamName = null;
            teamMultiplier = globalMultiplier;
            const [pRows] = (await (dbConn as any).execute(
              `SELECT name FROM miban_commission_plans WHERE id = ? LIMIT 1`,
              [globalPlanId]
            )) as [any[], any];
            planName = (pRows as any[])[0]?.name ?? null;
            const [lvRows2] = (await (dbConn as any).execute(
              `SELECT level_index, rate FROM miban_commission_plan_levels WHERE plan_id = ? ORDER BY level_index ASC`,
              [globalPlanId]
            )) as [any[], any];
            planLevels = (lvRows2 as any[]).map((r: any) => ({
              levelIndex: Number(r.level_index),
              rate: parseFloat(r.rate),
            }));
            const [rankRows2] = (await (dbConn as any).execute(
              `SELECT rank_index, name, bonus_rate FROM miban_plan_ranks WHERE plan_id = ? ORDER BY rank_index ASC`,
              [globalPlanId]
            )) as [any[], any];
            rankBonusConfig = (rankRows2 as any[]).map((r: any) => ({
              rankIndex: Number(r.rank_index),
              rankName: String(r.name),
              bonusRate: parseFloat(r.bonus_rate ?? "0"),
            }));
          }
        }
      }

      if (planLevels.length === 0 && rankBonusConfig.length === 0) {
        return {
          items: [],
          planName: null,
          teamName,
          isFallback,
          totalCny: 0,
          noConfig: true,
        };
      }

      // 4. 模拟代数佣金计算
      const items: {
        type: string;
        userId: number;
        userName: string;
        levelLabel: string;
        commCny: number;
        commUsdt: number;
      }[] = [];
      let currentUserId: number | null = buyerUserId;
      let totalCny = 0;

      for (const level of planLevels) {
        const [parentRows] = (await (dbConn as any).execute(
          `SELECT u.invited_by_user_id, u2.name AS parent_name FROM users u LEFT JOIN users u2 ON u2.id = u.invited_by_user_id WHERE u.id = ? LIMIT 1`,
          [currentUserId]
        )) as [any[], any];
        const parentId: number | null =
          (parentRows as any[])[0]?.invited_by_user_id ?? null;
        const parentName: string =
          (parentRows as any[])[0]?.parent_name ?? `用户#${parentId}`;
        if (!parentId) break;
        const commCny = parseFloat(
          (payoutPool * level.rate * teamMultiplier).toFixed(2)
        );
        if (commCny > 0) {
          items.push({
            type: "gen",
            userId: parentId,
            userName: parentName,
            levelLabel: `第${level.levelIndex}代佣金`,
            commCny,
            commUsdt: parseFloat((commCny / cnyRate).toFixed(4)),
          });
          totalCny += commCny;
        }
        currentUserId = parentId;
      }

      // 5. 模拟直级奖计算
      if (rankBonusConfig.length > 0) {
        const upChain: {
          userId: number;
          rankIndex: number;
          bonusRate: number;
          name: string;
        }[] = [];
        let cur: number | null = buyerUserId;
        while (cur) {
          const [uRows] = (await (dbConn as any).execute(
            `SELECT u.invited_by_user_id, COALESCE(u.miban_rank_index, 1) AS rank_idx, u2.name AS parent_name
             FROM users u LEFT JOIN users u2 ON u2.id = u.invited_by_user_id WHERE u.id = ? LIMIT 1`,
            [cur]
          )) as [any[], any];
          const uRow = (uRows as any[])[0];
          if (!uRow) break;
          const parentId2: number | null = uRow.invited_by_user_id ?? null;
          if (!parentId2) break;
          const rankIdx = Number(uRow.rank_idx ?? 1);
          const rankCfg = rankBonusConfig.find(r => r.rankIndex === rankIdx);
          upChain.push({
            userId: parentId2,
            rankIndex: rankIdx,
            bonusRate: rankCfg?.bonusRate ?? 0,
            name: uRow.parent_name ?? `用户#${parentId2}`,
          });
          cur = parentId2;
          if (upChain.length >= 20) break;
        }
        let allocatedRate = 0;
        for (const person of upChain) {
          const myRate = person.bonusRate;
          if (myRate <= allocatedRate) continue;
          const diff = parseFloat((myRate - allocatedRate).toFixed(4));
          const commCny = parseFloat(
            (payoutPool * diff * teamMultiplier).toFixed(2)
          );
          if (commCny > 0) {
            items.push({
              type: "rank",
              userId: person.userId,
              userName: person.name,
              levelLabel: `直级奖(${(person.bonusRate * 100).toFixed(0)}%档差额${(diff * 100).toFixed(1)}%)`,
              commCny,
              commUsdt: parseFloat((commCny / cnyRate).toFixed(4)),
            });
            totalCny += commCny;
          }
          allocatedRate = myRate;
        }
      }

      const unallocatedCny = parseFloat((orderAmount - totalCny).toFixed(2));
      return {
        items,
        planName,
        teamName,
        isFallback,
        totalCny: parseFloat(totalCny.toFixed(2)),
        orderAmount: parseFloat(orderAmount.toFixed(2)),
        originalOrderAmount,
        limitedCommission: limitedCommissionBase !== null,
        unallocatedCny,
        noConfig: false,
      };
    }),

  // 管理员取消：钱包用户锁→当前管理员角色锁→订单锁→佣金锁；原币退款/回库/状态同事务。
  adminCancel: mibanAdminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB not available" });
      // 这里只读取归属以获取用户锁；状态/金额必须在事务内当前锁定读取后决定。
      const [owner] = await db.select({ userId: mibanOrders.userId }).from(mibanOrders)
        .where(eq(mibanOrders.id, input.id)).limit(1);
      if (!owner) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
      await readyD08Benefits();
      await readyD08Phase2();
      const inventoryConnection = await readyD08LimitedProductManagementTables();
      await (inventoryConnection as any).end();
      const result = await withGlobalWalletTransaction(owner.userId, async transaction => {
        await assertMibanRootAdminCurrentRole(transaction, ctx.user!.id);
        const current = await lockMibanOrderInTransaction(transaction, input.id, owner.userId);
        if (!["pending", "confirmed", "packing", "cancelled"].includes(String(current.status))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "仅未发货订单可取消退款，当前状态不允许退款" });
        }
        const cancelled = await cancelMibanOrderWithWalletRefund({ transaction, userId: owner.userId,
          orderId: input.id, actorUserId: ctx.user!.id });
        await restoreMibanBenefitsForCancelledOrder(transaction, owner.userId, input.id, ctx.user!.id);
        const restocked = await restockMibanLimitedOrderInTransaction(transaction, cancelled.order, ctx.user!.id,
          `管理员取消订单 #${cancelled.order.orderNo}，回补库存`, bumpMibanStockVersionInTransaction);
        await recordMibanRestockedOrderAuditInTransaction(transaction, input.id, ctx.user!.id);
        await syncMibanOrderOperationsInTransaction(transaction, input.id, ctx.user!.id, `admin-refund:${input.id}`, "refund_updated");
        // 防退单套赠品：米伴整单退款与52米单撤销必须同事务，米单已卖出则拒绝本次退款。
        const afGift = await voidMibanAfGiftForCancelledOrderInTransaction(transaction, input.id, ctx.user!.id);
        return { ...cancelled, restocked, afGift };
      });
      const restocked = result.restocked;
      const funding = mibanFundingDeductionAmounts(result.walletPayments);
      return { success: true, refundCny: Number(funding.cnyAmount), refundUsdt: Number(funding.usdtAmount),
        walletPayments: result.walletPayments, alreadyCancelled: result.alreadyCancelled, restocked, afGift: result.afGift };
    }),

  // 管理员删除订单（不退款，直接从数据库删除）
  adminDelete: mibanAdminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "DB not available",
        });
      const [order] = await db
        .select()
        .from(mibanOrders)
        .where(eq(mibanOrders.id, input.id))
        .limit(1);
      if (!order)
        throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在" });
      await readyD08Benefits();
      await readyD08Phase2();
      const { ensureMibanLegacyReconciliationInfrastructure } = await import("./miban-legacy-reconciliation");
      const { ensureMibanSettlementStatementsInfrastructure } = await import("./miban-settlement-statements");
      await readyD08Legacy();
      await readyD08Statements();
      await withGlobalWalletTransaction(order.userId, async transaction => {
        await assertMibanRootAdminCurrentRole(transaction, ctx.user!.id);
        const [current] = await transaction.execute("SELECT id,userId,walletDeductCny,walletDeductUsdt FROM miban_orders WHERE id = ? LIMIT 1 FOR UPDATE", [input.id]);
        if (!Array.isArray(current) || Number(current[0]?.userId) !== order.userId) {
          throw new TRPCError({ code: "CONFLICT", message: "订单归属或状态已变动，请刷新后重试" });
        }
        await assertMibanOrderMayBeHardDeleted(transaction, current[0]);
        // Same physical transaction/order lock: unpaid limited-product evidence also stays archived.
        await assertD17OrderEvidenceRetainedInTransaction(transaction, String(input.id));
        await assertMibanBenefitOrderCanDelete(transaction, order.userId, input.id);
        // 硬删除只允许无付款证据的订单；若仍有米单链接，则同事务撤销，
        // 防止52号账本留下找不到来源的米单。米单已卖出时会抛错阻止删除。
        await voidMibanAfGiftForCancelledOrderInTransaction(transaction, input.id, ctx.user!.id);
        const txDb = drizzle(transaction);
        // Only evidence-free unpaid records may be removed; paid history is never erased.
        await txDb.delete(mibanCommissions).where(eq(mibanCommissions.orderId, input.id));
        await txDb.delete(mibanOrders).where(eq(mibanOrders.id, input.id));
      });
      console.log(
        `[Miban] 管理员删除订单: orderId=${order.id}, orderNo=${order.orderNo}（不退款）`
      );
      return { success: true };
    }),

  // 导出订单CSV
  exportOrders: mibanAdminProcedure
    .input(
      z.object({
        mode: z.enum(["human", "machine_logistics"]).default("human"),
        status: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        keyword: z.string().optional(),
        riceName: z.string().optional(),
        minPrice: z.number().optional(),
        maxPrice: z.number().optional(),
        userId: z.number().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单导出暂不可用，不能按空或零处理" });
      try {
        await (conn as any).beginTransaction();
        await assertMibanRootAdminCurrentRole(conn as any, ctx.user!.id);
        const [rows]: any = await (conn as any).execute(
          `SELECT o.*, CAST(o.id AS CHAR) AS export_id,UNIX_TIMESTAMP(o.createdAt)*1000 AS created_at_ms,u.name AS userName FROM miban_orders o LEFT JOIN users u ON u.id=o.userId ORDER BY o.createdAt ASC FOR SHARE`
        );
        if (!Array.isArray(rows)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "订单导出读取异常，不是空清单" });
        let orders: any[] = rows;
        // 整体订单导出与列表保持一致：旺咔订单也进入当前筛选和 CSV，
        // 订单 ID 加来源前缀，避免与米伴订单编号混淆。
        const wangkaOrders = await getWangkaOrdersForGlobalAdmin(conn as any);
        orders = [
          ...orders,
          ...wangkaOrders.map((order) => ({
            ...order,
            export_id: `wangka-${order.id}`,
            totalWeightJin: null,
            created_at_ms: order.createdAt
              ? new Date(order.createdAt).getTime()
              : null,
          })),
        ];
        if (input.status)
          orders = orders.filter((o: any) => o.status === input.status);
        if (input.startDate)
          orders = orders.filter(
            (o: any) =>
              new Date(o.createdAt) >= new Date(input.startDate + "T00:00:00")
          );
        if (input.endDate)
          orders = orders.filter(
            (o: any) =>
              new Date(o.createdAt) <= new Date(input.endDate + "T23:59:59")
          );
        if (input.riceName) {
          orders = orders.filter((o: any) => {
            try {
              const items = JSON.parse(String(o.ingredients ?? "[]"));
              return (
                Array.isArray(items) &&
                items.some((i: any) => i.name === input.riceName)
              );
            } catch {
              return false;
            }
          });
        }
        if (input.minPrice !== undefined)
          orders = orders.filter(
            (o: any) => Number(o.totalPrice) >= input.minPrice!
          );
        if (input.maxPrice !== undefined)
          orders = orders.filter(
            (o: any) => Number(o.totalPrice) <= input.maxPrice!
          );
        if (input.userId !== undefined)
          orders = orders.filter((o: any) => Number(o.userId) === input.userId);
        if (input.keyword) {
          const kw = input.keyword.toLowerCase();
          orders = orders.filter(
            (o: any) =>
              String(o.id).includes(kw) ||
              (o.orderNo ?? "").toLowerCase().includes(kw) ||
              (o.receiverName ?? "").toLowerCase().includes(kw) ||
              (o.receiverPhone ?? "").toLowerCase().includes(kw) ||
              (o.userName ?? "").toLowerCase().includes(kw)
          );
        }
        const csv = d26LegacyOrdersCsv(orders, input.mode);
        await (conn as any).commit();
        return { csv, count: orders.length, mode: input.mode, importInstructions: D26_TEXT_IMPORT_GUIDANCE };
      } catch (error) {
        try { await (conn as any).rollback(); } catch {}
        throw error;
      } finally {
        await closeLimitedStockTransactionConnection(conn);
      }
    }),

  // 批量导入快递单号（回传CSV匹配更新）
  importTrackingNumbers: mibanAdminProcedure
    .input(
      z.object({
        rows: z.array(
          z.object({
            orderNo: z.string(),
            trackingCompany: z.string().optional(),
            trackingNo: z.string(),
          })
        ),
      })
    )
    .mutation(() => rejectLegacyFulfillment()),

  // 更新管理员备注
  updateAdminNote: mibanAdminProcedure
    .input(z.object({ id: z.number(), adminNote: z.string() }))
    .mutation(async ({ input }) => {
      const db = await getDb();
      if (!db)
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "DB not available",
        });
      await db
        .update(mibanOrders)
        .set({ adminNote: input.adminNote })
        .where(eq(mibanOrders.id, input.id));
      return { success: true };
    }),

  // 团队订单（业务员视图）
  teamOrders: protectedProcedure.query(async ({ ctx }) => {
    const conn = await getDbConnection();
    if (!conn) return [];
    try {
      const [memberRows]: any = await (conn as any).execute(
        "SELECT id FROM users WHERE invited_by = ?",
        [ctx.user!.id]
      );
      const memberIds: number[] = (
        Array.isArray(memberRows) ? memberRows : []
      ).map((r: any) => r.id);
      if (!memberIds.length) return [];
      const placeholders = memberIds.map(() => "?").join(",");
      const [orderRows]: any = await (conn as any).execute(
        `SELECT o.*, u.name as memberName
         FROM miban_orders o
         LEFT JOIN users u ON o.user_id = u.id
         WHERE o.user_id IN (${placeholders})
         ORDER BY o.created_at DESC`,
        memberIds
      );
      return Array.isArray(orderRows) ? orderRows : [];
    } finally {
      try {
        await (conn as any).end();
      } catch {}
    }
  }),
});

// ─── 限时商品下单路由 ─────────────────────────────────────────────────────────
// 名称、售价、规格读取基础资料覆盖；图片/品牌设计仍从既有静态模板继承。
// 浏览器只提交 productKey、skuId、数量和收货信息，不能篡改成交金额或伪造成米种。
export const mibanLimitedProductRouter = router({
  cartAllocationQuote: protectedProcedure.input(mibanD20CartAllocationInputSchema)
    .query(({ ctx, input }) => getMibanD20CartAllocationQuote(ctx.user!.id, input)),
  paymentResult: protectedProcedure.input(d03ResultInputSchema).query(({ ctx, input }) => readMibanD03PaymentResult(ctx, input, rootPaymentConnectionFactory(ctx))),
  invoiceFavorites: protectedProcedure.query(({ ctx }) => readMibanInvoiceFavorites(ctx.user!.id)),
  rememberInvoice: protectedProcedure
    .input(mibanInvoiceRequestSchema)
    .mutation(({ ctx, input }) => rememberMibanInvoice(ctx.user!.id, input)),

  // 精选分类上下架与商品/SKU状态独立，空分类也可管理。
  publicCollections: publicProcedure
    .input(mibanLimitedPreviewInputSchema)
    .query(async ({ ctx }) => {
      const canPreviewInactive = isMibanLimitedPreviewAdministrator(ctx.user);
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "精选分类暂不可用" });
      try {
        await assertD08RequestTablesReady(conn as any, ["miban_limited_collection_state"]);
        // 新频道上线后首次公开读取即补齐行；INSERT IGNORE 不会覆盖管理员已保存的上下架状态。
        await ensureMibanLimitedCollectionTables(conn as any);
        return {
          viewerUserId: ctx.user?.id ?? null,
          canPreviewInactive,
          collections: await readMibanLimitedCollections(conn as any, !canPreviewInactive),
        };
      } finally { await (conn as any).end(); }
    }),
  adminCollections: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "精选分类暂不可用" });
    try {
      await assertD08RequestTablesReady(conn as any, ["miban_limited_collection_state"]);
      return await readMibanLimitedCollections(conn as any, false);
    } finally { await (conn as any).end(); }
  }),
  adminUpdateCollectionState: mibanAdminProcedure
    .input(z.object({ slug: z.string().trim().min(1).max(80), isActive: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "精选分类暂不可用" });
      try {
        await assertD08RequestTablesReady(conn as any, ["miban_limited_collection_state"]);
        return await updateMibanLimitedCollectionState(conn as any, input, ctx.user!.id);
      } finally { await (conn as any).end(); }
    }),

  // 所有米伴可结算入口共用此能力探测；发票开启时前端必须实时验证。
  invoiceSupport: protectedProcedure.query(async () => {
    await readyD08OrderInvoice();
    return { supported: true, version: 1 } as const;
  }),

  // 关注度独立于库存和订单：读取不增加次数，真实点击按唯一事件幂等累计。
  brandAttention: publicProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "关注度暂时无法读取" });
    try {
      await assertD08RequestTablesReady(conn, ["miban_brand_attention_totals", "miban_brand_attention_events"]);
      return await readBrandAttention(conn);
    } finally {
      await conn.end();
    }
  }),
  recordBrandAttention: publicProcedure
    .input(z.object({
      brandSlug: z.string().refine(slug => mibanLimitedAttentionSlugs.some(brandSlug => brandSlug === slug), "品牌不存在"),
      eventId: z.string().uuid(),
    }))
    .mutation(async ({ input, ctx }) => {
      d41AssertRuntimeReady();
      // pool facade不能保证事务使用同一物理连接，必须使用独占连接。
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "关注度暂时无法记录" });
      try {
        await assertD08RequestTablesReady(conn, ["miban_brand_attention_totals", "miban_brand_attention_events"]);
        return await recordBrandAttention(conn, input, tx => d41AttentionInTransaction(tx, ctx));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),

  // 商品热度与品牌关注同构：真实点击幂等累计，读取不增加次数。
  productAttention: publicProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品关注度暂时无法读取" });
    try {
      await assertD08RequestTablesReady(conn, ["miban_product_attention_totals", "miban_product_attention_events"]);
      return await readProductAttention(conn);
    } finally {
      await conn.end();
    }
  }),
  recordProductAttention: publicProcedure
    .input(z.object({
      productKey: z.string().trim().min(1).max(64),
      eventId: z.string().uuid(),
    }))
    .mutation(async ({ input, ctx }) => {
      d41AssertRuntimeReady();
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品关注度暂时无法记录" });
      try {
        await assertD08RequestTablesReady(conn, ["miban_product_attention_totals", "miban_product_attention_events"]);
        return await recordProductAttention(conn, input, tx => d41AttentionInTransaction(tx, ctx));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),

  // 商品分类：公开接口只返回生效标签，后台维护入口仅系统管理员可用。
  classificationTaxonomy: publicProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品分类暂时无法读取" });
    try {
      await assertD08RequestTablesReady(conn, [
        "miban_product_classification_dimensions",
        "miban_product_classification_options",
        "miban_product_classification_modes",
        "miban_product_classification_tags",
      ]);
      return await readClassificationTaxonomy(conn);
    } catch {
      // 分类表迁移尚未执行时，前台继续使用内置分类，不影响搜索与下单。
      return { dimensions: [] };
    } finally {
      await conn.end();
    }
  }),
  classificationTags: publicProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品分类暂时无法读取" });
    try {
      await assertD08RequestTablesReady(conn, [
        "miban_product_classification_dimensions",
        "miban_product_classification_options",
        "miban_product_classification_modes",
        "miban_product_classification_tags",
      ]);
      return await readPublicClassificationTags(conn);
    } catch {
      // 分类表迁移尚未执行时，前台继续使用系统自动标签。
      return [];
    } finally {
      await conn.end();
    }
  }),
  adminClassificationCatalog: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品分类暂时无法读取" });
    try {
      await ensureClassificationTables(conn);
      return await readClassificationAdminCatalog(conn);
    } finally {
      await conn.end();
    }
  }),
  adminSaveProductClassification: mibanAdminProcedure
    .input(z.object({
      productKey: z.string().trim().min(1).max(64),
      dimensions: z.array(z.object({
        dimensionKey: z.string().trim().min(1).max(32).regex(/^[a-z0-9][a-z0-9_-]*$/),
        mode: z.enum(["auto", "manual"]),
        tags: z.array(z.string().trim().min(1).max(64)).max(30),
      })).min(1).max(30),
    }))
    .mutation(async ({ input, ctx }) => {
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "商品分类暂时无法保存" });
      try {
        await ensureClassificationTables(conn);
        return await saveProductClassification(conn, input, String(ctx.user?.id ?? ""));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),
  adminSaveClassificationBatch: mibanAdminProcedure
    .input(z.object({
      dimensionKey: z.string().trim().min(1).max(32).regex(/^[a-z0-9][a-z0-9_-]*$/),
      items: z.array(z.object({
        productKey: z.string().trim().min(1).max(64),
        tags: z.array(z.string().trim().min(1).max(64)).max(30),
      })).min(1).max(200),
    }))
    .mutation(async ({ input, ctx }) => {
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "分类批量保存暂时不可用" });
      try {
        await ensureClassificationTables(conn);
        return await saveClassificationBatch(conn, input, String(ctx.user?.id ?? ""));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),
  adminSaveClassificationOption: mibanAdminProcedure
    .input(z.object({
      dimensionKey: z.string().trim().min(1).max(32).regex(/^[a-z0-9][a-z0-9_-]*$/),
      optionKey: z.string().trim().min(1).max(64).optional(),
      label: z.string().trim().min(1).max(64),
      sortOrder: z.number().int().min(0).max(10000).optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "分类选项暂时无法保存" });
      try {
        await ensureClassificationTables(conn);
        return await saveClassificationOption(conn, input, String(ctx.user?.id ?? ""));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),
  adminSaveClassificationDimension: mibanAdminProcedure
    .input(z.object({
      dimensionKey: z.string().trim().min(1).max(32).regex(/^[a-z0-9][a-z0-9_-]*$/).optional(),
      label: z.string().trim().min(1).max(32),
      sortOrder: z.number().int().min(0).max(10000).optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const conn = await getDbTransactionConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "分类维度暂时无法保存" });
      try {
        await ensureClassificationTables(conn);
        return await saveClassificationDimension(conn, input, String(ctx.user?.id ?? ""));
      } finally {
        if ("release" in conn && typeof conn.release === "function") conn.release();
        else await conn.end();
      }
    }),

  // 同源基础资料 + D16/D19真实可售门禁；后台可读下架内容不授予购买资格。
  publicAvailability: publicProcedure
    .input(mibanLimitedPreviewInputSchema)
    .query(async ({ ctx }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "库存状态暂不可读取，请稍后重试" });
      try {
        const products = await getResolvedMibanLimitedProducts(conn as any);
        const [rows] = await (conn as any).execute(
          `SELECT product_key, sku_id, is_active, stock_qty FROM miban_limited_sku_state`
        );
        const states = new Map<string, { isActive: boolean; stockQty: number }>(
          (Array.isArray(rows) ? rows : []).map((row: any) => [
            `${row.product_key}:${row.sku_id}`,
            { isActive: Number(row.is_active) === 1, stockQty: Number(row.stock_qty) },
          ])
        );
        // 旧站点尚未配置卖家/系列归属时，D16 会让整页商品变成待核对。
        // 此时沿用原有 SKU 上架与库存状态，避免历史商品全部消失；一旦配置卖家体系即恢复严格 D16 校验。
        let supplierCount = 0;
        try {
          const [supplierRows]: any = await (conn as any).execute(
            "SELECT COUNT(*) AS total FROM miban_suppliers"
          );
          supplierCount = Number(Array.isArray(supplierRows) ? supplierRows[0]?.total : 0) || 0;
        } catch (error: any) {
          if ((error?.code ?? error?.cause?.code) !== "ER_NO_SUCH_TABLE") throw error;
        }
        const ready = supplierCount > 0
          ? await getMibanD16PublicAvailability(conn as any)
          : products.flatMap(product =>
              product.skus.map(sku => {
                const state = states.get(`${product.key}:${sku.id}`);
                const stockQty = state?.stockQty ?? null;
                const isOnSale = Boolean(
                  state?.isActive &&
                    sku.active &&
                    product.status === "on_sale" &&
                    stockQty !== null &&
                    stockQty !== 0
                );
                return {
                  productKey: product.key,
                  skuId: sku.id,
                  isOnSale,
                  stockQty,
                  inventoryConfirmation:
                    stockQty === null
                      ? ("pending_check" as const)
                      : stockQty === -1
                        ? ("ready_unlimited" as const)
                        : ("ready_finite" as const),
                };
              })
            );
        const collectionStates = await readMibanLimitedCollectionStates(conn as any);
        return applyMibanLimitedInventoryReadiness(
          buildMibanLimitedPublicAvailability(products, states, collectionStates, ctx.user), ready,
        );
      } finally {
        await (conn as any).end();
      }
    }),

  // 商品页活动角标只需知道活动是否开启及参加商品，不公开活动用户名单；
  // 结算页仅用 eligible 判断当前登录用户是否已被管理员加入活动。
  publicAfGiftBadge: publicProcedure.query(async ({ ctx }) => {
    const settings = await readMibanAfGiftSettings();
    return {
      enabled: settings.enabled,
      productKeys: settings.enabled ? settings.productKeys : [],
      // 活动用户默认全部开启；后台用户搜索修复后再恢复 user_ids 白名单。
      eligible: Boolean(ctx.user && settings.enabled),
    };
  }),

  // 只统计 ingredients 中明确标记为 limited_product 的订单，避免混入普通米伴订单。
  // 按下单创建日（中国时间）归集；已取消订单单列，不能当成有效销售额。
  adminSalesStats: mibanAdminProcedure
    .input(
      z
        .object({
          range: z.enum(["today", "7d", "30d"]).default("7d"),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const range = input?.range ?? "7d";
      const rangeDays = range === "today" ? 1 : range === "30d" ? 30 : 7;
      const today = getShanghaiDateKey(new Date());
      if (!today) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "销售统计日期初始化失败",
        });
      }

      const dateKeys = Array.from({ length: rangeDays }, (_, index) =>
        shiftDateKey(today, -index)
      );
      const dateSet = new Set(dateKeys);
      const buckets = new Map(
        dateKeys.map(date => [
          date,
          {
            date,
            effectiveOrderCount: 0,
            effectiveCny: 0,
            effectiveUsdt: 0,
            cancelledOrderCount: 0,
            cancelledCny: 0,
            cancelledUsdt: 0,
          },
        ])
      );

      const orders = await getAllOrders();
      for (const order of orders) {
        if (!readLimitedProductLine(order)) continue;
        const date = getShanghaiDateKey(order.createdAt);
        if (!date || !dateSet.has(date)) continue;
        const bucket = buckets.get(date);
        if (!bucket) continue;

        const { cny, usdt } = mibanWalletPaymentSalesValue(order);
        if (String(order.status) === "cancelled") {
          bucket.cancelledOrderCount += 1;
          bucket.cancelledCny += cny;
          bucket.cancelledUsdt += usdt;
        } else {
          bucket.effectiveOrderCount += 1;
          bucket.effectiveCny += cny;
          bucket.effectiveUsdt += usdt;
        }
      }

      const daily = dateKeys.map(date => {
        const bucket = buckets.get(date)!;
        return {
          ...bucket,
          effectiveCny: roundSalesAmount(bucket.effectiveCny, 2),
          effectiveUsdt: roundSalesAmount(bucket.effectiveUsdt, 8),
          cancelledCny: roundSalesAmount(bucket.cancelledCny, 2),
          cancelledUsdt: roundSalesAmount(bucket.cancelledUsdt, 8),
        };
      });
      const summary = daily.reduce(
        (total, day) => ({
          effectiveOrderCount:
            total.effectiveOrderCount + day.effectiveOrderCount,
          effectiveCny: total.effectiveCny + day.effectiveCny,
          effectiveUsdt: total.effectiveUsdt + day.effectiveUsdt,
          cancelledOrderCount:
            total.cancelledOrderCount + day.cancelledOrderCount,
          cancelledCny: total.cancelledCny + day.cancelledCny,
          cancelledUsdt: total.cancelledUsdt + day.cancelledUsdt,
        }),
        {
          effectiveOrderCount: 0,
          effectiveCny: 0,
          effectiveUsdt: 0,
          cancelledOrderCount: 0,
          cancelledCny: 0,
          cancelledUsdt: 0,
        }
      );

      return {
        range,
        timezone: "Asia/Shanghai",
        startDate: dateKeys[dateKeys.length - 1],
        endDate: dateKeys[0],
        summary: {
          ...summary,
          effectiveCny: roundSalesAmount(summary.effectiveCny, 2),
          effectiveUsdt: roundSalesAmount(summary.effectiveUsdt, 8),
          cancelledCny: roundSalesAmount(summary.cancelledCny, 2),
          cancelledUsdt: roundSalesAmount(summary.cancelledUsdt, 8),
        },
        daily,
      };
    }),

  // 静态目录只提供图文、规格和价格；此接口叠加运营状态，供管理员按品牌、分类管理。
  adminCatalog: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "库存状态暂不可读取，请稍后重试" });
    try {
      const [rows] = await (conn as any).execute(
        `SELECT product_key, sku_id, is_active, stock_qty, commission_enabled, updated_at
         FROM miban_limited_sku_state`
      );
      const [categoryRows] = await (conn as any).execute(
        `SELECT brand, category, commission_enabled
         FROM miban_limited_category_commission_state`
      );
      const states = new Map(
        (Array.isArray(rows) ? rows : []).map((row: any) => [
          `${row.product_key}:${row.sku_id}`,
          {
            isActive: Number(row.is_active) === 1,
            stockQty: Number(row.stock_qty),
            commissionEnabled: Number(row.commission_enabled) === 1,
            updatedAt: row.updated_at ?? null,
          },
        ])
      );
      const categoryCommissionStates = new Map(
        (Array.isArray(categoryRows) ? categoryRows : []).map((row: any) => [
          `${row.brand}:${row.category}`,
          Number(row.commission_enabled) === 1,
        ])
      );
      return (await getResolvedMibanLimitedProducts(conn as any)).map(product => ({
        key: product.key,
        brand: product.brand,
        category: product.category,
        categoryCommissionEnabled:
          categoryCommissionStates.get(
            `${product.brand}:${product.category}`
          ) === true,
        title: product.detail.title,
        subtitle: product.detail.subtitle,
        image: product.card.image || product.detail.productImage,
        skus: product.skus.map(sku => {
          const state = states.get(`${product.key}:${sku.id}`) ?? {
            isActive: false,
            stockQty: 0,
            commissionEnabled: false,
            updatedAt: null,
          };
          return {
            id: sku.id,
            name: sku.name,
            subtitle: sku.subtitle,
            image: sku.image || product.detail.productImage,
            unitLabel: sku.unitLabel,
            netContentText: sku.netContentText,
            isActive: state.isActive,
            stockQty: state.stockQty,
            commissionEnabled: state.commissionEnabled,
            updatedAt: state.updatedAt,
          };
        }),
      }));
    } finally {
      try {
        await (conn as any).end();
      } catch {}
    }
  }),

  adminUpdateSkuState: mibanAdminProcedure
    .input(
      z.object({
        productKey: z.string().min(1).max(80),
        skuId: z.string().min(1).max(80),
        isActive: z.boolean().optional(),
        // -1 表示不限库存；0 表示售罄；正整数表示启用自动扣减库存。
        stockQty: z.number().int().min(-1).max(1_000_000).optional(),
        expectedStockQty: z.number().int().min(-1).max(2147483647).optional(),
        // 必须同时开启分类总开关与本规格开关，后续新订单才参与既有销售制度。
        commissionEnabled: z.boolean().optional(),
        note: z.string().trim().max(500).optional(),
      }).strict().refine(value => value.stockQty === undefined || value.expectedStockQty !== undefined,
        { message: "修改库存必须提供当前库存快照，请刷新后重试", path: ["expectedStockQty"] })
    )
    .mutation(async ({ input, ctx }) => {
      // D14: reject legacy stock/listing before DDL or state seeds. The existing
      //本人identity/current-admin preflight is retained; commission remains separate.
      assertMibanD14LegacyCommissionOnly(input);
      const product = await getResolvedMibanLimitedProduct(input.productKey);
      const sku = product
        ? getMibanLimitedProductSku(product, input.skuId)
        : null;
      if (!product || !sku)
        throw new TRPCError({ code: "NOT_FOUND", message: "商品规格不存在" });

      const conn = await getLimitedStockTransactionConnection();
      try {
        await (conn as any).beginTransaction();
        await assertMibanRootAdminCurrentRole(conn as any, ctx.user!.id);
        // Re-resolve under the product lock; never trust a removed or changed dynamic SKU.
        const currentProduct = await getResolvedMibanLimitedProduct(input.productKey, conn as any, true);
        if (!currentProduct || !getMibanLimitedProductSku(currentProduct, input.skuId)) {
          throw new TRPCError({ code: "NOT_FOUND", message: "商品规格不存在" });
        }
        const result = await updateMibanLimitedSkuStateInTransaction(conn as any, input, ctx.user!.id);
        if (input.stockQty !== undefined && input.stockQty !== input.expectedStockQty)
          await bumpMibanStockVersionInTransaction(conn as any, input);
        await (conn as any).commit();
        return result;
      } catch (error) {
        try { await (conn as any).rollback(); } catch {}
        throw error;
      } finally { await closeLimitedStockTransactionConnection(conn); }
    }),

  // 分类按钮是批量管理动作：一次开启/关闭该分类下全部规格的奖金资格。
  // 分类开启后仍可在 SKU 层单独关闭某一个商品；分类关闭后单品按钮保持可见但不会参与奖金。
  adminUpdateCategoryCommissionState: mibanAdminProcedure
    .input(
      z.object({
        brand: z.string().trim().min(1).max(80),
        category: z.string().trim().min(1).max(80),
        commissionEnabled: z.boolean(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const catalog = await getResolvedMibanLimitedProducts();
      const exists = catalog.some(
        product =>
          product.brand === input.brand && product.category === input.category
      );
      if (!exists) {
        throw new TRPCError({ code: "NOT_FOUND", message: "商品分类不存在" });
      }
      const conn = await getLimitedStockTransactionConnection();
      try {
        const targetSkus = catalog.flatMap(product =>
          product.brand === input.brand && product.category === input.category
            ? product.skus.map(sku => ({
                productKey: product.key,
                skuId: sku.id,
              }))
            : []
        ).sort((a, b) => `${a.productKey}:${a.skuId}`.localeCompare(`${b.productKey}:${b.skuId}`));
        await (conn as any).beginTransaction();
        await assertMibanRootAdminCurrentRole(conn as any, ctx.user!.id);
        // Lock all actual SKU rows in stable order before changing any switch.
        // A missing row must not silently count as a successfully managed SKU.
        for (const sku of targetSkus) {
          const [rows] = await (conn as any).execute(
            `SELECT is_active, stock_qty, commission_enabled FROM miban_limited_sku_state
             WHERE product_key = ? AND sku_id = ? LIMIT 1 FOR UPDATE`,
            [sku.productKey, sku.skuId]
          );
          if (!(rows as any[])[0]) {
            throw new TRPCError({ code: "CONFLICT", message: "分类商品规格状态缺失，请刷新后重试" });
          }
        }
        await (conn as any).execute(
          `INSERT INTO miban_limited_category_commission_state
           (brand, category, commission_enabled, updated_by)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             commission_enabled = VALUES(commission_enabled),
             updated_by = VALUES(updated_by)`,
          [
            input.brand,
            input.category,
            input.commissionEnabled ? 1 : 0,
            ctx.user!.id,
          ]
        );
        for (const sku of targetSkus) {
          await (conn as any).execute(
            `UPDATE miban_limited_sku_state
             SET commission_enabled = ?, updated_by = ?
             WHERE product_key = ? AND sku_id = ?`,
            [
              input.commissionEnabled ? 1 : 0,
              ctx.user!.id,
              sku.productKey,
              sku.skuId,
            ]
          );
        }
        await (conn as any).commit();
        return {
          success: true,
          commissionEnabled: input.commissionEnabled,
          affectedSkuCount: targetSkus.length,
        };
      } catch (error) {
        try {
          await (conn as any).rollback();
        } catch {}
        throw error;
      } finally {
        await closeLimitedStockTransactionConnection(conn);
      }
    }),

  adminStockMovements: mibanAdminProcedure
    .input(
      z.object({
        productKey: z.string().min(1).max(80),
        skuId: z.string().min(1).max(80),
      })
    )
    .query(async ({ input }) => {
      const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "库存状态暂不可读取，请稍后重试" });
      try {
        const [rows] = await (conn as any).execute(
          `SELECT id, event_type, delta_qty, stock_before, stock_after, order_id, operator_user_id, note, created_at
           FROM miban_limited_stock_movements
           WHERE product_key = ? AND sku_id = ?
           ORDER BY created_at DESC, id DESC
           LIMIT 30`,
          [input.productKey, input.skuId]
        );
        return Array.isArray(rows) ? rows : [];
      } finally {
        try {
          await (conn as any).end();
        } catch {}
      }
    }),

  adminOrders: mibanAdminProcedure
    .input(
      z
        .object({
          brand: z.string().trim().max(80).optional(),
          category: z.string().trim().max(80).optional(),
          productKey: z.string().trim().max(80).optional(),
          skuId: z.string().trim().max(80).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const products = new Map(
        (await getResolvedMibanLimitedProducts()).map(product => [product.key, product])
      );
      const orders = await getAllOrders();
      return orders.flatMap((order: any) => {
        const limitedProducts = readLimitedProductLines(order)
          .map(line => {
            const product = products.get(line.productKey);
            if (!product) return null;
            // 仅历史展示可读取停用规格；购买入口仍使用 active-only helper。
            const sku = !line.skuName || !line.unitLabel
              ? getMibanLimitedProductSkuIncludingInactive(product, line.skuId)
              : undefined;
            return {
              productKey: line.productKey,
              skuId: line.skuId,
              quantity: line.quantity,
              brand: product.brand,
              category: product.category,
              productName: line.name ?? product.detail.title,
              skuName: line.skuName ?? sku?.name ?? line.skuId,
              unitLabel: line.unitLabel ?? sku?.unitLabel ?? "件",
            };
          })
          .filter(Boolean);
        if (limitedProducts.length === 0) return [];
        const matches = limitedProducts.some(
          (line: any) =>
            (!input?.brand || line.brand === input.brand) &&
            (!input?.category || line.category === input.category) &&
            (!input?.productKey || line.productKey === input.productKey) &&
            (!input?.skuId || line.skuId === input.skuId)
        );
        if (!matches) return [];
        return [
          {
            ...order,
            // 保留旧字段以兼容已有管理端，同时提供完整行供合单展示。
            limitedProduct: limitedProducts[0],
            limitedProducts,
          },
        ];
      });
    }),

  // 仅米大娘两款礼盒：一次付全年，连续12个月各发月数量；不接入旧订阅/legacy支付。
  createAnnualOrder: d36AddressProcedure
    .input(
      z.object({
        requestId: d03RequestIdSchema,
        d03RetryToken: z.string().max(2000).optional(),
        productKey: z.enum(["midaniang-classic-rice-gift", "midaniang-family-rice-gift"]),
        skuId: z.string().trim().min(1).max(80),
        quantity: z.number().int().min(1).max(10),
        receiverName: d36ReceiverNameSchema,
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: d36ReceiverAddressSchema,
        addressId: d36AddressIdSchema.optional(),
        addressConfirmed: z.boolean().optional(),
        userNote: z.string().trim().max(500).optional(),
        invoiceRequest: mibanInvoiceRequestSchema.optional(),
        cnyAmount: z.number().finite().min(0),
        paymentAssets: z.array(z.object({ assetCode: z.string(), amount: z.string() })).min(1).max(36),
        paymentQuoteToken: z.string().trim().min(1).max(16000),
        benefitsQuoteToken: z.string().trim().min(1).max(16000).optional(),
        shippingPolicyAcknowledged: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => runMibanD03Payment(ctx, input, "annual", async d03Session => {
      assertMibanD01NewTradeProtocol(input);
      await assertAiWalletOperationEnabled("version:proj_hzxm2t", "order_debit");
      const product = await getResolvedMibanLimitedProduct(input.productKey);
      if (!product || product.brand !== "米大娘" || product.status !== "on_sale") {
        throw new TRPCError({ code: "NOT_FOUND", message: "该米大娘商品暂不可购买全年计划" });
      }
      assertMibanProductShippingForCheckout(product, input.receiverAddress, input.shippingPolicyAcknowledged);
      const sku = getMibanLimitedProductSku(product, input.skuId);
      if (!sku || !sku.active) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "商品规格不可购买" });
      }
      if (input.quantity > sku.maxPurchaseQty) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `每月最多购买 ${sku.maxPurchaseQty}${sku.unitLabel}` });
      }

      // 金额只取共享SKU现价，不接受客户端报价，不添加年付折扣。
      const monthlyCents = Math.round(sku.priceCny * 100) * input.quantity;
      const totalCents = monthlyCents * MIDANIANG_ANNUAL_MONTHS;
      if (!Number.isSafeInteger(monthlyCents) || monthlyCents <= 0 || !Number.isSafeInteger(totalCents)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "全年计划金额必须大于0且有效" });
      }
      const monthlyCny = monthlyCents / 100;
      const userId = ctx.user!.id;
      const benefitItems = [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }];
      await preflightMibanD01NewTrade(ctx, userId, input.paymentQuoteToken, mibanD01TrustedGroups(benefitItems, [product]));
      await readyD08Benefits();
      const benefitQuote = await getMibanBenefitQuote(userId, benefitItems, "annual");
      const totalCny = benefitQuote.result.totalCents / 100;
      const periodTotals = splitMibanBenefitPeriodCents(benefitQuote.result.totalCents, MIDANIANG_ANNUAL_MONTHS);
      const payment = prepareMibanWalletPayment({
        userId, totalCny, paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken,
      });
      if (!payment) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "全年计划必须使用签名钱包报价支付" });
      }
      const funding = mibanFundingDeductionAmounts(payment.deductions);
      // cnyAmount只是所选CNY币量的兼容字段，不能覆盖签名报价核验后的扣款。
      if (paymentDecimalUnits(input.cnyAmount) !== paymentDecimalUnits(funding.cnyAmount)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "人民币分配额与所选支付币量不一致，请刷新报价" });
      }
      const usdtRate = Number(payment.usdtCnyRate);
      if (!Number.isFinite(usdtRate) || usdtRate <= 0) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "当前汇率暂不可用，请稍后再试" });
      }
      // 必须在钱包事务开始前使用既有初始化流程；不绕过库存状态或在事务内执行DDL。
      await readyD08WalletPayment(
        payment.deductions.some(row => row.assetCode !== "CNY" && row.assetCode !== "USDT")
      );
      await readyD08Merchant();
      await readyD08Phase2();
      if (input.invoiceRequest) await readyD08OrderInvoice();
      const periodPayments = splitMibanPaymentDeductionsByTotals(payment.deductions, periodTotals.map(cents => cents / 100));
      const scheduledShipDates = getMidaniangAnnualShipDates(new Date());
      const subscriptionGroupId = `SUB${randomUUID().replace(/-/g, "").slice(0, 29)}`;
      const allocatedOrderNos = new Set<string>();
      const orderNos: string[] = [];
      for (let index = 0; index < MIDANIANG_ANNUAL_MONTHS; index++) {
        let orderNo = "";
        for (let attempt = 0; attempt < 32; attempt++) {
          const candidate = await createUniqueMibanOrderNo();
          if (!allocatedOrderNos.has(candidate)) { orderNo = candidate; break; }
        }
        if (!orderNo) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "无法生成唯一月订单编号，请稍后重试" });
        }
        allocatedOrderNos.add(orderNo);
        orderNos.push(orderNo);
      }

      const inventoryConnection = await readyD08LimitedProductManagementTables();
      await (inventoryConnection as any).end();
      const [commissionLine] = await snapshotLimitedCommissionLines([{
        productKey: product.key, skuId: sku.id, quantity: input.quantity,
        brand: product.brand, category: product.category, commissionBaseCny: monthlyCny,
      }]);
      const commissionBaseCny = Number(commissionLine?.commissionBaseCny ?? 0);
      const commissionTrigger = commissionBaseCny > 0
        ? await getCommissionTriggerSnapshotForBuyer(userId)
        : "not_eligible";
      const productLine = {
        kind: "limited_product" as const,
        productKey: product.key, skuId: sku.id,
        name: product.detail.title, skuName: sku.name,
        image: sku.image || product.detail.productImage,
        quantity: input.quantity, quantityPerOrder: sku.quantityPerOrder,
        unitLabel: sku.unitLabel, netContentText: sku.netContentText,
        unitPriceCny: sku.priceCny, lineTotalCny: monthlyCny,
        // 12单各自快照下单时的资格和月金额，绝不能每单计入全年金额。
        commissionEligible: commissionLine?.commissionEligible === true,
        commissionBaseCny, colorHex: product.card.theme.accent,
        ...mibanProductBasicsOrderSnapshot(product),
      };

      // 年单同样按付款前锁定的52号T+0永续价，全年只生成一张米单。
      const afGiftQuote = await getMibanAfGiftQuote(userId, [{ productKey: product.key, skuId: sku.id }]);
      const receipt = await d03Session.runBusiness(() => withGlobalWalletTransaction(userId, async transaction => {
        await assertRootPaymentSessionInTransaction(transaction, ctx);
        const priorReceipt = await d03Session.begin(transaction);
        if (priorReceipt) return priorReceipt;
        await assertD36CheckoutAddressInTransaction(transaction, { userId, openId: ctx.user!.openId }, input);
        await assertMibanD01CurrentPaymentQuoteInTransaction(transaction, userId, input.paymentQuoteToken);
        for (const group of mibanD01TrustedGroups(benefitItems, [product]).sort((a,b) => a.seriesKey.localeCompare(b.seriesKey)))
          await assertMibanNewTradeSellerInTransaction(transaction, group.seriesKey, group.productKeys);
        await assertD08RootCheckoutReady(transaction, userId, "annual", [product.key], payment.deductions.map(row => row.assetCode));
        await assertMibanProductBasicsCheckout(transaction, [product], input.receiverAddress, input.shippingPolicyAcknowledged);
        await assertMibanBenefitQuote(transaction, userId, benefitItems, "annual", input.benefitsQuoteToken, benefitQuote.result);
        const createdOrders: Array<{ orderId: number; orderNo: string; deductions: MibanPaymentDeduction[] }> = [];
        for (let index = 0; index < MIDANIANG_ANNUAL_MONTHS; index++) {
          const orderNo = orderNos[index];
          const deductions = periodPayments[index];
          const amounts = mibanFundingDeductionAmounts(deductions);
          const orderId = await createOrder({
            orderNo, userId,
            recipeName: mibanOrderRecipeName(product.detail.title, sku.name),
            ingredients: JSON.stringify([{ ...productLine,
              lineTotalCny: periodTotals[index] / 100,
              originalLineTotalCny: monthlyCny,
              benefitSnapshot: { ...mibanBenefitLineSnapshot(benefitQuote.result, product.key, sku.id, periodTotals[index]),
                originalCny: monthlyCny, savedCny: (monthlyCents - periodTotals[index]) / 100 },
            }]) as any,
            totalWeightJin: String(input.quantity) as any,
            totalPrice: (periodTotals[index] / 100).toFixed(2),
            receiverName: input.receiverName, receiverPhone: input.receiverPhone,
            receiverAddress: input.receiverAddress, userNote: input.userNote || undefined,
            productImg: sku.image || product.detail.productImage,
            walletDeductCny: amounts.cnyAmount,
            walletDeductUsdt: amounts.usdtAmount,
            usdtCnyRateAtOrder: payment.usdtCnyRate,
            commissionTrigger, subscriptionGroupId,
            subscriptionMonths: MIDANIANG_ANNUAL_MONTHS,
            subscriptionIndex: index + 1,
            scheduledShipDate: scheduledShipDates[index],
          }, transaction);
          if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });
          const stockReservations = await reserveMibanLimitedSkuLinesInTransaction(transaction,
            [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }], bumpMibanStockVersionInTransaction);
          await recordMibanLimitedStockDeductionsInTransaction(transaction, stockReservations, orderId, userId, orderNo);
          await recordMibanOrderStockEvidenceInTransaction(transaction, orderId,
            [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }], userId);
          createdOrders.push({ orderId, orderNo, deductions });
        }
        // 仅扣一次全年原币合计；按实际月价在各币原生精度内确定性分摊并保存月订单快照。
        await debitMibanWalletPayment({ transaction, userId, payment, orders: createdOrders });
        await recordMibanBenefitUse(transaction, userId, subscriptionGroupId, benefitQuote.result,
          createdOrders.map((order, index) => ({ orderId: order.orderId, totalCents: periodTotals[index] })));
        const paidEvidenceOrders: Array<{ orderId: string; canonicalEvidence: boolean }> = [];
        for (const created of createdOrders) {
          paidEvidenceOrders.push({ orderId: String(created.orderId), canonicalEvidence: await hasCanonicalMibanSellerSnapshot(transaction, created.orderId) });
        }
        await completeMibanD12PaidOrdersInTransaction(transaction,
          paidEvidenceOrders, userId);
        if (afGiftQuote.enabled && afGiftQuote.productKeys.has(product.key)) {
          const giftRate = Number(payment.usdtCnyRate);
          // 赠送基数为商品预先标好的 U 价（商品原价按付款报价汇率折算），不随优惠折扣缩水。
          const annualBase = mibanGiftBaseFromCny(totalCents / 100, giftRate);
          const perOrderBases = Array.from({ length: MIDANIANG_ANNUAL_MONTHS }, () =>
            mibanGiftBaseFromCny(monthlyCents / 100, giftRate));
          const allocated = Math.round(perOrderBases.reduce((sum, value) => sum + value, 0) * 1e8) / 1e8;
          const diff = Math.round((annualBase - allocated) * 1e8) / 1e8;
          if (perOrderBases.length > 0 && diff !== 0) {
            perOrderBases[perOrderBases.length - 1] = Math.round((perOrderBases[perOrderBases.length - 1] + diff) * 1e8) / 1e8;
          }
          await createMibanAfGiftForAnnualInTransaction(transaction, {
            userId,
            subscriptionGroupId,
            ethPrice: afGiftQuote.ethPrice,
            orders: createdOrders.map((created, index) => ({
              mibanOrderId: created.orderId,
              giftBaseUsdt: perOrderBases[index] ?? 0,
            })),
          });
        }
        return d03Session.finish(transaction, {
          orderId: createdOrders[0].orderId, orderNo: createdOrders[0].orderNo,
          orderIds: createdOrders.map(order => order.orderId), orderNos: createdOrders.map(order => order.orderNo),
          totalCny, deductCny: Number(funding.cnyAmount), deductUsdt: Number(funding.usdtAmount),
          walletPayments: payment.deductions,
          subscriptionMonths: MIDANIANG_ANNUAL_MONTHS, subscriptionGroupId,
          orderCount: MIDANIANG_ANNUAL_MONTHS, monthlyQuantity: input.quantity,
          monthlyCny, scheduledShipDates, periodTotalsCny: periodTotals.map(cents => cents / 100), benefits: benefitQuote.result,
        });
      }));
      return receipt;
    }, rootPaymentConnectionFactory(ctx), db => admitMibanD03NewPayment(db, ctx.user!.id, input,
      [{ productKey: input.productKey, skuId: input.skuId, quantity: input.quantity }], "annual"), true)),

  createOrder: d36AddressProcedure
    .input(
      z.object({
        requestId: d03RequestIdSchema,
        d03RetryToken: z.string().max(2000).optional(),
        productKey: z.string().min(1).max(80),
        skuId: z.string().min(1).max(80),
        quantity: z.number().int().min(1).max(20),
        receiverName: d36ReceiverNameSchema,
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: d36ReceiverAddressSchema,
        addressId: d36AddressIdSchema.optional(),
        addressConfirmed: z.boolean().optional(),
        userNote: z.string().trim().max(500).optional(),
        invoiceRequest: mibanInvoiceRequestSchema.optional(),
        cnyAmount: z.number().finite().min(0),
        paymentAssets: z.array(z.object({ assetCode: z.string(), amount: z.string() })).min(1).max(36).optional(),
        paymentQuoteToken: z.string().max(16000).optional(),
        benefitsQuoteToken: z.string().trim().min(1).max(16000).optional(),
        shippingPolicyAcknowledged: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => runMibanD03Payment(ctx, input, "single", async d03Session => {
      assertMibanD01NewTradeProtocol(input);
      await assertAiWalletOperationEnabled(
        "version:proj_hzxm2t",
        "order_debit"
      );

      const product = await getResolvedMibanLimitedProduct(input.productKey);
      if (!product || product.status !== "on_sale") {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "该商品暂未上架或已结束销售",
        });
      }
      assertMibanProductShippingForCheckout(product, input.receiverAddress, input.shippingPolicyAcknowledged);
      const sku = getMibanLimitedProductSku(product, input.skuId);
      if (!sku || !sku.active) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "商品规格不可购买",
        });
      }
      if (input.quantity > sku.maxPurchaseQty) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `单笔最多购买 ${sku.maxPurchaseQty}${sku.unitLabel}`,
        });
      }

      const userId = ctx.user!.id;
      const originalTotalCny = Number((sku.priceCny * input.quantity).toFixed(2));
      const benefitItems = [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }];
      await preflightMibanD01NewTrade(ctx, userId, input.paymentQuoteToken, mibanD01TrustedGroups(benefitItems, [product]));
      await readyD08Benefits();
      const benefitQuote = await getMibanBenefitQuote(userId, benefitItems);
      const totalCny = benefitQuote.result.totalCents / 100;
      if (!Number.isFinite(totalCny) || totalCny <= 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "订单金额必须大于0且有效" });
      }
      const payment = prepareMibanWalletPayment({ userId, totalCny, paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken });
      if (!payment) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "新交易必须使用签名钱包报价" });
      if (payment) await readyD08WalletPayment(payment.deductions.some(row => row.assetCode !== "CNY" && row.assetCode !== "USDT"));
      await readyD08Merchant();
      await readyD08Phase2();
      if (input.invoiceRequest) await readyD08OrderInvoice();
      const funding = payment ? mibanFundingDeductionAmounts(payment.deductions) : null;
      const cnyBalance = (await getGlobalWalletFundingBalance(userId, "CNY")).available;
      const usdtBalance = (await getGlobalWalletFundingBalance(userId, "USDT")).available;
      const usdtRateRaw = await getUsdtCnyRate();
      // 按订单表既有的四位小数精度固化汇率，实际U扣款和退款都能用同一快照复核。
      const usdtRate = payment ? Number(payment.usdtCnyRate) : Number(Number(usdtRateRaw).toFixed(4));
      if (!Number.isFinite(usdtRate) || usdtRate <= 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "当前汇率暂不可用，请稍后再试",
        });
      }

      // 浏览器只提交人民币分配额；剩余应付金额始终由服务端以当前汇率换算为 U。
      const deductCny = funding ? Number(funding.cnyAmount) : Number(input.cnyAmount.toFixed(2));
      if (deductCny > totalCny || (deductCny > 0 && deductCny > cnyBalance)) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `人民币钱包余额不足，本次最多可使用 ¥${Math.max(0, Math.min(totalCny, cnyBalance)).toFixed(2)}`,
        });
      }
      const remainingCnyForUsdt = Number((totalCny - deductCny).toFixed(2));
      const deductUsdt = funding ? Number(funding.usdtAmount) : Number((remainingCnyForUsdt / usdtRate).toFixed(8));
      if (deductUsdt > 0 && deductUsdt > usdtBalance) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `U 钱包余额不足，需要 ${deductUsdt.toFixed(4)} U，当前可用 ${usdtBalance.toFixed(4)} U`,
        });
      }
      // 条件更新保证多个用户同时提交时不会超卖；未设置库存（-1）的 SKU 仍可沿用原有不限量行为。
      const orderNo = await createUniqueMibanOrderNo();
      const inventoryConnection = await readyD08LimitedProductManagementTables();
      await (inventoryConnection as any).end();
      const [commissionLine] = await snapshotLimitedCommissionLines([
        {
          productKey: product.key,
          skuId: sku.id,
          quantity: input.quantity,
          brand: product.brand,
          category: product.category,
          commissionBaseCny: originalTotalCny,
        },
      ]);
      const commissionBaseCny = Number(
        commissionLine?.commissionBaseCny ?? 0
      );
      const commissionTrigger =
        commissionBaseCny > 0
          ? await getCommissionTriggerSnapshotForBuyer(userId)
          : "not_eligible";
      const productLine = {
        kind: "limited_product" as const,
        productKey: product.key,
        skuId: sku.id,
        name: product.detail.title,
        skuName: sku.name,
        quantity: input.quantity,
        quantityPerOrder: sku.quantityPerOrder,
        unitLabel: sku.unitLabel,
        netContentText: sku.netContentText,
        ...(sku.fruitCountPerUnit ? { fruitCountPerUnit: sku.fruitCountPerUnit } : {}),
        unitPriceCny: sku.priceCny,
        lineTotalCny: totalCny,
        originalLineTotalCny: originalTotalCny,
        benefitSnapshot: mibanBenefitLineSnapshot(benefitQuote.result, product.key, sku.id),
        // 资格和金额均以本次成交快照为准；之后修改开关或售价不会追溯影响旧订单。
        commissionEligible: commissionLine?.commissionEligible === true,
        commissionBaseCny,
        colorHex: product.card.theme.accent,
        ...mibanProductBasicsOrderSnapshot(product),
      };

      // 付款前锁定活动商品与52号T+0永续价；行情缺失时在扣款前失败。
      const afGiftQuote = await getMibanAfGiftQuote(userId, [{ productKey: product.key, skuId: sku.id }]);
      const receipt = await d03Session.runBusiness(() => withGlobalWalletTransaction(userId, async transaction => {
        await assertRootPaymentSessionInTransaction(transaction, ctx);
        const priorReceipt = await d03Session.begin(transaction);
        if (priorReceipt) return priorReceipt;
        await assertD36CheckoutAddressInTransaction(transaction, { userId, openId: ctx.user!.openId }, input);
        await assertMibanD01CurrentPaymentQuoteInTransaction(transaction, userId, input.paymentQuoteToken);
        for (const group of mibanD01TrustedGroups(benefitItems, [product]).sort((a,b) => a.seriesKey.localeCompare(b.seriesKey)))
          await assertMibanNewTradeSellerInTransaction(transaction, group.seriesKey, group.productKeys);
        await assertD08RootCheckoutReady(transaction, userId, "single", [product.key], payment.deductions.map(row => row.assetCode));
        await assertMibanProductBasicsCheckout(transaction, [product], input.receiverAddress, input.shippingPolicyAcknowledged);
        await assertMibanBenefitQuote(transaction, userId, benefitItems, "once", input.benefitsQuoteToken, benefitQuote.result);
        const createdOrderId = await createOrder({
          orderNo,
          userId,
          recipeName: mibanOrderRecipeName(product.detail.title, sku.name),
          ingredients: JSON.stringify([productLine]) as any,
          // 旧表字段必须非空；限时商品的数量以 ingredients 中 quantity + unitLabel 为准。
          totalWeightJin: String(input.quantity) as any,
          totalPrice: String(totalCny) as any,
          receiverName: input.receiverName,
          receiverPhone: input.receiverPhone,
          receiverAddress: input.receiverAddress,
          userNote: input.userNote || undefined,
          productImg: sku.image || product.detail.productImage,
          walletDeductCny: funding!.cnyAmount as any,
          walletDeductUsdt: funding!.usdtAmount as any,
          usdtCnyRateAtOrder: String(usdtRate) as any,
          commissionTrigger,
        }, transaction);
        if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId: createdOrderId, userId, invoiceRequest: input.invoiceRequest });
        const stockReservations = await reserveMibanLimitedSkuLinesInTransaction(transaction,
          [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }], bumpMibanStockVersionInTransaction);
        await recordMibanLimitedStockDeductionsInTransaction(transaction, stockReservations, createdOrderId, userId, orderNo);
        await recordMibanOrderStockEvidenceInTransaction(transaction, createdOrderId,
          [{ productKey: product.key, skuId: sku.id, quantity: input.quantity }], userId);
        await debitMibanWalletPayment({ transaction, userId, payment, orders: [{ orderId: createdOrderId, deductions: payment.deductions }] });
        await recordMibanBenefitUse(transaction, userId, orderNo, benefitQuote.result,
          [{ orderId: createdOrderId, totalCents: benefitQuote.result.totalCents }]);
        await completeMibanD12PaidOrdersInTransaction(transaction,
          [{ orderId: String(createdOrderId), canonicalEvidence: await hasCanonicalMibanSellerSnapshot(transaction, createdOrderId) }], userId);
        if (afGiftQuote.enabled && afGiftQuote.productKeys.has(product.key)) {
          await createMibanAfGiftForOrderInTransaction(transaction, {
            userId,
            mibanOrderId: createdOrderId,
            giftBaseUsdt: mibanGiftBaseFromCny(originalTotalCny, usdtRate),
            ethPrice: afGiftQuote.ethPrice,
          });
        }
        return d03Session.finish(transaction, {
          orderId: createdOrderId,
          orderNo,
          totalCny,
          deductCny,
          deductUsdt,
          walletPayments: payment?.deductions ?? [],
          usdtCnyRateAtOrder: payment?.usdtCnyRate ?? usdtRate,
          quantity: input.quantity,
          unitLabel: sku.unitLabel,
          benefits: benefitQuote.result,
        });
      }));
      console.log(`[Miban] 限时商品订单创建并扣款成功: orderId=${receipt.orderId}, product=${product.key}, sku=${sku.id}`);
      return receipt;
    }, rootPaymentConnectionFactory(ctx), db => admitMibanD03NewPayment(db, ctx.user!.id, input,
      [{ productKey: input.productKey, skuId: input.skuId, quantity: input.quantity }], "once"), true)),

  // 全车统一支付、按精选结算组创建独立订单。旧单商品和普通订阅接口保持不变。
  createCartOrder: d36AddressProcedure
    .input(
      z.object({
        requestId: d03RequestIdSchema,
        d03RetryToken: z.string().max(2000).optional(),
        items: z
          .array(
            z.object({
              productKey: z.string().trim().min(1).max(80),
              skuId: z.string().trim().min(1).max(80),
              quantity: z.number().int().min(1).max(20),
            })
          )
          .min(1)
          .max(10),
        receiverName: d36ReceiverNameSchema,
        receiverPhone: mibanReceiverPhoneSchema,
        receiverAddress: d36ReceiverAddressSchema,
        addressId: d36AddressIdSchema.optional(),
        addressConfirmed: z.boolean().optional(),
        userNote: z.string().trim().max(500).optional(),
        invoiceRequest: mibanInvoiceRequestSchema.optional(),
        cnyAmount: z.number().finite().min(0),
        paymentAssets: z.array(z.object({ assetCode: z.string(), amount: z.string() })).min(1).max(36).optional(),
        paymentQuoteToken: z.string().max(16000).optional(),
        benefitsQuoteToken: z.string().trim().min(1).max(16000).optional(),
        cartAllocationQuoteToken: z.string().trim().min(1).max(4000),
        shippingPolicyAcknowledged: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => runMibanD03Payment(ctx, input, "cart", async d03Session => {
      assertMibanD01NewTradeProtocol(input);
      await assertAiWalletOperationEnabled(
        "version:proj_hzxm2t",
        "order_debit"
      );

      const seen = new Set<string>();
      const resolvedLines: Array<
        LimitedProductLine & {
          product: NonNullable<ReturnType<typeof getMibanLimitedProduct>>;
          sku: NonNullable<ReturnType<typeof getMibanLimitedProductSku>>;
          lineTotalCny: number;
          originalLineTotalCny: number;
        }
      > = [];
      const groupedLines = new Map<string, typeof resolvedLines>();
      let totalCents = 0;

      const catalog = await getResolvedMibanLimitedProducts();
      for (const item of input.items) {
        const itemKey = `${item.productKey}:${item.skuId}`;
        if (seen.has(itemKey)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "购物车中存在重复商品，请刷新后重试",
          });
        }
        seen.add(itemKey);
        const product = catalog.find(product => product.key === item.productKey);
        if (!product || product.status !== "on_sale") {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "购物车中有商品暂未上架或已结束销售",
          });
        }
        assertMibanProductShippingForCheckout(product, input.receiverAddress, input.shippingPolicyAcknowledged);
        const sku = getMibanLimitedProductSku(product, item.skuId);
        if (!sku || !sku.active) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "购物车中有商品规格不可购买",
          });
        }
        if (item.quantity > sku.maxPurchaseQty) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `“${sku.name}”单笔最多购买 ${sku.maxPurchaseQty}${sku.unitLabel}`,
          });
        }
        const lineTotalCents =
          Math.round(Number(sku.priceCny) * 100) * item.quantity;
        if (!Number.isFinite(lineTotalCents) || lineTotalCents <= 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "商品金额必须大于0且有效" });
        }
        totalCents += lineTotalCents;
        resolvedLines.push({
          productKey: product.key,
          skuId: sku.id,
          quantity: item.quantity,
          product,
          sku,
          lineTotalCny: Number((lineTotalCents / 100).toFixed(2)),
          originalLineTotalCny: Number((lineTotalCents / 100).toFixed(2)),
        });
        const checkoutGroupKey = product.checkoutGroupKey ?? product.key;
        const group = groupedLines.get(checkoutGroupKey) ?? [];
        group.push(resolvedLines[resolvedLines.length - 1]);
        groupedLines.set(checkoutGroupKey, group);
      }

      const userId = ctx.user!.id;
      await preflightMibanD01NewTrade(ctx, userId, input.paymentQuoteToken, mibanD01TrustedGroups(input.items, catalog));
      await readyD08Benefits();
      const benefitQuote = await getMibanBenefitQuote(userId, input.items);
      for (const line of resolvedLines) {
        const priced = benefitQuote.result.lines.find(item => item.productKey === line.productKey && item.skuId === line.skuId);
        if (!priced) throw new Error("优惠报价缺少购物车商品，请重新确认");
        line.lineTotalCny = priced.totalCents / 100;
      }
      const totalCny = benefitQuote.result.totalCents / 100;
      if (!Number.isFinite(totalCny) || totalCny <= 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "订单金额必须大于0且有效" });
      }
      const payment = prepareMibanWalletPayment({ userId, totalCny, paymentAssets: input.paymentAssets, paymentQuoteToken: input.paymentQuoteToken });
      if (!payment) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "新交易必须使用签名钱包报价" });
      const d20AllocationInput = { items: input.items, paymentAssets: input.paymentAssets!, paymentQuoteToken: input.paymentQuoteToken!, benefitsQuoteToken: input.benefitsQuoteToken! };
      if (payment) await readyD08WalletPayment(payment.deductions.some(row => row.assetCode !== "CNY" && row.assetCode !== "USDT"));
      await readyD08Merchant();
      await readyD08Phase2();
      if (input.invoiceRequest) await readyD08OrderInvoice();
      const funding = payment ? mibanFundingDeductionAmounts(payment.deductions) : null;
      const cnyBalance = (await getGlobalWalletFundingBalance(userId, "CNY")).available;
      const usdtBalance = (await getGlobalWalletFundingBalance(userId, "USDT")).available;
      const usdtRateRaw = payment ? payment.usdtCnyRate : await getUsdtCnyRate();
      const usdtRate = payment ? Number(payment.usdtCnyRate) : Number(Number(usdtRateRaw).toFixed(4));
      if (!Number.isFinite(usdtRate) || usdtRate <= 0) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "当前汇率暂不可用，请稍后再试",
        });
      }
      const deductCny = funding ? Number(funding.cnyAmount) : Number(input.cnyAmount.toFixed(2));
      if (deductCny > totalCny || (deductCny > 0 && deductCny > cnyBalance)) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `人民币钱包余额不足，本次最多可使用 ¥${Math.max(0, Math.min(totalCny, cnyBalance)).toFixed(2)}`,
        });
      }
      if (!payment && groupedLines.size > 1 && paymentDecimalUnits(input.cnyAmount) !== paymentDecimalUnits(deductCny.toFixed(2))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "人民币支付金额最多支持两位小数" });
      }
      const remainingCnyForUsdt = Number((totalCny - deductCny).toFixed(2));
      let deductUsdt = funding ? Number(funding.usdtAmount) : Number((remainingCnyForUsdt / usdtRate).toFixed(8));
      if (!payment && groupedLines.size > 1 && remainingCnyForUsdt > 0) {
        const step = BigInt("10000000000");
        const numerator = paymentDecimalUnits(remainingCnyForUsdt.toFixed(2)) * PAYMENT_SCALE;
        const denominator = paymentDecimalUnits(usdtRate.toFixed(4)) * step;
        deductUsdt = Number(paymentUnitsText((numerator + denominator - BigInt(1)) / denominator * step));
      }
      if (deductUsdt > 0 && deductUsdt > usdtBalance) {
        throw new TRPCError({
          code: "PAYMENT_REQUIRED",
          message: `U 钱包余额不足，需要 ${deductUsdt.toFixed(4)} U，当前可用 ${usdtBalance.toFixed(4)} U`,
        });
      }

      // 旧客户端跨组只使用真实 CNY/USDT 数量与本次服务器汇率，不虚构数字币报价。
      const legacyDeductions: MibanPaymentDeduction[] = [];
      if (!payment) {
        const rateUnits = paymentDecimalUnits(usdtRate.toFixed(4));
        if (deductCny > 0) legacyDeductions.push({
          assetCode: "CNY", amount: paymentUnitsText(paymentDecimalUnits(deductCny.toFixed(2))),
          priceCny: "1", priceUsdt: paymentUnitsText(PAYMENT_SCALE * PAYMENT_SCALE / rateUnits),
          cnyValue: paymentUnitsText(paymentDecimalUnits(deductCny.toFixed(2))),
        });
        if (deductUsdt > 0) legacyDeductions.push({
          assetCode: "USDT", amount: paymentUnitsText(paymentDecimalUnits(deductUsdt.toFixed(8))),
          priceCny: usdtRate.toFixed(4), priceUsdt: "1",
          cnyValue: paymentUnitsText(paymentDecimalUnits(deductUsdt.toFixed(8)) * rateUnits / PAYMENT_SCALE),
        });
      }
      const walletPayments = payment?.deductions ?? legacyDeductions;
      const allocatedOrderNos = new Set<string>();
      const groups = [];
      for (const [checkoutGroupKey, lines] of Array.from(groupedLines.entries())) {
        let orderNo = "";
        for (let attempt = 0; attempt < 32; attempt++) {
          const candidate = await createUniqueMibanOrderNo();
          if (!allocatedOrderNos.has(candidate)) { orderNo = candidate; break; }
        }
        if (!orderNo) throw new Error("无法生成唯一子订单编号，请稍后重试");
        allocatedOrderNos.add(orderNo);
        groups.push({
          checkoutGroupKey, orderNo, reservationOrderNo: orderNo, lines,
          groupLabel: mibanLimitedBrands.find(brand => brand.brand === lines[0].product.brand)?.title ?? lines[0].product.brand,
          totalCny: Number((lines.reduce((sum, line) => sum + Math.round(line.lineTotalCny * 100), 0) / 100).toFixed(2)),
          totalQuantity: lines.reduce((sum, line) => sum + line.quantity, 0),
        });
      }
      if (!payment && groups.length > 1) await readyD08WalletPayment(false);
      const groupDeductions = !payment && groups.length === 1 ? [walletPayments]
        : splitMibanPaymentDeductionsByTotals(walletPayments, groups.map(group => group.totalCny));
      // 全车在同一钱包事务按稳定 SKU 顺序取锁，每个子订单写真实扣减流水。
      const checkoutNo = groups[0].orderNo;
      const stockLines = resolvedLines.map(
        ({ productKey, skuId, quantity }) => ({
          productKey,
          skuId,
          quantity,
        })
      );
      const inventoryConnection = await readyD08LimitedProductManagementTables();
      await (inventoryConnection as any).end();
      const commissionLines = await snapshotLimitedCommissionLines(
        resolvedLines.map(line => ({
          productKey: line.productKey,
          skuId: line.skuId,
          quantity: line.quantity,
          brand: line.product.brand,
          category: line.product.category,
          commissionBaseCny: line.originalLineTotalCny,
        }))
      );
      const commissionBySku = new Map(
        commissionLines.map(line => [
          `${line.productKey}:${line.skuId}`,
          line,
        ])
      );
      const productLines = resolvedLines.map(line => {
        const commissionLine = commissionBySku.get(
          `${line.productKey}:${line.skuId}`
        );
        return {
          kind: "limited_product" as const,
          productKey: line.productKey,
          skuId: line.skuId,
          name: line.product.detail.title,
          skuName: line.sku.name,
          image: line.sku.image || line.product.detail.productImage,
          quantity: line.quantity,
          quantityPerOrder: line.sku.quantityPerOrder,
          unitLabel: line.sku.unitLabel,
          netContentText: line.sku.netContentText,
          ...(line.sku.fruitCountPerUnit ? { fruitCountPerUnit: line.sku.fruitCountPerUnit } : {}),
          unitPriceCny: line.sku.priceCny,
          lineTotalCny: line.lineTotalCny,
          originalLineTotalCny: line.originalLineTotalCny,
          benefitSnapshot: mibanBenefitLineSnapshot(benefitQuote.result, line.productKey, line.skuId),
          commissionEligible: commissionLine?.commissionEligible === true,
          commissionBaseCny: Number(commissionLine?.commissionBaseCny ?? 0),
          colorHex: line.product.card.theme.accent,
          ...mibanProductBasicsOrderSnapshot(line.product),
        };
      });
      const productLineBySku = new Map(productLines.map(line => [`${line.productKey}:${line.skuId}`, line]));
      const preparedGroups: Array<typeof groups[number] & { productLines: typeof productLines; commissionTrigger: string; deductions: typeof groupDeductions[number]; deductCny: number; deductUsdt: number }> = [];
      for (let index = 0; index < groups.length; index++) {
        const group = groups[index];
        const lines = group.lines.map(line => productLineBySku.get(`${line.productKey}:${line.skuId}`)!);
        const commissionBaseCny = Number(lines.reduce((sum, line) => sum + line.commissionBaseCny, 0).toFixed(2));
        const commissionTrigger = commissionBaseCny > 0 ? await getCommissionTriggerSnapshotForBuyer(userId) : "not_eligible";
        const deductions = groupDeductions[index];
        const amounts = mibanFundingDeductionAmounts(deductions);
        preparedGroups.push({ ...group, productLines: lines, commissionTrigger, deductions,
          deductCny: Number(amounts.cnyAmount), deductUsdt: Number(amounts.usdtAmount),
        });
      }
      const totalQuantity = resolvedLines.reduce(
        (sum, line) => sum + line.quantity,
        0
      );
      const afGiftQuote = await getMibanAfGiftQuote(userId, resolvedLines.map(line => ({ productKey: line.productKey, skuId: line.skuId })));
      const receipt = await d03Session.runBusiness(() => withGlobalWalletTransaction(userId, async transaction => {
        await assertRootPaymentSessionInTransaction(transaction, ctx);
        const priorReceipt = await d03Session.begin(transaction);
        if (priorReceipt) return priorReceipt;
        await assertD36CheckoutAddressInTransaction(transaction, { userId, openId: ctx.user!.openId }, input);
        await assertMibanD01CurrentPaymentQuoteInTransaction(transaction, userId, input.paymentQuoteToken);
        for (const group of mibanD01TrustedGroups(input.items, catalog).sort((a,b) => a.seriesKey.localeCompare(b.seriesKey)))
          await assertMibanNewTradeSellerInTransaction(transaction, group.seriesKey, group.productKeys);
        await assertD08RootCheckoutReady(transaction, userId, "cart", resolvedLines.map(line => line.product.key), payment.deductions.map(row => row.assetCode));
        await assertMibanProductBasicsCheckout(transaction, resolvedLines.map(line => line.product), input.receiverAddress, input.shippingPolicyAcknowledged);
        const d20CurrentBenefits = await assertMibanBenefitQuote(transaction, userId, input.items, "once", input.benefitsQuoteToken, benefitQuote.result);
        const d20CurrentCatalog = await getResolvedMibanLimitedProducts(transaction);
        const d20Composition = buildMibanD20AllocationComposition(d20AllocationInput, d20CurrentBenefits, d20CurrentCatalog, payment.deductions);
        assertMibanD20AllocationQuote(input.cartAllocationQuoteToken, userId, d20AllocationInput, d20Composition, process.env.JWT_SECRET ?? "");
        if (d20Composition.groups.length !== preparedGroups.length || d20Composition.groups.some((quoted, index) => {
          const prepared = preparedGroups[index];
          return quoted.checkoutGroupKey !== prepared.checkoutGroupKey ||
            paymentDecimalUnits(quoted.totalCny) !== paymentDecimalUnits(prepared.totalCny) ||
            JSON.stringify(quoted.deductions) !== JSON.stringify(prepared.deductions);
        })) throw new TRPCError({ code: "CONFLICT", message: "子单分组或原币份额已更新，请重新确认" });
        // All supplier/merchant snapshots must lock before SKU locks. A refund holds merchant -> order -> SKU.
        const createdOrders = [];
        for (const group of preparedGroups) {
          const firstLine = group.lines[0];
          const orderId = await createOrder({
            orderNo: group.orderNo, userId,
            recipeName: group.lines.length === 1
              ? mibanOrderRecipeName(firstLine.product.detail.title, firstLine.sku.name)
              : mibanOrderRecipeName(`${firstLine.product.brand}精选`, `${firstLine.product.detail.title}等${group.lines.length}款`),
            ingredients: JSON.stringify(group.productLines) as any,
            // 每单只包含本组数量、商品金额和奖金资格；取消沿用现有订单级链路。
            totalWeightJin: String(group.totalQuantity) as any,
            totalPrice: String(group.totalCny) as any,
            receiverName: input.receiverName, receiverPhone: input.receiverPhone,
            receiverAddress: input.receiverAddress, userNote: input.userNote || undefined,
            productImg: firstLine.sku.image || firstLine.product.detail.productImage,
            walletDeductCny: mibanFundingDeductionAmounts(group.deductions).cnyAmount as any,
            walletDeductUsdt: mibanFundingDeductionAmounts(group.deductions).usdtAmount as any,
            usdtCnyRateAtOrder: String(payment?.usdtCnyRate ?? usdtRate) as any,
            commissionTrigger: group.commissionTrigger,
          }, transaction);
          if (input.invoiceRequest) await insertMibanOrderInvoiceRequest({ transaction, orderId, userId, invoiceRequest: input.invoiceRequest });
          createdOrders.push({ orderId, orderNo: group.orderNo,
            checkoutGroupKey: group.checkoutGroupKey, groupLabel: group.groupLabel,
            totalCny: group.totalCny, deductCny: group.deductCny, deductUsdt: group.deductUsdt,
            walletPayments: group.deductions, itemCount: group.lines.length,
            totalQuantity: group.totalQuantity, lines: group.productLines,
          });
        }
        // Now take every SKU lock in stable order and deduct on this same physical transaction.
        const stockReservations = await reserveMibanLimitedSkuLinesInTransaction(transaction, stockLines, bumpMibanStockVersionInTransaction);
        for (const order of createdOrders) {
          const groupSkuKeys = new Set(order.lines.map(line => `${line.productKey}:${line.skuId}`));
          await recordMibanLimitedStockDeductionsInTransaction(transaction,
            stockReservations.filter(line => groupSkuKeys.has(`${line.productKey}:${line.skuId}`)), order.orderId, userId, order.orderNo);
          await recordMibanOrderStockEvidenceInTransaction(transaction, order.orderId, order.lines, userId);
        }
        const snapshots = createdOrders.map(order => ({ orderId: order.orderId, deductions: order.walletPayments }));
        await debitMibanWalletPayment({ transaction, userId, payment, orders: snapshots });
        await recordMibanBenefitUse(transaction, userId, checkoutNo, benefitQuote.result,
          createdOrders.map(order => ({ orderId: order.orderId, totalCents: Math.round(order.totalCny * 100) })));
        const paidEvidenceOrders: Array<{ orderId: string; canonicalEvidence: boolean }> = [];
        for (const created of createdOrders) {
          paidEvidenceOrders.push({ orderId: String(created.orderId), canonicalEvidence: await hasCanonicalMibanSellerSnapshot(transaction, created.orderId) });
        }
        await completeMibanD12PaidOrdersInTransaction(transaction,
          paidEvidenceOrders, userId);
        if (afGiftQuote.enabled) {
          const giftRate = Number(payment?.usdtCnyRate ?? usdtRate);
          for (const order of createdOrders) {
            const eligibleCny = order.lines
              .filter(line => afGiftQuote.lineKeys.has(mibanAfGiftLineKey(line.productKey, line.skuId)))
              .reduce((sum, line) => sum + Number(line.originalLineTotalCny || 0), 0);
            if (eligibleCny > 0) {
              await createMibanAfGiftForOrderInTransaction(transaction, {
                userId,
                mibanOrderId: order.orderId,
                giftBaseUsdt: mibanGiftBaseFromCny(eligibleCny, giftRate),
                ethPrice: afGiftQuote.ethPrice,
              });
            }
          }
        }
        return d03Session.finish(transaction, {
          orderId: createdOrders[0].orderId,
          orderNo: createdOrders[0].orderNo,
          checkoutNo,
          benefits: benefitQuote.result,
          orders: createdOrders,
          totalCny,
          deductCny,
          deductUsdt,
          usdtCnyRateAtOrder: payment?.usdtCnyRate ?? usdtRate,
          signedRate: payment?.usdtCnyRate ?? usdtRate,
          walletPayments,
          itemCount: resolvedLines.length,
          totalQuantity,
          lines: productLines,
        });
      }));
      return receipt;
    }, rootPaymentConnectionFactory(ctx), db => admitMibanD03NewPayment(db, ctx.user!.id, input, input.items, "once"), true)),

  // 米伴 × 以太坊：米伴后台「优惠设置」内按商品或规格开启；默认关闭，年单商品必选。
  // 用户也必须由管理员在活动里手动开启；商品和用户两项同时满足才参与。
  afGiftSettings: mibanAdminProcedure.query(async () => readMibanAfGiftSettings()),
  saveAfGiftSettings: mibanAdminProcedure
    .input(z.object({
      enabled: z.boolean(),
      productKeys: z.array(z.string().trim().min(1).max(160)).max(500),
      userIds: z.array(z.string().trim().regex(/^\d+$/)).max(5000).default([]),
    }))
    .mutation(async ({ ctx, input }) => {
      await readyMibanAfGiftInfrastructure();
      if (input.enabled) {
        const catalog = await getMibanBenefitsCatalog("miban-limited");
        const rules = await getMibanBenefitActivityRules("miban-limited");
        const conflicts = findRuleConflicts(catalog, rules, input.productKeys);
        if (conflicts.length) {
          const names = Array.from(
            new Set(
              conflicts
                .slice(0, 5)
                .map(rule => `${rule.name || "未命名常规活动"}（${rule.userName || `用户 ${rule.userId}`}）`)
            )
          );
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `所选商品已参加其他活动：${names.join("、")}。请先停用原活动再保存。`,
          });
        }
      }
      return saveMibanAfGiftSettings({ ...input, actorUserId: ctx.user!.id });
    }),
  // 管理员订单卡反查：哪些米伴订单已经生成52米单。
  afGiftLinks: mibanAdminProcedure.query(async () => listMibanAfGiftLinksForAdmin()),

});

// 售后唯一实现由 D 的真实退款服务提供，不保留手填金额/伪完成入口。
export { mibanAftersaleRouter } from "./miban-aftersale";

export const mibanInviteRouter = router({
  myInfo: protectedProcedure.query(({ ctx }) =>
    getOrCreateInviteInfo(ctx.user!.id)
  ),
  validate: publicProcedure
    .input(z.object({ code: z.string().length(6) }))
    .query(async ({ input }) => {
      const inviter = await findUserByInviteCode(input.code);
      if (!inviter) return { valid: false, inviter: null };
      return { valid: true, inviter: { id: inviter.id, name: inviter.name } };
    }),
  bind: protectedProcedure
    .input(z.object({ inviteCode: z.string().length(6) }))
    .mutation(async ({ input, ctx }) => {
      const inviter = await findUserByInviteCode(input.inviteCode);
      if (!inviter)
        throw new TRPCError({ code: "NOT_FOUND", message: "邀请码无效" });
      if (inviter.id === ctx.user!.id)
        throw new TRPCError({ code: "BAD_REQUEST", message: "不能邀请自己" });
      return bindInviter(ctx.user!.id, inviter.id);
    }),
  myInvitedUsers: protectedProcedure.query(({ ctx }) =>
    getMyInvitedUsers(ctx.user!.id)
  ),
});

export const mibanAgentRouter = router({
  myCommissions: protectedProcedure.query(({ ctx }) =>
    getAgentCommissions(ctx.user!.id)
  ),
  myMonthlyStats: protectedProcedure.query(({ ctx }) =>
    getAgentMonthlyStats(ctx.user!.id)
  ),
  myReferrals: protectedProcedure.query(({ ctx }) =>
    getMyInvitedUsers(ctx.user!.id)
  ),
  myInviteInfo: protectedProcedure.query(({ ctx }) =>
    getOrCreateInviteInfo(ctx.user!.id)
  ),
});

export const mibanAdminUserRouter = router({
  list: mibanAdminProcedure.query(() => getAllUsers()),
  // 调账后只读取目标用户，避免为刷新一张钱包卡片重新聚合全站用户。
  walletSnapshot: mibanAdminProcedure
    .input(z.object({ userId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const userList = await getAllUsers(input.userId);
      const user = userList[0];
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "钱包用户不存在" });
      return user;
    }),
  // 手动冻结仅占用可用额，不改变总持有；只读状态绝不读取订单或创建表。
  walletManualFreezeState: mibanAdminProcedure
    .input(z.object({ ledgerId: z.literal(52), userId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }))
    .query(async ({ input }) => {
      await assertAiWalletOperationEnabled("ledger:52", "admin_adjustment");
      return getWalletManualFreezeState(input);
    }),
  walletManualFreeze: mibanAdminProcedure
    .input(z.object({
      ledgerId: z.literal(52), userId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      assetCode: z.enum(AI_WALLET_ASSETS), amount: z.string(), note: z.string().max(500).optional(),
      requestId: z.string().regex(/^[A-Za-z0-9_-]{16,96}$/, "资金请求无效"),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAiWalletOperationEnabled("ledger:52", "admin_adjustment");
      try {
        return await freezeWalletManually({ ...input, actorUserId: ctx.user.id });
      } catch (error: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error?.message || "手动冻结失败" });
      }
    }),
  walletManualRelease: mibanAdminProcedure
    .input(z.object({
      ledgerId: z.literal(52), userId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      freezeId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER), amount: z.string(),
      note: z.string().max(500).optional(), requestId: z.string().regex(/^[A-Za-z0-9_-]{16,96}$/, "资金请求无效"),
    }))
    .mutation(async ({ ctx, input }) => {
      await assertAiWalletOperationEnabled("ledger:52", "admin_adjustment");
      try {
        return await releaseWalletManually({ ...input, actorUserId: ctx.user.id });
      } catch (error: any) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error?.message || "手动解冻失败" });
      }
    }),
  setRole: mibanAdminProcedure
    .input(z.object({ userId: z.number(), role: z.enum(["parent", "baby"]) }))
    .mutation(({ input }) => updateUserMibanRole(input.userId, input.role)),
  // 设置米伴职级（1=米农 2=米商 3=米行 4=米庄 5=米王）
  // 同时同步 miban_role：米农=baby（顾客），米商及以上=parent（经销商）
  setRank: mibanAdminProcedure
    .input(
      z.object({
        userId: z.number(),
        rankIndex: z.number().int().min(1).max(10),
      })
    )
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("DB not available");
      const mibanRole = input.rankIndex >= 2 ? "parent" : "baby";
      await (conn as any).execute(
        `UPDATE users SET miban_rank_index = ?, miban_role = ? WHERE id = ?`,
        [input.rankIndex, mibanRole, input.userId]
      );
      return { ok: true };
    }),
  // ── 统一手动调账（USDT / CNY） ──────────────────────────────────────────────
  walletAdjust: mibanAdminProcedure
    .input(
      z.object({
        userId: z.number().int().positive(),
        currency: z.enum(["USDT", "CNY"]),
        amount: z.number().finite(), // 正数=充值，负数=扣款
        note: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const amount = fundingAmountText(input.amount);
      const type = input.amount >= 0 ? "recharge" : "withdraw";
      // 资金类型和操作时间已提供审计信息；未填写备注时保持为空，不生成占位文字。
      const desc = input.note?.trim() || "";
      await withGlobalWalletTransaction(input.userId, async transaction => {
        if (input.amount < 0) {
          await assertGlobalWalletDebit(transaction, input.userId, input.currency, -input.amount);
        }
        // 更新余额与历史流水共用独占连接；不能用共享 pool 模拟事务。
        const column = input.currency === "USDT" ? "balance" : "cny_balance";
        await transaction.execute(
          `UPDATE users SET ${column} = ${column} + ? WHERE id = ?`,
          [amount, input.userId]
        );
        const [[userRow]] = (await transaction.execute(
          `SELECT ${column} AS balance FROM users WHERE id = ?`,
          [input.userId]
        )) as any[];
        const newBalance = fundingAmountText(Number(userRow?.balance ?? "0"));
        await transaction.execute(
          `INSERT INTO balance_history (user_id, amount, type, currency, balance, description) VALUES (?, ?, ?, ?, ?, ?)`,
          [input.userId, amount, type, input.currency, newBalance, desc]
        );
      });
      return { ok: true };
    }),
  // 52号账本订单数字币的手动加减。与历史 USDT / CNY 调账隔离，
  // 使用不可变多资产流水且服务端禁止把余额扣为负数。
  multiAssetWalletAdjust: mibanAdminProcedure
    .input(
      z.object({
        userId: z.number().int().positive(),
        assetCode: z.enum(AI_WALLET_SETTLEMENT_ASSETS),
        amount: z
          .string()
          .trim()
          .regex(
            /^-?(?:0|[1-9]\d{0,17})(?:\.\d{1,18})?$/,
            "金额格式无效，最多支持18位小数"
          ),
        note: z.string().max(500).optional(),
        requestId: z.string().regex(/^[A-Za-z0-9_-]{16,96}$/, "调账请求无效"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await assertAiWalletOperationEnabled("ledger:52", "admin_adjustment");
      try {
        return await adjustMultiAssetBalance({
          userId: input.userId,
          assetCode: input.assetCode,
          amount: input.amount,
          note: input.note,
          requestId: input.requestId,
          actorUserId: ctx.user.id,
          sourceLedgerId: 52,
        });
      } catch (error: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error?.message || "数字资产调账失败",
        });
      }
    }),
  multiAssetWalletHistory: mibanAdminProcedure
    .input(
      z.object({
        userId: z.number().int().positive(),
        limit: z.number().int().min(1).max(100).optional(),
      })
    )
    .query(async ({ input }) => {
      return await getUserMultiAssetHistory(input.userId, input.limit ?? 100);
    }),
  multiAssetWalletHistoryPage: mibanAdminProcedure
    .input(
      z.object({
        userId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        page: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).default(1),
        pageSize: z.number().int().min(1).max(100).default(10),
        assetCode: z.enum(AI_WALLET_SETTLEMENT_ASSETS).optional(),
      })
    )
    .query(async ({ input }) => {
      return await getUserMultiAssetHistoryPage(input.userId, input.page, input.pageSize, input.assetCode);
    }),
  // 数字资产采用独立不可变账本。仅允许撤回管理员手动调账；转账与担保冻结保持不可撤回。
  multiAssetWalletRevokeAdjustment: mibanAdminProcedure
    .input(
      z.object({
        entryId: z.number().int().positive(),
        mode: z.enum(["reverse", "delete"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await revokeMultiAssetAdminAdjustment({
          entryId: input.entryId,
          actorUserId: ctx.user.id,
          mode: input.mode,
        });
      } catch (error: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error?.message || "数字资产撤回失败",
        });
      }
    }),
  multiAssetWalletUpdateAdjustmentNote: mibanAdminProcedure
    .input(
      z.object({
        entryId: z.number().int().positive(),
        note: z.string().max(500),
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        return await updateMultiAssetAdminAdjustmentNote({
          entryId: input.entryId,
          actorUserId: ctx.user.id,
          note: input.note,
        });
      } catch (error: any) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: error?.message || "数字资产备注更新失败",
        });
      }
    }),
  // 查询指定用户的调账历史（USDT + CNY 合并，最新50条）
  walletHistory: mibanAdminProcedure
    .input(z.object({ userId: z.number(), limit: z.number().optional() }))
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) return [];
      const limit = input.limit ?? 50;
      const [rows] = (await (conn as any).execute(
        `SELECT id, user_id, amount, type, currency, balance, description, created_at
         FROM balance_history
         WHERE user_id = ${input.userId}
         ORDER BY created_at DESC LIMIT ${limit}`
      )) as any[];
      return (Array.isArray(rows) ? rows : []).map((r: any) => ({
        id: Number(r.id),
        userId: Number(r.user_id),
        amount: parseFloat(r.amount ?? "0"),
        type: String(r.type ?? "recharge"),
        note: String(r.description ?? ""),
        currency: String(r.currency ?? "USDT") as "USDT" | "CNY",
        balance: parseFloat(r.balance ?? "0"),
        createdAt: r.created_at ? String(r.created_at) : "",
      }));
    }),
  // 钱包资金走势：返回每日结束时的余额，支持全部用户汇总或指定用户视角。
  walletBalanceTrend: mibanAdminProcedure
    .input(
      z.object({
        days: z
          .union([z.literal(7), z.literal(30), z.literal(60), z.literal(70)])
          .default(30),
        userId: z.number().int().positive().optional(),
      })
    )
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn)
        return {
          days: input.days,
          userId: input.userId ?? null,
          current: { usdt: 0, cny: 0, multiAssets: {} },
          change: { usdt: 0, cny: 0 },
          series: [],
        };
      return await getWalletDailyBalanceTrend(conn, input.days, input.userId);
    }),
  // 全局流水日志（不限用户，支持关键词与日期账本筛选后分页）
  walletGlobalHistory: mibanAdminProcedure
    .input(
      z.object({
        page: z.number().optional(),
        pageSize: z.number().optional(),
        keyword: z.string().max(100).optional(),
        startDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        endDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        includeUnifiedBalance: z.boolean().optional(),
        // true 时按真实钱包事件合并：充值、提现、系统钱包流水及 AF 订单/结算/费用流水。
        includeAllWalletEvents: z.boolean().optional(),
        assetCategory: z.enum(["all", "digital", "stable", "cny"]).optional(),
        assetCode: z.string().trim().min(1).max(32).optional(),
      })
    )
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) return { items: [], total: 0 };
      const page = Math.max(1, Math.floor(input.page ?? 1));
      const pageSize = Math.min(
        50,
        Math.max(1, Math.floor(input.pageSize ?? 20))
      );
      const offset = (page - 1) * pageSize;

      // 充值管理的“全局流水”需要覆盖每一笔真实钱包变动，而不是只看 balance_history。
      // AF 订单买入、卖出结算、管理费和退款会写入 af_manual_balances；已完成充值则以
      // recharge_orders 关联的实际到账金额为准。三源按用户/时间/金额去重，严格对应用户端流水口径。
      if (input.includeAllWalletEvents) {
        // 首次查询时创建第二阶段的独立多资产账本表；该步骤不会写入任何用户余额或流水。
        await assertD08RequestTablesReady(conn as any, ["ai_wallet_asset_balances", "ai_wallet_asset_entries"]);
        const hasManualActions = await hasWalletManualFreezeActions(conn);
        const manualActionUnion = hasManualActions ? `UNION ALL
          SELECT
            CONVERT(CONCAT('manual_hold_', a.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            a.id AS source_id,
            CONVERT('wallet_hold' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            a.user_id,
            CASE WHEN a.direction = 'freeze' THEN -a.amount ELSE a.amount END AS amount,
            CONVERT(CASE WHEN a.direction = 'freeze' THEN 'collateral_lock' ELSE 'collateral_release' END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT(a.asset_code USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(CONCAT(CASE WHEN a.direction = 'freeze' THEN '手动冻结' ELSE '手动解冻' END,
              CASE WHEN a.note = '' THEN '' ELSE CONCAT(' · ', a.note) END) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            a.created_at
          FROM ai_wallet_manual_freeze_actions a
          WHERE a.ledger_id = 52 AND a.source = 'manual' AND a.asset_code IN ('CNY', 'USDT')` : '';
        const eventSourceSql = `
          SELECT
            CONVERT(CONCAT('r_', r.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            r.id AS source_id,
            CONVERT('recharge' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            r.user_id,
            h.amount,
            CONVERT('recharge' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT('USDT' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT('充值到账' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            COALESCE(r.completed_at, r.created_at) AS created_at
          FROM recharge_orders r
          INNER JOIN balance_history h ON h.user_id = r.user_id
            AND h.type = 'recharge' AND h.related_id = r.id
          WHERE r.status = 'completed'

          UNION ALL

          SELECT
            CONVERT(CONCAT('m_', m.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            m.id AS source_id,
            CONVERT('manual' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            m.user_id,
            m.amount,
            CONVERT(CASE
              WHEN m.note LIKE '委托买入%' THEN 'order_buy'
              WHEN m.note LIKE '卖出成交%' THEN 'order_settlement'
              WHEN m.note LIKE '%管理费%' THEN 'management_fee'
              WHEN m.note LIKE '%撤单%' OR m.note LIKE '%退款%' THEN 'refund'
              WHEN m.note LIKE '%提现%' THEN 'withdraw'
              ELSE 'manual'
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT('USDT' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(m.note USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            m.created_at
          FROM af_manual_balances m
          WHERE COALESCE(m.note, '') NOT LIKE '[CNY]%'
            AND COALESCE(m.note, '') NOT LIKE '[BALANCE_BASE]%'
            AND COALESCE(m.note, '') NOT LIKE '[AF52本金冻结迁移-%'

          UNION ALL

          SELECT
            CONVERT(CONCAT('cny_', m.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            m.id AS source_id,
            CONVERT('manual_cny' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            m.user_id,
            m.amount,
            CONVERT(CASE
              WHEN m.note LIKE '%分红冲正%' OR m.note LIKE '%分红回填%' THEN 'ledger_dividend_reversal'
              WHEN m.note LIKE '%股票分红%' OR m.note LIKE '%分红入账%' THEN 'ledger_dividend'
              WHEN m.note LIKE '%提现%' THEN 'withdraw'
              ELSE 'manual'
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT('CNY' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(REPLACE(m.note, '[CNY]', '') USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            m.created_at
          FROM af_manual_balances m
          WHERE COALESCE(m.note, '') LIKE '[CNY]%'

          UNION ALL

          SELECT
            CONVERT(CONCAT('hold_', h.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            h.id AS source_id,
            CONVERT('wallet_hold' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            h.user_id,
            -h.amount AS amount,
            CONVERT('collateral_lock' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT(h.asset_code USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(CASE
              WHEN h.ledger_id = 52 THEN CONCAT('谷底征筹本金 · ', COALESCE(CONCAT('AF', DATE_FORMAT(principal_order.created_at, '%y%m%d'), LPAD(principal_order.id, 6, '0')), h.tag_name))
              ELSE CONCAT('37号账本保证金冻结 · ', h.tag_name)
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            h.created_at
          FROM ai_wallet_project_holds h
          LEFT JOIN af_orders principal_order
            ON principal_order.ledger_id = 52
           AND h.ledger_id = 52
           AND h.tag_name = CONCAT('52号谷底征筹订单 #', principal_order.id, ' 本金')
          WHERE (h.ledger_id = 37 AND h.asset_code IN ('CNY', 'USDT'))
             OR (h.ledger_id = 52 AND h.asset_code = 'USDT' AND h.tag_name LIKE '52号谷底征筹订单 #% 本金')

          UNION ALL

          SELECT
            CONVERT(CONCAT('hold_release_', h.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            h.id AS source_id,
            CONVERT('wallet_hold' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            h.user_id,
            h.amount,
            CONVERT('collateral_release' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT(h.asset_code USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(CASE
              WHEN h.ledger_id = 52 THEN CONCAT('谷底征筹本金 · ', COALESCE(CONCAT('AF', DATE_FORMAT(principal_order_release.created_at, '%y%m%d'), LPAD(principal_order_release.id, 6, '0')), h.tag_name))
              ELSE CONCAT('37号账本保证金解冻 · ', h.tag_name)
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            NULL AS raw_balance,
            h.released_at
          FROM ai_wallet_project_holds h
          LEFT JOIN af_orders principal_order_release
            ON principal_order_release.ledger_id = 52
           AND h.ledger_id = 52
           AND h.tag_name = CONCAT('52号谷底征筹订单 #', principal_order_release.id, ' 本金')
          WHERE ((h.ledger_id = 37 AND h.asset_code IN ('CNY', 'USDT'))
              OR (h.ledger_id = 52 AND h.asset_code = 'USDT' AND h.tag_name LIKE '52号谷底征筹订单 #% 本金'))
            AND h.status = 'released'

          ${manualActionUnion}

          UNION ALL

          SELECT
            CONVERT(CONCAT('bh_', bh.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            bh.id AS source_id,
            CONVERT('balance_history' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            bh.user_id,
            bh.amount,
            CONVERT(CASE
              -- related_id 为空的旧 withdraw 是后台手工扣款的兼容写法，
              -- 并非已发起的链上提现，也不会占用担保额度；展示为支出，真实提现仍保留 withdraw。
              WHEN bh.type = 'withdraw' AND bh.related_id IS NULL THEN 'expense'
              ELSE bh.type
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT(COALESCE(NULLIF(UPPER(bh.currency), ''), 'USDT') USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(bh.description USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            bh.balance AS raw_balance,
            bh.created_at
          FROM balance_history bh
          WHERE NOT (bh.type = 'recharge' AND bh.related_id IS NOT NULL)
            AND COALESCE(bh.description, '') NOT LIKE '%[迁移自af_manual_balances%'
            AND NOT (
              (bh.currency IS NULL OR bh.currency = '' OR UPPER(bh.currency) = 'USDT')
              AND EXISTS (
                SELECT 1 FROM af_manual_balances duplicate_manual
                WHERE duplicate_manual.user_id = bh.user_id
                  AND COALESCE(duplicate_manual.note, '') NOT LIKE '[CNY]%'
                  AND COALESCE(duplicate_manual.note, '') NOT LIKE '[BALANCE_BASE]%'
                  AND ABS(TIMESTAMPDIFF(SECOND, duplicate_manual.created_at, bh.created_at)) <= 2
                  AND ABS(ABS(duplicate_manual.amount) - ABS(bh.amount)) < 0.001
              )
            )

          UNION ALL

          SELECT
            CONVERT(CONCAT('ma_', mae.id) USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_key,
            mae.id AS source_id,
            CONVERT('multi_asset' USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS source_type,
            mae.user_id,
            mae.amount,
            CONVERT(mae.event_type USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS event_type,
            CONVERT(mae.asset_code USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS currency,
            CONVERT(CASE
              -- 52 号融资订单的担保流水保留内部 #id，并补齐管理员可识别的订单编号。
              WHEN mae.event_type IN ('collateral_lock', 'collateral_release')
                AND mae.source_ledger_id = 52
                AND collateral_order.order_no IS NOT NULL
                THEN CONCAT(mae.note, ' · 订单编号 ', collateral_order.order_no)
              ELSE mae.note
            END USING utf8mb4) COLLATE utf8mb4_0900_ai_ci AS note,
            mae.balance_after AS raw_balance,
            mae.created_at
          FROM ai_wallet_asset_entries mae
          LEFT JOIN ledger_orders collateral_order
            ON collateral_order.ledger_id = 52
           AND mae.source_ledger_id = 52
           AND mae.event_type IN ('collateral_lock', 'collateral_release')
           AND mae.note NOT LIKE '%[MANUAL_FREEZE:%'
           AND collateral_order.id = CAST(SUBSTRING_INDEX(mae.note, '#', -1) AS UNSIGNED)
        `;
        const whereParts: string[] = [];
        const whereValues: unknown[] = [];
        const keyword = input.keyword?.trim();
        if (keyword) {
          const like = `%${keyword}%`;
          whereParts.push(`(
            COALESCE(u.name, '') LIKE ?
            OR COALESCE(u.username, '') LIKE ?
            OR COALESCE(wallet_event.note, '') LIKE ?
            OR COALESCE(wallet_event.event_type, '') LIKE ?
            OR CAST(wallet_event.amount AS CHAR) LIKE ?
          )`);
          whereValues.push(like, like, like, like, like);
        }
        if (input.startDate) {
          whereParts.push(`wallet_event.created_at >= ?`);
          whereValues.push(`${input.startDate} 00:00:00`);
        }
        if (input.endDate) {
          whereParts.push(
            `wallet_event.created_at < DATE_ADD(?, INTERVAL 1 DAY)`
          );
          whereValues.push(input.endDate);
        }
        // Filter the deduplicated union, never its source rows or only the current page.
        if (input.assetCategory !== undefined || input.assetCode !== undefined) {
          const assetFilter = buildWalletAssetFilterSql("wallet_event.currency", input);
          whereParts.push(...assetFilter.parts);
          whereValues.push(...assetFilter.values);
        }
        const whereSql = whereParts.length
          ? `WHERE ${whereParts.join(" AND ")}`
          : "";
        const [[countRow]] = (await (conn as any).execute(
          `SELECT COUNT(*) AS total
           FROM (${eventSourceSql}) wallet_event
           LEFT JOIN users u ON u.id = wallet_event.user_id
           ${whereSql}`,
          whereValues
        )) as any[];
        const [rows] = (await (conn as any).execute(
          `SELECT wallet_event.*, u.name AS user_name, u.username
           FROM (${eventSourceSql}) wallet_event
           LEFT JOIN users u ON u.id = wallet_event.user_id
           ${whereSql}
           ORDER BY wallet_event.created_at DESC, wallet_event.event_key DESC
           LIMIT ${pageSize} OFFSET ${offset}`,
          whereValues
        )) as any[];
        const rowList = Array.isArray(rows) ? rows : [];
        const unifiedUsdtBalanceByEventKey = input.includeUnifiedBalance
          ? await getUnifiedWalletBalanceAfterByEventKey(
              conn,
              rowList.map((row: any) => Number(row.user_id))
            )
          : new Map<string, number>();
        return {
          total: Number(countRow?.total ?? 0),
          items: rowList.map((r: any) => {
            const currency = String(r.currency ?? "USDT").toUpperCase() as
              | "USDT"
              | "CNY";
            const isUsdt = currency === "USDT";
            const eventKey = String(r.event_key);
            return {
              id: eventKey,
              sourceId: Number(r.source_id),
              sourceType: String(r.source_type),
              userId: Number(r.user_id),
              userName: r.user_name ?? r.username ?? `用户${r.user_id}`,
              username: r.username ?? "",
              amount: parseFloat(r.amount ?? "0"),
              type: String(r.event_type ?? "manual"),
              note: String(r.note ?? ""),
              currency,
              balance:
                isUsdt && input.includeUnifiedBalance
                  ? (unifiedUsdtBalanceByEventKey.get(eventKey) ?? null)
                  : r.raw_balance == null
                    ? null
                    : parseFloat(r.raw_balance ?? "0"),
              createdAt: r.created_at ? String(r.created_at) : "",
            };
          }),
        };
      }

      const whereParts: string[] = [];
      const whereValues: unknown[] = [];
      const keyword = input.keyword?.trim();
      if (keyword) {
        const like = `%${keyword}%`;
        whereParts.push(`(
          COALESCE(u.name, '') LIKE ?
          OR COALESCE(u.username, '') LIKE ?
          OR COALESCE(bh.description, '') LIKE ?
          OR COALESCE(bh.type, '') LIKE ?
          OR CAST(bh.amount AS CHAR) LIKE ?
        )`);
        whereValues.push(like, like, like, like, like);
      }
      if (input.startDate) {
        whereParts.push(`bh.created_at >= ?`);
        whereValues.push(`${input.startDate} 00:00:00`);
      }
      if (input.endDate) {
        // 结束日期按整日包含，避免用户选择当天时遗漏晚间流水。
        whereParts.push(`bh.created_at < DATE_ADD(?, INTERVAL 1 DAY)`);
        whereValues.push(input.endDate);
      }
      if (input.assetCategory !== undefined || input.assetCode !== undefined) {
        const assetFilter = buildWalletAssetFilterSql("bh.currency", input);
        whereParts.push(...assetFilter.parts);
        whereValues.push(...assetFilter.values);
      }
      const whereSql = whereParts.length
        ? `WHERE ${whereParts.join(" AND ")}`
        : "";
      const [[countRow]] = (await (conn as any).execute(
        `SELECT COUNT(*) as total
         FROM balance_history bh
         LEFT JOIN users u ON u.id = bh.user_id
         ${whereSql}`,
        whereValues
      )) as any[];
      const [rows] = (await (conn as any).execute(
        `SELECT bh.id, bh.user_id, bh.amount, bh.type, bh.currency, bh.balance, bh.description, bh.created_at,
                u.name AS user_name, u.username
         FROM balance_history bh
         LEFT JOIN users u ON u.id = bh.user_id
         ${whereSql}
         ORDER BY bh.created_at DESC, bh.id DESC LIMIT ${pageSize} OFFSET ${offset}`,
        whereValues
      )) as any[];
      const rowList = Array.isArray(rows) ? rows : [];
      const unifiedUsdtBalanceByHistoryId = input.includeUnifiedBalance
        ? await getUnifiedUsdtBalanceAfterByHistoryId(
            conn,
            rowList.map((row: any) => Number(row.user_id))
          )
        : new Map<number, number>();
      return {
        total: Number(countRow?.total ?? 0),
        items: rowList.map((r: any) => {
          const currency = String(r.currency ?? "USDT").toUpperCase() as
            | "USDT"
            | "CNY";
          const historyId = Number(r.id);
          const isUsdt = currency === "USDT";
          return {
            id: historyId,
            userId: Number(r.user_id),
            userName: r.user_name ?? r.username ?? `用户${r.user_id}`,
            username: r.username ?? "",
            amount: parseFloat(r.amount ?? "0"),
            type: String(r.type ?? "recharge"),
            note: String(r.description ?? ""),
            currency,
            // USDT 仅使用与当前用户流水一致的逐笔累计值；不能回退到已被验证失真的旧快照。
            balance:
              isUsdt && input.includeUnifiedBalance
                ? (unifiedUsdtBalanceByHistoryId.get(historyId) ?? null)
                : parseFloat(r.balance ?? "0"),
            createdAt: r.created_at ? String(r.created_at) : "",
          };
        }),
      };
    }),
});

export const mibanAdminCommissionRouter = router({
  configs: mibanAdminProcedure.query(() => getAllCommissionConfigs()),
  setConfig: mibanAdminProcedure
    .input(
      z.object({
        agentId: z.number().nullable(),
        payoutRateMultiplier: z.number().min(0).max(1),
        note: z.string().optional(),
        planId: z.number().optional(),
      })
    )
    .mutation(({ input, ctx }) =>
      setCommissionConfig(
        input.agentId,
        input.payoutRateMultiplier,
        input.note,
        ctx.user!.id,
        input.planId
      )
    ),
  deleteConfig: mibanAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(({ input }) => deleteCommissionConfig(input.id)),
  agentStats: mibanAdminProcedure.query(() => getAllAgentStats()),
  // 待结算佣金列表（管理员查看所有 pending 记录）
  listPending: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) return [];
    const [rows] = await (conn as any).execute(
      `SELECT mc.id, mc.agent_id, mc.order_id, mc.order_no, mc.commission_amount, mc.level_index,
              mc.created_at, mc.note, u.name AS agent_name
       FROM miban_commissions mc
       LEFT JOIN users u ON u.id = mc.agent_id
       WHERE mc.status = 'pending'
       ORDER BY mc.created_at DESC`
    );
    return (rows as any[]).map((r: any) => ({
      id: Number(r.id),
      agentId: Number(r.agent_id),
      agentName: r.agent_name ?? "未知",
      orderId: Number(r.order_id),
      orderNo: String(r.order_no),
      commissionAmount: parseFloat(r.commission_amount ?? "0"),
      levelIndex: Number(r.level_index ?? 0),
      note: r.note ?? "",
      createdAt: r.created_at ? String(r.created_at) : "",
    }));
  }),
  // 批量手动结算（管理员确认，打款入账）
  settleMany: mibanAdminProcedure
    .input(z.object({ ids: z.array(z.number()).min(1) }))
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("DB not available");
      const ph = input.ids.map(() => "?").join(",");
      // 查出待结算记录
      const [rows] = await (conn as any).execute(
        `SELECT id, agent_id, commission_amount, order_id, note FROM miban_commissions WHERE id IN (${ph}) AND status = 'pending'`,
        input.ids
      );
      if (!(rows as any[]).length) return { settled: 0 };
      // 查汇率（取第一条订单的汇率，兜底7.2）
      let cnyRate = 7.2;
      try {
        const firstOrderId = (rows as any[])[0].order_id;
        const [rateRows] = await (conn as any).execute(
          `SELECT usdtCnyRateAtOrder FROM miban_orders WHERE id = ? LIMIT 1`,
          [firstOrderId]
        );
        cnyRate =
          parseFloat((rateRows as any[])[0]?.usdtCnyRateAtOrder ?? "7.2") ||
          7.2;
      } catch {}
      let settled = 0;
      for (const row of rows as any[]) {
        const commCny = parseFloat(row.commission_amount ?? "0");
        const commUsdt = parseFloat((commCny / cnyRate).toFixed(6));
        const now = new Date().toISOString().slice(0, 19).replace("T", " ");
        const [claimed] = await (conn as any).execute(
          `UPDATE miban_commissions SET status='settled', settled_at=? WHERE id=? AND status='pending'`,
          [now, row.id]
        );
        // Cancellation may have atomically voided pending after the initial list read.
        // Only the winner of the pending -> settled conditional update may credit it.
        if (Number((claimed as any).affectedRows) !== 1) continue;
        await addUserBalance(
          Number(row.agent_id),
          commUsdt,
          "commission",
          Number(row.order_id),
          `[手动结算] ${row.note ?? ""} +${commUsdt.toFixed(4)} USDT (¥${commCny.toFixed(2)})`
        );
        settled++;
      }
      return { settled };
    }),
});

// D41: keep old export compatible, without leaving the unscoped legacy router reachable.
export const mibanCartRouter = mibanD41CartRouter;

// ─── 管理员身份切换路由（仅 super_admin 可用）────────────────────────────────
// 固定的三个账号（方便在不同身份视角间切换）
const MIBAN_SWITCH_ACCOUNTS = [
  { username: "jiang", label: "管理员", role: "admin" },
  { username: "hyy329", label: "米商", role: "parent" },
  { username: "yunting", label: "顾客", role: "baby" },
];
// 所有可互切账号（包括管理员）
const ALL_SWITCH_USERNAMES = ["jiang", "hyy329", "yunting"];

export const mibanImpersonateRouter = router({
  // 获取可切换的账号列表（含当前登录账号信息）
  switchList: mibanAdminProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    const result = [];
    for (const acct of MIBAN_SWITCH_ACCOUNTS) {
      const [u] = await db
        .select({
          id: users.id,
          name: users.name,
          username: users.username,
          avatar: users.avatar,
          role: users.role,
        })
        .from(users)
        .where(eq(users.username, acct.username))
        .limit(1);
      if (u) result.push({ ...u, label: acct.label });
    }
    return result;
  }),

  // 切换到指定用户（返回该用户的 session token，前端用 saveToken 写入存储后刷新页面）
  switchTo: mibanAdminProcedure
    .input(z.object({ username: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const allowed = MIBAN_SWITCH_ACCOUNTS.map(a => a.username);
      if (!allowed.includes(input.username)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "该账号不在切换列表中",
        });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [u] = await db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(eq(users.username, input.username))
        .limit(1);
      if (!u) throw new TRPCError({ code: "NOT_FOUND", message: "用户不存在" });
      const token = await sdk.createSupportSessionToken(ctx.req, u.id.toString());
        await sdk.preserveNativeReturn(ctx.req, ctx.res);
      ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: 1800000 });
      return { token: "", supportReadonly: true, userId: u.id, name: u.name, username: u.username };
    }),

  // 获取完整切换列表，仅系统管理员可使用。
  fullSwitchList: mibanAdminProcedure.query(async () => {
    const db = await getDb();
    if (!db) return null;
    const result = [];
    for (const acct of MIBAN_SWITCH_ACCOUNTS) {
      const [u] = await db
        .select({
          id: users.id,
          name: users.name,
          username: users.username,
          role: users.role,
        })
        .from(users)
        .where(eq(users.username, acct.username))
        .limit(1);
      const label =
        acct.role === "admin"
          ? "管理员"
          : acct.role === "parent"
            ? "米商"
            : "顾客";
      if (u) result.push({ ...u, label });
    }
    return result;
  }),

  // 切换到任意受控账号，仅系统管理员可使用。
  switchToAny: mibanAdminProcedure
    .input(z.object({ username: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ALL_SWITCH_USERNAMES.includes(input.username)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "目标账号不在切换列表中",
        });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [u] = await db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(eq(users.username, input.username))
        .limit(1);
      if (!u) throw new TRPCError({ code: "NOT_FOUND", message: "用户不存在" });
      const token = await sdk.createSupportSessionToken(ctx.req, u.id.toString());
        await sdk.preserveNativeReturn(ctx.req, ctx.res);
      ctx.res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(ctx.req), maxAge: 1800000 });
      return { token: "", supportReadonly: true, userId: u.id, name: u.name, username: u.username };
    }),
});

// ─── 库存管理路由 ─────────────────────────────────────────────────────────────
export const mibanInventoryRouter = router({
  // 查询所有米种的当前库存（含零库存）
  stockList: mibanAdminProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) return [];
    // 以 miban_rice_catalog 为基准，LEFT JOIN 库存快照
    const [rows]: any = await (conn as any).execute(`
      SELECT c.id AS catalogId, c.stdName AS riceName, c.category, c.colorHex,
             COALESCE(s.stock_jin, 0) AS stockJin, c.price_per_jin AS pricePerJin
      FROM \`miban_rice_catalog\` c
      LEFT JOIN \`miban_inventory_stock\` s ON s.catalog_id = c.id
      WHERE c.isActive = 1
      ORDER BY c.sortOrder ASC, c.id ASC
    `);
    return (Array.isArray(rows) ? rows : []).map((r: any) => ({
      catalogId: Number(r.catalogId),
      riceName: String(r.riceName),
      category: String(r.category),
      colorHex: String(r.colorHex),
      stockJin: parseFloat(String(r.stockJin ?? 0)),
      pricePerJin: parseFloat(String(r.pricePerJin ?? 0)),
    }));
  }),

  // 查询流水记录（最近200条）
  logList: mibanAdminProcedure
    .input(
      z.object({
        catalogId: z.number().optional(),
        limit: z.number().min(1).max(500).default(100),
      })
    )
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) return [];
      let sql2 = `SELECT * FROM \`miban_inventory_logs\``;
      const params: any[] = [];
      if (input.catalogId) {
        sql2 += ` WHERE catalog_id = ?`;
        params.push(input.catalogId);
      }
      sql2 += ` ORDER BY created_at DESC LIMIT ?`;
      params.push(input.limit);
      const [rows]: any = await (conn as any).execute(sql2, params);
      return (Array.isArray(rows) ? rows : []).map((r: any) => ({
        id: Number(r.id),
        catalogId: Number(r.catalog_id),
        riceName: String(r.rice_name),
        type: String(r.type) as "in" | "out",
        qtyJin: parseFloat(String(r.qty_jin)),
        costPerJin:
          r.cost_per_jin != null ? parseFloat(String(r.cost_per_jin)) : null,
        note: r.note ?? null,
        operator: r.operator ?? null,
        createdAt:
          r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at),
      }));
    }),

  // 入库操作
  stockIn: mibanAdminProcedure
    .input(
      z.object({
        catalogId: z.number(),
        qtyJin: z.number().positive(),
        costPerJin: z.number().min(0).optional(),
        note: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // 获取米种名称
      const [catRows]: any = await (conn as any).execute(
        "SELECT stdName FROM `miban_rice_catalog` WHERE id = ?",
        [input.catalogId]
      );
      const cat = Array.isArray(catRows) ? catRows[0] : catRows;
      if (!cat)
        throw new TRPCError({ code: "NOT_FOUND", message: "米种不存在" });
      const operator = (ctx.user as any)?.username ?? "admin";
      // 写流水
      await (conn as any).execute(
        `INSERT INTO \`miban_inventory_logs\` (catalog_id, rice_name, type, qty_jin, cost_per_jin, note, operator) VALUES (?, ?, 'in', ?, ?, ?, ?)`,
        [
          input.catalogId,
          cat.stdName,
          input.qtyJin,
          input.costPerJin ?? null,
          input.note ?? null,
          operator,
        ]
      );
      // 更新库存快照（INSERT ON DUPLICATE KEY UPDATE）
      await (conn as any).execute(
        `INSERT INTO \`miban_inventory_stock\` (catalog_id, rice_name, stock_jin) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE stock_jin = stock_jin + VALUES(stock_jin), rice_name = VALUES(rice_name)`,
        [input.catalogId, cat.stdName, input.qtyJin]
      );
      return { success: true };
    }),

  // 手动出库（管理员手动扣减，如损耗/盘点）
  stockOut: mibanAdminProcedure
    .input(
      z.object({
        catalogId: z.number(),
        qtyJin: z.number().positive(),
        note: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const [catRows]: any = await (conn as any).execute(
        "SELECT stdName FROM `miban_rice_catalog` WHERE id = ?",
        [input.catalogId]
      );
      const cat = Array.isArray(catRows) ? catRows[0] : catRows;
      if (!cat)
        throw new TRPCError({ code: "NOT_FOUND", message: "米种不存在" });
      // 检查库存是否足够
      const [stockRows]: any = await (conn as any).execute(
        "SELECT stock_jin FROM `miban_inventory_stock` WHERE catalog_id = ?",
        [input.catalogId]
      );
      const stock = Array.isArray(stockRows) ? stockRows[0] : stockRows;
      const current = parseFloat(String(stock?.stock_jin ?? 0));
      if (current < input.qtyJin)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `库存不足，当前库存 ${current} 斤`,
        });
      const operator = (ctx.user as any)?.username ?? "admin";
      await (conn as any).execute(
        `INSERT INTO \`miban_inventory_logs\` (catalog_id, rice_name, type, qty_jin, note, operator) VALUES (?, ?, 'out', ?, ?, ?)`,
        [
          input.catalogId,
          cat.stdName,
          input.qtyJin,
          input.note ?? null,
          operator,
        ]
      );
      await (conn as any).execute(
        `UPDATE \`miban_inventory_stock\` SET stock_jin = GREATEST(0, stock_jin - ?) WHERE catalog_id = ?`,
        [input.qtyJin, input.catalogId]
      );
      return { success: true };
    }),

  // 删除流水记录（仅管理员）
  logDelete: mibanAdminProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      // 先查出该记录，反向修正库存
      const [logRows]: any = await (conn as any).execute(
        "SELECT * FROM `miban_inventory_logs` WHERE id = ?",
        [input.id]
      );
      const log = Array.isArray(logRows) ? logRows[0] : logRows;
      if (!log) throw new TRPCError({ code: "NOT_FOUND" });
      const delta =
        log.type === "in"
          ? -parseFloat(String(log.qty_jin))
          : parseFloat(String(log.qty_jin));
      await (conn as any).execute(
        `UPDATE \`miban_inventory_stock\` SET stock_jin = GREATEST(0, stock_jin + ?) WHERE catalog_id = ?`,
        [delta, log.catalog_id]
      );
      await (conn as any).execute(
        "DELETE FROM `miban_inventory_logs` WHERE id = ?",
        [input.id]
      );
      return { success: true };
    }),
});

// ─── 收货地址路由 ─────────────────────────────────────────────────────────────
export const mibanAddressRouter = router({
  confirmCheckout: d36AddressProcedure.input(z.object({
    receiverName: d36ReceiverNameSchema, receiverPhone: mibanReceiverPhoneSchema,
    receiverAddress: d36ReceiverAddressSchema, addressId: d36AddressIdSchema.optional(),
    addressConfirmed: z.literal(true),
  })).query(async ({ ctx, input }) => {
    await withGlobalWalletTransaction(ctx.user!.id, transaction => assertD36CheckoutAddressInTransaction(transaction,
      { userId: ctx.user!.id, openId: ctx.user!.openId }, input));
    return { supported: true as const, version: 1 };
  }),
  list: d36AddressProcedure.query(async ({ ctx }) => {
    const conn = await getDbConnection();
    if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "收货地址暂不可用，请稍后重试" });
    const userId = ctx.user!.openId || String(ctx.user!.id);
    let rows: any;
    try {
      [rows] = await (conn as any).execute(
        `SELECT a.*, CAST(a.id AS CHAR) AS id,
          (SELECT MAX(o.created_at) FROM wangka_orders o
            WHERE o.user_id = ? AND o.receiver_address_id = a.id) AS last_used_at
         FROM miban_addresses a
         WHERE a.user_id = ?
         ORDER BY (last_used_at IS NULL) ASC, last_used_at DESC, a.is_default DESC, a.created_at DESC`,
        [ctx.user!.id, userId]
      );
    } catch (error: any) {
      // 米伴地址簿与旺咔共用；旺咔尚未初始化时不能让整个地址簿不可用。
      if (error?.code !== "ER_NO_SUCH_TABLE" && error?.errno !== 1146) throw error;
      [rows] = await (conn as any).execute(
        "SELECT *, CAST(id AS CHAR) AS id FROM miban_addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC",
        [userId]
      );
    }
    return (Array.isArray(rows) ? rows : []) as any[];
  }),
  add: d36AddressProcedure.input(d36AddressFieldsSchema).mutation(({ ctx, input }) =>
    withGlobalWalletTransaction(ctx.user!.id, transaction => addD36AddressInTransaction(transaction,
      { userId: ctx.user!.id, openId: ctx.user!.openId }, input))),
  update: d36AddressProcedure.input(d36AddressFieldsSchema.extend({ id: d36AddressIdSchema })).mutation(({ ctx, input }) =>
    withGlobalWalletTransaction(ctx.user!.id, transaction => updateD36AddressInTransaction(transaction,
      { userId: ctx.user!.id, openId: ctx.user!.openId }, input.id, input))),
  delete: d36AddressProcedure.input(z.object({ id: d36AddressIdSchema })).mutation(({ ctx, input }) =>
    withGlobalWalletTransaction(ctx.user!.id, transaction => deleteD36AddressInTransaction(transaction,
      { userId: ctx.user!.id, openId: ctx.user!.openId }, input.id))),
  setDefault: d36AddressProcedure.input(z.object({ id: d36AddressIdSchema })).mutation(({ ctx, input }) =>
    withGlobalWalletTransaction(ctx.user!.id, transaction => setD36DefaultInTransaction(transaction,
      { userId: ctx.user!.id, openId: ctx.user!.openId }, input.id))),
});

// D33: reuse the sole persisted review table; all former unsafe paths are replaced.
export const mibanReviewRouter = createD33ReviewRouter();

// ─── 米伴商品收藏路由 ──────────────────────────────────────────────────────────
export const mibanFavoriteRouter = router({
  // 切换收藏状态（收藏/取消收藏）
  toggle: protectedProcedure
    .input(
      z.object({
        productKey: z.string(),
        productName: z.string(),
        productImg: z.string().optional(),
        productUrl: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const userId = ctx.user!.id;
      const [existing] = await db
        .select({ id: mibanFavorites.id })
        .from(mibanFavorites)
        .where(
          and(
            eq(mibanFavorites.userId, userId),
            eq(mibanFavorites.productKey, input.productKey)
          )
        )
        .limit(1);
      if (existing) {
        await db
          .delete(mibanFavorites)
          .where(eq(mibanFavorites.id, existing.id));
        return { favorited: false };
      } else {
        await db.insert(mibanFavorites).values({
          userId,
          productKey: input.productKey,
          productName: input.productName,
          productImg: input.productImg ?? null,
          productUrl: input.productUrl ?? null,
        });
        return { favorited: true };
      }
    }),

  // 查询当前用户是否收藏了某商品
  isFavorited: protectedProcedure
    .input(z.object({ productKey: z.string() }))
    .query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "收藏状态暂时无法读取，请重试" });
      const [existing] = await db
        .select({ id: mibanFavorites.id })
        .from(mibanFavorites)
        .where(
          and(
            eq(mibanFavorites.userId, ctx.user!.id),
            eq(mibanFavorites.productKey, input.productKey)
          )
        )
        .limit(1);
      return { favorited: !!existing };
    }),

  // 查询当前用户的收藏列表
  myList: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "收藏列表暂时无法读取，请重试" });
    return db
      .select()
      .from(mibanFavorites)
      .where(eq(mibanFavorites.userId, ctx.user!.id))
      .orderBy(mibanFavorites.createdAt);
  }),
});

// ── 天桂梨规格路由 ──────────────────────────────────────────────────────────
export const mibanPearRouter = router({
  // 仅公开两款水果的累计颗数，不公开订单、买家或收货信息。
  fruitSales: publicProcedure.query(async () => {
    const conn = await getDbConnection();
    if (!conn) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "销量暂不可用" });
    }
    return readMibanFruitSales(conn);
  }),

  // 获取规格列表（公开接口，无需登录）
  getSpecs: publicProcedure
    .input(z.object({ productKey: z.string().default("tiangui-pear") }))
    .query(async ({ input }) => {
      const conn = await getDbConnection();
      if (!conn) return [];
      try {
        const [rows]: any = await (conn as any).execute(
          `SELECT id, name, sub, price, weight_jin as weightJin, is_featured as isFeatured, sort_order as sortOrder
           FROM miban_pear_specs
           WHERE product_key = ? AND is_active = 1
           ORDER BY sort_order ASC`,
          [input.productKey]
        );
        return (Array.isArray(rows) ? rows : []).map((r: any) => ({
          id: r.id,
          name: r.name,
          sub: r.sub ?? "",
          price: parseFloat(r.price),
          weightJin: parseFloat(r.weightJin ?? 0),
          isFeatured: r.isFeatured === 1,
          sortOrder: r.sortOrder,
        }));
      } catch (e) {
        console.error("[mibanPear.getSpecs]", e);
        return [];
      } finally {
        try {
          await (conn as any).end();
        } catch {}
      }
    }),

  // 更新规格价格（管理员接口）
  updateSpec: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        name: z.string().optional(),
        sub: z.string().optional(),
        price: z.number().optional(),
        weightJin: z.number().optional(),
        isFeatured: z.boolean().optional(),
        sortOrder: z.number().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (!ctx.user || !("isAdmin" in ctx.user) || ctx.user.isAdmin !== true) throw new Error("无权限");
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败");
      try {
        const sets: string[] = [];
        const vals: any[] = [];
        if (input.name !== undefined) {
          sets.push("name = ?");
          vals.push(input.name);
        }
        if (input.sub !== undefined) {
          sets.push("sub = ?");
          vals.push(input.sub);
        }
        if (input.price !== undefined) {
          sets.push("price = ?");
          vals.push(input.price);
        }
        if (input.weightJin !== undefined) {
          sets.push("weight_jin = ?");
          vals.push(input.weightJin);
        }
        if (input.isFeatured !== undefined) {
          sets.push("is_featured = ?");
          vals.push(input.isFeatured ? 1 : 0);
        }
        if (input.sortOrder !== undefined) {
          sets.push("sort_order = ?");
          vals.push(input.sortOrder);
        }
        if (input.isActive !== undefined) {
          sets.push("is_active = ?");
          vals.push(input.isActive ? 1 : 0);
        }
        if (sets.length === 0) return { success: true };
        vals.push(input.id);
        await (conn as any).execute(
          `UPDATE miban_pear_specs SET ${sets.join(", ")} WHERE id = ?`,
          vals
        );
        return { success: true };
      } finally {
        try {
          await (conn as any).end();
        } catch {}
      }
    }),
});
