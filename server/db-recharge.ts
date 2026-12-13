import { eq, and, gte, lte, sql } from "drizzle-orm";
import { randomInt } from "crypto";
import { getDb, getDbConnection, getDbTransactionConnection } from "./db";
import { rechargeOrders, balanceHistory, users, walletAddresses } from "../drizzle/schema";
import { ensureLedger37WalletInfrastructure } from "./ledger37-wallet";
import { hasWalletManualFreezeActions } from "./db-wallet-manual-freezes";
import { assertGlobalWalletDebit, fundingAmountText, withGlobalWalletTransaction } from "./wallet-funding-guard";
import { getWalletFlowCurrency, isWalletFlowCurrency } from "../shared/wallet-flow-currency";
import { parseHistoricalPrincipalSources, type HistoricalPrincipalSource } from "../shared/wallet-historical-principal";

// ========== 短信通知（腾讯云SMS） ==========
const SMS_SECRET_ID = process.env.SMS_SECRET_ID ?? '';
const SMS_SECRET_KEY = process.env.SMS_SECRET_KEY ?? '';
const SMS_APP_ID = process.env.SMS_APP_ID ?? '1401098628';
const SMS_SIGN_NAME = '北京润仪商业中心';
const SMS_NOTIFY_PHONES = ['13127919173', '18271901931'];
const SMS_TEMPLATE_ORDER_UPDATE = '2630924'; // 账本订单信息有新更新
const YJH_USER_ID_SMS = 4957151;
const LEDGER_52_ID = 52;
const RECHARGE_ORDER_EXPIRY_MINUTES = 30;
// 用户付款倒计时仍为30分钟；提交付款凭证后保留有限补偿扫描窗口，
// 防止节点抖动、确认延迟或服务短暂重启把已付款订单永久漏掉。
export const RECHARGE_RECONCILIATION_HOURS = 72;
export const MIN_RECHARGE_AMOUNT = 500;

// 仅作为订单与扫描器之间的内部枚举；前端实际开放网络仍由充值路由单独控制。
export const RECHARGE_NETWORKS = ['TRC20', 'APTOS', 'SOLANA', 'ERC20', 'BEP20'] as const;
export type RechargeNetwork = typeof RECHARGE_NETWORKS[number];

export interface RechargeScanTarget {
  network: RechargeNetwork;
  walletAddress: string;
  label: string | null;
  scanSince: string | null;
  hasActiveOrder: boolean;
}

export interface RechargeOrderMatchContext {
  network: RechargeNetwork;
  walletAddress: string;
}

export type RechargeMatchType = 'exact' | 'fuzzy' | 'proof' | 'manual';

export interface RechargeChainEventInput {
  network: RechargeNetwork;
  transactionId: string;
  eventId?: string | null;
  walletAddress: string;
  fromAddress?: string | null;
  tokenContract?: string | null;
  assetType?: string | null;
  amount: number;
  blockHeight?: string | number | null;
  blockTimestamp?: number | string | Date | null;
  matchReason?: string | null;
}

function isRechargeNetwork(value: string): value is RechargeNetwork {
  return (RECHARGE_NETWORKS as readonly string[]).includes(value);
}

function getRechargeOrderScope(context: RechargeOrderMatchContext) {
  const walletAddress = context.walletAddress.trim();
  if (!walletAddress || !isRechargeNetwork(context.network)) {
    throw new Error('缺少有效的链上订单匹配范围');
  }
  // 地址按二进制精确比较：Solana/Base58 地址区分大小写，不能受数据库默认排序规则影响。
  return [
    eq(rechargeOrders.network, context.network),
    sql`BINARY ${rechargeOrders.walletAddress} = BINARY ${walletAddress}`,
  ];
}

// recharge_orders.expires_at 统一按 UTC 存储。MySQL DATETIME 本身不携带时区，
// 因此前端读取时必须明确附带 Z，避免浏览器把裸字符串误解为本地时区。
function asUtcIsoString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const raw = String(value).trim();
  if (!raw) return null;
  const isoValue = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)
    ? raw
    : `${raw.replace(' ', 'T')}Z`;
  const date = new Date(isoValue);
  return Number.isNaN(date.getTime()) ? raw : date.toISOString();
}

export function normalizeChainTransactionId(value: string | undefined | null, network?: RechargeNetwork): string | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const normalized = raw.replace(/^0x/i, '');
  if (/^[0-9a-f]{64}$/i.test(normalized)) return normalized.toLowerCase();
  // Aptos Indexer 当前向扫描器返回 transaction_version，因此兼容用户提交版本号。
  if (/^\d{1,20}$/.test(raw)) return raw;
  // Solana 签名为 Base58 且大小写敏感；不得转小写。
  if (network === 'SOLANA' && /^[1-9A-HJ-NP-Za-km-z]{64,100}$/.test(raw)) return raw;
  return null;
}

function normalizeUserSubmittedTransactionId(value: string | undefined | null, network?: RechargeNetwork): string | null {
  const normalized = normalizeChainTransactionId(value, network);
  if (value?.trim() && !normalized) {
    throw new Error('交易哈希格式不正确，请粘贴完整的 TxID 或 Aptos 交易版本号');
  }
  return normalized;
}

const MAX_RECHARGE_PROOF_BYTES = 1024 * 1024;

function validateRechargeProofImage(imageData: string | undefined | null): string | null {
  if (!imageData) return null;
  const match = imageData.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) throw new Error('付款截图仅支持 JPG、PNG 或 WebP 图片');
  const byteLength = Buffer.byteLength(match[1], 'base64');
  if (byteLength > MAX_RECHARGE_PROOF_BYTES) throw new Error('付款截图压缩后不能超过 1MB');
  return imageData;
}

let rechargeChainEventInfrastructureReady: Promise<void> | null = null;

/**
 * 链上到账事件是充值审计的事实来源。使用独立表而非旧 unmatched_transactions，
 * 因为旧表缺少网络、收款地址和事件粒度，不能安全作为人工确认依据。
 */
async function ensureRechargeChainEventInfrastructure(): Promise<void> {
  if (!rechargeChainEventInfrastructureReady) {
    rechargeChainEventInfrastructureReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error('数据库连接失败');
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS recharge_chain_events (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          network VARCHAR(20) NOT NULL,
          transaction_id VARCHAR(128) NOT NULL,
          event_id VARCHAR(128) NOT NULL DEFAULT '',
          wallet_address VARCHAR(255) NOT NULL,
          from_address VARCHAR(255) NULL,
          token_contract VARCHAR(255) NULL,
          asset_type VARCHAR(255) NULL,
          amount DECIMAL(20,8) NOT NULL,
          block_height VARCHAR(80) NULL,
          block_timestamp DATETIME NULL,
          status ENUM('pending','matched','ignored') NOT NULL DEFAULT 'pending',
          match_reason VARCHAR(120) NULL,
          resolved_order_id INT NULL,
          resolved_by_admin_id INT NULL,
          resolved_at DATETIME NULL,
          first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_recharge_chain_event (network, transaction_id, event_id),
          KEY idx_recharge_chain_event_status_seen (status, last_seen_at),
          KEY idx_recharge_chain_event_wallet_network (wallet_address, network),
          KEY idx_recharge_chain_event_order (resolved_order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch((error) => {
      rechargeChainEventInfrastructureReady = null;
      throw error;
    });
  }
  await rechargeChainEventInfrastructureReady;
}

function toUtcSqlDate(value: RechargeChainEventInput['blockTimestamp']): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date
    ? value
    : typeof value === 'number'
      ? new Date(value)
      : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

/** 扫描器每次发现到账均调用；同链同交易同事件只更新最后发现时间，不会重复入账。 */
export async function recordRechargeChainEvent(input: RechargeChainEventInput): Promise<any> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error('链上到账金额无效');
  const transactionId = normalizeChainTransactionId(input.transactionId, input.network) ?? String(input.transactionId ?? '').trim();
  const eventId = String(input.eventId ?? '').trim();
  const walletAddress = String(input.walletAddress ?? '').trim();
  if (!transactionId || !eventId || !walletAddress) throw new Error('链上到账事件缺少交易标识、事件标识或收款地址');

  await ensureRechargeChainEventInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const blockTimestamp = toUtcSqlDate(input.blockTimestamp);
  await (conn as any).execute(
    `INSERT INTO recharge_chain_events
      (network, transaction_id, event_id, wallet_address, from_address, token_contract, asset_type, amount, block_height, block_timestamp, match_reason, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE
       id = LAST_INSERT_ID(id),
       last_seen_at = UTC_TIMESTAMP(),
       from_address = COALESCE(VALUES(from_address), from_address),
       token_contract = COALESCE(VALUES(token_contract), token_contract),
       asset_type = COALESCE(VALUES(asset_type), asset_type),
       block_height = COALESCE(VALUES(block_height), block_height),
       block_timestamp = COALESCE(VALUES(block_timestamp), block_timestamp),
       match_reason = CASE WHEN status = 'matched' THEN match_reason ELSE COALESCE(VALUES(match_reason), match_reason) END`,
    [
      input.network,
      transactionId,
      eventId,
      walletAddress,
      input.fromAddress?.trim() || null,
      input.tokenContract?.trim() || null,
      input.assetType?.trim() || null,
      Number(input.amount).toFixed(8),
      input.blockHeight === undefined || input.blockHeight === null ? null : String(input.blockHeight),
      blockTimestamp,
      input.matchReason?.trim() || null,
    ],
  );
  const [rows] = await (conn as any).execute(
    `SELECT * FROM recharge_chain_events WHERE network = ? AND transaction_id = ? AND event_id = ? LIMIT 1`,
    [input.network, transactionId, eventId],
  );
  const event = (rows as any[])[0];
  if (!event) throw new Error('链上到账事件保存后读取失败');
  return event;
}

function serializeRechargeOrderForClient(order: any) {
  if (!order) return null;
  return {
    ...order,
    expiresAt: asUtcIsoString(order.expiresAt),
  };
}

/**
 * 检查用户是否是52号账本YJH的下线（通过invited_by_user_id链递归查找）
 */
async function isYJH52Downline(userId: number): Promise<boolean> {
  const conn = await getDbConnection();
  if (!conn) return false;
  try {
    // 先检查是否是52号账本成员
    const [memberRows] = await conn.execute(
      `SELECT 1 FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1`,
      [LEDGER_52_ID, userId]
    ) as any[];
    if (!(memberRows as any[]).length) return false;
    // 递归检查invited_by_user_id链是否包含YJH
    let currentId = userId;
    for (let depth = 0; depth < 10; depth++) {
      const [rows] = await conn.execute(
        `SELECT invited_by_user_id FROM users WHERE id = ? LIMIT 1`,
        [currentId]
      ) as any[];
      const row = (rows as any[])[0];
      if (!row || !row.invited_by_user_id) return false;
      if (row.invited_by_user_id === YJH_USER_ID_SMS) return true;
      currentId = row.invited_by_user_id;
    }
    return false;
  } catch (e) {
    return false;
  }
}

/**
 * 发送短信通知到指定手机号列表
 */
async function sendSmsNotify(phones: string[], templateId: string, params: string[] = []): Promise<void> {
  try {
    // 动态 require 避免 ESM 兼容问题
    const tencentcloud = await import('tencentcloud-sdk-nodejs');
    const SmsClient = (tencentcloud as any).default?.sms?.v20210111?.Client ?? (tencentcloud as any).sms?.v20210111?.Client;
    if (!SmsClient) { console.warn('[SMS] SmsClient not found'); return; }
    const client = new SmsClient({
      credential: { secretId: SMS_SECRET_ID, secretKey: SMS_SECRET_KEY },
      region: 'ap-guangzhou',
      profile: { httpProfile: { endpoint: 'sms.tencentcloudapi.com' } },
    });
    const phoneSet = phones.map(p => `+86${p.replace(/^\+86/, '')}`);
    const r = await client.SendSms({
      SmsSdkAppId: SMS_APP_ID,
      SignName: SMS_SIGN_NAME,
      TemplateId: templateId,
      TemplateParamSet: params,
      PhoneNumberSet: phoneSet,
    });
    const results = r?.SendStatusSet ?? [];
    for (const item of results) {
      if (item?.Code === 'Ok') {
        console.log(`[SMS] ✅ 发送成功 ${item.PhoneNumber}`);
      } else {
        console.warn(`[SMS] ❌ 发送失败 ${item?.PhoneNumber}: ${item?.Code} - ${item?.Message}`);
      }
    }
  } catch (e: any) {
    console.warn('[SMS] 发送异常:', e?.message ?? e);
  }
}

/**
 * 检查用户是否是YJH下线，如果是则发送短信通知
 */
async function notifyIfYJHDownline(userId: number, type: 'recharge' | 'withdraw', amount: number): Promise<void> {
  try {
    const isDownline = await isYJH52Downline(userId);
    if (!isDownline) return;
    const conn = await getDbConnection();
    if (!conn) return;
    const [userRows] = await conn.execute(`SELECT name, username FROM users WHERE id = ? LIMIT 1`, [userId]) as any[];
    const u = (userRows as any[])[0];
    const displayName = u?.name || u?.username || `用户${userId}`;
    const typeLabel = type === 'recharge' ? '充值' : '提现申请';
    // 根据开关状态决定发给哪些号码
    const [settingRows] = await conn.execute(
      `SELECT phone, enabled FROM sms_notify_settings WHERE user_id = ? AND ledger_id = ?`,
      [YJH_USER_ID_SMS, LEDGER_52_ID]
    ) as any[];
    const settings = settingRows as any[];
    const enabledPhones = SMS_NOTIFY_PHONES.filter(phone => {
      const row = settings.find((r: any) => r.phone === phone);
      return row?.enabled === 1;
    });
    if (enabledPhones.length === 0) {
      console.log(`[SMS] 所有短信开关均已关闭，不发送通知`);
      return;
    }
    console.log(`[SMS] 52号账本YJH下线 ${displayName}(${userId}) 有新${typeLabel} ${amount} USDT，发送短信通知到: ${enabledPhones.join(', ')}`);
    await sendSmsNotify(enabledPhones, SMS_TEMPLATE_ORDER_UPDATE);
  } catch (e: any) {
    console.warn('[SMS] notifyIfYJHDownline 异常:', e?.message ?? e);
  }
}

// 生成唯一的充值金额（原金额 + 0.000001-0.009999 的随机数）。
// 小额测试也保持接近用户输入值，且 USDT 常用网络均支持 6 位小数。
function generateUniqueAmount(baseAmount: number): number {
  const randomDecimal = (Math.floor(Math.random() * 9999) + 1) / 1_000_000;
  return parseFloat((baseAmount + randomDecimal).toFixed(6));
}

// 生成订单号
function generateOrderNo(): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `CHG${timestamp}${random}`;
}

// ========== 收款地址管理（数据库存储） ==========

// 获取所有启用的收款地址
export async function getEnabledWalletAddresses(network?: string) {
  const db = await getDb();
  
  if (network) {
    return await db
      .select()
      .from(walletAddresses)
      .where(and(eq(walletAddresses.enabled, 1), eq(walletAddresses.network, network)));
  }
  
  return await db
    .select()
    .from(walletAddresses)
    .where(eq(walletAddresses.enabled, 1));
}

// 扫描器只读取订单绑定的网络和收款地址，绝不遍历所有启用钱包。
// 除30分钟支付窗口外，已提交转账凭证的订单保留有限补偿扫描期；普通未提交订单过期后仍不扫描，
// 以免共享地址上的历史交易按金额误配到新订单。
export async function getActiveRechargeScanTargets(): Promise<RechargeScanTarget[]> {
  const connection = await getDbConnection();
  if (!connection) throw new Error('数据库连接失败');

  const [rows] = await (connection as any).execute(
    `SELECT r.network,
            r.wallet_address AS walletAddress,
            w.label,
            MIN(r.created_at) AS scanSince,
            MAX(CASE WHEN r.expires_at > UTC_TIMESTAMP() THEN 1 ELSE 0 END) AS hasActiveOrder
     FROM recharge_orders r
     LEFT JOIN wallet_addresses w
       ON w.network = r.network AND w.address = r.wallet_address
     WHERE (
       (r.status IN ('pending', 'submitted') AND r.expires_at > UTC_TIMESTAMP())
       OR (
         r.status = 'submitted'
         AND r.expires_at <= UTC_TIMESTAMP()
         AND r.expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR)
       )
     )
       AND r.wallet_address IS NOT NULL
       AND r.wallet_address <> ''
     GROUP BY r.network, r.wallet_address, w.label
     ORDER BY r.network ASC, r.wallet_address ASC`
  ) as any[];

  return (rows as any[])
    .filter((row) => isRechargeNetwork(String(row.network)) && String(row.walletAddress ?? '').trim())
    .map((row) => ({
      network: String(row.network) as RechargeNetwork,
      walletAddress: String(row.walletAddress).trim(),
      label: row.label ? String(row.label) : null,
      scanSince: asUtcIsoString(row.scanSince),
      hasActiveOrder: Number(row.hasActiveOrder || 0) === 1,
    }));
}

// 获取所有收款地址（管理员用）
export async function getAllWalletAddresses() {
  const db = await getDb();
  
  return await db
    .select()
    .from(walletAddresses)
    .orderBy(sql`${walletAddresses.createdAt} DESC`);
}

// 随机选择一个启用的收款地址
export async function getRandomWalletAddress(network: string = 'TRC20'): Promise<{ address: string; id: number } | null> {
  const addresses = await getEnabledWalletAddresses(network);
  
  if (addresses.length === 0) {
    return null;
  }
  
  // 随机选择一个
  const randomIndex = Math.floor(Math.random() * addresses.length);
  return {
    address: addresses[randomIndex].address,
    id: addresses[randomIndex].id
  };
}

// 添加收款地址（防止重复添加）
export async function addWalletAddress(address: string, network: string, label?: string) {
  const db = await getDb();
  
  // 检查是否已存在相同地址
  const existing = await db
    .select()
    .from(walletAddresses)
    .where(and(eq(walletAddresses.address, address), eq(walletAddresses.network, network)))
    .limit(1);
  
  if (existing.length > 0) {
    throw new Error(`该${network}地址已存在（ID: ${existing[0].id}）`);
  }
  
  await db.insert(walletAddresses).values({
    address,
    network,
    label: label || null,
    enabled: 1
  });
  
  return { success: true };
}

// 更新收款地址
export async function updateWalletAddress(id: number, data: { address?: string; network?: string; label?: string; enabled?: number }) {
  const db = await getDb();
  
  const updateData: any = {};
  if (data.address !== undefined) updateData.address = data.address;
  if (data.network !== undefined) updateData.network = data.network;
  if (data.label !== undefined) updateData.label = data.label;
  if (data.enabled !== undefined) updateData.enabled = data.enabled;
  
  await db
    .update(walletAddresses)
    .set(updateData)
    .where(eq(walletAddresses.id, id));
  
  return { success: true };
}

// 删除收款地址
export async function deleteWalletAddress(id: number) {
  const db = await getDb();
  
  await db
    .delete(walletAddresses)
    .where(eq(walletAddresses.id, id));
  
  return { success: true };
}

// ========== 充值订单管理 ==========

// 创建充值订单（从数据库随机选择收款地址）
export async function createRechargeOrder(
  userId: number,
  baseAmount: number,
  network: string = 'TRC20',
  ledgerId?: number  // 关联账本 ID，为空表示通用充値
) {
  if (!Number.isFinite(baseAmount) || baseAmount < MIN_RECHARGE_AMOUNT) {
    throw new Error(`最低充值金额为 ${MIN_RECHARGE_AMOUNT} USDT`);
  }
  const guardConnection = await getDbConnection();
  if (!guardConnection) throw new Error('数据库连接失败');

  // 用户级数据库锁防止在多个标签页或重复请求下并发创建多笔订单。
  const lockName = `recharge-active-order:${userId}`;
  const [lockRows] = await (guardConnection as any).execute('SELECT GET_LOCK(?, 5) AS acquired', [lockName]);
  const acquired = Number((lockRows as any[])[0]?.acquired || 0);
  if (acquired !== 1) throw new Error('订单处理繁忙，请稍后重试');

  try {
    // 待支付订单在30分钟后过期；已提交链上凭证的订单保留有限补偿扫描期，
    // 防止用户已经付款却因为节点/服务短暂异常而永远无法自动核对。
    await (guardConnection as any).execute(
      `UPDATE recharge_orders SET status = 'expired'
       WHERE user_id = ?
         AND (
           (status = 'pending' AND (expires_at <= UTC_TIMESTAMP() OR expires_at <= created_at))
           OR (status = 'submitted' AND expires_at <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR))
         )`,
      [userId]
    );

    const [activeRows] = await (guardConnection as any).execute(
      `SELECT order_no, status FROM recharge_orders
       WHERE user_id = ? AND status IN ('pending', 'submitted')
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    const activeOrder = (activeRows as any[])[0];
    if (activeOrder) {
      if (activeOrder.status === 'pending') {
        throw new Error('您有一笔待支付订单，请先完成或取消后再创建新订单');
      }
      throw new Error('您有一笔确认中的订单，请等待到账结果后再创建新订单');
    }

    // 从数据库获取随机收款地址
    const wallet = await getRandomWalletAddress(network);
    if (!wallet) {
      throw new Error('充值功能暂未开放，请联系平台配置收款地址');
    }

    const uniqueAmount = generateUniqueAmount(baseAmount);
    const orderNo = generateOrderNo();
    // 创建与到期时间均使用数据库 UTC 时钟。recharge_orders 为 TIMESTAMP 字段，
    // 必须避免 created_at 的数据库本地默认值与 expires_at 的 UTC 值混用。
    await (guardConnection as any).execute(
      `INSERT INTO recharge_orders
       (user_id, order_no, amount, currency, network, wallet_address, status, ledger_id, created_at, expires_at)
       VALUES (?, ?, ?, 'USDT', ?, ?, 'pending', ?, UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL ${RECHARGE_ORDER_EXPIRY_MINUTES} MINUTE)`,
      [userId, orderNo, uniqueAmount.toString(), network, wallet.address, ledgerId ?? null]
    );
    const [createdRows] = await (guardConnection as any).execute(
      `SELECT expires_at,
              GREATEST(0, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS remaining_seconds
         FROM recharge_orders
        WHERE order_no = ? AND user_id = ? LIMIT 1`,
      [orderNo, userId]
    );
    const createdOrder = (createdRows as any[])[0];
    const expiresAt = asUtcIsoString(createdOrder?.expires_at);
    const remainingSeconds = Math.max(0, Number(createdOrder?.remaining_seconds ?? 0));

    return {
      orderNo,
      amount: uniqueAmount,
      currency: 'USDT',
      network,
      walletAddress: wallet.address,
      expiresAt: expiresAt ?? new Date(Date.now() + RECHARGE_ORDER_EXPIRY_MINUTES * 60 * 1000).toISOString(),
      // 倒计时优先使用同一数据库时钟的剩余秒数，不依赖客户端对时间字符串的时区解析。
      remainingSeconds,
    };
  } finally {
    await (guardConnection as any).execute('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => undefined);
  }
}

// 用户提交转账确认（将订单状态从pending改为submitted，并可附带待链上校验的TxID与付款截图）
export async function submitTransferConfirmation(
  orderNo: string,
  userId: number,
  userTxnHash?: string,
  paymentProofImage?: string,
) {
  const connection = await getDbConnection();
  if (!connection) throw new Error('数据库连接失败');

  const validProofImage = validateRechargeProofImage(paymentProofImage);

  // 先读取订单网络并完成网络对应的凭证格式校验。截图仅是辅助材料，不能替代链上凭证。
  const [orderRows] = await (connection as any).execute(
    `SELECT id, network, status, expires_at, user_txn_hash
       FROM recharge_orders WHERE order_no = ? AND user_id = ? LIMIT 1`,
    [orderNo, userId],
  );
  const order = (orderRows as any[])[0];
  if (!order) throw new Error('订单不存在或无权限');
  const network = String(order.network) as RechargeNetwork;
  const normalizedUserTxnHash = normalizeUserSubmittedTransactionId(userTxnHash, network);
  if (!normalizedUserTxnHash) throw new Error('请粘贴本笔转账的链上 TxID；Aptos 可填写交易版本号');

  const [eligibilityRows] = await (connection as any).execute(
    `SELECT id FROM recharge_orders
      WHERE id = ? AND (
        (status = 'pending' AND expires_at > UTC_TIMESTAMP())
        OR (status = 'submitted' AND expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR))
      ) LIMIT 1`,
    [order.id],
  );
  if ((eligibilityRows as any[]).length === 0) {
    if (order.status === 'pending') {
      await (connection as any).execute(
        `UPDATE recharge_orders SET status = 'expired'
         WHERE id = ? AND status = 'pending' AND expires_at <= UTC_TIMESTAMP()`,
        [order.id],
      );
      throw new Error('订单已过期；如已付款，请联系管理员并提供 TxID 核对');
    }
    throw new Error('该订单已超过链上核对期限，请联系管理员处理');
  }
  if (order.user_txn_hash && String(order.user_txn_hash) !== normalizedUserTxnHash) {
    throw new Error('该订单已提交其他 TxID，不能直接覆盖；请联系管理员核对');
  }

  if (normalizedUserTxnHash) {
    const [duplicateRows] = await (connection as any).execute(
      `SELECT order_no FROM recharge_orders
       WHERE user_txn_hash = ? AND order_no <> ? LIMIT 1`,
      [normalizedUserTxnHash, orderNo]
    );
    if ((duplicateRows as any[]).length > 0) {
      throw new Error('该交易哈希已关联其他订单，请核对后重试');
    }
  }

  let paymentProofUrl: string | null = null;
  if (validProofImage) {
    const { uploadImageToCOS } = await import('./cos-upload');
    paymentProofUrl = await uploadImageToCOS(validProofImage, 'recharge-proofs');
  }

  // 同一条条件更新同时校验归属、状态和支付/补偿窗口；只允许为旧订单补填同一笔 TxID。
  const [result] = await (connection as any).execute(
    `UPDATE recharge_orders
     SET status = CASE WHEN status = 'pending' THEN 'submitted' ELSE status END,
         user_txn_hash = ?,
         payment_proof_url = COALESCE(?, payment_proof_url)
     WHERE order_no = ? AND user_id = ?
       AND (
         (status = 'pending' AND expires_at > UTC_TIMESTAMP())
         OR (status = 'submitted' AND expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR))
       )`,
    [normalizedUserTxnHash, paymentProofUrl, orderNo, userId]
  );
  if (Number((result as any).affectedRows || 0) !== 1) {
    throw new Error('订单状态已变化，请刷新后重试');
  }
  
  console.log(`[Recharge] User ${userId} submitted transfer confirmation for order ${orderNo}`);
  
  return { success: true, orderNo, status: 'submitted', userTxnHash: normalizedUserTxnHash, paymentProofUrl };
}

// 用户仅可取消本人仍在支付窗口内的待支付订单。
export async function cancelPendingRechargeOrder(orderNo: string, userId: number) {
  const connection = await getDbConnection();
  if (!connection) throw new Error('数据库连接失败');

  const [result] = await (connection as any).execute(
    `UPDATE recharge_orders
     SET status = 'cancelled'
     WHERE order_no = ? AND user_id = ? AND status = 'pending' AND expires_at > UTC_TIMESTAMP()`,
    [orderNo, userId]
  );

  if (Number((result as any).affectedRows || 0) === 1) {
    return { success: true, orderNo, status: 'cancelled' as const };
  }

  const [rows] = await (connection as any).execute(
    `SELECT id, status, expires_at FROM recharge_orders WHERE order_no = ? AND user_id = ? LIMIT 1`,
    [orderNo, userId]
  );
  const order = (rows as any[])[0];
  if (!order) throw new Error('订单不存在或无权限');
  if (order.status !== 'pending') throw new Error('订单当前状态不允许取消');

  // 订单在点击取消前刚刚到期时，同步标记为过期而非取消。
  await (connection as any).execute(
    `UPDATE recharge_orders SET status = 'expired'
     WHERE id = ? AND status = 'pending' AND expires_at <= UTC_TIMESTAMP()`,
    [order.id]
  );
  throw new Error('订单已过期，请重新创建充值订单');
}

// 查询充值订单
export async function getRechargeOrder(orderNo: string) {
  const db = await getDb();
  
  const orders = await db
    .select()
    .from(rechargeOrders)
    .where(eq(rechargeOrders.orderNo, orderNo))
    .limit(1);
  
  return serializeRechargeOrderForClient(orders[0]);
}

// 用户侧订单查询必须同时绑定订单号和归属用户，避免已登录用户按订单号横向读取。
export async function getRechargeOrderForUser(orderNo: string, userId: number) {
  const db = await getDb();
  const orders = await db
    .select()
    .from(rechargeOrders)
    .where(and(eq(rechargeOrders.orderNo, orderNo), eq(rechargeOrders.userId, userId)))
    .limit(1);
  return serializeRechargeOrderForClient(orders[0]);
}

// 查询用户的充值订单列表
export async function getUserRechargeOrders(userId: number, limit: number = 20) {
  const db = await getDb();
  
  const orders = await db
    .select()
    .from(rechargeOrders)
    .where(eq(rechargeOrders.userId, userId))
    .orderBy(sql`${rechargeOrders.createdAt} DESC`)
    .limit(limit);
  return orders.map(serializeRechargeOrderForClient);
}

/**
 * 改进的订单匹配算法（按优先级）：
 * 1. 完全匹配（金额完全相同）— 直接自动确认
 * 2. 精确匹配（误差 ±0.01 USDT）— 直接自动确认
 * 3. 模糊匹配（双向，差额 ≤1 USDT，覆盖手续费场景）— 自动确认，按实际到账金额入账
 *    注意：欧易等平台提币后转入，实际到账可能略多或略少于订单金额
 * 4. 无法匹配 — 记录未匹配交易，等待手动处理
 * 
 * @param amount 交易金额
 * @param txnHash 交易哈希（用于防止重复匹配）
 * @param blockTimestamp 区块链交易时间戳（毫秒，用于时间校验防止重放旧交易）
 * @param context 订单创建时绑定的网络和收款地址，禁止跨网络/地址按金额碰撞匹配
 */
export async function findOrderByAmount(
  amount: number,
  txnHash: string | undefined,
  blockTimestamp: number | undefined,
  context: RechargeOrderMatchContext,
): Promise<{
  order: any;
  matchType: RechargeMatchType;
  amountDiff: number;
} | null> {
  const db = await getDb();
  const orderScope = getRechargeOrderScope(context);
  // 订单使用 6 位小数的唯一金额，默认必须精确匹配，避免多个并行订单误配。
  // 订单唯一尾数最高为 0.009999 USDT。按用户确认的测试口径，到账以用户输入额为中心
  // 正负 1 USDT 均可自动确认，因此匹配阈值需额外覆盖该唯一尾数（总计 1.01 USDT）。
  // 无论金额大小，仅在同一网络和收款地址不存在并行有效订单时自动放宽；出现并行订单时立即回到精确匹配。
  // 用户已预先提交 TxID 的订单可独立按该 TxID 核验，不受并行订单限制。
  const exactTolerance = 0.000001;
  const amountToleranceWithUniqueSuffix = 1.01;
  const activeOrderCandidates = await db
    .select({ id: rechargeOrders.id })
    .from(rechargeOrders)
    .where(and(
      ...orderScope,
      sql`${rechargeOrders.status} IN ('pending', 'submitted')`,
      sql`${rechargeOrders.expiresAt} > UTC_TIMESTAMP()`
    ))
    .limit(2);
  const hasSingleActiveOrder = activeOrderCandidates.length === 1;
  const fuzzyTolerance = hasSingleActiveOrder ? amountToleranceWithUniqueSuffix : exactTolerance;
  if (hasSingleActiveOrder) {
    console.log('[Recharge] 单一有效订单：启用以用户输入额为中心的 ±1 USDT 受限匹配');
  }

  // ===== 双重防护 =====
  // 防护1：txn_hash 数据库唯一性检查
  // 如果该 txn_hash 已经在 recharge_orders 表中存在（无论什么状态），直接拒绝
  // 这是最强的防重复保障，即使内存集合 processedTxns 重启后清空也能防住
  if (txnHash) {
    const existingByHash = await db
      .select({ id: rechargeOrders.id, orderNo: rechargeOrders.orderNo, status: rechargeOrders.status })
      .from(rechargeOrders)
      .where(and(eq(rechargeOrders.txnHash, txnHash), ...orderScope))
      .limit(1);
    if (existingByHash.length > 0) {
      console.warn(`[Recharge] ⛔ DUPLICATE txn_hash detected: ${txnHash} already used by order ${existingByHash[0].orderNo} (status: ${existingByHash[0].status}). Skipping.`);
      return null;
    }
  }

  // 用户已提交交易哈希/版本号时，先按链上凭证精确归属。
  // 这一条是补偿扫描期唯一允许自动入账的路径，绝不在过期订单上按金额猜测归属。
  const normalizedScannedTxnId = normalizeChainTransactionId(txnHash) ?? String(txnHash ?? '').trim();
  if (normalizedScannedTxnId) {
    const proofMatchedOrders = await db
      .select()
      .from(rechargeOrders)
      .where(and(
        eq(rechargeOrders.userTxnHash, normalizedScannedTxnId),
        ...orderScope,
        eq(rechargeOrders.status, 'submitted'),
        sql`${rechargeOrders.expiresAt} > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR)`
      ))
      .limit(1);
    if (proofMatchedOrders.length > 0) {
      const proofMatchedOrder = proofMatchedOrders[0];
      const amountDiff = Math.abs(Number(proofMatchedOrder.amount) - amount);
      if (amountDiff <= amountToleranceWithUniqueSuffix) {
        console.log(`[Recharge] User-submitted transaction identifier matched order ${proofMatchedOrder.orderNo}`);
        return {
          order: proofMatchedOrder,
          matchType: 'proof',
          amountDiff: Number((Number(proofMatchedOrder.amount) - amount).toFixed(4)),
        };
      }
      console.warn(`[Recharge] User-submitted transaction identifier matched order ${proofMatchedOrder.orderNo}, but amount differs by ${amountDiff} USDT; continuing normal matching.`);
    }
  }

  // 防护2：区块链交易时间校验
  // 如果区块链交易发生时间早于订单系统最早的 pending/submitted 订单创建时间，
  // 说明这笔链上交易不可能对应任何当前待处理订单，直接拒绝（防止重放旧交易）
  if (blockTimestamp) {
    const txBlockTime = new Date(blockTimestamp);
    // 查找当前30分钟扫描窗口内最早的 pending/submitted 订单创建时间
    const earliestOrder = await db
      .select({ createdAt: rechargeOrders.createdAt })
      .from(rechargeOrders)
      .where(and(
        ...orderScope,
        sql`${rechargeOrders.status} IN ('pending', 'submitted') AND ${rechargeOrders.expiresAt} > UTC_TIMESTAMP()`
      ))
      .orderBy(sql`${rechargeOrders.createdAt} ASC`)
      .limit(1);
    if (earliestOrder.length > 0) {
      // 数据库存储的是北京时间（UTC+8）字符串，new Date() 会误读为 UTC，需减去8小时偏移还原真实UTC时间
      const earliestOrderTimeRaw = new Date(earliestOrder[0].createdAt);
      const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
      const earliestOrderTime = new Date(earliestOrderTimeRaw.getTime() - UTC8_OFFSET_MS);
      // 给30分钟宽限（覆盖网络延迟和时钟偏差），如果区块链交易时间早于最早订单创建时间30分钟以上，拒绝
      const toleranceMs = 30 * 60 * 1000;
      if (txBlockTime.getTime() < earliestOrderTime.getTime() - toleranceMs) {
        console.warn(`[Recharge] ⛔ STALE transaction rejected: block_time=${txBlockTime.toISOString()} is before earliest pending order created_at(UTC)=${earliestOrderTime.toISOString()} (diff=${Math.round((earliestOrderTime.getTime() - txBlockTime.getTime()) / 60000)}min). Skipping.`);
        return null;
      }
    }
  }
  // ===== 双重防护结束 =====

  // 按优先级搜索：先submitted，再pending；两种状态均只在订单创建后的30分钟窗口内参与扫描。
  const statusPriority = ['submitted', 'pending'] as const;
  
  for (const status of statusPriority) {
    // 精确匹配（误差 ±0.01 USDT），且订单仍在30分钟有效窗口内。
    const exactConditions = [
      ...orderScope,
      eq(rechargeOrders.status, status),
        sql`ABS(CAST(${rechargeOrders.amount} AS DECIMAL(20,8)) - ${amount}) <= ${exactTolerance}`,
      sql`${rechargeOrders.expiresAt} > UTC_TIMESTAMP()`
    ];
    
    // 如果提供了txnHash，排除已被其他交易使用的订单
    if (txnHash) {
      exactConditions.push(sql`(txn_hash IS NULL OR txn_hash = ${txnHash})`);
    }
    
    const exactOrders = await db
      .select()
      .from(rechargeOrders)
      .where(and(...exactConditions))
      .limit(1);
    
    if (exactOrders.length > 0) {
      console.log(`[Recharge] Exact match found in ${status} orders`);
      return {
        order: exactOrders[0],
        matchType: 'exact',
        amountDiff: 0
      };
    }
    
    // 模糊匹配：仅单一有效订单或用户预先提交 TxID 时，允许以用户输入额为中心 ±1 USDT（含唯一尾数缓冲）
    // 并行有效订单已将 fuzzyTolerance 收紧为精确值，避免相近金额跨用户自动错配。
    const fuzzyConditions = [
      ...orderScope,
      eq(rechargeOrders.status, status),
      sql`ABS(CAST(${rechargeOrders.amount} AS DECIMAL(20,8)) - ${amount}) <= ${fuzzyTolerance}`,
      sql`${rechargeOrders.expiresAt} > UTC_TIMESTAMP()`
    ];
    
    // 如果提供了txnHash，排除已被其他交易使用的订单
    if (txnHash) {
      fuzzyConditions.push(sql`(txn_hash IS NULL OR txn_hash = ${txnHash})`);
    }
    
    const fuzzyOrders = await db
      .select()
      .from(rechargeOrders)
      .where(and(...fuzzyConditions))
      .orderBy(sql`ABS(CAST(${rechargeOrders.amount} AS DECIMAL(20,8)) - ${amount}) ASC`)
      .limit(1);
    
    if (fuzzyOrders.length > 0) {
      const orderAmount = parseFloat(fuzzyOrders[0].amount);
      const diff = parseFloat((amount - orderAmount).toFixed(4));
      console.log(`[Recharge] Fuzzy match found in ${status} orders (diff: ${diff > 0 ? '+' : ''}${diff} USDT)`);
      return {
        order: fuzzyOrders[0],
        matchType: 'fuzzy',
        amountDiff: parseFloat((orderAmount - amount).toFixed(4))
      };
    }
  }
  
  // 无法匹配
  return null;
}

function normalizeWalletAddressForNetwork(network: RechargeNetwork, address: unknown): string {
  const value = String(address ?? '').trim();
  return network === 'SOLANA' ? value : value.toLowerCase();
}

function utcMillis(value: unknown): number | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const parsed = new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function isEventTimeAllowedForOrder(event: any, order: any): boolean {
  const blockTime = utcMillis(event.block_timestamp);
  if (blockTime === null) return true;
  const createdAt = utcMillis(order.created_at);
  const expiresAt = utcMillis(order.expires_at);
  if (createdAt !== null && blockTime < createdAt - 30 * 60 * 1000) return false;
  if (expiresAt !== null && blockTime > expiresAt + RECHARGE_RECONCILIATION_HOURS * 60 * 60 * 1000) return false;
  return true;
}

type RechargeSettlementParams = {
  orderId: number;
  transactionId: string;
  actualAmount: number;
  matchType: RechargeMatchType;
  chainEventId?: number;
  resolvedByAdminId?: number;
};

/**
 * 订单完成、余额基数、余额流水、52号映射流水和链上证据状态必须在同一数据库事务内提交。
 * 任意一步失败即回滚，避免发生“订单已完成但钱包未到账”或并发双入账。
 */
async function settleVerifiedRecharge(params: RechargeSettlementParams): Promise<{ success: boolean; userId?: number; amount?: number }> {
  if (!Number.isFinite(params.actualAmount) || params.actualAmount <= 0) throw new Error('实际到账金额无效');
  await ensureRechargeChainEventInfrastructure();
  const connection = await getDbTransactionConnection();
  if (!connection) throw new Error('数据库连接失败');
  const tx = connection as any;
  const release = () => tx.release?.();

  try {
    await tx.beginTransaction();
    const [orderRows] = await tx.execute(
      `SELECT * FROM recharge_orders WHERE id = ? LIMIT 1 FOR UPDATE`,
      [params.orderId],
    );
    const order = (orderRows as any[])[0];
    if (!order) throw new Error('订单不存在');
    if (order.status === 'completed') throw new Error('订单已完成，已拒绝重复入账');

    let chainEvent: any = null;
    if (params.chainEventId) {
      const [eventRows] = await tx.execute(
        `SELECT * FROM recharge_chain_events WHERE id = ? LIMIT 1 FOR UPDATE`,
        [params.chainEventId],
      );
      chainEvent = (eventRows as any[])[0];
      if (!chainEvent) throw new Error('链上到账证据不存在');
      if (chainEvent.status !== 'pending') throw new Error('该链上到账证据已处理，不能重复入账');
      if (String(chainEvent.network) !== String(order.network)) throw new Error('链上到账网络与订单不一致');
      if (normalizeWalletAddressForNetwork(String(order.network) as RechargeNetwork, chainEvent.wallet_address) !== normalizeWalletAddressForNetwork(String(order.network) as RechargeNetwork, order.wallet_address)) {
        throw new Error('链上到账收款地址与订单不一致');
      }
      if (!isEventTimeAllowedForOrder(chainEvent, order)) throw new Error('链上到账时间不在该订单允许核对范围内');
      if (Math.abs(Number(chainEvent.amount) - params.actualAmount) > 1e-8) throw new Error('到账金额必须以链上证据为准');
      const normalizedEventTxnId = normalizeChainTransactionId(String(chainEvent.transaction_id), String(chainEvent.network) as RechargeNetwork) ?? String(chainEvent.transaction_id);
      const normalizedRequestedTxnId = normalizeChainTransactionId(params.transactionId, String(chainEvent.network) as RechargeNetwork) ?? params.transactionId;
      if (normalizedEventTxnId !== normalizedRequestedTxnId) throw new Error('链上到账证据与交易标识不一致');
    }

    const isNormalSettlement = params.matchType === 'exact' || params.matchType === 'fuzzy';
    const isProofSettlement = params.matchType === 'proof';
    const isManualEventSettlement = params.matchType === 'manual';
    const eligibilityCondition = isNormalSettlement
      ? `status IN ('pending', 'submitted') AND expires_at > UTC_TIMESTAMP()`
      : isProofSettlement
        ? `status = 'submitted' AND expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR)`
        : isManualEventSettlement
          ? `status IN ('pending', 'submitted', 'expired') AND expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR)`
          : '1 = 0';
    const [eligibilityRows] = await tx.execute(
      `SELECT id FROM recharge_orders WHERE id = ? AND ${eligibilityCondition} LIMIT 1 FOR UPDATE`,
      [params.orderId],
    );
    if ((eligibilityRows as any[]).length === 0) throw new Error('订单不在允许的自动/人工链上核对期限内');

    const [userRows] = await tx.execute(
      `SELECT id, COALESCE(balance, 0) AS balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [order.user_id],
    );
    const user = (userRows as any[])[0];
    if (!user) throw new Error('订单用户不存在');

    const normalizedTxnId = normalizeChainTransactionId(params.transactionId, String(order.network) as RechargeNetwork) ?? String(params.transactionId).trim();
    const [orderUpdate] = await tx.execute(
      `UPDATE recharge_orders
          SET status = 'completed', txn_hash = ?, completed_at = UTC_TIMESTAMP()
        WHERE id = ? AND status <> 'completed'`,
      [normalizedTxnId, params.orderId],
    );
    if (Number((orderUpdate as any).affectedRows || 0) !== 1) throw new Error('订单状态已变化，已拒绝重复入账');

    await tx.execute(`UPDATE users SET balance = COALESCE(balance, 0) + ? WHERE id = ?`, [params.actualAmount.toFixed(8), order.user_id]);
    const [balanceRows] = await tx.execute(`SELECT balance FROM users WHERE id = ? LIMIT 1`, [order.user_id]);
    const newBalance = Number((balanceRows as any[])[0]?.balance || 0);
    const orderAmount = Number(order.amount || 0);
    const amountDiff = Number((params.actualAmount - orderAmount).toFixed(8));
    const modeLabel = params.matchType === 'manual'
      ? `管理员按链上到账证据确认（操作人ID:${params.resolvedByAdminId}）`
      : params.matchType === 'proof'
        ? '链上凭证补偿核对到账'
        : params.matchType === 'fuzzy'
          ? `链上到账（订单${orderAmount} USDT，实际${params.actualAmount} USDT，差额${amountDiff >= 0 ? '+' : ''}${amountDiff}）`
          : '链上到账';
    const description = `${modeLabel}；${String(order.network)}；TxID:${normalizedTxnId}`;
    await tx.execute(
      `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description)
       VALUES (?, ?, 'recharge', ?, ?, ?)`,
      [order.user_id, params.actualAmount.toFixed(8), params.orderId, newBalance.toFixed(8), description],
    );
    const ledgerId = Number(order.ledger_id || LEDGER_52_ID);
    await tx.execute(
      `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
      [ledgerId, order.user_id, params.actualAmount.toFixed(6), `[BALANCE_BASE][充值] ${description}`],
    );
    if (chainEvent) {
      const [eventUpdate] = await tx.execute(
        `UPDATE recharge_chain_events
            SET status = 'matched',
                match_reason = ?,
                resolved_order_id = ?,
                resolved_by_admin_id = ?,
                resolved_at = UTC_TIMESTAMP()
          WHERE id = ? AND status = 'pending'`,
        [params.matchType, params.orderId, params.resolvedByAdminId ?? null, params.chainEventId],
      );
      if (Number((eventUpdate as any).affectedRows || 0) !== 1) throw new Error('链上到账证据状态已变化，已拒绝重复入账');
    }
    await tx.commit();
    notifyIfYJHDownline(Number(order.user_id), 'recharge', params.actualAmount).catch(() => {});
    return { success: true, userId: Number(order.user_id), amount: params.actualAmount };
  } catch (error) {
    try { await tx.rollback(); } catch {}
    throw error;
  } finally {
    release();
  }
}

// 扫描器自动完成的唯一入口。所有支持链在调用前已幂等写入链上到账事件。
export async function completeRechargeOrder(
  orderId: number,
  txnHash: string,
  actualAmount: number,
  matchType: RechargeMatchType = 'exact',
  chainEventId?: number,
) {
  try {
    const result = await settleVerifiedRecharge({ orderId, transactionId: txnHash, actualAmount, matchType, chainEventId });
    return result.success;
  } catch (error: any) {
    console.error(`[Recharge] 结算订单 ${orderId} 失败:`, error?.message || error);
    return false;
  }
}

/** 管理员只能从已扫描并待处理的链上到账证据完成订单，不能再手填金额或TxID入账。 */
export async function adminConfirmRecharge(adminId: number, orderId: number, chainEventId: number) {
  await ensureRechargeChainEventInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const [eventRows] = await (conn as any).execute(
    `SELECT id, transaction_id, amount FROM recharge_chain_events WHERE id = ? AND status = 'pending' LIMIT 1`,
    [chainEventId],
  );
  const event = (eventRows as any[])[0];
  if (!event) throw new Error('请从待核对的链上到账记录中选择证据；无链上凭证请使用人工调账');
  const result = await settleVerifiedRecharge({
    orderId,
    transactionId: String(event.transaction_id),
    actualAmount: Number(event.amount),
    matchType: 'manual',
    chainEventId: Number(event.id),
    resolvedByAdminId: adminId,
  });
  if (!result.success || !result.userId || !result.amount) throw new Error('链上到账确认失败');
  return { success: true, userId: result.userId, amount: result.amount };
}

// 后台直接给用户充值（无需链上交易）
export async function adminDirectRecharge(
  _operatorId: number,
  userId: number,
  amount: number,
  description?: string
) {
  // 备注由操作时显式填写；留空时保持为空，不向用户展示操作角色或内部身份信息。
  const desc = description?.trim() || undefined;
  const newBalance = await addUserBalance(userId, amount, 'recharge', undefined, desc);
  return { success: true, userId, amount, newBalance };
}

// 获取待处理订单：待支付仅30分钟；已提交链上凭证的订单保留有限补偿核对期。
export async function getAllPendingOrders() {
  const conn = await getDbConnection();
  if (!conn) return [];
  const [rows] = await (conn as any).execute(`
    SELECT r.*, u.username, u.name as userName, u.real_name as realName, u.phone
    FROM recharge_orders r
    LEFT JOIN users u ON r.user_id = u.id
    WHERE (r.status = 'pending' AND r.expires_at > UTC_TIMESTAMP())
       OR (r.status = 'submitted' AND r.expires_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR))
    ORDER BY r.created_at DESC
  `) as any[];
  return rows as any[];
}

// 获取所有充值订单（管理员用）
export async function getAllOrders(limit: number = 200) {
  const conn = await getDbConnection();
  if (!conn) return [];
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 1000);
  const [rows] = await (conn as any).execute(`
    SELECT r.*, u.username, u.name as userName, u.real_name as realName, u.phone
    FROM recharge_orders r
    LEFT JOIN users u ON r.user_id = u.id
    ORDER BY r.created_at DESC
    LIMIT ${safeLimit}
  `) as any[];
  return rows as any[];
}

// 获取扫描到、尚未归属订单的链上到账证据（管理员用）。
export async function getUnmatchedTransactions() {
  await ensureRechargeChainEventInfrastructure();
  const conn = await getDbConnection();
  if (!conn) return [];
  const [rows] = await (conn as any).execute(`
    SELECT * FROM recharge_chain_events
     WHERE status = 'pending'
     ORDER BY last_seen_at DESC, id DESC
     LIMIT 100
  `);
  return rows as any[];
}

// type 标签映射（用于 af_manual_balances note 前缀）
const TYPE_LABEL: Record<string, string> = {
  recharge:   '[充值]',
  commission: '[佣金]',
  reward:     '[奖励]',
  consume:    '[扣款]',
  refund:     '[退款]',
  withdraw:   '[提现]',
};

const INTERNAL_WALLET_TRANSFER_LEDGER_ID = 52;
const INTERNAL_TRANSFER_NOTE_PREFIX = '[站内转账]';
const WALLET_PAYMENT_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const WALLET_PAYMENT_ID_PATTERN = /^[A-Z0-9]{6}$/;

let walletPaymentInfrastructureReady: Promise<void> | null = null;

/**
 * 收款 ID 直接复用用户的专属邀请码。为让其可安全作为收款标识，数据库必须保证全局唯一；
 * 常用收款人表仅保存当前用户主动添加过的对象，不暴露其他用户目录。
 */
async function ensureWalletPaymentInfrastructure(): Promise<void> {
  if (!walletPaymentInfrastructureReady) {
    walletPaymentInfrastructureReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error('数据库连接失败');
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS wallet_transfer_favorites (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          owner_user_id INT NOT NULL,
          recipient_user_id INT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uq_wallet_transfer_favorite (owner_user_id, recipient_user_id),
          KEY idx_wallet_transfer_favorite_owner (owner_user_id, updated_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户常用站内收款人'
      `);
      // 历史空字符串统一转为 NULL，使唯一索引仍允许尚未生成收款 ID 的多位旧用户存在。
      await (conn as any).execute(
        `UPDATE users SET invite_code = NULL
          WHERE invite_code IS NOT NULL AND TRIM(invite_code) = ''`,
      );
      const [indexRows] = await (conn as any).execute(
        `SELECT 1 FROM information_schema.statistics
          WHERE table_schema = DATABASE() AND table_name = 'users'
            AND index_name = 'users_invite_code_unique'
          LIMIT 1`,
      );
      if (asRows(indexRows).length === 0) {
        // 只允许一个非空邀请码；MySQL 允许多条 NULL，因此不影响尚未生成收款 ID 的多位旧用户。
        await (conn as any).execute('CREATE UNIQUE INDEX users_invite_code_unique ON users (invite_code)');
      }
      // 收款 ID 是全体用户的公开收款标识；补齐历史空值，绝不覆盖已有的邀请码。
      const [missingRows] = await (conn as any).execute(
        `SELECT id FROM users WHERE invite_code IS NULL OR TRIM(invite_code) = '' ORDER BY id ASC`,
      );
      for (const user of asRows(missingRows)) {
        await ensureUserWalletPaymentId(conn as any, Number(user.id));
      }
    })().catch((error) => {
      walletPaymentInfrastructureReady = null;
      throw error;
    });
  }
  await walletPaymentInfrastructureReady;
}

function normalizeWalletPaymentId(value: unknown): string {
  return String(value ?? '').trim().toUpperCase();
}

function createWalletPaymentId(): string {
  let result = '';
  for (let index = 0; index < 6; index += 1) {
    result += WALLET_PAYMENT_ID_ALPHABET.charAt(randomInt(WALLET_PAYMENT_ID_ALPHABET.length));
  }
  return result;
}

/** 确保单个用户拥有稳定邀请码／收款 ID；一经创建绝不因收款或收藏而变更。 */
async function ensureUserWalletPaymentId(conn: any, userId: number): Promise<string> {
  const [initialRows] = await conn.execute(
    'SELECT invite_code FROM users WHERE id = ? LIMIT 1',
    [userId],
  );
  const existing = normalizeWalletPaymentId(asRows(initialRows)[0]?.invite_code);
  if (WALLET_PAYMENT_ID_PATTERN.test(existing)) return existing;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const candidate = createWalletPaymentId();
    try {
      const [result] = await conn.execute(
        `UPDATE users
            SET invite_code = ?, invite_link = ?
          WHERE id = ? AND (invite_code IS NULL OR TRIM(invite_code) = '')`,
        [candidate, `https://jiangyuchen.cn/login?invite=${candidate}`, userId],
      );
      if (Number((result as any).affectedRows || 0) > 0) return candidate;
      const [currentRows] = await conn.execute('SELECT invite_code FROM users WHERE id = ? LIMIT 1', [userId]);
      const current = normalizeWalletPaymentId(asRows(currentRows)[0]?.invite_code);
      if (WALLET_PAYMENT_ID_PATTERN.test(current)) return current;
    } catch (error: any) {
      if (String(error?.code || '') === 'ER_DUP_ENTRY') continue;
      throw error;
    }
  }
  throw new Error('生成收款 ID 失败，请稍后重试');
}

let internalWalletTransferTableReady: Promise<void> | null = null;

/**
 * 全局站内转账审计主表。
 * 钱包余额仍由 users + af_manual_balances 的统一公式计算；此表只做不可篡改的双方关联审计，
 * 因此不按任何账本成员关系限制转账双方。
 */
async function ensureInternalWalletTransferTable(): Promise<void> {
  if (!internalWalletTransferTableReady) {
    internalWalletTransferTableReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error('数据库连接失败');
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS wallet_internal_transfers (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          transfer_no VARCHAR(64) NOT NULL,
          request_id VARCHAR(80) NOT NULL,
          from_user_id INT NOT NULL,
          to_user_id INT NOT NULL,
          currency VARCHAR(10) NOT NULL,
          amount DECIMAL(20,8) NOT NULL,
          from_manual_balance_id BIGINT NULL,
          to_manual_balance_id BIGINT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uq_wallet_internal_transfer_no (transfer_no),
          UNIQUE KEY uq_wallet_internal_transfer_request (request_id),
          KEY idx_wallet_internal_transfer_from (from_user_id, created_at),
          KEY idx_wallet_internal_transfer_to (to_user_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='全局站内钱包用户互转审计表'
      `);
    })().catch((error) => {
      internalWalletTransferTableReady = null;
      throw error;
    });
  }
  await internalWalletTransferTableReady;
}

const asRows = (rows: unknown): any[] => Array.isArray(rows) ? rows as any[] : [];

function buildInternalTransferNumber(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const tail = Math.random().toString(36).slice(2, 9).toUpperCase();
  return `IT${yy}${mm}${dd}${tail}`;
}

function transferDisplayName(user: { name?: unknown; username?: unknown; id?: unknown }): string {
  return String(user.name || user.username || `用户${user.id ?? ''}`).trim().slice(0, 80);
}

function transferUsername(user: { username?: unknown; id?: unknown }): string {
  return String(user.username || `用户${user.id ?? ''}`).trim().slice(0, 80);
}

export type WalletTransferRecipientLookup =
  | { status: 'found'; recipient: { id: number; paymentId: string; name: string; nickname: string; username: string } }
  | { status: 'not_found' | 'self' | 'ambiguous' };

export type WalletPaymentIdentity = { paymentId: string; name: string; nickname: string; username: string };
export type WalletReceiveIdentity = WalletPaymentIdentity & { phone: string | null };

/**
 * 收款手机号只做完整精确匹配。去掉常见书写中的空格、短横线和中国区号，
 * 既方便用户复制粘贴，也不提供任何手机号模糊搜索或联想结果。
 */
function normalizeWalletPhone(value: unknown): string {
  let normalized = String(value ?? '').trim().replace(/[\s-]+/g, '');
  if (normalized.startsWith('+86')) normalized = normalized.slice(3);
  else if (normalized.startsWith('0086')) normalized = normalized.slice(4);
  return normalized;
}

function isWalletPhoneIdentifier(value: string): boolean {
  return /^\d{7,20}$/.test(normalizeWalletPhone(value));
}

/** 获取当前用户稳定的收款 ID；该 ID 即邀请码，不再额外创建第二套账号。 */
export async function getMyWalletPaymentIdentity(userId: number): Promise<WalletReceiveIdentity> {
  await ensureWalletPaymentInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const paymentId = await ensureUserWalletPaymentId(conn as any, userId);
  const [rows] = await (conn as any).execute('SELECT username, name, phone FROM users WHERE id = ? LIMIT 1', [userId]);
  const user = asRows(rows)[0];
  if (!user) throw new Error('用户不存在');
  return {
    paymentId,
    name: transferDisplayName(user),
    nickname: String(user.name || '未设置昵称').slice(0, 80),
    username: transferUsername(user),
    phone: String(user.phone || '').trim() || null,
  };
}

/** 只接受收款 ID、用户名、昵称或手机号的完整匹配，不提供模糊联想或平台用户列表。 */
export async function lookupWalletTransferRecipient(
  requesterUserId: number,
  identifier: string,
): Promise<WalletTransferRecipientLookup> {
  const normalized = identifier.trim();
  if (!normalized) return { status: 'not_found' };
  await ensureWalletPaymentInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const normalizedPaymentId = normalizeWalletPaymentId(normalized);
  let rows: any[];
  if (WALLET_PAYMENT_ID_PATTERN.test(normalizedPaymentId)) {
    const [paymentIdRows] = await (conn as any).execute(
      `SELECT id, username, name, invite_code
         FROM users
        WHERE UPPER(TRIM(invite_code)) = ?
        LIMIT 2`,
      [normalizedPaymentId],
    ) as any[];
    rows = asRows(paymentIdRows);
  } else {
    const normalizedPhone = normalizeWalletPhone(normalized);
    const [identityRows] = await (conn as any).execute(
      `SELECT id, username, name, invite_code
         FROM users
        WHERE username = ?
           OR name = ?
           OR (${isWalletPhoneIdentifier(normalized) ? `REPLACE(REPLACE(REPLACE(REPLACE(TRIM(COALESCE(phone, '')), ' ', ''), '-', ''), '+86', ''), '0086', '') = ?` : '1 = 0'})
        ORDER BY id ASC
        LIMIT 3`,
      isWalletPhoneIdentifier(normalized)
        ? [normalized, normalized, normalizedPhone]
        : [normalized, normalized],
    ) as any[];
    rows = asRows(identityRows);
  }
  const matches = asRows(rows);
  if (matches.length === 0) return { status: 'not_found' };
  if (matches.length > 1) return { status: 'ambiguous' };
  const recipient = matches[0];
  if (Number(recipient.id) === requesterUserId) return { status: 'self' };
  const paymentId = await ensureUserWalletPaymentId(conn as any, Number(recipient.id));
  return {
    status: 'found',
    recipient: {
      id: Number(recipient.id),
      paymentId,
      name: transferDisplayName(recipient),
      nickname: String(recipient.name || '未设置昵称').slice(0, 80),
      username: transferUsername(recipient),
    },
  };
}

export async function getWalletTransferFavorites(ownerUserId: number): Promise<Array<WalletPaymentIdentity & { id: number }>> {
  await ensureWalletPaymentInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const [rows] = await (conn as any).execute(
    `SELECT u.id, u.username, u.name, u.invite_code
       FROM wallet_transfer_favorites favorite
       INNER JOIN users u ON u.id = favorite.recipient_user_id
      WHERE favorite.owner_user_id = ?
      ORDER BY favorite.updated_at DESC, favorite.id DESC
      LIMIT 20`,
    [ownerUserId],
  ) as any[];
  const favorites: Array<WalletPaymentIdentity & { id: number }> = [];
  for (const recipient of asRows(rows)) {
    const paymentId = await ensureUserWalletPaymentId(conn as any, Number(recipient.id));
    favorites.push({
      id: Number(recipient.id),
      paymentId,
      name: transferDisplayName(recipient),
      nickname: String(recipient.name || '未设置昵称').slice(0, 80),
      username: transferUsername(recipient),
    });
  }
  return favorites;
}

export async function addWalletTransferFavorite(ownerUserId: number, recipientUserId: number): Promise<{ success: true }> {
  if (ownerUserId === recipientUserId) throw new Error('不能将自己添加为常用收款人');
  await ensureWalletPaymentInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const [recipientRows] = await (conn as any).execute('SELECT id FROM users WHERE id = ? LIMIT 1', [recipientUserId]);
  if (asRows(recipientRows).length === 0) throw new Error('收款用户不存在');
  await ensureUserWalletPaymentId(conn as any, recipientUserId);
  await (conn as any).execute(
    `INSERT INTO wallet_transfer_favorites (owner_user_id, recipient_user_id)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE updated_at = NOW()`,
    [ownerUserId, recipientUserId],
  );
  return { success: true };
}

export async function removeWalletTransferFavorite(ownerUserId: number, recipientUserId: number): Promise<{ success: true }> {
  await ensureWalletPaymentInfrastructure();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await (conn as any).execute(
    'DELETE FROM wallet_transfer_favorites WHERE owner_user_id = ? AND recipient_user_id = ?',
    [ownerUserId, recipientUserId],
  );
  return { success: true };
}

/**
 * 原子执行全局站内钱包划转。
 * 全程仅由服务端从锁定后的当前余额决定是否可扣款，客户端无法指定扣款人、余额或审计信息。
 */
export async function transferWalletBalance(params: {
  fromUserId: number;
  toUserId: number;
  currency: 'USDT' | 'CNY';
  amount: number;
  requestId: string;
}): Promise<{ success: true; transferNo: string; amount: number; currency: 'USDT' | 'CNY'; alreadyCompleted: boolean }> {
  if (!Number.isFinite(params.amount) || params.amount <= 0) throw new Error('转账金额必须大于 0');
  if (!Number.isInteger(params.fromUserId) || !Number.isInteger(params.toUserId) || params.fromUserId <= 0 || params.toUserId <= 0) {
    throw new Error('收款用户无效');
  }
  if (params.fromUserId === params.toUserId) throw new Error('不能转账给自己');
  await ensureInternalWalletTransferTable();
  await ensureLedger37WalletInfrastructure();

  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error('数据库连接失败');
  const transaction = conn as any;
  const amount = Number(params.amount.toFixed(8));
  const release = () => transaction.release?.();

  try {
    await transaction.beginTransaction();
    const [existingRows] = await transaction.execute(
      `SELECT transfer_no, amount, currency, from_user_id, to_user_id FROM wallet_internal_transfers WHERE request_id = ? LIMIT 1 FOR UPDATE`,
      [params.requestId],
    );
    const existing = asRows(existingRows)[0];
    if (existing) {
      if (
        Number(existing.from_user_id) !== params.fromUserId ||
        Number(existing.to_user_id) !== params.toUserId ||
        String(existing.currency).toUpperCase() !== params.currency ||
        Math.abs(Number(existing.amount) - amount) > 1e-8
      ) {
        throw new Error('转账请求已被使用，请重新确认收款人和金额');
      }
      await transaction.commit();
      return {
        success: true,
        transferNo: String(existing.transfer_no),
        amount: Number(existing.amount),
        currency: String(existing.currency).toUpperCase() === 'CNY' ? 'CNY' : 'USDT',
        alreadyCompleted: true,
      };
    }

    // 固定顺序锁定两位用户，避免相反方向同时转账时发生死锁。
    const lockOrder = [params.fromUserId, params.toUserId].sort((a, b) => a - b);
    const [userRows] = await transaction.execute(
      `SELECT id, username, name, COALESCE(balance, 0) AS balance,
              COALESCE(cny_balance, 0) AS cny_balance
         FROM users WHERE id IN (?, ?) ORDER BY id ASC FOR UPDATE`,
      lockOrder,
    );
    const usersById = new Map(asRows(userRows).map((row: any) => [Number(row.id), row]));
    const sender = usersById.get(params.fromUserId);
    const recipient = usersById.get(params.toUserId);
    if (!sender || !recipient) throw new Error('收款用户不存在');

    // 同商城扣款共用精确校验；冻结只计尚未释放的部分，且禁止epsilon负余额。
    await assertGlobalWalletDebit(transaction, params.fromUserId, params.currency, amount);

    const transferNo = buildInternalTransferNumber();
    const senderName = transferDisplayName(sender);
    const senderUsername = transferUsername(sender);
    const recipientName = transferDisplayName(recipient);
    const recipientUsername = transferUsername(recipient);
    const amountText = amount.toFixed(params.currency === 'CNY' ? 2 : 4);
    const transferDescription = `汇款人：${senderName}(@${senderUsername})；收款人：${recipientName}(@${recipientUsername})；金额：${amountText} ${params.currency}`;
    const notePrefix = params.currency === 'CNY' ? `[CNY]${INTERNAL_TRANSFER_NOTE_PREFIX}` : INTERNAL_TRANSFER_NOTE_PREFIX;

    const [transferResult] = await transaction.execute(
      `INSERT INTO wallet_internal_transfers (transfer_no, request_id, from_user_id, to_user_id, currency, amount)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [transferNo, params.requestId, params.fromUserId, params.toUserId, params.currency, amount.toFixed(8)],
    );
    const transferId = Number((transferResult as any).insertId);
    const [senderManualResult] = await transaction.execute(
      `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [INTERNAL_WALLET_TRANSFER_LEDGER_ID, params.fromUserId, (-amount).toFixed(8), `${notePrefix}[转出][${transferNo}] ${transferDescription}`],
    );
    const [recipientManualResult] = await transaction.execute(
      `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [INTERNAL_WALLET_TRANSFER_LEDGER_ID, params.toUserId, amount.toFixed(8), `${notePrefix}[转入][${transferNo}] ${transferDescription}`],
    );
    await transaction.execute(
      `UPDATE wallet_internal_transfers
          SET from_manual_balance_id = ?, to_manual_balance_id = ?
        WHERE id = ?`,
      [Number((senderManualResult as any).insertId), Number((recipientManualResult as any).insertId), transferId],
    );
    await transaction.commit();
    return { success: true, transferNo, amount, currency: params.currency, alreadyCompleted: false };
  } catch (error: any) {
    try { await transaction.rollback(); } catch {}
    if (String(error?.code || '') === 'ER_DUP_ENTRY') {
      const [rows] = await transaction.execute(
        `SELECT transfer_no, amount, currency, from_user_id, to_user_id FROM wallet_internal_transfers WHERE request_id = ? LIMIT 1`,
        [params.requestId],
      );
      const existing = asRows(rows)[0];
      if (existing) {
        if (
          Number(existing.from_user_id) !== params.fromUserId ||
          Number(existing.to_user_id) !== params.toUserId ||
          String(existing.currency).toUpperCase() !== params.currency ||
          Math.abs(Number(existing.amount) - amount) > 1e-8
        ) {
          throw new Error('转账请求已被使用，请重新确认收款人和金额');
        }
        return {
          success: true,
          transferNo: String(existing.transfer_no),
          amount: Number(existing.amount),
          currency: String(existing.currency).toUpperCase() === 'CNY' ? 'CNY' : 'USDT',
          alreadyCompleted: true,
        };
      }
    }
    throw error;
  } finally {
    release();
  }
}

// 给用户添加余额 —— 全局统一资金入口
// 所有类型均同时写入 af_manual_balances（全局流水账本），保证任何入口的钱包明细完整一致。
// 余额计算排除 [CNY] 和 [BALANCE_BASE]；所有负数记账必须扣除全局冻结额后在用户锁内校验。
// - recharge/commission/withdraw：写 users.balance（影响余额基数）+ af_manual_balances（流水展示）
// - reward/consume/refund：只写 af_manual_balances（余额通过 SUM 自动生效）
export async function addUserBalance(
  userId: number,
  amount: number,
  type: 'recharge' | 'consume' | 'refund' | 'reward' | 'withdraw' | 'commission',
  relatedId?: number,
  description?: string,
  ledgerId?: number
) {
  fundingAmountText(amount);
  if (amount < 0) {
    return withGlobalWalletTransaction(userId, async transaction => {
      await assertGlobalWalletDebit(transaction, userId, 'USDT', -amount);
      return writeUserBalance(userId, amount, type, relatedId, description, ledgerId, transaction);
    });
  }
  return writeUserBalance(userId, amount, type, relatedId, description, ledgerId);
}

async function writeUserBalance(
  userId: number,
  amount: number,
  type: 'recharge' | 'consume' | 'refund' | 'reward' | 'withdraw' | 'commission',
  relatedId?: number,
  description?: string,
  ledgerId?: number,
  transaction?: any,
) {
  const conn = transaction ?? await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const pool = conn as any;

  // 确定写入 af_manual_balances 的 ledger_id
  // 优先使用传入值，否则查用户最近账本，最终 fallback 到 52（谷底增筹全局账本）
  const getTargetLedgerId = async (): Promise<number> => {
    if (ledgerId) return ledgerId;
    try {
      const [rows] = await pool.execute(
        `SELECT ledger_id FROM af_manual_balances WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
        [userId]
      ) as any[];
      return (rows as any[])[0]?.ledger_id ?? 52;
    } catch (_) { return 52; }
  };

  // 构造 af_manual_balances 的 note
  const buildNote = (t: string, desc?: string): string => {
    const label = TYPE_LABEL[t] ?? `[${t}]`;
    return desc ? `${label} ${desc}` : label;
  };

  // ── recharge / commission / withdraw ──────────────────────────────────────
  // 这三种类型需要更新 users.balance（影响余额基数）
  if (type === 'recharge' || type === 'commission' || type === 'withdraw') {
    // 严禁资金事务内执行 ALTER（MySQL会隐式提交并释放余额锁）。旧正入账保留兼容检查。
    if (!transaction) {
    try {
      const [cols] = await pool.execute(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'balance'`
      ) as any[];
      if (!cols || (cols as any[]).length === 0) {
        await pool.execute(`ALTER TABLE users ADD COLUMN balance DECIMAL(20,8) NOT NULL DEFAULT 0`);
      }
    } catch (_) {}
    }
    // 更新 users.balance
    await pool.execute(
      `UPDATE users SET balance = COALESCE(balance, 0) + ? WHERE id = ?`,
      [fundingAmountText(amount), userId]
    );
    const [balRows] = await pool.execute(
      `SELECT balance FROM users WHERE id = ? LIMIT 1`,
      [userId]
    ) as any[];
    const newBalance = parseFloat((balRows as any[])[0]?.balance ?? '0') || 0;
    // 写 balance_history（辅助日志）
    try {
      await pool.execute(
        `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description) VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, amount.toString(), type, relatedId ?? null, newBalance.toString(), description ?? null]
      );
    } catch (error) { if (transaction) throw error; }
    // 写 af_manual_balances（全局流水，统一展示层）
    // 注意：这三种类型已经写入了 users.balance，为避免余额 SUM 公式双重计入，
    // note 加 [BALANCE_BASE] 标记，所有余额 SUM 语句均排除此标记的条目
    try {
      const targetLedgerId = await getTargetLedgerId();
      const note = `[BALANCE_BASE]${buildNote(type, description)}`;
      await pool.execute(
        `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
        [targetLedgerId, userId, fundingAmountText(amount), note]
      );
    } catch (e: any) {
      if (transaction) throw e;
      console.error(`[addUserBalance] af_manual_balances 写入失败 type=${type}:`, e?.message);
    }
    console.log(`[addUserBalance] ${type} userId=${userId}, amount=${amount}, newBalance=${newBalance}`);
    return newBalance;
  }

  // ── reward / consume / refund ──────────────────────────────────────────────
  // 这三种类型只写 af_manual_balances（余额通过 SUM 自动生效，不写 users.balance 避免双重计入）
  const targetLedgerId = await getTargetLedgerId();
  const note = buildNote(type, description);
  await pool.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [targetLedgerId, userId, fundingAmountText(amount), note]
  );
  // 写 balance_history（辅助日志）
  try {
    await pool.execute(
      `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description) VALUES (?, ?, ?, ?, 0, ?)`,
      [userId, amount.toString(), type, relatedId ?? null, description ?? null]
    );
  } catch (error) { if (transaction) throw error; }
  console.log(`[addUserBalance] ${type} 写入 af_manual_balances userId=${userId}, amount=${amount}, ledgerId=${targetLedgerId}`);
  return amount;
}

// 获取用户统一余额。
// users.balance 已包含充值到账；af_manual_balances 中的 [BALANCE_BASE] 是同笔充值的账本
// 基准流水，不能再次叠加。仅合并尚未写入 users.balance 的业务扣款、退款和手动调账。
export async function getUserBalance(userId: number, ledgerId?: number): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("钱包余额暂时无法读取，请重试");
  
  const result = await db.execute(
    sql`SELECT
      (SELECT COALESCE(balance, 0) FROM users WHERE id = ${userId}) as userBalance,
      (SELECT COALESCE(SUM(amount), 0) FROM af_manual_balances
       WHERE user_id = ${userId}
         AND note NOT LIKE '[CNY]%'
         AND note NOT LIKE '[BALANCE_BASE]%') as manual`
  ) as any;
  
  const row = result[0]?.[0] ?? result[0];
  if (!row || row.userBalance == null || row.manual == null) throw new Error("本人钱包余额待核对");
  const userBalance = Number(row.userBalance);
  const manual = Number(row.manual);
  if (![userBalance, manual, userBalance + manual].every(Number.isFinite)) throw new Error("本人钱包余额待核对");
  return userBalance + manual;
}

/** 稳定币钱包分层余额：37号保证金冻结仅占用可用额，不改变总余额。 */
export async function getUserUsdtBalanceSummary(userId: number): Promise<{ total: number; frozen: number; available: number }> {
  const { getLedger37FundingBalanceSummary } = await import('./ledger37-wallet');
  return await getLedger37FundingBalanceSummary(userId, 'USDT');
}

// 获取用户 USDT 余额变动记录（先按币种分流，再合并、去重并正序累计余额快照）
export async function getUserBalanceHistory(userId: number, limit: number = 50) {
  const conn = await getDbConnection();
  const pool = conn as any;

  // 来源1：balance_history（充值/提现/奖励/佣金等）
  const [bhRows] = await pool.execute(
    `SELECT id, amount, type, currency, related_id AS relatedId, description, created_at AS createdAt FROM balance_history
     WHERE user_id = ?
     ORDER BY created_at ASC`,
    [userId]
  ) as any[];
  const bhList: any[] = (Array.isArray(bhRows) ? bhRows : []).map((r: any) => ({
    _src: 'bh',
    id: `bh-${r.id}`,
    amount: parseFloat(r.amount ?? '0'),
    type: r.type,
    currency: getWalletFlowCurrency({ currency: r.currency, description: r.description }),
    relatedId: r.relatedId ?? null,
    description: r.description ?? '',
    createdAt: r.createdAt,
    balanceAfter: null as number | null,
  })).filter((r) => isWalletFlowCurrency(r, 'USDT'));

  // 来源2：af_manual_balances（手动调账/米伴扣款/退款等）
  const [manualRows] = await pool.execute(
    `SELECT id, amount, note, created_at AS createdAt FROM af_manual_balances
     WHERE user_id = ?
       AND amount != 0
       AND note NOT LIKE '[BALANCE_BASE]%'
       AND COALESCE(note, '') NOT LIKE '[AF52本金冻结迁移-%'
     ORDER BY created_at ASC`,
    [userId]
  ) as any[];
  const manualList: any[] = (Array.isArray(manualRows) ? manualRows : []).map((r: any) => ({
    _src: 'manual',
    id: `manual-${r.id}`,
    amount: parseFloat(r.amount ?? '0'),
    type: parseFloat(r.amount ?? '0') >= 0 ? 'reward' : 'deduct',
    currency: getWalletFlowCurrency({ note: r.note }),
    description: r.note ?? '',
    createdAt: r.createdAt,
    balanceAfter: null as number | null,
  })).filter((r) => isWalletFlowCurrency(r, 'USDT'));

  // 去重：balance_history 里与 af_manual_balances 重复的记录
  // 1. 米伴订单（含限时精选商品）扣款/退款：在 af_manual_balances 里已有对应条目
  // 2. 米伴订阅扣款/退款：在 af_manual_balances 里已有对应条目
  // 3. commission 类型：是 walletAdjust 额外写入的，与 af_manual_balances 里的调账记录完全重复
  const manualTimes = manualList.map((r) => ({
    time: new Date(r.createdAt).getTime(),
    amount: Math.abs(r.amount),
  }));
  const filteredBhList = bhList.filter((r) => {
    const desc = r.description || '';
    if (/米伴(?:精选商品)?订单(?:扣款|退款)/.test(desc)) return false;
    if (desc.includes('米伴订阅') && (desc.includes('扣款') || desc.includes('退款'))) return false;
    if (r.type === 'commission') return false; // af_manual_balances 里已有对应调账记录
    // 提现申请会同时写入balance_history和af_manual_balances冻结流水；同金额同时间只保留手动冻结记录。
    if (r.type === 'withdraw' && r.relatedId) {
      const time = new Date(r.createdAt).getTime();
      const amount = Math.abs(r.amount);
      if (manualTimes.some((m) => Math.abs(m.time - time) <= 2000 && Math.abs(m.amount - amount) < 0.001)) {
        return false;
      }
    }
    return true;
  });

  // 合并并按时间正序排列
  const allRows = [...filteredBhList, ...manualList].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  // 从第一笔真实流水开始正序累计；列表最终仍按最新在前展示。
  // 不再根据当前余额反推，避免未列出的历史差额被塞进第一笔余额。
  let running = 0;
  for (const row of allRows) {
    running += row.amount;
    row.balanceAfter = parseFloat(running.toFixed(2));
  }

  // 返回时倒序（最新在前），截取 limit 条
  return allRows.reverse().slice(0, limit).map((row) => ({
    id: row.id,
    amount: row.amount,
    type: row.type,
    currency: row.currency as string,
    description: row.description,
    createdAt: row.createdAt,
    balance: row.balanceAfter,
  }));
}

// 定期清理：pending 维持30分钟支付窗口；submitted 保留72小时补偿扫描窗口。
export async function cleanExpiredOrders() {
  const db = await getDb();

  await db
    .update(rechargeOrders)
    .set({ status: 'expired' })
    .where(
      sql`(
        (${rechargeOrders.status} = 'pending' AND ${rechargeOrders.expiresAt} <= UTC_TIMESTAMP())
        OR (
          ${rechargeOrders.status} = 'submitted'
          AND ${rechargeOrders.expiresAt} <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RECHARGE_RECONCILIATION_HOURS} HOUR)
        )
      )`
    );
}

// 获取系统统计信息（管理员用）— 从数据库读取收款地址配置
export async function getSystemStats() {
  const db = await getDb();
  await ensureRechargeChainEventInfrastructure();
  
  // 从数据库获取收款地址配置
  const enabledAddresses = await getEnabledWalletAddresses();
  const allAddresses = await getAllWalletAddresses();
  const scannerEnabled = enabledAddresses.length > 0;
  
  // 统计各状态订单数量
  const orderStats = await db
    .select({
      status: rechargeOrders.status,
      count: sql<number>`COUNT(*)`,
      totalAmount: sql<string>`SUM(CAST(${rechargeOrders.amount} AS DECIMAL(20,8)))`
    })
    .from(rechargeOrders)
    .groupBy(rechargeOrders.status);
  
  // 统计已落库但尚未归属订单的链上到账证据。
  let unmatchedCount = 0;
  let unmatchedTotalAmount = 0;
  const unmatchedResult = await db.execute(sql`
    SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as totalAmount
    FROM recharge_chain_events WHERE status = 'pending'
  `);
  const row = (unmatchedResult as any)[0]?.[0];
  unmatchedCount = Number(row?.count || 0);
  unmatchedTotalAmount = parseFloat(row?.totalAmount || '0');
  
  // 统计已匹配订单数（completed状态的订单）
  const [matchedStats] = await db
    .select({
      count: sql<number>`COUNT(*)`
    })
    .from(rechargeOrders)
    .where(eq(rechargeOrders.status, 'completed'));
  
  const matchedOrdersCount = Number(matchedStats?.count || 0);
  
  // 统计今日充值（使用北京时间 GMT+8）
  // 计算北京时间今天 00:00 对应的 UTC 时间
  const now = new Date();
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth();
  const utcDate = now.getUTCDate();
  const utcHours = now.getUTCHours();
  
  // 计算北京时间的日期（UTC+8）
  let beijingDate = utcDate;
  let beijingMonth = utcMonth;
  let beijingYear = utcYear;
  
  if (utcHours >= 16) {
    // UTC 16:00 = 北京 00:00（第二天）
    beijingDate++;
    const daysInMonth = new Date(beijingYear, beijingMonth + 1, 0).getDate();
    if (beijingDate > daysInMonth) {
      beijingDate = 1;
      beijingMonth++;
      if (beijingMonth > 11) {
        beijingMonth = 0;
        beijingYear++;
      }
    }
  }
  
  // 北京时间今天 00:00（UTC 表示）
  const beijingTodayStart = new Date(Date.UTC(beijingYear, beijingMonth, beijingDate, -8, 0, 0, 0));
  const beijingTomorrowStart = new Date(beijingTodayStart.getTime() + 24 * 60 * 60 * 1000);
  
  const todayStartUTC = beijingTodayStart.toISOString().slice(0, 19).replace('T', ' ');
  const todayEndUTC = beijingTomorrowStart.toISOString().slice(0, 19).replace('T', ' ');
  
  const [todayStats] = await db
    .select({
      count: sql<number>`COUNT(*)`,
      totalAmount: sql<string>`SUM(CAST(${rechargeOrders.amount} AS DECIMAL(20,8)))`
    })
    .from(rechargeOrders)
    .where(
      and(
        eq(rechargeOrders.status, 'completed'),
        sql`${rechargeOrders.completedAt} >= ${todayStartUTC}`,
        sql`${rechargeOrders.completedAt} < ${todayEndUTC}`
      )
    );
  
  // 获取最近10笔订单（关联用户表）
  const recentOrders = await db
    .select({
      id: rechargeOrders.id,
      userId: rechargeOrders.userId,
      orderNo: rechargeOrders.orderNo,
      amount: rechargeOrders.amount,
      network: rechargeOrders.network,
      walletAddress: rechargeOrders.walletAddress,
      txnHash: rechargeOrders.txnHash,
      status: rechargeOrders.status,
      createdAt: rechargeOrders.createdAt,
      completedAt: rechargeOrders.completedAt,
      username: users.username,
      realName: users.realName,
      phone: users.phone,
      name: users.name,
    })
    .from(rechargeOrders)
    .leftJoin(users, eq(rechargeOrders.userId, users.id))
    .orderBy(sql`${rechargeOrders.createdAt} DESC`)
    .limit(10);
  
  return {
    scannerEnabled,
    walletAddresses: enabledAddresses.map(a => ({
      id: a.id,
      address: a.address,
      network: a.network,
      label: a.label
    })),
    allWalletAddresses: allAddresses,
    scanInterval: 60,
    orderStats: orderStats.map(s => ({
      status: s.status,
      count: Number(s.count),
      totalAmount: parseFloat(s.totalAmount || '0')
    })),
    matchedOrdersCount,
    unmatchedCount,
    unmatchedTotalAmount,
    todayCount: Number(todayStats?.count || 0),
    todayTotalAmount: parseFloat(todayStats?.totalAmount || '0'),
    recentOrders
  };
}

// ========== 提现功能 ==========

// 用户申请提现
export async function requestWithdraw(
  userId: number,
  amount: number,
  paymentAccountId: number,
  remark?: string
): Promise<{ success: boolean; message: string }> {
  if (!Number.isFinite(amount) || amount < 10) {
    throw new Error('最低提现金额为 10 USDT');
  }

  // 共用入口同时锁用户、扣除全部冻结并原子写主余额和辅助流水。
  await addUserBalance(userId, -amount, 'withdraw', paymentAccountId, remark || `提现 ${amount} USDT`);

  return {
    success: true,
    message: '提现申请已提交，等待管理员审核',
  };
}

// 获取用户提现记录
export async function getUserWithdrawHistory(userId: number, limit: number = 50) {
  const db = await getDb();

  return await db
    .select()
    .from(balanceHistory)
    .where(and(eq(balanceHistory.userId, userId), eq(balanceHistory.type, 'withdraw')))
    .orderBy(sql`${balanceHistory.createdAt} DESC`)
    .limit(limit);
}

// 管理员获取所有提现申请
export async function getAllWithdrawRequests(limit: number = 100) {
  const db = await getDb();

  return await db
    .select({
      id: balanceHistory.id,
      userId: balanceHistory.userId,
      username: users.username,
      amount: balanceHistory.amount,
      balance: balanceHistory.balance,
      description: balanceHistory.description,
      createdAt: balanceHistory.createdAt,
    })
    .from(balanceHistory)
    .leftJoin(users, eq(balanceHistory.userId, users.id))
    .where(eq(balanceHistory.type, 'withdraw'))
    .orderBy(sql`${balanceHistory.createdAt} DESC`)
    .limit(limit);
}

// ========== SNT 会员间划转 ==========

// 确保 snt_transfers 表存在（自动建表）
async function ensureSntTransfersTable() {
  const conn = await getDbConnection();
  if (!conn) return;
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS \`snt_transfers\` (
      \`id\` int AUTO_INCREMENT NOT NULL PRIMARY KEY,
      \`from_user_id\` int NOT NULL,
      \`to_user_id\` int NOT NULL,
      \`snt_amount\` decimal(20, 4) NOT NULL,
      \`remark\` varchar(200),
      \`created_at\` timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
      INDEX \`snt_transfers_from_user_idx\` (\`from_user_id\`),
      INDEX \`snt_transfers_to_user_idx\` (\`to_user_id\`)
    )
  `);
}

// 获取用户 SNT 净持仓（充值到账 - 划转出 + 划转入）
export async function getUserSntBalance(userId: number): Promise<number> {
  await ensureSntTransfersTable();
  const conn = await getDbConnection();
  if (!conn) return 0;
  const [rechargeRows]: any = await conn.execute(
    `SELECT COALESCE(SUM(amount), 0) as total FROM recharge_orders WHERE user_id = ? AND status = 'completed'`,
    [userId]
  );
  const rechargedSNT = parseFloat(rechargeRows[0]?.total || '0') / 0.04;
  const [outRows]: any = await conn.execute(
    `SELECT COALESCE(SUM(snt_amount), 0) as total FROM snt_transfers WHERE from_user_id = ?`,
    [userId]
  );
  const transferOut = parseFloat(outRows[0]?.total || '0');
  const [inRows]: any = await conn.execute(
    `SELECT COALESCE(SUM(snt_amount), 0) as total FROM snt_transfers WHERE to_user_id = ?`,
    [userId]
  );
  const transferIn = parseFloat(inRows[0]?.total || '0');
  return Math.max(0, rechargedSNT - transferOut + transferIn);
}

// 执行 SNT 划转
export async function transferSNT(
  fromUserId: number,
  toUserId: number,
  sntAmount: number,
  remark?: string
): Promise<{ success: boolean; message: string }> {
  await ensureSntTransfersTable();
  if (sntAmount <= 0) throw new Error('划转数量必须大于 0');
  if (fromUserId === toUserId) throw new Error('不能划转给自己');
  const balance = await getUserSntBalance(fromUserId);
  if (balance < sntAmount) {
    throw new Error(`SNT 余额不足，当前可划转：${balance.toFixed(4)} SNT`);
  }
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await conn.execute(
    `INSERT INTO snt_transfers (from_user_id, to_user_id, snt_amount, remark) VALUES (?, ?, ?, ?)`,
    [fromUserId, toUserId, sntAmount.toFixed(4), remark || null]
  );
  return { success: true, message: `成功划转 ${sntAmount} SNT` };
}

// 获取用户划转记录（转入 + 转出）
export async function getUserSntTransfers(userId: number, limit: number = 20) {
  await ensureSntTransfersTable();
  const conn = await getDbConnection();
  if (!conn) return [];
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 500));
  const [rows]: any = await conn.execute(
    `SELECT t.*, 
      u_from.username as from_username, u_from.name as from_name,
      u_to.username as to_username, u_to.name as to_name
     FROM snt_transfers t
     LEFT JOIN users u_from ON t.from_user_id = u_from.id
     LEFT JOIN users u_to ON t.to_user_id = u_to.id
     WHERE t.from_user_id = ? OR t.to_user_id = ?
     ORDER BY t.created_at DESC
     LIMIT ${safeLimit}`,
    [userId, userId]
  );
  return rows;
}


// ========== SNT 提现功能（基于 snt_withdrawals 表） ==========

// snt_withdrawals 和 user_bsc_wallets 表由部署脚本（deploy.yml）保证存在
// 这里不再尝试建表，避免因权限问题阻塞查询
async function ensureWithdrawalTables() {
  // 表已由部署脚本创建，无需在应用代码中建表
  return;
}

// 获取用户绑定的 BSC 钱包地址
export async function getUserBscWallet(userId: number): Promise<{ id: number; bscAddress: string } | null> {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) return null;
  const [rows] = await conn.execute(
    `SELECT id, bsc_address as bscAddress FROM user_bsc_wallets WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  const arr = rows as any[];
  return arr.length > 0 ? arr[0] : null;
}

// 绑定/更新用户 BSC 钱包地址
export async function upsertUserBscWallet(userId: number, bscAddress: string): Promise<{ success: boolean }> {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  // 验证地址格式（BSC/ETH地址格式：0x开头，42位）
  if (!/^0x[0-9a-fA-F]{40}$/.test(bscAddress)) {
    throw new Error('无效的 BSC 地址格式，请输入 0x 开头的 42 位地址');
  }
  await conn.execute(
    `INSERT INTO user_bsc_wallets (user_id, bsc_address) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE bsc_address = VALUES(bsc_address)`,
    [userId, bscAddress]
  );
  return { success: true };
}

// 用户申请 SNT 提现
export async function requestSntWithdraw(
  userId: number,
  sntAmount: number,
  bscAddress: string,
  ledgerId: number = 52,  // 默认账本52（谷底增筹），支持未来扩展
): Promise<{ success: boolean; message: string; withdrawalId: number }> {
  await ensureWithdrawalTables();
  if (!Number.isFinite(sntAmount) || sntAmount < 10) {
    throw new Error('最低提现金额为 10 USDT');
  }

  const result = await withGlobalWalletTransaction(userId, async conn => {
  await assertGlobalWalletDebit(conn, userId, 'USDT', sntAmount);
  // 检查用户是否存在
  const [userRows] = await conn.execute(
    `SELECT id FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  const userArr = userRows as any[];
  if (!userArr.length) throw new Error('用户不存在');

  // 钱包资金是全局的；账本只用于申请归属，不得用作冻结/可用金额过滤条件。
  const balance = await getUserBalance(userId, ledgerId);
  if (balance < sntAmount) {
    throw new Error(`余额不足，当前钱包总余额 ${balance.toFixed(2)} USDT`);
  }

  // 检查是否有未处理的提现申请（按账本隔离：检查同一账本的pending/processing，包含旧数据 ledger_id IS NULL）
  const [pendingRows] = await conn.execute(
    `SELECT COUNT(*) as cnt FROM snt_withdrawals WHERE user_id = ? AND (ledger_id = ? OR ledger_id IS NULL) AND status IN ('pending','processing')`,
    [userId, ledgerId]
  );
  const pendingCount = (pendingRows as any[])[0]?.cnt || 0;
  if (pendingCount > 0) {
    throw new Error('您有未处理的提现申请，请等待处理完成后再提交新申请');
  }

  // 创建提现申请（存入 ledger_id）
  const [result] = await conn.execute(
    `INSERT INTO snt_withdrawals (user_id, ledger_id, snt_amount, bsc_address, status) VALUES (?, ?, ?, ?, 'pending')`,
    [userId, ledgerId, sntAmount, bscAddress]
  );
  const insertId = (result as any).insertId;

  // 冻结余额：在 af_manual_balances 记录一笔负数（提现冻结），使用对应账本ID
  await conn.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ledgerId, userId, fundingAmountText(-sntAmount), `提现申请冻结 #${insertId} ${sntAmount} USDT → ${bscAddress.slice(0, 10)}...`]
  );

  // 同时记录到 balance_history 方便历史查询
  await conn.execute(
    `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description)
     VALUES (?, ?, 'withdraw', ?, ?, ?)`,
    [userId, fundingAmountText(-sntAmount), insertId, balance - sntAmount, `提现申请 ${sntAmount} USDT → ${bscAddress.slice(0, 10)}...`]
  );

  return {
    success: true,
    message: '提现申请已提交，等待管理员审核',
    withdrawalId: insertId,
  };
  });
  // 提交成功后才发送通知，不能在尚可能回滚的资金事务内通知。
  notifyIfYJHDownline(userId, 'withdraw', sntAmount).catch(() => {});
  return result;
}

// 获取用户 SNT 提现记录
export async function getUserSntWithdrawals(userId: number, limit: number = 50, ledgerId?: number) {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) return [];
  let query = `SELECT id, ledger_id as ledgerId, snt_amount as sntAmount, bsc_address as bscAddress, status, admin_note as adminNote, txn_hash as txnHash, created_at as createdAt, updated_at as updatedAt
     FROM snt_withdrawals WHERE user_id = ?`;
  const params: any[] = [userId];
  if (ledgerId !== undefined) {
    // 按账本过滤：包含该账本的记录，以及旧数据（ledger_id IS NULL）
    query += ` AND (ledger_id = ? OR ledger_id IS NULL)`;
    params.push(ledgerId);
  }
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 500));
  query += ` ORDER BY created_at DESC LIMIT ${safeLimit}`;
  const [rows] = await conn.execute(query, params);
  return rows as any[];
}

// 管理员获取所有 SNT 提现申请
export async function adminGetAllSntWithdrawals(status?: string, limit: number = 100, ledgerId?: number) {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) return [];
  let query = `
    SELECT w.id, w.user_id as userId, u.username, u.name as userName, w.snt_amount as sntAmount,
           w.bsc_address as bscAddress, w.status, w.admin_note as adminNote,
           w.txn_hash as txnHash, w.ledger_id as ledgerId, w.created_at as createdAt, w.updated_at as updatedAt,
           COALESCE(dw.network, '') as network,
           CAST(COALESCE(u.balance, 0) + COALESCE((
             SELECT SUM(amb.amount)
             FROM af_manual_balances amb
             WHERE amb.user_id = w.user_id
               AND amb.note NOT LIKE '[CNY]%'
               AND amb.note NOT LIKE '[BALANCE_BASE]%'
           ), 0) AS DECIMAL(20, 8)) as currentBalance,
           (
             SELECT bh.balance
             FROM balance_history bh
             WHERE bh.user_id = w.user_id
               AND bh.type = 'withdraw'
               AND bh.related_id = w.id
             ORDER BY bh.id DESC
             LIMIT 1
           ) as balanceAfterSnapshot,
           (
             SELECT bh.balance
             FROM balance_history bh
             WHERE bh.user_id = w.user_id
               AND bh.type = 'refund'
               AND bh.related_id = w.id
             ORDER BY bh.id DESC
             LIMIT 1
           ) as refundBalanceSnapshot
    FROM snt_withdrawals w
    LEFT JOIN users u ON w.user_id = u.id
    LEFT JOIN digital_wallets dw ON dw.wallet_address = w.bsc_address AND dw.user_id = w.user_id AND dw.wallet_type = 'blockchain'
  `;
  const params: any[] = [];
  const conditions: string[] = [];
  if (status) {
    conditions.push(`w.status = ?`);
    params.push(status);
  }
  if (ledgerId !== undefined) {
    conditions.push(`w.ledger_id = ?`);
    params.push(ledgerId);
  }
  if (conditions.length > 0) {
    query += ` WHERE ` + conditions.join(' AND ');
  }
  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));
  query += ` ORDER BY w.created_at DESC LIMIT ${safeLimit}`;
  const [rows] = await conn.execute(query, params);
  return rows as any[];
}

// 管理员审核通过提现（确认已转账）
export async function adminApproveSntWithdrawal(
  withdrawalId: number,
  txnHash?: string,
  adminNote?: string
): Promise<{ success: boolean; message: string }> {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');

  // 检查提现申请状态
  const [rows] = await conn.execute(
    `SELECT id, user_id, snt_amount, status FROM snt_withdrawals WHERE id = ? LIMIT 1`,
    [withdrawalId]
  );
  const arr = rows as any[];
  if (!arr.length) throw new Error('提现申请不存在');
  const withdrawal = arr[0];
  if (withdrawal.status !== 'pending' && withdrawal.status !== 'processing') {
    throw new Error(`提现申请状态为 ${withdrawal.status}，无法审核`);
  }

  // 更新提现状态为 completed
  await conn.execute(
    `UPDATE snt_withdrawals SET status = 'completed', txn_hash = ?, admin_note = ? WHERE id = ?`,
    [txnHash || null, adminNote || '管理员已确认转账', withdrawalId]
  );

  return {
    success: true,
    message: `提现申请 #${withdrawalId} 已审核通过`,
  };
}

// 管理员拒绝提现（退回余额）
export async function adminRejectSntWithdrawal(
  withdrawalId: number,
  adminNote: string
): Promise<{ success: boolean; message: string }> {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');

  // 检查提现申请状态
  const [rows] = await conn.execute(
    `SELECT id, user_id, snt_amount, status FROM snt_withdrawals WHERE id = ? LIMIT 1`,
    [withdrawalId]
  );
  const arr = rows as any[];
  if (!arr.length) throw new Error('提现申请不存在');
  const withdrawal = arr[0];
  if (withdrawal.status !== 'pending' && withdrawal.status !== 'processing') {
    throw new Error(`提现申请状态为 ${withdrawal.status}，无法拒绝`);
  }

  const sntAmount = parseFloat(withdrawal.snt_amount);
  const userId = withdrawal.user_id;

  // 更新提现状态为 rejected
  await conn.execute(
    `UPDATE snt_withdrawals SET status = 'rejected', admin_note = ? WHERE id = ?`,
    [adminNote || '管理员拒绝', withdrawalId]
  );

  // 退回冻结余额：查找原提现冻结记录以确定账本ID
  // 先尝试查找对应的冻结记录获取 ledger_id
  const [freezeRows] = await conn.execute(
    `SELECT ledger_id FROM af_manual_balances WHERE user_id = ? AND amount = ? AND note LIKE ? ORDER BY created_at DESC LIMIT 1`,
    [userId, -sntAmount, `%提现申请冻结 #${withdrawalId}%`]
  );
  const freezeArr = freezeRows as any[];
  const refundLedgerId = freezeArr.length > 0 ? freezeArr[0].ledger_id : 52;  // 默认账本52

  await conn.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [refundLedgerId, userId, sntAmount, `提现退回 #${withdrawalId} ${sntAmount} USDT（${adminNote || '管理员拒绝'}）`]
  );

  // 获取退回后的账本余额
  const newBalance = await getUserBalance(userId, refundLedgerId);

  // 记录余额变动（退回）
  await conn.execute(
    `INSERT INTO balance_history (user_id, amount, type, related_id, balance, description)
     VALUES (?, ?, 'refund', ?, ?, ?)`,
    [userId, sntAmount, withdrawalId, newBalance, `提现退回 ${sntAmount} USDT（${adminNote || '管理员拒绝'}）`]
  );

  return {
    success: true,
    message: `提现申请 #${withdrawalId} 已拒绝，${sntAmount} USDT 已退回用户余额`,
  };
}

// 管理员将提现状态改为处理中
export async function adminProcessingSntWithdrawal(
  withdrawalId: number,
  adminNote?: string
): Promise<{ success: boolean; message: string }> {
  await ensureWithdrawalTables();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');

  const [rows] = await conn.execute(
    `SELECT id, status FROM snt_withdrawals WHERE id = ? LIMIT 1`,
    [withdrawalId]
  );
  const arr = rows as any[];
  if (!arr.length) throw new Error('提现申请不存在');
  if (arr[0].status !== 'pending') {
    throw new Error(`提现申请状态为 ${arr[0].status}，无法标记为处理中`);
  }

  await conn.execute(
    `UPDATE snt_withdrawals SET status = 'processing', admin_note = ? WHERE id = ?`,
    [adminNote || '管理员处理中', withdrawalId]
  );

  return {
    success: true,
    message: `提现申请 #${withdrawalId} 已标记为处理中`,
  };
}

// ===== 提现手续费规则管理 =====

/** 确保手续费规则表存在 */
async function ensureFeeRuleTable() {
  const conn = await getDbConnection();
  if (!conn) return;
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS snt_withdrawal_fee_rules (
      id int AUTO_INCREMENT NOT NULL PRIMARY KEY,
      ledger_id int DEFAULT NULL,
      scope enum('global','user','user_and_downlines') DEFAULT 'global' NOT NULL,
      target_user_id int DEFAULT NULL,
      fee_rate decimal(5,4) DEFAULT 0.0000 NOT NULL,
      fee_fixed decimal(20,4) DEFAULT 0.0000 NOT NULL,
      min_fee decimal(20,4) DEFAULT 0.0000 NOT NULL,
      max_fee decimal(20,4) DEFAULT NULL,
      note varchar(255) DEFAULT NULL,
      created_by int DEFAULT NULL,
      created_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
      updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
      INDEX snt_fee_rules_ledger_idx (ledger_id),
      INDEX snt_fee_rules_target_user_idx (target_user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  await conn.execute(`
    INSERT IGNORE INTO snt_withdrawal_fee_rules (id, ledger_id, scope, target_user_id, fee_rate, fee_fixed, min_fee, note)
    VALUES (1, NULL, 'global', NULL, 0.0000, 0.0000, 0.0000, '全局默认手续费（0%）');
  `);
}

function calcFeeFromRule(rule: any, sntAmount: number, ruleDesc: string) {
  const feeRate = parseFloat(rule.fee_rate || '0');
  const feeFixed = parseFloat(rule.fee_fixed || '0');
  const minFee = parseFloat(rule.min_fee || '0');
  const maxFee = rule.max_fee !== null && rule.max_fee !== undefined ? parseFloat(rule.max_fee) : null;
  let fee = sntAmount * feeRate + feeFixed;
  if (fee < minFee) fee = minFee;
  if (maxFee !== null && fee > maxFee) fee = maxFee;
  fee = Math.round(fee * 10000) / 10000;
  return { feeAmount: fee, feeRate, feeFixed, ruleDesc };
}

/** 计算某用户的提现手续费 */
export async function calculateWithdrawFee(
  userId: number,
  sntAmount: number,
  ledgerId: number = 52
): Promise<{ feeAmount: number; feeRate: number; feeFixed: number; ruleDesc: string }> {
  await ensureFeeRuleTable();
  const conn = await getDbConnection();
  if (!conn) return { feeAmount: 0, feeRate: 0, feeFixed: 0, ruleDesc: '无手续费' };

  // 1. 查找直接针对该用户的规则
  const [userRows] = await conn.execute(
    `SELECT * FROM snt_withdrawal_fee_rules WHERE scope = 'user' AND target_user_id = ? AND (ledger_id = ? OR ledger_id IS NULL) ORDER BY ledger_id DESC LIMIT 1`,
    [userId, ledgerId]
  );
  const userRules = userRows as any[];
  if (userRules.length > 0) return calcFeeFromRule(userRules[0], sntAmount, '个人专属规则');

  // 2. 查找该用户的上线是否设置了 user_and_downlines 规则
  const [inviterRows] = await conn.execute(
    `SELECT inviter_id FROM user_invitations WHERE invitee_id = ? LIMIT 1`,
    [userId]
  );
  const inviterArr = inviterRows as any[];
  if (inviterArr.length > 0) {
    const inviterId = inviterArr[0].inviter_id;
    const [inviterRuleRows] = await conn.execute(
      `SELECT * FROM snt_withdrawal_fee_rules WHERE scope = 'user_and_downlines' AND target_user_id = ? AND (ledger_id = ? OR ledger_id IS NULL) ORDER BY ledger_id DESC LIMIT 1`,
      [inviterId, ledgerId]
    );
    const inviterRules = inviterRuleRows as any[];
    if (inviterRules.length > 0) return calcFeeFromRule(inviterRules[0], sntAmount, '团队规则');
  }

  // 3. 全局默认规则
  const [globalRows] = await conn.execute(
    `SELECT * FROM snt_withdrawal_fee_rules WHERE scope = 'global' AND (ledger_id = ? OR ledger_id IS NULL) ORDER BY ledger_id DESC LIMIT 1`,
    [ledgerId]
  );
  const globalRules = globalRows as any[];
  if (globalRules.length > 0) return calcFeeFromRule(globalRules[0], sntAmount, '默认规则');

  return { feeAmount: 0, feeRate: 0, feeFixed: 0, ruleDesc: '无手续费' };
}

/** 获取用户提现手续费预览 */
export async function getWithdrawFeePreview(
  userId: number,
  sntAmount: number,
  ledgerId: number = 52
): Promise<{ feeAmount: number; actualAmount: number; ruleDesc: string }> {
  const { feeAmount, ruleDesc } = await calculateWithdrawFee(userId, sntAmount, ledgerId);
  return { feeAmount, actualAmount: Math.max(0, sntAmount - feeAmount), ruleDesc };
}

/** 获取所有手续费规则（管理员） */
export async function getAllFeeRules(ledgerId?: number) {
  await ensureFeeRuleTable();
  const conn = await getDbConnection();
  if (!conn) return [];
  let query = `
    SELECT r.*, u.username as targetUserName, u.name as targetUserDisplayName
    FROM snt_withdrawal_fee_rules r
    LEFT JOIN users u ON r.target_user_id = u.id
  `;
  const params: any[] = [];
  if (ledgerId !== undefined) {
    query += ` WHERE r.ledger_id = ? OR r.ledger_id IS NULL`;
    params.push(ledgerId);
  }
  query += ` ORDER BY r.scope ASC, r.id ASC`;
  const [rows] = await conn.execute(query, params);
  return rows as any[];
}

/** 创建或更新手续费规则（管理员） */
export async function upsertFeeRule(params: {
  id?: number;
  ledgerId?: number | null;
  scope: 'global' | 'user' | 'user_and_downlines';
  targetUserId?: number | null;
  feeRate: number;
  feeFixed: number;
  minFee: number;
  maxFee?: number | null;
  note?: string;
  createdBy: number;
}): Promise<{ success: boolean; id: number }> {
  await ensureFeeRuleTable();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  if (params.id) {
    await conn.execute(
      `UPDATE snt_withdrawal_fee_rules SET ledger_id=?, scope=?, target_user_id=?, fee_rate=?, fee_fixed=?, min_fee=?, max_fee=?, note=? WHERE id=?`,
      [params.ledgerId ?? null, params.scope, params.targetUserId ?? null, params.feeRate, params.feeFixed, params.minFee, params.maxFee ?? null, params.note ?? null, params.id]
    );
    return { success: true, id: params.id };
  } else {
    const [result] = await conn.execute(
      `INSERT INTO snt_withdrawal_fee_rules (ledger_id, scope, target_user_id, fee_rate, fee_fixed, min_fee, max_fee, note, created_by) VALUES (?,?,?,?,?,?,?,?,?)`,
      [params.ledgerId ?? null, params.scope, params.targetUserId ?? null, params.feeRate, params.feeFixed, params.minFee, params.maxFee ?? null, params.note ?? null, params.createdBy]
    );
    return { success: true, id: (result as any).insertId };
  }
}

/** 删除手续费规则（不能删除 id=1 的全局默认规则） */
export async function deleteFeeRule(id: number): Promise<{ success: boolean }> {
  if (id === 1) throw new Error('不能删除全局默认规则');
  await ensureFeeRuleTable();
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  await conn.execute(`DELETE FROM snt_withdrawal_fee_rules WHERE id = ?`, [id]);
  return { success: true };
}

// ─────────────────────────────────────────────
// CNY 子账户：余额查询 & 调账
// ─────────────────────────────────────────────

/** 获取用户 CNY 余额（users.cny_balance + af_manual_balances 中 [CNY] 标记的记录） */
export async function getUserCnyBalance(userId: number): Promise<number> {
  const conn = await getDbConnection();
  if (!conn) throw new Error('人民币余额暂时无法读取，请重试');
  // 与调账写入共用真实字段；缺字段、无用户或驱动失败不得冒充零。
  const [baseRows] = await conn.execute(
    `SELECT COALESCE(cny_balance, 0) AS baseCny FROM users WHERE id = ?`, [userId]
  ) as any;
  const baseRow = Array.isArray(baseRows) ? baseRows[0] : baseRows;
  if (!baseRow || baseRow.baseCny == null) throw new Error('人民币余额待核对');
  const baseCny = Number(baseRow.baseCny);
  // 查询 af_manual_balances 中 [CNY] 记录
  const [manualRows] = await conn.execute(
    `SELECT COALESCE(SUM(amount), 0) AS manualCny FROM af_manual_balances WHERE user_id = ? AND note LIKE '[CNY]%'`,
    [userId]
  ) as any;
  const manualRow = Array.isArray(manualRows) ? manualRows[0] : manualRows;
  if (!manualRow || manualRow.manualCny == null) throw new Error('人民币余额待核对');
  const manual = Number(manualRow.manualCny);
  if (!Number.isFinite(baseCny) || !Number.isFinite(manual) || !Number.isFinite(baseCny + manual)) throw new Error('人民币余额待核对');
  return baseCny + manual;
}

/** 人民币钱包分层余额：冻结只占用可用额，不改变总余额。 */
export async function getUserCnyBalanceSummary(userId: number): Promise<{ total: number; frozen: number; available: number }> {
  const { getLedger37FundingBalanceSummary } = await import('./ledger37-wallet');
  return await getLedger37FundingBalanceSummary(userId, 'CNY');
}

/** 人民币可用与冻结来源：仅返回真实仍有效的项目冻结台账分组。 */
export async function getUserCnyBalanceBreakdown(userId: number) {
  const { getLedger37FundingBalanceBreakdown } = await import('./ledger37-wallet');
  return await getLedger37FundingBalanceBreakdown(userId, 'CNY');
}

/**
 * 在调用方已有的事务内给人民币钱包入账。
 * 店铺账户提现等 CNY 资金必须走这里，不能复用 USDT 的 addUserBalance。
 * 只写 [CNY] 手工流水，余额口径与 getUserCnyBalance / getWalletFundingBalanceSummary 保持一致。
 */
export async function creditUserCnyBalanceInTransaction(
  userId: number,
  amount: number,
  description: string,
  ledgerId: number,
  transaction: any,
): Promise<number> {
  const normalizedAmount = Number(amount);
  if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
    throw new Error('人民币入账金额必须大于 0');
  }
  if (!Number.isSafeInteger(ledgerId) || ledgerId <= 0) {
    throw new Error('人民币入账账本无效');
  }
  if (!transaction || typeof transaction.execute !== 'function') {
    throw new Error('人民币入账事务不可用');
  }

  // 先锁用户，再读人民币手工流水，避免同一收款人并发入账时丢失余额快照。
  const [userRows] = await transaction.execute(
    `SELECT id, COALESCE(cny_balance, 0) AS cny_balance FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
    [userId]
  );
  const user = (Array.isArray(userRows) ? userRows : [])[0];
  if (!user) throw new Error('收款人钱包账户不存在');

  const [manualRows] = await transaction.execute(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM af_manual_balances
      WHERE user_id = ? AND note LIKE '[CNY]%'`,
    [userId]
  );
  const manualTotal = Number((Array.isArray(manualRows) ? manualRows[0] : null)?.total ?? 0);
  const currentTotal = Number(user.cny_balance || 0) + manualTotal;
  if (!Number.isFinite(currentTotal)) throw new Error('人民币余额异常');

  const newBalance = currentTotal + normalizedAmount;
  const noteText = description.startsWith('[CNY]') ? description : `[CNY]${description}`;
  await transaction.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ledgerId, userId, fundingAmountText(normalizedAmount), noteText]
  );
  return Number(newBalance.toFixed(2));
}

/**
 * 获取用户 CNY 流水记录。
 *
 * 每条记录同时返回 balance_after：新统一账本直接使用写入时的余额快照；早期
 * 手工/担保流水则按第一笔事件正向累计，不从当前余额向过去倒推，保证展示口径可追溯。
 */
export async function getUserCnyHistory(userId: number, limit = 50, offset = 0, flowFilter: 'all' | 'in' | 'out' = 'all', historicalSources: HistoricalPrincipalSource[] = []): Promise<any[]> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("人民币流水暂时无法读取，请重试");
  // 该生产 MySQL 对 server-side prepared statement 的 `LIMIT ?` 兼容性有问题，
  // 会返回 ER_WRONG_ARGUMENTS / mysqld_stmt_execute。先钳制为安全整数后内联，
  // 保持 userId 继续使用参数绑定，避免快照等只读查询整体失败。
  const limitValue = Number(limit);
  const safeLimit = Math.min(100, Math.max(1, Math.floor(Number.isFinite(limitValue) ? limitValue || 50 : 50)));
  const offsetValue = Number(offset);
  const safeOffset = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number.isFinite(offsetValue) ? offsetValue : 0)));
  // 筛选只放在全历史余额回放之后；SQL片段只来自固定枚举，不接受输入拼接。
  const flowCondition = flowFilter === 'in' ? "WHERE e.amount > 0 AND e.source_type <> 'manual_hold'" : flowFilter === 'out' ? "WHERE e.amount < 0 AND e.source_type <> 'manual_hold'" : '';
  // 已核对的来源仅加入最终显示层。所有正文/日期/金额都绑定，不拼接到SQL。
  const sourceBindings: unknown[] = [];
  const sourceUnion = historicalSources.map((source) => {
    sourceBindings.push(source.id, userId, source.amount, `[CNY]历史微信存入 · ${source.sourceTag} · ${source.note}`,
      `${source.businessDate} 00:00:00`, source.linkedWalletEntryId);
    return `UNION ALL SELECT ?, ?, CAST(? AS DECIMAL(36,18)), ?, CAST(? AS DATETIME),
      'historical_principal_source', NULL, NULL, 0, ?`;
  }).join('\n');
  await ensureLedger37WalletInfrastructure();
  const hasManualActions = await hasWalletManualFreezeActions(conn);
  const manualActionUnion = hasManualActions ? `UNION ALL
       SELECT a.id AS event_id, a.user_id,
              CASE WHEN a.direction = 'freeze' THEN -a.amount ELSE a.amount END AS amount,
              CONVERT(CONCAT('[CNY]', CASE WHEN a.direction = 'freeze' THEN '手动冻结' ELSE '手动解冻' END,
                CASE WHEN a.note = '' THEN '' ELSE CONCAT(' · ', a.note) END) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              a.created_at, 'manual_hold' AS source_type,
              NULL AS recorded_balance, 0 AS has_recorded_balance,
              0 AS legacy_delta, CASE WHEN a.direction = 'freeze' THEN a.amount ELSE -a.amount END AS frozen_delta, 23 AS source_order
         FROM ai_wallet_manual_freeze_actions a
        WHERE a.ledger_id = 52 AND a.user_id = ? AND a.source = 'manual' AND a.asset_code = 'CNY'` : '';
  const [rows] = await conn.execute(
    // 全部资金变动按发生时间从早到晚正向累计。担保只占用可用额，绝不从总余额扣除；
    // 旧手工流水和新统一账本可并存，统一账本快照叠加同一时点已累计的旧手工余额。
    `WITH cny_events AS (
       SELECT h.id AS event_id, h.user_id, h.amount,
              CONVERT(COALESCE(h.description, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              h.created_at, 'balance_history' AS source_type,
              h.balance AS recorded_balance, 1 AS has_recorded_balance,
              0 AS legacy_delta, 0 AS frozen_delta, 30 AS source_order
         FROM balance_history h
        WHERE h.user_id = ?
          AND (UPPER(TRIM(h.currency)) = 'CNY'
            OR ((h.currency IS NULL OR TRIM(h.currency) = '')
              AND LTRIM(COALESCE(h.description, '')) LIKE '[CNY]%'))
          AND COALESCE(h.description, '') NOT LIKE '%[迁移自af_manual_balances id=%'
       UNION ALL
       SELECT m.id AS event_id, m.user_id, m.amount,
              CONVERT(COALESCE(m.note, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              m.created_at, 'manual_balance' AS source_type,
              NULL AS recorded_balance, 0 AS has_recorded_balance,
              m.amount AS legacy_delta, 0 AS frozen_delta, 10 AS source_order
         FROM af_manual_balances m
        WHERE m.user_id = ? AND m.note LIKE '[CNY]%'
       UNION ALL
       SELECT h.id AS event_id, h.user_id, -h.amount AS amount,
              CONVERT(CONCAT('[CNY]37号账本担保冻结 · ', h.tag_name) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              h.created_at, 'hold' AS source_type,
              NULL AS recorded_balance, 0 AS has_recorded_balance,
              0 AS legacy_delta, h.amount AS frozen_delta, 20 AS source_order
         FROM ai_wallet_project_holds h
        WHERE h.user_id = ? AND h.ledger_id = 37 AND h.asset_code = 'CNY'
       UNION ALL
       SELECT r.id AS event_id, h.user_id, r.amount AS amount,
              CONVERT(CONCAT('[CNY]37号账本担保解冻 · ', h.tag_name) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              r.created_at, 'hold_release' AS source_type,
              NULL AS recorded_balance, 0 AS has_recorded_balance,
              0 AS legacy_delta, -r.amount AS frozen_delta, 21 AS source_order
         FROM ai_wallet_project_hold_releases r
         JOIN ai_wallet_project_holds h ON h.id = r.hold_id
        WHERE h.user_id = ? AND h.ledger_id = 37 AND h.asset_code = 'CNY'
          AND r.entry_kind = 'release' AND r.status = 'active'
       UNION ALL
       SELECT r.id AS event_id, h.user_id, -r.amount AS amount,
              CONVERT(CONCAT('[CNY]37号账本担保恢复 · ', h.tag_name) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS note,
              r.created_at, 'hold_release_reversal' AS source_type,
              NULL AS recorded_balance, 0 AS has_recorded_balance,
              0 AS legacy_delta, r.amount AS frozen_delta, 22 AS source_order
         FROM ai_wallet_project_hold_releases r
         JOIN ai_wallet_project_holds h ON h.id = r.hold_id
        WHERE h.user_id = ? AND h.ledger_id = 37 AND h.asset_code = 'CNY'
          AND r.entry_kind = 'reversal' AND r.status = 'active'
       ${manualActionUnion}
     ), sequenced_events AS (
       SELECT *,
              SUM(legacy_delta) OVER (
                PARTITION BY user_id
                ORDER BY created_at ASC, source_order ASC, event_id ASC
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
              ) AS legacy_balance_total,
              SUM(frozen_delta) OVER (
                PARTITION BY user_id
                ORDER BY created_at ASC, source_order ASC, event_id ASC
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
              ) AS frozen_after,
              SUM(has_recorded_balance) OVER (
                PARTITION BY user_id
                ORDER BY created_at ASC, source_order ASC, event_id ASC
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
              ) AS snapshot_sequence
         FROM cny_events
     ), state_after_snapshot AS (
       SELECT *,
              SUM(legacy_delta) OVER (
                PARTITION BY user_id, snapshot_sequence
                ORDER BY created_at ASC, source_order ASC, event_id ASC
                ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
              ) AS legacy_delta_since_snapshot
         FROM sequenced_events
     ), snapshot_values AS (
       SELECT user_id, snapshot_sequence, recorded_balance, amount AS snapshot_amount, legacy_balance_total
         FROM state_after_snapshot
        WHERE has_recorded_balance = 1
     ), wallet_display_rows AS (
     SELECT CONCAT(e.source_type, '-', e.event_id) AS id, e.user_id, e.amount, e.note, e.created_at, e.source_type,
            COALESCE(CASE WHEN e.snapshot_sequence = 0
              THEN first_snapshot.recorded_balance - first_snapshot.snapshot_amount
              ELSE current_snapshot.recorded_balance + current_snapshot.legacy_balance_total
            END, 0) + e.legacy_delta_since_snapshot AS balance_after,
            GREATEST(0, COALESCE(CASE WHEN e.snapshot_sequence = 0
              THEN first_snapshot.recorded_balance - first_snapshot.snapshot_amount
              ELSE current_snapshot.recorded_balance + current_snapshot.legacy_balance_total
            END, 0) + e.legacy_delta_since_snapshot - e.frozen_after) AS available_after,
            e.source_order, e.event_id
       FROM state_after_snapshot e
       LEFT JOIN snapshot_values first_snapshot
         ON first_snapshot.user_id = e.user_id AND first_snapshot.snapshot_sequence = 1
       LEFT JOIN snapshot_values current_snapshot
         ON current_snapshot.user_id = e.user_id AND current_snapshot.snapshot_sequence = e.snapshot_sequence
     ), combined_display_rows AS (
       SELECT * FROM wallet_display_rows
       ${sourceUnion}
     )
     SELECT e.id, e.user_id, e.amount, e.note, e.created_at, e.source_type,
            CASE WHEN e.source_type = 'historical_principal_source'
              THEN DATE_FORMAT(e.created_at, '%Y-%m-%d') ELSE NULL END AS business_date,
            e.balance_after, e.available_after, COUNT(*) OVER () AS total_count
       FROM combined_display_rows e
      ${flowCondition}
      ORDER BY e.created_at DESC, e.source_order DESC, e.event_id DESC
      LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [userId, userId, userId, userId, userId, ...(hasManualActions ? [userId] : []), ...sourceBindings]
  ) as any;
  return Array.isArray(rows) ? rows : [];
}

/** 只读来源说明；没有金额写入、冻结或余额回放，不对旧备注猜测日期。 */
export async function getUserCnyHistoricalPrincipalSources(userId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('历史本金来源暂时无法读取');
  const [rows] = await conn.execute(
    `SELECT id, ledger_id, amount, note,
            DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM af_manual_balances
      WHERE user_id = ? AND ledger_id = 37
        AND note LIKE '[CNY]历史手工保证金迁入并冻结%'
        AND LOCATE('[历史微信本金V1:', note) > 0
      ORDER BY id ASC`,
    [userId]
  ) as any;
  return (Array.isArray(rows) ? rows : [])
    .flatMap((row: any) => parseHistoricalPrincipalSources(row))
    .sort((a, b) => b.businessDate.localeCompare(a.businessDate) || a.id.localeCompare(b.id));
}

/** 独立分页契约；旧 getUserCnyHistory 仍返回数组，其他钱包/快照调用无需改动。 */
export async function getUserCnyHistoryPage(userId: number, input: {
  page?: number;
  pageSize?: number;
  filter?: 'all' | 'in' | 'out';
} = {}) {
  const pageValue = Number(input.page ?? 1);
  let page = Math.min(10000, Math.max(1, Math.floor(Number.isFinite(pageValue) ? pageValue : 1)));
  const pageSize = input.pageSize === 20 || input.pageSize === 100 ? input.pageSize : 50;
  const filter = input.filter === 'in' || input.filter === 'out' ? input.filter : 'all';
  const historicalSources = filter === 'out' ? [] : await getUserCnyHistoricalPrincipalSources(userId);
  let items = await getUserCnyHistory(userId, pageSize, (page - 1) * pageSize, filter, historicalSources);
  let total = Math.max(0, Number(items[0]?.total_count ?? 0));
  // 旧页在刷新后越界时，空数组无法携带 COUNT(*)，先取一条获得同口径总数。
  if (items.length === 0 && page > 1) {
    const first = await getUserCnyHistory(userId, 1, 0, filter, historicalSources);
    total = Math.max(0, Number(first[0]?.total_count ?? 0));
  }
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (page > totalPages) {
    page = totalPages;
    items = total > 0 ? await getUserCnyHistory(userId, pageSize, (page - 1) * pageSize, filter, historicalSources) : [];
  }
  return { items, page, pageSize, total, totalPages, hasPrevious: page > 1, hasNext: page < totalPages,
    historicalSourceCount: historicalSources.length };
}

/** 管理员手动调整 CNY 余额（写入 af_manual_balances，note 以 [CNY] 开头） */
export async function adminAdjustCnyBalance(params: {
  userId: number;
  amount: number;       // 正数=入账，负数=出账
  note: string;
  operatorId: number;
}): Promise<{ success: boolean }> {
  fundingAmountText(params.amount);
  if (params.amount < 0) {
    return withGlobalWalletTransaction(params.userId, async transaction => {
      await assertGlobalWalletDebit(transaction, params.userId, 'CNY', -params.amount);
      return writeCnyBalance(params, transaction);
    });
  }
  return writeCnyBalance(params);
}

async function writeCnyBalance(params: {
  userId: number;
  amount: number;
  note: string;
  operatorId: number;
}, transaction?: any): Promise<{ success: boolean }> {
  const conn = transaction ?? await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  // 获取最近一个 ledger_id（复用现有逻辑，CNY 调账也挂在账本下）
  const [ledgerRows] = await conn.execute(
    `SELECT ledger_id FROM af_manual_balances WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    [params.userId]
  ) as any;
  const ledgerId = (Array.isArray(ledgerRows) ? ledgerRows[0]?.ledger_id : null) ?? 37;
  const noteText = `[CNY]${params.note || ''}`;
  await conn.execute(
    `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())`,
    [ledgerId, params.userId, fundingAmountText(params.amount), noteText]
  );
  return { success: true };
}

/** 管理员：获取所有用户的 CNY 余额列表 */
export async function getAllUsersCnyBalance(): Promise<any[]> {
  const conn = await getDbConnection();
  if (!conn) return [];
  const [rows] = await conn.execute(
    `SELECT
       u.id,
       u.name,
       u.username,
       COALESCE(u.cny_balance, 0) + COALESCE(m.manualCny, 0) AS cnyBalance
     FROM users u
     LEFT JOIN (
       SELECT user_id, SUM(amount) AS manualCny
       FROM af_manual_balances
       WHERE note LIKE '[CNY]%'
       GROUP BY user_id
     ) m ON m.user_id = u.id
     ORDER BY cnyBalance DESC`
  ) as any;
  return Array.isArray(rows) ? rows : [];
}

// ── 撤回充值订单 ────────────────────────────────────────────────────────────────
/** 先取得归属用户，再锁用户及原记录；避免撤回与消费、冻结交叉透支。 */
async function withWalletRecordTransaction<T>(
  table: 'recharge_orders' | 'af_manual_balances' | 'balance_history',
  id: number,
  work: (transaction: any, row: any) => Promise<T>,
): Promise<T> {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const [lookup] = await (conn as any).execute(`SELECT user_id FROM ${table} WHERE id = ? LIMIT 1`, [id]);
  const owner = lookup?.[0];
  if (!owner) throw new Error('钱包记录不存在');
  return withGlobalWalletTransaction(Number(owner.user_id), async transaction => {
    const assetColumn = table === 'af_manual_balances'
      ? ", CASE WHEN COALESCE(note, '') LIKE '[CNY]%' THEN 'CNY' WHEN COALESCE(note, '') LIKE '[BALANCE_BASE]%' THEN 'BASE' ELSE 'USDT' END AS funding_asset"
      : '';
    const [rows] = await transaction.execute(`SELECT *${assetColumn} FROM ${table} WHERE id = ? LIMIT 1 FOR UPDATE`, [id]);
    const row = rows?.[0];
    if (!row || Number(row.user_id) !== Number(owner.user_id)) throw new Error('钱包记录已变更，请刷新后重试');
    return work(transaction, row);
  });
}

/**
 * 撤回一笔已完成的充值订单
 * @param mode 'reverse' = 写反向记录（推荐）；'delete' = 直接删除原流水记录
 */
export async function adminRevokeRecharge(
  adminId: number,
  orderId: number,
  mode: 'reverse' | 'delete'
) {
  return withWalletRecordTransaction('recharge_orders', orderId, async (pool, orderRow) => {
  if (orderRow.status !== 'completed') throw new Error('只能撤回已完成的订单');

  const userId = Number(orderRow.user_id);
  const amount = parseFloat(orderRow.actual_amount ?? orderRow.amount ?? '0');
  fundingAmountText(amount);
  if (amount > 0) await assertGlobalWalletDebit(pool, userId, 'USDT', amount);

  if (mode === 'reverse') {
    // 写一条反向退款记录，余额扣回
    const desc = `撤回误操作（关联订单#${orderId}，操作人ID:${adminId}）`;
    await writeUserBalance(userId, -amount, 'refund', orderId, desc, undefined, pool);
  } else {
    // 直接删除 balance_history 中该订单对应的那条充值记录，并扣回余额
    await pool.execute(
      `DELETE FROM balance_history WHERE related_id = ? AND user_id = ? AND type IN ('recharge','refund') ORDER BY id DESC LIMIT 1`,
      [orderId, userId]
    );
    await pool.execute(
      `UPDATE users SET balance = COALESCE(balance, 0) - ? WHERE id = ?`,
      [amount, userId]
    );
  }

  // 把订单状态改回 pending（可重新处理）
  await pool.execute(
    `UPDATE recharge_orders SET status = 'revoked', completed_at = NULL WHERE id = ?`,
    [orderId]
  );

  return { success: true, userId, amount, mode };
  });
}

// ── 管理员撤回统一钱包流水 ─────────────────────────────────────────────────────
/**
 * 撤回一条 af_manual_balances 手动来源流水。
 * @param mode 'reverse' = 写反向记录；'delete' = 直接删除
 */
export async function adminRevokeManualBalance(
  adminId: number,
  manualId: number,
  mode: 'reverse' | 'delete'
) {
  return withWalletRecordTransaction('af_manual_balances', manualId, async (pool, row) => {
  const note = String(row.note ?? '');
  if (note.includes('撤回误操作')) {
    throw new Error('该记录是撤回操作本身，不可再次撤回');
  }
  if (note.includes(INTERNAL_TRANSFER_NOTE_PREFIX)) {
    throw new Error('站内转账不可撤回；请由双方另行发起一笔新的转账处理');
  }

  const ledgerId = Number(row.ledger_id);
  const userId = Number(row.user_id);
  const amount = parseFloat(row.amount ?? '0');
  const currency = row.funding_asset === 'CNY' ? 'CNY' as const : 'USDT' as const;
  fundingAmountText(amount);
  if (amount > 0 && (mode === 'reverse' || row.funding_asset !== 'BASE')) {
    await assertGlobalWalletDebit(pool, userId, currency, amount);
  }

  if (mode === 'reverse') {
    const reverseNote = `${currency === 'CNY' ? '[CNY]' : ''}撤回误操作（关联手动流水#${manualId}，操作人ID:${adminId}）`;
    const [previous] = await pool.execute(
      `SELECT id FROM af_manual_balances WHERE user_id = ? AND note LIKE ? LIMIT 1 FOR UPDATE`,
      [userId, `%关联手动流水#${manualId}，%`],
    );
    if (previous?.length) throw new Error('该流水已撤回，请刷新后查看');
    await pool.execute(
      `INSERT INTO af_manual_balances (ledger_id, user_id, amount, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [ledgerId, userId, fundingAmountText(-amount), reverseNote]
    );
  } else {
    await pool.execute(`DELETE FROM af_manual_balances WHERE id = ? LIMIT 1`, [manualId]);
  }

  return { success: true, ledgerId, userId, amount, currency, mode };
  });
}

/**
 * 撤回一条 balance_history 流水记录。
 * @param mode 'reverse' = 写反向记录；'delete' = 直接删除
 */
export async function adminRevokeBalanceHistory(
  adminId: number,
  historyId: number,
  mode: 'reverse' | 'delete'
) {
  return withWalletRecordTransaction('balance_history', historyId, async (pool, row) => {
  // 已经是撤回记录本身，不允许再撤回撤回
  if (String(row.description ?? '').includes('撤回误操作')) {
    throw new Error('该记录是撤回操作本身，不可再次撤回');
  }

  const userId = Number(row.user_id);
  const amount = parseFloat(row.amount ?? '0');
  const currency = String(row.currency ?? 'USDT');
  if (currency !== 'CNY' && currency !== 'USDT') throw new Error('该币种流水须使用对应数字资产钱包处理');
  fundingAmountText(amount);
  if (amount > 0) await assertGlobalWalletDebit(pool, userId, currency, amount);

  if (mode === 'reverse') {
    const desc = `撤回误操作（关联流水#${historyId}，操作人ID:${adminId}）`;
    if (currency === 'CNY') {
      // CNY 余额写 users.cny_balance
      await pool.execute(
        `UPDATE users SET cny_balance = COALESCE(cny_balance, 0) - ? WHERE id = ?`,
        [amount, userId]
      );
      const [[userRow]] = await pool.execute(
        `SELECT cny_balance FROM users WHERE id = ? LIMIT 1`,
        [userId]
      ) as any[];
      const newBalance = parseFloat(userRow?.cny_balance ?? '0');
      await pool.execute(
        `INSERT INTO balance_history (user_id, amount, type, currency, balance, description) VALUES (?, ?, 'refund', 'CNY', ?, ?)`,
        [userId, -amount, newBalance, desc]
      );
    } else {
      // USDT
      await writeUserBalance(userId, -amount, 'refund', historyId, desc, undefined, pool);
    }
  } else {
    // 直接删除该条流水，并扣回余额
    await pool.execute(`DELETE FROM balance_history WHERE id = ?`, [historyId]);
    if (currency === 'CNY') {
      await pool.execute(
        `UPDATE users SET cny_balance = COALESCE(cny_balance, 0) - ? WHERE id = ?`,
        [amount, userId]
      );
    } else {
      await pool.execute(
        `UPDATE users SET balance = COALESCE(balance, 0) - ? WHERE id = ?`,
        [amount, userId]
      );
    }
  }

  return { success: true, userId, amount, currency, mode };
  });
}

// ── 编辑备注（不涉及金额，只更新 description/note 字段）────────────────────────
export async function adminUpdateNote(
  _adminId: number,
  historyId: number | undefined,
  manualId: number | undefined,
  note: string
) {
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接失败');
  const pool = conn as any;
  const replacement = note.trim();
  if (historyId) {
    const [[row]] = await pool.execute(
      `SELECT id FROM balance_history WHERE id = ? LIMIT 1`,
      [historyId]
    ) as any[];
    if (!row) throw new Error('流水记录不存在');
    await pool.execute(
      `UPDATE balance_history SET description = ? WHERE id = ?`,
      [replacement || null, historyId]
    );
  }
  if (manualId) {
    const [[row]] = await pool.execute(
      `SELECT id FROM af_manual_balances WHERE id = ? LIMIT 1`,
      [manualId]
    ) as any[];
    if (!row) throw new Error('调账记录不存在');
    const [[orig]] = await pool.execute(
      `SELECT note FROM af_manual_balances WHERE id = ? LIMIT 1`,
      [manualId]
    ) as any[];
    const origNote = String(orig?.note ?? '');
    if (origNote.includes(INTERNAL_TRANSFER_NOTE_PREFIX)) {
      throw new Error('站内转账属于不可修改的资金审计记录');
    }
    const tagMatch = origNote.match(/^(\[[^\]]+\])+/);
    const prefix = tagMatch ? tagMatch[0] : '';
    const newNote = `${prefix}${replacement}`.trim();
    await pool.execute(
      `UPDATE af_manual_balances SET note = ? WHERE id = ?`,
      [newNote, manualId]
    );
  }
  return { success: true };
}
