/**
 * VBT/USDT 的 BNB Chain 只读报价。
 *
 * 不使用 Binance Web3 页面或其他会被国内生产网络阻断的第三方行情域名。
 * 实时价从 PancakeSwap V2 池的 getReserves 读取，至少两个公共 BSC RPC
 * 返回一致结果才接受；15:05 日结从截止区块前最后一个 Sync 事件还原。
 * 链上池子没有报价时返回最近一次成功价并标记 stale；绝不把 0 或截图价格写进账本。
 */
import { cryptoPortfolioCutoffAt } from "../shared/crypto-portfolio-policy";
import fs from "fs";
import path from "path";
import {
  VBT_ASSET_CODE, VBT_BSC_CONTRACT, VBT_BSC_USDT, VBT_DEX_CLOSE_SOURCE,
  VBT_DEX_DECIMALS, VBT_DEX_SOURCE, VBT_PANCAKE_V2_PAIR,
} from "../shared/crypto-dex-assets";

export type VbtDexQuote = {
  code: typeof VBT_ASSET_CODE;
  symbol: "CRYPTO:VBT-USDT";
  price: number;
  currency: "USDT";
  source: typeof VBT_DEX_SOURCE | typeof VBT_DEX_CLOSE_SOURCE;
  updatedAt: string;
  priceDate: string;
  cutoffAt?: string;
  /** 刷新失败时沿用最近一次成功价；只用于展示/估值，不能当作日结证据。 */
  stale?: boolean;
};

const RPC_ENDPOINTS = [
  "https://bsc-mainnet.public.blastapi.io",
  "https://bsc-rpc.publicnode.com",
  "https://1rpc.io/bnb",
  "https://bsc-dataseed.bnbchain.org",
  "https://bsc-dataseed2.bnbchain.org",
] as const;
// 只有归档节点能在历史区块上执行 eth_call；BlastAPI 公共节点可覆盖账本候选日期。
const ARCHIVE_RPC_ENDPOINTS = ["https://bsc-mainnet.public.blastapi.io"] as const;
const GET_RESERVES_SELECTOR = "0x0902f1ac";
const TOKEN0_SELECTOR = "0x0dfe1681";
const TOKEN1_SELECTOR = "0xd21220a7";
// PancakeSwap V2 Pair 的 Sync(uint112,uint112)；V2 池每次成交/增减流动性都会落这个事件。
const SYNC_TOPIC = "0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1";
// VBT 成交频率低，30 秒刷新足够；避免三个公共 RPC 被 3 秒扫描节拍过度调用。
export const VBT_LIVE_QUOTE_TTL_MS = 30_000;
const LIVE_TTL_MS = VBT_LIVE_QUOTE_TTL_MS;
const LIVE_MAX_AGE_MS = 120_000;
const LIVE_MISS_RETRY_MS = 3_000;
const CLOSE_TTL_MS = 24 * 60 * 60_000;
const CLOSE_MISS_RETRY_MS = 5 * 60_000;
const RPC_TIMEOUT_MS = 2_800;
const CLOSE_RPC_TIMEOUT_MS = 8_000;
const MIN_USDT_RESERVE = 100_000n * 10n ** BigInt(VBT_DEX_DECIMALS);
const MAX_PRICE_DEVIATION = 0.005;
const MAX_CLOSE_LOOKBACK_BLOCKS = 115_200;
const LOG_CHUNK_BLOCKS = 9_000;
const MAX_FORWARD_CHECK_BLOCKS = 50_000;
const LAST_QUOTE_FILE = path.join(process.cwd(), "vbt-quote-cache.json");

let pairShapePromise: Promise<void> | null = null;
let liveCache: { quote: VbtDexQuote; expiresAt: number } | null = null;
let lastQuote: VbtDexQuote | null = loadLastQuoteFromFile();
let liveFlight: Promise<VbtDexQuote | null> | null = null;
let liveRetryAt = 0;
const closeCache = new Map<string, { quote: VbtDexQuote; expiresAt: number }>();
const closeMisses = new Map<string, number>();
const closeFlights = new Map<string, Promise<VbtDexQuote | null>>();

function beijingDate(milliseconds = Date.now()): string {
  return new Date(milliseconds + 8 * 60 * 60_000).toISOString().slice(0, 10);
}

function loadLastQuoteFromFile(): VbtDexQuote | null {
  try {
    if (!fs.existsSync(LAST_QUOTE_FILE)) return null;
    const parsed: any = JSON.parse(fs.readFileSync(LAST_QUOTE_FILE, "utf8"));
    const price = Number(parsed?.price);
    const updatedAt = typeof parsed?.updatedAt === "string" ? Date.parse(parsed.updatedAt) : NaN;
    if (parsed?.code !== VBT_ASSET_CODE || !Number.isFinite(price) || price <= 0
      || !Number.isFinite(updatedAt) || updatedAt > Date.now() + 5_000) return null;
    return {
      code: VBT_ASSET_CODE,
      symbol: "CRYPTO:VBT-USDT",
      price,
      currency: "USDT",
      source: parsed.source === VBT_DEX_CLOSE_SOURCE ? VBT_DEX_CLOSE_SOURCE : VBT_DEX_SOURCE,
      updatedAt: new Date(updatedAt).toISOString(),
      priceDate: typeof parsed.priceDate === "string" ? parsed.priceDate : beijingDate(updatedAt),
    };
  } catch { return null; }
}

function rememberLastQuote(quote: VbtDexQuote): void {
  lastQuote = { ...quote, stale: false };
  try { fs.writeFileSync(LAST_QUOTE_FILE, JSON.stringify(lastQuote), "utf8"); } catch { /* 缓存写失败不影响报价 */ }
}

function hexBlock(value: number): string {
  return `0x${Math.max(0, Math.trunc(value)).toString(16)}`;
}

function blockNumber(value: unknown): number | null {
  if (typeof value !== "string" || !/^0x[0-9a-f]+$/i.test(value)) return null;
  const number = Number(BigInt(value));
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function addressFromWord(value: unknown): string | null {
  if (typeof value !== "string" || !/^0x[0-9a-f]{64}$/i.test(value)) return null;
  return `0x${value.slice(-40)}`.toLowerCase();
}

function priceFromReserves(reserveUsdt: bigint, reserveVbt: bigint): number | null {
  if (reserveUsdt < MIN_USDT_RESERVE || reserveVbt <= 0n) return null;
  const price = Number(reserveUsdt) / Number(reserveVbt);
  return Number.isFinite(price) && price > 0 && price < 10_000 ? price : null;
}

/** getReserves() 返回 (uint112 reserve0, uint112 reserve1, uint32 timestamp)。 */
export function parseVbtReserves(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^0x[0-9a-f]{192,}$/i.test(raw)) return null;
  const reserve0 = BigInt(`0x${raw.slice(2, 66)}`);
  const reserve1 = BigInt(`0x${raw.slice(66, 130)}`);
  return priceFromReserves(reserve0, reserve1);
}

/** Sync 事件只有两段 uint112 储备；用同一套最小流动性和价格边界校验。 */
export function parseVbtSyncReserves(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^0x[0-9a-f]{128,}$/i.test(raw)) return null;
  const reserve0 = BigInt(`0x${raw.slice(2, 66)}`);
  const reserve1 = BigInt(`0x${raw.slice(66, 130)}`);
  return priceFromReserves(reserve0, reserve1);
}

async function rpcCall(
  endpoint: string,
  method: string,
  params: unknown[],
  timeoutMs = RPC_TIMEOUT_MS,
): Promise<unknown> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`BSC RPC HTTP ${response.status}`);
  const payload: any = await response.json();
  if (payload?.error) throw new Error(String(payload.error.message ?? "BSC RPC error"));
  if (payload?.result === undefined) throw new Error("BSC RPC missing result");
  return payload.result;
}

/** 只接受 USDT(token0) / VBT(token1) 的 V2 池，防止地址被替换后按错误顺序算价。 */
async function ensurePairShape(): Promise<void> {
  if (pairShapePromise) return pairShapePromise;
  pairShapePromise = (async () => {
    // 三个公共 RPC 并行校验，先返回正确 token 顺序的节点即可；
    // 避免单个慢节点把首次报价拖到 4 秒以上。
    const results = await Promise.allSettled(RPC_ENDPOINTS.map(async (endpoint) => {
      const [token0, token1] = await Promise.all([
        rpcCall(endpoint, "eth_call", [{ to: VBT_PANCAKE_V2_PAIR, data: TOKEN0_SELECTOR }, "latest"]),
        rpcCall(endpoint, "eth_call", [{ to: VBT_PANCAKE_V2_PAIR, data: TOKEN1_SELECTOR }, "latest"]),
      ]);
      return addressFromWord(token0) === VBT_BSC_USDT.toLowerCase()
        && addressFromWord(token1) === VBT_BSC_CONTRACT.toLowerCase();
    }));
    if (!results.some((result) => result.status === "fulfilled" && result.value === true)) {
      throw new Error("VBT/USDT PancakeSwap V2 pair token order mismatch");
    }
  })().catch((error) => {
    pairShapePromise = null;
    throw error;
  });
  return pairShapePromise;
}

async function readReservesFrom(endpoint: string): Promise<number> {
  // 首次调用时池子校验与储备读取并行，避免串行等待两个 RPC 往返。
  const [raw] = await Promise.all([
    rpcCall(endpoint, "eth_call", [{ to: VBT_PANCAKE_V2_PAIR, data: GET_RESERVES_SELECTOR }, "latest"]),
    ensurePairShape(),
  ]);
  const price = parseVbtReserves(raw);
  if (price === null) throw new Error("VBT/USDT pool reserves invalid");
  return price;
}

/** 读取指定历史区块的储备；只由支持归档状态的节点使用。 */
async function readReservesAtBlock(endpoint: string, block: number): Promise<number> {
  const [raw] = await Promise.all([
    rpcCall(endpoint, "eth_call", [
      { to: VBT_PANCAKE_V2_PAIR, data: GET_RESERVES_SELECTOR },
      hexBlock(block),
    ], CLOSE_RPC_TIMEOUT_MS),
    ensurePairShape(),
  ]);
  const price = parseVbtReserves(raw);
  if (price === null) throw new Error("VBT/USDT historical reserves invalid");
  return price;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** 同步只读缓存；没有足够新鲜的真实报价时返回 null，不返回旧值。 */
export function peekVbtDexQuote(maxAgeMs = VBT_LIVE_QUOTE_TTL_MS): VbtDexQuote | null {
  if (!liveCache) return null;
  const observedAt = Date.parse(liveCache.quote.updatedAt);
  const age = Date.now() - observedAt;
  const limit = Math.min(Math.max(0, maxAgeMs), LIVE_MAX_AGE_MS);
  if (!Number.isFinite(age) || age < -5_000 || age > limit) return null;
  return { ...liveCache.quote };
}

/** 展示/估值用的最近成功价；忽略年龄，但保留真实 updatedAt 供界面提示。 */
export function peekLastVbtDexQuote(): VbtDexQuote | null {
  if (!lastQuote) return null;
  const age = Date.now() - Date.parse(lastQuote.updatedAt);
  return { ...lastQuote, stale: !Number.isFinite(age) || age > LIVE_MAX_AGE_MS };
}

/** 至少两个 RPC 返回有效且相互接近的储备才接受；单点异常或价格分歧一律失败关闭。 */
export async function getVbtDexQuote(options?: { force?: boolean }): Promise<VbtDexQuote | null> {
  if (options?.force !== true) {
    const cached = peekVbtDexQuote();
    if (cached) return cached;
    if (Date.now() < liveRetryAt) return peekLastVbtDexQuote();
  }
  if (liveFlight) return liveFlight;
  liveFlight = (async () => {
    const prices = await new Promise<number[]>((resolve, reject) => {
      const values: number[] = [];
      let failures = 0;
      let finished = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (error?: Error) => {
        if (finished) return;
        finished = true;
        if (timer) clearTimeout(timer);
        if (error) reject(error);
        else resolve(values);
      };
      timer = setTimeout(() => {
        if (values.length >= 2) finish();
        else finish(new Error("VBT/USDT BSC RPC timeout"));
      }, RPC_TIMEOUT_MS + 2_500);
      const consider = () => {
        if (values.length >= 2) {
          const sorted = [...values].sort((a, b) => a - b);
          const pairAgrees = sorted.some((price, index) => index > 0
            && price / sorted[index - 1] - 1 <= MAX_PRICE_DEVIATION);
          if (pairAgrees) finish();
        }
        if (values.length + failures >= RPC_ENDPOINTS.length) {
          if (values.length >= 2) finish();
          else finish(new Error("VBT/USDT needs at least two BSC RPC quotes"));
        }
      };
      RPC_ENDPOINTS.forEach((endpoint) => {
        readReservesFrom(endpoint)
          .then((price) => {
            if (!Number.isFinite(price) || price <= 0) throw new Error("VBT/USDT price invalid");
            values.push(price);
            consider();
          })
          .catch(() => {
            failures += 1;
            consider();
          });
      });
    });
    if (prices.length < 2) throw new Error("VBT/USDT needs at least two BSC RPC quotes");
    const sorted = [...prices].sort((a, b) => a - b);
    const medianPrice = median(sorted);
    const agreed = sorted.filter((price) => Math.abs(price / medianPrice - 1) <= MAX_PRICE_DEVIATION);
    if (agreed.length < 2) throw new Error("VBT/USDT BSC RPC price disagreement");
    const now = Date.now();
    const quote: VbtDexQuote = {
      code: VBT_ASSET_CODE,
      symbol: "CRYPTO:VBT-USDT",
      price: median(agreed),
      currency: "USDT",
      source: VBT_DEX_SOURCE,
      updatedAt: new Date(now).toISOString(),
      priceDate: beijingDate(now),
    };
    liveCache = { quote, expiresAt: now + LIVE_TTL_MS };
    rememberLastQuote(quote);
    liveRetryAt = 0;
    return quote;
  })().catch(() => {
    liveCache = null;
    liveRetryAt = Date.now() + LIVE_MISS_RETRY_MS;
    return peekLastVbtDexQuote();
  }).finally(() => {
    liveFlight = null;
  });
  return liveFlight;
}

async function blockTimestamp(endpoint: string, block: number): Promise<number> {
  const raw: any = await rpcCall(endpoint, "eth_getBlockByNumber", [hexBlock(block), false], CLOSE_RPC_TIMEOUT_MS);
  const timestamp = Number(BigInt(raw?.timestamp ?? "0x0"));
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) throw new Error("BSC block timestamp invalid");
  return timestamp * 1_000;
}
/** 区块时间只读、与节点状态无关：单个公共节点超时/限流时依次换节点，避免整日缺 VBT 收盘价。 */
async function blockTimestampWithFailover(primary: string, block: number): Promise<number> {
  const endpoints = [primary, ...RPC_ENDPOINTS.filter((endpoint) => endpoint !== primary)];
  let lastError: unknown = null;
  for (const endpoint of endpoints) {
    try { return await blockTimestamp(endpoint, block); }
    catch (error) { lastError = error; }
  }
  throw lastError ?? new Error("BSC block timestamp unavailable");
}

/** 找到第一个时间戳 >= 截止时刻的区块；日结取该区块及之前的最后一个 Sync。 */
let blockTimeCalibration: { block: number; timestamp: number } | null = null;
async function findBlockAtOrAfter(endpoint: string, latest: number, cutoffMs: number): Promise<number | null> {
  const latestTimestamp = await blockTimestampWithFailover(endpoint, latest);
  if (latestTimestamp < cutoffMs) return null;
  // BSC 出块速度随升级变化（约 0.45-3 秒），按时间差估算会偏数千个区块；
  // 全范围二分需约 27 次 eth_getBlockByNumber，国内访问公共 RPC 每次数百毫秒，
  // 日结高峰时单次超时即导致整日缺 VBT 收盘价。先用最近一次成功标定的平均出块时间
  // 估算目标区块，校验括号后只在小区间内二分；括号不成立时退回全范围二分。
  let low = 0;
  let high = latest;
  const calibration = blockTimeCalibration;
  if (calibration && calibration.block > 0 && calibration.block < latest && calibration.timestamp > 0
    && calibration.timestamp < latestTimestamp) {
    const perBlock = (latestTimestamp - calibration.timestamp) / (latest - calibration.block);
    const estimate = Math.round(calibration.block + (cutoffMs - calibration.timestamp) / perBlock);
    const span = Math.max(64, Math.ceil((latest - calibration.block) * 0.002));
    const bracketLow = Math.max(0, Math.min(latest, estimate - span));
    const bracketHigh = Math.max(0, Math.min(latest, estimate + span));
    try {
      const lowTs = bracketLow === 0 ? 0 : await blockTimestampWithFailover(endpoint, bracketLow - 1);
      if (lowTs < cutoffMs) {
        const highTs = bracketHigh === latest ? latestTimestamp : await blockTimestampWithFailover(endpoint, bracketHigh);
        if (highTs >= cutoffMs) { low = bracketLow; high = bracketHigh; }
      }
    } catch { /* 标定区间读取失败时退回全范围二分 */ }
  }
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const timestamp = await blockTimestampWithFailover(endpoint, mid);
    if (timestamp >= cutoffMs) high = mid;
    else low = mid + 1;
  }
  blockTimeCalibration = { block: latest, timestamp: latestTimestamp };
  return low;
}

async function syncLogs(endpoint: string, fromBlock: number, toBlock: number): Promise<any[]> {
  if (fromBlock > toBlock) return [];
  const result = await rpcCall(endpoint, "eth_getLogs", [{
    address: VBT_PANCAKE_V2_PAIR,
    fromBlock: hexBlock(fromBlock),
    toBlock: hexBlock(toBlock),
    topics: [SYNC_TOPIC],
  }], CLOSE_RPC_TIMEOUT_MS);
  if (!Array.isArray(result)) throw new Error("BSC Sync logs invalid");
  return result;
}

function lastSyncPrice(logs: any[], cutoffBlock: number): number | null {
  const candidates = logs.map((log) => {
    const block = blockNumber(log?.blockNumber);
    const index = Number(log?.logIndex ?? 0);
    const price = parseVbtSyncReserves(log?.data);
    return block !== null && price !== null && block <= cutoffBlock
      ? { block, index: Number.isFinite(index) ? index : 0, price } : null;
  }).filter((item): item is { block: number; index: number; price: number } => item !== null)
    .sort((a, b) => a.block - b.block || a.index - b.index);
  return candidates.length ? candidates[candidates.length - 1].price : null;
}

/**
 * 截止区块前最后一个 Sync 的储备价格。VBT 成交频率低，最多向前找 24 小时；
 * 24 小时没有 Sync 时，只有在截止后也没有任何 Sync 的情况下才使用当前储备。
 */
async function findClosePrice(endpoint: string, latest: number, cutoffBlock: number): Promise<number | null> {
  for (let offset = 0; offset < MAX_CLOSE_LOOKBACK_BLOCKS; offset += LOG_CHUNK_BLOCKS) {
    const toBlock = cutoffBlock - offset;
    if (toBlock < 0) break;
    const fromBlock = Math.max(0, toBlock - LOG_CHUNK_BLOCKS + 1);
    const price = lastSyncPrice(await syncLogs(endpoint, fromBlock, toBlock), cutoffBlock);
    if (price !== null) return price;
  }
  const currentPrice = await readReservesFrom(endpoint);
  if (currentPrice === null) return null;
  const forwardTo = latest;
  if (forwardTo - cutoffBlock > MAX_FORWARD_CHECK_BLOCKS) return null;
  const forward = await syncLogs(endpoint, cutoffBlock + 1, forwardTo);
  return forward.length === 0 ? currentPrice : null;
}

function buildCloseQuote(price: number, snapshotDate: string, cutoff: Date): VbtDexQuote {
  const now = Date.now();
  return {
    code: VBT_ASSET_CODE,
    symbol: "CRYPTO:VBT-USDT",
    price,
    currency: "USDT",
    source: VBT_DEX_CLOSE_SOURCE,
    updatedAt: new Date(now).toISOString(),
    priceDate: snapshotDate,
    cutoffAt: cutoff.toISOString(),
  };
}

/** 15:05 固定日结；priceDate/cutoffAt 与现有 Gate/HTX 收盘证据保持同一契约。 */
export async function getVbtDexCloseQuote(snapshotDate: string): Promise<VbtDexQuote | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate)) return null;
  const cutoff = cryptoPortfolioCutoffAt(snapshotDate);
  if (cutoff.getTime() > Date.now()) return null;
  const cached = closeCache.get(snapshotDate);
  if (cached && cached.expiresAt > Date.now()) return { ...cached.quote };
  if ((closeMisses.get(snapshotDate) ?? 0) > Date.now()) return null;
  const existing = closeFlights.get(snapshotDate);
  if (existing) return existing;
  const pending = (async () => {
    for (const endpoint of RPC_ENDPOINTS) {
      try {
        const latest = Number(BigInt(await rpcCall(endpoint, "eth_blockNumber", [], CLOSE_RPC_TIMEOUT_MS) as string));
        const cutoffBlock = await findBlockAtOrAfter(endpoint, latest, cutoff.getTime());
        if (cutoffBlock === null) continue;
        // 首选归档节点在截止区块前一个区块的状态；一次 eth_call 即可还原
        // 最后成交后的储备，比向前扫 24 小时 Sync 日志快一个数量级。
        const closeBlock = Math.max(0, cutoffBlock - 1);
        for (const archiveEndpoint of ARCHIVE_RPC_ENDPOINTS) {
          try {
            const historicalPrice = await readReservesAtBlock(archiveEndpoint, closeBlock);
            const quote = buildCloseQuote(historicalPrice, snapshotDate, cutoff);
            closeCache.set(snapshotDate, { quote, expiresAt: Date.now() + CLOSE_TTL_MS });
            closeMisses.delete(snapshotDate);
            return quote;
          } catch { /* 归档状态不可用时退回 Sync 日志扫描 */ }
        }
        const price = await findClosePrice(endpoint, latest, cutoffBlock);
        if (price === null) continue;
        const quote = buildCloseQuote(price, snapshotDate, cutoff);
        closeCache.set(snapshotDate, { quote, expiresAt: Date.now() + CLOSE_TTL_MS });
        closeMisses.delete(snapshotDate);
        return quote;
      } catch { /* 换下一个公共 RPC；绝不拿失败结果倒填日结 */ }
    }
    closeMisses.set(snapshotDate, Date.now() + CLOSE_MISS_RETRY_MS);
    return null;
  })().finally(() => {
    closeFlights.delete(snapshotDate);
  });
  closeFlights.set(snapshotDate, pending);
  return pending;
}
