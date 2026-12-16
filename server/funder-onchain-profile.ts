import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { protectedProcedure } from './_core/trpc';
import { getDbConnection } from './db';
import {
  FUNDER_ONCHAIN_PROOF_LEDGER_ID,
  FUNDER_ONCHAIN_PROOF_NETWORKS,
  normalizeFunderOnchainProofAddress,
} from '../shared/funder-onchain-proof';

/**
 * 只读链上档案：钱包类型、交易笔数、最近交易、美元行情。
 * 全部走公开节点与公开行情接口，不写数据库，不读订单内容。
 */
const PROFILE_TTL_MS = 120_000;
const profileCache = new Map<string, { value: FunderOnchainProfile; expiresAt: number }>();

export type FunderOnchainProfile = {
  address: string;
  /** true 合约地址，false 普通钱包，null 读取失败 */
  isContract: Record<1 | 56, boolean | null>;
  /** 发出交易笔数（nonce），null 读取失败 */
  nonce: Record<1 | 56, number | null>;
  /** 最近一笔交易（主网，含内部代币转账），读不到为 null */
  lastActivityAt: string | null;
  lastActivityTx: string | null;
  updatedAt: string | null;
  error: string | null;
};

function rowsOf(result: any): any[] {
  return Array.isArray(result?.[0]) ? result[0] : Array.isArray(result) ? result : [];
}

async function assertMember(ctx: any, ledgerId: number) {
  if (ledgerId !== FUNDER_ONCHAIN_PROOF_LEDGER_ID) throw new TRPCError({ code: 'BAD_REQUEST', message: '仅支持 52 号账本' });
  if (ctx.user.role === 'admin' || ctx.user.role === 'super_admin') return;
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '数据库暂不可用' });
  const rows = rowsOf(await conn.execute('SELECT role FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [ledgerId, ctx.user.id]));
  if (!rows.length) throw new TRPCError({ code: 'FORBIDDEN', message: '不是该账本成员' });
}

async function rpcBatch(url: string, calls: any[]) {
  const response = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(calls), signal: AbortSignal.timeout(10_000), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
  const json: any = await response.json();
  if (!Array.isArray(json)) throw new Error('RPC 返回格式异常');
  return new Map(json.map((row: any) => [row.id, row]));
}

async function readChainFacts(network: (typeof FUNDER_ONCHAIN_PROOF_NETWORKS)[number], address: string) {
  let lastError: unknown = new Error('节点暂不可用');
  for (const url of network.rpcUrls) {
    try {
      const response = await rpcBatch(url, [
        { jsonrpc: '2.0', id: 'code', method: 'eth_getCode', params: [address, 'latest'] },
        { jsonrpc: '2.0', id: 'nonce', method: 'eth_getTransactionCount', params: [address, 'latest'] },
      ]);
      const code = response.get('code');
      const nonce = response.get('nonce');
      if (code?.error || nonce?.error || typeof code?.result !== 'string' || typeof nonce?.result !== 'string') throw new Error('节点返回异常');
      return { isContract: code.result !== '0x', nonce: Number.parseInt(nonce.result, 16) };
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

/** 主网最近交易：公开 Blockscout 索引，普通交易与代币转账取最新时间。 */
async function readLastActivity(address: string): Promise<{ at: string | null; tx: string | null }> {
  try {
    const queries = ['txlist', 'tokentx'].map((action) => fetch(
      `https://eth.blockscout.com/api?module=account&action=${action}&address=${address}&sort=desc&page=1&offset=1`,
      { signal: AbortSignal.timeout(10_000), cache: 'no-store', headers: { accept: 'application/json' } },
    ));
    const responses = await Promise.all(queries);
    let best: { at: number; tx: string } | null = null;
    for (const response of responses) {
      if (!response.ok) continue;
      const json: any = await response.json().catch(() => null);
      const row = Array.isArray(json?.result) ? json.result[0] : null;
      const at = Number(row?.timeStamp) * 1000;
      if (Number.isFinite(at) && at > 0 && (!best || at > best.at)) best = { at, tx: typeof row.hash === 'string' ? row.hash : null };
    }
    if (!best) return { at: null, tx: null };
    return { at: new Date(best.at).toISOString(), tx: best.tx };
  } catch { return { at: null, tx: null }; }
}

export async function readFunderOnchainProfile(addressInput: unknown): Promise<FunderOnchainProfile> {
  const address = normalizeFunderOnchainProofAddress(addressInput);
  if (!address) throw new TRPCError({ code: 'BAD_REQUEST', message: '请输入 0x 开头的 40 位以太坊地址' });
  const hit = profileCache.get(address);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  const [mainnet, bsc, last] = await Promise.allSettled([
    readChainFacts(FUNDER_ONCHAIN_PROOF_NETWORKS[0], address),
    readChainFacts(FUNDER_ONCHAIN_PROOF_NETWORKS[1], address),
    readLastActivity(address),
  ]);
  const pick = (settled: PromiseSettledResult<any>, field: string) => (settled.status === 'fulfilled' ? settled.value[field] ?? null : null);
  const lastValue = last.status === 'fulfilled' ? last.value : { at: null, tx: null };
  const profile: FunderOnchainProfile = {
    address,
    isContract: { 1: pick(mainnet, 'isContract'), 56: pick(bsc, 'isContract') },
    nonce: { 1: pick(mainnet, 'nonce'), 56: pick(bsc, 'nonce') },
    lastActivityAt: lastValue.at,
    lastActivityTx: lastValue.tx,
    updatedAt: mainnet.status === 'fulfilled' || bsc.status === 'fulfilled' ? new Date().toISOString() : null,
    error: mainnet.status === 'rejected' && bsc.status === 'rejected' ? '节点暂不可用' : null,
  };
  if (!profile.error) profileCache.set(address, { value: profile, expiresAt: Date.now() + PROFILE_TTL_MS });
  return profile;
}

// ---------- 美元行情 ----------
export type CryptoUsdPrices = { prices: Record<string, number>; updatedAt: string | null; error: string | null };
const PRICE_TTL_MS = 120_000;
let priceCache: { value: CryptoUsdPrices; expiresAt: number } | null = null;
const STABLE_CODES = new Set(['USDT', 'USDC', 'DAI', 'USDe', 'PYUSD', 'FDUSD', 'BUSD']);

async function fetchBinance(): Promise<Record<string, number> | null> {
  const symbols = ['ETHUSDT', 'BTCUSDT', 'BNBUSDT', 'LINKUSDT', 'UNIUSDT', 'AAVEUSDT', 'LDOUSDT', 'CRVUSDT', 'MKRUSDT', 'PAXGUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT'];
  const response = await fetch(`https://api.binance.com/api/v3/ticker/price?symbols=${encodeURIComponent(JSON.stringify(symbols))}`, {
    signal: AbortSignal.timeout(8_000), cache: 'no-store',
  });
  if (!response.ok) return null;
  const json: any = await response.json();
  if (!Array.isArray(json)) return null;
  const prices: Record<string, number> = {};
  for (const row of json) {
    const base = String(row.symbol || '').replace(/USDT$/, '');
    const price = Number(row.price);
    if (base && Number.isFinite(price) && price > 0) prices[base] = price;
  }
  return Object.keys(prices).length ? prices : null;
}

async function fetchCoinGecko(): Promise<Record<string, number> | null> {
  const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum,bitcoin,binancecoin,chainlink,uniswap,aave,lido-dao,curve-dao-token,maker,pax-gold,solana,ripple,dogecoin,cardano&vs_currencies=usd', {
    signal: AbortSignal.timeout(8_000), cache: 'no-store',
  });
  if (!response.ok) return null;
  const json: any = await response.json();
  const prices: Record<string, number> = {};
  const map: Record<string, string> = { ethereum: 'ETH', bitcoin: 'BTC', binancecoin: 'BNB', chainlink: 'LINK', uniswap: 'UNI', aave: 'AAVE', 'lido-dao': 'LDO', 'curve-dao-token': 'CRV', maker: 'MKR', 'pax-gold': 'PAXG', solana: 'SOL', ripple: 'XRP', dogecoin: 'DOGE', cardano: 'ADA' };
  for (const [id, symbol] of Object.entries(map)) {
    const price = Number(json?.[id]?.usd);
    if (Number.isFinite(price) && price > 0) prices[symbol] = price;
  }
  return Object.keys(prices).length ? prices : null;
}

/** DexScreener 公开接口（免 Key）：按流动性最大的交易对取 B2 价格。 */
async function fetchDexScreenerB2(): Promise<number | null> {
  const response = await fetch('https://api.dexscreener.com/tokens/v1/bsc/0x783c3f003f172c6ac5ac700218a357d2d66ee2a2', {
    signal: AbortSignal.timeout(8_000), cache: 'no-store', headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' },
  });
  if (!response.ok) return null;
  const json: any = await response.json();
  if (!Array.isArray(json)) return null;
  let best: { price: number; liquidity: number } | null = null;
  for (const pair of json) {
    const price = Number(pair?.priceUsd);
    const liquidity = Number(pair?.liquidity?.usd ?? 0);
    if (Number.isFinite(price) && price > 0 && (!best || liquidity > best.liquidity)) best = { price, liquidity };
  }
  return best?.price ?? null;
}

export async function readCryptoUsdPrices(): Promise<CryptoUsdPrices> {
  if (priceCache && priceCache.expiresAt > Date.now()) return priceCache.value;
  let prices: Record<string, number> | null = null;
  try { prices = await fetchBinance(); } catch { prices = null; }
  if (!prices) { try { prices = await fetchCoinGecko(); } catch { prices = null; } }
  // B2 只在 BSC 上，不在币安/CoinGecko，单独取价；取不到时不计入估值，不伪造价格。
  try {
    const b2 = await fetchDexScreenerB2();
    if (b2 !== null) prices = { ...(prices ?? {}), B2: b2 };
  } catch {}
  const value: CryptoUsdPrices = prices
    ? { prices: { ...prices, ...Object.fromEntries([...STABLE_CODES].map((code) => [code, 1])) }, updatedAt: new Date().toISOString(), error: null }
    : { prices: Object.fromEntries([...STABLE_CODES].map((code) => [code, 1])), updatedAt: null, error: '行情暂不可用' };
  if (prices) priceCache = { value, expiresAt: Date.now() + PRICE_TTL_MS };
  return value;
}

export const funderOnchainProfileProcedures = {
  funderReadOnchainProfile: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), address: z.string().trim().min(42).max(42) }))
    .query(async ({ ctx, input }) => {
      await assertMember(ctx, input.ledgerId);
      return readFunderOnchainProfile(input.address);
    }),
  funderGetOnchainPrices: protectedProcedure
    .input(z.object({ ledgerId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      await assertMember(ctx, input.ledgerId);
      return readCryptoUsdPrices();
    }),
};
