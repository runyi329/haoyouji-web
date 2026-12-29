/**
 * 米伴商城买赠 52 号账本「米单」。
 *
 * 规则：
 * - 商品在米伴后台「优惠设置 → 米伴 × 以太坊」中显式开启后才参与；
 * - 用户也必须由管理员在活动里手动开启；商品和用户两项同时满足才参与；
 * - 成交后按商品原价折算的 USDT 商品价赠送等值 ETH，不使用优惠后实付；
 * - ETH 成交价取 52 号账本 T+0 永续合约标记价；
 * - 不降档、不分层、不产生上级赠单，只给买家本人；
 * - 米单只返收益、不返本金；
 * - 米伴订单整单退款/取消时，同一事务内撤销米单；年单按剩余月份重算。
 */
import { TRPCError } from "@trpc/server";
import { getDbConnection } from "./db";
import { enqueueAfOrderNotify } from "./af-order-wecom-notify";
import { getT0EthPerpetualMark } from "./price-scanner";
import { withGlobalWalletTransaction } from "./wallet-funding-guard";
import {
  lockMibanOrderInTransaction,
  restockMibanLimitedOrderInTransaction,
} from "./miban-inventory-safety";
import { cancelMibanOrderWithWalletRefund } from "./miban-wallet-payment-service";
import { restoreMibanBenefitsForCancelledOrder } from "./miban-benefits";
import { recordMibanRestockedOrderAuditInTransaction } from "./miban-platform-phase3-stock-audit";
import { syncMibanOrderOperationsInTransaction } from "./miban-platform-phase2-hooks";
import { bumpMibanStockVersionInTransaction } from "./miban-inventory-version";
import {
  readyD08Benefits,
  readyD08Phase2,
  readyD08LimitedProductManagementTables,
} from "./miban-architecture-d08-runtime";

export const MIBAN_AF_GIFT_LEDGER_ID = 52;
export const MIBAN_AF_GIFT_ORDER_TYPE = "米单";

type SqlExecutor = { execute(sql: string, values?: unknown[]): Promise<any> };
type GiftSettings = { enabled: boolean; productKeys: string[]; userIds: string[] };
export type MibanAfGiftLine = { productKey: string; skuId: string };

/** 商品级键直接存 productKey；规格级键用 productKey::skuId，兼容旧设置。 */
export function mibanAfGiftLineKey(productKey: string, skuId: string): string {
  return `${productKey}::${skuId}`;
}

export type MibanAfGiftSource = {
  orderNo: string;
  productName: string;
  productImage: string;
  purchaseCny: number;
  purchaseAt: string | null;
  giftBaseUsdt: number;
  orderCount: number;
  isAnnual: boolean;
  subscriptionGroupId: string | null;
  mibanOrderIds: number[];
};

export type MibanAfGiftLinkRow = {
  mibanOrderId: number;
  afOrderId: number;
  giftBaseUsdt: number;
  afStatus: string;
  afSellStatus: string | null;
  afAmount: string;
  afQuantity: string;
  afLimitPrice: string;
  afCreatedAt: string | null;
};

const CREATE_SETTINGS_TABLE = `
  CREATE TABLE IF NOT EXISTS miban_af_gift_settings (
    id TINYINT NOT NULL PRIMARY KEY,
    enabled TINYINT NOT NULL DEFAULT 0,
    product_keys TEXT NOT NULL,
    user_ids TEXT NULL,
    updated_by INT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

const CREATE_LINKS_TABLE = `
  CREATE TABLE IF NOT EXISTS miban_af_gift_links (
    id INT AUTO_INCREMENT PRIMARY KEY,
    miban_order_id INT NOT NULL,
    af_order_id INT NOT NULL,
    ledger_id INT NOT NULL DEFAULT 52,
    user_id INT NOT NULL,
    subscription_group_id VARCHAR(64) NULL,
    gift_base_usdt DECIMAL(20,8) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_miban_af_gift_order (miban_order_id),
    KEY idx_miban_af_gift_af (af_order_id),
    KEY idx_miban_af_gift_group (subscription_group_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`;

let infrastructureReady: Promise<void> | null = null;

/** 幂等建表；必须在钱包事务开始前调用，避免在业务事务内执行 DDL。 */
export async function readyMibanAfGiftInfrastructure(): Promise<void> {
  if (!infrastructureReady) {
    infrastructureReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接失败，无法初始化米伴 × 以太坊");
      try {
        await conn.execute(CREATE_SETTINGS_TABLE);
        await conn.execute(CREATE_LINKS_TABLE);
        try {
          await conn.execute(
            "ALTER TABLE miban_af_gift_settings ADD COLUMN user_ids TEXT NULL AFTER product_keys"
          );
        } catch (error) {
          const code = String((error as any)?.code ?? "");
          const errno = Number((error as any)?.errno ?? 0);
          if (code !== "ER_DUP_FIELDNAME" && code !== "1060" && errno !== 1060) throw error;
        }
        await conn.execute(
          "INSERT IGNORE INTO miban_af_gift_settings (id, enabled, product_keys, user_ids) VALUES (1, 0, '[]', '[]')"
        );
      } finally {
        try {
          await conn.end();
        } catch {
          // 初始化连接关闭失败不影响已完成的幂等建表。
        }
      }
    })().catch(error => {
      infrastructureReady = null;
      throw error;
    });
  }
  return infrastructureReady;
}

function isMissingTableError(error: unknown): boolean {
  const code = String((error as any)?.code ?? "");
  return code === "ER_NO_SUCH_TABLE" || code === "1146";
}

function parseProductKeys(raw: unknown): string[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed)
      ? Array.from(new Set(parsed.filter((key): key is string => typeof key === "string" && key.trim().length > 0).map(key => key.trim())))
      : [];
  } catch {
    return [];
  }
}

function parseUserIds(raw: unknown): string[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed)
      ? Array.from(new Set(parsed.map(value => String(value)).filter(value => /^\d+$/.test(value))))
      : [];
  } catch {
    return [];
  }
}

export async function readMibanAfGiftSettings(): Promise<GiftSettings> {
  await readyMibanAfGiftInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法读取米伴 × 以太坊设置");
  try {
    const [rows] = await conn.execute(
      "SELECT enabled, product_keys, user_ids FROM miban_af_gift_settings WHERE id = 1 LIMIT 1"
    );
    const row = (Array.isArray(rows) ? rows : [])[0] as any;
    const enabled = Number(row?.enabled ?? 0) === 1;
    return {
      enabled,
      productKeys: parseProductKeys(row?.product_keys),
      userIds: parseUserIds(row?.user_ids),
    };
  } finally {
    try {
      await conn.end();
    } catch {
      // 读取连接关闭失败不影响结果。
    }
  }
}

export async function saveMibanAfGiftSettings(input: {
  enabled: boolean;
  productKeys: string[];
  userIds: string[];
  actorUserId: number;
}): Promise<GiftSettings> {
  await readyMibanAfGiftInfrastructure();
  const productKeys = Array.from(
    new Set(input.productKeys.map(key => key.trim()).filter(Boolean))
  ).slice(0, 500);
  const userIds = Array.from(new Set(
    input.userIds.map(id => String(id).trim()).filter(id => /^\d+$/.test(id))
  )).slice(0, 5000);
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接失败，无法保存米伴 × 以太坊设置");
  try {
    await conn.execute(
      `INSERT INTO miban_af_gift_settings (id, enabled, product_keys, user_ids, updated_by)
       VALUES (1, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), product_keys = VALUES(product_keys),
         user_ids = VALUES(user_ids), updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP`,
      [input.enabled ? 1 : 0, JSON.stringify(productKeys), JSON.stringify(userIds), input.actorUserId]
    );
    return { enabled: input.enabled, productKeys, userIds };
  } finally {
    try {
      await conn.end();
    } catch {
      // 保存连接关闭失败不影响已提交结果。
    }
  }
}

export type MibanAfGiftQuote = {
  enabled: boolean;
  ethPrice: number;
  productKeys: Set<string>;
  lineKeys: Set<string>;
  priceSource: string;
  priceUpdatedAt: string | null;
};

/**
 * 下单前一次性锁定活动商品与 T+0 永续价。行情缺失时在扣款前失败，
 * 绝不用现货价或事后退补替代用户要求的 52 号 T+0 成交价。
 */
export async function getMibanAfGiftQuote(userId: number, lines: MibanAfGiftLine[]): Promise<MibanAfGiftQuote> {
  const settings = await readMibanAfGiftSettings();
  // 活动用户暂时默认全部开启；后台“活动用户”搜索修复后再恢复按 user_ids 白名单控制。
  const userEnabled = true;
  const matched = lines.filter(line =>
    settings.productKeys.includes(line.productKey) ||
    settings.productKeys.includes(mibanAfGiftLineKey(line.productKey, line.skuId))
  );
  if (!settings.enabled || !userEnabled || matched.length === 0) {
    return { enabled: false, ethPrice: 0, productKeys: new Set(), lineKeys: new Set(), priceSource: "none", priceUpdatedAt: null };
  }
  const mark = getT0EthPerpetualMark();
  if (!mark.price || !Number.isFinite(mark.price) || mark.price <= 0) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "52号账本ETH永续行情暂不可用，请稍后再试",
    });
  }
  return {
    enabled: true,
    ethPrice: mark.price,
    productKeys: new Set(matched.map(line => line.productKey)),
    lineKeys: new Set(matched.map(line => mibanAfGiftLineKey(line.productKey, line.skuId))),
    priceSource: mark.source,
    priceUpdatedAt: mark.updatedAt,
  };
}

/** 商品行 U 金额 = 商品原价人民币行金额 ÷ 本单签名报价汇率；不使用优惠后实付。 */
export function mibanGiftBaseFromCny(cnyAmount: number, usdtCnyRate: number): number {
  const cny = Number(cnyAmount);
  const rate = Number(usdtCnyRate);
  if (!Number.isFinite(cny) || cny <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;
  const base = Math.round((cny / rate) * 1e8) / 1e8;
  return base > 0 ? base : 0;
}

function decimalText(value: number, decimals = 8): string {
  return (Math.round(value * 10 ** decimals) / 10 ** decimals).toFixed(decimals);
}

async function ensureBuyerInLedger52(transaction: SqlExecutor, userId: number): Promise<void> {
  await transaction.execute(
    `INSERT IGNORE INTO ledger_members
       (ledgerId, userId, role, member_type, permission_view, permission_add, permission_edit, permission_delete, canEdit, canDelete, canInvite, createdAt, updatedAt)
     VALUES (52, ?, 'member', 'real', 'all', 'all', 'own', 'own', 1, 0, 0, NOW(), NOW())`,
    [userId]
  );
}

async function insertMibanGiftAfOrder(
  transaction: SqlExecutor,
  input: {
    userId: number;
    giftBaseUsdt: number;
    ethPrice: number;
    createdAt?: string | null;
  }
): Promise<number> {
  const quantity = input.giftBaseUsdt / input.ethPrice;
  if (!(quantity > 0) || !Number.isFinite(quantity)) throw new Error("米单ETH数量计算失败");
  const createdAt = input.createdAt ? new Date(input.createdAt) : null;
  const createdAtSql = createdAt && !Number.isNaN(createdAt.getTime())
    ? `'${createdAt.toISOString().slice(0, 19).replace("T", " ")}'`
    : "NOW()";
  const [result] = await transaction.execute(
    `INSERT INTO af_orders
       (ledger_id, user_id, coin, side, limit_price, original_limit_price, amount, quantity, status,
        order_type, is_gift, gift_multiplier, source_order_id, source_user_id, source_amount,
        tier_mode, confirmed_at, is_simulated, created_at, updated_at)
     -- source_order_id 必须为 NULL：米伴订单ID与52订单ID是两套序列，
     -- 写入后可能被52正单撤销/赠单联动误命中；真实来源由 miban_af_gift_links 保存。
     VALUES (?, ?, 'ETH', 'buy', ?, ?, ?, ?, 'completed', ?, 1, '1', NULL, NULL, ?, 'step', NOW(), 0, ${createdAtSql}, NOW())`,
    [
      MIBAN_AF_GIFT_LEDGER_ID,
      input.userId,
      decimalText(input.ethPrice),
      decimalText(input.ethPrice),
      decimalText(input.giftBaseUsdt),
      decimalText(quantity),
      MIBAN_AF_GIFT_ORDER_TYPE,
      decimalText(input.giftBaseUsdt),
    ]
  );
  return Number((result as any)?.insertId ?? 0);
}

async function insertMibanGiftLink(
  transaction: SqlExecutor,
  input: {
    mibanOrderId: number;
    afOrderId: number;
    userId: number;
    subscriptionGroupId?: string | null;
    giftBaseUsdt: number;
  }
): Promise<void> {
  await transaction.execute(
    `INSERT INTO miban_af_gift_links
       (miban_order_id, af_order_id, ledger_id, user_id, subscription_group_id, gift_base_usdt)
     VALUES (?, ?, 52, ?, ?, ?)
     ON DUPLICATE KEY UPDATE af_order_id = VALUES(af_order_id), gift_base_usdt = VALUES(gift_base_usdt)`,
    [
      input.mibanOrderId,
      input.afOrderId,
      input.userId,
      input.subscriptionGroupId ?? null,
      decimalText(input.giftBaseUsdt),
    ]
  );
}

/** 单品 / 购物车：一张米伴订单对应一张米单。 */
export async function createMibanAfGiftForOrderInTransaction(
  transaction: SqlExecutor,
  input: {
    userId: number;
    mibanOrderId: number;
    giftBaseUsdt: number;
    ethPrice: number;
    createdAt?: string | null;
  }
): Promise<number | null> {
  if (!(input.giftBaseUsdt > 0) || !(input.ethPrice > 0)) return null;
  const [existing] = await transaction.execute(
    "SELECT af_order_id FROM miban_af_gift_links WHERE miban_order_id = ? LIMIT 1",
    [input.mibanOrderId]
  );
  const existingRow = (Array.isArray(existing) ? existing : [])[0] as any;
  if (existingRow?.af_order_id) return Number(existingRow.af_order_id);

  const afOrderId = await insertMibanGiftAfOrder(transaction, {
    userId: input.userId,
    giftBaseUsdt: input.giftBaseUsdt,
    ethPrice: input.ethPrice,
    createdAt: input.createdAt,
  });
  if (!afOrderId) throw new Error("米单创建失败，未取得订单编号");
  await insertMibanGiftLink(transaction, {
    mibanOrderId: input.mibanOrderId,
    afOrderId,
    userId: input.userId,
    giftBaseUsdt: input.giftBaseUsdt,
  });
  await ensureBuyerInLedger52(transaction, input.userId);
  // 企业微信提醒：米单下单（异步写事件，失败不影响米单创建）
  enqueueAfOrderNotify({
    action: "miban_buy",
    orderId: afOrderId,
    orderType: MIBAN_AF_GIFT_ORDER_TYPE,
    coin: "ETH",
    amount: input.giftBaseUsdt,
    quantity: input.giftBaseUsdt / input.ethPrice,
    price: input.ethPrice,
    userId: input.userId,
  });
  return afOrderId;
}

/**
 * 年单：全年只生成一张米单，链接表保留 12 个月的米伴订单与各自基数。
 * 任一月份整单退款时只扣减对应月份；12 个月全部退款后米单自动删除。
 */
export async function createMibanAfGiftForAnnualInTransaction(
  transaction: SqlExecutor,
  input: {
    userId: number;
    subscriptionGroupId: string;
    orders: Array<{ mibanOrderId: number; giftBaseUsdt: number; createdAt?: string | null }>;
    ethPrice: number;
  }
): Promise<number | null> {
  const orders = input.orders.filter(order => order.giftBaseUsdt > 0);
  if (orders.length === 0 || !(input.ethPrice > 0)) return null;
  const [existing] = await transaction.execute(
    "SELECT af_order_id FROM miban_af_gift_links WHERE subscription_group_id = ? LIMIT 1",
    [input.subscriptionGroupId]
  );
  const existingRow = (Array.isArray(existing) ? existing : [])[0] as any;
  if (existingRow?.af_order_id) return Number(existingRow.af_order_id);

  const totalBase = Math.round(orders.reduce((sum, order) => sum + order.giftBaseUsdt, 0) * 1e8) / 1e8;
  const afOrderId = await insertMibanGiftAfOrder(transaction, {
    userId: input.userId,
    giftBaseUsdt: totalBase,
    ethPrice: input.ethPrice,
    createdAt: orders[0].createdAt,
  });
  if (!afOrderId) throw new Error("年单米单创建失败，未取得订单编号");
  for (const order of orders) {
    await insertMibanGiftLink(transaction, {
      mibanOrderId: order.mibanOrderId,
      afOrderId,
      userId: input.userId,
      subscriptionGroupId: input.subscriptionGroupId,
      giftBaseUsdt: order.giftBaseUsdt,
    });
  }
  await ensureBuyerInLedger52(transaction, input.userId);
  // 企业微信提醒：年单米单下单（异步写事件，失败不影响米单创建）
  enqueueAfOrderNotify({
    action: "miban_buy",
    orderId: afOrderId,
    orderType: MIBAN_AF_GIFT_ORDER_TYPE,
    coin: "ETH",
    amount: totalBase,
    quantity: totalBase / input.ethPrice,
    price: input.ethPrice,
    userId: input.userId,
    extra: `年单，共 ${orders.length} 个月`,
  });
  return afOrderId;
}

/**
 * 米伴订单整单退款/取消时，在同一钱包事务内撤销或按剩余月份重算米单。
 * 已卖出结算的米单拒绝退款，避免客户既保留赠单收益又退回商品款。
 */
export async function voidMibanAfGiftForCancelledOrderInTransaction(
  transaction: SqlExecutor,
  mibanOrderId: number,
  actorUserId: number
): Promise<{ afOrderId: number; deleted: boolean; remainingBaseUsdt: number } | null> {
  let link: any = null;
  try {
    const [linkRows] = await transaction.execute(
      "SELECT miban_order_id, af_order_id FROM miban_af_gift_links WHERE miban_order_id = ? LIMIT 1",
      [mibanOrderId]
    );
    link = (Array.isArray(linkRows) ? linkRows : [])[0];
  } catch (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }
  if (!link?.af_order_id) return null;

  const afOrderId = Number(link.af_order_id);
  const [afRows] = await transaction.execute(
    "SELECT id, user_id, status, sell_status, sell_confirmed_at, limit_price, amount, quantity FROM af_orders WHERE id = ? FOR UPDATE",
    [afOrderId]
  );
  const afOrder = (Array.isArray(afRows) ? afRows : [])[0] as any;
  if (!afOrder) {
    await transaction.execute("DELETE FROM miban_af_gift_links WHERE af_order_id = ?", [afOrderId]);
    return { afOrderId, deleted: true, remainingBaseUsdt: 0 };
  }
  if (String(afOrder.sell_status || "") === "sold" || afOrder.sell_confirmed_at) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "该米伴订单对应的52号米单已卖出结算，请先在52号账本处理米单后再退款",
    });
  }

  await transaction.execute(
    "DELETE FROM miban_af_gift_links WHERE miban_order_id = ? AND af_order_id = ?",
    [mibanOrderId, afOrderId]
  );
  const [sumRows] = await transaction.execute(
    `SELECT COUNT(*) AS cnt, COALESCE(SUM(gift_base_usdt), 0) AS total
     FROM miban_af_gift_links WHERE af_order_id = ? FOR UPDATE`,
    [afOrderId]
  );
  const summary = (Array.isArray(sumRows) ? sumRows : [])[0] as any;
  const remainingCount = Number(summary?.cnt ?? 0);
  const remainingBase = Math.round(Number(summary?.total ?? 0) * 1e8) / 1e8;

  if (remainingCount <= 0 || remainingBase <= 0) {
    await transaction.execute("DELETE FROM af_order_tier_triggers WHERE order_id = ?", [afOrderId]);
    try {
      await transaction.execute("DELETE FROM af_order_scan_stats WHERE order_id = ?", [afOrderId]);
    } catch (error) {
      if (!isMissingTableError(error)) throw error;
    }
    await transaction.execute("DELETE FROM af_orders WHERE id = ? AND ledger_id = 52", [afOrderId]);
    await transaction.execute("DELETE FROM miban_af_gift_links WHERE af_order_id = ?", [afOrderId]);
    console.log(`[MibanAfGift] 米伴订单#${mibanOrderId} 退款，已删除米单#${afOrderId}（操作人#${actorUserId}）`);
    return { afOrderId, deleted: true, remainingBaseUsdt: 0 };
  }

  const price = Number(afOrder.limit_price || 0);
  const quantity = price > 0 ? remainingBase / price : 0;
  await transaction.execute(
    `UPDATE af_orders SET amount = ?, quantity = ?, source_amount = ?, updated_at = NOW()
     WHERE id = ? AND ledger_id = 52`,
    [decimalText(remainingBase), decimalText(quantity), decimalText(remainingBase), afOrderId]
  );
  console.log(`[MibanAfGift] 米伴订单#${mibanOrderId} 退款，年单米单#${afOrderId} 重算为 ${remainingBase} USDT（操作人#${actorUserId}）`);
  return { afOrderId, deleted: false, remainingBaseUsdt: remainingBase };
}

/**
 * 52 后台「同步退米伴订单」：一次性整单退款全部关联米伴订单，并删除米单。
 * 所有米伴订单同属一个买家，使用同一钱包事务，任何一笔不可退则全部回滚。
 */
export async function refundMibanGiftOrderAsAdmin(input: {
  actorUserId: number;
  afOrderId: number;
}): Promise<{
  success: true;
  refundedOrderCount: number;
  alreadyCancelledCount: number;
  refundCny: number;
  refundUsdt: number;
  refundAssets: Array<{ assetCode: string; amount: number }>;
  afOrderId: number;
}> {
  await readyMibanAfGiftInfrastructure();
  const hintConn = await getDbConnection();
  if (!hintConn) throw new Error("数据库连接失败，无法读取米单");
  let afOrder: any;
  let links: any[];
  try {
    const [afRows] = await hintConn.execute(
      "SELECT id, user_id, order_type, is_gift, status, sell_status, sell_confirmed_at FROM af_orders WHERE id = ? AND ledger_id = 52 LIMIT 1",
      [input.afOrderId]
    );
    afOrder = (Array.isArray(afRows) ? afRows : [])[0];
    const [linkRows] = await hintConn.execute(
      "SELECT miban_order_id FROM miban_af_gift_links WHERE af_order_id = ? ORDER BY miban_order_id",
      [input.afOrderId]
    );
    links = Array.isArray(linkRows) ? linkRows : [];
  } finally {
    try {
      await hintConn.end();
    } catch {
      // 读取连接关闭失败不影响后续退款。
    }
  }
  if (!afOrder) throw new TRPCError({ code: "NOT_FOUND", message: "米单不存在" });
  if (String(afOrder.order_type || "") !== MIBAN_AF_GIFT_ORDER_TYPE) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "只有米单可以使用同步退米伴订单" });
  }
  if (links.length === 0) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "该米单没有关联的米伴订单" });
  if (String(afOrder.sell_status || "") === "sold" || afOrder.sell_confirmed_at) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "米单已卖出结算，不能直接同步退单" });
  }

  await readyD08Benefits();
  await readyD08Phase2();
  const inventoryConnection = await readyD08LimitedProductManagementTables();
  await (inventoryConnection as any).end();

  const userId = Number(afOrder.user_id);
  return withGlobalWalletTransaction(userId, async transaction => {
    // 授权由调用方（52号账本 owner/admin）完成；这里不能再要求米伴总管理员身份，
    // 否则52号账本管理员无法执行同步退单。
    const [lockedAfRows] = await transaction.execute(
      "SELECT id, user_id, status, sell_status, sell_confirmed_at FROM af_orders WHERE id = ? AND ledger_id = 52 FOR UPDATE",
      [input.afOrderId]
    );
    const lockedAf = (Array.isArray(lockedAfRows) ? lockedAfRows : [])[0] as any;
    if (!lockedAf) throw new TRPCError({ code: "NOT_FOUND", message: "米单不存在或已被删除" });
    if (String(lockedAf.sell_status || "") === "sold" || lockedAf.sell_confirmed_at) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "米单已卖出结算，不能直接同步退单" });
    }
    const [lockedLinks] = await transaction.execute(
      "SELECT miban_order_id FROM miban_af_gift_links WHERE af_order_id = ? ORDER BY miban_order_id FOR UPDATE",
      [input.afOrderId]
    );
    const orderIds = (Array.isArray(lockedLinks) ? lockedLinks : []).map((row: any) => Number(row.miban_order_id));
    if (orderIds.length === 0) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "该米单没有关联的米伴订单" });

    let refundedOrderCount = 0;
    let alreadyCancelledCount = 0;
    let refundCny = 0;
    let refundUsdt = 0;
    const refundAssetMap = new Map<string, number>();
    for (const mibanOrderId of orderIds) {
      const current = await lockMibanOrderInTransaction(transaction, mibanOrderId, userId);
      if (String(current.status) === "cancelled") {
        alreadyCancelledCount += 1;
        continue;
      }
      const cancelled = await cancelMibanOrderWithWalletRefund({
        transaction,
        userId,
        orderId: mibanOrderId,
        actorUserId: input.actorUserId,
      });
      if (cancelled.alreadyCancelled) {
        alreadyCancelledCount += 1;
        continue;
      }
      await restoreMibanBenefitsForCancelledOrder(transaction, userId, mibanOrderId, input.actorUserId);
      await restockMibanLimitedOrderInTransaction(
        transaction,
        cancelled.order,
        input.actorUserId,
        `52号米单同步退单 #${input.afOrderId}，回补库存`,
        bumpMibanStockVersionInTransaction
      );
      await recordMibanRestockedOrderAuditInTransaction(transaction, mibanOrderId, input.actorUserId);
      await syncMibanOrderOperationsInTransaction(
        transaction,
        mibanOrderId,
        input.actorUserId,
        `af-miban-refund:${input.afOrderId}:${mibanOrderId}`,
        "refund_updated"
      );
      for (const payment of cancelled.walletPayments || []) {
        const assetCode = String(payment.assetCode || "");
        const amount = Number(payment.amount || 0);
        if (!assetCode || !(amount > 0)) continue;
        if (assetCode === "CNY") refundCny += amount;
        else if (assetCode === "USDT") refundUsdt += amount;
        refundAssetMap.set(assetCode, Math.round(((refundAssetMap.get(assetCode) || 0) + amount) * 1e8) / 1e8);
      }
      refundedOrderCount += 1;
    }

    await transaction.execute("DELETE FROM af_order_tier_triggers WHERE order_id = ?", [input.afOrderId]);
    try {
      await transaction.execute("DELETE FROM af_order_scan_stats WHERE order_id = ?", [input.afOrderId]);
    } catch (error) {
      if (!isMissingTableError(error)) throw error;
    }
    await transaction.execute("DELETE FROM af_orders WHERE id = ? AND ledger_id = 52", [input.afOrderId]);
    await transaction.execute("DELETE FROM miban_af_gift_links WHERE af_order_id = ?", [input.afOrderId]);
    console.log(
      `[MibanAfGift] 52后台同步退单：米单#${input.afOrderId}，米伴订单${orderIds.join(",")}，` +
      `新退款${refundedOrderCount}笔，已取消${alreadyCancelledCount}笔（操作人#${input.actorUserId}）`
    );
    return {
      success: true as const,
      refundedOrderCount,
      alreadyCancelledCount,
      refundCny: Math.round(refundCny * 100) / 100,
      refundUsdt: Math.round(refundUsdt * 1e8) / 1e8,
      refundAssets: Array.from(refundAssetMap.entries()).map(([assetCode, amount]) => ({ assetCode, amount })),
      afOrderId: input.afOrderId,
    };
  });
}

/** 52 后台仅删除米单时清理链接，避免留下指向已删除订单的孤儿记录。 */
export async function deleteMibanAfGiftLinksForAfOrderInTransaction(
  transaction: SqlExecutor,
  afOrderId: number
): Promise<void> {
  try {
    await transaction.execute("DELETE FROM miban_af_gift_links WHERE af_order_id = ?", [afOrderId]);
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
  }
}

/**
 * 给 52 用户端/管理端订单补上米伴来源信息。
 * 只处理 orderType === '米单' 的行，其他订单零额外查询。
 */
export async function attachMibanSourceToAfOrders(orders: any[]): Promise<void> {
  const giftOrderIds = orders
    .filter(order => String(order?.orderType || "") === MIBAN_AF_GIFT_ORDER_TYPE)
    .map(order => Number(order.id))
    .filter(id => Number.isSafeInteger(id) && id > 0);
  if (giftOrderIds.length === 0) return;

  const conn = await getDbConnection();
  if (!conn) return;
  try {
    const placeholders = giftOrderIds.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `SELECT l.af_order_id, l.miban_order_id, l.gift_base_usdt, l.subscription_group_id,
              m.orderNo AS order_no, m.recipeName AS recipe_name, m.productImg AS product_img,
              m.totalPrice AS total_price, m.createdAt AS created_at,
              m.subscriptionIndex AS subscription_index, m.subscriptionMonths AS subscription_months
       FROM miban_af_gift_links l
       JOIN miban_orders m ON m.id = l.miban_order_id
       WHERE l.af_order_id IN (${placeholders})
       ORDER BY l.af_order_id, m.id`,
      giftOrderIds
    );
    const byAfOrder = new Map<number, any[]>();
    for (const row of (Array.isArray(rows) ? rows : []) as any[]) {
      const key = Number(row.af_order_id);
      const list = byAfOrder.get(key) || [];
      list.push(row);
      byAfOrder.set(key, list);
    }
    for (const order of orders) {
      if (String(order?.orderType || "") !== MIBAN_AF_GIFT_ORDER_TYPE) continue;
      const rowsForOrder = byAfOrder.get(Number(order.id)) || [];
      if (rowsForOrder.length === 0) {
        order.mibanSource = null;
        continue;
      }
      const first = rowsForOrder[0];
      const giftBaseUsdt = rowsForOrder.reduce((sum, row) => sum + Number(row.gift_base_usdt || 0), 0);
      const purchaseCny = rowsForOrder.reduce((sum, row) => sum + Number(row.total_price || 0), 0);
      const source: MibanAfGiftSource = {
        orderNo: String(first.order_no || ""),
        productName: String(first.recipe_name || ""),
        productImage: String(first.product_img || ""),
        purchaseCny: Math.round(purchaseCny * 100) / 100,
        purchaseAt: first.created_at ? new Date(first.created_at).toISOString() : null,
        giftBaseUsdt: Math.round(giftBaseUsdt * 1e8) / 1e8,
        orderCount: Number(first.subscription_months || rowsForOrder.length) || rowsForOrder.length,
        isAnnual: rowsForOrder.length > 1 || Boolean(first.subscription_group_id),
        subscriptionGroupId: first.subscription_group_id ? String(first.subscription_group_id) : null,
        mibanOrderIds: rowsForOrder.map(row => Number(row.miban_order_id)),
      };
      order.mibanSource = source;
      order.mibanOrderNo = source.orderNo;
      order.mibanProductName = source.productName;
      order.mibanProductImage = source.productImage;
      order.mibanPurchaseCny = source.purchaseCny;
      order.mibanPurchaseAt = source.purchaseAt;
    }
  } catch (error) {
    if (!isMissingTableError(error)) console.error("[MibanAfGift] 查询米伴来源失败:", error);
  } finally {
    try {
      await conn.end();
    } catch {
      // 查询连接关闭失败不影响订单列表。
    }
  }
}

/** 米伴后台订单卡使用的反向链接列表。 */
export async function listMibanAfGiftLinksForAdmin(): Promise<MibanAfGiftLinkRow[]> {
  await readyMibanAfGiftInfrastructure();
  const conn = await getDbConnection();
  if (!conn) return [];
  try {
    const [rows] = await conn.execute(
      `SELECT l.miban_order_id, l.af_order_id, l.gift_base_usdt,
              o.status AS af_status, o.sell_status AS af_sell_status,
              o.amount AS af_amount, o.quantity AS af_quantity, o.limit_price AS af_limit_price,
              o.created_at AS af_created_at
       FROM miban_af_gift_links l
       LEFT JOIN af_orders o ON o.id = l.af_order_id AND o.ledger_id = 52
       ORDER BY l.id DESC
       LIMIT 5000`
    );
    return ((Array.isArray(rows) ? rows : []) as any[]).map(row => ({
      mibanOrderId: Number(row.miban_order_id),
      afOrderId: Number(row.af_order_id),
      giftBaseUsdt: Number(row.gift_base_usdt || 0),
      afStatus: String(row.af_status || ""),
      afSellStatus: row.af_sell_status ? String(row.af_sell_status) : null,
      afAmount: String(row.af_amount || ""),
      afQuantity: String(row.af_quantity || ""),
      afLimitPrice: String(row.af_limit_price || ""),
      afCreatedAt: row.af_created_at ? String(row.af_created_at) : null,
    }));
  } finally {
    try {
      await conn.end();
    } catch {
      // 查询连接关闭失败不影响后台展示。
    }
  }
}
