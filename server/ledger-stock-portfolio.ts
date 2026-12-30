import { getDbConnection, getDbTransactionConnection } from "./db";
import { projectLedger37StockReturnDto } from './ledger37-return-dto';
import { fetchIntradayStockQuotes, resolveUsStockExchange, searchManualStocks } from "./price-scanner";
import { isStockLotSaleDateValid, requiresStockTradeOrderCheck } from "../shared/stock-trade-ordering";
import { normalizePortfolioSymbol, portfolioCurrency, portfolioMarket, portfolioQuantityIsEmpty, isCryptoPortfolioSymbol, isValidCryptoPortfolioQuantity, portfolioCashMultiplier } from '../shared/portfolio-instruments';
import { getCryptoPortfolioEffectiveDate, getCryptoPortfolioTradeSettlementDate, CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { guardCryptoPortfolioAllocationWrite } from './crypto-portfolio-allocation-write-guard';
import { assertStockBuySnapshotSafe } from './stock-buy-snapshot-guard';
import { readWithinDisplayBudget } from './read-only-display-budget';
import { fetchCryptoPortfolioQuotes, fetchDirectCryptoPortfolioQuotes, getCachedCryptoPortfolioQuote, searchCryptoPortfolio } from './crypto-portfolio-quotes';
import { VBT_ASSET_CODE, VBT_DEX_SOURCE } from '../shared/crypto-dex-assets';
import { VBT_LIVE_QUOTE_TTL_MS } from './bsc-vbt-quote';
import { readStockTransferClosures, assertStockTransferAllocationMutable, assertStockTransferAllocationMutableForUsers, hasStockLotTransfers } from './stock-participation-transfer';
import type { StockTransferClosure } from '../shared/stock-participation-transfer';
import { aggregateTransferClosuresByParticipation, frozenTransferredParticipationAmounts, groupStockParticipationSegments } from './shared/stock-transfer-portfolio';
import { stockTransferRecipientEntryProof } from './shared/stock-transfer-history';
import { getLiveUsdtCnyQuote } from './usdt-cny-rate';
import { readTagVisible } from "../shared/tag-visibility";
import { isLedger37FullManager } from "../shared/ledger37-permissions";
import { USDT_USD_PARITY_POLICY } from '../shared/usdt-usd-parity-policy';
import { isLedger37LiveHoldingQuoteValid, valueLedger37LiveHoldings, ledger37HoldingWeights,
  ledger37HoldingKey, ledger37HoldingAmount, type Ledger37ValuationPosition } from './shared/ledger37-holding-valuation';
import { buildMemberStockCalendar, isTrustedMemberCalendarClose, memberCalendarSettlementSummary, type MemberCalendarQuote, type MemberCalendarSnapshot } from './shared/stock-member-calendar';
import { fetchOvernightUnifiedCloseQuotes, marketSessionDateFromBeijingTradeTimestamp, type UnifiedCloseQuote } from './stock-unified-close-quotes';
import { getOvernightUsSessionDate, isStockMarketSession, isStockSessionDate } from '../shared/stock-market-session';
import { getUnifiedStockCloseSnapshotDate, getUnifiedStockCloseVersion, isUnifiedStockCloseReady, isUnifiedStockCloseQuoteForDate, type UnifiedStockClosePublicationResult } from '../shared/stock-unified-close-policy';
import { getCryptoPortfolioActivationDate, readCryptoPortfolioCalendar, invalidateCryptoPortfolioDerivedReadCaches } from './crypto-portfolio-settlement';
import { createCryptoDerivedSnapshotStore } from './crypto-portfolio-derived-snapshots';
import { StockPortfolioReadCache } from './stock-portfolio-read-cache';
import { notifyHeavyReadCacheInvalidation } from './heavy-read-cache-bus';
import { mergeCryptoPortfolioCalendarSnapshots } from './shared/crypto-portfolio-calendar-integration';
import { fetchStockUsdCnyAtClose, getLiveStockUsdCnyQuote } from './stock-usd-cny-rate';
import { ensureStockCalendarResultTable, markStockCalendarResultDirty, readStockCalendarResult, rebuildCachedStockCalendarResult } from './stock-calendar-result-cache';
import { readUserTagDownsideOverrides } from './user-tag-downside-overrides';
import type { UserTagDownsideOverride } from '../shared/user-tag-downside-override';
import { stockUserDownsideRules, isStockUserDownsideExemptSelection, stockUserCountedSalePrice,
  stockUserTagOverrideVersion, stockUserTagOverridesFingerprint } from './shared/stock-user-tag-downside';
import { valueStockLotDownside, isStockLotDownsideBaselineQuoteValid, stockLotDownsideBaselineMarketContext, countedStockLotPrice, stockLotDownsideMemberOffset, stockLotDownsideMemberEntryAt, selectStockLotDownsideRule, latestStockLotDownsideRule, createStockLotDownsideVersion, stockLotDownsidePriceAsOf,
  validateStockLotDownsideStartDate, stockLotDownsideEffectiveAt, stockLotDownsideAutoThreshold, resolveStockLotDownsideHistoricalRules, stockLotDownsideHistoricalEntryProof,
  createStockLotUpsideVersion, latestStockLotUpsideRule, validateStockLotUpsideProfitPercent,
  type StockLotDownsideHistoricalQuote, type StockLotDownsideRule, type StockLotUpsideRule } from '../shared/stock-lot-downside';
import { readStockLotDownsideRules as readStoredStockLotDownsideRules, appendStockLotDownsideRule, ensureStockLotDownsideRulesTables, invalidateStockLotDownsideRuleCache, readStockLotDownsideSales, freezeStockLotDownsideSale, readStockLotDownsideMemberEpochs, appendStockLotDownsideMemberEpoch } from './stock-lot-downside-rules';
import { readAllStockLotUpsideRules, readStockLotUpsideRules, appendStockLotUpsideRule, ensureStockLotUpsideRulesTable } from './stock-lot-upside-rules';
import { processStockLotDownsideAutoQuote } from './stock-lot-downside-auto-trigger';
import { isR1StockSaleFxScope, ensureStockSaleFxLocksTable, readStockSaleFxLocks,
  buildStockSaleFxLock, validateStockSaleFxLock, insertStockSaleFxLock, inheritStockSaleFxLock,
  aggregateFrozenStockSaleAmounts, type StockSaleFxQuote, type StockSaleFxLock } from './stock-sale-fx-locks';

import { type R1AiParticipationPortfolio, type R1AiParticipationRow } from '../shared/r1-stock-presentation';
import { R1_STOCK_CATEGORY_ID } from '../shared/r1-stock-presentation';
import type { Ledger37AiProject, Ledger37AiStockPool, StockPoolRow } from '../shared/ledger37-ai-presentation';
import { getLedger37PresentationContext, readLedger37PresentationState, type Ledger37PresentationInput } from './ledger37-ai-presentation';
import { readR1StockPresentationState, assertR1RawReadAllowed, projectR1AiPortfolio, readR1RecordedMargins, r1PnlSummary, type R1StockPresentationInput } from './r1-stock-presentation';
export { getR1StockPresentationContext, setR1StockAiDisplay } from './r1-stock-presentation';

import {
  buildStockObservationHolding,
  summarizeStockObservationHoldings,
  releaseStockParticipationForObservation,
  validateStockObservationQuantity,
  validateStockObservationEntryPrice,
  validateStockObservationStartDate,
  validateStockObservationPauseDate,
  type StockLotObservation,
  type StockObservationHolding,
  type StockObservationQuote,
  type StockObservationValuation,
} from "../shared/stock-observation-portfolio";

export type StockEventType = "buy" | "add" | "reduce" | "sell" | "note";
export type AccountingMode = "manual_balance" | "stock_portfolio";

type Access = {
  categoryId: number;
  ledgerId: number;
  categoryName: string;
  canEdit: boolean;
};

type StoredQuote = {
  symbol: string;
  price: number;
  priceDate: string;
  updatedAt: string;
  source?: 'intraday' | 'close';
  providerSource?: string;
  stale?: boolean;
};

let tablesReady: Promise<void> | null = null;
let quoteHistoryTableReady: Promise<void> | null = null;
let closeRefreshInProgress = false;
let intradayRefreshInProgress = false;

const STOCK_LEDGER_ID = 37;
const EPSILON = 0.00000001;
/** 股票标签统一按买卖双边各千分之一计入交易成本。 */
const STOCK_TRADE_FEE_RATE = 0.001;
const STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION = 'cn-day-us-overnight-1505-v1';

// 成员首页会同时读取标签列表、当前详情和行情。相同用户的并发读取必须合并，
// 否则远程数据库会被同一页的重复请求拖慢。缓存只保留极短时间，所有交易和份额
// 写入完成后立即清空，不能让已保存的成交或分配比例延迟显示。
const MEMBER_STOCK_READ_CACHE_TTL_MS = 20_000;
type ShortLivedReadCacheEntry<T> = { expiresAt: number; pending: boolean; promise: Promise<T> };
const memberPortfolioReadCache = new Map<string, ShortLivedReadCacheEntry<any>>();
const memberOverviewReadCache = new Map<string, ShortLivedReadCacheEntry<any[]>>();
const downsideEvidenceReadCache = new StockPortfolioReadCache<Awaited<ReturnType<typeof loadStockLotDownsideHistoricalEvidence>>>();
const downsideResolvedReadCache = new StockPortfolioReadCache<StockLotDownsideRule[]>();
const revisionAwareCalendarReadCache = new StockPortfolioReadCache<Awaited<ReturnType<typeof calculateStockTagCalendar>>>();
// 私有白名单已算行，避免改变关闭AI时的旧组合返回形状或资金核算口径。
const r1MemberPresentationRows = new WeakMap<object, R1AiParticipationRow[]>();
const r1ObservationPresentationRows = new WeakMap<object, R1AiParticipationRow[]>();

function readShortLivedCache<T>(
  cache: Map<string, ShortLivedReadCacheEntry<T>>,
  key: string,
  loader: () => Promise<T>,
): Promise<T> {
  const cached = cache.get(key);
  if (cached && (cached.pending || cached.expiresAt > Date.now())) return cached.promise;
  // 先登记singleflight再启动loader；慢请求不会因TTL到期而重复加载。
  const promise = Promise.resolve().then(loader);
  const entry: ShortLivedReadCacheEntry<T> = { expiresAt: 0, pending: true, promise };
  cache.set(key, entry);
  void promise.then(() => {
    // 写后clear或同key新请求替换了entry，旧结果不得复活或延长新缓存。
    if (cache.get(key) !== entry) return;
    entry.pending = false;
    entry.expiresAt = Date.now() + MEMBER_STOCK_READ_CACHE_TTL_MS;
  }, () => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return promise;
}

// 标签总盘/成员标签页一次加载约 40 次远程数据库往返，生产服务器与数据库跨地域时
// 单次加载可达 20-30 秒。这里按“账本:标签:查看人”缓存完整只读结果：20 秒内直接复用；
// 180 秒内先返回旧结果并后台刷新一次，避免每次轮询都等待全量计算。任何成交、份额、
// 规则或分配写入都会清空缓存（invalidateMemberStockReadCaches），不会延迟显示已保存数据。
const TAG_PORTFOLIO_FRESH_MS = 20_000;
const TAG_PORTFOLIO_STALE_MS = 180_000;
type TagPortfolioCacheEntry = { value: unknown; loadedAt: number; refreshing: boolean };
const tagPortfolioResultCache = new Map<string, TagPortfolioCacheEntry>();
const inflightTagPortfolio = new Map<string, Promise<unknown>>();
// 最近被查看的标签页及其加载函数：成交/份额写入清空缓存后，后台立即重新计算，
// 用户保存后再次打开仍是即时显示，不需要等一次完整冷启动。
const recentTagPortfolioLoaders = new Map<string, { loader: () => Promise<unknown>; at: number }>();
function rememberTagPortfolioLoader(key: string, loader: () => Promise<unknown>) {
  recentTagPortfolioLoaders.set(key, { loader, at: Date.now() });
  if (recentTagPortfolioLoaders.size > 40) {
    const oldest = Array.from(recentTagPortfolioLoaders.entries()).sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) recentTagPortfolioLoaders.delete(oldest[0]);
  }
}
function warmRecentlyViewedTagPortfolios() {
  const cutoff = Date.now() - 15 * 60_000;
  const recent = Array.from(recentTagPortfolioLoaders.entries()).sort((a, b) => b[1].at - a[1].at);
  recent.forEach(([key], index) => { if (index >= 8) recentTagPortfolioLoaders.delete(key); });
  const jobs = recent.slice(0, 8).filter(([key, entry]) => {
    if (entry.at < cutoff) { recentTagPortfolioLoaders.delete(key); return false; }
    return !key.startsWith('calendar:');
  });
  // 逐个串行重算，避免多个全量计算同时占用单进程事件循环；失败互不影响。
  void jobs.reduce((chain, [key, entry]) => chain.then(() => refreshTagPortfolioResult(key, entry.loader))
    .catch(() => undefined), Promise.resolve());
}
// 不做周期性后台重算：单进程 Node 的重算会占用事件循环，拖慢整站。
// 只在请求时“先返回缓存、后台刷新一次”，以及成交写入后对最近查看过的页面重算一次。
function refreshTagPortfolioResult(key: string, loader: () => Promise<unknown>): Promise<unknown> {
  rememberTagPortfolioLoader(key, loader);
  const existing = inflightTagPortfolio.get(key);
  if (existing) return existing;
  const pending = Promise.resolve().then(loader).then((value) => {
    tagPortfolioResultCache.set(key, { value, loadedAt: Date.now(), refreshing: false });
    return value;
  }, (error) => {
    const entry = tagPortfolioResultCache.get(key);
    if (entry?.refreshing) entry.refreshing = false;
    throw error;
  }).finally(() => { if (inflightTagPortfolio.get(key) === pending) inflightTagPortfolio.delete(key); });
  inflightTagPortfolio.set(key, pending);
  return pending;
}
function readTagPortfolioResult<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const entry = tagPortfolioResultCache.get(key) as TagPortfolioCacheEntry | undefined;
  const age = entry ? Date.now() - entry.loadedAt : Number.POSITIVE_INFINITY;
  if (entry && age < TAG_PORTFOLIO_FRESH_MS) return Promise.resolve(entry.value as T);
  if (entry && age < TAG_PORTFOLIO_STALE_MS) {
    // 先返回旧结果，后台只刷新一次；刷新完成前的轮询不会重复计算。
    if (!entry.refreshing) {
      entry.refreshing = true;
      void refreshTagPortfolioResult(key, loader).catch(() => undefined);
    }
    return Promise.resolve(entry.value as T);
  }
  // 冷启动或已过期：等待完整结果，并发请求共享同一次加载。
  return refreshTagPortfolioResult(key, loader) as Promise<T>;
}

function invalidateMemberStockReadCaches() {
  memberPortfolioReadCache.clear();
  memberOverviewReadCache.clear();
  tagPortfolioResultCache.clear();
  inflightTagPortfolio.clear();
  if (recentTagPortfolioLoaders.size) queueMicrotask(() => { try { warmRecentlyViewedTagPortfolios(); } catch { /* 预热失败不影响写入结果 */ } });
  downsideEvidenceReadCache.clear();
  downsideResolvedReadCache.clear();
  revisionAwareCalendarReadCache.clear();
  invalidateCryptoPortfolioDerivedReadCaches();
  // 重型读在 worker 线程执行时持有各自进程内的缓存，主进程写入后必须同步清空。
  try { notifyHeavyReadCacheInvalidation(); } catch { /* 广播失败不影响写入 */ }
}

/** 仅由重型读 worker 处理主进程下发的失效消息时调用。 */
export function invalidateStockTagReadCachesForWorker(): void {
  memberPortfolioReadCache.clear();
  memberOverviewReadCache.clear();
  tagPortfolioResultCache.clear();
  inflightTagPortfolio.clear();
  downsideEvidenceReadCache.clear();
  downsideResolvedReadCache.clear();
  revisionAwareCalendarReadCache.clear();
  invalidateCryptoPortfolioDerivedReadCaches();
}

/** Only after an automatic rule revision commits; no valuation rebuild or financial write here. */
export function invalidateStockAutoDownsideDerivedCaches(): void {
  invalidateMemberStockReadCaches();
}

function asRows(result: any): any[] {
  if (Array.isArray(result?.[0])) return result[0];
  return Array.isArray(result) ? result : [];
}

function beijingDate(): string {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function normalizeSymbol(value: unknown): string {
  return normalizePortfolioSymbol(value);
}

function stockCurrency(symbol: string): 'CNY' | 'USD' | 'USDT' {
  return portfolioCurrency(symbol);
}

function stockMarket(symbol: string): 'A' | 'US' | 'CRYPTO' {
  return portfolioMarket(symbol);
}

function validateCryptoQuantity(symbol: string, quantity: number, allowZero = false): void {
  if (isCryptoPortfolioSymbol(symbol) && !(allowZero && quantity === 0)
    && (!isValidCryptoPortfolioQuantity(quantity) || Number(quantity.toFixed(8)) !== quantity)) {
    throw new Error('数字币数量最小为0.00000001，最多8位小数');
  }
}

function portfolioQuantityExceeds(symbol: string, excess: number): boolean {
  return isCryptoPortfolioSymbol(symbol) ? Math.round(excess * 1e8) > 0 : excess > EPSILON;
}

function portfolioRemainingQuantity(symbol: string, initial: number, sold: number): number {
  const remaining = Math.max(0, initial - sold);
  return isCryptoPortfolioSymbol(symbol) ? Number(remaining.toFixed(8)) : remaining;
}

/** 无时区的实际时间明确按北京时间解释，不依赖服务器TZ。 */
function parsePortfolioActualTime(value: string | undefined, now: Date): Date {
  if (!value) return new Date(now);
  const raw = value.trim().replace(' ', 'T');
  const date = new Date(/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.test(raw)
    ? `${raw.length === 10 ? `${raw}T00:00:00` : raw}+08:00` : raw);
  if (Number.isNaN(date.getTime())) throw new Error('实际成交时间无效');
  return date;
}

async function readLiveUsdtCnyRate(symbols: string[]): Promise<number | null> {
  if (!symbols.some(isCryptoPortfolioSymbol)) return null;
  try {
    const quote = await getLiveUsdtCnyQuote();
    return quote && !quote.stale && quote.pair === 'USDT/CNY' && Number.isFinite(quote.rate) && quote.rate > 0 ? quote.rate : null;
  } catch { return null; }
}

/** 美股本金和盈亏以USD计价，绝不借用USDT的场外参考汇率。 */
async function readLiveUsdCnyRate(): Promise<number> {
  try {
    const quote = await getLiveStockUsdCnyQuote();
    return quote && !quote.stale && quote.pair === 'USD/CNY' && Number.isFinite(quote.rate) && quote.rate > 0 ? quote.rate : 0;
  } catch { return 0; }
}

function toIso(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

/** FX archive DATETIME values are Beijing wall-clock timestamps. */
function toBeijingWallClockIso(value: unknown): string {
  if (!value) return "";
  const raw = String(value).trim().replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)) return `${raw}+08:00`;
  return toIso(value);
}

function toMysqlBeijingDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new Error('FX quote时间无效');
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
}

function numberValue(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeStoredDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = value instanceof Date ? value : new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw new Error("日期格式无效");
  // mysql2 returns MySQL DATE columns as Date objects.  In production these
  // objects represent midnight in the database/server time zone; slicing the
  // UTC ISO string turns Beijing's 2026-09-28 into 2026-09-27.  All 37 stock
  // settlement dates are business dates in Beijing, so preserve that calendar
  // day explicitly instead of deriving it in UTC.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("日期格式无效");
  return `${year}-${month}-${day}`;
}

/** 独立、只CREATE的报价档案迁移；不补写历史、不改钱包或既有股票数据。 */
export async function ensureLedgerStockQuoteHistoryTable(): Promise<void> {
  if (!quoteHistoryTableReady) {
    quoteHistoryTableReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接不可用，无法初始化股票报价历史");
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_quote_history (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          symbol VARCHAR(64) NOT NULL,
          price DECIMAL(20,8) NOT NULL,
          price_date DATE NOT NULL,
          captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          source ENUM('intraday','close') NOT NULL,
          INDEX idx_ledger_stock_quote_history_asof (ledger_id, category_id, symbol, price_date, captured_at, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
    })().catch((error) => {
      quoteHistoryTableReady = null;
      throw error;
    });
  }
  await quoteHistoryTableReady;
}

/** 仅扩窄列，不缩列、不改已有内容、不回填历史时间。 */
async function widenPortfolioIdentityColumns(conn: any, tables: string[]): Promise<void> {
  const [rows] = await conn.execute(
    `SELECT TABLE_NAME, COLUMN_NAME, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name IN (${tables.map(() => '?').join(',')})
       AND (column_name = 'symbol' OR (table_name = 'ledger_stock_sale_profit_allocations' AND column_name = 'currency'))`, tables);
  for (const row of rows as any[]) {
    const table = String(row.TABLE_NAME || row.table_name);
    const column = String(row.COLUMN_NAME || row.column_name);
    if (!tables.includes(table) || !['symbol', 'currency'].includes(column)) continue;
    const width = column === 'symbol' ? 64 : 4;
    const currentWidth = Number(row.CHARACTER_MAXIMUM_LENGTH ?? row.character_maximum_length);
    if (!Number.isFinite(currentWidth) || currentWidth >= width) continue;
    const nullable = String(row.IS_NULLABLE || row.is_nullable).toUpperCase() === 'YES' ? 'NULL' : 'NOT NULL';
    await conn.execute(`ALTER TABLE ${table} MODIFY COLUMN ${column} VARCHAR(${width}) ${nullable}`);
  }
}

/**
 * This migration is deliberately independent from financing-order stock data.
 * It adds an immutable category mode and dedicated append-only portfolio tables.
 */
export async function ensureLedgerStockPortfolioTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      const conn = await getDbConnection();
      if (!conn) throw new Error("数据库连接不可用，无法初始化股票标签");

      const [modeColumns] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_categories'
           AND column_name = 'accounting_mode'`,
      );
      if ((modeColumns as any[]).length === 0) {
        await (conn as any).execute(
          `ALTER TABLE ledger_categories
           ADD COLUMN accounting_mode ENUM('manual_balance','stock_portfolio')
           NOT NULL DEFAULT 'manual_balance'
           COMMENT '37标签创建时固定的核算方式'`,
        );
      }

      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_events (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          event_type ENUM('buy','add','reduce','sell','note') NOT NULL,
          symbol VARCHAR(64) NULL,
          stock_name VARCHAR(80) NULL,
          quantity DECIMAL(24,8) NULL,
          execution_price DECIMAL(20,8) NULL,
          transaction_fee DECIMAL(24,8) NULL COMMENT '实际成交额按统一费率自动计算的手续费',
          actual_traded_at DATETIME NULL COMMENT '管理员确认的实际成交/接单时间',
          settlement_effective_date DATE NULL COMMENT '数字币登记不倒改固定日结的生效日；旧股票保持NULL',
          server_registered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '服务器登记时间',
          market_reference_price DECIMAL(20,8) NULL COMMENT '登记时服务器查询的参考价',
          market_reference_at DATETIME NULL COMMENT '登记时参考价时间',
          note TEXT NULL,
          created_by INT NOT NULL,
          status ENUM('active','voided') NOT NULL DEFAULT 'active',
          voided_at DATETIME NULL,
          voided_by INT NULL,
          void_reason VARCHAR(300) NULL,
          corrects_event_id BIGINT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_ledger_stock_events_tag (ledger_id, category_id, status, actual_traded_at, id),
          INDEX idx_ledger_stock_events_symbol (category_id, symbol, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 手续费独立留存在不可变成交审计上；历史成交没有该字段时继续按原口径读取。
      const [eventFeeColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_events'
           AND column_name = 'transaction_fee'`,
      );
      if ((eventFeeColumnRows as any[]).length === 0) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_events
           ADD COLUMN transaction_fee DECIMAL(24,8) NULL COMMENT '实际成交额按统一费率自动计算的手续费' AFTER execution_price`,
        );
      }

      const [settlementColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = DATABASE()
         AND table_name = 'ledger_stock_events' AND column_name = 'settlement_effective_date'`);
      if ((settlementColumnRows as any[]).length === 0) {
        await (conn as any).execute(`ALTER TABLE ledger_stock_events ADD COLUMN settlement_effective_date DATE NULL
          COMMENT '数字币登记不倒改固定日结的生效日；旧股票保持NULL' AFTER actual_traded_at`);
      }

      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_lots (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          symbol VARCHAR(64) NOT NULL,
          stock_name VARCHAR(80) NOT NULL,
          opened_event_id BIGINT NOT NULL,
          opened_at DATETIME NOT NULL,
          initial_quantity DECIMAL(24,8) NOT NULL,
          unit_cost DECIMAL(20,8) NOT NULL,
          note TEXT NULL COMMENT '持仓编号的管理员批次备注',
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_lots_opened_event (opened_event_id),
          INDEX idx_ledger_stock_lots_tag_symbol (category_id, symbol, opened_at, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 批次备注独立于不可变的成交审计备注。已有批次读取时会回退到开仓事件的 note，
      // 管理员后续编辑只更新此字段，不会作废或重建任何股票成交记录。
      const [lotNoteColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_lots'
           AND column_name = 'note'`,
      );
      if ((lotNoteColumnRows as any[]).length === 0) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_lots
           ADD COLUMN note TEXT NULL COMMENT '持仓编号的管理员批次备注' AFTER unit_cost`,
        );
      }

      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_event_lot_allocations (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          event_id BIGINT NOT NULL,
          lot_id BIGINT NOT NULL,
          quantity DECIMAL(24,8) NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_event_lot_allocation (event_id, lot_id),
          INDEX idx_ledger_stock_alloc_lot (lot_id),
          INDEX idx_ledger_stock_alloc_event (event_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_price_snapshots (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          symbol VARCHAR(64) NOT NULL,
          price DECIMAL(20,8) NOT NULL,
          price_date DATE NOT NULL,
          captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_price_snapshot (category_id, symbol, price_date),
          INDEX idx_ledger_stock_price_latest (category_id, symbol, price_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 盘中报价与15:05日结报价分表保存：盘中价格只影响当前市值，不能伪造当日历史快照。
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_intraday_quotes (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          symbol VARCHAR(64) NOT NULL,
          price DECIMAL(20,8) NOT NULL,
          price_date DATE NOT NULL,
          captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_intraday_quote (category_id, symbol),
          INDEX idx_ledger_stock_intraday_latest (category_id, price_date, captured_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await ensureLedgerStockQuoteHistoryTable();

      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_daily_snapshots (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          snapshot_date DATE NOT NULL,
          market_value DECIMAL(24,8) NOT NULL,
          cost_value DECIMAL(24,8) NOT NULL,
          floating_pnl DECIMAL(24,8) NOT NULL,
          realized_pnl DECIMAL(24,8) NOT NULL,
          total_pnl DECIMAL(24,8) NOT NULL,
          position_count INT NOT NULL DEFAULT 0,
          captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_daily_snapshot (category_id, snapshot_date),
          INDEX idx_ledger_stock_daily_tag_date (category_id, snapshot_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      // 日结金额统一以人民币报告。混合 CNY/USD 标签需保留结算时使用的汇率，
      // 保证历史日历不会因为未来的实时汇率变化而被重新估值。
      const [dailySnapshotColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_daily_snapshots'
           AND column_name = 'usd_cny_rate'`,
      );
      if ((dailySnapshotColumnRows as any[]).length === 0) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_daily_snapshots
           ADD COLUMN usd_cny_rate DECIMAL(16,8) NULL COMMENT '北京时间15:05快照的USD/CNY折算汇率' AFTER position_count`,
        );
      }
      // 新正规收盘版本与旧15:05快照并存；不改写旧历史金额。唯一键加事务确保crash可重试。
      await (conn as any).execute(`CREATE TABLE IF NOT EXISTS ledger_stock_unified_close_category_publications (
        ledger_id INT NOT NULL, category_id INT NOT NULL, snapshot_date DATE NOT NULL,
        policy_version VARCHAR(80) NOT NULL,
        market_value DECIMAL(24,8) NOT NULL, cost_value DECIMAL(24,8) NOT NULL,
        floating_pnl DECIMAL(24,8) NOT NULL, realized_pnl DECIMAL(24,8) NOT NULL,
        total_pnl DECIMAL(24,8) NOT NULL, position_count INT NOT NULL,
        usd_cny_rate DECIMAL(16,8) NULL, quotes_json JSON NOT NULL,
        captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (ledger_id, category_id, snapshot_date, policy_version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await (conn as any).execute(`CREATE TABLE IF NOT EXISTS ledger_stock_unified_close_prices (
        ledger_id INT NOT NULL, category_id INT NOT NULL, symbol VARCHAR(64) NOT NULL,
        session_date DATE NOT NULL, price DECIMAL(20,8) NOT NULL, currency VARCHAR(8) NOT NULL,
        source VARCHAR(64) NOT NULL, policy_version VARCHAR(64) NOT NULL,
        captured_at DATETIME NOT NULL, evidence_sha256 CHAR(64) NULL,
        PRIMARY KEY (ledger_id, category_id, symbol, session_date, policy_version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      await (conn as any).execute(`CREATE TABLE IF NOT EXISTS ledger_stock_unified_close_fx (
        ledger_id INT NOT NULL, category_id INT NOT NULL, snapshot_date DATE NOT NULL,
        policy_version VARCHAR(80) NOT NULL, usd_cny_rate DECIMAL(16,8) NOT NULL,
        source VARCHAR(64) NOT NULL, quote_as_of DATETIME NOT NULL, locked_at DATETIME NOT NULL,
        evidence_sha256 CHAR(64) NULL, captured_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (ledger_id, category_id, snapshot_date, policy_version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

      // 每位成员对每个全局买入批次的参与股数。它不是标签“初始金额”：
      // 进入后的盈亏只从该次分配的参考价开始计算，买卖资金本身不会被当成盈亏。
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_lot_participations (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          lot_id BIGINT NOT NULL,
          user_id INT NOT NULL,
          allocated_quantity DECIMAL(24,8) NOT NULL,
          remaining_quantity DECIMAL(24,8) NOT NULL,
          entry_price DECIMAL(20,8) NOT NULL,
          assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          assigned_by INT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_lot_participation (lot_id, user_id),
          INDEX idx_ledger_stock_participation_tag_user (category_id, user_id),
          INDEX idx_ledger_stock_participation_lot (lot_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 展示用观察账户单独存储；不约束实际库存、不参与分红/押金/钱包/冻结/卖出。
      // 只在既有显式迁移中建表，观察读写接口本身不会触发 ensure。
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_lot_observations (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          ledger_id INT NOT NULL,
          category_id INT NOT NULL,
          lot_id BIGINT NOT NULL,
          user_id INT NOT NULL,
          enabled TINYINT(1) NOT NULL DEFAULT 0,
          quantity DECIMAL(24,8) NOT NULL DEFAULT 0,
          entry_price DECIMAL(20,8) NOT NULL,
          start_date DATE NOT NULL,
          pause_date DATE NULL COMMENT '仅此股票观察账户暂停日期',
          assigned_by INT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_lot_observation (lot_id, user_id),
          INDEX idx_ledger_stock_observation_tag_user (ledger_id, category_id, user_id),
          INDEX idx_ledger_stock_observation_lot (lot_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 兼容此前已建好的观察表，保留全部已保存观察记录；只补独立暂停日期，不改真实参与。
      const [observationPauseColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_lot_observations'
           AND column_name = 'pause_date'`,
      );
      if ((observationPauseColumnRows as any[]).length === 0) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_lot_observations
           ADD COLUMN pause_date DATE NULL COMMENT '仅此股票观察账户暂停日期' AFTER start_date`,
        );
      }

      // 参与日期属于“成员 × 股票批次”，不能复用标签级初始金额日期。
      // 保留为空的历史记录在读取时回退到该批次实际成交日，避免迁移覆盖旧配置。
      const [participationColumnRows] = await (conn as any).execute(
        `SELECT COLUMN_NAME FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_lot_participations'
           AND column_name IN ('start_date', 'pause_date')`,
      );
      const participationColumns = new Set((participationColumnRows as any[]).map((row: any) => String(row.COLUMN_NAME || row.column_name)));
      if (!participationColumns.has('start_date')) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_lot_participations
           ADD COLUMN start_date DATE NULL COMMENT '成员本股票批次开始参与日期' AFTER entry_price`,
        );
      }
      if (!participationColumns.has('pause_date')) {
        await (conn as any).execute(
          `ALTER TABLE ledger_stock_lot_participations
           ADD COLUMN pause_date DATE NULL COMMENT '成员本股票批次暂停日期' AFTER start_date`,
        );
      }

      // 卖出只追加关闭明细；已卖出的参与股数永远不回到可编辑的分配行。
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_participation_closures (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          participation_id BIGINT NOT NULL,
          sell_event_id BIGINT NOT NULL,
          quantity DECIMAL(24,8) NOT NULL,
          sale_price DECIMAL(20,8) NOT NULL,
          closed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_participation_closure (participation_id, sell_event_id),
          INDEX idx_ledger_stock_participation_closure_event (sell_event_id),
          INDEX idx_ledger_stock_participation_closure_participation (participation_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);

      // 每笔卖出最终利润的分配快照。成员当前持仓可继续调整，但该表保留卖出时管理员确认的比例与金额。
      await (conn as any).execute(`
        CREATE TABLE IF NOT EXISTS ledger_stock_sale_profit_allocations (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          sell_event_id BIGINT NOT NULL,
          recipient_type ENUM('member','account') NOT NULL,
          participation_id BIGINT NULL,
          user_id INT NULL,
          recipient_name VARCHAR(120) NOT NULL,
          allocation_quantity DECIMAL(24,8) NOT NULL,
          share_percent DECIMAL(12,8) NOT NULL,
          distributable_amount DECIMAL(24,8) NOT NULL,
          currency VARCHAR(4) NOT NULL,
          created_by INT NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY uk_ledger_stock_sale_profit_recipient (sell_event_id, recipient_type, participation_id),
          INDEX idx_ledger_stock_sale_profit_event (sell_event_id),
          INDEX idx_ledger_stock_sale_profit_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      // Schema only: existing R1 sales are frozen by an explicitly authorized one-time baseline.
      await ensureStockSaleFxLocksTable(conn);
      await widenPortfolioIdentityColumns(conn, [
        'ledger_stock_events', 'ledger_stock_lots', 'ledger_stock_price_snapshots',
        'ledger_stock_intraday_quotes', 'ledger_stock_quote_history', 'ledger_stock_unified_close_prices',
        'ledger_stock_sale_profit_allocations',
      ]);
    })().catch((error) => {
      tablesReady = null;
      throw error;
    });
  }
  await tablesReady;
}

async function assertStockTagAccess(
  ledgerId: number,
  categoryId: number,
  userId: number,
  systemRole?: string,
  write = false,
  initializeTables = write,
  isViewingAs = false,
): Promise<Access> {
  if (ledgerId !== STOCK_LEDGER_ID) {
    throw new Error("股票持仓标签仅适用于37号账本");
  }
  if (write && isViewingAs) throw new Error("代看模式禁止维护股票持仓");
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");

  const [categoryRows] = await (conn as any).execute(
    `SELECT c.id, c.ledgerId, c.name, c.parentId, c.accounting_mode,
            l.ownerId AS ledger_owner_id, m.userId AS member_user_id, m.role AS member_role, m.initial_balances AS initialBalances
     FROM ledger_categories c
     LEFT JOIN ledger_members m ON m.ledgerId=c.ledgerId AND m.userId=?
     INNER JOIN ledgers l ON l.id=c.ledgerId
     WHERE c.id = ? AND c.ledgerId = ? LIMIT 1`,
    [userId, categoryId, ledgerId],
  );
  const category = (categoryRows as any[])[0];
  if (!category || category.parentId !== null || category.accounting_mode !== "stock_portfolio") {
    throw new Error("该标签不是股票持仓模式");
  }

  const member = category.member_user_id == null ? null
    : { role: category.member_role, initialBalances: category.initialBalances };
  const canEdit = isLedger37FullManager({ ledgerId, userId, ownerId: category.ledger_owner_id, isViewingAs });
  if (!member && !canEdit) throw new Error("您不是此账本的成员");

  // Keep the existing 37 tag visibility policy intact; a hidden tag cannot be accessed by guessing its ID.
  if (member && !canEdit) {
    try {
      const balances = member.initialBalances ? JSON.parse(member.initialBalances) : {};
      if (!readTagVisible(balances, String(category.name))) {
        throw new Error("您无权查看此标签");
      }
    } catch (error) {
      if (error instanceof Error && error.message === "您无权查看此标签") throw error;
    }
  }

  if (write && !canEdit) throw new Error("仅37号账本所有者可以维护股票持仓");
  // 拒绝请求不初始化基础设施或写任何股票/资金数据。
  if (initializeTables) await ensureLedgerStockPortfolioTables();
  return { categoryId, ledgerId, categoryName: String(category.name), canEdit };
}

async function assertStockPresentationReadAccess(input: {
  ledgerId: number; categoryId: number; userId: number; systemRole?: string; isViewingAs?: boolean;
}, _initializeTables = false): Promise<Access> {
  if (input.ledgerId !== STOCK_LEDGER_ID) {
    return assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.isViewingAs ? undefined : input.systemRole, false, false);
  }
  const state = await readR1StockPresentationState(input as R1StockPresentationInput);
  assertR1RawReadAllowed(state.context);
  // 所有读仅SELECT；不存在的基础设施由显式写入/迁移处理，不做lazy DDL。
  return { ledgerId: input.ledgerId, categoryId: input.categoryId, categoryName: state.categoryName, canEdit: state.context.canManage };
}

export async function getStockTagMode(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input);
  return { accountingMode: "stock_portfolio" as const, categoryName: access.categoryName, canEdit: access.canEdit };
}

async function getActiveLots(categoryId: number, symbol?: string) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const params: any[] = [categoryId];
  const symbolCondition = symbol ? " AND l.symbol = ?" : "";
  if (symbol) params.push(symbol);
  const [rows] = await (conn as any).execute(
    `SELECT l.id, l.symbol, l.stock_name, l.opened_event_id, l.opened_at,
            l.initial_quantity, l.unit_cost, opening_event.transaction_fee AS opening_fee,
            COALESCE(l.note, opening_event.note, '') AS note,
            COALESCE(SUM(CASE WHEN e.status = 'active' THEN a.quantity ELSE 0 END), 0) AS allocated_quantity
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     LEFT JOIN ledger_stock_event_lot_allocations a ON a.lot_id = l.id
     LEFT JOIN ledger_stock_events e ON e.id = a.event_id
     WHERE l.category_id = ? AND opening_event.status = 'active'${symbolCondition}
     GROUP BY l.id
     ORDER BY l.opened_at ASC, l.id ASC`,
    params,
  );
  return (rows as any[]).map((row) => ({
    id: Number(row.id),
    symbol: String(row.symbol),
    stockName: String(row.stock_name),
    openedEventId: Number(row.opened_event_id),
    openedAt: isCryptoPortfolioSymbol(row.symbol) ? toBeijingWallClockIso(row.opened_at) : toIso(row.opened_at),
    initialQuantity: numberValue(row.initial_quantity),
    unitCost: numberValue(row.unit_cost),
    openingFee: row.opening_fee === null || row.opening_fee === undefined ? null : numberValue(row.opening_fee),
    note: String(row.note || ""),
    allocatedQuantity: numberValue(row.allocated_quantity),
    remainingQuantity: portfolioRemainingQuantity(String(row.symbol), numberValue(row.initial_quantity), numberValue(row.allocated_quantity)),
  }));
}

/**
 * 已卖出批次从进行中持仓完全分流：只读卖出事件和批次分配，不取实时行情。
 * 旧记录没有手续费时沿用既有已实现盈亏口径；新记录则保留买卖双边手续费。
 */
async function getSoldLots(categoryId: number, lots: Awaited<ReturnType<typeof getActiveLots>>, includePartial = false) {
  // 汇总包含所有已经售出的份额；原订单卡仍仅展示完整卖出的批次。
  const selectedLots = lots.filter((lot) => includePartial ? !portfolioQuantityIsEmpty(lot.symbol, lot.allocatedQuantity) : portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity));
  if (selectedLots.length === 0) return [];
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const lotIds = selectedLots.map((lot) => lot.id);
  const placeholders = lotIds.map(() => '?').join(',');
  const [rows] = await (conn as any).execute(
    `SELECT a.lot_id, a.quantity, e.id AS sell_event_id, e.execution_price, e.quantity AS event_quantity, e.transaction_fee,
            e.actual_traded_at, e.server_registered_at, e.note AS sell_note
     FROM ledger_stock_event_lot_allocations a
     INNER JOIN ledger_stock_events e ON e.id = a.event_id
     WHERE a.lot_id IN (${placeholders})
       AND e.status = 'active' AND ${includePartial ? "e.event_type IN ('reduce','sell')" : "e.event_type = 'sell'"}
     ORDER BY COALESCE(e.actual_traded_at, e.server_registered_at) DESC, e.id DESC`,
    lotIds,
  );
  const usesSaleFxLocks = isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId);
  const locks = usesSaleFxLocks ? await readStockSaleFxLocks(conn, {
    ledgerId: STOCK_LEDGER_ID, categoryId, eventIds: (rows as any[]).map(row => Number(row.sell_event_id)),
  }) : new Map<number, StockSaleFxLock>();
  const rules = await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId);
  const countedSales = rules.length ? await readStockLotDownsideSales(conn, STOCK_LEDGER_ID, categoryId) : [];
  const lotById = new Map(selectedLots.map((lot) => [lot.id, lot]));
  const grouped = new Map<number, any[]>();
  for (const row of rows as any[]) {
    const lotId = Number(row.lot_id);
    const list = grouped.get(lotId) || [];
    list.push(row);
    grouped.set(lotId, list);
  }
  const latestSellEventIds = Array.from(grouped.values())
    .map((saleRows) => includePartial ? 0 : Number(saleRows[0]?.sell_event_id))
    .filter((eventId) => Number.isInteger(eventId) && eventId > 0);
  const memberSharesBySellEvent = new Map<number, Array<{ userId: number; name: string; percentage: number }>>();
  if (latestSellEventIds.length > 0) {
    const sharePlaceholders = latestSellEventIds.map(() => '?').join(',');
    const [shareRows] = await (conn as any).execute(
      `SELECT sell_event_id, user_id, recipient_name, share_percent
       FROM ledger_stock_sale_profit_allocations
       WHERE recipient_type = 'member' AND sell_event_id IN (${sharePlaceholders})
       ORDER BY sell_event_id ASC, id ASC`,
      latestSellEventIds,
    );
    for (const row of shareRows as any[]) {
      const eventId = Number(row.sell_event_id);
      const list = memberSharesBySellEvent.get(eventId) || [];
      list.push({
        userId: Number(row.user_id),
        name: String(row.recipient_name || `用户#${row.user_id}`),
        percentage: numberValue(row.share_percent),
      });
      memberSharesBySellEvent.set(eventId, list);
    }
  }
  return Array.from(grouped.entries()).flatMap(([lotId, saleRows]) => {
    const lot = lotById.get(lotId);
    if (!lot) return [];
    const soldQuantity = saleRows.reduce((total, row) => total + numberValue(row.quantity), 0);
    // 新流程要求整笔卖出。历史减仓记录不伪装成完整的“已卖出”订单卡。
    if (!includePartial && portfolioQuantityExceeds(lot.symbol, lot.initialQuantity - soldQuantity)) return [];
    const sellValue = saleRows.reduce((total, row) => total + numberValue(row.quantity) * numberValue(row.execution_price), 0);
    const sellFee = saleRows.reduce((total, row) => {
      const fee = row.transaction_fee === null || row.transaction_fee === undefined ? 0 : numberValue(row.transaction_fee);
      const eventQuantity = numberValue(row.event_quantity);
      return total + (!portfolioQuantityIsEmpty(lot.symbol, eventQuantity) ? fee * numberValue(row.quantity) / eventQuantity : 0);
    }, 0);
    const buyFee = saleRows.reduce((total, row) => {
      // 与 getRealizedPnl 保持一致：仅新式（已留存卖出手续费）的成交计入双边手续费。
      if (row.transaction_fee === null || row.transaction_fee === undefined) return total;
      const quantity = numberValue(row.quantity);
      const perShareFee = lot.openingFee === null
        ? lot.unitCost * STOCK_TRADE_FEE_RATE
        : lot.openingFee / Math.max(EPSILON, lot.initialQuantity);
      return total + quantity * perShareFee;
    }, 0);
    const latestSale = saleRows[0];
    const costValue = soldQuantity * lot.unitCost;
    const countedPrice = (row: any) => countedDownsideSalePrice(rules, lotId, numberValue(row.execution_price),
      toBeijingWallClockIso(row.actual_traded_at), countedSales.find(s => s.lotId === lotId && s.eventId === Number(row.sell_event_id)));
    const countedSellValue = saleRows.reduce<number | null>((n, row) => {
      const price = countedPrice(row);
      return n === null || price === null ? null : n + numberValue(row.quantity) * price;
    }, 0);
    const frozen = usesSaleFxLocks ? aggregateFrozenStockSaleAmounts(saleRows.map(row => {
      const quantity = numberValue(row.quantity);
      const eventQuantity = numberValue(row.event_quantity);
      const hasFee = row.transaction_fee !== null && row.transaction_fee !== undefined;
      const rowSellFee = hasFee && !portfolioQuantityIsEmpty(lot.symbol, eventQuantity)
        ? numberValue(row.transaction_fee) * quantity / eventQuantity : 0;
      const rowBuyFee = hasFee ? quantity * (lot.openingFee === null
        ? lot.unitCost * STOCK_TRADE_FEE_RATE : lot.openingFee / Math.max(EPSILON, lot.initialQuantity)) : 0;
      const buyValue = quantity * lot.unitCost;
      const sellValue = quantity * numberValue(row.execution_price);
      const eventId = Number(row.sell_event_id);
      return { eventId, currency: stockCurrency(lot.symbol), buyValue, sellValue,
        realizedPnl: sellValue - rowSellFee - buyValue - rowBuyFee, lock: locks.get(eventId) };
    })) : null;
    const countedFrozen = usesSaleFxLocks ? aggregateFrozenStockSaleAmounts(saleRows.map(row => {
      const quantity = numberValue(row.quantity), eventId = Number(row.sell_event_id);
      const sellValue = quantity * (countedPrice(row) ?? NaN);
      const hasFee = row.transaction_fee != null;
      const fee = hasFee ? numberValue(row.transaction_fee) * quantity / numberValue(row.event_quantity)
        + quantity * (lot.openingFee === null ? lot.unitCost * STOCK_TRADE_FEE_RATE : lot.openingFee / lot.initialQuantity) : 0;
      return { eventId, currency: stockCurrency(lot.symbol), buyValue: quantity * lot.unitCost, sellValue,
        realizedPnl: sellValue - quantity * lot.unitCost - fee, lock: locks.get(eventId) };
    })) : null;
    return [{
      lotId,
      symbol: lot.symbol,
      stockName: lot.stockName,
      currency: stockCurrency(lot.symbol),
      openedAt: lot.openedAt,
      initialQuantity: lot.initialQuantity,
      unitCost: lot.unitCost,
      note: lot.note,
      sellEventId: Number(latestSale.sell_event_id),
      soldAt: isCryptoPortfolioSymbol(lot.symbol) ? toBeijingWallClockIso(latestSale.actual_traded_at || latestSale.server_registered_at)
        : toIso(latestSale.actual_traded_at || latestSale.server_registered_at),
      sellNote: String(latestSale.sell_note || ''),
      memberShares: memberSharesBySellEvent.get(Number(latestSale.sell_event_id)) || [],
      soldQuantity: Number(soldQuantity.toFixed(8)),
      sellPrice: !portfolioQuantityIsEmpty(lot.symbol, soldQuantity) ? Number((sellValue / soldQuantity).toFixed(8)) : 0,
      buyValue: Number(costValue.toFixed(8)),
      sellValue: Number(sellValue.toFixed(8)),
      buyFee: Number(buyFee.toFixed(8)),
      sellFee: Number(sellFee.toFixed(8)),
      accountNetProfit: Number((sellValue - sellFee - costValue - buyFee).toFixed(8)),
      countedSellValue, countedRealizedPnl: countedSellValue === null ? null : countedSellValue - sellFee - costValue - buyFee,
      countedAccountNetProfit: countedSellValue === null ? null : countedSellValue - sellFee - costValue - buyFee,
      ...(countedFrozen ? { countedAccountNetProfitCny: countedFrozen.realizedPnlCny, countedRealizedPnlCny: countedFrozen.realizedPnlCny, countedSellValueCny: countedFrozen.sellValueCny } : {}),
      ...(frozen ? {
        buyValueCny: frozen.buyValueCny,
        sellValueCny: frozen.sellValueCny,
        accountNetProfitCny: frozen.realizedPnlCny,
        fxLocked: frozen.fxLocked,
        fxRate: frozen.fxRate,
        fxLockedAt: frozen.fxLockedAt,
      } : {}),
    }];
  }).sort((left, right) => (
    String(right.soldAt).localeCompare(String(left.soldAt)) || right.sellEventId - left.sellEventId
  ));
}

/**
 * 交易所归属是证券主数据，展示时按当前美股基础目录补齐；不会修改任何历史成交记录。
 * 目录暂时没有覆盖的新股明确返回空值，前端不显示交易所标签，不臆测 NYSE/NASDAQ。
 */
async function getUsStockExchangeMap(symbols: string[]): Promise<Record<string, string>> {
  const usSymbols = Array.from(new Set(symbols.filter((symbol) => stockMarket(symbol) === 'US')));
  if (usSymbols.length === 0) return {};
  const conn = await getDbConnection();
  if (!conn) return {};
  try {
    const [rows] = await (conn as any).execute(
      `SELECT ts_code, exchange
       FROM us_stock_basic
       WHERE UPPER(ts_code) IN (${usSymbols.map(() => '?').join(',')})`,
      usSymbols,
    );
    return (rows as any[]).reduce((result, row) => {
      const symbol = String(row?.ts_code || '').trim().toUpperCase();
      const exchange = resolveUsStockExchange(symbol, row?.exchange);
      if (symbol && exchange) result[symbol] = exchange;
      return result;
    }, {} as Record<string, string>);
  } catch {
    return {};
  }
}

async function getLatestQuotes(categoryId: number, symbols: string[], asOfDate?: string): Promise<Record<string, StoredQuote>> {
  symbols = symbols.filter((symbol) => !isCryptoPortfolioSymbol(symbol));
  if (symbols.length === 0) return {};
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const unique = Array.from(new Set(symbols));
  const placeholders = unique.map(() => "?").join(",");
  const [rows] = await (conn as any).execute(
    `SELECT s.symbol, s.price, s.price_date, s.captured_at
     FROM ledger_stock_price_snapshots s
     INNER JOIN (
       SELECT symbol, MAX(price_date) AS max_price_date
       FROM ledger_stock_price_snapshots
       WHERE category_id = ? AND symbol IN (${placeholders})${asOfDate ? ' AND price_date <= ? AND captured_at < DATE_ADD(?, INTERVAL 1 DAY)' : ''}
       GROUP BY symbol
     ) latest ON latest.symbol = s.symbol AND latest.max_price_date = s.price_date
     WHERE s.category_id = ?${asOfDate ? ' AND s.price_date <= ? AND s.captured_at < DATE_ADD(?, INTERVAL 1 DAY)' : ''}`,
    [categoryId, ...unique, ...(asOfDate ? [asOfDate, asOfDate] : []), categoryId, ...(asOfDate ? [asOfDate, asOfDate] : [])],
  );
  const result: Record<string, StoredQuote> = {};
  for (const row of rows as any[]) {
    const price = numberValue(row.price);
    if (price > 0) {
      result[String(row.symbol)] = {
        symbol: String(row.symbol),
        price,
        priceDate: normalizeStoredDate(row.price_date) || "",
        updatedAt: toIso(row.captured_at),
      };
    }
  }
  return result;
}

/** 返回各股票最后一笔盘中报价；美股按纽约交易日而非北京时间判断跨日。 */
async function getLatestIntradayQuotes(categoryId: number, symbols: string[], asOfDate?: string): Promise<Record<string, StoredQuote>> {
  symbols = symbols.filter((symbol) => !isCryptoPortfolioSymbol(symbol));
  if (symbols.length === 0) return {};
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const unique = Array.from(new Set(symbols));
  const placeholders = unique.map(() => "?").join(",");
  const [rows] = await (conn as any).execute(
    `SELECT symbol, price, price_date, captured_at
     FROM ledger_stock_intraday_quotes
     WHERE category_id = ? AND symbol IN (${placeholders})${asOfDate ? ' AND price_date <= ? AND captured_at < DATE_ADD(?, INTERVAL 1 DAY)' : ''}`,
    [categoryId, ...unique, ...(asOfDate ? [asOfDate, asOfDate] : [])],
  );
  const result: Record<string, StoredQuote> = {};
  for (const row of rows as any[]) {
    const price = numberValue(row.price);
    if (price > 0) {
      result[String(row.symbol)] = {
        symbol: String(row.symbol),
        price,
        priceDate: normalizeStoredDate(row.price_date) || "",
        updatedAt: toIso(row.captured_at),
      };
    }
  }
  return result;
}

/** 观察历史读取只SELECT；旧部署未建档案时不隐式DDL，也绝不借用未来价。 */
async function getArchivedQuotesAsOf(categoryId: number, symbols: string[], asOfDate: string): Promise<Record<string, StoredQuote>> {
  if (symbols.length === 0) return {};
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [tableRows] = await (conn as any).execute(
    `SELECT TABLE_NAME FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_quote_history' LIMIT 1`,
  );
  if ((tableRows as any[]).length === 0) return {};
  const unique = Array.from(new Set(symbols));
  const [rows] = await (conn as any).execute(
    `SELECT symbol, price, price_date, captured_at, source FROM (
       SELECT symbol, price, price_date, captured_at, source,
              ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY price_date DESC, captured_at DESC, id DESC) AS quote_rank
       FROM ledger_stock_quote_history
       WHERE ledger_id = ? AND category_id = ? AND symbol IN (${unique.map(() => '?').join(',')})
         AND price > 0 AND price_date <= ? AND captured_at < DATE_ADD(?, INTERVAL 1 DAY)
     ) history WHERE quote_rank = 1`,
    [STOCK_LEDGER_ID, categoryId, ...unique, asOfDate, asOfDate],
  );
  const result: Record<string, StoredQuote> = {};
  for (const row of rows as any[]) {
    const quote: StoredQuote = {
      symbol: String(row.symbol), price: numberValue(row.price),
      priceDate: normalizeStoredDate(row.price_date) || '', updatedAt: toIso(row.captured_at),
      source: row.source === 'close' ? 'close' : 'intraday',
    };
    if (quote.price > 0 && isQuoteAtOrBefore(quote, asOfDate)) result[quote.symbol] = quote;
  }
  return result;
}

function isQuoteAtOrBefore(quote: StoredQuote, asOfDate: string): boolean {
  const cutoff = Date.parse(`${asOfDate}T00:00:00+08:00`) + 86400000;
  return !!quote.priceDate && quote.priceDate <= asOfDate && !!quote.updatedAt
    && Number.isFinite(Date.parse(quote.updatedAt)) && Date.parse(quote.updatedAt) < cutoff;
}

/** 同一交易日内以更晚时间为准，让15:05盘尾价优先替代15:00盘中参考价。 */
function mergeLatestQuoteMaps(...maps: Array<Record<string, StoredQuote>>): Record<string, StoredQuote> {
  const result: Record<string, StoredQuote> = {};
  for (const map of maps) {
    for (const [symbol, quote] of Object.entries(map)) {
      const current = result[symbol];
      if (!current
        || quote.priceDate > current.priceDate
        || (quote.priceDate === current.priceDate && quote.updatedAt >= current.updatedAt)) {
        result[symbol] = quote;
      }
    }
  }
  return result;
}

const liveCryptoQuoteFlights = new Map<string, Promise<StoredQuote | null>>();
const CRYPTO_LIVE_QUOTE_MAX_AGE_MS = 120_000;
// 冷目录最多12秒，Gate/HTX各6秒并留4秒调度余量；不能在主源刚失败时截断备用。
// 仅包住数字币当前批次，仍有总截止时间；失败保留未知，不影响证券原取价链。
const CRYPTO_LIVE_QUOTE_TIMEOUT_MS = 28_000;
// 标签总盘/成员页展示只等待 3 秒实时报价，超时先用已存收盘价；后台请求继续保温，下一次轮询取到新价。
const STOCK_DISPLAY_QUOTE_BUDGET_MS = 3_000;
// R1 展示读取预算只有3秒：共享批次后台保温，缺价立即走 Gate 精确 pair 兜底。
// 直连单请求最多2.2秒、总窗口2.3秒，失败后只再等300毫秒尾部窗口，合计不超过2.6秒。
const CRYPTO_LIVE_DIRECT_TIMEOUT_MS = 2_300;
const CRYPTO_LIVE_FLIGHT_TAIL_MS = 300;
function freshCryptoQuote(symbol: string, quote: any): StoredQuote | null {
  const updatedAt = quote?.updatedAt ? toBeijingWallClockIso(quote.updatedAt) : '';
  const age = Date.now() - Date.parse(updatedAt);
  const providerSource = String(quote?.source ?? '');
  const specialStale = quote?.stale === true;
  const btyMexcFresh = providerSource.startsWith('MEXC BTY/USDT');
  const allowedSource = providerSource === 'Gate.io' || providerSource === 'HTX'
    || providerSource === VBT_DEX_SOURCE || providerSource.startsWith('Hotcoin BTY/USDT')
    || providerSource.startsWith('MEXC BTY/USDT');
  const maxAge = btyMexcFresh ? 360_000 : CRYPTO_LIVE_QUOTE_MAX_AGE_MS;
  if (!isCryptoPortfolioSymbol(symbol) || quote?.symbol !== symbol || quote?.currency !== 'USDT'
    || !Number.isFinite(quote?.price) || quote.price <= 0 || !Number.isFinite(age) || age < -5_000
    || (!specialStale && age > maxAge) || !allowedSource || quote?.cutoffAt) return null;
  return { symbol, price: quote.price, updatedAt, priceDate: quote.priceDate || beijingDate(),
    source: 'intraday', providerSource: quote.source, ...(specialStale ? { stale: true } : {}) };
}

/** 只使用fresh现货quote；请求最多100个在途symbol，超时/缺价都保留未知。
 * directFallback 仅限展示读取：共享批次先登记并后台保温，缺价立即走 Gate 精确 pair 直连；
 * 交易核验和份额基准不启用，仍保持原有的共享批次等待与失败关闭语义。
 */
async function getLiveCryptoQuotes(
  symbols: string[],
  options?: { directFallback?: boolean },
): Promise<Record<string, StoredQuote>> {
  const directFallback = options?.directFallback === true;
  const unique = Array.from(new Set(symbols.filter(isCryptoPortfolioSymbol)));
  const result: Record<string, StoredQuote> = {};
  const missing: string[] = [];
  for (const symbol of unique) {
    const cachedQuote = getCachedCryptoPortfolioQuote(symbol);
    // VBT 的链上缓存只有 30 秒；不能让 120 秒展示窗口把它当成“仍然新鲜”，
    // 否则 37 页面会一直读到旧值，直到超过 120 秒才重新请求 BSC。
    const cachedAt = cachedQuote?.updatedAt ? Date.parse(cachedQuote.updatedAt) : Number.NaN;
    const vbtNeedsRefresh = symbol === `CRYPTO:${VBT_ASSET_CODE}-USDT`
      && (!Number.isFinite(cachedAt) || Date.now() - cachedAt > VBT_LIVE_QUOTE_TTL_MS);
    const cached = vbtNeedsRefresh || cachedQuote?.stale === true
      ? null : freshCryptoQuote(symbol, cachedQuote);
    if (cached) result[symbol] = cached;
    else if (!liveCryptoQuoteFlights.has(symbol) && liveCryptoQuoteFlights.size + missing.length < 100) missing.push(symbol);
  }
  if (missing.length > 0) {
    let timer: ReturnType<typeof setTimeout>;
    const request = Promise.race([
      Promise.resolve().then(() => fetchCryptoPortfolioQuotes(missing, { allowStale: true })),
      new Promise<Record<string, never>>((resolve) => { timer = setTimeout(() => resolve({}), CRYPTO_LIVE_QUOTE_TIMEOUT_MS); }),
    ]).catch(() => ({})).finally(() => clearTimeout(timer));
    for (const symbol of missing) {
      const flight = request.then((quotes) => freshCryptoQuote(symbol, (quotes as Record<string, unknown>)[symbol])).finally(() => {
        if (liveCryptoQuoteFlights.get(symbol) === flight) liveCryptoQuoteFlights.delete(symbol);
      });
      liveCryptoQuoteFlights.set(symbol, flight);
    }
  }
  // 共享批次继续在后台保温，但展示请求不再被任一悬挂的币拖住。
  const pending = new Map<string, Promise<StoredQuote | null>>();
  for (const symbol of unique) {
    const flight = liveCryptoQuoteFlights.get(symbol);
    if (flight) pending.set(symbol, flight);
  }
  const directCandidates = directFallback ? unique.filter((symbol) => !result[symbol]) : [];
  if (directCandidates.length > 0) {
    let timer: ReturnType<typeof setTimeout>;
    const direct = await Promise.race([
      fetchDirectCryptoPortfolioQuotes(directCandidates, { allowStale: true }),
      new Promise<Record<string, never>>((resolve) => {
        timer = setTimeout(() => resolve({}), CRYPTO_LIVE_DIRECT_TIMEOUT_MS);
      }),
    ]).catch(() => ({})).finally(() => clearTimeout(timer));
    for (const symbol of directCandidates) {
      const quote = freshCryptoQuote(symbol, (direct as Record<string, unknown>)[symbol]);
      if (quote) result[symbol] = quote;
    }
  }
  await Promise.all(unique.filter((symbol) => !result[symbol] && pending.has(symbol)).map(async (symbol) => {
    const flight = pending.get(symbol)!;
    if (!directFallback) {
      const quote = await flight;
      if (quote) result[symbol] = quote;
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const quote = await Promise.race([
      flight,
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), CRYPTO_LIVE_FLIGHT_TAIL_MS); }),
    ]).finally(() => clearTimeout(timer));
    if (quote) result[symbol] = quote;
  }));
  return result;
}

function mergeLivePortfolioQuoteMaps(cryptoQuotes: Record<string, StoredQuote>, ...stockMaps: Array<Record<string, StoredQuote>>) {
  const stocks = mergeLatestQuoteMaps(...stockMaps);
  for (const symbol of Object.keys(stocks)) if (isCryptoPortfolioSymbol(symbol)) delete stocks[symbol];
  return { ...stocks, ...cryptoQuotes };
}

async function getLatestReferenceQuotes(categoryId: number, asOfDate?: string): Promise<Record<string, StoredQuote>> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT e.symbol, e.market_reference_price, e.market_reference_at
     FROM ledger_stock_events e
     INNER JOIN (
       SELECT symbol, MAX(id) AS max_id
       FROM ledger_stock_events
       WHERE category_id = ? AND status = 'active' AND symbol IS NOT NULL
         AND market_reference_price IS NOT NULL${asOfDate ? ' AND market_reference_at < DATE_ADD(?, INTERVAL 1 DAY)' : ''}
       GROUP BY symbol
     ) latest ON latest.max_id = e.id
     WHERE e.category_id = ?`,
    [categoryId, ...(asOfDate ? [asOfDate] : []), categoryId],
  );
  const result: Record<string, StoredQuote> = {};
  for (const row of rows as any[]) {
    const price = numberValue(row.market_reference_price);
    if (price > 0 && row.symbol && !isCryptoPortfolioSymbol(row.symbol)) {
      result[String(row.symbol)] = {
        symbol: String(row.symbol),
        price,
        priceDate: toIso(row.market_reference_at).slice(0, 10),
        updatedAt: toIso(row.market_reference_at),
      };
    }
  }
  return result;
}

async function getRealizedPnl(categoryId: number, usdCnyRate: number, usdtCnyRate: number | null = null): Promise<number | null> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT e.id, e.symbol, e.quantity, e.execution_price, e.transaction_fee,
            COALESCE(SUM(a.quantity * l.unit_cost), 0) AS allocated_cost,
            COALESCE(SUM(CASE WHEN e.transaction_fee IS NOT NULL
              THEN a.quantity * COALESCE(opening_event.transaction_fee / NULLIF(l.initial_quantity, 0), l.unit_cost * ?)
              ELSE 0 END), 0) AS allocated_buy_fee
     FROM ledger_stock_events e
     LEFT JOIN ledger_stock_event_lot_allocations a ON a.event_id = e.id
     LEFT JOIN ledger_stock_lots l ON l.id = a.lot_id
     LEFT JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     WHERE e.category_id = ? AND e.status = 'active'
       AND e.event_type IN ('reduce','sell')
     GROUP BY e.id`,
    [STOCK_TRADE_FEE_RATE, categoryId],
  );
  const usesSaleFxLocks = isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId);
  const locks = usesSaleFxLocks ? await readStockSaleFxLocks(conn, {
    ledgerId: STOCK_LEDGER_ID, categoryId, eventIds: (rows as any[]).map(row => Number(row.id)),
  }) : new Map<number, StockSaleFxLock>();
  let total = 0;
  for (const row of rows as any[]) {
    const currency = stockCurrency(String(row.symbol || ''));
    const lock = locks.get(Number(row.id));
    const multiplier = usesSaleFxLocks
      ? validateStockSaleFxLock(lock, { eventId: Number(row.id), currency }) ? lock!.cnyRate : currency === 'CNY' ? 1 : null
      : portfolioCashMultiplier(currency, usdCnyRate, usdtCnyRate);
    if (multiplier === null) return null;
    const proceeds = numberValue(row.quantity) * numberValue(row.execution_price);
    // 仅对新成交写入的手续费纳入净利润，旧历史成交没有 transaction_fee 时保留原有结果。
    const sellFee = row.transaction_fee === null || row.transaction_fee === undefined ? 0 : numberValue(row.transaction_fee);
    total += (proceeds - sellFee - numberValue(row.allocated_cost) - numberValue(row.allocated_buy_fee)) * multiplier;
  }
  return total;
}

async function getEventHistory(categoryId: number, limit = 500) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  // This production MySQL/MariaDB endpoint rejects a bound LIMIT parameter in prepared statements.
  // The value is clamped locally before interpolation, so it remains non-user-injectable.
  const safeLimit = Math.min(Math.max(Math.floor(limit), 1), 1000);
  const [rows] = await (conn as any).execute(
    `SELECT e.*, u.name AS admin_name, u.username AS admin_username,
            corrected.id AS corrected_event_id
     FROM ledger_stock_events e
     LEFT JOIN users u ON u.id = e.created_by
     LEFT JOIN ledger_stock_events corrected ON corrected.corrects_event_id = e.id
     WHERE e.category_id = ?
     ORDER BY COALESCE(e.actual_traded_at, e.server_registered_at) DESC, e.id DESC
     LIMIT ${safeLimit}`,
    [categoryId],
  );
  return (rows as any[]).map((row) => ({
    id: Number(row.id),
    type: row.event_type as StockEventType,
    symbol: row.symbol || null,
    stockName: row.stock_name || null,
    quantity: row.quantity === null ? null : numberValue(row.quantity),
    executionPrice: row.execution_price === null ? null : numberValue(row.execution_price),
    transactionFee: row.transaction_fee === null ? null : numberValue(row.transaction_fee),
    actualTradedAt: isCryptoPortfolioSymbol(row.symbol) ? toBeijingWallClockIso(row.actual_traded_at) : toIso(row.actual_traded_at),
    serverRegisteredAt: isCryptoPortfolioSymbol(row.symbol) ? toBeijingWallClockIso(row.server_registered_at) : toIso(row.server_registered_at),
    settlementEffectiveDate: normalizeStoredDate(row.settlement_effective_date),
    currency: row.symbol ? stockCurrency(String(row.symbol)) : null,
    market: row.symbol ? stockMarket(String(row.symbol)) : null,
    marketReferencePrice: row.market_reference_price === null ? null : numberValue(row.market_reference_price),
    marketReferenceAt: toIso(row.market_reference_at),
    note: row.note || "",
    adminName: row.admin_name || row.admin_username || `管理员#${row.created_by}`,
    status: row.status as "active" | "voided",
    voidedAt: toIso(row.voided_at),
    voidReason: row.void_reason || "",
    correctsEventId: row.corrects_event_id ? Number(row.corrects_event_id) : null,
    correctedEventId: row.corrected_event_id ? Number(row.corrected_event_id) : null,
  }));
}

async function getLatestDailySnapshots(categoryId: number) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT snapshot_date, market_value, cost_value, floating_pnl, realized_pnl, total_pnl, position_count, captured_at
     FROM ledger_stock_daily_snapshots
     WHERE category_id = ?
     ORDER BY snapshot_date DESC
     LIMIT 2`,
    [categoryId],
  );
  return (rows as any[]).map((row) => ({
    snapshotDate: normalizeStoredDate(row.snapshot_date) || "",
    marketValue: numberValue(row.market_value),
    costValue: numberValue(row.cost_value),
    floatingPnl: numberValue(row.floating_pnl),
    realizedPnl: numberValue(row.realized_pnl),
    totalPnl: numberValue(row.total_pnl),
    positionCount: Number(row.position_count || 0),
    capturedAt: toIso(row.captured_at),
  }));
}

type CurrencyPortfolioSummary = {
  currency: 'CNY' | 'USD' | 'USDT';
  costValue: number;
  marketValue: number | null;
  floatingPnl: number | null;
  positionCount: number;
  unpricedPositionCount: number;
};

/** 混合市场的金额只在同币种内汇总，禁止把美元直接与人民币相加。 */
function summarizePositionsByCurrency(positions: Array<{ currency?: string; costValue: number; marketValue: number | null; floatingPnl: number | null }>): CurrencyPortfolioSummary[] {
  return (['CNY', 'USD', 'USDT'] as const).flatMap((currency) => {
    const rows = positions.filter((position) => (position.currency || 'CNY') === currency);
    if (rows.length === 0) return [];
    const unpricedPositionCount = rows.filter((position) => position.marketValue === null).length;
    return [{
      currency,
      costValue: rows.reduce((total, position) => total + position.costValue, 0),
      marketValue: unpricedPositionCount > 0 ? null : rows.reduce((total, position) => total + (position.marketValue ?? 0), 0),
      floatingPnl: unpricedPositionCount > 0 ? null : rows.reduce((total, position) => total + (position.floatingPnl ?? 0), 0),
      positionCount: rows.length,
      unpricedPositionCount,
    }];
  });
}

type CnyPortfolioSummary = {
  costValue: number | null;
  marketValue: number | null;
  floatingPnl: number | null;
  unpricedPositionCount: number;
  fxUnavailable: boolean;
};

/**
 * 37 号账本对用户端统一按人民币展示。保留 currencySummaries 供设置端显示原币种，
 * 但概览、押金参考额和回报必须使用同一 USD/CNY 实时换算口径，不能因混合币种直接置空。
 */
function summarizePositionsInCny(
  positions: Array<{ currency?: string; costValue: number; marketValue: number | null; floatingPnl: number | null }>,
  usdCnyRate: number,
  usdtCnyRate: number | null = null,
): CnyPortfolioSummary {
  let costValue = 0;
  let marketValue = 0;
  let floatingPnl = 0;
  let unpricedPositionCount = 0;
  let fxUnavailable = false;

  for (const position of positions) {
    const currency = String(position.currency || 'CNY').toUpperCase();
    if (position.marketValue === null || position.floatingPnl === null) unpricedPositionCount += 1;
    const multiplier = portfolioCashMultiplier(currency, usdCnyRate, usdtCnyRate);
    if (multiplier === null) {
      fxUnavailable = true;
      continue;
    }
    costValue += position.costValue * multiplier;
    if (position.marketValue === null || position.floatingPnl === null) {
      continue;
    }
    marketValue += position.marketValue * multiplier;
    floatingPnl += position.floatingPnl * multiplier;
  }

  const cannotValue = fxUnavailable || unpricedPositionCount > 0;
  return {
    costValue: fxUnavailable ? null : costValue,
    marketValue: cannotValue ? null : marketValue,
    floatingPnl: cannotValue ? null : floatingPnl,
    unpricedPositionCount,
    fxUnavailable,
  };
}

async function buildPortfolio(categoryId: number, displayReadBudgetMs?: number) {
  const allLots = await getActiveLots(categoryId);
  const ruleConn = await getDbConnection();
  if (!ruleConn) throw new Error('数据库连接不可用');
  const downsideRules = await readStockLotDownsideRules(ruleConn, STOCK_LEDGER_ID, categoryId);
  const upsideRules = await readStockLotUpsideRules(ruleConn, STOCK_LEDGER_ID, categoryId);
  const valuationAt = new Date();
  const activeLots = allLots.filter((lot) => !portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity));
  const symbols = activeLots.map((lot) => lot.symbol);
  // Only the R1 display endpoint opts into this budget. Shared quote requests keep
  // warming fresh caches; existing foreground refetches then pick up late results.
  // Trading/current-market references and immutable historical publications retain
  // their original complete-evidence paths, never this unknown-value fallback.
  const live = <T>(read: Promise<T>, fallback: T): Promise<T> => displayReadBudgetMs === undefined
    ? read : readWithinDisplayBudget(read, fallback, displayReadBudgetMs);
  const [referenceQuotes, storedQuotes, intradayQuotes, usStockExchanges, cryptoQuotes, usdtCnyRate, usdCnyRate] = await Promise.all([
    getLatestReferenceQuotes(categoryId),
    getLatestQuotes(categoryId, symbols),
    getLatestIntradayQuotes(categoryId, symbols),
    live(getUsStockExchangeMap(symbols), {}),
    live(getLiveCryptoQuotes(symbols, { directFallback: true }), {}),
    live(readLiveUsdtCnyRate(allLots.map((lot) => lot.symbol)), null),
    live(readLiveUsdCnyRate(), 0),
  ]);
  const quoteMap = mergeLivePortfolioQuoteMaps(cryptoQuotes, referenceQuotes, storedQuotes, intradayQuotes);
  const positionMap = new Map<string, any>();

  // 已卖尽的批次不再混入同一股票的“当前持仓”列表，更不会占用持仓编号。
  for (const lot of activeLots) {
    const current = positionMap.get(lot.symbol) || {
      symbol: lot.symbol,
      stockName: lot.stockName,
      currency: stockCurrency(lot.symbol),
      market: stockMarket(lot.symbol),
      exchange: stockMarket(lot.symbol) === 'US' ? (usStockExchanges[lot.symbol] || null) : null,
      quantity: 0,
      costValue: 0,
      lots: [],
    };
    current.quantity += lot.remainingQuantity;
    current.costValue += lot.remainingQuantity * lot.unitCost;
    current.lots.push({
      id: lot.id,
      openedEventId: lot.openedEventId,
      initialQuantity: lot.initialQuantity,
      openedAt: lot.openedAt,
      quantity: lot.remainingQuantity,
      unitCost: lot.unitCost,
      note: lot.note,
    });
    positionMap.set(lot.symbol, current);
  }

  const positions = Array.from(positionMap.values()).map((position) => {
    const quote = quoteMap[position.symbol];
    const marketPrice = quote?.price ?? null;
    const marketValue = marketPrice === null ? null : position.quantity * marketPrice;
    const floatingPnl = marketValue === null ? null : marketValue - position.costValue;
    const lots = position.lots.map((lot: any) => ({ ...lot,
      marketPrice, marketValue: marketPrice === null ? null : lot.quantity * marketPrice,
      floatingPnl: marketPrice === null ? null : lot.quantity * (marketPrice - lot.unitCost),
      ...valueStockLotDownside({ lotId: lot.id, quantity: lot.quantity, entryPrice: lot.unitCost,
        rawPrice: marketPrice, rules: downsideRules, upsideRules, asOf: valuationAt }) }));
    const countedMarketValue = marketPrice === null || lots.some((lot: any) => lot.countedMarketValue === null)
      ? null : lots.reduce((n: number, lot: any) => n + lot.countedMarketValue, 0);
    const countedFloatingPnl = countedMarketValue === null ? null : countedMarketValue - position.costValue;
    return {
      ...position,
      lots, countedMarketValue, countedFloatingPnl, countedPnl: countedFloatingPnl,
      quantity: Number(position.quantity.toFixed(8)),
      costValue: Number(position.costValue.toFixed(8)),
      averageCost: !portfolioQuantityIsEmpty(position.symbol, position.quantity) ? position.costValue / position.quantity : 0,
      marketPrice,
      marketValue,
      floatingPnl,
      quoteDate: quote?.priceDate || null,
      quoteUpdatedAt: quote?.updatedAt || null,
      quoteKind: !quote ? null : quote === storedQuotes[position.symbol] ? 'close'
        : quote === referenceQuotes[position.symbol] ? 'reference' : 'live',
      quoteSource: quote?.providerSource || quote?.source || null,
      hasPrice: marketPrice !== null,
    };
  }).filter((position) => !portfolioQuantityIsEmpty(position.symbol, position.quantity));

  const closedLots = allLots
    .filter((lot) => portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity))
    .map((lot) => ({
      symbol: lot.symbol,
      stockName: lot.stockName,
      openedAt: lot.openedAt,
      initialQuantity: lot.initialQuantity,
      unitCost: lot.unitCost,
      currency: stockCurrency(lot.symbol),
      market: stockMarket(lot.symbol),
    }));
  const [soldLots, realizedLots] = await Promise.all([
    getSoldLots(categoryId, allLots),
    getSoldLots(categoryId, allLots, true),
  ]);

  const rawRealizedPnl = await getRealizedPnl(categoryId, usdCnyRate, usdtCnyRate);
  const realizedPnl = realizedLots.reduce<number | null>((n, lot) => {
    const value = isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId) ? lot.countedAccountNetProfitCny
      : lot.countedRealizedPnl === null || portfolioCashMultiplier(lot.currency, usdCnyRate, usdtCnyRate) === null ? null
        : lot.countedRealizedPnl * portfolioCashMultiplier(lot.currency, usdCnyRate, usdtCnyRate)!;
    return n === null || value == null ? null : n + value;
  }, 0);
  const countedPositions = positions.map(position => ({ ...position, marketValue: position.countedMarketValue, floatingPnl: position.countedFloatingPnl }));
  const rawCnySummary = summarizePositionsInCny(positions, usdCnyRate, usdtCnyRate);
  const currencySummaries = summarizePositionsByCurrency(countedPositions);
  const isMixedCurrency = currencySummaries.length > 1;
  const cnySummary = summarizePositionsInCny(countedPositions, usdCnyRate, usdtCnyRate);
  const costValue = cnySummary.costValue;
  const marketValue = cnySummary.marketValue;
  const floatingPnl = cnySummary.floatingPnl;
  const hasUnpricedPositions = cnySummary.unpricedPositionCount > 0 || cnySummary.fxUnavailable;
  const legacyStoredDailySnapshots = await getLatestDailySnapshots(categoryId);
  const countedCalendar = downsideRules.length ? await readRevisionAwareStockCalendar(categoryId) : [];
  const legacyDailySnapshots = downsideRules.length ? countedCalendar.slice().sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate)).slice(0, 2)
    .map(row => ({ ...row, capturedAt: row.fxLockedAt ?? row.quoteAsOf.at(-1)?.capturedAt ?? '' })) : legacyStoredDailySnapshots;
  // Persisted activation survives voiding the last crypto opening; do not switch back to stock history.
  const calendarConnection = ruleConn;
  const cryptoActivationDate = await getCryptoPortfolioActivationDate(categoryId, calendarConnection);
  const dailySnapshots = cryptoActivationDate ? mergeCryptoPortfolioCalendarSnapshots<
    (typeof legacyDailySnapshots)[number], Awaited<ReturnType<typeof readCryptoPortfolioCalendar>>[number] & { capturedAt: string }
  >(legacyDailySnapshots,
    (await readCryptoPortfolioCalendar(categoryId, undefined, new Date(), calendarConnection,
      createCryptoDerivedSnapshotStore(calendarConnection, CRYPTO_PORTFOLIO_POLICY_VERSION))).map(row => ({ ...row, capturedAt: row.fxLockedAt || row.quoteAsOf[row.quoteAsOf.length - 1]?.capturedAt || '' })), cryptoActivationDate).reverse() : legacyDailySnapshots;
  const latestSnapshot = dailySnapshots[0] || null;
  const priorSnapshot = dailySnapshots[1] || null;
  // 当日盈亏必须比较两个盘尾的累计盈亏，不能直接比较总市值：新开仓、加仓或
  // 减仓会改变市值，但新增/收回的本金不是当天的盈亏。例如 R1 在 9 月 29 日
  // 新增约 55.6 万持仓，市值差额不应被误报为 +55 万当日盈利。
  const dailyChange = cryptoActivationDate ? (latestSnapshot && 'dailyPnl' in latestSnapshot ? latestSnapshot.dailyPnl ?? null : null)
    : latestSnapshot?.totalPnl != null && priorSnapshot?.totalPnl != null ? latestSnapshot.totalPnl - priorSnapshot.totalPnl : null;
  const dailyChangePercent = dailyChange !== null && priorSnapshot?.costValue != null && Math.abs(priorSnapshot.costValue) > EPSILON
    ? dailyChange / priorSnapshot.costValue
    : null;

  return {
    positions,
    closedLots,
    soldLots,
    realizedLots,
    rawSummary: { reportingCurrency: 'CNY' as const, ...rawCnySummary, realizedPnl: rawRealizedPnl,
      totalPnl: rawCnySummary.floatingPnl === null || rawRealizedPnl === null ? null : rawCnySummary.floatingPnl + rawRealizedPnl,
      currencySummaries: summarizePositionsByCurrency(positions) },
    summary: {
      // Never display or persist a partial portfolio aggregate as though missing prices were zero.
      reportingCurrency: 'CNY' as const,
      usdCnyRate: usdCnyRate > 0 ? usdCnyRate : null,
      usdtCnyRate,
      marketValue: hasUnpricedPositions ? null : marketValue,
      costValue,
      floatingPnl: hasUnpricedPositions ? null : floatingPnl,
      realizedPnl,
      totalPnl: hasUnpricedPositions || floatingPnl === null || realizedPnl === null ? null : floatingPnl + realizedPnl,
      positionCount: positions.length,
      unpricedPositionCount: cnySummary.unpricedPositionCount,
      currencySummaries,
      isMixedCurrency,
      dailyChange: !cryptoActivationDate && isMixedCurrency ? null : dailyChange,
      dailyChangePercent: !cryptoActivationDate && isMixedCurrency ? null : dailyChangePercent,
      latestSnapshot,
      priorSnapshot,
    },
  };
}

type StockLotDownsideAccessInput = { ledgerId: number; categoryId: number; lotId: number; userId: number; systemRole?: string; isViewingAs?: boolean };
/** Optional historical evidence only. No live quote fetch, DDL or raw UPDATE on a read. */
async function readStockLotDownsideHistoricalEvidence(conn: any, ledgerId: number, categoryId: number, lotId?: number) {
  return downsideEvidenceReadCache.read(conn, `${ledgerId}:${categoryId}:${lotId ?? 'all'}`, '',
    () => loadStockLotDownsideHistoricalEvidence(conn, ledgerId, categoryId, lotId));
}
async function loadStockLotDownsideHistoricalEvidence(conn: any, ledgerId: number, categoryId: number, lotId?: number) {
  const optional = async (sql: string) => {
    try { const [rows] = await conn.execute(sql, [ledgerId, categoryId]); return rows as any[]; }
    catch (e: any) { if (e?.errno === 1146 || e?.code === 'ER_NO_SUCH_TABLE') return []; throw e; }
  };
  const [lotRows] = await conn.execute(`SELECT l.id,l.symbol,l.unit_cost,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id
      AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id AND e.status='active'
    WHERE l.ledger_id=? AND l.category_id=?${lotId === undefined ? '' : ' AND l.id=?'}`,
    lotId === undefined ? [ledgerId, categoryId] : [ledgerId, categoryId, lotId]);
  const lots: Parameters<typeof resolveStockLotDownsideHistoricalRules>[0]['lots'] = lotRows.map((r: any) => ({ lotId: Number(r.id), symbol: String(r.symbol),
    openedAt: toBeijingWallClockIso(r.actual_traded_at), unitCost: calendarSourceNumber(r.unit_cost) }));
  const symbols = Array.from(new Set(lots.map((lot) => lot.symbol)));
  if (lotId !== undefined && symbols.length === 0) return { lots, quotes: [] };
  const symbolFilter = lotId === undefined ? '' : ` AND symbol IN (${symbols.map(() => '?').join(',')})`;
  const symbolParams = lotId === undefined ? [] : symbols;
  const optionalForSymbols = async (sql: string) => {
    try {
      const [rows] = await conn.execute(sql, [ledgerId, categoryId, ...symbolParams]);
      return rows as any[];
    } catch (e: any) { if (e?.errno === 1146 || e?.code === 'ER_NO_SUCH_TABLE') return []; throw e; }
  };
  const needsCryptoPayload = lotId === undefined || symbols.some(isCryptoPortfolioSymbol);
  const [closeRows, legacyRows, payloadRows] = await Promise.all([
    optionalForSymbols(`SELECT symbol,price,source,DATE_FORMAT(session_date,'%Y-%m-%d') AS price_date,
      DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
      FROM ledger_stock_unified_close_prices WHERE ledger_id=? AND category_id=?${symbolFilter}`),
    optionalForSymbols(`SELECT symbol,price,DATE_FORMAT(price_date,'%Y-%m-%d') AS price_date,
      DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
      FROM ledger_stock_price_snapshots WHERE ledger_id=? AND category_id=?${symbolFilter}`),
    needsCryptoPayload
      ? optional(`SELECT payload FROM ledger_crypto_portfolio_daily_snapshots WHERE ledger_id=? AND category_id=?`)
      : Promise.resolve([]),
  ]);
  const quotes: StockLotDownsideHistoricalQuote[] = [...closeRows, ...legacyRows.map(r => ({ ...r, source: 'price_snapshot' }))]
    .map(r => ({ symbol: String(r.symbol), price: calendarSourceNumber(r.price), priceDate: String(r.price_date),
      quoteAsOf: toBeijingWallClockIso(r.captured_at), verified: isTrustedMemberCalendarClose({ symbol: String(r.symbol),
        price: calendarSourceNumber(r.price), priceDate: String(r.price_date), capturedAt: toBeijingWallClockIso(r.captured_at), source: String(r.source) }) }));
  if (payloadRows.length) {
    const { isCryptoCalendarCloseQuote } = await import('./shared/crypto-portfolio-calendar');
    for (const row of payloadRows) {
      const p = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
      if (p?.ledgerId !== ledgerId || p?.categoryId !== categoryId || !Array.isArray(p.quotes)) continue;
      for (const q of p.quotes) quotes.push({ symbol: q.symbol, price: q.price, priceDate: q.priceDate,
        quoteAsOf: q.updatedAt, verified: isCryptoCalendarCloseQuote(q, q.priceDate) });
    }
  }
  return { lots, quotes };
}
const historicalDownsideEvidence = new WeakMap<StockLotDownsideRule[], Awaited<ReturnType<typeof readStockLotDownsideHistoricalEvidence>>>();
/** All stock valuation callers resolve pending/date baselines from immutable history, not the save-time live price. */
async function readStockLotDownsideRules(conn: any, ledgerId: number, categoryId: number, fresh = false, lotId?: number): Promise<StockLotDownsideRule[]> {
  const rules = await readStoredStockLotDownsideRules(conn, ledgerId, categoryId, fresh, lotId);
  if (!rules.some(r => r.startDate)) return rules;
  const load = async () => {
    const evidence = fresh ? await loadStockLotDownsideHistoricalEvidence(conn, ledgerId, categoryId, lotId)
      : await readStockLotDownsideHistoricalEvidence(conn, ledgerId, categoryId, lotId);
    const resolved = resolveStockLotDownsideHistoricalRules({ rules, ...evidence, now: new Date() });
    historicalDownsideEvidence.set(resolved, evidence);
    return resolved;
  };
  // Save/trade validation must retain fresh evidence; presentation reads share immutable reconstruction.
  return fresh ? load() : downsideResolvedReadCache.read(conn, `${ledgerId}:${categoryId}:${lotId ?? 'all'}`,
    `${beijingDate()}:${JSON.stringify(rules)}`, load);
}
/** New revisions use actual execution price/time. Frozen counted evidence remains an audit only. */
function countedDownsideSalePrice(rules: StockLotDownsideRule[], lotId: number, rawPrice: number, actualAt: string, saved?: { countedPrice: number; effectiveAt: string }) {
  return stockUserCountedSalePrice(rules, lotId, rawPrice, actualAt, saved);
}
/** Owner-input rules use the recorded participation price; older rules still require quote/epoch proof. */
function resolvedDownsideMemberOffset(input: Parameters<typeof stockLotDownsideMemberOffset>[0] & { symbol?: string; transferEntryAt?: string }) {
  if (isStockUserDownsideExemptSelection(input.rules)) return 0;
  if (input.transferEntryAt) return stockLotDownsideMemberOffset({ ...input, entryQuoteAsOf: input.transferEntryAt });
  const evidence = historicalDownsideEvidence.get(input.rules as StockLotDownsideRule[]);
  const entryAt = input.startDate ? stockLotDownsideMemberEntryAt(input.assignedAt, input.startDate) : input.assignedAt;
  if (selectStockLotDownsideRule(input.rules, input.lotId, entryAt)?.baselineSource === 'owner_threshold') {
    return stockLotDownsideMemberOffset(input);
  }
  const lot = evidence?.lots.find((l: any) => l.lotId === input.lotId);
  const proof = input.symbol && evidence ? stockLotDownsideHistoricalEntryProof(input.symbol, entryAt, evidence.quotes, new Date()) : null;
  const isOpening = lot && Date.parse(lot.openedAt) === Date.parse(entryAt);
  return stockLotDownsideMemberOffset({ ...input, entryRawPrice: isOpening ? lot.unitCost : proof?.price,
    entryQuoteAsOf: isOpening ? lot.openedAt : proof?.quoteAsOf });
}
/** Fresh immutable reconstruction for configured tags; never reuse a stale fixed-total cache. */
// R1 日历完整重建一次可达 2 分钟以上（跨地域数据库往返），原先 15 秒后每个请求都会重新
// 同步重建。这里按标签缓存完整结果：3 分钟内直接复用或先返回旧结果再后台刷新；
// 成交后重建、启动/15:05 预热都会回填这份缓存。
const stockCalendarCacheKey = (categoryId: number) => `calendar:${STOCK_LEDGER_ID}:${categoryId}`;
function storeStockCalendarCache(categoryId: number, value: unknown) {
  tagPortfolioResultCache.set(stockCalendarCacheKey(categoryId), { value, loadedAt: Date.now(), refreshing: false });
}
function readRevisionAwareStockCalendar(categoryId: number) {
  const key = stockCalendarCacheKey(categoryId);
  const load = () => readRevisionAwareStockCalendarUncached(categoryId);
  if (!tagPortfolioResultCache.has(key)) {
    // 进程刚启动或刚有成交写入：先返回数据库里上次保存的日历（如果有），
    // 后台完整重建完成后下一次读取自动切换为新结果，避免请求等待数分钟。
    const refresh = refreshTagPortfolioResult(key, load);
    refresh.catch(() => undefined);
    return readStockCalendarResult(categoryId).then(saved => (Array.isArray(saved) && saved.length ? saved : refresh), () => refresh);
  }
  return readTagPortfolioResult(key, load);
}
async function readRevisionAwareStockCalendarUncached(categoryId: number) {
  const conn = await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  const rules = await readStoredStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId);
  if (!rules.some(r => r.startDate)) return readStockCalendarResult(categoryId);
  const now = new Date(), date = beijingDate();
  return revisionAwareCalendarReadCache.read(conn, String(categoryId),
    `${date}:${isUnifiedStockCloseReady(date, now)}:${JSON.stringify(rules)}`,
    () => calculateStockTagCalendar({ ledgerId: STOCK_LEDGER_ID, categoryId }, now, conn));
}
/** Owner-only rule configuration. Read never performs lazy table creation. */
export async function getStockLotDownsideRule(input: StockLotDownsideAccessInput): Promise<StockLotDownsideRule | null> {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, false, input.isViewingAs);
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error('持仓编号无效');
  const lots = await getActiveLots(input.categoryId);
  if (!lots.some(lot => lot.id === input.lotId)) throw new Error('持仓编号不存在或已作废');
  const conn = await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  return latestStockLotDownsideRule(await readStockLotDownsideRules(conn, input.ledgerId, input.categoryId), input.lotId);
}
export async function setStockLotDownsideRule(input: StockLotDownsideAccessInput & {
  enabled: boolean; thresholdPrice?: number; downsidePercent?: number; expectedVersion: number; startDate?: string;
  activationMode?: 'manual' | 'auto_drop'; autoDropPercent?: number;
}): Promise<StockLotDownsideRule> {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, false, input.isViewingAs);
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error('持仓编号无效');
  const automatic = input.activationMode === 'auto_drop';
  if (input.activationMode !== undefined && !['manual', 'auto_drop'].includes(input.activationMode)) throw new Error('强平启用方式无效');
  if (automatic) {
    if (process.env.PREVIEW_READONLY === 'true' || process.env.FAST_PREVIEW === 'true' || process.env.DEV_BYPASS_AUTH === 'true') throw new Error('预览模式禁止保存自动强平预设');
    if (input.autoDropPercent === undefined || input.thresholdPrice !== undefined || input.downsidePercent !== undefined || input.startDate !== undefined) {
      throw new Error('自动模式只需填写下跌触发百分比，门槛和生效时间由服务器确定');
    }
  } else {
    if (input.autoDropPercent !== undefined || input.startDate === undefined) throw new Error('手动模式需填写有效启用日期');
    validateStockLotDownsideStartDate(input.startDate);
  }
  const lots = await getActiveLots(input.categoryId), lot = lots.find(l => l.id === input.lotId);
  if (!lot || portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity)) throw new Error('已平仓或不存在的持仓不能设置欠保证金');
  const conn = await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  const createdAt = new Date().toISOString(), effectiveAt = automatic ? createdAt : stockLotDownsideEffectiveAt(input.startDate!);
  const existing = await readStoredStockLotDownsideRules(conn, input.ledgerId, input.categoryId, true);
  const previous = latestStockLotDownsideRule(existing, input.lotId);
  // A manually configured threshold is rule evidence, not a historical market quote.
  // Read only the actual opening to retain the holding/date and concurrent-edit guards.
  const [openingEvidenceRows] = await conn.execute(`SELECT l.id,l.symbol,l.unit_cost,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id
      AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id AND e.status='active'
    WHERE l.ledger_id=? AND l.category_id=? AND l.id=?`, [input.ledgerId, input.categoryId, input.lotId]);
  const openingRow = (openingEvidenceRows as any[])[0];
  const openingEvidence = openingRow ? { symbol: String(openingRow.symbol),
    unitCost: calendarSourceNumber(openingRow.unit_cost), openedAt: toBeijingWallClockIso(openingRow.actual_traded_at) } : null;
  if (!openingEvidence || openingEvidence.symbol !== lot.symbol || openingEvidence.unitCost !== lot.unitCost
    || !Number.isFinite(Date.parse(openingEvidence.openedAt))) {
    throw new Error('开仓或持仓资料已变化，请刷新后重新设置欠保证金');
  }
  const settings = { ...input, currency: stockCurrency(lot.symbol), currentRawPrice: NaN,
    effectiveAt, createdAt, baselineStatus: 'ready' as const,
    baselineSource: 'owner_threshold' as const, holdingStartAt: openingEvidence.openedAt, beforeStartRule: null,
    ...(automatic ? { activationMode: 'auto_drop' as const, autoEntryPrice: lot.unitCost,
      autoDropPercent: input.autoDropPercent!, thresholdPrice: stockLotDownsideAutoThreshold(lot.unitCost, input.autoDropPercent!),
      downsidePercent: 0, armedAt: createdAt } : {}) };
  createStockLotDownsideVersion(settings, previous); // Validate/CAS before any DDL.
  await ensureStockLotDownsideRulesTables(conn);
  await ensureStockCalendarResultTable();
  const tx: any = await getDbTransactionConnection(); if (!tx) throw new Error('数据库事务连接不可用');
  try {
    await tx.beginTransaction();
    // Serialize with sale/quantity writes and recheck actual owner; cached UI capability is never authorization.
    const [locked] = await tx.execute(`SELECT l.id, l.symbol, l.initial_quantity, l.unit_cost, l.opened_event_id, l.opened_at,
      ledger.ownerId AS ledger_owner_id FROM ledger_stock_lots l
      INNER JOIN ledgers ledger ON ledger.id=l.ledger_id WHERE l.id=? AND l.ledger_id=? AND l.category_id=? FOR UPDATE`,
    [input.lotId, input.ledgerId, input.categoryId]);
    if (!locked[0] || Number(locked[0].ledger_owner_id) !== input.userId) throw new Error('仅37号账本所有者可以维护欠保证金');
    const currentLot = locked[0], currentSymbol = String(currentLot.symbol), currentQuantity = Number(currentLot.initial_quantity);
    // Lot first, then its opening event: match the buy edit/cancel lock order and read committed current state.
    const [openingRows] = await tx.execute(`SELECT id, ledger_id, category_id, event_type, status, symbol, quantity, execution_price,
      actual_traded_at, DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at_wall
      FROM ledger_stock_events WHERE id=? AND ledger_id=? AND category_id=? LIMIT 1 FOR UPDATE`,
    [Number(currentLot.opened_event_id), input.ledgerId, input.categoryId]);
    const opening = openingRows[0];
    if (!opening || Number(opening.id) !== Number(currentLot.opened_event_id)
      || Number(opening.ledger_id) !== input.ledgerId || Number(opening.category_id) !== input.categoryId
      || opening.status !== 'active' || !['buy', 'add'].includes(opening.event_type) || String(opening.symbol) !== currentSymbol) {
      throw new Error('开仓或持仓资料已变化，请刷新后重新设置欠保证金');
    }
    const [sold] = await tx.execute(`SELECT COALESCE(SUM(a.quantity),0) AS quantity FROM ledger_stock_event_lot_allocations a
      INNER JOIN ledger_stock_events e ON e.id=a.event_id AND e.status='active'
      WHERE a.lot_id=? AND e.ledger_id=? AND e.category_id=?`, [input.lotId, input.ledgerId, input.categoryId]);
    if (portfolioQuantityIsEmpty(currentSymbol, currentQuantity - Number(sold[0]?.quantity ?? 0))) {
      throw new Error('已平仓持仓不能设置欠保证金，请刷新后重试');
    }
    const currentOpenedAt = isCryptoPortfolioSymbol(currentSymbol) ? toBeijingWallClockIso(currentLot.opened_at) : toIso(currentLot.opened_at);
    const currentTradedAt = isCryptoPortfolioSymbol(currentSymbol) ? toBeijingWallClockIso(opening.actual_traded_at) : toIso(opening.actual_traded_at);
    // The manual rule must still refer to the same real, active opening/holding.
    if (currentSymbol !== lot.symbol || currentQuantity !== lot.initialQuantity || Number(currentLot.unit_cost) !== lot.unitCost
      || Number(currentLot.opened_event_id) !== lot.openedEventId || Date.parse(currentOpenedAt) !== Date.parse(lot.openedAt)
      || Number(opening.quantity) !== currentQuantity || Number(opening.execution_price) !== Number(currentLot.unit_cost)
      || Date.parse(currentTradedAt) !== Date.parse(lot.openedAt)
      || openingEvidence.symbol !== currentSymbol || openingEvidence.unitCost !== Number(currentLot.unit_cost)
      || Date.parse(toBeijingWallClockIso(opening.actual_traded_at_wall)) !== Date.parse(openingEvidence.openedAt)) {
      throw new Error('开仓或持仓资料已变化，请刷新后重新设置欠保证金');
    }
    const savedAt = new Date().toISOString();
    const rule = await appendStockLotDownsideRule(tx, { ...settings, createdAt: savedAt,
      ...(automatic ? { armedAt: savedAt, effectiveAt: savedAt } : {}) });
    await markStockCalendarResultDirty(tx, input.categoryId);
    await tx.commit();
    invalidateStockLotDownsideRuleCache(conn, input.ledgerId, input.categoryId);
    invalidateStockLotDownsideRuleCache(tx, input.ledgerId, input.categoryId);
    invalidateMemberStockReadCaches();
    // Keep the dirty generation for the existing scheduler. A rule-save response must not
    // race frontend refetches with another full CPU reconstruction on the same Node event loop.
    return rule;
  } catch (error) { await tx.rollback(); throw error; }
  finally { if (typeof tx.release === 'function') tx.release(); }
}

/** Owner-only take-profit configuration. Read never performs lazy table creation. */
export async function getStockLotUpsideRule(input: StockLotDownsideAccessInput): Promise<StockLotUpsideRule | null> {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, false, input.isViewingAs);
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error('持仓编号无效');
  const lots = await getActiveLots(input.categoryId);
  if (!lots.some(lot => lot.id === input.lotId)) throw new Error('持仓编号不存在或已作废');
  const conn = await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  return latestStockLotUpsideRule(await readStockLotUpsideRules(conn, input.ledgerId, input.categoryId), input.lotId);
}
/** Independent append-only take-profit revision; does not create or modify a downside rule. */
export async function setStockLotUpsideRule(input: StockLotDownsideAccessInput & {
  enabled: boolean; profitPercent: number; expectedVersion: number; startDate: string;
}): Promise<StockLotUpsideRule> {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, false, input.isViewingAs);
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error('持仓编号无效');
  validateStockLotDownsideStartDate(input.startDate);
  validateStockLotUpsideProfitPercent(input.profitPercent);
  const lots = await getActiveLots(input.categoryId), lot = lots.find(l => l.id === input.lotId);
  if (!lot || portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity)) throw new Error('已平仓或不存在的持仓不能设置止盈');
  const conn = await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  const createdAt = new Date().toISOString();
  const existing = await readStockLotUpsideRules(conn, input.ledgerId, input.categoryId);
  const previous = latestStockLotUpsideRule(existing, input.lotId);
  const [openingEvidenceRows] = await conn.execute(`SELECT l.id,l.symbol,l.unit_cost,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id
      AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id AND e.status='active'
    WHERE l.ledger_id=? AND l.category_id=? AND l.id=?`, [input.ledgerId, input.categoryId, input.lotId]);
  const openingRow = (openingEvidenceRows as any[])[0];
  const openingEvidence = openingRow ? { symbol: String(openingRow.symbol),
    unitCost: calendarSourceNumber(openingRow.unit_cost), openedAt: toBeijingWallClockIso(openingRow.actual_traded_at) } : null;
  if (!openingEvidence || openingEvidence.symbol !== lot.symbol || openingEvidence.unitCost !== lot.unitCost
    || !Number.isFinite(Date.parse(openingEvidence.openedAt))) {
    throw new Error('开仓或持仓资料已变化，请刷新后重新设置止盈');
  }
  const settings = { ledgerId: input.ledgerId, categoryId: input.categoryId, lotId: input.lotId, userId: input.userId,
    currency: stockCurrency(lot.symbol), enabled: input.enabled, profitPercent: input.profitPercent,
    expectedVersion: input.expectedVersion, startDate: input.startDate, createdAt,
    holdingStartAt: openingEvidence.openedAt, entryPrice: openingEvidence.unitCost };
  createStockLotUpsideVersion(settings, previous); // Validate/CAS before any DDL.
  await ensureStockLotUpsideRulesTable(conn);
  const tx: any = await getDbTransactionConnection(); if (!tx) throw new Error('数据库事务连接不可用');
  try {
    await tx.beginTransaction();
    const [locked] = await tx.execute(`SELECT l.id, l.symbol, l.initial_quantity, l.unit_cost, l.opened_event_id, l.opened_at,
      ledger.ownerId AS ledger_owner_id FROM ledger_stock_lots l
      INNER JOIN ledgers ledger ON ledger.id=l.ledger_id WHERE l.id=? AND l.ledger_id=? AND l.category_id=? FOR UPDATE`,
    [input.lotId, input.ledgerId, input.categoryId]);
    if (!locked[0] || Number(locked[0].ledger_owner_id) !== input.userId) throw new Error('仅37号账本所有者可以维护止盈');
    const currentLot = locked[0], currentSymbol = String(currentLot.symbol), currentQuantity = Number(currentLot.initial_quantity);
    const [openingRows] = await tx.execute(`SELECT id, ledger_id, category_id, event_type, status, symbol, quantity, execution_price,
      actual_traded_at, DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at_wall
      FROM ledger_stock_events WHERE id=? AND ledger_id=? AND category_id=? LIMIT 1 FOR UPDATE`,
    [Number(currentLot.opened_event_id), input.ledgerId, input.categoryId]);
    const opening = openingRows[0];
    if (!opening || Number(opening.id) !== Number(currentLot.opened_event_id)
      || Number(opening.ledger_id) !== input.ledgerId || Number(opening.category_id) !== input.categoryId
      || opening.status !== 'active' || !['buy', 'add'].includes(opening.event_type) || String(opening.symbol) !== currentSymbol) {
      throw new Error('开仓或持仓资料已变化，请刷新后重新设置止盈');
    }
    const [sold] = await tx.execute(`SELECT COALESCE(SUM(a.quantity),0) AS quantity FROM ledger_stock_event_lot_allocations a
      INNER JOIN ledger_stock_events e ON e.id=a.event_id AND e.status='active'
      WHERE a.lot_id=? AND e.ledger_id=? AND e.category_id=?`, [input.lotId, input.ledgerId, input.categoryId]);
    if (portfolioQuantityIsEmpty(currentSymbol, currentQuantity - Number(sold[0]?.quantity ?? 0))) {
      throw new Error('已平仓持仓不能设置止盈，请刷新后重试');
    }
    const currentOpenedAt = isCryptoPortfolioSymbol(currentSymbol) ? toBeijingWallClockIso(currentLot.opened_at) : toIso(currentLot.opened_at);
    const currentTradedAt = isCryptoPortfolioSymbol(currentSymbol) ? toBeijingWallClockIso(opening.actual_traded_at) : toIso(opening.actual_traded_at);
    if (currentSymbol !== lot.symbol || currentQuantity !== lot.initialQuantity || Number(currentLot.unit_cost) !== lot.unitCost
      || Number(currentLot.opened_event_id) !== lot.openedEventId || Date.parse(currentOpenedAt) !== Date.parse(lot.openedAt)
      || Number(opening.quantity) !== currentQuantity || Number(opening.execution_price) !== Number(currentLot.unit_cost)
      || Date.parse(currentTradedAt) !== Date.parse(lot.openedAt)
      || openingEvidence.symbol !== currentSymbol || openingEvidence.unitCost !== Number(currentLot.unit_cost)
      || Date.parse(toBeijingWallClockIso(opening.actual_traded_at_wall)) !== Date.parse(openingEvidence.openedAt)) {
      throw new Error('开仓或持仓资料已变化，请刷新后重新设置止盈');
    }
    const savedAt = new Date().toISOString();
    const rule = await appendStockLotUpsideRule(tx, { ...settings, createdAt: savedAt });
    await tx.commit();
    invalidateMemberStockReadCaches();
    return rule;
  } catch (error) { await tx.rollback(); throw error; }
  finally { if (typeof tx.release === 'function') tx.release(); }
}

export async function getStockTagPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  // 结果按查看人缓存，权限仍在加载时校验；写入路径会清空缓存。
  const cacheKey = `admin:${input.ledgerId}:${input.categoryId}:${input.userId}:${input.isViewingAs ? 1 : 0}`;
  return readTagPortfolioResult(cacheKey, () => loadStockTagPortfolio(input));
}
async function loadStockTagPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input);
  const [portfolio, history] = await Promise.all([
    buildPortfolio(access.categoryId, STOCK_DISPLAY_QUOTE_BUDGET_MS),
    getEventHistory(access.categoryId),
  ]);
  // The administrator UI needs this only to label its own allocation inside the
  // full member allocation matrix.  Access remains enforced server-side.
  return projectLedger37StockReturnDto({ ...access, viewerUserId: input.userId, accountingMode: "stock_portfolio" as const, ...portfolio,
    positions: access.canEdit ? portfolio.positions : portfolio.positions.map(position => ({ ...position,
      lots: position.lots.map(({ downsideRule: _rule, ...lot }: any) => lot) })),
    realizedLots: access.canEdit ? portfolio.realizedLots : [], history }, {
    ledgerId: access.ledgerId, canManage: access.canEdit, isViewingAs: input.isViewingAs,
  });
}

/**
 * Reads a whole tag's current market value after confirming stock_portfolio mode.
 * Financing-order references intentionally bypass member-view filtering, while
 * preserving the strict split between stock_portfolio and manual_balance tags.
 */
export async function getStockTagCurrentMarketValue(input: {
  ledgerId: number;
  categoryId: number;
}): Promise<{ value: number; priceDate: string | null; updatedAt: string | null } | null> {
  if (input.ledgerId !== STOCK_LEDGER_ID) return null;
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT id, accounting_mode
     FROM ledger_categories
     WHERE id = ? AND ledgerId = ? AND parentId IS NULL
     LIMIT 1`,
    [input.categoryId, input.ledgerId],
  );
  const category = (rows as any[])[0];
  if (!category || category.accounting_mode !== "stock_portfolio") return null;
  const portfolio = await buildPortfolio(Number(category.id));
  if (portfolio.summary.marketValue === null) return null;
  const priceDates = portfolio.positions
    .map((position) => position.quoteDate)
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .sort();
  const updatedTimes = portfolio.positions
    .map((position) => position.quoteUpdatedAt)
    .filter((value): value is string => typeof value === "string" && value.length > 0)
    .sort();
  return {
    value: portfolio.summary.marketValue,
    priceDate: priceDates.at(-1) || portfolio.summary.latestSnapshot?.snapshotDate || null,
    updatedAt: updatedTimes.at(-1) || portfolio.summary.latestSnapshot?.capturedAt || null,
  };
}

/**
 * Read-only tag-wide market view for a member who already has an eligible
 * allocation.  This deliberately exposes aggregate holdings only; all write
 * controls remain governed by the existing administrator procedure.
 */
export async function getStockTagPublicPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const cacheKey = `public:${input.ledgerId}:${input.categoryId}:${input.userId}:${input.isViewingAs ? 1 : 0}`;
  return readTagPortfolioResult(cacheKey, () => loadStockTagPublicPortfolio(input));
}
async function loadStockTagPublicPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input);
  const memberPortfolio = await getCachedMemberStockPortfolio(access.categoryId, input.userId);
  if (!memberPortfolio.isEligible && !access.canEdit) throw new Error("该股票标签尚未对您开放");
  const { soldLots: _soldLots, realizedLots: _realizedLots, ...portfolio } = await buildPortfolio(access.categoryId, STOCK_DISPLAY_QUOTE_BUDGET_MS);
  // 批次备注是管理员维护信息；成员只需看到已分配批次的价格与数量，不能读取备注。
  const publicPositions = portfolio.positions.map((position) => ({
    ...position,
    lots: position.lots.map(({ note: _note, downsideRule: _rule, ...lot }: any) => lot),
  }));
  return projectLedger37StockReturnDto({ ...access, accountingMode: "stock_portfolio" as const, ...portfolio, positions: publicPositions, history: [] as any[] }, {
    ledgerId: access.ledgerId, canManage: access.canEdit, isViewingAs: input.isViewingAs,
  });
}

/** Owner-only tag-wide calendar. Members use their existing personal overview points. */
export async function getStockTagCalendar(input: {
  ledgerId: number; categoryId: number; userId: number; systemRole?: string; isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input, false);
  if (access.ledgerId === STOCK_LEDGER_ID && !access.canEdit) {
    throw new Error("仅37号账本所有者可以查看标签总盘日历");
  }
  if (!access.canEdit && !await isStockCalendarMemberEligible(access, input.userId)) {
    throw new Error("该股票标签尚未对您开放");
  }
  // Cache miss/pending keeps the compatible [] shape; absolutely no DDL/rebuild/quote calls here.
  return readRevisionAwareStockCalendar(access.categoryId);
}

/** Exactly the previous visibleParticipations definition, including settled real allocations.
 * Observations and future allocations do not grant access; pause/remaining quantity don't revoke it.
 */
async function isStockCalendarMemberEligible(access: Access, userId: number): Promise<boolean> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT 1 AS eligible FROM ledger_stock_lot_participations p
     INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
     WHERE p.ledger_id=? AND p.category_id=? AND p.user_id=? AND p.allocated_quantity>0
       AND COALESCE(DATE_FORMAT(p.start_date,'%Y-%m-%d'),DATE_FORMAT(l.opened_at,'%Y-%m-%d'),?)<=?
     LIMIT 1`, [access.ledgerId, access.categoryId, userId, beijingDate(), beijingDate()]);
  return (rows as any[]).length > 0;
}

/** Background-only: reuse all original sources and the same ready/unready reconstruction engine. */
async function calculateStockTagCalendar(access: Pick<Access, 'categoryId' | 'ledgerId'>, now: Date, conn: any, stockOnly = false, snapshotDates?: readonly string[]) {
  // 生产服务器与数据库跨地域时每次查询约 0.25 秒往返，独立读取并行发起，减少串行等待。
  const scope = [STOCK_LEDGER_ID, access.categoryId];
  const [[downsideRules, downsideSales], [lotRows], [saleRows], [tableRows], [legacyRows]] = await Promise.all([
    readStockLotDownsideRules(conn, access.ledgerId, access.categoryId).then(rules => rules.length
      ? readStockLotDownsideSales(conn, access.ledgerId, access.categoryId).then(sales => [rules, sales])
      : [[], []]),
    (conn as any).execute(
      `SELECT l.id,l.symbol,l.initial_quantity,l.unit_cost,opening.transaction_fee AS opening_fee,
        DATE_FORMAT(opening.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
       FROM ledger_stock_lots l
       INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
         AND opening.ledger_id=l.ledger_id AND opening.category_id=l.category_id AND opening.status='active'
       WHERE l.ledger_id=? AND l.category_id=?`, scope),
    (conn as any).execute(
      `SELECT a.lot_id,a.quantity,e.id AS sell_event_id,e.execution_price,e.quantity AS event_quantity,e.transaction_fee,l.symbol,
        DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
       FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_events e ON e.id=a.event_id AND e.status='active' AND e.event_type IN ('reduce','sell')
       INNER JOIN ledger_stock_lots l ON l.id=a.lot_id AND l.ledger_id=e.ledger_id AND l.category_id=e.category_id
       INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id AND opening.status='active'
       WHERE e.ledger_id=? AND e.category_id=?`, scope),
    (conn as any).execute(
      `SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=DATABASE()
       AND table_name IN ('ledger_stock_unified_close_prices','ledger_stock_unified_close_fx','ledger_crypto_portfolio_daily_snapshots')`),
    (conn as any).execute(
      `SELECT symbol,DATE_FORMAT(price_date,'%Y-%m-%d') AS price_date,price,
        DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
       FROM ledger_stock_price_snapshots WHERE ledger_id=? AND category_id=? ORDER BY captured_at ASC`, scope),
  ]);
  const tableNames = new Set((tableRows as any[]).map(row => String(row.TABLE_NAME || row.table_name)));
  const [[quoteRows], [fxRows]] = await Promise.all([
    tableNames.has('ledger_stock_unified_close_prices') ? (conn as any).execute(
      `SELECT symbol,DATE_FORMAT(session_date,'%Y-%m-%d') AS price_date,price,source,
        DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
       FROM ledger_stock_unified_close_prices WHERE ledger_id=? AND category_id=? ORDER BY captured_at ASC`, scope)
      : Promise.resolve([[]]),
    tableNames.has('ledger_stock_unified_close_fx') ? (conn as any).execute(
      `SELECT DATE_FORMAT(snapshot_date,'%Y-%m-%d') AS snapshot_date,usd_cny_rate,source,
        DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
        DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at
       FROM ledger_stock_unified_close_fx WHERE ledger_id=? AND category_id=? AND policy_version=? ORDER BY snapshot_date ASC`,
      [STOCK_LEDGER_ID, access.categoryId, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION])
      : Promise.resolve([[]]),
  ]);
  const { buildStockTotalCalendar } = await import('./shared/stock-total-calendar');
  const legacySnapshots = buildStockTotalCalendar({
    lots: (lotRows as any[]).filter(row => !isCryptoPortfolioSymbol(row.symbol)).map(row => ({ id: Number(row.id), symbol: String(row.symbol),
      initialQuantity: calendarSourceNumber(row.initial_quantity), unitCost: calendarSourceNumber(row.unit_cost),
      openingFee: row.opening_fee == null ? null : Number(row.opening_fee),
      openedAt: toBeijingWallClockIso(row.actual_traded_at),
      openedDate: marketSessionDateFromBeijingTradeTimestamp(row.actual_traded_at, stockMarket(String(row.symbol)) as 'A' | 'US') })),
    sales: (saleRows as any[]).filter(row => !isCryptoPortfolioSymbol(row.symbol)).map(row => ({ lotId: Number(row.lot_id), quantity: calendarSourceNumber(row.quantity),
      salePrice: calendarSourceNumber(row.execution_price), eventQuantity: calendarSourceNumber(row.event_quantity),
      actualAt: toBeijingWallClockIso(row.actual_traded_at),
      countedSalePrice: downsideSales.find(sale => sale.lotId === Number(row.lot_id) && sale.eventId === Number(row.sell_event_id))?.countedPrice,
      transactionFee: row.transaction_fee == null ? null : Number(row.transaction_fee),
      closeDate: marketSessionDateFromBeijingTradeTimestamp(row.actual_traded_at, stockMarket(String(row.symbol)) as 'A' | 'US') })),
    quotes: [...(legacyRows as any[]).filter(row => stockMarket(String(row.symbol)) === 'A')
      .map(row => ({ ...row, source: 'price_snapshot' })), ...(quoteRows as any[]).filter(row => !isCryptoPortfolioSymbol(row.symbol))].map(row => ({
        symbol: String(row.symbol), price: calendarSourceNumber(row.price), priceDate: String(row.price_date),
        capturedAt: toBeijingWallClockIso(row.captured_at), source: String(row.source) })),
    fx: (fxRows as any[]).map(row => ({ snapshotDate: String(row.snapshot_date),
      usdCnyRate: row.usd_cny_rate == null ? null : Number(row.usd_cny_rate), source: String(row.source),
      asOf: toBeijingWallClockIso(row.quote_as_of), lockedAt: toBeijingWallClockIso(row.locked_at) })),
    now, downsideRules, snapshotDates,
  });
  if (stockOnly) return legacySnapshots.sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate));
  const activationDate = tableNames.has('ledger_crypto_portfolio_daily_snapshots') || (lotRows as any[]).some(row => isCryptoPortfolioSymbol(row.symbol))
    ? await getCryptoPortfolioActivationDate(access.categoryId, conn) : null;
  const cryptoSnapshots = activationDate ? (await readCryptoPortfolioCalendar(access.categoryId, undefined, now, conn,
    createCryptoDerivedSnapshotStore(conn, CRYPTO_PORTFOLIO_POLICY_VERSION))).map(row => ({ ...row, scope: 'tag-total' as const })) : [];
  return mergeCryptoPortfolioCalendarSnapshots(legacySnapshots, cryptoSnapshots, activationDate, now)
    .sort((left, right) => right.snapshotDate.localeCompare(left.snapshotDate));
}

/** Never convert unknown required historical numbers into a plausible zero. */
function calendarSourceNumber(value: unknown): number {
  return value == null || value === '' ? Number.NaN : Number(value);
}

/** Internal mixed-engine baseline only; caller retains authorization. SELECT-only, no fixed totals and no live/repair calls. */
export async function readStockLotDownsideCalendarBaseline(categoryId: number, snapshotDate: string, userId?: number, readConnection?: any, now = new Date()): Promise<MemberCalendarSnapshot | null> {
  validateStockLotDownsideStartDate(snapshotDate);
  if (!Number.isSafeInteger(categoryId) || categoryId <= 0 || (userId !== undefined && (!Number.isSafeInteger(userId) || userId <= 0))) throw new Error('股票基准scope无效');
  const conn = readConnection ?? await getDbConnection(); if (!conn) throw new Error('数据库连接不可用');
  if (userId === undefined) return (await calculateStockTagCalendar({ ledgerId: STOCK_LEDGER_ID, categoryId }, now, conn, true, [snapshotDate]))
    .find(row => row.snapshotDate === snapshotDate) ?? null;
  return (await readStockLotDownsideCalendarBaselines(categoryId, snapshotDate, [userId], conn, now, false)).members[String(userId)] ?? null;
}

/** One SELECT batch per activation anchor, not one whole-history batch per client. */
export async function readStockLotDownsideCalendarBaselines(categoryId: number, snapshotDate: string, userIds: readonly number[], conn: any, now = new Date(), includeTotal = true, knownOverrides?: readonly UserTagDownsideOverride[]): Promise<{ snapshotDate: string; total?: MemberCalendarSnapshot; members: Record<string, MemberCalendarSnapshot> }> {
  validateStockLotDownsideStartDate(snapshotDate);
  if (!Number.isSafeInteger(categoryId) || categoryId <= 0 || userIds.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('股票基准scope无效');
  const total = includeTotal ? await readStockLotDownsideCalendarBaseline(categoryId, snapshotDate, undefined, conn, now) : null;
  const members: Record<string, ReturnType<typeof buildMemberStockCalendar>[number]> = {};
  if (!userIds.length) return { snapshotDate, total: total?.ready ? total : undefined, members };
  const rules = await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId);
  const evidence = historicalDownsideEvidence.get(rules) ?? await readStockLotDownsideHistoricalEvidence(conn, STOCK_LEDGER_ID, categoryId);
  const overrides = knownOverrides ?? await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID);
  const epochs = rules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId) : [];
  const [rows] = await conn.execute(`SELECT p.id,p.lot_id,p.user_id,p.entry_price,p.remaining_quantity,l.symbol,
    DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,
    DATE_FORMAT(p.updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at,
    DATE_FORMAT(p.start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(p.pause_date,'%Y-%m-%d') AS pause_date
    FROM ledger_stock_lot_participations p INNER JOIN ledger_stock_lots l ON l.id=p.lot_id
      AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
    INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id AND opening.status='active'
    WHERE p.ledger_id=? AND p.category_id=? AND p.allocated_quantity>0`, [STOCK_LEDGER_ID, categoryId]);
  const cutoff = Date.parse(`${snapshotDate}T15:05:00+08:00`);
  const participationGroups = new Map<number, any[]>();
  for (const row of rows as any[]) {
    const group = participationGroups.get(Number(row.user_id)) ?? [];
    group.push(row); participationGroups.set(Number(row.user_id), group);
  }
  const [closures] = await conn.execute(`SELECT c.participation_id,p.user_id,c.quantity,c.sale_price,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
    FROM ledger_stock_participation_closures c INNER JOIN ledger_stock_lot_participations p ON p.id=c.participation_id
    INNER JOIN ledger_stock_events e ON e.id=c.sell_event_id AND e.ledger_id=p.ledger_id AND e.category_id=p.category_id AND e.status='active'
    WHERE p.ledger_id=? AND p.category_id=?`, [STOCK_LEDGER_ID, categoryId]);
  const closureGroups = new Map<number, any[]>();
  for (const row of closures as any[]) {
    const group = closureGroups.get(Number(row.user_id)) ?? [];
    group.push(row); closureGroups.set(Number(row.user_id), group);
  }
  let fx: any[] = [];
  try { [fx] = await conn.execute(`SELECT DATE_FORMAT(snapshot_date,'%Y-%m-%d') AS snapshot_date,usd_cny_rate,source,
    DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at
    FROM ledger_stock_unified_close_fx WHERE ledger_id=? AND category_id=? AND policy_version=?`, [STOCK_LEDGER_ID, categoryId, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION]); }
  catch (e: any) { if (e?.errno !== 1146 && e?.code !== 'ER_NO_SUCH_TABLE') throw e; }
  const quotes = evidence.quotes.filter(q => q.verified && !isCryptoPortfolioSymbol(q.symbol)).map(q => ({
    symbol: q.symbol, price: q.price, priceDate: q.priceDate, capturedAt: q.quoteAsOf,
    source: stockMarket(q.symbol) === 'A' ? 'unified_close_tushare' : 'unified_close_yahoo' }));
  const historicalFx = fx.map(r => ({ snapshotDate: String(r.snapshot_date), usdCnyRate: calendarSourceNumber(r.usd_cny_rate),
    source: r.source, asOf: toBeijingWallClockIso(r.quote_as_of), lockedAt: toBeijingWallClockIso(r.locked_at) }));
  for (const userId of Array.from(new Set(userIds))) {
    const userRules = stockUserDownsideRules(rules, overrides, userId, categoryId);
    const userEpochs = isStockUserDownsideExemptSelection(userRules) ? [] : epochs;
    const participations = (participationGroups.get(userId) ?? []).filter(r => !isCryptoPortfolioSymbol(r.symbol)).map(r => {
    const lot = evidence.lots.find((l: any) => l.lotId === Number(r.lot_id));
    const updated = Date.parse(toBeijingWallClockIso(r.updated_at));
    return { id: Number(r.id), lotId: Number(r.lot_id), symbol: String(r.symbol),
      startDate: String(r.start_date ?? ''), pauseDate: r.pause_date,
      historyStartDate: lot ? marketSessionDateFromBeijingTradeTimestamp(lot.openedAt, stockMarket(String(r.symbol)) as 'A' | 'US') : null,
      participationEffectiveDate: r.start_date,
      // A changed/unknown personal configuration cannot stand in for its historical entry evidence.
      remainingQuantity: !Number.isFinite(updated) || updated > cutoff ? NaN : calendarSourceNumber(r.remaining_quantity),
      entryPrice: calendarSourceNumber(r.entry_price), assignedAt: toBeijingWallClockIso(r.assigned_at),
      openedAt: lot?.openedAt, physicalUnitCost: lot?.unitCost };
  });
  const member = buildMemberStockCalendar({ participations, downsideRules: userRules, downsideMemberEpochs: userEpochs,
    closures: (closureGroups.get(userId) ?? []).flatMap(c => {
      const p = participations.find(p => p.id === Number(c.participation_id));
      return !p ? [] : [{ participationId: p.id, quantity: calendarSourceNumber(c.quantity), salePrice: calendarSourceNumber(c.sale_price),
        actualAt: toBeijingWallClockIso(c.actual_traded_at), closeDate: marketSessionDateFromBeijingTradeTimestamp(c.actual_traded_at, stockMarket(p.symbol) as 'A' | 'US') ?? '' }];
    }), quotes, fx: historicalFx,
    snapshotDates: [snapshotDate], now }).find(row => row.snapshotDate === snapshotDate) ?? null;
    if (member) members[String(userId)] = member;
    await new Promise<void>(resolve => setImmediate(resolve));
  }
  return { snapshotDate, total: total?.ready ? total : undefined, members };
}

/** Internal scheduler/admin tool API; category validation is not a replacement for route authorization. */
export function rebuildStockTagCalendarResult(input: { categoryId: number; now?: Date; force?: boolean }) {
  return rebuildCachedStockCalendarResult({ ...input, calculate: async (conn, now) => {
    const [rows] = await conn.execute(`SELECT id FROM ledger_categories
      WHERE id=? AND ledgerId=? AND parentId IS NULL AND accounting_mode='stock_portfolio' LIMIT 1`,
    [input.categoryId, STOCK_LEDGER_ID]);
    if (!(rows as any[]).length) throw new Error("该标签不是37号股票持仓模式");
    const snapshots = await calculateStockTagCalendar({ categoryId: input.categoryId, ledgerId: STOCK_LEDGER_ID }, now, conn);
    storeStockCalendarCache(input.categoryId, snapshots);
    return snapshots;
  } });
}

/** Startup/15:05/retry warm. Unchanged generations and settlement versions skip full reconstruction. */
export async function warmAllStockTagCalendarResults(options: { force?: boolean; now?: Date } = {}) {
  await ensureStockCalendarResultTable();
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(`SELECT id FROM ledger_categories
    WHERE ledgerId=? AND parentId IS NULL AND accounting_mode='stock_portfolio'`, [STOCK_LEDGER_ID]);
  const results: Array<Awaited<ReturnType<typeof rebuildStockTagCalendarResult>> & { error?: string }> = [];
  // Sequential tags keep startup repair bounded; per-tag singleflight also merges trade-triggered warm.
  for (const row of rows as any[]) {
    const categoryId = Number(row.id);
    try { results.push(await rebuildStockTagCalendarResult({ categoryId, ...options })); }
    catch (error) {
      console.error(`[37股票日历] ${categoryId} 后台生成失败，旧结果保留`, error);
      results.push({ categoryId, saved: false, status: 'superseded', error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { categories: results.length, saved: results.filter(result => result.saved).length,
    complete: results.every(result => result.status === 'saved' || result.status === 'up-to-date'), results };
}

/** Only successful physical-trade mutations request background warm, never intraday/member config. */
function queueStockCalendarResultRebuild(categoryId: number) {
  // A mutation may arrive just as a shared flight completes; one clean metadata recheck
  // after it settles avoids losing that dirty signal without adding another full compute.
  void rebuildStockTagCalendarResult({ categoryId }).then(async () => {
    await rebuildStockTagCalendarResult({ categoryId });
    await repairPendingStockTagCalendarEvidence({ categoryId });
  }).catch(error => {
    console.error(`[37股票日历] ${categoryId} 成交后重建失败，等待后台重试`, error);
  });
}

let calendarEvidenceRepairInProgress = false;
/** Background-only repair of older pending cells, including backdated trades outside the 14-day startup window.
 * Only missing verified close/FX evidence is inserted by the publisher; existing amounts and wallet are untouched.
 * A bounded batch keeps repair out of request latency; later scheduler retries continue any remaining cells.
 */
export async function repairPendingStockTagCalendarEvidence(options: { categoryId?: number } = {}) {
  if (calendarEvidenceRepairInProgress) return { attempted: 0, busy: true };
  calendarEvidenceRepairInProgress = true;
  let attempted = 0;
  try {
    const conn = await getDbConnection();
    if (!conn) throw new Error('数据库连接不可用');
    const [categories] = await (conn as any).execute(
      `SELECT id FROM ledger_categories WHERE ledgerId=? AND parentId IS NULL AND accounting_mode='stock_portfolio'
       ${options.categoryId === undefined ? '' : 'AND id=?'}`,
      options.categoryId === undefined ? [STOCK_LEDGER_ID] : [STOCK_LEDGER_ID, options.categoryId]);
    for (const category of categories as any[]) {
      const categoryId = Number(category.id);
      const pendingDates = (await readStockCalendarResult(categoryId))
        .filter(point => (!point.ready || point.dailyPnl === null) && isUnifiedStockCloseReady(point.snapshotDate))
        .map(point => point.snapshotDate).sort().slice(0, 14);
      for (const snapshotDate of pendingDates) {
        attempted++;
        await refreshLedgerStockTagCloseSnapshots({ categoryId, snapshotDate });
      }
      if (pendingDates.length) await rebuildStockTagCalendarResult({ categoryId });
    }
    return { attempted, busy: false };
  } finally {
    calendarEvidenceRepairInProgress = false;
  }
}

/** A transfer's business price is immutable entry evidence only for its exact recipient segment. */
function transferParticipationEntryAt(row: any, symbol: string, transfers: readonly StockTransferClosure[]): string | undefined {
  return stockTransferRecipientEntryProof(transfers, {
    id: Number(row.participation_id ?? row.id), lotId: Number(row.lot_id ?? row.lotId),
    userId: row.user_id === undefined && row.userId === undefined ? undefined : Number(row.user_id ?? row.userId),
    symbol, entryPrice: calendarSourceNumber(row.entry_price ?? row.entryPrice),
    startDate: normalizeStoredDate(row.start_date ?? row.startDate),
    assignedAt: toBeijingWallClockIso(row.assigned_at ?? row.assignedAt),
    ...(row.allocated_quantity === undefined && row.allocatedQuantity === undefined ? {} : {
      allocatedQuantity: calendarSourceNumber(row.allocated_quantity ?? row.allocatedQuantity),
    }),
  });
}

/** Real member allocations only: closed shares still count; observations/category activation do not. */
function memberCryptoParticipationStartDate(rows: readonly any[], today: string, transfers: readonly StockTransferClosure[] = []): string | null {
  const dates: string[] = [];
  for (const row of rows) {
    if (!isCryptoPortfolioSymbol(String(row.symbol)) || row.opening_status !== 'active'
      || !Number.isFinite(Number(row.allocated_quantity)) || Number(row.allocated_quantity) <= 0) continue;
    const physicalDate = row.opening_actual_traded_at
      ? getCryptoPortfolioTradeSettlementDate(toBeijingWallClockIso(row.opening_actual_traded_at)) : null;
    const startDate = normalizeStoredDate(row.start_date) || physicalDate;
    const openingEffectiveDate = normalizeStoredDate(row.opening_settlement_effective_date);
    const transferEntryAt = transferParticipationEntryAt(row, String(row.symbol), transfers);
    const transferDate = transferEntryAt ? transfers.filter(c => c.recipientParticipationId === Number(row.id))
      .map(c => c.settlementDate).sort().at(-1) : null;
    // Unknown opening history must not invent a securities fallback for a real allocation.
    // Known future opening/business dates, however, must never activate today's member policy.
    const effectiveDate = [startDate, physicalDate, openingEffectiveDate, transferDate].filter((date): date is string => !!date).sort().at(-1);
    if (!effectiveDate || effectiveDate <= today) dates.push(effectiveDate || today);
  }
  return dates.sort()[0] ?? null;
}

/** Shared member/matrix read: each closure uses its own immutable sell-event FX. */
async function readFrozenParticipationAmounts(conn: any, categoryId: number, userId?: number, counted = false, knownRules?: StockLotDownsideRule[], knownOverrides?: readonly UserTagDownsideOverride[], knownTransfers?: readonly StockTransferClosure[]) {
  const result = new Map<number, ReturnType<typeof aggregateFrozenStockSaleAmounts>>();
  if (!isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId)) return result;
  const transferClosures = knownTransfers ?? await readStockTransferClosures(conn, STOCK_LEDGER_ID, categoryId, userId);
  const [closureRows] = await conn.execute(
    `SELECT c.participation_id, c.sell_event_id, c.quantity, c.sale_price, p.entry_price, p.lot_id, p.user_id, p.allocated_quantity,
       DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,
       DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at,
       DATE_FORMAT(COALESCE(p.start_date,DATE(l.opened_at)),'%Y-%m-%d') AS start_date, l.symbol
     FROM ledger_stock_participation_closures c
     INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
     INNER JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = p.ledger_id AND l.category_id = p.category_id
     INNER JOIN ledger_stock_events e ON e.id = c.sell_event_id
       AND e.ledger_id = p.ledger_id AND e.category_id = p.category_id
     WHERE p.ledger_id = ? AND p.category_id = ? AND e.status = 'active'
       AND e.event_type IN ('sell','reduce')${userId === undefined ? '' : ' AND p.user_id = ?'}`,
    [STOCK_LEDGER_ID, categoryId, ...(userId === undefined ? [] : [userId])],
  );
  const locks = await readStockSaleFxLocks(conn, { ledgerId: STOCK_LEDGER_ID, categoryId,
    eventIds: (closureRows as any[]).map(row => Number(row.sell_event_id)) });
  const globalRules = counted ? knownRules ?? await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId) : [];
  const overrides = counted ? knownOverrides ?? await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID, userId) : [];
  const sales = globalRules.length ? await readStockLotDownsideSales(conn, STOCK_LEDGER_ID, categoryId) : [];
  const epochs = globalRules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId, userId) : [];
  const grouped = new Map<number, Parameters<typeof aggregateFrozenStockSaleAmounts>[0][number][]>();
  for (const row of closureRows as any[]) {
    const rules = counted ? stockUserDownsideRules(globalRules, overrides, Number(row.user_id), categoryId) : globalRules;
    const userEpochs = isStockUserDownsideExemptSelection(rules) ? [] : epochs;
    const id = Number(row.participation_id);
    const eventId = Number(row.sell_event_id);
    const quantity = calendarSourceNumber(row.quantity);
    const buyValue = quantity * calendarSourceNumber(row.entry_price);
    const sale = sales.find(s => s.lotId === Number(row.lot_id) && s.eventId === eventId);
    const actualAt = toBeijingWallClockIso(row.actual_traded_at) || sale?.effectiveAt || '';
    const entryCarry = resolvedDownsideMemberOffset({ lotId: Number(row.lot_id), participationId: id, symbol: String(row.symbol),
      entryRawPrice: calendarSourceNumber(row.entry_price),
      transferEntryAt: transferParticipationEntryAt(row, String(row.symbol), transferClosures),
      startDate: String(row.start_date), assignedAt: toBeijingWallClockIso(row.assigned_at), rules, epochs: userEpochs, asOf: actualAt });
    const price = countedDownsideSalePrice(rules, Number(row.lot_id), calendarSourceNumber(row.sale_price), actualAt, sale);
    const sellValue = entryCarry === null || price === null ? NaN : quantity * (price - entryCarry);
    const list = grouped.get(id) || [];
    // Member sign and fee policy are unchanged: member is the account's counterparty.
    list.push({ eventId, currency: stockCurrency(String(row.symbol)), buyValue, sellValue,
      realizedPnl: buyValue - sellValue, lock: locks.get(eventId) });
    grouped.set(id, list);
  }
  grouped.forEach((closures, id) => result.set(id, aggregateFrozenStockSaleAmounts(closures)));
  const transfers = aggregateTransferClosuresByParticipation(transferClosures);
  transfers.forEach((transfer, id) => result.set(id, frozenTransferredParticipationAmounts(result.get(id), transfer, counted)));
  return result;
}

/** Only a truly empty closed quantity is zero; missing foreign closure evidence is unknown. */
function frozenParticipationAmountsOrFallback(row: any, symbol: string,
  frozen: ReturnType<typeof aggregateFrozenStockSaleAmounts> | undefined) {
  if (frozen) return frozen;
  const closedQuantity = calendarSourceNumber(row.closed_quantity);
  if (closedQuantity <= 0) return aggregateFrozenStockSaleAmounts([]);
  return aggregateFrozenStockSaleAmounts([{ eventId: 0, currency: stockCurrency(symbol),
    buyValue: closedQuantity * calendarSourceNumber(row.entry_price), sellValue: calendarSourceNumber(row.closed_value),
    realizedPnl: calendarSourceNumber(row.realized_pnl) }]);
}

/**
 * A member's view is deliberately separate from the administrator's tag-wide
 * portfolio.  A member's baseline is each allocated lot's entry price and
 * start date, never the tag's (non-existent) manual initial balance.
 */
async function buildMemberStockPortfolio(categoryId: number, userId: number, knownOverrides?: readonly UserTagDownsideOverride[], readConnection?: any) {
  const conn = readConnection ?? await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const overrides = knownOverrides ?? await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID, userId);
  const downsideRules = stockUserDownsideRules(await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId), overrides, userId, categoryId);
  const upsideRules = await readStockLotUpsideRules(conn, STOCK_LEDGER_ID, categoryId);
  const userTagOverrideVersion = stockUserTagOverrideVersion(overrides, userId, categoryId);
  const valuationAt = new Date();
  const memberEpochs = downsideRules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId, userId) : [];
  const [rows] = await (conn as any).execute(
    `SELECT p.id, p.lot_id, p.allocated_quantity, p.remaining_quantity, p.entry_price, p.user_id,
            p.start_date, p.pause_date, DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,
            l.symbol, l.stock_name, l.opened_at, l.initial_quantity, l.unit_cost,
            DATE_FORMAT(opening.actual_traded_at, '%Y-%m-%d %H:%i:%s') AS opening_actual_traded_at,
            opening.status AS opening_status,
            DATE_FORMAT(opening.settlement_effective_date, '%Y-%m-%d') AS opening_settlement_effective_date,
            COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity ELSE 0 END), 0) AS closed_quantity,
            CASE WHEN SUM(CASE WHEN closed_event.status = 'active' AND (c.sale_price IS NULL OR c.quantity IS NULL) THEN 1 ELSE 0 END) > 0 THEN NULL ELSE COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity * c.sale_price ELSE 0 END), 0) END AS closed_value,
            MAX(CASE WHEN closed_event.status = 'active' THEN closed_event.actual_traded_at ELSE NULL END) AS closed_at,
            CASE WHEN p.entry_price IS NULL OR SUM(CASE WHEN closed_event.status = 'active' AND (c.sale_price IS NULL OR c.quantity IS NULL) THEN 1 ELSE 0 END) > 0 THEN NULL ELSE COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity * (p.entry_price - c.sale_price) ELSE 0 END), 0) END AS realized_pnl
     FROM ledger_stock_lot_participations p
     INNER JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = p.ledger_id AND l.category_id = p.category_id
     LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
       AND opening.ledger_id = p.ledger_id AND opening.category_id = p.category_id
     LEFT JOIN ledger_stock_participation_closures c ON c.participation_id = p.id
     LEFT JOIN ledger_stock_events closed_event ON closed_event.id = c.sell_event_id AND closed_event.ledger_id = p.ledger_id AND closed_event.category_id = p.category_id AND closed_event.event_type IN ('sell','reduce')
     WHERE p.ledger_id = 37 AND p.category_id = ? AND p.user_id = ? AND p.allocated_quantity > 0
     GROUP BY p.id
     ORDER BY COALESCE(p.start_date, DATE(l.opened_at)) ASC, p.assigned_at ASC, p.id ASC`,
    [categoryId, userId],
  );

  const transferClosures = await readStockTransferClosures(conn, STOCK_LEDGER_ID, categoryId, userId);
  const transferAmounts = aggregateTransferClosuresByParticipation(transferClosures);
  const frozenParticipationAmounts = await readFrozenParticipationAmounts(conn, categoryId, userId, false, undefined, undefined, transferClosures);
  const countedFrozenParticipationAmounts = downsideRules.length || transferClosures.length ? await readFrozenParticipationAmounts(conn, categoryId, userId, true, downsideRules, overrides, transferClosures) : frozenParticipationAmounts;
  const countedNativeParticipationAmounts = await readCountedNativeParticipationAmounts(conn, categoryId, userId, downsideRules, overrides, transferClosures);
  const usesSaleFxLocks = isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId);
  const today = beijingDate();
  const participations = (rows as any[]).map((row) => {
    const startDate = normalizeStoredDate(row.start_date) || normalizeStoredDate(row.opened_at) || today;
    const openingSessionDate = isCryptoPortfolioSymbol(row.symbol)
      ? (row.opening_actual_traded_at ? getCryptoPortfolioTradeSettlementDate(toBeijingWallClockIso(row.opening_actual_traded_at)) : null)
      : marketSessionDateFromBeijingTradeTimestamp(row.opening_actual_traded_at, stockMarket(String(row.symbol)) as 'A' | 'US');
    const businessEffectiveDate = normalizeStoredDate(row.start_date) || openingSessionDate;
    const pauseDate = normalizeStoredDate(row.pause_date);
    const allocatedQuantity = calendarSourceNumber(row.allocated_quantity);
    const remainingQuantity = calendarSourceNumber(row.remaining_quantity);
    const lotInitialQuantity = calendarSourceNumber(row.initial_quantity);
    const frozen = frozenParticipationAmountsOrFallback(row, String(row.symbol), frozenParticipationAmounts.get(Number(row.id)));
    const countedFrozen = frozenParticipationAmountsOrFallback(row, String(row.symbol), countedFrozenParticipationAmounts.get(Number(row.id)));
    const transferEntryAt = transferParticipationEntryAt(row, String(row.symbol), transferClosures);
    return {
      id: Number(row.id),
      lotId: Number(row.lot_id),
      userId: Number(row.user_id ?? userId),
      openedAtEvidence: toBeijingWallClockIso(row.opening_actual_traded_at),
      physicalUnitCost: calendarSourceNumber(row.unit_cost),
      entryAt: stockLotDownsideMemberEntryAt(toBeijingWallClockIso(row.assigned_at), startDate),
      assignedAt: toBeijingWallClockIso(row.assigned_at),
      transferEntryAt,
      entryCountedOffset: resolvedDownsideMemberOffset({ lotId: Number(row.lot_id), participationId: Number(row.id),
        symbol: String(row.symbol), startDate, entryRawPrice: calendarSourceNumber(row.entry_price), transferEntryAt,
        assignedAt: toBeijingWallClockIso(row.assigned_at), rules: downsideRules, epochs: memberEpochs, asOf: valuationAt }),
      symbol: String(row.symbol),
      stockName: String(row.stock_name),
      openedAt: isCryptoPortfolioSymbol(row.symbol) ? toBeijingWallClockIso(row.opened_at) : toIso(row.opened_at),
      startDate,
      pauseDate,
      // Manual start_date is an A business-effective date, not a NY physical opening session.
      // Physical US opening requires actual time; CNY may use its explicit business date if absent.
      historyStartDate: openingSessionDate || (stockMarket(String(row.symbol)) === 'A' ? businessEffectiveDate : null),
      participationEffectiveDate: businessEffectiveDate,
      allocatedQuantity,
      remainingQuantity,
      closedQuantity: calendarSourceNumber(row.closed_quantity),
      closedValue: calendarSourceNumber(row.closed_value),
      closedAt: isCryptoPortfolioSymbol(row.symbol) ? toBeijingWallClockIso(row.closed_at) : toIso(row.closed_at),
      entryPrice: calendarSourceNumber(row.entry_price),
      lotInitialQuantity,
      allocationRatio: !portfolioQuantityIsEmpty(row.symbol, lotInitialQuantity) ? Math.max(0, allocatedQuantity - (transferAmounts.get(Number(row.id))?.quantity ?? 0)) / lotInitialQuantity : 0,
      transferOutQuantity: transferAmounts.get(Number(row.id))?.quantity ?? 0,
      realizedPnl: row.realized_pnl == null ? null : calendarSourceNumber(row.realized_pnl) + (transferAmounts.get(Number(row.id))?.rawRealizedPnl ?? 0),
      countedRealizedPnl: countedNativeParticipationAmounts.has(Number(row.id)) ? countedNativeParticipationAmounts.get(Number(row.id))! : row.realized_pnl == null ? null : calendarSourceNumber(row.realized_pnl),
      currency: stockCurrency(String(row.symbol)),
      market: stockMarket(String(row.symbol)),
      ...(usesSaleFxLocks ? {
        closedBuyValueCny: frozen.buyValueCny,
        closedSellValueCny: frozen.sellValueCny,
        realizedPnlCny: frozen.realizedPnlCny,
        countedRealizedPnlCny: countedFrozen.realizedPnlCny,
        closedFxLocked: frozen.fxLocked,
        fxLockedAt: frozen.fxLockedAt,
      } : {}),
    };
  });
  const visibleParticipations = participations.filter((item) => item.startDate <= today);
  const activeParticipations = visibleParticipations.filter((item) => !portfolioQuantityIsEmpty(item.symbol, item.remainingQuantity));
  const symbols = Array.from(new Set(activeParticipations.map((item) => item.symbol)));
  // 持仓/资金API的当前浮盈可读取盘中报价；A日15:05历史和R1概览使用独立日结。
  // 买入审计已保存的参考价仅作为“没有任何已存价格”的最后回退，不能覆盖盘中或盘尾报价。
  // 盘后新登记可在实时持仓页显示参考价，但绝不能据此改变已完成日结统计。
  const [referenceQuotes, storedQuotes, intradayQuotes, usStockExchanges, cryptoQuotes, usdtCnyRate] = await Promise.all([
    getLatestReferenceQuotes(categoryId),
    getLatestQuotes(categoryId, symbols),
    getLatestIntradayQuotes(categoryId, symbols),
    getUsStockExchangeMap(symbols),
    getLiveCryptoQuotes(symbols, { directFallback: true }),
    readLiveUsdtCnyRate(visibleParticipations.map((item) => item.symbol)),
  ]);
  const quotes = mergeLivePortfolioQuoteMaps(cryptoQuotes, referenceQuotes, storedQuotes, intradayQuotes);
  const grouped = new Map<string, any>();
  for (const item of activeParticipations) {
    const current = grouped.get(item.symbol) || {
      symbol: item.symbol,
      stockName: item.stockName,
      currency: stockCurrency(item.symbol),
      market: stockMarket(item.symbol),
      exchange: stockMarket(item.symbol) === 'US' ? (usStockExchanges[item.symbol] || null) : null,
      quantity: 0,
      costValue: 0,
      lots: [],
      realizedPnl: 0,
    };
    current.quantity += item.remainingQuantity;
    current.costValue += item.remainingQuantity * item.entryPrice;
    current.realizedPnl = current.realizedPnl === null || item.realizedPnl === null ? null : current.realizedPnl + item.realizedPnl;
    current.lots.push({
      id: item.lotId,
      participationId: item.id,
      openedAt: item.openedAt,
      entryAt: item.entryAt,
      entryCountedOffset: item.entryCountedOffset,
      startDate: item.startDate,
      pauseDate: item.pauseDate,
      quantity: item.remainingQuantity,
      allocatedQuantity: item.allocatedQuantity,
      allocationRatio: item.allocationRatio,
      entryPrice: item.entryPrice,
      unitCost: item.entryPrice,
    });
    grouped.set(item.symbol, current);
  }
  const r1FloatingByParticipation = new Map<number, number | null>();
  const positions = Array.from(grouped.values()).map((position) => {
    const quote = quotes[position.symbol];
    const marketPrice = quote?.price ?? null;
    const marketValue = marketPrice === null ? null : position.quantity * marketPrice;
    const lots = position.lots.map((lot: any) => ({ ...lot,
      marketPrice, marketValue: marketPrice === null ? null : lot.quantity * marketPrice,
      floatingPnl: marketPrice === null ? null : lot.quantity * (lot.entryPrice - marketPrice),
      ...valueStockLotDownside({ lotId: lot.id, quantity: lot.quantity, entryPrice: lot.entryPrice,
        rawPrice: marketPrice, rules: downsideRules, upsideRules, asOf: valuationAt, direction: 'counterparty', entryCountedOffset: lot.entryCountedOffset }) }));
    // The owner-setting configuration must not travel through any ordinary member/public DTO.
    for (const lot of lots) { delete lot.downsideRule; delete lot.upsideRule; }
    const countedMarketValue = lots.some((lot: any) => lot.countedMarketValue === null) ? null : lots.reduce((n: number, lot: any) => n + lot.countedMarketValue, 0);
    const countedFloatingPnl = countedMarketValue === null ? null : position.costValue - countedMarketValue;
    {
      // 与本成员原组合在同一次估值中计算个人批次行；不读取总盘/矩阵或反推账户份额。
      for (const lot of lots) r1FloatingByParticipation.set(lot.participationId, lot.countedFloatingPnl);
    }
    return {
      ...position,
      lots, countedMarketValue, countedFloatingPnl, countedPnl: countedFloatingPnl,
      quantity: Number(position.quantity.toFixed(8)),
      costValue: Number(position.costValue.toFixed(8)),
      averageCost: !portfolioQuantityIsEmpty(position.symbol, position.quantity) ? position.costValue / position.quantity : 0,
      marketPrice,
      marketValue,
      floatingPnl: marketValue === null ? null : position.costValue - marketValue,
      quoteDate: quote?.priceDate || null,
      quoteUpdatedAt: quote?.updatedAt || null,
      quoteKind: !quote ? null : quote === storedQuotes[position.symbol] ? 'close'
        : quote === referenceQuotes[position.symbol] ? 'reference' : 'live',
      hasPrice: marketPrice !== null,
    };
  });
  const countedPositions = positions.map(position => ({ ...position, marketValue: position.countedMarketValue, floatingPnl: position.countedFloatingPnl }));
  const currencySummaries = summarizePositionsByCurrency(countedPositions);
  const isMixedCurrency = currencySummaries.length > 1;
  const usdCnyRate = await readLiveUsdCnyRate();
  const rawCnySummary = summarizePositionsInCny(positions, usdCnyRate, usdtCnyRate);
  const cnySummary = summarizePositionsInCny(countedPositions, usdCnyRate, usdtCnyRate);
  const closedLots = visibleParticipations
    .filter((item) => portfolioQuantityIsEmpty(item.symbol, item.remainingQuantity) && item.closedQuantity > 0)
    .map((item) => {
      const soldQuantity = item.closedQuantity;
      const sellValue = item.closedValue;
      const transferred = transferAmounts.get(item.id);
      return {
        // 管理员总账户会按此稳定批次标识匹配自己的平仓份额；
        // 成员端仍只读取自身已获配的记录，不会获得其他成员的信息。
        lotId: item.lotId,
        participationId: item.id,
        allocationRatio: item.allocationRatio,
        symbol: item.symbol,
        stockName: item.stockName,
        openedAt: item.openedAt,
        startDate: item.startDate,
        soldAt: item.closedAt,
        initialQuantity: item.allocatedQuantity - item.transferOutQuantity,
        soldQuantity,
        unitCost: item.entryPrice,
        sellPrice: !portfolioQuantityIsEmpty(item.symbol, soldQuantity) ? sellValue / soldQuantity : null,
        buyValue: soldQuantity * item.entryPrice,
        sellValue,
        currency: stockCurrency(item.symbol),
        realizedPnl: item.realizedPnl === null ? null : item.realizedPnl - (transferred?.rawRealizedPnl ?? 0),
        countedRealizedPnl: item.countedRealizedPnl === null ? null : item.countedRealizedPnl - (transferred?.countedRealizedPnl ?? 0),
        ...(usesSaleFxLocks ? { countedRealizedPnlCny: item.countedRealizedPnlCny == null ? null : item.countedRealizedPnlCny - (transferred?.countedRealizedPnlCny ?? 0) } : {}),
        ...(usesSaleFxLocks ? {
          buyValueCny: item.closedBuyValueCny == null ? null : item.closedBuyValueCny - (transferred?.buyValueCny ?? 0),
          sellValueCny: item.closedSellValueCny == null ? null : item.closedSellValueCny - (transferred?.rawSellValueCny ?? 0),
          realizedPnlCny: item.realizedPnlCny == null ? null : item.realizedPnlCny - (transferred?.rawRealizedPnlCny ?? 0),
          fxLocked: item.closedFxLocked,
          fxLockedAt: item.fxLockedAt,
        } : {}),
      };
    });
  const costValue = cnySummary.costValue;
  const realizedPnl = visibleParticipations.reduce<number | null>((total, item) => {
    if (usesSaleFxLocks) return total === null || item.countedRealizedPnlCny == null ? null : total + item.countedRealizedPnlCny;
    const multiplier = portfolioCashMultiplier(stockCurrency(item.symbol), usdCnyRate, usdtCnyRate);
    return total === null || multiplier === null || item.countedRealizedPnl === null ? null : total + item.countedRealizedPnl * multiplier;
  }, 0);
  const allPositionsPriced = cnySummary.unpricedPositionCount === 0 && !cnySummary.fxUnavailable;
  const marketValue = cnySummary.marketValue;
  const floatingPnl = cnySummary.floatingPnl;
  const quoteDates = positions.map((position) => position.quoteDate).filter((date): date is string => Boolean(date));
  // 实时持仓/资金summary仍按各自最新报价估值，不改变参考押金或冻结/提现口径。
  // R1概览另映射settlementSummary，不允许实时行情带动日结累计回报。
  const valuationDate = allPositionsPriced && quoteDates.length === positions.length
    ? quoteDates.sort().at(-1) || null
    : null;

  const legacyParticipations = visibleParticipations.filter(item => !isCryptoPortfolioSymbol(item.symbol));
  const historicalSymbols = Array.from(new Set(legacyParticipations.map(item => item.symbol)));
  const [priceRows] = historicalSymbols.length > 0
    ? await (conn as any).execute(
      `SELECT symbol, DATE_FORMAT(price_date,'%Y-%m-%d') AS price_date, price,
         DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
       FROM ledger_stock_price_snapshots
       WHERE ledger_id = ? AND category_id = ? AND symbol IN (${historicalSymbols.map(() => '?').join(',')})
       ORDER BY price_date ASC`,
      [STOCK_LEDGER_ID, categoryId, ...historicalSymbols],
    )
    : [[]];
  const [closureRows] = await (conn as any).execute(
    `SELECT c.participation_id, c.sell_event_id, p.lot_id, c.quantity, c.sale_price,
            DATE_FORMAT(e.actual_traded_at, '%Y-%m-%d %H:%i:%s') AS actual_traded_at
     FROM ledger_stock_participation_closures c
     INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
     INNER JOIN ledger_stock_events e ON e.id = c.sell_event_id
     WHERE p.ledger_id = ? AND p.category_id = ? AND p.user_id = ?
       AND e.ledger_id = p.ledger_id AND e.category_id = p.category_id AND e.status = 'active'`,
    [STOCK_LEDGER_ID, categoryId, userId],
  );
  const [newTables] = await (conn as any).execute(
    `SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema = DATABASE()
     AND table_name IN ('ledger_stock_unified_close_prices','ledger_stock_unified_close_category_publications','ledger_stock_unified_close_fx','ledger_crypto_portfolio_daily_snapshots')`,
  );
  const tableNames = new Set((newTables as any[]).map(row => String(row.TABLE_NAME || row.table_name)));
  const [fxRows] = tableNames.has('ledger_stock_unified_close_fx')
    ? await (conn as any).execute(
      `SELECT DATE_FORMAT(snapshot_date,'%Y-%m-%d') AS snapshot_date, usd_cny_rate, source,
         DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
         DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at
       FROM ledger_stock_unified_close_fx
       WHERE ledger_id = ? AND category_id = ? AND policy_version = ? ORDER BY snapshot_date ASC`,
      [STOCK_LEDGER_ID, categoryId, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION],
    ) : [[]];
  const [unifiedRows] = tableNames.has('ledger_stock_unified_close_prices') && historicalSymbols.length > 0
    ? await (conn as any).execute(
      `SELECT symbol, DATE_FORMAT(session_date,'%Y-%m-%d') AS price_date, price,
         DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at, source
       FROM ledger_stock_unified_close_prices
       WHERE ledger_id = ? AND category_id = ?
         AND source IN ('unified_close_yahoo','unified_close_tushare','unified_close_sina')
         AND symbol IN (${historicalSymbols.map(() => '?').join(',')})`,
      [STOCK_LEDGER_ID, categoryId, ...historicalSymbols],
    ) : [[]];
  const [publicationRows] = tableNames.has('ledger_stock_unified_close_category_publications')
    ? await (conn as any).execute(
      `SELECT DATE_FORMAT(snapshot_date,'%Y-%m-%d') AS snapshot_date, usd_cny_rate FROM ledger_stock_unified_close_category_publications
       WHERE ledger_id = ? AND category_id = ?
         AND policy_version IN (CONCAT('cn-us-regular-close-v1:', snapshot_date), CONCAT('cn-day-us-overnight-1505-v1:', snapshot_date))
         ORDER BY snapshot_date ASC, CASE WHEN policy_version LIKE 'cn-day-us-overnight-1505-v1:%' THEN 1 ELSE 0 END ASC`,
      [STOCK_LEDGER_ID, categoryId],
    ) : [[]];
  const historicalQuotes: MemberCalendarQuote[] = [...(priceRows as any[]).filter(row => stockMarket(String(row.symbol)) === 'A')
    .map(row => ({ ...row, source: 'price_snapshot' })), ...(unifiedRows as any[])].map(row => ({
      symbol: String(row.symbol), price: numberValue(row.price), priceDate: normalizeStoredDate(row.price_date) || '',
      capturedAt: toBeijingWallClockIso(row.captured_at), source: String(row.source),
    }));
  const legacyDailySnapshots = buildMemberStockCalendar({
    participations: legacyParticipations.map(p => ({ ...p, openedAt: p.openedAtEvidence })),
    downsideRules,
    downsideMemberEpochs: memberEpochs,
    closures: await mapCountedMemberCalendarClosures(conn, categoryId, closureRows as any[], legacyParticipations, downsideRules),
    transferClosures,
    quotes: historicalQuotes,
    candidateDates: (priceRows as any[]).map(row => normalizeStoredDate(row.price_date) || ''),
    fx: (fxRows as any[]).map(row => ({
      snapshotDate: normalizeStoredDate(row.snapshot_date) || '',
      usdCnyRate: row.usd_cny_rate == null ? null : numberValue(row.usd_cny_rate),
      source: row.source == null ? null : String(row.source),
      asOf: row.quote_as_of == null ? null : toBeijingWallClockIso(row.quote_as_of),
      lockedAt: row.locked_at == null ? null : toBeijingWallClockIso(row.locked_at),
    })),
  });
  const memberCryptoStartDate = memberCryptoParticipationStartDate(rows as any[], today, transferClosures);
  const categoryCryptoActivationDate = memberCryptoStartDate
    ? await getCryptoPortfolioActivationDate(categoryId, conn) : null;
  // Category publication remains tag-wide; this member switches only at their first real crypto participation.
  const memberActivationDate = memberCryptoStartDate && categoryCryptoActivationDate
    ? [memberCryptoStartDate, categoryCryptoActivationDate].sort().at(-1)! : memberCryptoStartDate;
  const cryptoActivationDate = memberActivationDate && memberActivationDate <= today ? memberActivationDate : null;
  const settlementPolicy = cryptoActivationDate ? 'mixed-crypto-natural-day' as const : 'stock-trading-day' as const;
  const dailySnapshots = mergeCryptoPortfolioCalendarSnapshots(legacyDailySnapshots,
    cryptoActivationDate ? await readCryptoPortfolioCalendar(categoryId, userId, new Date(), conn,
      createCryptoDerivedSnapshotStore(conn, CRYPTO_PORTFOLIO_POLICY_VERSION)) : [], cryptoActivationDate);
  const latestSnapshot = dailySnapshots[dailySnapshots.length - 1] || null;
  const priorSnapshot = dailySnapshots.length > 1 ? dailySnapshots[dailySnapshots.length - 2] : null;
  const dailyChange = latestSnapshot?.dailyPnl ?? null;
  const dailyChangePercent = dailyChange !== null && priorSnapshot && priorSnapshot.costValue !== null && Math.abs(priorSnapshot.costValue) > EPSILON
    ? dailyChange / priorSnapshot.costValue
    : null;
  const result = {
    positions,
    closedLots,
    participations,
    isEligible: visibleParticipations.length > 0,
    startDate: visibleParticipations.map((item) => item.startDate).sort()[0] || null,
    dailySnapshots: dailySnapshots.slice().reverse(),
    rawSummary: { reportingCurrency: 'CNY' as const, ...rawCnySummary, currencySummaries: summarizePositionsByCurrency(positions) },
    settlementSummary: { ...memberCalendarSettlementSummary(dailySnapshots, { settlementPolicy }), userTagOverrideVersion },
    summary: {
      userTagOverrideVersion,
      reportingCurrency: 'CNY' as const,
      usdCnyRate: usdCnyRate > 0 ? usdCnyRate : null,
      usdtCnyRate,
      marketValue,
      costValue,
      floatingPnl,
      realizedPnl,
      totalPnl: floatingPnl === null || realizedPnl === null ? null : floatingPnl + realizedPnl,
      positionCount: positions.length,
      unpricedPositionCount: cnySummary.unpricedPositionCount,
      currencySummaries,
      isMixedCurrency,
      dailyChange,
      dailyChangePercent,
      dailyChangeReady: latestSnapshot?.dailyPnlReady ?? false,
      dailyChangeDate: latestSnapshot?.snapshotDate ?? null,
      previousDate: latestSnapshot?.previousDate ?? null,
      latestSnapshot,
      priorSnapshot,
      valuationDate,
      awaitingFirstClose: positions.length > 0 && !dailySnapshots.some(snapshot => snapshot.ready),
    },
  };
  {
    r1MemberPresentationRows.set(result, participations.map(item => {
      const pending = item.startDate > today;
      const closed = portfolioQuantityIsEmpty(item.symbol, item.remainingQuantity);
      return { id: item.id, symbol: item.symbol, stockName: item.stockName, currency: item.currency,
        quantity: pending ? 0 : item.remainingQuantity, allocatedQuantity: item.allocatedQuantity - item.transferOutQuantity,
        allocationRatio: item.allocationRatio, startDate: item.startDate,
        status: pending ? 'pending' : closed ? 'closed' : item.pauseDate && item.pauseDate <= today ? 'paused' : 'active',
        ...r1PnlSummary(pending || closed ? 0 : r1FloatingByParticipation.get(item.id), pending ? 0 : item.countedRealizedPnl),
        ...(usesSaleFxLocks ? { realizedPnlCny: pending ? 0 : item.countedRealizedPnlCny ?? null } : {}) };
    }));
  }
  return result;
}

async function readCountedNativeParticipationAmounts(conn: any, categoryId: number, userId: number | undefined, globalRules: StockLotDownsideRule[], knownOverrides?: readonly UserTagDownsideOverride[], knownTransfers?: readonly StockTransferClosure[]) {
  const amounts = new Map<number, number | null>();
  const transferClosures = knownTransfers ?? await readStockTransferClosures(conn, STOCK_LEDGER_ID, categoryId, userId);
  const transfers = aggregateTransferClosuresByParticipation(transferClosures);
  if (!globalRules.length && !isStockUserDownsideExemptSelection(globalRules) && !transfers.size) return amounts;
  const overrides = knownOverrides ?? await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID, userId);
  const sales = globalRules.length ? await readStockLotDownsideSales(conn, STOCK_LEDGER_ID, categoryId) : [];
  const epochs = globalRules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId, userId) : [];
  const [rows] = await conn.execute(`SELECT c.participation_id,c.sell_event_id,c.quantity,c.sale_price,p.lot_id,p.entry_price,p.user_id,p.allocated_quantity,
    DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at,l.symbol,
    DATE_FORMAT(COALESCE(p.start_date,DATE(l.opened_at)),'%Y-%m-%d') AS start_date
    FROM ledger_stock_participation_closures c INNER JOIN ledger_stock_lot_participations p ON p.id=c.participation_id
    INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
    INNER JOIN ledger_stock_events e ON e.id=c.sell_event_id AND e.ledger_id=p.ledger_id AND e.category_id=p.category_id AND e.status='active'
    WHERE p.ledger_id=? AND p.category_id=?${userId === undefined ? '' : ' AND p.user_id=?'}`,
  [STOCK_LEDGER_ID, categoryId, ...(userId === undefined ? [] : [userId])]);
  for (const row of rows) {
    const rules = isStockUserDownsideExemptSelection(globalRules) ? globalRules : stockUserDownsideRules(globalRules, overrides, Number(row.user_id), categoryId);
    const userEpochs = isStockUserDownsideExemptSelection(rules) ? [] : epochs;
    const sale = sales.find(s => s.lotId === Number(row.lot_id) && s.eventId === Number(row.sell_event_id));
    const entry = calendarSourceNumber(row.entry_price);
    const id = Number(row.participation_id);
    const actualAt = toBeijingWallClockIso(row.actual_traded_at) || sale?.effectiveAt || '';
    const carry = resolvedDownsideMemberOffset({ lotId: Number(row.lot_id), participationId: id, symbol: String(row.symbol),
      entryRawPrice: calendarSourceNumber(row.entry_price),
      transferEntryAt: transferParticipationEntryAt(row, String(row.symbol), transferClosures),
      startDate: String(row.start_date), assignedAt: toBeijingWallClockIso(row.assigned_at), rules, epochs: userEpochs, asOf: actualAt });
    const price = countedDownsideSalePrice(rules, Number(row.lot_id), calendarSourceNumber(row.sale_price), actualAt, sale);
    if (carry === null || price === null || !Number.isFinite(entry) || !Number.isFinite(calendarSourceNumber(row.quantity)) || amounts.get(id) === null) { amounts.set(id, null); continue; }
    const value = calendarSourceNumber(row.quantity) * (entry - (price - carry));
    amounts.set(id, (amounts.get(id) ?? 0) + value);
  }
  transfers.forEach((transfer, id) => amounts.set(id, amounts.get(id) === null ? null : (amounts.get(id) ?? 0) + transfer.countedRealizedPnl));
  return amounts;
}

async function mapCountedMemberCalendarClosures(conn: any, categoryId: number, rows: any[], participations: any[], rules: StockLotDownsideRule[]) {
  const sales = rules.length ? await readStockLotDownsideSales(conn, STOCK_LEDGER_ID, categoryId) : [];
  const epochs = rules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId) : [];
  return rows.filter(row => participations.some(p => p.id === Number(row.participation_id))).map(row => {
    const p = participations.find(item => item.id === Number(row.participation_id));
    const sale = sales.find(s => s.lotId === p.lotId && s.eventId === Number(row.sell_event_id));
    const actualAt = toBeijingWallClockIso(row.actual_traded_at) || sale?.effectiveAt || '';
    const entryCarry = resolvedDownsideMemberOffset({ lotId: p.lotId, participationId: p.id, symbol: p.symbol,
      startDate: p.startDate, assignedAt: p.assignedAt, entryRawPrice: p.entryPrice, transferEntryAt: p.transferEntryAt, rules, epochs, asOf: actualAt });
    const counted = countedDownsideSalePrice(rules, p.lotId, calendarSourceNumber(row.sale_price), actualAt, sale);
    return { participationId: p.id, quantity: calendarSourceNumber(row.quantity), salePrice: calendarSourceNumber(row.sale_price),
      actualAt,
      ...(rules.some(r => r.lotId === p.lotId) ? { countedSalePrice: entryCarry === null || counted === null ? null : counted - entryCarry } : {}),
      closeDate: marketSessionDateFromBeijingTradeTimestamp(row.actual_traded_at, stockMarket(p.symbol) as 'A' | 'US') || '' };
  });
}

async function getCachedMemberStockPortfolio(categoryId: number, userId: number, knownOverrides?: readonly UserTagDownsideOverride[]) {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const overrides = knownOverrides ?? await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID, userId);
  return readShortLivedCache(
    memberPortfolioReadCache,
    `${categoryId}:${userId}:${stockUserTagOverridesFingerprint(overrides, categoryId)}`,
    () => buildMemberStockPortfolio(categoryId, userId, overrides, conn),
  );
}

/** 缺表仅返回空观察配置；任何观察读取都不能通过 ensure 执行 DDL。 */
async function stockObservationTableExists(conn: any): Promise<boolean> {
  const [rows] = await conn.execute(
    `SELECT TABLE_NAME FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = 'ledger_stock_lot_observations' LIMIT 1`,
  );
  return (rows as any[]).length > 0;
}

async function getStockLotObservations(ledgerId: number, categoryId: number, userId?: number): Promise<StockLotObservation[]> {
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  if (!await stockObservationTableExists(conn)) return [];
  const [rows] = await (conn as any).execute(
    `SELECT o.lot_id, o.user_id, o.enabled, o.quantity, o.entry_price,
            DATE_FORMAT(o.start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(o.pause_date, '%Y-%m-%d') AS pause_date,
            o.assigned_by, o.created_at, o.updated_at,
            l.symbol, l.stock_name, l.initial_quantity,
            COALESCE(sales.sold_quantity, 0) AS sold_quantity,
            sales.sold_value, sales.sold_at,
            DATE_FORMAT(sales.sold_at, '%Y-%m-%d') AS sold_date
     FROM ledger_stock_lot_observations o
     INNER JOIN ledger_stock_lots l ON l.id = o.lot_id AND l.ledger_id = o.ledger_id AND l.category_id = o.category_id
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id AND opening_event.status = 'active'
     LEFT JOIN (
       SELECT a.lot_id, SUM(a.quantity) AS sold_quantity,
              CASE WHEN SUM(CASE WHEN e.execution_price IS NULL OR e.execution_price < 0 THEN 1 ELSE 0 END) > 0
                THEN NULL ELSE SUM(a.quantity * e.execution_price) END AS sold_value,
              MAX(COALESCE(e.actual_traded_at, e.server_registered_at)) AS sold_at
       FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_events e ON e.id = a.event_id
       WHERE e.ledger_id = ? AND e.category_id = ? AND e.status = 'active' AND e.event_type IN ('reduce','sell')
       GROUP BY a.lot_id
     ) sales ON sales.lot_id = l.id
     WHERE o.ledger_id = ? AND o.category_id = ?${userId === undefined ? '' : ' AND o.user_id = ? AND o.enabled = 1 AND o.quantity > 0'}
     ORDER BY o.start_date ASC, o.lot_id ASC, o.user_id ASC`,
    [ledgerId, categoryId, ledgerId, categoryId, ...(userId === undefined ? [] : [userId])],
  );
  return (rows as any[]).map((row) => {
    const initialQuantity = numberValue(row.initial_quantity);
    const soldQuantity = numberValue(row.sold_quantity);
    const lotCurrentQuantity = portfolioRemainingQuantity(String(row.symbol), initialQuantity, soldQuantity);
    return {
      lotId: Number(row.lot_id), userId: Number(row.user_id), enabled: Number(row.enabled) === 1,
      quantity: numberValue(row.quantity), entryPrice: numberValue(row.entry_price), startDate: String(row.start_date),
      pauseDate: normalizeStoredDate(row.pause_date),
      assignedBy: Number(row.assigned_by), createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at),
      symbol: String(row.symbol), stockName: String(row.stock_name), initialQuantity,
      lotCurrentQuantity: portfolioQuantityIsEmpty(row.symbol, lotCurrentQuantity) ? 0 : lotCurrentQuantity,
      soldQuantity,
      soldValue: row.sold_value === null || row.sold_value === undefined ? null : Number(row.sold_value),
      soldAt: row.sold_at ? toIso(row.sold_at) : null, soldDate: row.sold_date || null,
    };
  });
}

function toStockObservationQuote(
  symbol: string,
  quoteMap: Record<string, StoredQuote>,
  referenceQuotes: Record<string, StoredQuote>,
  storedQuotes: Record<string, StoredQuote>,
  intradayQuotes: Record<string, StoredQuote>,
): StockObservationQuote | null {
  const quote = quoteMap[symbol];
  if (!quote) return null;
  return {
    price: quote.price, updatedAt: quote.updatedAt || null, priceDate: quote.priceDate || null,
    source: quote.source ?? (quote === intradayQuotes[symbol] ? 'intraday'
      : quote === storedQuotes[symbol] ? 'close' : quote === referenceQuotes[symbol] ? 'reference' : 'unavailable'),
  };
}

type PortfolioObservationHolding = Omit<StockObservationHolding, 'currency'> & { currency: 'CNY' | 'USD' | 'USDT'; market: 'A' | 'US' | 'CRYPTO' };
function buildPortfolioObservationHolding(observation: StockLotObservation, quote: StockObservationQuote | null, today: string): PortfolioObservationHolding | null {
  const holding = buildStockObservationHolding(observation, quote, today);
  return holding ? { ...holding, currency: stockCurrency(observation.symbol), market: stockMarket(observation.symbol) } : null;
}

function summarizePortfolioObservationHoldings(holdings: PortfolioObservationHolding[]) {
  // 股票原有空/混币/暂停/未来观察合同保持不变；USDT独立同币种汇总。
  const summarize = (rows: PortfolioObservationHolding[]) => summarizeStockObservationHoldings(rows as StockObservationHolding[]);
  const effective = holdings.filter((row) => row.status !== 'pending');
  const currencySummaries = (['CNY', 'USD', 'USDT'] as const).flatMap((currency) => {
    const rows = effective.filter((row) => row.currency === currency);
    if (!rows.length) return [];
    const summary = summarize(rows.map((row) => ({ ...row, currency: 'CNY' })));
    const { reportingCurrency: _reporting, isMixedCurrency: _mixed, currencySummaries: _currencies, ...values } = summary;
    return [{ ...values, currency }];
  });
  const totals = summarize(holdings.map((row) => ({ ...row, currency: 'CNY' })));
  const mixed = currencySummaries.length > 1;
  return { ...totals, reportingCurrency: currencySummaries.length === 1 ? currencySummaries[0].currency : null,
    isMixedCurrency: mixed, currencySummaries,
    costValue: mixed ? null : totals.costValue, marketValue: mixed ? null : totals.marketValue,
    floatingPnl: mixed ? null : totals.floatingPnl, closedPnl: mixed ? null : totals.closedPnl, totalPnl: mixed ? null : totals.totalPnl };
}

export type StockObservationPauseContext = {
  pauseDate: string;
  observationValuation: StockObservationValuation;
  quote: StockObservationQuote | null;
};

/**
 * 仅SELECT：供已授权观察沙箱预览调用（路由仍须校验批次所属标签和管理员权限）。
 * 返回as-of原批次数量/截至当日售出及已存历史报价；不可用于真实资金结算。
 * 空/未来暂停应由调用方继续使用matrix.observationValuation及实时quote。
 */
export async function getStockObservationPauseContext(lotId: number, pauseDate: string): Promise<StockObservationPauseContext | null> {
  if (!Number.isSafeInteger(lotId) || lotId <= 0) throw new Error("持仓编号无效");
  validateStockObservationStartDate(pauseDate);
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT l.id, l.category_id, l.symbol, l.initial_quantity,
            COALESCE(SUM(CASE WHEN e.id IS NOT NULL THEN a.quantity ELSE 0 END), 0) AS sold_quantity,
            CASE WHEN SUM(CASE WHEN e.id IS NOT NULL AND (e.execution_price IS NULL OR e.execution_price < 0)
              THEN 1 ELSE 0 END) > 0 THEN NULL ELSE SUM(CASE WHEN e.id IS NOT NULL THEN a.quantity * e.execution_price ELSE 0 END) END AS sold_value,
            MAX(COALESCE(e.actual_traded_at, e.server_registered_at)) AS sold_at
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id AND opening_event.status = 'active'
     LEFT JOIN ledger_stock_event_lot_allocations a ON a.lot_id = l.id
     LEFT JOIN ledger_stock_events e ON e.id = a.event_id AND e.ledger_id = l.ledger_id AND e.category_id = l.category_id
       AND e.status = 'active' AND e.event_type IN ('reduce','sell')
       AND COALESCE(e.actual_traded_at, e.server_registered_at) < DATE_ADD(?, INTERVAL 1 DAY)
     WHERE l.id = ? AND l.ledger_id = ?
     GROUP BY l.id`,
    [pauseDate, lotId, STOCK_LEDGER_ID],
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  const initialQuantity = numberValue(row.initial_quantity);
  const soldQuantity = numberValue(row.sold_quantity);
  const remaining = portfolioRemainingQuantity(String(row.symbol), initialQuantity, soldQuantity);
  const observationValuation: StockObservationValuation = {
    initialQuantity, lotCurrentQuantity: portfolioQuantityIsEmpty(row.symbol, remaining) ? 0 : remaining, soldQuantity,
    soldValue: row.sold_value === null || row.sold_value === undefined ? null : Number(row.sold_value),
    soldAt: row.sold_at ? toIso(row.sold_at) : null,
    soldDate: row.sold_at ? normalizeStoredDate(row.sold_at) : null,
  };
  if (observationValuation.lotCurrentQuantity === 0) return { pauseDate, observationValuation, quote: null };
  const categoryId = Number(row.category_id);
  const symbol = String(row.symbol);
  // 数字币历史证据由独立日结策略提供；股票旧审计/收盘绝不能冒充币价。
  if (isCryptoPortfolioSymbol(symbol)) return { pauseDate, observationValuation, quote: null };
  const archivedQuotes = await getArchivedQuotesAsOf(categoryId, [symbol], pauseDate);
  if (archivedQuotes[symbol]) {
    return { pauseDate, observationValuation, quote: toStockObservationQuote(symbol, archivedQuotes, {}, {}, {}) };
  }
  // 旧历史没有archive时只安全读取尚未被覆写的旧快照/审计，不回填、不使用未来行情。
  const [referenceQuotes, storedQuotes, intradayQuotes] = await Promise.all([
    getLatestReferenceQuotes(categoryId, pauseDate),
    getLatestQuotes(categoryId, [symbol], pauseDate),
    getLatestIntradayQuotes(categoryId, [symbol], pauseDate),
  ]);
  const safeMaps = [referenceQuotes, storedQuotes, intradayQuotes].map((map) => Object.fromEntries(
    Object.entries(map).filter(([, quote]) => isQuoteAtOrBefore(quote, pauseDate)),
  ));
  const quoteMap = mergeLatestQuoteMaps(...safeMaps);
  const quote = toStockObservationQuote(symbol, quoteMap, referenceQuotes, storedQuotes, intradayQuotes);
  return { pauseDate, observationValuation, quote };
}

async function getStockObservationPauseContexts(observations: readonly StockLotObservation[], today: string) {
  const contexts = new Map<string, StockObservationPauseContext | null>();
  const requests = new Map<string, { lotId: number; pauseDate: string }>();
  for (const observation of observations) {
    if (observation.pauseDate && observation.pauseDate <= today && observation.startDate <= today) {
      requests.set(`${observation.lotId}:${observation.pauseDate}`, { lotId: observation.lotId, pauseDate: observation.pauseDate });
    }
  }
  await Promise.all(Array.from(requests, async ([key, request]) => {
    contexts.set(key, await getStockObservationPauseContext(request.lotId, request.pauseDate));
  }));
  return contexts;
}

/**
 * 本人独立观察组合；即使没有实际获配份额也能读取。不调用真实 eligibility/portfolio，
 * 不生成 snapshot/closure，不刷新或写入行情。管理员查看其他用户须由路由单独授权。
 */
export async function getMyStockTagObservationPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input, false);
  return buildMyStockTagObservationPortfolio(access, input.userId);
}

async function buildMyStockTagObservationPortfolio(access: Access, userId: number) {
  const observations = await getStockLotObservations(access.ledgerId, access.categoryId, userId);
  const today = beijingDate();
  const pauseContexts = await getStockObservationPauseContexts(observations, today);
  // 全平仓不读取实时行情，仅以实际批次卖出加权价冻结观察回报。
  const symbols = Array.from(new Set(observations.filter((item) => item.lotCurrentQuantity > 0
    && (!item.pauseDate || item.pauseDate > today)).map((item) => item.symbol)));
  const [referenceQuotes, storedQuotes, intradayQuotes, cryptoQuotes] = await Promise.all([
    getLatestReferenceQuotes(access.categoryId),
    getLatestQuotes(access.categoryId, symbols),
    getLatestIntradayQuotes(access.categoryId, symbols),
    getLiveCryptoQuotes(symbols, { directFallback: true }),
  ]);
  const quoteMap = mergeLivePortfolioQuoteMaps(cryptoQuotes, referenceQuotes, storedQuotes, intradayQuotes);
  const holdings: PortfolioObservationHolding[] = observations.flatMap((item) => {
    const context = pauseContexts.get(`${item.lotId}:${item.pauseDate}`);
    const paused = item.startDate <= today && !!item.pauseDate && item.pauseDate <= today;
    // 缺失as-of批次时不借用未来售出数据；不伪造观察已结束或零估值。
    if (paused && !context) throw new Error("观察暂停估值批次不可用，请刷新后重试");
    const holding = buildPortfolioObservationHolding(context ? { ...item, ...context.observationValuation } : item,
      paused ? context?.quote ?? null : toStockObservationQuote(item.symbol, quoteMap, referenceQuotes, storedQuotes, intradayQuotes), today);
    return holding ? [holding] : [];
  });
  const result = {
    ...access,
    viewerUserId: userId,
    accountingMode: "stock_portfolio" as const,
    observationView: true as const,
    holdings,
    summary: summarizePortfolioObservationHoldings(holdings),
  };
  {
    r1ObservationPresentationRows.set(result, holdings.map(holding => {
      const source = observations.find(row => row.lotId === holding.lotId)!;
      return { id: holding.lotId, symbol: holding.symbol, stockName: holding.stockName, currency: holding.currency,
        quantity: holding.currentQuantity, allocatedQuantity: holding.quantity,
        allocationRatio: source.initialQuantity > 0 ? holding.quantity / source.initialQuantity : 0,
        startDate: holding.startDate, status: holding.status === 'partial_closed' ? 'active' : holding.status,
        ...r1PnlSummary(holding.floatingPnl, holding.closedPnl) };
    }));
  }
  return result;
}

/** R1安全展示读：授权每次直读，只有已算缓存可复用；不经被封堵的raw导出。 */
export async function getMyR1AiParticipationPortfolio(input: R1StockPresentationInput): Promise<R1AiParticipationPortfolio> {
  const state = await readR1StockPresentationState(input);
  if (!state.isMember) throw new Error('您不是此账本的成员');
  if (!state.context.aiEnabled && !state.context.canManage) throw new Error('R1 AI展示尚未开启');
  const access = { ledgerId: 37, categoryId: input.categoryId, categoryName: state.categoryName, canEdit: state.context.canManage };
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const [portfolio, observation, recordedMargins] = await Promise.all([
    getCachedMemberStockPortfolio(input.categoryId, input.userId),
    buildMyStockTagObservationPortfolio(access, input.userId),
    readR1RecordedMargins(conn, state.balances, state.categoryName, input.userId),
  ]);
  if (!portfolio.isEligible && !observation.holdings.length && !state.context.canManage) throw new Error('该股票标签尚未对您开放');
  const participations = r1MemberPresentationRows.get(portfolio);
  if (!participations) throw new Error('R1参与展示计算不可用');
  const projected = projectR1AiPortfolio({ context: state.context, portfolio, participations, recordedMargins,
    observation: observation.holdings.length ? { summary: observation.summary,
      participations: r1ObservationPresentationRows.get(observation) ?? [] } : null });
  if (isR1StockSaleFxScope(input.ledgerId, input.categoryId)) {
    // Extend the existing safe DTO with exactly one authorized actual-participation amount.
    // Never spread raw rows, prices, lock timestamps, account data or observation evidence.
    const frozenById = new Map(participations.map(row => [row.id, row.realizedPnlCny]));
    for (const row of projected.participations) {
      const frozen = frozenById.get(row.id);
      row.realizedPnlCny = typeof frozen === 'number' && Number.isFinite(frozen) ? frozen : null;
    }
  }
  return projected;
}

/** 内部安全目录：授权每次直读，不返回缓存原组合、项目原名、价格或他人字段。 */
export async function getMyLedger37SafeStockDirectory(input: Ledger37PresentationInput): Promise<Ledger37AiProject[]> {
  const viewer = await readLedger37PresentationState(input);
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.aiEnabled && !viewer.context.canManage) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const [categories] = await conn.execute(
    `SELECT c.id FROM ledger_categories c
     INNER JOIN ledger_members m ON m.ledgerId=c.ledgerId AND m.userId=?
     WHERE c.ledgerId=? AND c.parentId IS NULL AND c.accounting_mode='stock_portfolio'
     ORDER BY c.id`, [input.userId, 37]);
  const projects: Ledger37AiProject[] = [];
  for (const category of categories as any[]) {
    const categoryId = Number(category.id);
    let state: Awaited<ReturnType<typeof readR1StockPresentationState>>;
    try { state = await readR1StockPresentationState({ ...input, categoryId }); }
    catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
    const portfolio = await getCachedMemberStockPortfolio(categoryId, input.userId);
    const access = { ledgerId: 37, categoryId, categoryName: state.categoryName, canEdit: state.context.canManage };
    // 真实eligibility不受观察配置影响；只有合法本人观察才能补充进入安全目录。
    const observation = portfolio.isEligible ? null : await buildMyStockTagObservationPortfolio(access, input.userId);
    if (!portfolio.isEligible && !observation?.holdings.length) continue;
    const recordedMargins = await readR1RecordedMargins(conn, state.balances, state.categoryName, input.userId);
    projects.push({ categoryId, displayName: `股票项目${categoryId}`, kind: 'stock',
      summary: r1PnlSummary(portfolio.summary.floatingPnl, portfolio.summary.realizedPnl),
      receivedDividends: null, recordedMargins, startDate: portfolio.startDate ?? observation?.holdings[0]?.startDate ?? null });
  }
  return projects;
}

type Ledger37StockPoolPart = {
  lots: Array<{ symbol: string; stockName: string; currency: StockPoolRow['currency']; currentQuantity: number }>;
  participations: R1AiParticipationRow[];
  usdCnyRate: number | null;
  usdtCnyRate: number | null;
};

/** 与AI页面live USD/CNY一致；不能使用price-scanner中的默认6.7或陈旧quote。 */
async function readLedger37StockPoolUsdCnyRate(): Promise<number | null> {
  try {
    const quote = await getLiveStockUsdCnyQuote();
    return quote?.pair === 'USD/CNY' && quote.stale === false
      && typeof quote.rate === 'number' && Number.isFinite(quote.rate) && quote.rate > 0 ? quote.rate : null;
  } catch { return null; }
}

/** 先同币种合计native已算收益，再按该组合FX换算。未知具有传播性；绝不反转收益符号。 */
function mergeLedger37AiStockPool(parts: Ledger37StockPoolPart[]): StockPoolRow[] {
  const stocks = new Map<string, StockPoolRow>();
  const keyOf = (symbol: string, currency: StockPoolRow['currency']) => JSON.stringify([symbol, currency]);
  const sumFinite = (a: number | null, b: number | null): number | null => {
    if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) return null;
    const sum = a + b;
    return Number.isFinite(sum) ? sum : null;
  };
  for (const part of parts) {
    const visibleKeys = new Set(part.lots.map(lot => keyOf(lot.symbol, lot.currency)));
    for (const lot of part.lots) {
      const key = keyOf(lot.symbol, lot.currency);
      const current = stocks.get(key);
      if (current) {
        if (lot.currentQuantity > 0) current.status = 'holding';
      } else {
        stocks.set(key, { symbol: lot.symbol, stockName: lot.stockName, currency: lot.currency,
          status: lot.currentQuantity > 0 ? 'holding' : 'closed', pnlCny: null, hasParticipation: false });
      }
    }
    const native = new Map<string, number | null>();
    for (const row of part.participations) {
      const key = keyOf(row.symbol, row.currency);
      // 只认真实获配记录；历史已平仓仍保留。paused实时估值与pending合成零不是可靠真实收益。
      if (!(row.allocatedQuantity > 0) || !visibleKeys.has(key)) continue;
      const pnl = (row.status === 'active' || row.status === 'closed')
        && typeof row.totalPnl === 'number' && Number.isFinite(row.totalPnl) ? row.totalPnl : null;
      native.set(key, sumFinite(native.has(key) ? native.get(key)! : 0, pnl));
    }
    for (const [key, nativePnl] of Array.from(native.entries())) {
      const stock = stocks.get(key)!;
      const multiplier = portfolioCashMultiplier(stock.currency, part.usdCnyRate, part.usdtCnyRate);
      const converted = nativePnl === null || multiplier === null ? null : nativePnl * multiplier;
      stock.pnlCny = sumFinite(stock.hasParticipation ? stock.pnlCny : 0, converted);
      stock.hasParticipation = true;
    }
  }
  return Array.from(stocks.values()).sort((a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency));
}

/** AI选股池：每次重验全局/逐标签权限，元数据仅SELECT；私有缓存绝不作为raw DTO导出。 */
export async function getMyLedger37AiStockPool(input: Ledger37PresentationInput): Promise<Ledger37AiStockPool> {
  const viewer = await readLedger37PresentationState(input);
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.aiEnabled && !viewer.context.canManage) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const [categories] = await conn.execute(
    `SELECT c.id FROM ledger_categories c
     INNER JOIN ledger_members m ON m.ledgerId=c.ledgerId AND m.userId=?
     WHERE c.ledgerId=? AND c.parentId IS NULL AND c.accounting_mode='stock_portfolio'
     ORDER BY c.id`, [input.userId, 37]);
  const parts: Ledger37StockPoolPart[] = [];
  let requiredCapitalCny: number | null = null;
  for (const category of categories as any[]) {
    const categoryId = Number(category.id);
    let state: Awaited<ReturnType<typeof readR1StockPresentationState>>;
    try { state = await readR1StockPresentationState({ ...input, categoryId }, conn); }
    catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
    if (!state.isMember) throw new Error('您不是此账本的成员');
    if (!state.context.aiEnabled && !state.context.canManage) throw new Error('账本AI展示尚未开启');
    let lots: any[];
    try {
      // schema无currency/current_quantity列；仅有效开仓及有效卖出分配决定全批次状态（含平仓历史）。
      const [lotRows] = await conn.execute(
        `SELECT l.symbol, l.stock_name,
          GREATEST(0, l.initial_quantity - COALESCE((
            SELECT SUM(a.quantity) FROM ledger_stock_event_lot_allocations a
            INNER JOIN ledger_stock_events sale ON sale.id=a.event_id
              AND sale.ledger_id=l.ledger_id AND sale.category_id=l.category_id
              AND sale.status='active' AND sale.event_type IN ('reduce','sell')
            WHERE a.lot_id=l.id
          ), 0)) AS current_quantity
         FROM ledger_stock_lots l
         INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
           AND opening.ledger_id=l.ledger_id AND opening.category_id=l.category_id AND opening.status='active'
         WHERE l.ledger_id=? AND l.category_id=? ORDER BY l.id`, [37, categoryId]);
      lots = lotRows as any[];
    } catch (error) {
      if ((error as { code?: string })?.code === 'ER_NO_SUCH_TABLE') throw new Error('AI选股池不可用：股票批次数据表尚未就绪');
      throw error;
    }
    const metadata = lots.map(row => {
      const symbol = normalizeSymbol(row.symbol);
      if (typeof row.stock_name !== 'string' || !row.stock_name.trim()) throw new Error('AI选股池股票名称无效');
      const currentQuantity = calendarSourceNumber(row.current_quantity);
      if (!Number.isFinite(currentQuantity) || currentQuantity < 0) throw new Error('AI选股池持仓状态不可用');
      return { symbol, stockName: row.stock_name, currency: stockCurrency(symbol), currentQuantity };
    });
    const portfolio = await getCachedMemberStockPortfolio(categoryId, input.userId);
    const participations = r1MemberPresentationRows.get(portfolio);
    if (!participations) throw new Error('R1参与展示计算不可用');
    if (categoryId === R1_STOCK_CATEGORY_ID) {
      // Exactly the existing personal R1 top-summary basis. Do not substitute
      // source-wide/raw snapshot values, P/L, observations or recorded deposits.
      const marketValue = portfolio.summary.marketValue;
      const amount = typeof marketValue === 'number' && Number.isFinite(marketValue) && marketValue >= 0
        ? marketValue * 0.2 : null;
      requiredCapitalCny = amount !== null && Number.isFinite(amount) ? amount : null;
    }
    parts.push({ lots: metadata, participations, usdCnyRate: null, usdtCnyRate: null });
  }
  const symbols = parts.flatMap(part => part.lots.map(lot => lot.symbol));
  const [usdCnyRate, usdtCnyRate] = await Promise.all([
    symbols.some(symbol => stockCurrency(symbol) === 'USD') ? readLedger37StockPoolUsdCnyRate() : Promise.resolve(null),
    readLiveUsdtCnyRate(symbols),
  ]);
  for (const part of parts) {
    part.usdCnyRate = usdCnyRate;
    part.usdtCnyRate = usdtCnyRate;
  }
  const stocks = mergeLedger37AiStockPool(parts);
  const participated = stocks.filter(stock => stock.hasParticipation);
  // 本次完整个人净值披露的服务端时间：包括已结束收益，不是行情日或15:05冻结净值。
  // 未参与目录行不参与验证；任何真实参与未知/nonfinite都不能出具披露时间。
  const disclosedAt = participated.length > 0 && participated.every(stock =>
    typeof stock.pnlCny === 'number' && Number.isFinite(stock.pnlCny)) ? new Date().toISOString() : null;
  // Display conversion only; keep the personal CNY P/L and disclosure accounting unchanged.
  const disclosureUsdCnyRate = disclosedAt ? usdCnyRate ?? await readLedger37StockPoolUsdCnyRate() : null;
  const capitalUsdCnyRate = requiredCapitalCny !== null
    ? disclosureUsdCnyRate ?? usdCnyRate ?? await readLedger37StockPoolUsdCnyRate() : null;
  return { viewerUserId: input.userId, aiEnabled: viewer.context.aiEnabled, stocks, disclosedAt, disclosureUsdCnyRate,
    requiredCapitalCny, capitalUsdCnyRate };
}

/** Current market valuation only; never a 15:05 historical calendar reconstruction.
 * SELECT existing securities quotes, fresh crypto spot and one live USD/CNY leg.
 * No buy/reference-price fallback, historical backfill, DDL or DB writes.
 * Caller has already proven identity and scope; quantities remain the caller's
 * exact real current allocations (or source lots for the existing R1 route). */
async function readLedger37LiveHoldingValuation(current: Ledger37ValuationPosition[]) {
  const categories = Array.from(new Set(current.map(row => row.categoryId)));
  const symbols = Array.from(new Set(current.map(row => row.symbol)));
  let stockMaps: Array<Record<string, StoredQuote>>;
  let cryptoQuotes: Record<string, StoredQuote>;
  let usdFx: Awaited<ReturnType<typeof getLiveStockUsdCnyQuote>>;
  try {
    [stockMaps, cryptoQuotes, usdFx] = await Promise.all([
      Promise.all(categories.map(async categoryId => {
        const categorySymbols = current.filter(row => row.categoryId === categoryId).map(row => row.symbol);
        const maps = await Promise.all([getLatestQuotes(categoryId, categorySymbols), getLatestIntradayQuotes(categoryId, categorySymbols)]);
        return maps;
      })).then(maps => maps.flat()),
      getLiveCryptoQuotes(symbols, { directFallback: true }),
      getLiveStockUsdCnyQuote(),
    ]);
  } catch (error) {
    if (['ER_NO_SUCH_TABLE', 'ER_TABLEACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes((error as { code?: string })?.code || '')) return null;
    throw error;
  }
  const now = Date.now();
  const valid = (map: Record<string, StoredQuote>): Record<string, StoredQuote> => {
    const result: Record<string, StoredQuote> = {};
    for (const [symbol, quote] of Object.entries(map)) {
      if (symbol === quote.symbol && isLedger37LiveHoldingQuoteValid(quote, now)) result[symbol] = quote;
    }
    return result;
  };
  // Filter future/bad candidates BEFORE merging so the newest VALID real quote wins.
  const quotes = mergeLivePortfolioQuoteMaps(valid(cryptoQuotes), ...stockMaps.map(valid));
  return valueLedger37LiveHoldings({ current, quotes, usdFx, conversionPolicy: USDT_USD_PARITY_POLICY, now });
}

/**
 * R1 source-wide current holdings, NOT member allocations or participation.
 * Revalidates strict global member/AI identity before aggregate SELECTs.
 * Quantities stay exact decimal strings. Securities-only retains unified-close
 * archive proofs; mixed crypto uses current latest real market quotes and the
 * shared live accounting FX, independent of the 15:05 historical calendar.
 * No historical backfill, lazy DDL or DB write.
 * No category/lot/order/member identifier, price or cost leaves this function.
 */
export async function getMyLedger37R1HoldingSnapshot(input: Ledger37PresentationInput): Promise<{
  viewerUserId: number; aiEnabled: boolean;
  holdings: import('../shared/ledger37-ai-holdings').Ledger37HoldingPosition[];
  valuationAsOf: string | null; reportingCurrency: 'CNY' | 'USD' | 'USDT' | null;
}> {
  const viewer = await readLedger37PresentationState(input);
  if (input.ledgerId !== 37 || viewer.context.ledgerId !== 37 || viewer.context.viewerUserId !== input.userId) throw new Error('持仓展示身份不匹配');
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.viewer || viewer.context.viewer.userId !== input.userId) throw new Error('持仓展示用户档案无效');
  const canPreview = !input.isViewingAs && viewer.context.canManage;
  if (!viewer.context.aiEnabled && !canPreview) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  // CAST prevents mysql2 decimalNumbers/Number precision loss. Category remains
  // an internal evidence key only. Global authorization grants source-level
  // holdings, independent of personal project visibility or allocations.
  const [rows] = await conn.execute(
    `SELECT current_lots.category_id, current_lots.symbol, MAX(current_lots.stock_name) AS stock_name,
       CAST(SUM(current_lots.remaining_quantity) AS CHAR) AS shares
     FROM (
       SELECT l.category_id, l.symbol, l.stock_name,
         GREATEST(0, l.initial_quantity - COALESCE((
           SELECT SUM(a.quantity) FROM ledger_stock_event_lot_allocations a
           INNER JOIN ledger_stock_events sale ON sale.id=a.event_id
             AND sale.ledger_id=l.ledger_id AND sale.category_id=l.category_id
             AND sale.status='active' AND sale.event_type IN ('reduce','sell')
           WHERE a.lot_id=l.id
         ), 0)) AS remaining_quantity
       FROM ledger_stock_lots l
       INNER JOIN ledger_categories c ON c.id=l.category_id AND c.ledgerId=l.ledger_id
         AND c.parentId IS NULL AND c.accounting_mode='stock_portfolio'
       INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
         AND opening.ledger_id=l.ledger_id AND opening.category_id=l.category_id AND opening.status='active'
       WHERE l.ledger_id=?
     ) current_lots GROUP BY current_lots.category_id, current_lots.symbol
     ORDER BY current_lots.symbol, current_lots.category_id`, [37]);
  const scale = BigInt('100000000'), zero = BigInt('0');
  const exactDecimal = (value: unknown): bigint | null => {
    if (typeof value !== 'string' || !/^\d{1,65}(?:\.\d{1,8})?$/.test(value)) return null;
    const parts = value.split('.');
    return BigInt(parts[0]) * scale + BigInt((parts[1] || '').padEnd(8, '0'));
  };
  const decimalString = (value: bigint): string => {
    const fraction = String(value % scale).padStart(8, '0').replace(/0+$/, '');
    return String(value / scale) + (fraction ? `.${fraction}` : '');
  };
  const merged = new Map<string, { symbol: string; stockName: string; currency: 'CNY' | 'USD' | 'USDT'; shares: bigint }>();
  const current: Array<{ categoryId: number; symbol: string; currency: 'CNY' | 'USD' | 'USDT'; shares: bigint }> = [];
  for (const row of rows as any[]) {
    const symbol = normalizeSymbol(row.symbol), currency = stockCurrency(symbol);
    const shares = exactDecimal(row.shares), categoryId = Number(row.category_id);
    if (shares === null || !Number.isSafeInteger(categoryId) || categoryId <= 0) throw new Error('R1合并持仓数量不可用');
    if (shares === zero) continue;
    if (typeof row.stock_name !== 'string' || !row.stock_name.trim()) throw new Error('R1合并持仓股票名称无效');
    const key = JSON.stringify([symbol, currency]), previous = merged.get(key);
    if (previous) previous.shares += shares;
    else merged.set(key, { symbol, stockName: row.stock_name, currency, shares });
    current.push({ categoryId, symbol, currency, shares });
  }
  const holdings = Array.from(merged.values()).map(row => ({ symbol: row.symbol, stockName: row.stockName,
    currency: row.currency, shares: decimalString(row.shares), weightPct: null as number | null }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency));
  const result = { viewerUserId: input.userId, aiEnabled: viewer.context.aiEnabled, holdings,
    valuationAsOf: null as string | null, reportingCurrency: null as 'CNY' | 'USD' | 'USDT' | null };
  if (!current.length) return result;
  if (current.some(row => row.currency === 'USDT')) {
    const valuation = await readLedger37LiveHoldingValuation(current);
    if (!valuation) return result;
    const values = holdings.map(holding => valuation.values.get(ledger37HoldingKey(holding.symbol, holding.currency))!);
    const weights = ledger37HoldingWeights(values);
    if (!weights) return result;
    holdings.forEach((holding, index) => { holding.weightPct = weights[index]; });
    result.valuationAsOf = valuation.valuationAsOf;
    result.reportingCurrency = valuation.reportingCurrency;
    return result;
  }
  const snapshotDate = getUnifiedStockCloseSnapshotDate(), usSession = getOvernightUsSessionDate(snapshotDate);
  if (!usSession) return result;
  const categories = Array.from(new Set(current.map(row => row.categoryId)));
  const currencies = Array.from(new Set(current.map(row => row.currency)));
  const reportingCurrency = currencies.length === 1 ? currencies[0] : 'CNY';
  const missingEvidenceTable = (error: unknown): boolean =>
    ['ER_NO_SUCH_TABLE', 'ER_TABLEACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes((error as { code?: string })?.code || '');
  let quoteRows: any[], fxRows: any[] = [];
  try {
    const [quotes] = await conn.execute(
      `SELECT category_id, symbol, CAST(price AS CHAR) AS price, currency, source,
         DATE_FORMAT(session_date,'%Y-%m-%d') AS session_date,
         DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
       FROM ledger_stock_unified_close_prices WHERE ledger_id=?
         AND category_id IN (${categories.map(() => '?').join(',')}) AND session_date IN (?,?)`,
      [37, ...categories, snapshotDate, usSession]);
    quoteRows = quotes as any[];
    if (currencies.length > 1) {
      const [fx] = await conn.execute(
        `SELECT category_id, CAST(usd_cny_rate AS CHAR) AS usd_cny_rate, source,
           DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
           DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at
         FROM ledger_stock_unified_close_fx WHERE ledger_id=?
           AND category_id IN (${categories.map(() => '?').join(',')}) AND snapshot_date=? AND policy_version=?`,
        [37, ...categories, snapshotDate, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION]);
      fxRows = fx as any[];
    }
  } catch (error) {
    if (missingEvidenceTable(error)) return result;
    throw error;
  }
  let commonFx: bigint | null = null;
  if (currencies.length > 1) {
    const cutoff = Date.parse(`${snapshotDate}T15:05:00+08:00`);
    for (const categoryId of Array.from(new Set(current.filter(row => row.currency === 'USD').map(row => row.categoryId)))) {
      const proofs = fxRows.filter(row => Number(row.category_id) === categoryId);
      if (proofs.length !== 1) return result;
      const fx = proofs[0], rate = exactDecimal(fx.usd_cny_rate);
      const quoteAt = Date.parse(toBeijingWallClockIso(fx.quote_as_of)), lockedAt = Date.parse(toBeijingWallClockIso(fx.locked_at));
      if (rate === null || rate <= zero || !['yahoo_usdcny_5m', 'sina_usdcny'].includes(fx.source)
        || !Number.isFinite(quoteAt) || quoteAt > cutoff || cutoff - quoteAt > 30 * 60_000 || lockedAt !== cutoff
        || (commonFx !== null && commonFx !== rate)) return result;
      commonFx = rate;
    }
  }
  const values = new Map<string, bigint>(), prices = new Map<string, bigint>();
  let total = zero;
  for (const row of current) {
    const expectedDate = row.currency === 'USD' ? usSession : snapshotDate;
    const proofs = quoteRows.filter(quote => Number(quote.category_id) === row.categoryId
      && quote.symbol === row.symbol && quote.session_date === expectedDate);
    if (!proofs.length) return result;
    let price: bigint | null = null;
    for (const quote of proofs) {
      const candidate = exactDecimal(quote.price), capturedAt = toBeijingWallClockIso(quote.captured_at);
      if (candidate === null || candidate <= zero || quote.currency !== row.currency
        || !['unified_close_yahoo', 'unified_close_tushare', 'unified_close_sina'].includes(quote.source)
        || !isTrustedMemberCalendarClose({ symbol: row.symbol, price: Number(quote.price), priceDate: expectedDate, capturedAt, source: quote.source })
        || Date.parse(capturedAt) > Date.now()
        || (price !== null && price !== candidate)) return result;
      price = candidate;
    }
    const key = JSON.stringify([row.symbol, row.currency]);
    // Never combine conflicting project quotes for the same instrument.
    if (prices.has(key) && prices.get(key) !== price) return result;
    prices.set(key, price!);
    const multiplier = row.currency === 'USD' && currencies.length > 1 ? commonFx : scale;
    if (multiplier === null) return result;
    const value = row.shares * price! * multiplier;
    values.set(key, (values.get(key) || zero) + value);
    total += value;
  }
  if (total <= zero) return result;
  for (const holding of holdings) {
    const value = values.get(JSON.stringify([holding.symbol, holding.currency]));
    const weight = value === undefined ? NaN : Number(value) / Number(total) * 100;
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) return result;
  }
  // Assign only after the whole denominator is verified; no partial weights.
  for (const holding of holdings) holding.weightPct = Number(values.get(JSON.stringify([holding.symbol, holding.currency]))!) / Number(total) * 100;
  result.valuationAsOf = snapshotDate;
  result.reportingCurrency = reportingCurrency;
  return result;
}

/**
 * Effective member's proven, per-sale closures. Independent of current remaining
 * allocations and valuation: fully ended / zero-allocated history is not lost.
 * Reuses the member snapshot's global identity, category visibility and effective
 * start checks; enabled observation accounts never supply real trading history.
 * Only SELECT; no prices, quantities or private evidence identifiers leave here.
 */
export async function getMyLedger37MemberClosedTrades(input: Ledger37PresentationInput): Promise<{
  viewerUserId: number; aiEnabled: boolean;
  closedTrades: import('../shared/ledger37-ai-holdings').Ledger37HoldingClosedTrade[];
}> {
  const viewer = await readLedger37PresentationState(input);
  if (input.ledgerId !== 37 || viewer.context.ledgerId !== 37 || viewer.context.viewerUserId !== input.userId) throw new Error('持仓展示身份不匹配');
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.viewer || viewer.context.viewer.userId !== input.userId) throw new Error('持仓展示用户档案无效');
  const canPreview = !input.isViewingAs && viewer.context.canManage;
  if (!viewer.context.aiEnabled && !canPreview) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const today = beijingDate();
  const observationTableExists = await stockObservationTableExists(conn);
  const observationGuard = observationTableExists ? `
       AND NOT EXISTS (SELECT 1 FROM ledger_stock_lot_observations o
         WHERE o.ledger_id=p.ledger_id AND o.category_id=p.category_id
           AND o.lot_id=p.lot_id AND o.user_id=p.user_id AND o.enabled=1)` : '';
  // The closure and matching sale-to-lot allocation are both required. Never
  // infer this member's closure from a source-wide sale or an absent association.
  const scopeJoins = `
     FROM ledger_stock_participation_closures c
     INNER JOIN ledger_stock_lot_participations p ON p.id=c.participation_id
     INNER JOIN ledger_categories category ON category.id=p.category_id AND category.ledgerId=p.ledger_id
       AND category.parentId IS NULL AND category.accounting_mode='stock_portfolio'
     INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
     INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
       AND opening.ledger_id=p.ledger_id AND opening.category_id=p.category_id
       AND opening.symbol=l.symbol AND opening.status='active' AND opening.event_type IN ('buy','add')
     INNER JOIN ledger_stock_events sale ON sale.id=c.sell_event_id
       AND sale.ledger_id=p.ledger_id AND sale.category_id=p.category_id
       AND sale.symbol=l.symbol AND sale.status='active' AND sale.event_type IN ('reduce','sell') AND sale.quantity>0
     INNER JOIN ledger_stock_event_lot_allocations a ON a.event_id=c.sell_event_id AND a.lot_id=l.id AND a.quantity>0
     WHERE p.ledger_id=? AND p.user_id=? AND c.quantity>0
       AND COALESCE(p.start_date, DATE(l.opened_at), ?) <= ?${observationGuard}`;
  const [categoryRows] = await conn.execute(
    `SELECT DISTINCT p.category_id AS id${scopeJoins} ORDER BY p.category_id`, [37, input.userId, today, today]);
  const allowedCategories: number[] = [];
  for (const category of categoryRows as any[]) {
    const categoryId = Number(category.id);
    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) throw new Error('个人交易类别不可用');
    let state: Awaited<ReturnType<typeof readR1StockPresentationState>>;
    try { state = await readR1StockPresentationState({ ...input, categoryId }, conn); }
    catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
    if (state.context.ledgerId !== 37 || state.context.viewerUserId !== input.userId || state.context.categoryId !== categoryId) throw new Error('持仓展示身份不匹配');
    if (!state.isMember) throw new Error('您不是此账本的成员');
    if (state.context.aiEnabled !== viewer.context.aiEnabled) throw new Error('持仓展示AI状态已变化，请重试');
    if (!state.context.aiEnabled && (!canPreview || !state.context.canManage)) throw new Error('账本AI展示尚未开启');
    if (!allowedCategories.includes(categoryId)) allowedCategories.push(categoryId);
  }
  const result = { viewerUserId: input.userId, aiEnabled: viewer.context.aiEnabled,
    closedTrades: [] as import('../shared/ledger37-ai-holdings').Ledger37HoldingClosedTrade[] };
  if (!allowedCategories.length) return result;
  const [rows] = await conn.execute(
    `SELECT p.category_id, p.ledger_id, p.user_id, l.symbol, l.stock_name,
       CAST(c.quantity AS CHAR) AS closed_quantity,
       DATE_FORMAT(opening.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS opening_actual_traded_at,
       DATE_FORMAT(l.opened_at,'%Y-%m-%d %H:%i:%s') AS opened_at,
       DATE_FORMAT(sale.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS closing_actual_traded_at
     ${scopeJoins}
       AND p.category_id IN (${allowedCategories.map(() => '?').join(',')})
     ORDER BY sale.actual_traded_at DESC, sale.id DESC, c.id DESC`, [37, input.userId, today, today, ...allowedCategories]);
  const validDay = (day: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(`${day}T00:00:00Z`))
    && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
  const tradeDate = (value: unknown): string | null => {
    if (value instanceof Date) {
      if (!Number.isFinite(value.getTime())) return null;
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
      const day = `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`;
      return validDay(day) ? day : null;
    }
    if (typeof value !== 'string') return null;
    const raw = value.trim();
    // DATE_FORMAT above returns Beijing DATETIME wall clock, not UTC. Explicit
    // offsets (e.g. offline fixtures) are converted to the Beijing calendar day.
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) {
      if (!validDay(raw.slice(0, 10))) return null;
      const ms = Date.parse(raw);
      if (!Number.isFinite(ms)) return null;
      const day = new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
      return validDay(day) ? day : null;
    }
    const match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec(raw);
    if (!match || !validDay(match[1]) || (match[2] !== undefined
      && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] || 0) > 59))) return null;
    return match[1];
  };
  for (const row of rows as any[]) {
    if (Number(row.ledger_id) !== 37 || Number(row.user_id) !== input.userId
      || !allowedCategories.includes(Number(row.category_id))) throw new Error('个人交易类别越权');
    // Exact positivity check through 18dp; never floating-point conversion.
    if (typeof row.closed_quantity !== 'string' || !/^-?\d{1,65}(?:\.\d{1,18})?$/.test(row.closed_quantity)) throw new Error('个人交易数量不可用');
    if (row.closed_quantity.startsWith('-') || !/[1-9]/.test(row.closed_quantity)) continue;
    const symbol = normalizeSymbol(row.symbol);
    if (typeof row.stock_name !== 'string' || !row.stock_name.trim()) throw new Error('个人交易股票名称无效');
    // opened_at is saved from the lot's actual buy time. The existing event schema
    // has no business_date; closures.closed_at defaults to registration time and
    // is NOT trade evidence. Unknown sale actual_traded_at must remain null.
    result.closedTrades.push({ symbol, stockName: row.stock_name,
      openedDate: tradeDate(row.opening_actual_traded_at) || tradeDate(row.opened_at),
      closedDate: tradeDate(row.closing_actual_traded_at) });
  }
  return result;
}

/**
 * Proven member allocation and per-sale changes, not source-wide buy/sell events.
 * A participation proves one allocation (new), even after remaining reaches zero.
 * Mutable allocated_quantity / updated_at cannot reconstruct interim deltas: do
 * not invent increase events. Internal evidence dates/IDs only order the events;
 * the public projection contains symbol, stockName, action and coarse month only;
 * it never exposes days/time/quantities/private IDs. Pure SELECT.
 */
export async function getMyLedger37MemberPositionChanges(input: Ledger37PresentationInput): Promise<{
  viewerUserId: number; aiEnabled: boolean;
  positionChanges: import('../shared/ledger37-ai-holdings').Ledger37HoldingPositionChange[];
}> {
  const viewer = await readLedger37PresentationState(input);
  if (input.ledgerId !== 37 || viewer.context.ledgerId !== 37 || viewer.context.viewerUserId !== input.userId) throw new Error('持仓展示身份不匹配');
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.viewer || viewer.context.viewer.userId !== input.userId) throw new Error('持仓展示用户档案无效');
  const canPreview = !input.isViewingAs && viewer.context.canManage;
  if (!viewer.context.aiEnabled && !canPreview) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const today = beijingDate();
  const observationTableExists = await stockObservationTableExists(conn);
  const observationGuard = observationTableExists ? `
       AND NOT EXISTS (SELECT 1 FROM ledger_stock_lot_observations o
         WHERE o.ledger_id=p.ledger_id AND o.category_id=p.category_id
           AND o.lot_id=p.lot_id AND o.user_id=p.user_id AND o.enabled=1)` : '';
  const scopeJoins = `
     FROM ledger_stock_lot_participations p
     INNER JOIN ledger_categories category ON category.id=p.category_id AND category.ledgerId=p.ledger_id
       AND category.parentId IS NULL AND category.accounting_mode='stock_portfolio'
     INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
     INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
       AND opening.ledger_id=p.ledger_id AND opening.category_id=p.category_id
       AND opening.symbol=l.symbol AND opening.status='active' AND opening.event_type IN ('buy','add')`;
  // Missing start evidence is not replaced with today. Remaining/pause dates do
  // not establish a new allocation or a sale and therefore are not predicates.
  const scopeWhere = `
     WHERE p.ledger_id=? AND p.user_id=? AND p.allocated_quantity>0
       AND COALESCE(p.start_date, DATE(l.opened_at)) <= ?${observationGuard}`;
  const [categoryRows] = await conn.execute(
    `SELECT DISTINCT p.category_id AS id${scopeJoins}${scopeWhere} ORDER BY p.category_id`, [37, input.userId, today]);
  const allowedCategories: number[] = [];
  for (const category of categoryRows as any[]) {
    const categoryId = Number(category.id);
    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) throw new Error('个人交易类别不可用');
    if (allowedCategories.includes(categoryId)) continue;
    let state: Awaited<ReturnType<typeof readR1StockPresentationState>>;
    try { state = await readR1StockPresentationState({ ...input, categoryId }, conn); }
    catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
    if (state.context.ledgerId !== 37 || state.context.viewerUserId !== input.userId || state.context.categoryId !== categoryId) throw new Error('持仓展示身份不匹配');
    if (!state.isMember) throw new Error('您不是此账本的成员');
    if (state.context.aiEnabled !== viewer.context.aiEnabled) throw new Error('持仓展示AI状态已变化，请重试');
    if (!state.context.aiEnabled && (!canPreview || !state.context.canManage)) throw new Error('账本AI展示尚未开启');
    allowedCategories.push(categoryId);
  }
  const result = { viewerUserId: input.userId, aiEnabled: viewer.context.aiEnabled,
    positionChanges: [] as import('../shared/ledger37-ai-holdings').Ledger37HoldingPositionChange[] };
  if (!allowedCategories.length) return result;
  const categoryGuard = ` AND p.category_id IN (${allowedCategories.map(() => '?').join(',')})`;
  const projection = `p.category_id, p.ledger_id, p.user_id, l.symbol, l.stock_name,
       DATE_FORMAT(p.start_date,'%Y-%m-%d') AS start_date,
       DATE_FORMAT(l.opened_at,'%Y-%m-%d %H:%i:%s') AS opened_at,
       CAST(p.id AS CHAR) AS participation_id`;
  const parameters = [37, input.userId, today, ...allowedCategories];
  const [rows] = await conn.execute(
    `SELECT ${projection}, 'new' AS action, CAST(p.allocated_quantity AS CHAR) AS event_quantity,
       DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS event_at,
       CAST(p.id AS CHAR) AS event_order_id, CAST(p.id AS CHAR) AS event_id
     ${scopeJoins}${scopeWhere}${categoryGuard}
     UNION ALL
     SELECT ${projection}, 'decrease' AS action, CAST(c.quantity AS CHAR) AS event_quantity,
       DATE_FORMAT(sale.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS event_at,
       CAST(sale.id AS CHAR) AS event_order_id, CAST(c.id AS CHAR) AS event_id
     ${scopeJoins}
     INNER JOIN ledger_stock_participation_closures c ON c.participation_id=p.id AND c.quantity>0
     INNER JOIN ledger_stock_events sale ON sale.id=c.sell_event_id
       AND sale.ledger_id=p.ledger_id AND sale.category_id=p.category_id
       AND sale.symbol=l.symbol AND sale.status='active' AND sale.event_type IN ('reduce','sell') AND sale.quantity>0
     INNER JOIN ledger_stock_event_lot_allocations a ON a.event_id=c.sell_event_id AND a.lot_id=l.id AND a.quantity>0
     ${scopeWhere}${categoryGuard}`, [...parameters, ...parameters]);
  const validDay = (day: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(`${day}T00:00:00Z`))
    && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
  const evidenceTime = (value: unknown): number | null => {
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
    if (typeof value !== 'string') return null;
    const raw = value.trim();
    const match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(raw);
    if (!match || !validDay(match[1]) || (match[2] !== undefined
      && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] || 0) > 59))
      || (match[5] && match[2] === undefined)) return null;
    const wallClock = raw.replace(' ', 'T');
    const ms = Date.parse(match[5] ? wallClock : `${wallClock.length === 10 ? `${wallClock}T00:00:00` : wallClock}+08:00`);
    return Number.isFinite(ms) ? ms : null;
  };
  const evidenceId = (value: unknown): string => {
    if (typeof value !== 'string' || !/^\d{1,65}$/.test(value) || !/[1-9]/.test(value)) throw new Error('个人交易证据不可用');
    return value.replace(/^0+/, '');
  };
  const compareId = (a: string, b: string): number => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  const events: Array<{ change: import('../shared/ledger37-ai-holdings').Ledger37HoldingPositionChange;
    time: number | null; categoryId: number; participationId: string; orderId: string; eventId: string }> = [];
  for (const row of rows as any[]) {
    const categoryId = Number(row.category_id);
    if (Number(row.ledger_id) !== 37 || Number(row.user_id) !== input.userId || !allowedCategories.includes(categoryId)) throw new Error('个人交易类别越权');
    if (row.action !== 'new' && row.action !== 'decrease') throw new Error('个人交易动作不可用');
    // CAST decimal strings checked exactly, with no floating point/epsilon loss.
    if (typeof row.event_quantity !== 'string' || !/^-?\d{1,65}(?:\.\d{1,18})?$/.test(row.event_quantity)) throw new Error('个人交易数量不可用');
    if (row.event_quantity.startsWith('-') || !/[1-9]/.test(row.event_quantity)) continue;
    const openedAt = evidenceTime(row.opened_at), startAt = evidenceTime(row.start_date);
    // The SQL DATE scope is repeated defensively for malformed offline/driver data.
    if (row.start_date != null && startAt === null) continue;
    const effectiveStart = startAt ?? openedAt;
    if (effectiveStart === null || new Date(effectiveStart + 8 * 60 * 60 * 1000).toISOString().slice(0, 10) > today) continue;
    const symbol = normalizeSymbol(row.symbol);
    if (typeof row.stock_name !== 'string' || !row.stock_name.trim()) throw new Error('个人交易股票名称无效');
    const actualTime = evidenceTime(row.event_at);
    events.push({ change: { symbol, stockName: row.stock_name, action: row.action },
      time: row.action === 'new' ? actualTime ?? startAt ?? openedAt : actualTime,
      categoryId, participationId: evidenceId(row.participation_id),
      orderId: evidenceId(row.event_order_id), eventId: evidenceId(row.event_id) });
  }
  // Newest proven time first; unknown times last with stable exact-ID ordering.
  // UNION ALL retains every sale and every lot allocation, including same-symbol
  // duplicates. Nothing is grouped, truncated, or given a made-up snapshot date.
  events.sort((a, b) => (a.time === null ? (b.time === null ? 0 : 1) : b.time === null ? -1 : b.time - a.time)
    || (a.change.action === b.change.action ? 0 : a.change.action === 'decrease' ? -1 : 1)
    || a.categoryId - b.categoryId || compareId(b.orderId, a.orderId)
    || compareId(b.eventId, a.eventId) || compareId(b.participationId, a.participationId));
  result.positionChanges = events.map(event => ({
    ...event.change,
    month: event.time === null
      ? null
      : new Date(event.time + 8 * 60 * 60 * 1000).toISOString().slice(0, 7),
  }));
  return result;
}

/**
 * Effective member's real remaining allocations only, never source-wide lots.
 * Global and each category's pure read authorization precede the holdings read.
 * Exact decimal valuation: stock-only retains archived close + FX rules; mixed
 * crypto uses latest actual quotes + one live accounting USD/CNY (USDT=USD).
 * all values and weights stay unknown unless the whole personal denominator is
 * trustworthy. No observation quantity, buy-reference fallback, historical
 * calendar mutation, migration or funds calculation.
 */
export async function getMyLedger37MemberHoldingSnapshot(input: Ledger37PresentationInput): Promise<{
  viewerUserId: number; aiEnabled: boolean;
  holdings: import('../shared/ledger37-ai-holdings').Ledger37HoldingPosition[];
  valuationAsOf: string | null; reportingCurrency: 'CNY' | 'USD' | 'USDT' | null;
}> {
  const viewer = await readLedger37PresentationState(input);
  if (input.ledgerId !== 37 || viewer.context.ledgerId !== 37 || viewer.context.viewerUserId !== input.userId) throw new Error('持仓展示身份不匹配');
  if (!viewer.isMember) throw new Error('您不是此账本的成员');
  if (!viewer.context.viewer || viewer.context.viewer.userId !== input.userId) throw new Error('持仓展示用户档案无效');
  const canPreview = !input.isViewingAs && viewer.context.canManage;
  if (!viewer.context.aiEnabled && !canPreview) throw new Error('账本AI展示尚未开启');
  const conn = await getDbConnection();
  if (!conn) throw new Error('数据库连接不可用');
  const today = beijingDate();
  const [categoryRows] = await conn.execute(
    `SELECT DISTINCT p.category_id AS id FROM ledger_stock_lot_participations p
     INNER JOIN ledger_categories c ON c.id=p.category_id AND c.ledgerId=p.ledger_id
       AND c.parentId IS NULL AND c.accounting_mode='stock_portfolio'
     INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
     INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
       AND opening.ledger_id=p.ledger_id AND opening.category_id=p.category_id AND opening.status='active'
     WHERE p.ledger_id=? AND p.user_id=? AND p.allocated_quantity>0 AND p.remaining_quantity>0
       AND COALESCE(p.start_date, DATE(l.opened_at), ?) <= ? ORDER BY p.category_id`, [37, input.userId, today, today]);
  const allowedCategories: number[] = [];
  for (const category of categoryRows as any[]) {
    const categoryId = Number(category.id);
    if (!Number.isSafeInteger(categoryId) || categoryId <= 0) throw new Error('个人持仓类别不可用');
    let state: Awaited<ReturnType<typeof readR1StockPresentationState>>;
    try { state = await readR1StockPresentationState({ ...input, categoryId }, conn); }
    catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
    if (state.context.ledgerId !== 37 || state.context.viewerUserId !== input.userId || state.context.categoryId !== categoryId) throw new Error('持仓展示身份不匹配');
    if (!state.isMember) throw new Error('您不是此账本的成员');
    if (state.context.aiEnabled !== viewer.context.aiEnabled) throw new Error('持仓展示AI状态已变化，请重试');
    if (!state.context.aiEnabled && (!canPreview || !state.context.canManage)) throw new Error('账本AI展示尚未开启');
    if (!allowedCategories.includes(categoryId)) allowedCategories.push(categoryId);
  }
  const holdings: Array<import('../shared/ledger37-ai-holdings').Ledger37HoldingPosition & {
    marketValue: { amount: string; currency: 'CNY' | 'USD' | 'USDT'; asOf: string } | null;
    quote: import('../shared/ledger37-ai-holdings').Ledger37HoldingQuote | null;
  }> = [];
  const result = { viewerUserId: input.userId, aiEnabled: viewer.context.aiEnabled, holdings,
    valuationAsOf: null as string | null, reportingCurrency: null as 'CNY' | 'USD' | 'USDT' | null };
  if (!allowedCategories.length) return result;
  // Paused real participations still own their remaining shares in the existing
  // member portfolio. Do not interpret pause_date as a sale or frozen price.
  const [rows] = await conn.execute(
    `SELECT p.category_id, l.symbol, MAX(l.stock_name) AS stock_name,
       CAST(SUM(p.remaining_quantity) AS CHAR) AS shares
     FROM ledger_stock_lot_participations p
     INNER JOIN ledger_categories c ON c.id=p.category_id AND c.ledgerId=p.ledger_id
       AND c.parentId IS NULL AND c.accounting_mode='stock_portfolio'
     INNER JOIN ledger_stock_lots l ON l.id=p.lot_id AND l.ledger_id=p.ledger_id AND l.category_id=p.category_id
     INNER JOIN ledger_stock_events opening ON opening.id=l.opened_event_id
       AND opening.ledger_id=p.ledger_id AND opening.category_id=p.category_id AND opening.status='active'
     WHERE p.ledger_id=? AND p.user_id=? AND p.allocated_quantity>0 AND p.remaining_quantity>0
       AND COALESCE(p.start_date, DATE(l.opened_at), ?) <= ?
       AND p.category_id IN (${allowedCategories.map(() => '?').join(',')})
     GROUP BY p.category_id, l.symbol ORDER BY l.symbol, p.category_id`, [37, input.userId, today, today, ...allowedCategories]);
  const scale = BigInt('100000000'), zero = BigInt('0');
  const exactDecimal = (value: unknown): bigint | null => {
    if (typeof value !== 'string' || !/^\d{1,65}(?:\.\d{1,8})?$/.test(value)) return null;
    const parts = value.split('.');
    return BigInt(parts[0]) * scale + BigInt((parts[1] || '').padEnd(8, '0'));
  };
  const decimalString = (value: bigint, unit = scale, digits = 8): string => {
    const fraction = String(value % unit).padStart(digits, '0').replace(/0+$/, '');
    return String(value / unit) + (fraction ? `.${fraction}` : '');
  };
  const merged = new Map<string, { symbol: string; stockName: string; currency: 'CNY' | 'USD' | 'USDT'; shares: bigint }>();
  const current: Array<{ categoryId: number; symbol: string; currency: 'CNY' | 'USD' | 'USDT'; shares: bigint }> = [];
  for (const row of rows as any[]) {
    const categoryId = Number(row.category_id);
    if (!allowedCategories.includes(categoryId)) throw new Error('个人持仓类别越权');
    const symbol = normalizeSymbol(row.symbol), currency = stockCurrency(symbol), shares = exactDecimal(row.shares);
    if (shares === null) throw new Error('个人持仓数量不可用');
    if (shares === zero) continue;
    if (typeof row.stock_name !== 'string' || !row.stock_name.trim()) throw new Error('个人持仓股票名称无效');
    const key = JSON.stringify([symbol, currency]), previous = merged.get(key);
    if (previous) previous.shares += shares;
    else merged.set(key, { symbol, stockName: row.stock_name, currency, shares });
    current.push({ categoryId, symbol, currency, shares });
  }
  holdings.push(...Array.from(merged.values()).map(row => ({ symbol: row.symbol, stockName: row.stockName,
    currency: row.currency, shares: decimalString(row.shares), weightPct: null, marketValue: null, quote: null }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol) || a.currency.localeCompare(b.currency)));
  if (!current.length) return result;
  if (current.some(row => row.currency === 'USDT')) {
    const valuation = await readLedger37LiveHoldingValuation(current);
    if (!valuation) return result;
    const values = holdings.map(holding => valuation.values.get(ledger37HoldingKey(holding.symbol, holding.currency))!);
    const weights = ledger37HoldingWeights(values);
    if (!weights) return result;
    holdings.forEach((holding, index) => {
      holding.weightPct = weights[index];
      holding.marketValue = { amount: ledger37HoldingAmount(values[index], valuation.decimalPlaces),
        currency: valuation.reportingCurrency, asOf: valuation.valuationAsOf };
      holding.quote = valuation.quotes.get(ledger37HoldingKey(holding.symbol, holding.currency))!;
    });
    result.valuationAsOf = valuation.valuationAsOf;
    result.reportingCurrency = valuation.reportingCurrency;
    return result;
  }
  const snapshotDate = getUnifiedStockCloseSnapshotDate(), usSession = getOvernightUsSessionDate(snapshotDate);
  if (!usSession) return result;
  const categories = Array.from(new Set(current.map(row => row.categoryId)));
  const currencies = Array.from(new Set(current.map(row => row.currency)));
  const reportingCurrency = currencies.length === 1 ? currencies[0] : 'CNY';
  const missingEvidenceTable = (error: unknown): boolean =>
    ['ER_NO_SUCH_TABLE', 'ER_TABLEACCESS_DENIED_ERROR', 'ER_COLUMNACCESS_DENIED_ERROR'].includes((error as { code?: string })?.code || '');
  let quoteRows: any[], fxRows: any[] = [];
  try {
    const [quotes] = await conn.execute(
      `SELECT category_id, symbol, CAST(price AS CHAR) AS price, currency, source,
         DATE_FORMAT(session_date,'%Y-%m-%d') AS session_date,
         DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
       FROM ledger_stock_unified_close_prices WHERE ledger_id=?
         AND category_id IN (${categories.map(() => '?').join(',')}) AND session_date IN (?,?)`,
      [37, ...categories, snapshotDate, usSession]);
    quoteRows = quotes as any[];
    if (currencies.length > 1) {
      const [fx] = await conn.execute(
        `SELECT category_id, CAST(usd_cny_rate AS CHAR) AS usd_cny_rate, source,
           DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
           DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at
         FROM ledger_stock_unified_close_fx WHERE ledger_id=?
           AND category_id IN (${categories.map(() => '?').join(',')}) AND snapshot_date=? AND policy_version=?`,
        [37, ...categories, snapshotDate, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION]);
      fxRows = fx as any[];
    }
  } catch (error) {
    if (missingEvidenceTable(error)) return result;
    throw error;
  }
  let commonFx: bigint | null = null;
  if (currencies.length > 1) {
    const cutoff = Date.parse(`${snapshotDate}T15:05:00+08:00`);
    for (const categoryId of Array.from(new Set(current.filter(row => row.currency === 'USD').map(row => row.categoryId)))) {
      const proofs = fxRows.filter(row => Number(row.category_id) === categoryId);
      if (proofs.length !== 1) return result;
      const fx = proofs[0], rate = exactDecimal(fx.usd_cny_rate);
      const quoteAt = Date.parse(toBeijingWallClockIso(fx.quote_as_of)), lockedAt = Date.parse(toBeijingWallClockIso(fx.locked_at));
      if (rate === null || rate <= zero || !['yahoo_usdcny_5m', 'sina_usdcny'].includes(fx.source)
        || !Number.isFinite(quoteAt) || quoteAt > cutoff || cutoff - quoteAt > 30 * 60_000 || lockedAt !== cutoff
        || (commonFx !== null && commonFx !== rate)) return result;
      commonFx = rate;
    }
  }
  const values = new Map<string, bigint>(), prices = new Map<string, bigint>();
  let total = zero;
  for (const row of current) {
    const expectedDate = row.currency === 'USD' ? usSession : snapshotDate;
    const proofs = quoteRows.filter(quote => Number(quote.category_id) === row.categoryId
      && quote.symbol === row.symbol && quote.session_date === expectedDate);
    if (!proofs.length) return result;
    let price: bigint | null = null;
    for (const quote of proofs) {
      const candidate = exactDecimal(quote.price), capturedAt = toBeijingWallClockIso(quote.captured_at);
      if (candidate === null || candidate <= zero || quote.currency !== row.currency
        || !['unified_close_yahoo', 'unified_close_tushare', 'unified_close_sina'].includes(quote.source)
        || !isTrustedMemberCalendarClose({ symbol: row.symbol, price: Number(quote.price), priceDate: expectedDate, capturedAt, source: quote.source })
        || Date.parse(capturedAt) > Date.now()
        || (price !== null && price !== candidate)) return result;
      price = candidate;
    }
    const key = JSON.stringify([row.symbol, row.currency]);
    if (prices.has(key) && prices.get(key) !== price) return result;
    prices.set(key, price!);
    const multiplier = row.currency === 'USD' && currencies.length > 1 ? commonFx : scale;
    if (multiplier === null) return result;
    const value = row.shares * price! * multiplier;
    values.set(key, (values.get(key) || zero) + value);
    total += value;
  }
  if (total <= zero) return result;
  // Bounded fixed-point ratios avoid converting either exact amount to Number.
  // Positive amounts round half up from 24 to at most 18 decimal places.
  const weightUnit = BigInt('1000000000000');
  const amountUnit = BigInt('1000000000000000000'), amountDivisor = BigInt('1000000');
  for (const holding of holdings) {
    const value = values.get(JSON.stringify([holding.symbol, holding.currency]));
    if (value === undefined || value <= zero) return result;
  }
  for (const holding of holdings) {
    const value = values.get(JSON.stringify([holding.symbol, holding.currency]))!;
    holding.weightPct = Number(value * BigInt('100') * weightUnit / total) / Number(weightUnit);
    holding.marketValue = { amount: decimalString((value + amountDivisor / BigInt('2')) / amountDivisor, amountUnit, 18), currency: reportingCurrency, asOf: snapshotDate };
    // Reuse the exact validated native close, not converted value / member shares.
    holding.quote = { amount: decimalString(prices.get(JSON.stringify([holding.symbol, holding.currency]))!),
      currency: holding.currency, asOf: holding.currency === 'USD' ? usSession : snapshotDate };
  }
  result.valuationAsOf = snapshotDate;
  result.reportingCurrency = reportingCurrency;
  return result;
}

/** 观察专属入口目录，不改变真实 getMyStockTagOverview / isEligible。 */
export async function getMyStockTagObservationOverview(input: { ledgerId: number; userId: number; systemRole?: string; isViewingAs?: boolean }) {
  const categories: Array<{ categoryId: number; categoryName: string; holdingCount: number }> = [];
  if (input.ledgerId !== STOCK_LEDGER_ID) return { categories };
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  if (!await stockObservationTableExists(conn)) return { categories };
  const [rows] = await (conn as any).execute(
    `SELECT c.id, c.name, COUNT(DISTINCT o.lot_id) AS holding_count
     FROM ledger_stock_lot_observations o
     INNER JOIN ledger_categories c ON c.id = o.category_id AND c.ledgerId = o.ledger_id
     INNER JOIN ledger_stock_lots l ON l.id = o.lot_id AND l.category_id = o.category_id AND l.ledger_id = o.ledger_id
     INNER JOIN ledger_stock_events e ON e.id = l.opened_event_id AND e.status = 'active'
     WHERE o.ledger_id = ? AND o.user_id = ? AND o.enabled = 1 AND o.quantity > 0
       AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
     GROUP BY c.id, c.name, c.sortOrder ORDER BY c.sortOrder ASC, c.id ASC`,
    [input.ledgerId, input.userId],
  );
  for (const row of rows as any[]) {
    try {
      const categoryId = Number(row.id);
      const state = await readR1StockPresentationState({ ...input, categoryId, ledgerId: 37 });
      const categoryName = state.context.aiEnabled && !state.context.canManage ? `股票项目${categoryId}` : state.categoryName;
      categories.push({ categoryId, categoryName, holdingCount: Number(row.holding_count) });
    } catch (error) {
      if (error instanceof Error && (error.message === "您无权查看此标签" || error.message === "该标签不是股票持仓模式")) continue;
      throw error;
    }
  }
  return { categories };
}

export async function getMyStockTagParticipantPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const cacheKey = `participant:${input.ledgerId}:${input.categoryId}:${input.userId}:${input.isViewingAs ? 1 : 0}`;
  return readTagPortfolioResult(cacheKey, () => loadMyStockTagParticipantPortfolio(input));
}
async function loadMyStockTagParticipantPortfolio(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockPresentationReadAccess(input);
  // 普通成员只读取自己获配批次的估值，不能取得标签完整操作历史。
  const portfolio = await getCachedMemberStockPortfolio(access.categoryId, input.userId);
  if (!portfolio.isEligible && !access.canEdit) throw new Error("该股票标签尚未对您开放");
  return projectLedger37StockReturnDto({
    ...access,
    accountingMode: "stock_portfolio" as const,
    participantView: true,
    ...portfolio,
    history: [] as any[],
  }, { ledgerId: access.ledgerId, canManage: access.canEdit, isViewingAs: input.isViewingAs });
}

/** All immediately-visible stock tags for the effective member, used by 37's overview table. */
async function buildMyStockTagOverview(input: { ledgerId: number; userId: number; systemRole?: string; isViewingAs?: boolean }, knownOverrides?: readonly UserTagDownsideOverride[]) {
  if (input.ledgerId !== STOCK_LEDGER_ID) return [];
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [categoryRows] = await (conn as any).execute(
    `SELECT DISTINCT c.id, c.name, c.sortOrder
     FROM ledger_categories c
     INNER JOIN ledger_stock_lot_participations p ON p.category_id = c.id AND p.user_id = ? AND p.allocated_quantity > 0
     INNER JOIN ledger_stock_lots l ON l.id = p.lot_id
     WHERE c.ledgerId = ? AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
       AND COALESCE(p.start_date, DATE(l.opened_at)) <= ?
     ORDER BY c.sortOrder ASC, c.id ASC`,
    [input.userId, STOCK_LEDGER_ID, beijingDate()],
  );
  const result: any[] = [];
  for (const category of categoryRows as any[]) {
    let access: Access;
    try {
      const state = await readR1StockPresentationState({ ...input, ledgerId: 37, categoryId: Number(category.id) });
      access = { ledgerId: 37, categoryId: Number(category.id), categoryName: state.categoryName, canEdit: state.context.canManage };
    } catch (error) {
      if (error instanceof Error && error.message === "您无权查看此标签") continue;
      throw error;
    }
    const portfolio = await getCachedMemberStockPortfolio(Number(category.id), input.userId, knownOverrides);
    if (!portfolio.isEligible) continue;
    // R1只展示最近已过A交易日15:05的同scope日结；持仓/资金summary仍独立实时估值。
    const points = portfolio.dailySnapshots.slice().reverse().map((snapshot: (typeof portfolio.dailySnapshots)[number]) => ({
      ...snapshot,
      date: snapshot.snapshotDate,
      pnl: snapshot.totalPnl,
    }));
    result.push({
      categoryId: access.categoryId,
      name: access.categoryName,
      startDate: portfolio.startDate,
      summary: portfolio.settlementSummary,
      points,
    });
  }
  return result;
}

/** AI overview keeps only already-authorized PnL and non-sensitive settlement metadata. */
function projectMemberSettlementSnapshotForAi(snapshot: any) {
  return snapshot ? { snapshotDate: snapshot.snapshotDate, ready: snapshot.ready, status: snapshot.status,
    totalPnl: snapshot.totalPnl, floatingPnl: snapshot.floatingPnl, realizedPnl: snapshot.realizedPnl,
    dailyPnl: snapshot.dailyPnl, dailyPnlReady: snapshot.dailyPnlReady,
    previousDate: snapshot.previousDate, policyVersion: snapshot.policyVersion } : null;
}

export async function getMyStockTagOverview(input: { ledgerId: number; userId: number; systemRole?: string; isViewingAs?: boolean }) {
  if (input.ledgerId !== STOCK_LEDGER_ID) return [];
  const context = await getLedger37PresentationContext({ ...input, ledgerId: 37 });
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const overrides = await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID, input.userId);
  const result = await readShortLivedCache(
    memberOverviewReadCache,
    `${input.ledgerId}:${input.userId}:${input.systemRole || ''}:${input.isViewingAs ? 'viewing' : ''}:${stockUserTagOverridesFingerprint(overrides)}`,
    () => buildMyStockTagOverview(input, overrides),
  );
  // 缓存不保存权限；每次重新校验成员可见性，不能从旧缓存恢复已隐藏项目。
  const visible: any[] = [];
  for (const row of result) {
    try {
      await readR1StockPresentationState({ ...input, ledgerId: 37, categoryId: row.categoryId });
      visible.push(row);
    } catch (error) {
      if (error instanceof Error && error.message === '您无权查看此标签') continue;
      throw error;
    }
  }
  if (!context.aiEnabled || context.canManage) return projectLedger37StockReturnDto(visible, {
    ledgerId: input.ledgerId, canManage: context.canManage, isViewingAs: input.isViewingAs,
  });
  return visible.map(row => ({
    categoryId: row.categoryId, name: `股票项目${row.categoryId}`, startDate: row.startDate,
    summary: { floatingPnl: row.summary.floatingPnl, realizedPnl: row.summary.realizedPnl,
      totalPnl: row.summary.totalPnl, dailyChange: row.summary.dailyChange,
      dailyChangePercent: row.summary.dailyChangePercent, dailyChangeReady: row.summary.dailyChangeReady,
      dailyChangeDate: row.summary.dailyChangeDate, previousDate: row.summary.previousDate,
      valuationDate: row.summary.valuationDate, awaitingFirstClose: row.summary.awaitingFirstClose,
      settlementPolicy: row.summary.settlementPolicy, expectedDate: row.summary.expectedDate,
      confirmedTotalPnl: row.summary.confirmedTotalPnl, confirmedAsOf: row.summary.confirmedAsOf,
      lastConfirmedSnapshot: projectMemberSettlementSnapshotForAi(row.summary.lastConfirmedSnapshot) },
    points: row.points.map((point: any) => ({ date: point.date, snapshotDate: point.snapshotDate,
      pnl: point.pnl, totalPnl: point.totalPnl, floatingPnl: point.floatingPnl, realizedPnl: point.realizedPnl,
      dailyPnl: point.dailyPnl, dailyPnlReady: point.dailyPnlReady, ready: point.ready, status: point.status,
      policyVersion: point.policyVersion })),
  }));
}

export async function getStockTagDailySnapshots(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  from?: string;
  to?: string;
}) {
  const cacheKey = `snapshots:${input.ledgerId}:${input.categoryId}:${input.userId}:${input.from ?? ''}:${input.to ?? ''}:${input.isViewingAs ? 1 : 0}`;
  return readTagPortfolioResult(cacheKey, () => loadStockTagDailySnapshots(input));
}
async function loadStockTagDailySnapshots(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  from?: string;
  to?: string;
}) {
  const access = await assertStockPresentationReadAccess(input);
  const presentation = { ledgerId: access.ledgerId, canManage: access.canEdit, isViewingAs: input.isViewingAs };
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const rules = await readStoredStockLotDownsideRules(conn, input.ledgerId, input.categoryId);
  if (rules.some(r => r.startDate)) return projectLedger37StockReturnDto((await readRevisionAwareStockCalendar(input.categoryId))
    .filter(row => (!input.from || row.snapshotDate >= input.from) && (!input.to || row.snapshotDate <= input.to))
    .sort((a, b) => b.snapshotDate.localeCompare(a.snapshotDate)), presentation);
  const params: any[] = [input.categoryId];
  let rangeSql = "";
  if (input.from) { rangeSql += " AND snapshot_date >= ?"; params.push(input.from); }
  if (input.to) { rangeSql += " AND snapshot_date <= ?"; params.push(input.to); }
  const [rows] = await (conn as any).execute(
    `SELECT snapshot_date, market_value, cost_value, floating_pnl, realized_pnl, total_pnl, position_count, captured_at
     FROM ledger_stock_daily_snapshots
     WHERE category_id = ?${rangeSql}
     ORDER BY snapshot_date DESC`,
    params,
  );
  const legacy = (rows as any[]).map((row) => ({
    snapshotDate: normalizeStoredDate(row.snapshot_date) || "",
    marketValue: numberValue(row.market_value),
    costValue: numberValue(row.cost_value),
    floatingPnl: numberValue(row.floating_pnl),
    realizedPnl: numberValue(row.realized_pnl),
    totalPnl: numberValue(row.total_pnl),
    positionCount: Number(row.position_count || 0),
    capturedAt: toIso(row.captured_at),
  }));
  const [tables] = await (conn as any).execute(`SELECT TABLE_NAME FROM information_schema.tables
    WHERE table_schema=DATABASE() AND table_name='ledger_crypto_portfolio_daily_snapshots'`);
  const activationDate = (tables as any[]).length ? await getCryptoPortfolioActivationDate(input.categoryId, conn) : null;
  return projectLedger37StockReturnDto(mergeCryptoPortfolioCalendarSnapshots(legacy,
    activationDate ? await readCryptoPortfolioCalendar(input.categoryId, undefined, new Date(), conn,
    createCryptoDerivedSnapshotStore(conn, CRYPTO_PORTFOLIO_POLICY_VERSION)) : [], activationDate)
    .filter(row => (!input.from || row.snapshotDate >= input.from) && (!input.to || row.snapshotDate <= input.to))
    .sort((left, right) => right.snapshotDate.localeCompare(left.snapshotDate)), presentation);
}

async function verifyStockForTrade(symbol: string) {
  const normalized = normalizeSymbol(symbol);
  if (isCryptoPortfolioSymbol(normalized)) {
    const { results } = await searchCryptoPortfolio(normalized);
    const matched = results.find((row) => row.symbol === normalized && row.market === 'CRYPTO' && row.currency === 'USDT');
    if (!matched) throw new Error('暂时无法核验该数字币现货交易对，请稍后重试');
    const quotes = await getLiveCryptoQuotes([normalized]);
    const quote = quotes[normalized];
    if (!quote) throw new Error('暂时无法取得数字币有效现货参考价，请稍后重试后再登记');
    return { ...matched, latestPrice: quote.price, latestPriceUpdatedAt: quote.updatedAt };
  }
  const market = stockMarket(normalized);
  let matched: Awaited<ReturnType<typeof searchManualStocks>>[number] | undefined;
  if (market === 'A' && /^\d{6}\.(SH|SZ|BJ)$/.test(normalized)) {
    // 新股可能尚未进入新浪建议目录或本地 stock_list；此时直接用精确代码取行情，
    // 不能因为目录未同步而拒绝已经由行情源确认的 A 股。
    const quote = (await fetchIntradayStockQuotes([normalized]))[normalized];
    if (quote) {
      matched = {
        symbol: normalized,
        code: normalized.slice(0, 6),
        name: quote.name || normalized.slice(0, 6),
        market: 'A',
        currency: 'CNY',
        latestPrice: quote.price,
        latestPriceDate: quote.priceDate,
        latestPriceUpdatedAt: quote.updatedAt,
      };
    }
  } else {
    const results = await searchManualStocks(normalized, market as 'A' | 'US');
    matched = results.find((row) => row.symbol === normalized);
  }
  if (!matched) {
    throw new Error("暂时无法核验该股票代码或美股 ticker，请稍后重试");
  }
  if (!matched.latestPrice || matched.latestPrice <= 0 || !matched.latestPriceUpdatedAt) {
    throw new Error("暂时无法取得登记时参考价，请稍后重试后再登记");
  }
  return matched;
}

async function allocateFifo(
  conn: any,
  eventId: number,
  categoryId: number,
  symbol: string,
  quantity: number,
  salePrice: number,
) {
  const lots = await getActiveLots(categoryId, symbol);
  const available = lots.reduce((total, lot) => total + lot.remainingQuantity, 0);
  if (portfolioQuantityExceeds(symbol, quantity - available)) {
    throw new Error(`可用持仓不足：当前最多可减仓 ${available}`);
  }
  let remaining = quantity;
  for (const lot of lots) {
    if (portfolioQuantityIsEmpty(symbol, remaining)) break;
    const allocated = Math.min(remaining, lot.remainingQuantity);
    if (!portfolioQuantityIsEmpty(symbol, allocated)) {
      await conn.execute(
        `INSERT INTO ledger_stock_event_lot_allocations (event_id, lot_id, quantity) VALUES (?, ?, ?)`,
        [eventId, lot.id, allocated],
      );
      await freezePortfolioLotSale(conn, categoryId, lot.id, eventId, salePrice);
      // The same FIFO sell closes participant lots in order. Historical sold parts remain
      // in the closure ledger and cannot later be changed from initial-management settings.
      await closeLotParticipationsFifo(conn, lot.id, eventId, salePrice, allocated, symbol, categoryId);
      remaining = portfolioRemainingQuantity(symbol, remaining, allocated);
    }
  }
}

/** A newly entered sale must close one numbered lot in full; it may not reduce it or spill into another lot. */
async function allocateWholeLot(
  conn: any,
  eventId: number,
  categoryId: number,
  lotId: number,
  symbol: string,
  quantity: number,
  salePrice: number,
) {
  const [lotRows] = await conn.execute(
    `SELECT l.id, l.symbol, l.initial_quantity
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     WHERE l.id = ? AND l.category_id = ? AND opening_event.status = 'active'
     LIMIT 1 FOR UPDATE`,
    [lotId, categoryId],
  );
  const lot = (lotRows as any[])[0];
  if (!lot) throw new Error("所选持仓编号不存在或已作废");
  if (String(lot.symbol) !== symbol) throw new Error("所选持仓编号与股票代码不一致");

  const [allocationRows] = await conn.execute(
    `SELECT COALESCE(SUM(a.quantity), 0) AS allocated_quantity
     FROM ledger_stock_event_lot_allocations a
     INNER JOIN ledger_stock_events closing_event ON closing_event.id = a.event_id
     WHERE a.lot_id = ? AND closing_event.status = 'active'`,
    [lotId],
  );
  const remainingQuantity = portfolioRemainingQuantity(symbol, numberValue(lot.initial_quantity), numberValue((allocationRows as any[])[0]?.allocated_quantity));
  if (portfolioQuantityIsEmpty(symbol, remainingQuantity)) throw new Error("该持仓编号已经全部卖出");
  if (portfolioQuantityExceeds(symbol, Math.abs(quantity - remainingQuantity))) {
    throw new Error(`持仓编号只能整笔卖出：请以剩余 ${remainingQuantity} 股结清`);
  }

  await conn.execute(
    `INSERT INTO ledger_stock_event_lot_allocations (event_id, lot_id, quantity) VALUES (?, ?, ?)`,
    [eventId, lotId, remainingQuantity],
  );
  await freezePortfolioLotSale(conn, categoryId, lotId, eventId, salePrice);
  await closeLotParticipationsFifo(conn, lotId, eventId, salePrice, remainingQuantity, symbol, categoryId);
}

async function freezePortfolioLotSale(conn: any, categoryId: number, lotId: number, eventId: number, rawPrice: number) {
  // Same row lock as rule saves; do not read a rule before a concurrent save commits.
  await conn.execute(`SELECT id FROM ledger_stock_lots WHERE id=? AND ledger_id=? AND category_id=? FOR UPDATE`, [lotId, STOCK_LEDGER_ID, categoryId]);
  const rules = await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId, true);
  if (!rules.some(rule => rule.lotId === lotId)) return;
  const [events] = await conn.execute(`SELECT DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
    FROM ledger_stock_events WHERE id=? AND ledger_id=? AND category_id=?`, [eventId, STOCK_LEDGER_ID, categoryId]);
  const effectiveAt = toBeijingWallClockIso(events[0]?.actual_traded_at);
  if (!Number.isFinite(Date.parse(effectiveAt))) throw new Error('卖出计入口径缺少实际成交时间');
  await freezeStockLotDownsideSale(conn, { ledgerId: STOCK_LEDGER_ID, categoryId, lotId, eventId, rawPrice, effectiveAt, rules });
}

export async function createStockTagEvent(input: {
  ledgerId: number;
  categoryId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  eventType: StockEventType;
  symbol?: string;
  quantity?: number;
  executionPrice?: number;
  lotId?: number;
  actualTradedAt?: string;
  note?: string;
  correctsEventId?: number;
  profitAllocations?: StockSaleProfitAllocationInput[];
}) {
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const type = input.eventType;
  const note = String(input.note || "").trim().slice(0, 3000);
  const serverRegisteredAt = new Date();
  const actualTradedAt = parsePortfolioActualTime(input.actualTradedAt, serverRegisteredAt);
  if (actualTradedAt.getTime() > serverRegisteredAt.getTime()) throw new Error('实际成交时间不能晚于服务器登记时间');
  const isNewOperation = !input.correctsEventId;
  if (isNewOperation && type !== "buy" && type !== "sell") {
    throw new Error("股票标签仅可新登记买入或卖出；历史加仓、减仓和备注记录仍可查看");
  }

  let stock: Awaited<ReturnType<typeof verifyStockForTrade>> | null = null;
  let quantity: number | null = null;
  let executionPrice: number | null = null;
  if (type !== "note") {
    executionPrice = Number(input.executionPrice);
    if (!Number.isFinite(executionPrice) || executionPrice <= 0) throw new Error("成交价格必须大于0");
    if (type === "sell" && Number(input.lotId) > 0) {
      const lotId = Number(input.lotId);
      if (!Number.isInteger(lotId) || lotId <= 0) throw new Error("卖出时请选择持仓编号");
      const lots = await getActiveLots(access.categoryId);
      const selectedLot = lots.find((lot) => lot.id === lotId && !portfolioQuantityIsEmpty(lot.symbol, lot.remainingQuantity));
      if (!selectedLot) throw new Error("所选持仓编号不存在或已全部卖出");
      if (!isStockLotSaleDateValid(actualTradedAt, selectedLot.openedAt)) {
        throw new Error("卖出日期不能早于这笔持仓的买入日期");
      }
      if (isCryptoPortfolioSymbol(selectedLot.symbol) && actualTradedAt.getTime() < Date.parse(selectedLot.openedAt)) {
        throw new Error('数字币卖出时间不能早于实际买入时间');
      }
      stock = await verifyStockForTrade(selectedLot.symbol);
      quantity = selectedLot.remainingQuantity;
    } else {
      stock = await verifyStockForTrade(String(input.symbol || ""));
      quantity = Number(input.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("成交数量必须大于0");
    }
    validateCryptoQuantity(stock.symbol, quantity!);
  } else if (!note) {
    throw new Error("备注内容不能为空");
  }

  // 展示序号会随当前列表变化。新买入、按内部持仓ID选定的卖出彼此独立，
  // 不由同股票其他记录或12:00日期占位时间拦截；旧式非指定持仓操作仍保留保护。
  if (stock && requiresStockTradeOrderCheck(type, input.correctsEventId, Number(input.lotId))) {
    const conn = await getDbConnection();
    if (!conn) throw new Error("数据库连接不可用");
    const [laterRows] = await (conn as any).execute(
      `SELECT id FROM ledger_stock_events
       WHERE category_id = ? AND symbol = ? AND status = 'active'
         AND COALESCE(actual_traded_at, server_registered_at) > ?
       ORDER BY COALESCE(actual_traded_at, server_registered_at) ASC, id ASC LIMIT 1`,
      [access.categoryId, stock.symbol, actualTradedAt],
    );
    if ((laterRows as any[]).length > 0) {
      throw new Error("该股票已有更晚的有效操作；请先按时间倒序更正或作废后续操作，再补录此笔成交");
    }
  }

  if (type !== 'note') await ensureStockCalendarResultTable();
  const lockSaleFx = stock && (type === 'sell' || type === 'reduce')
    && isR1StockSaleFxScope(access.ledgerId, access.categoryId);
  let saleFxQuote: StockSaleFxQuote | null = null;
  let saleFxLockedAt = serverRegisteredAt.toISOString();
  if (lockSaleFx && !input.correctsEventId) {
    if (stockCurrency(stock!.symbol) !== 'CNY') {
      // Fetch before obtaining/beginning a transaction: unavailable FX must not save a sale.
      try { saleFxQuote = await getLiveStockUsdCnyQuote(); } catch { saleFxQuote = null; }
    }
    saleFxLockedAt = new Date().toISOString();
    buildStockSaleFxLock({ eventId: 1, ledgerId: access.ledgerId, categoryId: access.categoryId,
      currency: stockCurrency(stock!.symbol), quote: saleFxQuote, lockedAt: saleFxLockedAt });
  }
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const referencePrice = stock?.latestPrice && stock.latestPrice > 0 ? stock.latestPrice : null;
    const referenceTime = stock?.latestPriceUpdatedAt ? new Date(stock.latestPriceUpdatedAt) : null;
    const transactionFee = quantity !== null && executionPrice !== null
      ? Number((quantity * executionPrice * STOCK_TRADE_FEE_RATE).toFixed(8))
      : null;
    const [result] = await (tx as any).execute(
      `INSERT INTO ledger_stock_events
       (ledger_id, category_id, event_type, symbol, stock_name, quantity, execution_price,
        transaction_fee, actual_traded_at, market_reference_price, market_reference_at, note, created_by, corrects_event_id,
        settlement_effective_date, server_registered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        access.ledgerId,
        access.categoryId,
        type,
        stock?.symbol || null,
        stock?.name || null,
        quantity,
        executionPrice,
        transactionFee,
        stock && isCryptoPortfolioSymbol(stock.symbol) ? toMysqlBeijingDateTime(actualTradedAt.toISOString()) : actualTradedAt,
        referencePrice,
        stock && isCryptoPortfolioSymbol(stock.symbol) && referenceTime ? toMysqlBeijingDateTime(referenceTime.toISOString()) : referenceTime,
        note || null,
        input.userId,
        input.correctsEventId || null,
        stock && isCryptoPortfolioSymbol(stock.symbol) ? getCryptoPortfolioEffectiveDate(actualTradedAt, serverRegisteredAt) : null,
        stock && isCryptoPortfolioSymbol(stock.symbol) ? toMysqlBeijingDateTime(serverRegisteredAt.toISOString()) : serverRegisteredAt,
      ],
    );
    const eventId = Number((result as any).insertId);
    if (!eventId) throw new Error("股票操作保存失败");

    if (lockSaleFx) {
      if (input.correctsEventId) {
        await inheritStockSaleFxLock(tx, { eventId, originalEventId: input.correctsEventId,
          ledgerId: access.ledgerId, categoryId: access.categoryId, currency: stockCurrency(stock!.symbol) });
      } else {
        await insertStockSaleFxLock(tx, buildStockSaleFxLock({ eventId,
          ledgerId: access.ledgerId, categoryId: access.categoryId, currency: stockCurrency(stock!.symbol),
          quote: saleFxQuote, lockedAt: saleFxLockedAt }));
      }
    }
    if (type === "buy" || type === "add") {
      await (tx as any).execute(
        `INSERT INTO ledger_stock_lots
         (ledger_id, category_id, symbol, stock_name, opened_event_id, opened_at, initial_quantity, unit_cost, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [access.ledgerId, access.categoryId, stock!.symbol, stock!.name, eventId,
          isCryptoPortfolioSymbol(stock!.symbol) ? toMysqlBeijingDateTime(actualTradedAt.toISOString()) : actualTradedAt, quantity, executionPrice, note || null],
      );
    }
    if (type === "reduce" || type === "sell") {
      if (type === "sell" && input.lotId) {
        if (input.profitAllocations && input.profitAllocations.length > 0) {
          await syncStockLotMemberSharesForSale(tx, {
            ledgerId: access.ledgerId,
            categoryId: access.categoryId,
            lotId: Number(input.lotId),
            closingQuantity: quantity!,
            createdBy: input.userId,
            memberShares: input.profitAllocations,
          });
        }
        await allocateWholeLot(tx, eventId, access.categoryId, Number(input.lotId), stock!.symbol, quantity!, executionPrice!);
        await saveStockSaleProfitAllocations(tx, {
          lotId: Number(input.lotId),
          sellEventId: eventId,
          quantity: quantity!,
          salePrice: executionPrice!,
          sellFee: transactionFee || 0,
          createdBy: input.userId,
        });
      } else {
        await allocateFifo(tx, eventId, access.categoryId, stock!.symbol, quantity!, executionPrice!);
      }
    }
    if (type !== 'note') await markStockCalendarResultDirty(tx, access.categoryId);
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    if (type !== 'note') queueStockCalendarResultRebuild(access.categoryId);
    return { id: eventId };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    const pooled = tx as any;
    if (typeof pooled.release === "function") pooled.release();
  }
}

export async function voidStockTagEvent(input: {
  ledgerId: number;
  categoryId: number;
  eventId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  reason: string;
}) {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const reason = String(input.reason || "").trim().slice(0, 300);
  if (!reason) throw new Error("请填写作废原因");
  await ensureStockCalendarResultTable();
  const conn = await getDbTransactionConnection();
  if (!conn) throw new Error("数据库连接不可用");
  try {
    await (conn as any).beginTransaction();
    const [rows] = await (conn as any).execute(
      `SELECT id, event_type, status FROM ledger_stock_events
       WHERE id = ? AND category_id = ? AND ledger_id = ? LIMIT 1 FOR UPDATE`,
      [input.eventId, input.categoryId, input.ledgerId],
    );
    const event = (rows as any[])[0];
    if (!event) throw new Error("股票操作不存在");
    if (event.status === "voided") throw new Error("该股票操作已作废");
    if (event.event_type !== 'note') {
      const [affectedTransfers] = await (conn as any).execute(`SELECT id AS lot_id FROM ledger_stock_lots WHERE opened_event_id=?
        UNION SELECT lot_id FROM ledger_stock_event_lot_allocations WHERE event_id=?`, [input.eventId, input.eventId]);
      for (const row of (affectedTransfers as any[]).sort((a, b) => Number(a.lot_id) - Number(b.lot_id))) {
        const lotId = Number(row.lot_id);
        await (conn as any).execute(`SELECT id FROM ledger_stock_lots WHERE id=? AND ledger_id=? AND category_id=? FOR UPDATE`,
          [lotId, input.ledgerId, input.categoryId]);
        await assertStockTransferAllocationMutable(conn, input.ledgerId, input.categoryId, lotId);
      }
    }
    const rules = await readStockLotDownsideRules(conn, input.ledgerId, input.categoryId, true);
    if (rules.length) {
      const [affected] = await (conn as any).execute(`SELECT id AS lot_id FROM ledger_stock_lots WHERE opened_event_id=?
        UNION SELECT lot_id FROM ledger_stock_event_lot_allocations WHERE event_id=?`, [input.eventId, input.eventId]);
      if ((affected as any[]).some(row => rules.some(rule => rule.lotId === Number(row.lot_id)))) {
        throw new Error('该订单已有欠保证金审计基准，禁止作废历史成交；请用新的实际成交结清');
      }
    }

    if (event.event_type === "buy" || event.event_type === "add") {
      const [dependencyRows] = await (conn as any).execute(
        `SELECT COUNT(*) AS count
         FROM ledger_stock_event_lot_allocations a
         INNER JOIN ledger_stock_events e ON e.id = a.event_id
         INNER JOIN ledger_stock_lots l ON l.id = a.lot_id
         WHERE l.opened_event_id = ? AND e.status = 'active'`,
        [input.eventId],
      );
      if (Number((dependencyRows as any[])[0]?.count || 0) > 0) {
        throw new Error("该买入批次已有后续减仓/卖出记录，请先作废后续操作");
      }
      const [participationRows] = await (conn as any).execute(
        `SELECT COUNT(*) AS count FROM ledger_stock_lot_participations p
         INNER JOIN ledger_stock_lots l ON l.id = p.lot_id
         WHERE l.opened_event_id = ?`,
        [input.eventId],
      );
      if (Number((participationRows as any[])[0]?.count || 0) > 0) {
        throw new Error("该买入批次已分配给参与成员；请先在初始金额管理中移除未卖出的参与分配");
      }
    }
    if (event.event_type === "reduce" || event.event_type === "sell") {
      // 按批次ID锁定，与开启观察/真实分配使用同一主锁，避免撤销与转换竞态。
      const [closedRows] = await (conn as any).execute(
        `SELECT c.participation_id, p.lot_id, SUM(c.quantity) AS quantity
         FROM ledger_stock_participation_closures c
         INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
         WHERE c.sell_event_id = ? AND p.ledger_id = ? AND p.category_id = ?
         GROUP BY c.participation_id, p.lot_id`,
        [input.eventId, input.ledgerId, input.categoryId],
      );
      const lotIds = Array.from(new Set((closedRows as any[]).map((row) => Number(row.lot_id)))).sort((a, b) => a - b);
      for (const lotId of lotIds) {
        await (conn as any).execute(
          `SELECT id FROM ledger_stock_lots WHERE id = ? AND ledger_id = ? AND category_id = ? FOR UPDATE`,
          [lotId, input.ledgerId, input.categoryId],
        );
      }
      const observationTableExists = await stockObservationTableExists(conn);
      for (const row of closedRows as any[]) {
        const [participationRows] = await (conn as any).execute(
          `SELECT id, user_id FROM ledger_stock_lot_participations
           WHERE id = ? AND ledger_id = ? AND category_id = ? FOR UPDATE`,
          [Number(row.participation_id), input.ledgerId, input.categoryId],
        );
        const participation = (participationRows as any[])[0];
        if (!participation) throw new Error("撤销卖出的真实参与记录不可用");
        let observerEnabled = false;
        if (observationTableExists) {
          const [observationRows] = await (conn as any).execute(
            `SELECT enabled FROM ledger_stock_lot_observations
             WHERE ledger_id = ? AND category_id = ? AND lot_id = ? AND user_id = ? FOR UPDATE`,
            [input.ledgerId, input.categoryId, Number(row.lot_id), Number(participation.user_id)],
          );
          observerEnabled = (observationRows as any[]).some((observation) => Number(observation.enabled) === 1);
        }
        if (observerEnabled) {
          // 转观察时已释放真实余量：撤销closure只减掉该笔已售allocated，不能恢复真实资产。
          await (conn as any).execute(
            `UPDATE ledger_stock_lot_participations
             SET allocated_quantity = GREATEST(0, allocated_quantity - ?), remaining_quantity = 0 WHERE id = ?`,
            [numberValue(row.quantity), Number(row.participation_id)],
          );
        } else {
          await (conn as any).execute(
            `UPDATE ledger_stock_lot_participations SET remaining_quantity = remaining_quantity + ? WHERE id = ?`,
            [numberValue(row.quantity), Number(row.participation_id)],
          );
        }
      }
      await (conn as any).execute(
        `DELETE FROM ledger_stock_participation_closures WHERE sell_event_id = ?`,
        [input.eventId],
      );
    }
    await (conn as any).execute(
      `UPDATE ledger_stock_events
       SET status = 'voided', voided_at = NOW(), voided_by = ?, void_reason = ?
       WHERE id = ? AND category_id = ? AND status = 'active'`,
      [input.userId, reason, input.eventId, input.categoryId],
    );
    if (event.event_type !== 'note') await markStockCalendarResultDirty(conn, input.categoryId);
    await (conn as any).commit();
    invalidateMemberStockReadCaches();
    if (event.event_type !== 'note') queueStockCalendarResultRebuild(input.categoryId);
    return { success: true };
  } catch (error) {
    await (conn as any).rollback();
    throw error;
  } finally {
    if (typeof (conn as any).release === "function") (conn as any).release();
  }
}

/** Reads activation evidence without creating/backfilling snapshots; closure checks remain lot-first. */
async function stockBuySnapshotRecheck(tx: any, scope: { ledgerId: number; categoryId: number },
  symbol: string, event: any, nextActualTradedAt: string, operation: 'edit' | 'cancel') {
  const activationDates: unknown[] = [];
  if (!isCryptoPortfolioSymbol(symbol)) {
    const [cryptoSourceRows] = await tx.execute(
      `SELECT DATE_FORMAT(e.settlement_effective_date,'%Y-%m-%d') AS crypto_activation_date FROM ledger_stock_lots l
       INNER JOIN ledger_stock_events e ON e.id = l.opened_event_id AND e.ledger_id = l.ledger_id AND e.category_id = l.category_id AND e.status = 'active'
       WHERE l.ledger_id = ? AND l.category_id = ? AND l.symbol LIKE 'CRYPTO:%-USDT'`, [scope.ledgerId, scope.categoryId]);
    for (const row of cryptoSourceRows as any[]) activationDates.push(row.crypto_activation_date);
    const [cryptoTableRows] = await tx.execute(`SELECT TABLE_NAME FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = 'ledger_crypto_portfolio_daily_snapshots' LIMIT 1`);
    if ((cryptoTableRows as any[]).length) {
      const [publishedRows] = await tx.execute(`SELECT DATE_FORMAT(activation_date,'%Y-%m-%d') AS crypto_activation_date
        FROM ledger_crypto_portfolio_daily_snapshots WHERE ledger_id = ? AND category_id = ? AND policy_version = ?`,
      [scope.ledgerId, scope.categoryId, CRYPTO_PORTFOLIO_POLICY_VERSION]);
      for (const row of publishedRows as any[]) activationDates.push(row.crypto_activation_date);
    }
  }
  return () => assertStockBuySnapshotSafe({ symbol, originalActualTradedAt: event.actual_traded_at_wall,
    nextActualTradedAt, registeredAt: event.server_registered_at_wall, effectiveDate: event.effective_date_wall,
    activationDates, operation, now: new Date() });
}

/**
 * Maintain an opening order in place. Participant entry prices remain independent unless
 * the owner explicitly selects exact, unchanged participant rows for an atomic price sync.
 * Numbered lots, participant quantities/dates and all unselected rows remain untouched.
 * Sold/settled economics are deliberately locked rather than silently rewriting history.
 */
export async function updateStockTagBuy(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  eventId: number;
  quantity: number;
  executionPrice: number;
  actualTradedAt: string;
  note: string;
  reason: string;
  expected: { quantity: number; executionPrice: number; actualTradedAt: string; note: string };
  syncParticipantEntries?: Array<{
    participationId: number; userId: number; expectedEntryPrice: number;
    expectedAllocatedQuantity: number; expectedRemainingQuantity: number;
    expectedStartDate: string; expectedPauseDate: string;
  }>;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0 || !Number.isSafeInteger(input.eventId) || input.eventId <= 0) throw new Error("买入订单编号无效");
  const quantity = Number(input.quantity);
  const executionPrice = Number(input.executionPrice);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000_000) throw new Error("买入数量必须大于0且不超过允许范围");
  if (!Number.isFinite(executionPrice) || executionPrice <= 0 || executionPrice > 10_000_000) throw new Error("买入价格必须大于0且不超过允许范围");
  const registeredAt = new Date();
  const actualTradedAt = parsePortfolioActualTime(input.actualTradedAt, registeredAt);
  if (actualTradedAt.getTime() > registeredAt.getTime()) throw new Error("买入时间不能晚于当前时间");
  const note = String(input.note ?? "");
  const reason = String(input.reason || "").trim();
  if (note.length > 3000 || !reason || reason.length > 300) throw new Error("请填写有效的修改原因，开仓备注最多3000字");
  if (!input.expected || !Number.isFinite(Number(input.expected.quantity)) || !Number.isFinite(Number(input.expected.executionPrice))
    || !Number.isFinite(Date.parse(input.expected.actualTradedAt))) throw new Error("缺少原买入信息，请刷新后重新修改");
  const syncEntries = input.syncParticipantEntries === undefined ? [] : input.syncParticipantEntries;
  if (!Array.isArray(syncEntries) || syncEntries.length > 200
    || syncEntries.some(row => !row || !Number.isSafeInteger(row.participationId) || row.participationId <= 0
      || !Number.isSafeInteger(row.userId) || row.userId <= 0
      || ![row.expectedEntryPrice, row.expectedAllocatedQuantity, row.expectedRemainingQuantity].every(value =>
        typeof value === 'number' && Number.isFinite(value) && value > 0)
      || row.expectedEntryPrice > 10_000_000 || row.expectedAllocatedQuantity > 1_000_000_000 || row.expectedRemainingQuantity > 1_000_000_000
      || ![row.expectedStartDate, row.expectedPauseDate].every(value => typeof value === 'string' && (value === '' || isStockSessionDate(value))))
    || new Set(syncEntries.map(row => row.participationId)).size !== syncEntries.length
    || new Set(syncEntries.map(row => row.userId)).size !== syncEntries.length) {
    throw new Error("个人入场价同步信息无效，请刷新后重新选择成员");
  }
  if (syncEntries.length > 0 && Number(executionPrice.toFixed(8)) !== executionPrice) throw new Error("同步个人入场价的价格最多8位小数，请按实际精度填写");
  await ensureStockCalendarResultTable();
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    // Same lot-first main lock as participation/observation changes and numbered sales.
    const [lotRows] = await (tx as any).execute(
      `SELECT id, symbol, stock_name, opened_event_id, opened_at, initial_quantity, unit_cost, note
       FROM ledger_stock_lots WHERE id = ? AND ledger_id = ? AND category_id = ? LIMIT 1 FOR UPDATE`,
      [input.lotId, access.ledgerId, access.categoryId],
    );
    const lot = (lotRows as any[])[0];
    if (!lot || Number(lot.opened_event_id) !== input.eventId) throw new Error("买入订单与持仓编号不匹配，请刷新后重试");
    const [eventRows] = await (tx as any).execute(
      `SELECT id, event_type, status, symbol, quantity, execution_price, transaction_fee, actual_traded_at,
              server_registered_at, settlement_effective_date, note, created_by, market_reference_price, market_reference_at,
              DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at_wall,
              DATE_FORMAT(server_registered_at,'%Y-%m-%d %H:%i:%s') AS server_registered_at_wall,
              DATE_FORMAT(settlement_effective_date,'%Y-%m-%d') AS effective_date_wall
       FROM ledger_stock_events WHERE id = ? AND ledger_id = ? AND category_id = ? LIMIT 1 FOR UPDATE`,
      [input.eventId, access.ledgerId, access.categoryId],
    );
    const event = (eventRows as any[])[0];
    if (!event || event.status !== 'active' || !['buy', 'add'].includes(event.event_type) || event.symbol !== lot.symbol) throw new Error("仅可修改有效的原买入订单");
    const symbol = String(lot.symbol);
    const isCrypto = isCryptoPortfolioSymbol(symbol);
    validateCryptoQuantity(symbol, quantity);
    const originalTime = isCrypto ? toBeijingWallClockIso(event.actual_traded_at) : toIso(event.actual_traded_at);
    const originalNote = String(lot.note ?? event.note ?? "");
    if (Number(input.expected.quantity) !== numberValue(event.quantity) || Number(input.expected.executionPrice) !== numberValue(event.execution_price)
      || Date.parse(input.expected.actualTradedAt) !== Date.parse(originalTime) || input.expected.note !== originalNote) {
      throw new Error("订单或备注已被修改，请刷新后重新编辑，避免覆盖他人的修改");
    }
    if (numberValue(lot.initial_quantity) !== numberValue(event.quantity) || numberValue(lot.unit_cost) !== numberValue(event.execution_price)) throw new Error("原买入订单与批次数据不一致，请先核查，不能直接覆盖");
    const economicChange = quantity !== numberValue(event.quantity) || executionPrice !== numberValue(event.execution_price)
      || actualTradedAt.getTime() !== Date.parse(originalTime);
    if (!economicChange && note === originalNote && syncEntries.length === 0) {
      await (tx as any).commit();
      return { success: true, changed: false };
    }
    let recheckCryptoCutoff = () => {};
    let participantEntryChanges: Array<{ row: any; before: number; after: number }> = [];
    if (economicChange || syncEntries.length > 0) {
      await assertStockTransferAllocationMutable(tx, access.ledgerId, access.categoryId, input.lotId);
      const rules = await readStockLotDownsideRules(tx, access.ledgerId, access.categoryId, true);
      if (rules.some(rule => rule.lotId === input.lotId)) throw new Error('欠保证金已生效，只能修改备注，禁止回改开仓数量、价格或时间');
      const [salesRows] = await (tx as any).execute(
        `SELECT COUNT(*) AS count FROM ledger_stock_event_lot_allocations a
         INNER JOIN ledger_stock_events e ON e.id = a.event_id
         WHERE a.lot_id = ? AND e.ledger_id = ? AND e.category_id = ? AND e.status = 'active' AND e.event_type IN ('reduce','sell')`,
        [input.lotId, access.ledgerId, access.categoryId],
      );
      const [closureRows] = await (tx as any).execute(
        `SELECT COUNT(*) AS count FROM ledger_stock_participation_closures c
         INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
         WHERE p.lot_id = ? AND p.ledger_id = ? AND p.category_id = ?`, [input.lotId, access.ledgerId, access.categoryId],
      );
      if (numberValue((salesRows as any[])[0]?.count) > 0 || numberValue((closureRows as any[])[0]?.count) > 0) throw new Error("该批次已有卖出或成员结算，只能修改开仓备注，不能改动历史成交金额或日期");
      const [participationRows] = await (tx as any).execute(
        `SELECT id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date, assigned_at, assigned_by, updated_at FROM ledger_stock_lot_participations
         WHERE lot_id = ? AND ledger_id = ? AND category_id = ? FOR UPDATE`, [input.lotId, access.ledgerId, access.categoryId],
      );
      const participations = participationRows as any[];
      if (participations.some(row => !Number.isFinite(Number(row.allocated_quantity)) || !Number.isFinite(Number(row.remaining_quantity))
        || Number(row.allocated_quantity) < 0 || Number(row.remaining_quantity) < 0 || Number(row.allocated_quantity) !== Number(row.remaining_quantity))) {
        throw new Error("该批次成员股数存在历史不一致，请先核查，不能直接修改原买入");
      }
      const allocated = participations.reduce((sum, row) => sum + Number(row.allocated_quantity), 0);
      if (portfolioQuantityExceeds(symbol, allocated - quantity)) throw new Error("买入数量不能小于已分配的成员股数，请先调整分配");
      for (const selected of syncEntries) {
        const row = participations.find(row => Number(row.id) === selected.participationId && Number(row.user_id) === selected.userId);
        if (!row || participations.filter(item => Number(item.user_id) === selected.userId).length !== 1
          || row.entry_price == null || Number(row.entry_price) !== selected.expectedEntryPrice
          || Number(row.allocated_quantity) !== selected.expectedAllocatedQuantity
          || Number(row.remaining_quantity) !== selected.expectedRemainingQuantity
          || (normalizeStoredDate(row.start_date) || '') !== selected.expectedStartDate
          || (normalizeStoredDate(row.pause_date) || '') !== selected.expectedPauseDate) {
          throw new Error("所选成员的入场价、数量或参与日期已变化，请刷新后重新选择，不能覆盖旧数据");
        }
        const pauseDate = normalizeStoredDate(row.pause_date);
        if (pauseDate && pauseDate <= beijingDate()) {
          throw new Error("所选成员已暂停，不能同步历史个人入场价");
        }
        if (Number(row.entry_price) !== executionPrice) participantEntryChanges.push({ row, before: Number(row.entry_price), after: executionPrice });
      }
      let observations: any[] = [];
      if (await stockObservationTableExists(tx)) {
        const [observationRows] = await (tx as any).execute(
          `SELECT user_id, quantity, start_date FROM ledger_stock_lot_observations
           WHERE lot_id = ? AND ledger_id = ? AND category_id = ? AND enabled = 1 FOR UPDATE`, [input.lotId, access.ledgerId, access.categoryId],
        );
        observations = observationRows as any[];
        if (quantity !== numberValue(event.quantity) && observations.some(row => portfolioQuantityExceeds(symbol, numberValue(row.quantity) - quantity))) throw new Error("买入数量不能小于已有观察股数，请先调整观察配置");
        if (syncEntries.some(selected => observations.some(row => Number(row.user_id) === selected.userId))) throw new Error("观察成员不参与真实入场价同步，请先核对成员身份");
      }
      const openedDate = new Date(actualTradedAt.getTime() + 8 * 60 * 60_000).toISOString().slice(0, 10);
      const timeChange = actualTradedAt.getTime() !== Date.parse(originalTime);
      if (timeChange && participations.some(row => !normalizeStoredDate(row.start_date))) throw new Error("旧成员尚未单独设置开始日期，请先核对成员日期，再修改买入时间");
      if (timeChange && [...participations, ...observations].some(row => {
        const start = normalizeStoredDate(row.start_date);
        return start && start < openedDate;
      })) throw new Error("买入日期不能晚于已有成员的参与开始日期，请先核对分配日期");
      recheckCryptoCutoff = await stockBuySnapshotRecheck(tx, access, symbol, event,
        toMysqlBeijingDateTime(actualTradedAt.toISOString()), 'edit');
      recheckCryptoCutoff();
    }
    if (!economicChange && note === originalNote && participantEntryChanges.length === 0) {
      await (tx as any).commit();
      return { success: true, changed: false, syncedParticipantCount: 0 };
    }
    const entrySyncAudit = participantEntryChanges.map(({ row, before, after }) => ({
      participationId: Number(row.id), userId: Number(row.user_id), before, after,
      allocatedQuantity: String(row.allocated_quantity), remainingQuantity: String(row.remaining_quantity),
      startDate: normalizeStoredDate(row.start_date), pauseDate: normalizeStoredDate(row.pause_date),
      assignedAt: row.assigned_at, assignedBy: row.assigned_by, previousUpdatedAt: row.updated_at,
      rawEntryPrice: String(row.entry_price), pnlDeltaNative: Number(((after - before) * Number(row.remaining_quantity)).toFixed(8)),
    }));
    const fee = event.transaction_fee === null || event.transaction_fee === undefined ? null
      : economicChange ? Number((quantity * executionPrice * STOCK_TRADE_FEE_RATE).toFixed(8)) : numberValue(event.transaction_fee);
    const before = { quantity: numberValue(event.quantity), executionPrice: numberValue(event.execution_price), actualTradedAt: originalTime,
      note: originalNote, transactionFee: event.transaction_fee === null || event.transaction_fee === undefined ? null : numberValue(event.transaction_fee),
      serverRegisteredAt: isCrypto ? toBeijingWallClockIso(event.server_registered_at) : toIso(event.server_registered_at), createdBy: Number(event.created_by),
      marketReferencePrice: event.market_reference_price, marketReferenceAt: toIso(event.market_reference_at),
      raw: { eventQuantity: String(event.quantity), eventPrice: String(event.execution_price), initialQuantity: String(lot.initial_quantity), unitCost: String(lot.unit_cost),
        eventNote: event.note ?? null, lotNote: lot.note ?? null, transactionFee: event.transaction_fee === null || event.transaction_fee === undefined ? null : String(event.transaction_fee),
        actualTradedAt: String(event.actual_traded_at), openedAt: String(lot.opened_at), serverRegisteredAt: String(event.server_registered_at), settlementEffectiveDate: normalizeStoredDate(event.settlement_effective_date) } };
    const after = { quantity, executionPrice, actualTradedAt: actualTradedAt.toISOString(), note, transactionFee: fee };
    const auditNote = `[买入订单修改] 持仓ID ${input.lotId} · 原订单ID ${input.eventId}\n修改原因：${reason}\n原信息：${JSON.stringify(before)}\n修改后：${JSON.stringify(after)}${entrySyncAudit.length ? `\n个人入场价同步：${JSON.stringify(entrySyncAudit)}` : ''}\n审计：${JSON.stringify({ version: 1, kind: 'buy_edit_audit', ledgerId: access.ledgerId, categoryId: access.categoryId, lotId: input.lotId, eventId: input.eventId, operator: input.userId })}`;
    if (Buffer.byteLength(auditNote, 'utf8') > 65_535) throw new Error("原备注过长，无法完整保存修改审计，请先核查历史记录");
    recheckCryptoCutoff();
    if (economicChange) {
      await (tx as any).execute(
        `UPDATE ledger_stock_events SET quantity = ?, execution_price = ?, transaction_fee = ?, actual_traded_at = ?
        WHERE id = ? AND ledger_id = ? AND category_id = ? AND status = 'active'`,
        [quantity, executionPrice, fee, isCrypto ? toMysqlBeijingDateTime(actualTradedAt.toISOString()) : actualTradedAt, input.eventId, access.ledgerId, access.categoryId],
      );
      recheckCryptoCutoff();
      await (tx as any).execute(
        `UPDATE ledger_stock_lots SET initial_quantity = ?, unit_cost = ?, opened_at = ?, note = ?
         WHERE id = ? AND ledger_id = ? AND category_id = ?`,
        [quantity, executionPrice, isCrypto ? toMysqlBeijingDateTime(actualTradedAt.toISOString()) : actualTradedAt, note, input.lotId, access.ledgerId, access.categoryId],
      );
    } else if (note !== originalNote) {
      await (tx as any).execute(`UPDATE ledger_stock_lots SET note = ? WHERE id = ? AND ledger_id = ? AND category_id = ?`, [note, input.lotId, access.ledgerId, access.categoryId]);
    }
    for (const { row, after } of participantEntryChanges) {
      recheckCryptoCutoff();
      const [result] = await (tx as any).execute(
        `UPDATE ledger_stock_lot_participations SET entry_price = ?, updated_at = NOW()
         WHERE id = ? AND lot_id = ? AND user_id = ? AND ledger_id = ? AND category_id = ?
           AND entry_price = ? AND allocated_quantity = ? AND remaining_quantity = ?
           AND start_date <=> ? AND pause_date <=> ?`,
        [after, Number(row.id), input.lotId, Number(row.user_id), access.ledgerId, access.categoryId,
          row.entry_price, row.allocated_quantity, row.remaining_quantity, row.start_date ?? null, row.pause_date ?? null]);
      if (Number((result as any).affectedRows) !== 1) throw new Error("所选成员的入场记录已变化，同步未完成，请刷新后重新保存");
    }
    // Audit-only note: no quantities/allocations and no replacement-event link (which would duplicate history joins).
    recheckCryptoCutoff();
    await (tx as any).execute(
      `INSERT INTO ledger_stock_events (ledger_id, category_id, event_type, symbol, stock_name, actual_traded_at, note, created_by)
       VALUES (?, ?, 'note', ?, ?, ?, ?, ?)`,
      [access.ledgerId, access.categoryId, symbol, lot.stock_name, isCrypto ? toMysqlBeijingDateTime(registeredAt.toISOString()) : registeredAt,
        auditNote, input.userId],
    );
    recheckCryptoCutoff();
    if (economicChange || participantEntryChanges.length > 0) await markStockCalendarResultDirty(tx, access.categoryId);
    recheckCryptoCutoff();
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    if (economicChange || participantEntryChanges.length > 0) queueStockCalendarResultRebuild(access.categoryId);
    return { success: true, changed: true, ...(syncEntries.length ? { syncedParticipantCount: participantEntryChanges.length } : {}) };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === "function") (tx as any).release();
  }
}

/** Cancel only an unsealed, unallocated opening. No sale, distribution or historical replacement. */
export async function cancelStockTagBuy(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  eventId: number;
  reason: string;
  expected: { quantity: number; executionPrice: number; actualTradedAt: string; note: string };
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  if (input.ledgerId !== STOCK_LEDGER_ID) throw new Error("股票持仓标签仅适用于37号账本");
  if ([input.categoryId, input.lotId, input.eventId, input.userId].some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error("买入订单编号无效");
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (!reason || reason.length > 300) throw new Error("请填写有效的撤销原因，最多300字");
  const expected = input.expected;
  if (!expected || typeof expected.quantity !== 'number' || !Number.isFinite(expected.quantity) || expected.quantity <= 0 || expected.quantity > 1_000_000_000
    || typeof expected.executionPrice !== 'number' || !Number.isFinite(expected.executionPrice) || expected.executionPrice <= 0 || expected.executionPrice > 10_000_000
    || typeof expected.actualTradedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(expected.actualTradedAt)
    || !isStockSessionDate(expected.actualTradedAt.slice(0, 10))
    || !Number.isFinite(Date.parse(expected.actualTradedAt)) || typeof expected.note !== 'string' || expected.note.length > 3000) {
    throw new Error("缺少原买入信息，请刷新后重新撤销");
  }
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  await ensureStockCalendarResultTable();
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const [lotRows] = await (tx as any).execute(
      `SELECT id, ledger_id, category_id, symbol, stock_name, opened_event_id, opened_at, initial_quantity, unit_cost, note
       FROM ledger_stock_lots WHERE id = ? AND ledger_id = ? AND category_id = ? LIMIT 1 FOR UPDATE`,
      [input.lotId, access.ledgerId, access.categoryId]);
    const lot = (lotRows as any[])[0];
    if (!lot || Number(lot.id) !== input.lotId || Number(lot.ledger_id) !== access.ledgerId || Number(lot.category_id) !== access.categoryId
      || Number(lot.opened_event_id) !== input.eventId) throw new Error("买入订单与持仓编号不匹配，请刷新后重试");
    const [eventRows] = await (tx as any).execute(
      `SELECT id, ledger_id, category_id, event_type, status, symbol, stock_name, quantity, execution_price, transaction_fee, actual_traded_at,
              server_registered_at, settlement_effective_date, note, created_by, market_reference_price, market_reference_at,
              DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at_wall,
              DATE_FORMAT(server_registered_at,'%Y-%m-%d %H:%i:%s') AS server_registered_at_wall,
              DATE_FORMAT(settlement_effective_date,'%Y-%m-%d') AS effective_date_wall
       FROM ledger_stock_events WHERE id = ? AND ledger_id = ? AND category_id = ? LIMIT 1 FOR UPDATE`,
      [input.eventId, access.ledgerId, access.categoryId]);
    const event = (eventRows as any[])[0];
    if (!event || Number(event.id) !== input.eventId || Number(event.ledger_id) !== access.ledgerId || Number(event.category_id) !== access.categoryId
      || event.status !== 'active' || !['buy', 'add'].includes(event.event_type) || event.symbol !== lot.symbol) throw new Error("仅可撤销有效的原买入订单，请刷新后重试");
    const symbol = String(lot.symbol), isCrypto = isCryptoPortfolioSymbol(symbol);
    const originalTime = isCrypto ? toBeijingWallClockIso(event.actual_traded_at) : toIso(event.actual_traded_at);
    const originalNote = String(lot.note ?? event.note ?? "");
    if (expected.quantity !== Number(event.quantity) || expected.executionPrice !== Number(event.execution_price)
      || Date.parse(expected.actualTradedAt) !== Date.parse(originalTime) || expected.note !== originalNote) {
      throw new Error("订单或备注已被修改，请刷新后重新撤销，避免覆盖他人的修改");
    }
    if (Number(lot.initial_quantity) !== Number(event.quantity) || Number(lot.unit_cost) !== Number(event.execution_price)
      || Date.parse(isCrypto ? toBeijingWallClockIso(lot.opened_at) : toIso(lot.opened_at)) !== Date.parse(originalTime)) {
      throw new Error("原买入订单与批次数据不一致，请先核查，不能直接撤销");
    }
    validateCryptoQuantity(symbol, expected.quantity);
    await assertStockTransferAllocationMutable(tx, access.ledgerId, access.categoryId, input.lotId);
    const downsideRules = await readStockLotDownsideRules(tx, access.ledgerId, access.categoryId, true);
    if (downsideRules.some(rule => rule.lotId === input.lotId)) throw new Error('欠保证金已生效，禁止撤销历史开仓基准');
    const [salesRows] = await (tx as any).execute(
      `SELECT COUNT(*) AS count FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_events e ON e.id = a.event_id
       WHERE a.lot_id = ? AND e.ledger_id = ? AND e.category_id = ? AND e.status = 'active' AND e.event_type IN ('reduce','sell')`,
      [input.lotId, access.ledgerId, access.categoryId]);
    const [closureRows] = await (tx as any).execute(
      `SELECT COUNT(*) AS count FROM ledger_stock_participation_closures c
       INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
       WHERE p.lot_id = ? AND p.ledger_id = ? AND p.category_id = ?`, [input.lotId, access.ledgerId, access.categoryId]);
    if (numberValue((salesRows as any[])[0]?.count) > 0 || numberValue((closureRows as any[])[0]?.count) > 0) throw new Error("该批次已有卖出或成员结算，不能直接撤销买入；请先核对历史后再处理。");
    const [participationRows] = await (tx as any).execute(
      `SELECT id FROM ledger_stock_lot_participations WHERE lot_id = ? AND ledger_id = ? AND category_id = ? FOR UPDATE`,
      [input.lotId, access.ledgerId, access.categoryId]);
    if ((participationRows as any[]).length) throw new Error("请先在分配中移除这笔买入的成员参与，再撤销录入；系统不会自动删除分配。");
    if (await stockObservationTableExists(tx)) {
      const [observationRows] = await (tx as any).execute(
        `SELECT id FROM ledger_stock_lot_observations WHERE lot_id = ? AND ledger_id = ? AND category_id = ? AND enabled = 1 FOR UPDATE`,
        [input.lotId, access.ledgerId, access.categoryId]);
      if ((observationRows as any[]).length) throw new Error("请先在分配中移除这笔买入的观察配置，再撤销录入；系统不会自动删除分配。");
    }
    const recheck = await stockBuySnapshotRecheck(tx, access, symbol, event, event.actual_traded_at_wall, 'cancel');
    recheck();
    const before = { quantity: Number(event.quantity), executionPrice: Number(event.execution_price), actualTradedAt: originalTime,
      note: originalNote, transactionFee: event.transaction_fee == null ? null : Number(event.transaction_fee),
      serverRegisteredAt: isCrypto ? toBeijingWallClockIso(event.server_registered_at) : toIso(event.server_registered_at), createdBy: Number(event.created_by),
      marketReferencePrice: event.market_reference_price, marketReferenceAt: toIso(event.market_reference_at),
      raw: { eventQuantity: String(event.quantity), eventPrice: String(event.execution_price), initialQuantity: String(lot.initial_quantity), unitCost: String(lot.unit_cost),
        eventNote: event.note ?? null, lotNote: lot.note ?? null, transactionFee: event.transaction_fee == null ? null : String(event.transaction_fee),
        actualTradedAt: String(event.actual_traded_at), openedAt: String(lot.opened_at), serverRegisteredAt: event.server_registered_at == null ? null : String(event.server_registered_at),
        settlementEffectiveDate: event.settlement_effective_date == null ? null : String(event.settlement_effective_date), event, lot } };
    const auditNote = `[买入订单撤销] 持仓ID ${input.lotId} · 原订单ID ${input.eventId}\n撤销原因：${reason}\n原信息：${JSON.stringify(before)}\n撤销后：${JSON.stringify({ status: 'voided', reason, voidedBy: input.userId })}\n审计：${JSON.stringify({ version: 1, kind: 'buy_cancel_audit', ledgerId: access.ledgerId, categoryId: access.categoryId, lotId: input.lotId, eventId: input.eventId, operator: input.userId })}`;
    if (Buffer.byteLength(auditNote, 'utf8') > 65_535) throw new Error("原备注过长，无法完整保存撤销审计，请先核查历史记录");
    recheck();
    const [result] = await (tx as any).execute(
      `UPDATE ledger_stock_events SET status = 'voided', void_reason = ?, voided_by = ?, voided_at = NOW()
       WHERE id = ? AND ledger_id = ? AND category_id = ? AND status = 'active' AND event_type IN ('buy','add')`,
      [reason, input.userId, input.eventId, access.ledgerId, access.categoryId]);
    if (Number((result as any).affectedRows) !== 1) throw new Error("买入订单状态已变化，请刷新后重新撤销");
    recheck();
    const registeredAt = new Date();
    await (tx as any).execute(
      `INSERT INTO ledger_stock_events (ledger_id, category_id, event_type, symbol, stock_name, actual_traded_at, note, created_by)
       VALUES (?, ?, 'note', ?, ?, ?, ?, ?)`,
      [access.ledgerId, access.categoryId, symbol, lot.stock_name, isCrypto ? toMysqlBeijingDateTime(registeredAt.toISOString()) : registeredAt, auditNote, input.userId]);
    recheck();
    // Derived-cache generation only, never an immutable close/FX/member/observation table.
    await markStockCalendarResultDirty(tx, access.categoryId);
    recheck();
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    queueStockCalendarResultRebuild(access.categoryId);
    return { success: true };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === "function") (tx as any).release();
  }
}

/**
 * Corrections never overwrite a historical event: a replacement event is appended first,
 * then the prior operation is explicitly voided with a linked correction record.
 */
export async function correctStockTagEvent(input: {
  ledgerId: number;
  categoryId: number;
  eventId: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  eventType: StockEventType;
  symbol?: string;
  quantity?: number;
  executionPrice?: number;
  actualTradedAt?: string;
  note?: string;
  reason: string;
}) {
  await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT event_type, symbol FROM ledger_stock_events WHERE id = ? AND category_id = ? AND status = 'active' LIMIT 1`,
    [input.eventId, input.categoryId],
  );
  const original = (rows as any[])[0];
  if (!original) throw new Error("仅可更正仍有效的历史操作");
  if (original.event_type !== input.eventType) {
    throw new Error("更正只能修改同类型操作的成交信息；如需变更操作类型，请先作废后重新登记");
  }
  // Enforce reverse-order correction for opening lots; this prevents a correction from silently changing cost beneath a later sale.
  if (["buy", "add"].includes(original.event_type)) {
    const [dependencies] = await (conn as any).execute(
      `SELECT COUNT(*) AS count FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_lots l ON l.id = a.lot_id
       INNER JOIN ledger_stock_events e ON e.id = a.event_id
       WHERE l.opened_event_id = ? AND e.status = 'active'`,
      [input.eventId],
    );
    if (Number((dependencies as any[])[0]?.count || 0) > 0) {
      throw new Error("该批次已有后续卖出，请先按时间倒序更正后续操作");
    }
  }

  // 新式卖出始终对应一个完整持仓编号。更正时必须沿用该编号和成员比例，
  // 不能退回 FIFO，否则会让已卖出卡片与初始标签管理的成员份额脱节。
  let sellCorrection: { lotId: number; profitAllocations: StockSaleProfitAllocationInput[] } | null = null;
  if (original.event_type === "sell") {
    const [allocationRows] = await (conn as any).execute(
      `SELECT lot_id, SUM(quantity) AS quantity
       FROM ledger_stock_event_lot_allocations
       WHERE event_id = ?
       GROUP BY lot_id`,
      [input.eventId],
    );
    const allocations = allocationRows as any[];
    if (allocations.length !== 1) {
      throw new Error("这笔历史卖出关联了多个持仓编号，请先作废后按编号重新登记");
    }
    const lotId = Number(allocations[0]?.lot_id);
    if (!Number.isInteger(lotId) || lotId <= 0) {
      throw new Error("该卖出记录缺少原持仓编号，请先作废后重新登记");
    }
    const [closureRows] = await (conn as any).execute(
      `SELECT p.user_id, SUM(c.quantity) AS quantity
       FROM ledger_stock_participation_closures c
       INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
       WHERE c.sell_event_id = ?
       GROUP BY p.user_id`,
      [input.eventId],
    );
    const closingQuantity = numberValue(allocations[0]?.quantity);
    const profitAllocations = (closureRows as any[]).map((row) => ({
      userId: Number(row.user_id),
      percentage: !portfolioQuantityIsEmpty(original.symbol, closingQuantity) ? Number((numberValue(row.quantity) / closingQuantity * 100).toFixed(8)) : 0,
    })).filter((row) => Number.isInteger(row.userId) && row.userId > 0 && row.percentage > 0);
    sellCorrection = { lotId, profitAllocations };
  }
  if (isR1StockSaleFxScope(input.ledgerId, input.categoryId) && ['sell', 'reduce'].includes(original.event_type)) {
    const originalCurrency = stockCurrency(String(original.symbol || ''));
    const replacementCurrency = stockCurrency(normalizeSymbol(input.symbol || original.symbol));
    if (replacementCurrency !== originalCurrency) throw new Error('更正卖出不能改变原锁汇币种');
    const originalLock = (await readStockSaleFxLocks(conn, { ledgerId: input.ledgerId,
      categoryId: input.categoryId, eventIds: [input.eventId] })).get(input.eventId);
    if (originalCurrency !== 'CNY' && !validateStockSaleFxLock(originalLock, {
      eventId: input.eventId, currency: originalCurrency, ledgerId: input.ledgerId, categoryId: input.categoryId,
    })) throw new Error('原卖出缺少有效的冻结汇率，请先完成既有记录基准锁定再更正');
  }
  await voidStockTagEvent({
    ledgerId: input.ledgerId,
    categoryId: input.categoryId,
    eventId: input.eventId,
    userId: input.userId,
    systemRole: input.systemRole,
    reason: `更正：${String(input.reason || "").trim()}`,
  });
  return createStockTagEvent({
    ...input,
    correctsEventId: input.eventId,
    ...(sellCorrection || {}),
  });
}

/** A股D15:05发布 A_D + 严格早于D的最近已收盘纽约交易日；raw proof和旧金额不改写。 */
export async function refreshLedgerStockTagCloseSnapshots(options: {
  categoryId?: number;
  snapshotDate?: string;
} = {}): Promise<UnifiedStockClosePublicationResult> {
  const snapshotDate = options.snapshotDate || getUnifiedStockCloseSnapshotDate();
  const version = getUnifiedStockCloseVersion(snapshotDate);
  type CloseFailureDetails = {
    symbol?: string; expectedDate?: string; actualDate?: string; currency?: string; source?: string };
  const result: UnifiedStockClosePublicationResult = { categories: 0, symbols: 0, updated: 0,
    publishedCategories: 0, alreadyPublishedCategories: 0, skippedCategories: 0,
    complete: false, snapshotDate, version };
  const fail = (categoryId: number, stage: string, reason: string, details: CloseFailureDetails = {}) => {
    const failure = { categoryId, snapshotDate, reason,
      ...(details.symbol ? { missingSymbols: [details.symbol] } : {}), details: { stage, ...details } };
    (result.failures ??= []).push(failure);
    // Deliberately log only evidence metadata, never upstream errors, URLs or credentials.
    console.error('[37正规收盘] 未发布原因', failure);
  };
  const usSessionDate = getOvernightUsSessionDate(snapshotDate);
  if (!isStockMarketSession(snapshotDate, 'A') || !usSessionDate || !isUnifiedStockCloseReady(snapshotDate) || closeRefreshInProgress) return result;
  const marketCutoff = (symbol: string) => stockCurrency(symbol) === 'USD' ? usSessionDate : snapshotDate;
  closeRefreshInProgress = true;
  try {
    await ensureLedgerStockPortfolioTables();
    await ensureStockCalendarResultTable();
    const conn = await getDbConnection();
    if (!conn) throw new Error("数据库连接不可用");
    const requestedCategoryId = Number(options.categoryId || 0);
    if (options.categoryId !== undefined && (!Number.isInteger(requestedCategoryId) || requestedCategoryId <= 0)) {
      throw new Error("补写日结时必须提供有效标签编号");
    }
    const [rows] = await (conn as any).execute(
      `SELECT id FROM ledger_categories
       WHERE ledgerId = ? AND parentId IS NULL AND accounting_mode = 'stock_portfolio'
       ${requestedCategoryId ? 'AND id = ?' : ''}`,
      requestedCategoryId ? [STOCK_LEDGER_ID, requestedCategoryId] : [STOCK_LEDGER_ID],
    );
    const observedSymbols = new Set<string>();
    let evidenceChanged = false;
    for (const row of rows as any[]) {
      const categoryId = Number(row.id);
      let categoryCounted = false;
      try {
      const activationDate = await getCryptoPortfolioActivationDate(categoryId, conn);
      // Persisted activation owns this scope even when every crypto opening has been voided.
      if (activationDate && snapshotDate >= activationDate) continue;
      // Reconstruct at each market's price date; registration time is not a trade-date substitute.
      const [lotRows] = await (conn as any).execute(
        `SELECT l.id, l.symbol, l.unit_cost, l.initial_quantity,
          DATE_FORMAT(opening.actual_traded_at, '%Y-%m-%d %H:%i:%s') AS actual_traded_at
         FROM ledger_stock_lots l
         INNER JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
          AND opening.ledger_id = l.ledger_id AND opening.category_id = l.category_id AND opening.status = 'active'
         WHERE l.ledger_id = ? AND l.category_id = ?`, [STOCK_LEDGER_ID, categoryId],
      );
      if (!(lotRows as any[]).length) continue;
      const [saleRows] = await (conn as any).execute(
        `SELECT e.id, e.symbol, e.quantity, e.execution_price, e.transaction_fee,
          DATE_FORMAT(e.actual_traded_at, '%Y-%m-%d %H:%i:%s') AS actual_traded_at,
          COALESCE(SUM(a.quantity * l.unit_cost), 0) AS allocated_cost,
          COALESCE(SUM(CASE WHEN e.transaction_fee IS NOT NULL
            THEN a.quantity * COALESCE(opening.transaction_fee / NULLIF(l.initial_quantity, 0), l.unit_cost * ?)
            ELSE 0 END), 0) AS allocated_buy_fee,
          JSON_ARRAYAGG(JSON_OBJECT('lotId', a.lot_id, 'quantity', a.quantity)) AS allocations
         FROM ledger_stock_events e
         LEFT JOIN ledger_stock_event_lot_allocations a ON a.event_id = e.id
         LEFT JOIN ledger_stock_lots l ON l.id = a.lot_id AND l.ledger_id = e.ledger_id AND l.category_id = e.category_id
         LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
         WHERE e.ledger_id = ? AND e.category_id = ? AND e.status = 'active' AND e.event_type IN ('reduce','sell')
         GROUP BY e.id`, [STOCK_TRADE_FEE_RATE, STOCK_LEDGER_ID, categoryId]);
      const lots = (lotRows as any[]).filter(lot => !isCryptoPortfolioSymbol(lot.symbol)).map(lot => ({ ...lot,
        start_date: marketSessionDateFromBeijingTradeTimestamp(lot.actual_traded_at, stockMarket(String(lot.symbol)) as 'A' | 'US') }));
      const sales = (saleRows as any[]).filter(sale => !isCryptoPortfolioSymbol(sale.symbol)).map(sale => ({ ...sale,
        close_date: marketSessionDateFromBeijingTradeTimestamp(sale.actual_traded_at, stockMarket(String(sale.symbol)) as 'A' | 'US') }));
      if (lots.some(lot => !lot.start_date) || sales.some(sale => !sale.close_date)) {
        fail(categoryId, 'trade_history', 'missing_actual_trade_date');
        result.categories++; categoryCounted = true; result.skippedCategories!++; continue;
      }
      const applicableLots = lots.filter(lot => String(lot.start_date) <= marketCutoff(String(lot.symbol)));
      if (!applicableLots.length) continue;
      const applicableSales = sales.filter(sale => String(sale.close_date) <= marketCutoff(String(sale.symbol)));
      const soldByLot = new Map<number, number>();
      for (const sale of applicableSales) {
        const allocations = typeof sale.allocations === 'string' ? JSON.parse(sale.allocations) : sale.allocations;
        for (const allocation of allocations ?? []) if (allocation.lotId != null) {
          const id = Number(allocation.lotId);
          soldByLot.set(id, (soldByLot.get(id) ?? 0) + numberValue(allocation.quantity));
        }
      }
      const active = applicableLots.map(lot => ({ id: Number(lot.id), symbol: String(lot.symbol), unitCost: numberValue(lot.unit_cost),
        quantity: Math.max(0, numberValue(lot.initial_quantity) - (soldByLot.get(Number(lot.id)) ?? 0)) })).filter(lot => lot.quantity > EPSILON);
      const symbols = Array.from(new Set(active.map(lot => lot.symbol)));
      result.categories++;
      categoryCounted = true;
      symbols.forEach(symbol => observedSymbols.add(symbol));
      const tx = await getDbTransactionConnection();
      if (!tx) throw new Error('数据库事务连接不可用');
      const lockName = `stock37:${categoryId}:${snapshotDate}:${version.split(':')[0]}`;
      let locked = false, transaction = false;
      try {
        const [lockRows] = await (tx as any).execute('SELECT GET_LOCK(?,0) AS acquired', [lockName]);
        locked = Number((lockRows as any[])[0]?.acquired) === 1;
        if (!locked) { fail(categoryId, 'lock', 'busy'); result.skippedCategories!++; continue; }
        const [existing] = await (tx as any).execute(
          `SELECT category_id FROM ledger_stock_unified_close_category_publications
           WHERE ledger_id=? AND category_id=? AND snapshot_date=? AND policy_version=?`,
          [STOCK_LEDGER_ID, categoryId, snapshotDate, version]);
        const alreadyPublished = (existing as any[]).length > 0;
        // An immutable publication must not hide evidence needed by a later backdated trade.
        // Recheck the current symbol coverage, but never overwrite the old publication amount.
        // Both old and new raw proofs are accepted by source + true session, never publication version.
        const hasUsd = applicableLots.some(lot => stockCurrency(String(lot.symbol)) === 'USD');
        const [savedFxRows] = hasUsd ? await (tx as any).execute(
          `SELECT usd_cny_rate, source,
             DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
             DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at FROM ledger_stock_unified_close_fx
           WHERE ledger_id=? AND category_id=? AND snapshot_date=? AND policy_version=?`,
          [STOCK_LEDGER_ID, categoryId, snapshotDate, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION]) : [[]];
        // Archive first. Start the 15:05 capture BEFORE stock HTTP work; a slow stock source
        // must not push a Sina FX observation beyond cutoff. Attach rejection handling now.
        const fxPromise = hasUsd && !(savedFxRows as any[]).length
          ? Promise.resolve().then(() => fetchStockUsdCnyAtClose(snapshotDate))
            .then(quote => ({ quote, failed: false }), () => ({ quote: null, failed: true }))
          : Promise.resolve({ quote: null, failed: false });
        const allowedSources = ['unified_close_yahoo', 'unified_close_tushare', 'unified_close_sina'];
        const quoteFailure = (symbol: string, quote: UnifiedCloseQuote | undefined): string | null => {
          if (!quote) return 'not_found';
          if (!quote.priceDate) return 'missing_date';
          if (!isUnifiedStockCloseQuoteForDate(quote, marketCutoff(symbol))) return 'bad_price_or_date';
          if (quote.currency !== stockCurrency(symbol)) return 'bad_currency';
          if (!allowedSources.includes(quote.source)) return 'bad_source';
          if (!isTrustedMemberCalendarClose({ ...quote, symbol, capturedAt: quote.updatedAt })) return 'untrusted_close';
          return null;
        };
        const quotes: Record<string, UnifiedCloseQuote> = {};
        const rejectedProofs: Record<string, UnifiedCloseQuote> = {};
        if (symbols.length) {
          const [proofRows] = await (tx as any).execute(
            `SELECT symbol, DATE_FORMAT(session_date,'%Y-%m-%d') AS session_date, price, currency, source,
               DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
             FROM ledger_stock_unified_close_prices WHERE ledger_id=? AND category_id=?
               AND session_date IN (?,?) AND symbol IN (${symbols.map(() => '?').join(',')})
               AND source IN ('unified_close_yahoo','unified_close_tushare','unified_close_sina') ORDER BY captured_at ASC`,
            [STOCK_LEDGER_ID, categoryId, snapshotDate, usSessionDate, ...symbols]);
          for (const proof of proofRows as any[]) {
            const symbol = String(proof.symbol), priceDate = normalizeStoredDate(proof.session_date) || '';
            const quote: UnifiedCloseQuote = { price: numberValue(proof.price), currency: proof.currency,
              source: String(proof.source), updatedAt: toBeijingWallClockIso(proof.captured_at), priceDate };
            if (!quoteFailure(symbol, quote)) quotes[symbol] = quote;
            else rejectedProofs[symbol] = quote;
          }
        }
        const missing = symbols.filter(symbol => !quotes[symbol]);
        const quotesPromise = missing.length
          ? Promise.resolve().then(() => fetchOvernightUnifiedCloseQuotes(missing, snapshotDate))
            .then(fetched => ({ fetched, failed: false }), () => ({ fetched: {} as Record<string, UnifiedCloseQuote>, failed: true }))
          : Promise.resolve({ fetched: {} as Record<string, UnifiedCloseQuote>, failed: false });
        const [fxFetch, quoteFetch] = await Promise.all([fxPromise, quotesPromise]);
        for (const symbol of missing) {
          const candidate = quoteFetch.fetched[symbol];
          const reason = quoteFailure(symbol, candidate);
          if (!reason) quotes[symbol] = candidate;
          else {
            const rejected = candidate || rejectedProofs[symbol];
            fail(categoryId, 'quote', rejected ? quoteFailure(symbol, rejected)! : quoteFetch.failed ? 'fetch_failed' : reason,
              { symbol, expectedDate: marketCutoff(symbol), actualDate: rejected?.priceDate || '',
                currency: rejected?.currency || '', source: rejected?.source || '' });
          }
        }
        let fxArchive = (savedFxRows as any[])[0] || null;
        let rate = numberValue(fxArchive?.usd_cny_rate);
        if (!fxArchive && fxFetch.quote) {
          const fetched = fxFetch.quote;
          rate = Number(Number(fetched.usdCnyRate).toFixed(8));
          fxArchive = { usd_cny_rate: rate, source: fetched.source, quote_as_of: fetched.asOf, locked_at: fetched.lockedAt };
        }
        let validFx = !hasUsd;
        if (hasUsd) {
          const cutoff = Date.parse(`${snapshotDate}T15:05:00+08:00`);
          const quoteAt = Date.parse(toBeijingWallClockIso(fxArchive?.quote_as_of));
          const lockedAt = Date.parse(toBeijingWallClockIso(fxArchive?.locked_at));
          validFx = Number.isFinite(rate) && rate > 0
            && ['yahoo_usdcny_5m', 'sina_usdcny'].includes(String(fxArchive?.source))
            && Number.isFinite(quoteAt) && quoteAt <= cutoff && cutoff - quoteAt <= 30 * 60_000 && lockedAt === cutoff;
          if (!validFx) fail(categoryId, 'fx', !fxArchive ? 'not_found'
            : !Number.isFinite(rate) || rate <= 0 ? 'bad_rate'
            : !['yahoo_usdcny_5m', 'sina_usdcny'].includes(String(fxArchive.source)) ? 'bad_source' : 'bad_cutoff',
          { expectedDate: `${snapshotDate}T15:05:00+08:00`, actualDate: fxArchive ? toBeijingWallClockIso(fxArchive.quote_as_of) : '',
            currency: 'USD/CNY', source: fxArchive?.source || '' });
        }
        let completeEvidence = symbols.every(symbol => !!quotes[symbol]) && validFx;
        if (alreadyPublished && !missing.length && completeEvidence && (!hasUsd || (savedFxRows as any[]).length > 0)) {
          result.alreadyPublishedCategories!++; continue;
        }
        const verifiedSymbols = symbols.filter(symbol => !!quotes[symbol]);
        if (!verifiedSymbols.length && !(hasUsd && validFx) && !completeEvidence) {
          result.skippedCategories!++; continue;
        }
        await (tx as any).beginTransaction(); transaction = true;
        let addedEvidence = 0;
        for (const symbol of verifiedSymbols) {
          const quote = quotes[symbol];
          // Existing verified evidence is immutable, including the administrator's historic import.
          const [inserted] = await (tx as any).execute(
            `INSERT IGNORE INTO ledger_stock_unified_close_prices
             (ledger_id,category_id,symbol,session_date,price,currency,source,policy_version,captured_at)
             VALUES (?,?,?,?,?,?,?,?,NOW())`,
            [STOCK_LEDGER_ID, categoryId, symbol, quote.priceDate, quote.price, quote.currency, quote.source, 'cn-us-regular-close-v1']);
          const added = Number(inserted.affectedRows || 0);
          addedEvidence += added;
          // An ignored fetch is not proof of persistence: the immutable key may contain
          // an invalid older row. Never publish a fetched price that was not archived.
          if (!added && missing.includes(symbol)) {
            const [persistedRows] = await (tx as any).execute(
              `SELECT symbol, DATE_FORMAT(session_date,'%Y-%m-%d') AS session_date, price, currency, source,
                 DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
               FROM ledger_stock_unified_close_prices WHERE ledger_id=? AND category_id=? AND symbol=?
                 AND session_date=? AND policy_version=? FOR UPDATE`,
              [STOCK_LEDGER_ID, categoryId, symbol, quote.priceDate, 'cn-us-regular-close-v1']);
            const proof = (persistedRows as any[])[0];
            const persisted = proof ? { price: numberValue(proof.price), currency: proof.currency,
              source: String(proof.source), updatedAt: toBeijingWallClockIso(proof.captured_at),
              priceDate: normalizeStoredDate(proof.session_date) || '' } : undefined;
            if (persisted && !quoteFailure(symbol, persisted)) quotes[symbol] = persisted;
            else {
              delete quotes[symbol]; completeEvidence = false;
              fail(categoryId, 'quote', 'evidence_insert_ignored', { symbol, expectedDate: marketCutoff(symbol),
                actualDate: persisted?.priceDate || '', currency: persisted?.currency || '', source: persisted?.source || '' });
            }
          }
        }
        if (hasUsd && validFx && fxArchive) {
          const [inserted] = await (tx as any).execute(
            `INSERT IGNORE INTO ledger_stock_unified_close_fx
             (ledger_id,category_id,snapshot_date,policy_version,usd_cny_rate,source,quote_as_of,locked_at)
             VALUES (?,?,?,?,?,?,?,?)`,
            [STOCK_LEDGER_ID, categoryId, snapshotDate, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION, rate, fxArchive.source,
              typeof fxArchive.quote_as_of === 'string' && fxArchive.quote_as_of.includes('T') ? toMysqlBeijingDateTime(fxArchive.quote_as_of) : fxArchive.quote_as_of,
              typeof fxArchive.locked_at === 'string' && fxArchive.locked_at.includes('T') ? toMysqlBeijingDateTime(fxArchive.locked_at) : fxArchive.locked_at]);
          addedEvidence += Number(inserted.affectedRows || 0);
          const [lockedFxRows] = await (tx as any).execute(
            `SELECT usd_cny_rate,source,
               DATE_FORMAT(quote_as_of,'%Y-%m-%d %H:%i:%s') AS quote_as_of,
               DATE_FORMAT(locked_at,'%Y-%m-%d %H:%i:%s') AS locked_at FROM ledger_stock_unified_close_fx
             WHERE ledger_id=? AND category_id=? AND snapshot_date=? AND policy_version=? FOR UPDATE`,
            [STOCK_LEDGER_ID, categoryId, snapshotDate, STOCK_UNIFIED_CLOSE_FX_POLICY_VERSION]);
          const lockedFx = (lockedFxRows as any[])[0];
          if (!lockedFx || Math.abs(numberValue(lockedFx.usd_cny_rate) - rate) > 0.00000001
            || lockedFx.source !== fxArchive.source
            || Date.parse(toBeijingWallClockIso(lockedFx.quote_as_of)) !== Date.parse(toBeijingWallClockIso(fxArchive.quote_as_of))
            || Date.parse(toBeijingWallClockIso(lockedFx.locked_at)) !== Date.parse(toBeijingWallClockIso(fxArchive.locked_at))) {
            throw new Error('已锁定的日结汇率冲突，禁止覆盖或按另一汇率发布');
          }
        }
        if (completeEvidence && !alreadyPublished) {
          const downsideRules = await readStockLotDownsideRules(tx, STOCK_LEDGER_ID, categoryId, true);
          const downsideSales = downsideRules.length ? await readStockLotDownsideSales(tx, STOCK_LEDGER_ID, categoryId) : [];
          // Writer-only historical realized amount; never alter the existing funds API helper.
          const realized = applicableSales.reduce((total, sale) => {
            const multiplier = stockCurrency(String(sale.symbol)) === 'USD' ? rate : 1;
            const allocations = typeof sale.allocations === 'string' ? JSON.parse(sale.allocations) : sale.allocations;
            const adjustment = (allocations ?? []).reduce((n: number, allocation: any) => {
              const saved = downsideSales.find(s => s.lotId === Number(allocation.lotId) && s.eventId === Number(sale.id));
              const counted = countedDownsideSalePrice(downsideRules, Number(allocation.lotId), numberValue(sale.execution_price), toBeijingWallClockIso(sale.actual_traded_at), saved);
              if (counted === null) throw new Error('欠保证金日结缺少可核验卖出基准');
              return n + (counted - numberValue(sale.execution_price)) * numberValue(allocation.quantity);
            }, 0);
            return total + (numberValue(sale.quantity) * numberValue(sale.execution_price)
              + adjustment - numberValue(sale.transaction_fee) - numberValue(sale.allocated_cost) - numberValue(sale.allocated_buy_fee)) * multiplier;
          }, 0);
          let cost = 0, marketValue = 0;
          const downsideRuleAudit: Array<{ lotId: number; version: number; rawPrice: number; countedPrice: number; effectiveAt: string }> = [];
          for (const lot of active) {
            const multiplier = stockCurrency(lot.symbol) === 'USD' ? rate : 1;
            cost += lot.quantity * lot.unitCost * multiplier;
            const value = valueStockLotDownside({ lotId: lot.id, quantity: lot.quantity, entryPrice: lot.unitCost,
              rawPrice: quotes[lot.symbol].price, rules: downsideRules, asOf: stockLotDownsidePriceAsOf(lot.symbol, quotes[lot.symbol].priceDate) });
            if (value.countedMarketValue === null) throw new Error('欠保证金日结缺少可核验历史基准');
            marketValue += value.countedMarketValue! * multiplier;
            if (value.downsideRule) downsideRuleAudit.push({ lotId: lot.id, version: value.downsideRule.version,
              rawPrice: quotes[lot.symbol].price, countedPrice: value.countedMarketPrice!, effectiveAt: value.downsideRule.effectiveAt });
          }
          // Raw publication amounts remain real-price evidence, including for future new publications.
          const rawMarketValue = active.reduce((sum, lot) => sum + lot.quantity * quotes[lot.symbol].price * (stockCurrency(lot.symbol) === 'USD' ? rate : 1), 0);
          const rawRealized = applicableSales.reduce((sum, sale) => sum + (numberValue(sale.quantity) * numberValue(sale.execution_price)
            - numberValue(sale.transaction_fee) - numberValue(sale.allocated_cost) - numberValue(sale.allocated_buy_fee)) * (stockCurrency(String(sale.symbol)) === 'USD' ? rate : 1), 0);
          await (tx as any).execute(
            `INSERT INTO ledger_stock_unified_close_category_publications
             (ledger_id,category_id,snapshot_date,policy_version,market_value,cost_value,floating_pnl,realized_pnl,total_pnl,position_count,usd_cny_rate,quotes_json)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            [STOCK_LEDGER_ID, categoryId, snapshotDate, version, rawMarketValue, cost, rawMarketValue - cost, rawRealized,
              rawMarketValue - cost + rawRealized, symbols.length, hasUsd ? rate : null, JSON.stringify({ ...quotes,
                ...(downsideRuleAudit.length ? { __stockLotDownside: { audit: downsideRuleAudit, countedMarketValue: marketValue, countedRealizedPnl: realized } } : {}),
                ...(hasUsd && fxArchive ? { __usdCnyFx: { pair: 'USD/CNY', rate, source: fxArchive.source,
                  quoteAsOf: toBeijingWallClockIso(fxArchive.quote_as_of), lockedAt: toBeijingWallClockIso(fxArchive.locked_at) } } : {}) })]);
        }
        // Generation and new proof must commit together, including a partial recovery.
        if (addedEvidence > 0) await markStockCalendarResultDirty(tx, categoryId);
        await (tx as any).commit(); transaction = false;
        if (!completeEvidence) result.skippedCategories!++;
        else if (alreadyPublished) result.alreadyPublishedCategories!++;
        else result.publishedCategories!++;
        result.updated += verifiedSymbols.length;
        evidenceChanged ||= addedEvidence > 0;
      } catch (error) {
        if (transaction) {
          try { await (tx as any).rollback(); } catch { fail(categoryId, 'rollback', 'publication_error'); }
        }
        result.skippedCategories!++;
        fail(categoryId, 'transaction', 'publication_error');
      } finally {
        try {
          if (locked) await (tx as any).execute('SELECT RELEASE_LOCK(?)', [lockName]);
        } catch { fail(categoryId, 'release_lock', 'publication_error'); }
        try {
          if (typeof (tx as any).release === 'function') (tx as any).release();
        } catch { fail(categoryId, 'release_connection', 'publication_error'); }
      }
      } catch {
        if (!categoryCounted) result.categories++;
        result.skippedCategories!++;
        fail(categoryId, 'category', 'publication_error');
      }
    }
    result.symbols = observedSymbols.size;
    result.complete = result.categories > 0 && result.skippedCategories === 0
      && Number(result.publishedCategories) + Number(result.alreadyPublishedCategories) === result.categories;
    if (result.publishedCategories || evidenceChanged) invalidateMemberStockReadCaches();
    return result;
  } finally {
    closeRefreshInProgress = false;
  }
}

/**
 * 交易时段每五分钟刷新37号股票标签当前市值。
 * 盘中报价单独保存，不触碰日历、每日盈亏或15:05才固化的盘尾快照。
 */
export async function refreshLedgerStockTagIntradaySnapshots(): Promise<{ categories: number; symbols: number; updated: number }> {
  if (intradayRefreshInProgress) return { categories: 0, symbols: 0, updated: 0 };
  intradayRefreshInProgress = true;
  try {
    await ensureLedgerStockPortfolioTables();
    const conn = await getDbConnection();
    if (!conn) throw new Error("数据库连接不可用");
    const [rows] = await (conn as any).execute(
      `SELECT id FROM ledger_categories
       WHERE ledgerId = ? AND parentId IS NULL AND accounting_mode = 'stock_portfolio'`,
      [STOCK_LEDGER_ID],
    );
    const categoryIds = (rows as any[]).map((row) => Number(row.id));
    const symbolsByCategory = new Map<number, string[]>();
    const allSymbols = new Set<string>();
    for (const categoryId of categoryIds) {
      const lots = await getActiveLots(categoryId);
      const symbols = Array.from(new Set(
        lots.filter((lot) => !isCryptoPortfolioSymbol(lot.symbol) && lot.remainingQuantity > EPSILON).map((lot) => lot.symbol),
      ));
      symbolsByCategory.set(categoryId, symbols);
      symbols.forEach((symbol) => allSymbols.add(symbol));
    }
    if (allSymbols.size === 0) return { categories: categoryIds.length, symbols: 0, updated: 0 };

    const quotes = await fetchIntradayStockQuotes(Array.from(allSymbols));
    const date = beijingDate();
    let updated = 0;
    for (const [categoryId, symbols] of Array.from(symbolsByCategory.entries())) {
      for (const symbol of symbols) {
        const quote = quotes[symbol];
        if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) continue;
        const priceDate = quote.priceDate || date;
        // A 股仍按北京时间当日过滤；美股报价日期以交易所返回的纽约交易日为准。
        if (stockCurrency(symbol) === 'CNY' && priceDate !== date) continue;
        await (conn as any).execute(
          `INSERT INTO ledger_stock_quote_history
           (ledger_id, category_id, symbol, price, price_date, captured_at, source)
           VALUES (?, ?, ?, ?, ?, NOW(), 'intraday')`,
          [STOCK_LEDGER_ID, categoryId, symbol, quote.price, priceDate],
        );
        await (conn as any).execute(
          `INSERT INTO ledger_stock_intraday_quotes
           (ledger_id, category_id, symbol, price, price_date, captured_at)
           VALUES (?, ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             price = VALUES(price), price_date = VALUES(price_date), captured_at = NOW()`,
          [STOCK_LEDGER_ID, categoryId, symbol, quote.price, priceDate],
        );
        // Native background quote path only: opening the owner/member page never arms or triggers.
        // Display updatedAt/priceDate retain legacy fallbacks. Only the provider's real instant
        // and its exchange date may activate a rule; the processor rechecks age/session/armedAt.
        if (quote.autoTriggerEligible === true && quote.autoTriggerObservedAt && quote.autoTriggerPriceDate) {
          try {
            const triggered = await processStockLotDownsideAutoQuote({ ledgerId: 37, categoryId, symbol,
              price: quote.price, currency: quote.currency, priceDate: quote.autoTriggerPriceDate,
              observedAt: quote.autoTriggerObservedAt, source: quote.source });
            if (triggered.length) invalidateMemberStockReadCaches();
          } catch (error) {
            console.warn('[37自动强平] 本笔触发检查失败，保留待触发，不阻断行情刷新:', error instanceof Error ? error.message : '核验失败');
          }
        }
        updated += 1;
      }
    }
    console.log(`[37股票盘中] ${date}：标签 ${categoryIds.length} 个，跟踪 ${allSymbols.size} 只，更新 ${updated} 条行情`);
    return { categories: categoryIds.length, symbols: allSymbols.size, updated };
  } finally {
    intradayRefreshInProgress = false;
  }
}

async function getStockLotParticipationMatrixInternal(categoryId: number, lotId?: number) {
  if (lotId !== undefined && (!Number.isSafeInteger(lotId) || lotId <= 0)) throw new Error("持仓编号无效");
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const downsideRules = await readStockLotDownsideRules(conn, STOCK_LEDGER_ID, categoryId, false, lotId);
  const overrides = await readUserTagDownsideOverrides(conn, STOCK_LEDGER_ID);
  const userRuleCache = new Map<number, StockLotDownsideRule[]>();
  const userRulesFor = (userId: number) => {
    if (!userRuleCache.has(userId)) userRuleCache.set(userId, stockUserDownsideRules(downsideRules, overrides, userId, categoryId));
    return userRuleCache.get(userId)!;
  };
  const valuationAt = new Date();
  let transferClosures = await readStockTransferClosures(conn, STOCK_LEDGER_ID, categoryId);
  if (lotId !== undefined) transferClosures = transferClosures.filter((closure) => closure.lotId === lotId);
  const transferAmounts = aggregateTransferClosuresByParticipation(transferClosures);
  const countedNativeAmounts = await readCountedNativeParticipationAmounts(conn, categoryId, undefined, downsideRules, overrides, transferClosures);
  const countedFrozenAmounts = downsideRules.length || transferClosures.length ? await readFrozenParticipationAmounts(conn, categoryId, undefined, true, downsideRules, overrides, transferClosures) : new Map();
  let memberEpochs = downsideRules.length ? await readStockLotDownsideMemberEpochs(conn, STOCK_LEDGER_ID, categoryId) : [];
  if (lotId !== undefined) memberEpochs = memberEpochs.filter((epoch) => epoch.lotId === lotId);
  const [lotRows] = await (conn as any).execute(
    `SELECT l.id, l.symbol, l.stock_name, l.opened_at, l.initial_quantity, l.unit_cost,
            COALESCE(l.note, opening_event.note, '') AS note,
            opening_event.market_reference_price AS opening_reference_price,
            COALESCE(opening_event.actual_traded_at, l.opened_at) AS actual_traded_at,
            COALESCE(SUM(CASE WHEN e.status = 'active' THEN a.quantity ELSE 0 END), 0) AS globally_sold_quantity,
            COALESCE(SUM(CASE WHEN e.status = 'active' AND e.event_type IN ('reduce','sell') THEN a.quantity ELSE 0 END), 0) AS observation_sold_quantity,
            CASE WHEN SUM(CASE WHEN e.status = 'active' AND e.event_type IN ('reduce','sell')
              AND (e.execution_price IS NULL OR e.execution_price < 0) THEN 1 ELSE 0 END) > 0
              THEN NULL ELSE SUM(CASE WHEN e.status = 'active' AND e.event_type IN ('reduce','sell')
                THEN a.quantity * e.execution_price ELSE 0 END) END AS observation_sold_value,
            MAX(CASE WHEN e.status = 'active' AND e.event_type IN ('reduce','sell')
              THEN COALESCE(e.actual_traded_at, e.server_registered_at) ELSE NULL END) AS observation_sold_at
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     LEFT JOIN ledger_stock_event_lot_allocations a ON a.lot_id = l.id
     LEFT JOIN ledger_stock_events e ON e.id = a.event_id
     WHERE l.category_id = ? AND opening_event.status = 'active'
       ${lotId === undefined ? '' : 'AND l.id = ?'}
     GROUP BY l.id
     ORDER BY l.opened_at ASC, l.id ASC`,
    lotId === undefined ? [categoryId] : [categoryId, lotId],
  );
  const [members] = await (conn as any).execute(
    `SELECT lm.userId, lm.role, u.username, u.name
     FROM ledger_members lm
     LEFT JOIN users u ON u.id = lm.userId
     WHERE lm.ledgerId = ?
     ORDER BY CASE lm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, lm.id ASC`,
    [STOCK_LEDGER_ID],
  );
  const [participationRows] = await (conn as any).execute(
    `SELECT p.id, p.lot_id, p.user_id, p.allocated_quantity, p.remaining_quantity, p.entry_price,
            DATE_FORMAT(COALESCE(MAX(p.start_date), DATE(MAX(l.opened_at))), '%Y-%m-%d') AS start_date,
            DATE_FORMAT(p.start_date, '%Y-%m-%d') AS stored_start_date,
            DATE_FORMAT(MAX(p.pause_date), '%Y-%m-%d') AS pause_date,
            DATE_FORMAT(p.assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at, p.assigned_by,
            COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity ELSE 0 END), 0) AS closed_quantity,
            CASE WHEN SUM(CASE WHEN closed_event.status = 'active' AND (c.sale_price IS NULL OR c.quantity IS NULL) THEN 1 ELSE 0 END) > 0 THEN NULL ELSE COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity * c.sale_price ELSE 0 END), 0) END AS closed_value,
            CASE WHEN p.entry_price IS NULL OR SUM(CASE WHEN closed_event.status = 'active' AND (c.sale_price IS NULL OR c.quantity IS NULL) THEN 1 ELSE 0 END) > 0 THEN NULL ELSE COALESCE(SUM(CASE WHEN closed_event.status = 'active' THEN c.quantity * (p.entry_price - c.sale_price) ELSE 0 END), 0) END AS realized_pnl
     FROM ledger_stock_lot_participations p
     INNER JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = p.ledger_id AND l.category_id = p.category_id
     LEFT JOIN ledger_stock_participation_closures c ON c.participation_id = p.id
     LEFT JOIN ledger_stock_events closed_event ON closed_event.id = c.sell_event_id AND closed_event.ledger_id = p.ledger_id AND closed_event.category_id = p.category_id AND closed_event.event_type IN ('sell','reduce')
     WHERE p.ledger_id = 37 AND p.category_id = ?
       ${lotId === undefined ? '' : 'AND p.lot_id = ?'}
     GROUP BY p.id
     ORDER BY p.assigned_at ASC, p.id ASC`,
    lotId === undefined ? [categoryId] : [categoryId, lotId],
  );
  const symbols = (lotRows as any[]).map((row) => String(row.symbol));
  // 初始标签管理必须与主组合共用同一报价优先级：盘中最新价 → 盘尾价 → 登记参考价。
  // 新开仓在下一轮盘中刷新前才会暂时使用登记参考价，不能让旧盘尾或登记价长期占用当前价。
  const [referenceQuotes, storedQuotes, intradayQuotes, cryptoQuotes] = await Promise.all([
    getLatestReferenceQuotes(categoryId),
    getLatestQuotes(categoryId, symbols),
    getLatestIntradayQuotes(categoryId, symbols),
    getLiveCryptoQuotes(symbols, { directFallback: true }),
  ]);
  const quoteMap = mergeLivePortfolioQuoteMaps(cryptoQuotes, referenceQuotes, storedQuotes, intradayQuotes);
  let observationRows = await getStockLotObservations(STOCK_LEDGER_ID, categoryId);
  if (lotId !== undefined) observationRows = observationRows.filter((observation) => observation.lotId === lotId);
  const today = beijingDate();
  const pauseContexts = await getStockObservationPauseContexts(observationRows, today);
  const observationsByLot = new Map<number, typeof observationRows>();
  for (const observation of observationRows) {
    const list = observationsByLot.get(observation.lotId) || [];
    list.push(observation);
    observationsByLot.set(observation.lotId, list);
  }
  const byLot = new Map<number, any[]>();
  const frozenParticipationAmounts = await readFrozenParticipationAmounts(conn, categoryId, undefined, false, undefined, undefined, transferClosures);
  for (const row of participationRows as any[]) {
    const lotId = Number(row.lot_id);
    const list = byLot.get(lotId) || [];
    const symbol = String((lotRows as any[]).find(lot => Number(lot.id) === lotId)?.symbol || '');
    const frozen = frozenParticipationAmountsOrFallback(row, symbol, frozenParticipationAmounts.get(Number(row.id)));
    list.push({
      id: Number(row.id), userId: Number(row.user_id),
      allocatedQuantity: calendarSourceNumber(row.allocated_quantity), remainingQuantity: calendarSourceNumber(row.remaining_quantity),
      closedQuantity: calendarSourceNumber(row.closed_quantity), entryPrice: calendarSourceNumber(row.entry_price),
      startDate: row.start_date || '', pauseDate: row.pause_date || '',
      storedStartDate: row.stored_start_date || '',
      assignedAt: toBeijingWallClockIso(row.assigned_at), assignedBy: Number(row.assigned_by),
      transferEntryAt: transferParticipationEntryAt(row, symbol, transferClosures),
      transferOutQuantity: transferAmounts.get(Number(row.id))?.quantity ?? 0,
      realizedPnl: row.realized_pnl == null ? null : calendarSourceNumber(row.realized_pnl) + (transferAmounts.get(Number(row.id))?.rawRealizedPnl ?? 0),
      countedRealizedPnl: countedNativeAmounts.has(Number(row.id)) ? countedNativeAmounts.get(Number(row.id))! : row.realized_pnl == null ? null : calendarSourceNumber(row.realized_pnl),
      countedRealizedPnlCny: countedFrozenAmounts.has(Number(row.id)) ? countedFrozenAmounts.get(Number(row.id))!.realizedPnlCny : frozen.realizedPnlCny,
      ...(isR1StockSaleFxScope(STOCK_LEDGER_ID, categoryId) ? {
        closedBuyValueCny: frozen.buyValueCny, closedSellValueCny: frozen.sellValueCny,
        realizedPnlCny: frozen.realizedPnlCny, closedFxLocked: frozen.fxLocked,
        fxLockedAt: frozen.fxLockedAt,
      } : {}),
    });
    byLot.set(lotId, list);
  }
  const lots = (lotRows as any[]).map((row) => {
    const initialQuantity = numberValue(row.initial_quantity);
    const globallySoldQuantity = numberValue(row.globally_sold_quantity);
    const currentQuantity = portfolioRemainingQuantity(String(row.symbol), initialQuantity, globallySoldQuantity);
    const symbol = String(row.symbol);
    const marketQuote = quoteMap[symbol];
    const marketPrice = marketQuote?.price ?? null;
    const marketQuoteSource = isCryptoPortfolioSymbol(symbol) ? (marketQuote?.providerSource || 'unavailable') : marketQuote === intradayQuotes[symbol]
      ? 'intraday'
      : marketQuote === storedQuotes[symbol]
        ? 'close'
        : marketQuote === referenceQuotes[symbol]
          ? 'reference'
          : 'unavailable';
    const participations = byLot.get(Number(row.id)) || [];
    const activeAllocatedQuantity = participations.reduce((total, item) => total + item.remainingQuantity, 0);
    return {
      id: Number(row.id), symbol: String(row.symbol), stockName: String(row.stock_name),
      currency: stockCurrency(symbol), market: stockMarket(symbol),
      // 使用管理员登记的实际成交/接单时间（精确到秒），不受后续日度估值影响。
      openedAt: isCryptoPortfolioSymbol(symbol) ? toBeijingWallClockIso(row.opened_at) : toIso(row.opened_at),
      actualTradedAt: isCryptoPortfolioSymbol(symbol) ? toBeijingWallClockIso(row.actual_traded_at) : toIso(row.actual_traded_at),
      unitCost: numberValue(row.unit_cost), openingReferencePrice: numberValue(row.opening_reference_price) || null,
      note: String(row.note || ""),
      initialQuantity, globallySoldQuantity, currentQuantity, marketPrice,
      ...valueStockLotDownside({ lotId: Number(row.id), quantity: currentQuantity, entryPrice: numberValue(row.unit_cost),
        rawPrice: marketPrice, rules: downsideRules, asOf: valuationAt }),
      marketQuoteSource, marketQuoteDate: marketQuote?.priceDate || null, marketQuoteUpdatedAt: marketQuote?.updatedAt || null,
      availableForParticipation: Math.max(0, currentQuantity - activeAllocatedQuantity),
      status: !portfolioQuantityIsEmpty(symbol, currentQuantity) ? "active" as const : "closed" as const,
      // 仅为沙箱观察预览提供同一纯函数的估值输入；不覆盖任何真实字段。
      observationValuation: {
        initialQuantity,
        lotCurrentQuantity: portfolioQuantityIsEmpty(symbol, portfolioRemainingQuantity(symbol, initialQuantity, numberValue(row.observation_sold_quantity)))
          ? 0 : portfolioRemainingQuantity(symbol, initialQuantity, numberValue(row.observation_sold_quantity)),
        soldQuantity: numberValue(row.observation_sold_quantity),
        soldValue: row.observation_sold_value === null || row.observation_sold_value === undefined ? null : Number(row.observation_sold_value),
        soldAt: row.observation_sold_at ? toIso(row.observation_sold_at) : null,
        soldDate: row.observation_sold_at ? normalizeStoredDate(row.observation_sold_at) : null,
      },
      // 已存暂停配置的as-of合同；任意新日期的预览调用只读PauseContext helper。
      pausedValuationByDate: Object.fromEntries((observationsByLot.get(Number(row.id)) || []).flatMap((observation) => {
        const context = pauseContexts.get(`${observation.lotId}:${observation.pauseDate}`);
        return context ? [[context.pauseDate, context]] : [];
      })) as Record<string, StockObservationPauseContext>,
      participations: groupStockParticipationSegments(participations.map((item) => ({
        ...item,
        currency: stockCurrency(symbol), market: stockMarket(symbol),
        countedTotalPnl: (() => {
          const value = valueStockLotDownside({ lotId: Number(row.id), quantity: item.remainingQuantity, entryPrice: item.entryPrice,
            rawPrice: marketPrice, rules: userRulesFor(item.userId), asOf: valuationAt, direction: 'counterparty',
            entryCountedOffset: resolvedDownsideMemberOffset({ lotId: Number(row.id), participationId: item.id,
              symbol, startDate: item.startDate, entryRawPrice: item.entryPrice, transferEntryAt: item.transferEntryAt,
              assignedAt: item.assignedAt, rules: userRulesFor(item.userId), epochs: isStockUserDownsideExemptSelection(userRulesFor(item.userId)) ? [] : memberEpochs, asOf: valuationAt }) });
          return item.countedRealizedPnl === null || (value.countedFloatingPnl === null && item.remainingQuantity > 0)
            ? null : item.countedRealizedPnl + (value.countedFloatingPnl ?? 0);
        })(),
        ...valueStockLotDownside({ lotId: Number(row.id), quantity: item.remainingQuantity, entryPrice: item.entryPrice,
          rawPrice: marketPrice, rules: userRulesFor(item.userId), asOf: valuationAt, direction: 'counterparty',
          entryCountedOffset: resolvedDownsideMemberOffset({ lotId: Number(row.id), participationId: item.id,
            symbol, startDate: item.startDate, entryRawPrice: item.entryPrice, transferEntryAt: item.transferEntryAt,
            assignedAt: item.assignedAt, rules: userRulesFor(item.userId), epochs: isStockUserDownsideExemptSelection(userRulesFor(item.userId)) ? [] : memberEpochs, asOf: valuationAt }) }),
        floatingPnl: marketPrice === null ? null : (item.entryPrice - marketPrice) * item.remainingQuantity,
        totalPnl: marketPrice === null && !portfolioQuantityIsEmpty(symbol, item.remainingQuantity)
          ? null : item.realizedPnl === null ? null : item.realizedPnl + (marketPrice === null ? 0 : (item.entryPrice - marketPrice) * item.remainingQuantity),
      })), transferClosures.filter(closure => closure.lotId === Number(row.id))),
      // 观察配置只附加展示，不进入 activeAllocatedQuantity 或 availableForParticipation。
      observations: (observationsByLot.get(Number(row.id)) || []).map((observation) => {
        const context = pauseContexts.get(`${observation.lotId}:${observation.pauseDate}`);
        const paused = observation.startDate <= today && !!observation.pauseDate && observation.pauseDate <= today;
        if (paused && !context) throw new Error("观察暂停估值批次不可用，请刷新后重试");
        const holding = buildPortfolioObservationHolding(
          context ? { ...observation, ...context.observationValuation } : observation,
          paused ? context?.quote ?? null : toStockObservationQuote(symbol, quoteMap, referenceQuotes, storedQuotes, intradayQuotes), today);
        return {
          userId: observation.userId, enabled: observation.enabled, quantity: observation.quantity,
          currency: stockCurrency(symbol), market: stockMarket(symbol),
          entryPrice: observation.entryPrice, startDate: observation.startDate,
          pauseDate: observation.pauseDate || null,
          assignedBy: observation.assignedBy, createdAt: observation.createdAt, updatedAt: observation.updatedAt,
          currentQuantity: holding?.currentQuantity ?? 0,
          closedQuantity: holding?.closedQuantity ?? 0,
          floatingPnl: holding?.floatingPnl ?? null, closedPnl: holding?.closedPnl ?? null,
          totalPnl: holding?.totalPnl ?? null, status: holding?.status ?? 'disabled',
        };
      }),
    };
  });
  return {
    members: (members as any[]).map((member) => ({
      userId: Number(member.userId), role: member.role,
      name: member.name || member.username || `用户${member.userId}`,
    })),
    lots,
  };
}

export async function getStockLotParticipationMatrix(input: { ledgerId: number; categoryId: number; userId: number; systemRole?: string; isViewingAs?: boolean; lotId?: number }) {
  const cacheKey = `matrix:${input.ledgerId}:${input.categoryId}:${input.userId}:${input.lotId ?? 'all'}:${input.isViewingAs ? 1 : 0}`;
  return readTagPortfolioResult(cacheKey, () => loadStockLotParticipationMatrix(input));
}
async function loadStockLotParticipationMatrix(input: { ledgerId: number; categoryId: number; userId: number; systemRole?: string; isViewingAs?: boolean; lotId?: number }) {
  const access = await assertStockPresentationReadAccess(input, false);
  // The matrix names every participant and their allocated quantities.  It is an
  // administrator maintenance view only; ordinary members keep the separate
  // read-only endpoint that returns only their own allocations.
  if (!access.canEdit) throw new Error("仅37号账本所有者可查看全员股票份额");
  return { ...await getStockLotParticipationMatrixInternal(access.categoryId, input.lotId), canEdit: access.canEdit };
}

/**
 * Updates the display note for one holding number without changing the immutable
 * opening event or any balance, quantity, cost, allocation, or audit evidence.
 */
export async function updateStockTagLotNote(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  note: string;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const lotId = Number(input.lotId);
  if (!Number.isInteger(lotId) || lotId <= 0) throw new Error("持仓编号无效");
  const note = String(input.note ?? "").trim().slice(0, 3000);
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  const [rows] = await (conn as any).execute(
    `SELECT l.id
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     WHERE l.id = ? AND l.category_id = ? AND opening_event.status = 'active'
     LIMIT 1`,
    [lotId, access.categoryId],
  );
  if ((rows as any[]).length === 0) throw new Error("持仓编号不存在或已作废");
  // Empty string is intentionally stored as an explicit cleared note. NULL is reserved
  // for legacy rows so those rows continue to display their original opening-event note.
  await (conn as any).execute(
    `UPDATE ledger_stock_lots SET note = ? WHERE id = ? AND category_id = ?`,
    [note, lotId, access.categoryId],
  );
  invalidateMemberStockReadCaches();
  return { success: true, note };
}


/** 开启观察原子释放该用户本批次未结算真实余量；不是卖出，不触碰历史结算或资金。 */
export async function setStockLotObservation(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  targetUserId: number;
  enabled: boolean;
  quantity: number;
  entryPrice?: number;
  startDate?: string;
  pauseDate?: string;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  // Required identities must never become SQL NULL (including in the access query).
  if (!Number.isSafeInteger(input.categoryId) || input.categoryId <= 0) throw new Error("标签编号无效");
  if (!Number.isSafeInteger(input.userId) || input.userId <= 0) throw new Error("操作用户编号无效");
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error("持仓编号无效");
  if (!Number.isSafeInteger(input.targetUserId) || input.targetUserId <= 0) throw new Error("观察成员编号无效");
  const rawQuantity = validateStockObservationQuantity(input.quantity);
  const quantity = Number(rawQuantity.toFixed(8));
  if (typeof input.enabled !== 'boolean') throw new Error("观察开关必须是布尔值");
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, false, input.isViewingAs);
  const specifiedEntryPrice = input.entryPrice === undefined ? undefined : validateStockObservationEntryPrice(input.entryPrice);
  const specifiedStartDate = input.startDate === undefined ? undefined : validateStockObservationStartDate(input.startDate);
  const conn = await getDbConnection();
  if (!conn) throw new Error("数据库连接不可用");
  if (!await stockObservationTableExists(conn)) throw new Error("观察账户表尚未初始化，请由管理员授权执行迁移；本接口不会自动建表");
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const [memberRows] = await (tx as any).execute(
      `SELECT userId FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1 FOR UPDATE`,
      [access.ledgerId, input.targetUserId],
    );
    if ((memberRows as any[]).length === 0) throw new Error("该用户不是37号账本成员");
    // 与真实分配共用批次锁；不受全实配或历史卖出限制，再锁定目标真实参与行。
    const [lotRows] = await (tx as any).execute(
      `SELECT l.id, l.symbol, l.unit_cost, l.opened_at
       FROM ledger_stock_lots l
       INNER JOIN ledger_stock_events e ON e.id = l.opened_event_id AND e.ledger_id = l.ledger_id AND e.category_id = l.category_id
       WHERE l.id = ? AND l.ledger_id = ? AND l.category_id = ? AND e.status = 'active' FOR UPDATE`,
      [input.lotId, access.ledgerId, access.categoryId],
    );
    const lot = (lotRows as any[])[0];
    if (!lot) throw new Error("股票批次不存在或已作废");
    validateCryptoQuantity(String(lot.symbol), rawQuantity, true);
    await assertStockTransferAllocationMutable(tx, access.ledgerId, access.categoryId, input.lotId, input.targetUserId);
    const [participationRows] = await (tx as any).execute(
      `SELECT id, ledger_id, category_id, allocated_quantity, remaining_quantity
       FROM ledger_stock_lot_participations WHERE lot_id = ? AND user_id = ? FOR UPDATE`,
      [input.lotId, input.targetUserId],
    );
    const participation = (participationRows as any[])[0];
    if (participation && (Number(participation.ledger_id) !== access.ledgerId || Number(participation.category_id) !== access.categoryId)) {
      throw new Error("真实参与记录归属不一致，拒绝跨账本更新");
    }
    const [existingRows] = await (tx as any).execute(
      `SELECT ledger_id, category_id, entry_price, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(pause_date, '%Y-%m-%d') AS pause_date
       FROM ledger_stock_lot_observations WHERE lot_id = ? AND user_id = ? FOR UPDATE`,
      [input.lotId, input.targetUserId],
    );
    const existing = (existingRows as any[])[0];
    if (existing && (Number(existing.ledger_id) !== access.ledgerId || Number(existing.category_id) !== access.categoryId)) {
      throw new Error("观察配置归属不一致，拒绝跨账本更新");
    }
    const entryPrice = validateStockObservationEntryPrice(specifiedEntryPrice ?? Number(existing?.entry_price ?? lot.unit_cost));
    const startDate = specifiedStartDate ?? existing?.start_date ?? normalizeStoredDate(lot.opened_at) ?? beijingDate();
    validateStockObservationStartDate(startDate);
    const pauseDate = validateStockObservationPauseDate(input.pauseDate === undefined
      ? normalizeStoredDate(existing?.pause_date) ?? undefined : input.pauseDate, startDate);
    const recheckCryptoHistory = await guardCryptoPortfolioAllocationWrite(tx, {
      ledgerId: access.ledgerId, categoryId: access.categoryId, lotId: input.lotId,
      symbol: String(lot.symbol), hasExistingConfiguration: !!existing || !!participation,
      willDeleteParticipation: false,
    });
    if (input.enabled && participation) {
      const released = releaseStockParticipationForObservation({
        allocatedQuantity: Number(participation.allocated_quantity),
        remainingQuantity: Number(participation.remaining_quantity),
      });
      if (released.releasedQuantity > 0) {
        // 只释放未结算部分：保留历史ID、已卖出allocated部分和全部closure，不产生卖出/退款。
        await (tx as any).execute(
          `UPDATE ledger_stock_lot_participations SET allocated_quantity = ?, remaining_quantity = ?
           WHERE id = ? AND ledger_id = ? AND category_id = ? AND lot_id = ? AND user_id = ?`,
          [released.allocatedQuantity, released.remainingQuantity, participation.id, access.ledgerId, access.categoryId, input.lotId, input.targetUserId],
        );
      }
    }
    // enabled即使quantity=0也与真实余量互斥；关闭只保存配置，不自动恢复已释放份额。
    await (tx as any).execute(
      `INSERT INTO ledger_stock_lot_observations
       (ledger_id, category_id, lot_id, user_id, enabled, quantity, entry_price, start_date, pause_date, assigned_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), quantity = VALUES(quantity),
         entry_price = VALUES(entry_price), start_date = VALUES(start_date), pause_date = VALUES(pause_date), assigned_by = VALUES(assigned_by),
         updated_at = CURRENT_TIMESTAMP`,
      [access.ledgerId, access.categoryId, input.lotId, input.targetUserId, input.enabled ? 1 : 0, quantity, entryPrice, startDate, pauseDate, input.userId],
    );
    await recheckCryptoHistory();
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    return {
      success: true as const,
      observation: { userId: input.targetUserId, lotId: input.lotId, enabled: input.enabled, quantity, entryPrice, startDate, pauseDate },
    };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === "function") (tx as any).release();
  }
}

export async function setStockLotParticipation(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  targetUserId: number;
  quantity: number;
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
  entryPrice?: number;
  startDate?: string;
  pauseDate?: string;
}) {
  // Validate required data before permissions/initialization can bind it or open a transaction.
  if (!Number.isSafeInteger(input.categoryId) || input.categoryId <= 0) throw new Error("标签编号无效");
  if (!Number.isSafeInteger(input.userId) || input.userId <= 0) throw new Error("操作用户编号无效");
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error("持仓编号无效");
  if (!Number.isSafeInteger(input.targetUserId) || input.targetUserId <= 0) throw new Error("参与成员编号无效");
  const quantity = input.quantity;
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000_000) {
    throw new Error("参与股数必须是 0 到10亿之间的有限数字");
  }
  const specifiedEntryPrice = input.entryPrice;
  if (specifiedEntryPrice !== undefined && (typeof specifiedEntryPrice !== 'number' || !Number.isFinite(specifiedEntryPrice)
    || specifiedEntryPrice <= 0 || specifiedEntryPrice > 1_000_000_000)) {
    throw new Error("成员入场参考价必须是大于0且不超过10亿的有限数字");
  }
  // Omitted dates preserve the existing field; explicit empty strings clear it to SQL NULL.
  // Validate supplied calendar dates instead of truncating malformed input as a stored DATETIME.
  const specifiedStartDate = input.startDate === undefined ? undefined : input.startDate === '' ? null : validateStockObservationStartDate(input.startDate);
  const specifiedPauseDate = input.pauseDate === undefined ? undefined : input.pauseDate === '' ? null : validateStockObservationStartDate(input.pauseDate);
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const [memberRows] = await (tx as any).execute(
      `SELECT userId FROM ledger_members WHERE ledgerId = ? AND userId = ? LIMIT 1`,
      [access.ledgerId, input.targetUserId],
    );
    if ((memberRows as any[]).length === 0) throw new Error("该用户不是37号账本成员");
    // 先锁定股票批次主记录。每次同一批次的参与分配都会串行计算，避免并发编辑合计超出当前余量。
    const [lotRows] = await (tx as any).execute(
      `SELECT l.id, l.symbol, l.initial_quantity, l.unit_cost, l.opened_at, opening_event.market_reference_price
       FROM ledger_stock_lots l
       INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
       WHERE l.id = ? AND l.category_id = ? AND opening_event.status = 'active'
       FOR UPDATE`,
      [input.lotId, access.categoryId],
    );
    const lot = (lotRows as any[])[0];
    if (!lot) throw new Error("股票批次不存在或已作废");
    validateCryptoQuantity(String(lot.symbol), quantity, true);
    await assertStockTransferAllocationMutable(tx, access.ledgerId, access.categoryId, input.lotId, input.targetUserId);
    let hasObservationConfiguration = false;
    if (quantity > 0 && await stockObservationTableExists(tx)) {
      // 必须在同lot锁内检查；开启观察（包括零观察股数）时不能同时获配真实股份。
      const [observationRows] = await (tx as any).execute(
        `SELECT enabled FROM ledger_stock_lot_observations
         WHERE ledger_id = ? AND category_id = ? AND lot_id = ? AND user_id = ? FOR UPDATE`,
        [access.ledgerId, access.categoryId, input.lotId, input.targetUserId],
      );
      hasObservationConfiguration = (observationRows as any[]).length > 0;
      if ((observationRows as any[]).some((row) => Number(row.enabled) === 1)) {
        throw new Error("该用户已开启此批次观察，请先关闭观察后再分配真实股数");
      }
    }
    const [soldRows] = await (tx as any).execute(
      `SELECT COALESCE(SUM(a.quantity), 0) AS globally_sold_quantity
       FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_events e ON e.id = a.event_id
       WHERE a.lot_id = ? AND e.status = 'active'`,
      [input.lotId],
    );
    const [existingRows] = await (tx as any).execute(
      `SELECT p.id, p.entry_price, p.start_date, p.pause_date, COUNT(c.id) AS closure_count
       FROM ledger_stock_lot_participations p
       LEFT JOIN ledger_stock_participation_closures c ON c.participation_id = p.id
       WHERE p.lot_id = ? AND p.user_id = ?
       GROUP BY p.id FOR UPDATE`,
      [input.lotId, input.targetUserId],
    );
    const existing = (existingRows as any[])[0];
    if (existing && Number(existing.closure_count) > 0) {
      throw new Error("该用户的此股票已发生卖出结算，分配记录仅可查看，不能再修改");
    }
    const defaultStartDate = normalizeStoredDate(lot.opened_at) || beijingDate();
    const effectiveStartDate = specifiedStartDate ?? normalizeStoredDate(existing?.start_date) ?? defaultStartDate;
    const effectivePauseDate = specifiedPauseDate === undefined ? normalizeStoredDate(existing?.pause_date) : specifiedPauseDate;
    if (effectivePauseDate && effectiveStartDate && effectivePauseDate < effectiveStartDate) {
      throw new Error("暂停日期不能早于开始日期");
    }
    const [otherRows] = await (tx as any).execute(
      `SELECT COALESCE(SUM(remaining_quantity), 0) AS allocated_quantity
       FROM ledger_stock_lot_participations
       WHERE lot_id = ? AND id <> ? FOR UPDATE`,
      [input.lotId, existing?.id || 0],
    );
    const otherAllocated = numberValue((otherRows as any[])[0]?.allocated_quantity);
    const remainingGlobal = portfolioRemainingQuantity(String(lot.symbol), numberValue(lot.initial_quantity), numberValue((soldRows as any[])[0]?.globally_sold_quantity));
    if (portfolioQuantityExceeds(String(lot.symbol), quantity - (remainingGlobal - otherAllocated))) {
      throw new Error(`可分配股数不足：当前最多可分配 ${Math.max(0, remainingGlobal - otherAllocated)}`);
    }
    const recheckCryptoHistory = await guardCryptoPortfolioAllocationWrite(tx, {
      ledgerId: access.ledgerId, categoryId: access.categoryId, lotId: input.lotId,
      symbol: String(lot.symbol), hasExistingConfiguration: !!existing || hasObservationConfiguration,
      willDeleteParticipation: !!existing && portfolioQuantityIsEmpty(lot.symbol, quantity),
    });
    const rules = await readStockLotDownsideRules(tx, access.ledgerId, access.categoryId, true, input.lotId);
    const activeRule = selectStockLotDownsideRule(rules, input.lotId, new Date());
    // Mutable entry/quantity/date cannot reconstruct an earlier personal epoch. Preserve accrued returns.
    if (activeRule && existing) throw new Error('欠保证金已生效，此参与份额不能回填或重配；请先结清原参与记录');
    let epochQuote: StoredQuote | null = null;
    if (activeRule && quantity > 0) {
      const [reference, stored, intraday, crypto] = await Promise.all([getLatestReferenceQuotes(access.categoryId),
        getLatestQuotes(access.categoryId, [lot.symbol]), getLatestIntradayQuotes(access.categoryId, [lot.symbol]), getLiveCryptoQuotes([lot.symbol])]);
      epochQuote = mergeLivePortfolioQuoteMaps(crypto, reference, stored, intraday)[lot.symbol] ?? null;
      if (!epochQuote || !isStockLotDownsideBaselineQuoteValid({ price: epochQuote.price, quoteAsOf: epochQuote.updatedAt,
        priceDate: epochQuote.priceDate, now: new Date(),
        kind: epochQuote === reference[lot.symbol] ? 'reference' : epochQuote === stored[lot.symbol] ? 'close' : 'live',
        ...stockLotDownsideBaselineMarketContext(lot.symbol, new Date()) })) {
        throw new Error('新增参与缺少可核验当前价，无法建立欠保证金前瞻基准');
      }
      if (effectiveStartDate > beijingDate()) throw new Error('欠保证金启用后不能预设未来参与基准，请在生效日登记');
    }
    if (portfolioQuantityIsEmpty(lot.symbol, quantity)) {
      if (existing) await (tx as any).execute(`DELETE FROM ledger_stock_lot_participations WHERE id = ?`, [existing.id]);
    } else if (existing) {
      await (tx as any).execute(
        `UPDATE ledger_stock_lot_participations
         SET allocated_quantity = ?, remaining_quantity = ?, entry_price = COALESCE(?, entry_price), assigned_by = ?,
             start_date = CASE WHEN ? THEN ? ELSE start_date END,
             pause_date = CASE WHEN ? THEN ? ELSE pause_date END
         WHERE id = ?`,
        [
          quantity, quantity, specifiedEntryPrice ?? null, input.userId,
          // mysql2 checks every placeholder even when its CASE arm is inactive.
          input.startDate === undefined ? 0 : 1, specifiedStartDate ?? null,
          input.pauseDate === undefined ? 0 : 1, specifiedPauseDate ?? null,
          existing.id,
        ],
      );
    } else {
      // 成员首次参与默认沿用该股票批次的实际买入价；管理员仍可在转让或中途加入时覆盖。
      const entryPrice = specifiedEntryPrice ?? (numberValue(lot.unit_cost) || numberValue(lot.market_reference_price));
      const [inserted] = await (tx as any).execute(
        `INSERT INTO ledger_stock_lot_participations
         (ledger_id, category_id, lot_id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date, assigned_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [access.ledgerId, access.categoryId, input.lotId, input.targetUserId, quantity, quantity, entryPrice, effectiveStartDate, effectivePauseDate, input.userId],
      );
      if (activeRule && epochQuote) {
        const rawPrice = epochQuote.price, countedPrice = countedStockLotPrice(rawPrice, activeRule)!;
        await appendStockLotDownsideMemberEpoch(tx, { ledgerId: access.ledgerId, categoryId: access.categoryId,
          lotId: input.lotId, participationId: Number(inserted.insertId), userId: input.targetUserId,
          effectiveAt: new Date().toISOString(), rawPrice, countedPrice, entryCountedOffset: countedPrice - rawPrice });
      }
    }
    await recheckCryptoHistory();
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    return { success: true };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === "function") (tx as any).release();
  }
}

type StockLotParticipationBatchInputRow = {
  targetUserId: number;
  quantity: number;
  entryPrice?: number;
  startDate?: string;
  pauseDate?: string;
};

/**
 * Saves all changed members of one lot in a single transaction.  The legacy
 * per-member endpoint remains for callers that only change one row; the
 * allocation editor uses this batch path so a 12-member edit is one HTTP
 * request, one lot lock and one downside-rule read instead of twelve.
 */
export async function setStockLotParticipations(input: {
  ledgerId: number;
  categoryId: number;
  lotId: number;
  participations: StockLotParticipationBatchInputRow[];
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  if (!Number.isSafeInteger(input.categoryId) || input.categoryId <= 0) throw new Error("标签编号无效");
  if (!Number.isSafeInteger(input.userId) || input.userId <= 0) throw new Error("操作用户编号无效");
  if (!Number.isSafeInteger(input.lotId) || input.lotId <= 0) throw new Error("持仓编号无效");
  if (!Array.isArray(input.participations) || input.participations.length === 0) throw new Error("请至少提交一个成员的分配");
  if (input.participations.length > 200) throw new Error("单次最多保存200个成员的分配");

  const seenUserIds = new Set<number>();
  const rows = input.participations.map((row) => {
    if (!row || typeof row !== 'object') throw new Error("成员分配数据格式无效");
    if (!Number.isSafeInteger(row.targetUserId) || row.targetUserId <= 0) throw new Error("参与成员编号无效");
    if (seenUserIds.has(row.targetUserId)) throw new Error("同一成员不能重复提交");
    seenUserIds.add(row.targetUserId);
    if (typeof row.quantity !== 'number' || !Number.isFinite(row.quantity) || row.quantity < 0 || row.quantity > 1_000_000_000) {
      throw new Error("参与股数必须是 0 到10亿之间的有限数字");
    }
    const specifiedEntryPrice = row.entryPrice;
    if (specifiedEntryPrice !== undefined && (typeof specifiedEntryPrice !== 'number' || !Number.isFinite(specifiedEntryPrice)
      || specifiedEntryPrice <= 0 || specifiedEntryPrice > 1_000_000_000)) {
      throw new Error("成员入场参考价必须是大于0且不超过10亿的有限数字");
    }
    const specifiedStartDate = row.startDate === undefined ? undefined : row.startDate === '' ? null : validateStockObservationStartDate(row.startDate);
    const specifiedPauseDate = row.pauseDate === undefined ? undefined : row.pauseDate === '' ? null : validateStockObservationStartDate(row.pauseDate);
    return { targetUserId: row.targetUserId, quantity: row.quantity, specifiedEntryPrice, specifiedStartDate, specifiedPauseDate };
  });

  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const placeholders = rows.map(() => '?').join(',');
    const [memberRows] = await (tx as any).execute(
      `SELECT userId FROM ledger_members WHERE ledgerId = ? AND userId IN (${placeholders})`,
      [access.ledgerId, ...rows.map((row) => row.targetUserId)],
    );
    const memberIds = new Set((memberRows as any[]).map((row) => Number(row.userId)));
    for (const row of rows) {
      if (!memberIds.has(row.targetUserId)) throw new Error("该用户不是37号账本成员");
    }

    // Lock the lot once.  All member rows then share the same remaining-quantity
    // snapshot, so the batch can validate the final total atomically.
    const [lotRows] = await (tx as any).execute(
      `SELECT l.id, l.symbol, l.initial_quantity, l.unit_cost, l.opened_at, opening_event.market_reference_price
       FROM ledger_stock_lots l
       INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
       WHERE l.id = ? AND l.category_id = ? AND opening_event.status = 'active'
       FOR UPDATE`,
      [input.lotId, access.categoryId],
    );
    const lot = (lotRows as any[])[0];
    if (!lot) throw new Error("股票批次不存在或已作废");
    const symbol = String(lot.symbol);
    for (const row of rows) validateCryptoQuantity(symbol, row.quantity, true);

    const [soldRows] = await (tx as any).execute(
      `SELECT COALESCE(SUM(a.quantity), 0) AS globally_sold_quantity
       FROM ledger_stock_event_lot_allocations a
       INNER JOIN ledger_stock_events e ON e.id = a.event_id
       WHERE a.lot_id = ? AND e.status = 'active'`,
      [input.lotId],
    );

    const [existingRows] = await (tx as any).execute(
      `SELECT p.id, p.user_id, p.remaining_quantity, p.entry_price,
              DATE_FORMAT(p.start_date, '%Y-%m-%d') AS start_date,
              DATE_FORMAT(p.pause_date, '%Y-%m-%d') AS pause_date,
              (SELECT COUNT(*) FROM ledger_stock_participation_closures c WHERE c.participation_id = p.id) AS closure_count
       FROM ledger_stock_lot_participations p
       WHERE p.ledger_id = ? AND p.category_id = ? AND p.lot_id = ?
       FOR UPDATE`,
      [access.ledgerId, access.categoryId, input.lotId],
    );
    const existingByUser = new Map<number, any[]>();
    for (const existing of existingRows as any[]) {
      const userId = Number(existing.user_id);
      const list = existingByUser.get(userId) || [];
      list.push(existing);
      existingByUser.set(userId, list);
    }
    for (const row of rows) {
      const existing = existingByUser.get(row.targetUserId);
      if (existing && existing.length > 1) throw new Error("该成员在此批次存在多段参与记录，请单独处理");
      if (existing?.[0] && Number(existing[0].closure_count) > 0) {
        throw new Error("该用户的此股票已发生卖出结算，分配记录仅可查看，不能再修改");
      }
    }

    const observationTableExists = await stockObservationTableExists(tx);
    const observationUsers = new Set<number>();
    if (observationTableExists) {
      const [observationRows] = await (tx as any).execute(
        `SELECT user_id, enabled FROM ledger_stock_lot_observations
         WHERE ledger_id = ? AND category_id = ? AND lot_id = ? AND user_id IN (${placeholders})
         FOR UPDATE`,
        [access.ledgerId, access.categoryId, input.lotId, ...rows.map((row) => row.targetUserId)],
      );
      for (const observation of observationRows as any[]) {
        observationUsers.add(Number(observation.user_id));
        if (Number(observation.enabled) === 1) {
          const row = rows.find((item) => item.targetUserId === Number(observation.user_id));
          if (row && row.quantity > 0) throw new Error("该用户已开启此批次观察，请先关闭观察后再分配真实股数");
        }
      }
    }

    await assertStockTransferAllocationMutableForUsers(tx, access.ledgerId, access.categoryId, input.lotId, rows.map((row) => row.targetUserId));

    const rules = await readStockLotDownsideRules(tx, access.ledgerId, access.categoryId, true, input.lotId);
    const activeRule = selectStockLotDownsideRule(rules, input.lotId, new Date());
    const defaultStartDate = normalizeStoredDate(lot.opened_at) || beijingDate();
    const preparedRows = rows.map((row) => {
      const existing = existingByUser.get(row.targetUserId)?.[0];
      const storedStartDate = normalizeStoredDate(existing?.start_date);
      const effectiveStartDate = row.specifiedStartDate ?? storedStartDate ?? defaultStartDate;
      // 与单成员保存保持一致：显式空字符串会把已有开始日期清成 NULL；
      // 未提交开始日期时保留原值，新成员才回落到开仓日。
      const writeStartDate = existing
        ? (row.specifiedStartDate === undefined ? storedStartDate : row.specifiedStartDate)
        : (row.specifiedStartDate ?? defaultStartDate);
      const effectivePauseDate = row.specifiedPauseDate === undefined ? normalizeStoredDate(existing?.pause_date) : row.specifiedPauseDate;
      if (effectivePauseDate && effectiveStartDate && effectivePauseDate < effectiveStartDate) {
        throw new Error("暂停日期不能早于开始日期");
      }
      if (activeRule && existing) throw new Error('欠保证金已生效，此参与份额不能回填或重配；请先结清原参与记录');
      return { ...row, existing, effectiveStartDate, writeStartDate, effectivePauseDate };
    });

    const remainingGlobal = portfolioRemainingQuantity(symbol, numberValue(lot.initial_quantity), numberValue((soldRows as any[])[0]?.globally_sold_quantity));
    const existingTotal = (existingRows as any[]).reduce((total, existing) => total + numberValue(existing.remaining_quantity), 0);
    const existingTargetTotal = preparedRows.reduce((total, row) => total + (row.existing ? numberValue(row.existing.remaining_quantity) : 0), 0);
    const maxAvailable = Math.max(0, remainingGlobal - (existingTotal - existingTargetTotal));
    let finalTotal = existingTotal;
    for (const row of preparedRows) {
      finalTotal += row.quantity - (row.existing ? numberValue(row.existing.remaining_quantity) : 0);
    }
    if (portfolioQuantityExceeds(symbol, finalTotal - remainingGlobal)) {
      throw new Error(`可分配股数不足：当前最多可分配 ${maxAvailable}`);
    }

    let epochQuote: StoredQuote | null = null;
    if (activeRule && preparedRows.some((row) => !row.existing && row.quantity > 0)) {
      const [reference, stored, intraday, crypto] = await Promise.all([getLatestReferenceQuotes(access.categoryId),
        getLatestQuotes(access.categoryId, [symbol]), getLatestIntradayQuotes(access.categoryId, [symbol]), getLiveCryptoQuotes([symbol])]);
      epochQuote = mergeLivePortfolioQuoteMaps(crypto, reference, stored, intraday)[symbol] ?? null;
      if (!epochQuote || !isStockLotDownsideBaselineQuoteValid({ price: epochQuote.price, quoteAsOf: epochQuote.updatedAt,
        priceDate: epochQuote.priceDate, now: new Date(),
        kind: epochQuote === reference[symbol] ? 'reference' : epochQuote === stored[symbol] ? 'close' : 'live',
        ...stockLotDownsideBaselineMarketContext(symbol, new Date()) })) {
        throw new Error('新增参与缺少可核验当前价，无法建立欠保证金前瞻基准');
      }
      for (const row of preparedRows) {
        if (!row.existing && row.quantity > 0 && row.effectiveStartDate > beijingDate()) {
          throw new Error('欠保证金启用后不能预设未来参与基准，请在生效日登记');
        }
      }
    }

    // The crypto history guard is lot-scoped, so one call covers the whole batch.
    // If any row deletes a participation, use the stricter delete semantics for all.
    const recheckCryptoHistory = await guardCryptoPortfolioAllocationWrite(tx, {
      ledgerId: access.ledgerId, categoryId: access.categoryId, lotId: input.lotId, symbol,
      hasExistingConfiguration: existingRows.length > 0 || observationUsers.size > 0,
      willDeleteParticipation: preparedRows.some((row) => !!row.existing && portfolioQuantityIsEmpty(symbol, row.quantity)),
    });

    const deleteRows = preparedRows.filter((row) => !!row.existing && portfolioQuantityIsEmpty(symbol, row.quantity));
    const upsertRows = preparedRows.filter((row) => !portfolioQuantityIsEmpty(symbol, row.quantity));
    if (deleteRows.length > 0) {
      await (tx as any).execute(
        `DELETE FROM ledger_stock_lot_participations WHERE id IN (${deleteRows.map(() => '?').join(',')})`,
        deleteRows.map((row) => row.existing.id),
      );
    }
    if (upsertRows.length > 0) {
      const values = upsertRows.map((row) => {
        const entryPrice = row.specifiedEntryPrice ?? (row.existing
          ? row.existing.entry_price
          : (numberValue(lot.unit_cost) || numberValue(lot.market_reference_price)));
        return [
          row.existing?.id ?? null,
          access.ledgerId, access.categoryId, input.lotId, row.targetUserId,
          row.quantity, row.quantity, entryPrice, row.writeStartDate, row.effectivePauseDate, input.userId,
        ];
      });
      await (tx as any).execute(
        `INSERT INTO ledger_stock_lot_participations
         (id, ledger_id, category_id, lot_id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date, assigned_by)
         VALUES ${values.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}
         ON DUPLICATE KEY UPDATE
           allocated_quantity = VALUES(allocated_quantity), remaining_quantity = VALUES(remaining_quantity),
           entry_price = VALUES(entry_price), start_date = VALUES(start_date), pause_date = VALUES(pause_date),
           assigned_by = VALUES(assigned_by)`,
        values.flat(),
      );
    }
    if (activeRule && epochQuote && upsertRows.some((row) => !row.existing)) {
      const newUserIds = upsertRows.filter((row) => !row.existing).map((row) => row.targetUserId);
      const [participationRows] = await (tx as any).execute(
        `SELECT id, user_id FROM ledger_stock_lot_participations
         WHERE ledger_id = ? AND category_id = ? AND lot_id = ? AND user_id IN (${newUserIds.map(() => '?').join(',')})`,
        [access.ledgerId, access.categoryId, input.lotId, ...newUserIds],
      );
      const participationIdByUser = new Map((participationRows as any[]).map((row) => [Number(row.user_id), Number(row.id)]));
      for (const row of upsertRows.filter((item) => !item.existing)) {
        const participationId = participationIdByUser.get(row.targetUserId);
        if (!participationId) throw new Error("新增参与记录未落库，无法建立欠保证金基准");
        const rawPrice = epochQuote.price, countedPrice = countedStockLotPrice(rawPrice, activeRule)!;
        await appendStockLotDownsideMemberEpoch(tx, { ledgerId: access.ledgerId, categoryId: access.categoryId,
          lotId: input.lotId, participationId, userId: row.targetUserId,
          effectiveAt: new Date().toISOString(), rawPrice, countedPrice, entryCountedOffset: countedPrice - rawPrice });
      }
    }

    await recheckCryptoHistory();
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    return { success: true as const, updated: preparedRows.length };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === "function") (tx as any).release();
  }
}


async function closeLotParticipationsFifo(conn: any, lotId: number, sellEventId: number, salePrice: number, quantity: number, symbol: string, categoryId: number) {
  const transfers = (await readStockTransferClosures(conn, STOCK_LEDGER_ID, categoryId)).filter(row => row.lotId === lotId);
  if (transfers.length) {
    const [events] = await conn.execute(`SELECT DATE_FORMAT(actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at
      FROM ledger_stock_events WHERE id=? AND ledger_id=? AND category_id=? AND status='active'`,
      [sellEventId, STOCK_LEDGER_ID, categoryId]);
    const actualAt = Date.parse(toBeijingWallClockIso(events[0]?.actual_traded_at));
    if (!Number.isFinite(actualAt) || transfers.some(row => Date.parse(row.effectiveAt) > actualAt)) {
      throw new Error('该持仓已有份额转让，实际卖出时间不能早于最近一次转让，请填写完整成交时间');
    }
  }
  const observationTableExists = await stockObservationTableExists(conn);
  const [rows] = await conn.execute(
    `SELECT id, remaining_quantity FROM ledger_stock_lot_participations
     WHERE lot_id = ? AND remaining_quantity > 0${observationTableExists ? `
       AND NOT EXISTS (SELECT 1 FROM ledger_stock_lot_observations o
         WHERE o.lot_id = ledger_stock_lot_participations.lot_id
           AND o.user_id = ledger_stock_lot_participations.user_id
           AND o.ledger_id = ledger_stock_lot_participations.ledger_id
           AND o.category_id = ledger_stock_lot_participations.category_id AND o.enabled = 1)` : ''}
     ORDER BY assigned_at ASC, id ASC FOR UPDATE`,
    [lotId],
  );
  let remaining = quantity;
  for (const row of rows as any[]) {
    if (portfolioQuantityIsEmpty(symbol, remaining)) break;
    const closedQuantity = Math.min(remaining, numberValue(row.remaining_quantity));
    if (portfolioQuantityIsEmpty(symbol, closedQuantity)) continue;
    await conn.execute(
      `INSERT INTO ledger_stock_participation_closures (participation_id, sell_event_id, quantity, sale_price)
       VALUES (?, ?, ?, ?)`,
      [row.id, sellEventId, closedQuantity, salePrice],
    );
    await conn.execute(
      `UPDATE ledger_stock_lot_participations SET remaining_quantity = remaining_quantity - ? WHERE id = ?`,
      [closedQuantity, row.id],
    );
    remaining = portfolioRemainingQuantity(symbol, remaining, closedQuantity);
  }
}

type StockSaleProfitAllocationInput = {
  // 这里是初始标签管理中同一位成员的比例，不是另一份“利润比例”。
  userId: number;
  percentage: number;
};

/**
 * 卖出确认前，把卖出页的成员比例写回初始标签管理共用的持仓份额。
 * 必须与结清和最终收益快照处在同一事务，避免两份比例不同步。
 */
async function syncStockLotMemberSharesForSale(
  conn: any,
  params: {
    ledgerId: number;
    categoryId: number;
    lotId: number;
    closingQuantity: number;
    createdBy: number;
    memberShares: StockSaleProfitAllocationInput[];
  },
) {
  const [lotRows] = await conn.execute(
    `SELECT l.id, l.symbol, l.unit_cost, l.opened_at, opening_event.market_reference_price
     FROM ledger_stock_lots l
     INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     WHERE l.id = ? AND l.category_id = ? AND opening_event.status = 'active'
     LIMIT 1 FOR UPDATE`,
    [params.lotId, params.categoryId],
  );
  const lot = (lotRows as any[])[0];
  if (!lot) throw new Error("卖出分配所对应的持仓编号不存在");

  const shareByUser = new Map<number, number>();
  for (const item of params.memberShares) {
    const userId = Number(item.userId);
    const percentage = Number(item.percentage);
    if (!Number.isInteger(userId) || userId <= 0 || shareByUser.has(userId)) {
      throw new Error("成员分配比例存在重复或无效成员，请刷新后重试");
    }
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      throw new Error("每位成员的分配比例必须在0%到100%之间");
    }
    shareByUser.set(userId, percentage);
  }
  const totalPercentage = Array.from(shareByUser.values()).reduce((sum, value) => sum + value, 0);
  if (totalPercentage > 100.001) {
    throw new Error(`成员分配比例合计不能超过100%，当前为${totalPercentage.toFixed(4)}%`);
  }

  const submittedUserIds = Array.from(shareByUser.keys());
  if (submittedUserIds.length === 0) return;
  const downsideRules = await readStockLotDownsideRules(conn, params.ledgerId, params.categoryId, true);
  const hasDownsideEpoch = downsideRules.some(rule => rule.lotId === params.lotId);
  const observerUserIds = new Set<number>();
  if (await stockObservationTableExists(conn)) {
    const [observationRows] = await conn.execute(
      `SELECT user_id FROM ledger_stock_lot_observations
       WHERE ledger_id = ? AND category_id = ? AND lot_id = ? AND enabled = 1 FOR UPDATE`,
      [params.ledgerId, params.categoryId, params.lotId],
    );
    for (const row of observationRows as any[]) observerUserIds.add(Number(row.user_id));
    if (submittedUserIds.some((userId) => observerUserIds.has(userId) && (shareByUser.get(userId) || 0) > 0)) {
      throw new Error("该用户已开启此批次观察，请先关闭观察后再分配真实股数");
    }
  }
  const memberPlaceholders = submittedUserIds.map(() => '?').join(', ');
  const [memberRows] = await conn.execute(
    `SELECT userId FROM ledger_members WHERE ledgerId = ? AND userId IN (${memberPlaceholders}) FOR UPDATE`,
    [params.ledgerId, ...submittedUserIds],
  );
  const validMemberIds = new Set((memberRows as any[]).map((row) => Number(row.userId)));
  if (validMemberIds.size !== submittedUserIds.length) {
    throw new Error("分配成员不属于当前37号账本，请刷新后重试");
  }

  const [participationRows] = await conn.execute(
    `SELECT id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date
     FROM ledger_stock_lot_participations
     WHERE lot_id = ? FOR UPDATE`,
    [params.lotId],
  );
  const participations = participationRows as any[];
  if (await hasStockLotTransfers(conn, { ledgerId: params.ledgerId, categoryId: params.categoryId, lotId: params.lotId })) {
    const remainingByUser = new Map<number, number>();
    for (const row of participations) remainingByUser.set(Number(row.user_id),
      (remainingByUser.get(Number(row.user_id)) ?? 0) + numberValue(row.remaining_quantity));
    for (const [userId, remaining] of remainingByUser) {
      const requested = params.closingQuantity * (shareByUser.get(userId) ?? 0) / 100;
      if (portfolioQuantityExceeds(String(lot.symbol), Math.abs(remaining - requested))) {
        throw new Error('该持仓已有份额转让，卖出只能按各成员的现有剩余分段结清，不能重新分配比例');
      }
    }
    for (const [userId, percentage] of shareByUser) {
      if (!remainingByUser.has(userId) && percentage > 0) throw new Error('转让批次不能在卖出前新增参与份额');
    }
    return; // 保留每个参与ID、原始基准和转让闭合，不进入旧Map覆盖/删除分支。
  }
  const existingByUser = new Map(participations.map((row) => [Number(row.user_id), row]));
  const activeNotSubmitted = participations.find((row) => (
    !portfolioQuantityIsEmpty(lot.symbol, numberValue(row.remaining_quantity)) && !shareByUser.has(Number(row.user_id))
  ));
  if (activeNotSubmitted) {
    throw new Error("成员分配资料已变化，请刷新卖出页后重新确认");
  }

  const [closureRows] = await conn.execute(
    `SELECT participation_id, COUNT(*) AS closure_count
     FROM ledger_stock_participation_closures
     WHERE participation_id IN (SELECT id FROM ledger_stock_lot_participations WHERE lot_id = ?)
     GROUP BY participation_id`,
    [params.lotId],
  );
  const closureCountByParticipation = new Map((closureRows as any[]).map((row) => [Number(row.participation_id), Number(row.closure_count)]));
  const defaultStartDate = normalizeStoredDate(lot.opened_at) || beijingDate();
  for (const userId of submittedUserIds) {
    // 零比例观察用户不删除历史真实参与ID/closure，也不从观察股数自动分配。
    if (observerUserIds.has(userId)) continue;
    const existing = existingByUser.get(userId);
    const percentage = shareByUser.get(userId) || 0;
    const desiredQuantity = Number((params.closingQuantity * percentage / 100).toFixed(8));
    if (hasDownsideEpoch && ((!existing && desiredQuantity > 0) || (existing &&
      portfolioQuantityExceeds(String(lot.symbol), Math.abs(numberValue(existing.remaining_quantity) - desiredQuantity))))) {
      throw new Error('欠保证金已生效，卖出前不能重配历史参与比例；请保留原份额结清');
    }
    const hasClosureHistory = existing && (closureCountByParticipation.get(Number(existing.id)) || 0) > 0;
    if (hasClosureHistory && portfolioQuantityExceeds(String(lot.symbol), Math.abs(numberValue(existing.remaining_quantity) - desiredQuantity))) {
      throw new Error("该成员已有历史卖出结算，不能在本次卖出前修改其原始分配比例");
    }
    if (hasClosureHistory) continue;
    if (portfolioQuantityIsEmpty(lot.symbol, desiredQuantity)) {
      if (existing) await conn.execute(`DELETE FROM ledger_stock_lot_participations WHERE id = ?`, [existing.id]);
      continue;
    }
    if (existing) {
      await conn.execute(
        `UPDATE ledger_stock_lot_participations
         SET allocated_quantity = ?, remaining_quantity = ?, assigned_by = ?
         WHERE id = ?`,
        [desiredQuantity, desiredQuantity, params.createdBy, existing.id],
      );
    } else {
      const entryPrice = numberValue(lot.unit_cost) || numberValue(lot.market_reference_price);
      if (entryPrice <= 0) throw new Error("该股票批次缺少有效开仓价，暂不能新增成员分配");
      await conn.execute(
        `INSERT INTO ledger_stock_lot_participations
         (ledger_id, category_id, lot_id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date, assigned_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [params.ledgerId, params.categoryId, params.lotId, userId, desiredQuantity, desiredQuantity, entryPrice, defaultStartDate, null, params.createdBy],
      );
    }
  }
}

/** 在卖出事务内冻结最终结算。成员为账户长仓的对手盘，因此成员收益与账户净盈亏方向相反。 */
async function saveStockSaleProfitAllocations(
  conn: any,
  params: {
    lotId: number;
    sellEventId: number;
    quantity: number;
    salePrice: number;
    sellFee: number;
    createdBy: number;
  },
) {
  const [lotRows] = await conn.execute(
    `SELECT l.id, l.symbol, l.initial_quantity, l.unit_cost, opening_event.transaction_fee AS opening_fee
     FROM ledger_stock_lots l
     LEFT JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
     WHERE l.id = ? LIMIT 1 FOR UPDATE`,
    [params.lotId],
  );
  const lot = (lotRows as any[])[0];
  if (!lot) throw new Error("卖出分配所对应的持仓编号不存在");

  const [participantRows] = await conn.execute(
    `SELECT c.participation_id, SUM(c.quantity) AS closed_quantity,
            p.user_id, p.entry_price, COALESCE(NULLIF(u.name, ''), u.username, CONCAT('用户#', p.user_id)) AS member_name
     FROM ledger_stock_participation_closures c
     INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
     LEFT JOIN users u ON u.id = p.user_id
     WHERE c.sell_event_id = ? AND p.lot_id = ?
     GROUP BY c.participation_id, p.user_id, p.entry_price, u.name, u.username
     ORDER BY MIN(c.id) ASC`,
    [params.sellEventId, params.lotId],
  );
  const memberTargets = (participantRows as any[]).map((row) => ({
    recipientType: "member" as const,
    participationId: Number(row.participation_id),
    userId: Number(row.user_id),
    name: String(row.member_name || `用户#${row.user_id}`),
    quantity: numberValue(row.closed_quantity),
    entryPrice: calendarSourceNumber(row.entry_price),
  })).filter((row) => !portfolioQuantityIsEmpty(lot.symbol, row.quantity));
  const memberQuantity = memberTargets.reduce((sum, row) => sum + row.quantity, 0);
  if (portfolioQuantityExceeds(String(lot.symbol), memberQuantity - params.quantity)) {
    throw new Error("成员分配股数超过本次可结清数量，请刷新后重试");
  }
  if (memberTargets.length === 0) return;

  const openingFee = lot.opening_fee === null || lot.opening_fee === undefined
    ? params.quantity * numberValue(lot.unit_cost) * STOCK_TRADE_FEE_RATE
    : numberValue(lot.opening_fee) * params.quantity / Math.max(EPSILON, numberValue(lot.initial_quantity));
  const accountNetProfit = params.quantity * params.salePrice - params.sellFee - params.quantity * numberValue(lot.unit_cost) - openingFee;
  const [scopeRows] = await conn.execute(`SELECT ledger_id,category_id FROM ledger_stock_lots WHERE id=?`, [params.lotId]);
  const scope = scopeRows[0];
  const hasTransfers = scope && await hasStockLotTransfers(conn, {
    ledgerId: Number(scope.ledger_id), categoryId: Number(scope.category_id), lotId: params.lotId,
  });
  for (const target of memberTargets) {
    const percentage = !portfolioQuantityIsEmpty(lot.symbol, params.quantity) ? target.quantity / params.quantity * 100 : 0;
    // 成员是账户长仓的对手盘：账户亏损，成员盈利。
    // 转让后的每段必须用自己的entry，不能让接收人再次承接原账户转让前的差价。
    const recipientProfit = hasTransfers
      ? target.quantity * (target.entryPrice - params.salePrice) + (params.sellFee + openingFee) * percentage / 100
      : -accountNetProfit * percentage / 100;
    if (!Number.isFinite(recipientProfit)) throw new Error('成员分段缺少有效基准，卖出结算未保存');
    await conn.execute(
      `INSERT INTO ledger_stock_sale_profit_allocations
       (sell_event_id, recipient_type, participation_id, user_id, recipient_name, allocation_quantity, share_percent, distributable_amount, currency, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.sellEventId,
        target.recipientType,
        target.participationId,
        target.userId,
        target.name,
        target.quantity,
        Number(percentage.toFixed(8)),
        Number(recipientProfit.toFixed(8)),
        stockCurrency(String(lot.symbol || "")),
        params.createdBy,
      ],
    );
  }
}

/**
 * 已卖出订单的修改是原单覆盖：保留同一个卖出事件 ID，只更新价格、时间、备注、
 * 双边手续费和成员分配结果。不会新增“更正单”，也不会把原单标记为作废。
 */
export async function updateStockTagSale(input: {
  ledgerId: number;
  categoryId: number;
  eventId: number;
  executionPrice: number;
  actualTradedAt: string;
  note?: string;
  profitAllocations?: StockSaleProfitAllocationInput[];
  userId: number;
  systemRole?: string;
  isViewingAs?: boolean;
}) {
  const access = await assertStockTagAccess(input.ledgerId, input.categoryId, input.userId, input.systemRole, true, true, input.isViewingAs);
  const executionPrice = Number(input.executionPrice);
  if (!Number.isFinite(executionPrice) || executionPrice <= 0) throw new Error("实际卖出价格必须大于 0");
  const registeredAt = new Date();
  const actualTradedAt = parsePortfolioActualTime(input.actualTradedAt, registeredAt);
  const note = String(input.note || "").trim().slice(0, 3000);
  await ensureStockCalendarResultTable();
  const tx = await getDbTransactionConnection();
  if (!tx) throw new Error("数据库连接不可用");
  try {
    await (tx as any).beginTransaction();
    const [eventRows] = await (tx as any).execute(
      `SELECT id, event_type, status, quantity, symbol, settlement_effective_date, server_registered_at
       FROM ledger_stock_events
       WHERE id = ? AND ledger_id = ? AND category_id = ?
       LIMIT 1 FOR UPDATE`,
      [input.eventId, access.ledgerId, access.categoryId],
    );
    const event = (eventRows as any[])[0];
    if (!event || event.status !== 'active' || event.event_type !== 'sell') {
      throw new Error("仅可修改有效的已卖出订单");
    }
    // The same event ID retains its original sale FX record (also when member closures are rebuilt).
    // Missing legacy foreign locks remain unknown; an edit never locks them at today's FX.
    const symbol = String(event.symbol || '');
    if (isCryptoPortfolioSymbol(symbol) && actualTradedAt.getTime() > registeredAt.getTime()) {
      throw new Error('实际成交时间不能晚于服务器登记时间');
    }
    let settlementEffectiveDate = normalizeStoredDate(event.settlement_effective_date);
    if (isCryptoPortfolioSymbol(symbol)) {
      const effective = getCryptoPortfolioEffectiveDate(actualTradedAt, registeredAt);
      settlementEffectiveDate = settlementEffectiveDate && settlementEffectiveDate > effective ? settlementEffectiveDate : effective;
    }
    const [allocationRows] = await (tx as any).execute(
      `SELECT lot_id, SUM(quantity) AS quantity
       FROM ledger_stock_event_lot_allocations
       WHERE event_id = ?
       GROUP BY lot_id
       FOR UPDATE`,
      [input.eventId],
    );
    const eventLots = allocationRows as any[];
    if (eventLots.length !== 1) {
      throw new Error("该历史卖出包含多个持仓编号，暂不能在此直接修改");
    }
    const lotId = Number(eventLots[0].lot_id);
    const soldQuantity = numberValue(eventLots[0].quantity);
    await (tx as any).execute(`SELECT id FROM ledger_stock_lots WHERE id=? AND ledger_id=? AND category_id=? FOR UPDATE`,
      [lotId, access.ledgerId, access.categoryId]);
    await assertStockTransferAllocationMutable(tx, access.ledgerId, access.categoryId, lotId);
    const downsideSales = await readStockLotDownsideSales(tx, access.ledgerId, access.categoryId);
    if (downsideSales.some(sale => sale.lotId === lotId && sale.eventId === input.eventId)) {
      throw new Error('该卖出已有固定欠保证金计入口径，禁止回改成交价格、时间或成员闭合');
    }
    if (!Number.isInteger(lotId) || lotId <= 0 || portfolioQuantityIsEmpty(symbol, soldQuantity)) {
      throw new Error("该卖出订单缺少有效的持仓编号或卖出数量");
    }
    validateCryptoQuantity(symbol, soldQuantity);
    if (isCryptoPortfolioSymbol(symbol)) {
      const [openingRows] = await (tx as any).execute(
        `SELECT DATE_FORMAT(opened_at, '%Y-%m-%d %H:%i:%s') AS opened_at FROM ledger_stock_lots
         WHERE id = ? AND ledger_id = ? AND category_id = ? LIMIT 1 FOR UPDATE`, [lotId, access.ledgerId, access.categoryId]);
      const opening = (openingRows as any[])[0]?.opened_at;
      if (!opening || actualTradedAt.getTime() < Date.parse(toBeijingWallClockIso(opening))) {
        throw new Error('数字币卖出时间不能早于实际买入时间');
      }
    }
    const [otherClosureRows] = await (tx as any).execute(
      `SELECT COUNT(*) AS count
       FROM ledger_stock_participation_closures c
       INNER JOIN ledger_stock_lot_participations p ON p.id = c.participation_id
       WHERE p.lot_id = ? AND c.sell_event_id <> ?`,
      [lotId, input.eventId],
    );
    if (numberValue((otherClosureRows as any[])[0]?.count) > 0) {
      throw new Error("该持仓编号存在其他历史结算，暂不能覆盖此笔卖出");
    }
    // 先撤除旧的最终分配快照，随后按本次保存的成员比例重新生成。
    // 这样即便数据库启用了参与记录外键，也可以安全调整零份额成员。
    await (tx as any).execute(`DELETE FROM ledger_stock_sale_profit_allocations WHERE sell_event_id = ?`, [input.eventId]);

    if (input.profitAllocations !== undefined) {
      const shareByUser = new Map<number, number>();
      for (const item of input.profitAllocations) {
        const userId = Number(item.userId);
        const percentage = Number(item.percentage);
        if (!Number.isInteger(userId) || userId <= 0 || shareByUser.has(userId)) {
          throw new Error("成员分配比例存在重复或无效成员，请刷新后重试");
        }
        if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
          throw new Error("每位成员的分配比例必须在0%到100%之间");
        }
        shareByUser.set(userId, percentage);
      }
      const totalPercentage = Array.from(shareByUser.values()).reduce((sum, value) => sum + value, 0);
      if (totalPercentage > 100.001) {
        throw new Error(`成员分配比例合计不能超过100%，当前为${totalPercentage.toFixed(4)}%`);
      }
      const submittedUserIds = Array.from(shareByUser.keys());
      if (submittedUserIds.length > 0) {
        const placeholders = submittedUserIds.map(() => '?').join(',');
        const [memberRows] = await (tx as any).execute(
          `SELECT userId FROM ledger_members WHERE ledgerId = ? AND userId IN (${placeholders}) FOR UPDATE`,
          [access.ledgerId, ...submittedUserIds],
        );
        if ((memberRows as any[]).length !== submittedUserIds.length) {
          throw new Error("分配成员不属于当前37号账本，请刷新后重试");
        }
      }
      const [participationRows] = await (tx as any).execute(
        `SELECT id, user_id, entry_price, start_date, pause_date
         FROM ledger_stock_lot_participations
         WHERE lot_id = ? FOR UPDATE`,
        [lotId],
      );
      const participations = participationRows as any[];
      const existingByUser = new Map(participations.map((row) => [Number(row.user_id), row]));
      await (tx as any).execute(`DELETE FROM ledger_stock_participation_closures WHERE sell_event_id = ?`, [input.eventId]);
      for (const participation of participations) {
        const userId = Number(participation.user_id);
        const desiredQuantity = Number((soldQuantity * (shareByUser.get(userId) || 0) / 100).toFixed(8));
        if (portfolioQuantityIsEmpty(symbol, desiredQuantity)) {
          await (tx as any).execute(`DELETE FROM ledger_stock_lot_participations WHERE id = ?`, [participation.id]);
        } else {
          await (tx as any).execute(
            `UPDATE ledger_stock_lot_participations
             SET allocated_quantity = ?, remaining_quantity = 0, assigned_by = ?
             WHERE id = ?`,
            [desiredQuantity, input.userId, participation.id],
          );
        }
      }
      const [lotRows] = await (tx as any).execute(
        `SELECT l.unit_cost, l.opened_at, opening_event.market_reference_price
         FROM ledger_stock_lots l
         INNER JOIN ledger_stock_events opening_event ON opening_event.id = l.opened_event_id
         WHERE l.id = ? LIMIT 1 FOR UPDATE`,
        [lotId],
      );
      const lot = (lotRows as any[])[0];
      if (!lot) throw new Error("卖出订单对应的持仓编号不存在");
      const defaultEntryPrice = numberValue(lot.unit_cost) || numberValue(lot.market_reference_price);
      const defaultStartDate = normalizeStoredDate(lot.opened_at) || beijingDate();
      for (const userId of submittedUserIds) {
        const desiredQuantity = Number((soldQuantity * (shareByUser.get(userId) || 0) / 100).toFixed(8));
        if (portfolioQuantityIsEmpty(symbol, desiredQuantity) || existingByUser.has(userId)) continue;
        await (tx as any).execute(
          `INSERT INTO ledger_stock_lot_participations
           (ledger_id, category_id, lot_id, user_id, allocated_quantity, remaining_quantity, entry_price, start_date, pause_date, assigned_by)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, NULL, ?)`,
          [access.ledgerId, access.categoryId, lotId, userId, desiredQuantity, defaultEntryPrice, defaultStartDate, input.userId],
        );
      }
      const [updatedParticipationRows] = await (tx as any).execute(
        `SELECT id, user_id FROM ledger_stock_lot_participations WHERE lot_id = ? FOR UPDATE`,
        [lotId],
      );
      const updatedParticipationByUser = new Map((updatedParticipationRows as any[]).map((row) => [Number(row.user_id), Number(row.id)]));
      for (const userId of submittedUserIds) {
        const desiredQuantity = Number((soldQuantity * (shareByUser.get(userId) || 0) / 100).toFixed(8));
        const participationId = updatedParticipationByUser.get(userId);
        if (portfolioQuantityIsEmpty(symbol, desiredQuantity) || !participationId) continue;
        await (tx as any).execute(
          `INSERT INTO ledger_stock_participation_closures (participation_id, sell_event_id, quantity, sale_price)
           VALUES (?, ?, ?, ?)`,
          [participationId, input.eventId, desiredQuantity, executionPrice],
        );
      }
    } else {
      await (tx as any).execute(
        `UPDATE ledger_stock_participation_closures SET sale_price = ? WHERE sell_event_id = ?`,
        [executionPrice, input.eventId],
      );
    }

    const sellFee = Number((soldQuantity * executionPrice * STOCK_TRADE_FEE_RATE).toFixed(8));
    await (tx as any).execute(
      `UPDATE ledger_stock_events
       SET execution_price = ?, transaction_fee = ?, actual_traded_at = ?, note = ?, settlement_effective_date = ?
       ${isCryptoPortfolioSymbol(symbol) ? ', server_registered_at = ?' : ''}
       WHERE id = ? AND ledger_id = ? AND category_id = ?`,
      [executionPrice, sellFee, isCryptoPortfolioSymbol(symbol) ? toMysqlBeijingDateTime(actualTradedAt.toISOString()) : actualTradedAt,
        note || null, isCryptoPortfolioSymbol(symbol) ? settlementEffectiveDate : null,
        ...(isCryptoPortfolioSymbol(symbol) ? [toMysqlBeijingDateTime(registeredAt.toISOString())] : []),
        input.eventId, access.ledgerId, access.categoryId],
    );
    // 最终收益和成员比例是该事件的当前结果；保存时直接覆盖，不保留第二份更正快照。
    await saveStockSaleProfitAllocations(tx, {
      lotId,
      sellEventId: input.eventId,
      quantity: soldQuantity,
      salePrice: executionPrice,
      sellFee,
      createdBy: input.userId,
    });
    await markStockCalendarResultDirty(tx, access.categoryId);
    await (tx as any).commit();
    invalidateMemberStockReadCaches();
    queueStockCalendarResultRebuild(access.categoryId);
    return { success: true, eventId: input.eventId, lotId };
  } catch (error) {
    await (tx as any).rollback();
    throw error;
  } finally {
    if (typeof (tx as any).release === 'function') (tx as any).release();
  }
}
