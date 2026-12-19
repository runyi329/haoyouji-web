import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { protectedProcedure } from './_core/trpc';
import { getDbConnection } from './db';
import { CRYPTO_ASSET_CODES } from '../shared/crypto-asset-catalog';
import {
  ASTER_PERP_EXPLORER_API_URL,
  ASTER_PERP_FAPI_URL,
  ASTER_PERP_PUBLIC_RPC_URL,
  FUNDER_ASTER_ENTRY_PRICE_MODES,
  FUNDER_ONCHAIN_PROOF_CHAIN_ID,
  FUNDER_ONCHAIN_PROOF_LEDGER_ID,
  FUNDER_ONCHAIN_PROOF_NETWORKS,
  FUNDER_ONCHAIN_PROOF_SYMBOLS,
  normalizeFunderAsterManualEntryPrices,
  normalizeFunderOnchainProofAddress,
  normalizeFunderOnchainProofAddresses,
  normalizeFunderOnchainProofSegmentId,
  normalizeFunderOnchainProofTokens,
  type FunderOnchainProofConfig,
  type FunderOnchainProofChainId,
  type FunderOnchainProofResult,
  type FunderOnchainProofSymbol,
  type FunderOnchainProofTokenBalance,
  type FunderAsterPerpPosition,
  type FunderAsterPerpResult,
} from '../shared/funder-onchain-proof';

const TABLE = 'funder_onchain_proofs';
const CACHE_TTL_MS = 120_000;
const cache = new Map<string, { value: FunderOnchainProofResult; expiresAt: number }>();
let tableReady = false;
let tablePromise: Promise<void> | null = null;

async function ensureTable() {
  if (tableReady) return;
  if (!tablePromise) {
    tablePromise = (async () => {
      const connection = await getDbConnection();
      if (!connection) throw new Error('数据库不可用');
      await connection.execute(`CREATE TABLE IF NOT EXISTS ${TABLE} (
        ledger_id INT NOT NULL,
        order_id INT NOT NULL,
        joint_segment_id VARCHAR(48) NOT NULL DEFAULT '__primary__',
        chain_id INT NOT NULL DEFAULT 1,
        address VARCHAR(42) NOT NULL,
        -- 单地址证明配置；运行时固定读取主网与 BSC，无需重复保存地址或网络选项。
        tokens_json TEXT NOT NULL,
        updated_by INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (order_id, joint_segment_id),
        INDEX proof_ledger_order_idx (ledger_id, order_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      // 多钱包地址：旧库补列，address 保留为第一个地址。
      try {
        await connection.execute(`ALTER TABLE ${TABLE} ADD COLUMN addresses_json TEXT NULL`);
      } catch (error: any) {
        if (!/Duplicate column/i.test(String(error?.message || ''))) throw error;
      }
      // 是否同时查询 Aster 永续账户与持仓：默认关闭。
      try {
        await connection.execute(`ALTER TABLE ${TABLE} ADD COLUMN query_perps TINYINT(1) NOT NULL DEFAULT 0`);
      } catch (error: any) {
        if (!/Duplicate column/i.test(String(error?.message || ''))) throw error;
      }
      // 永续开仓均价来源（auto 读取 Aster / manual 约定）与手动约定的均价。
      try {
        await connection.execute(`ALTER TABLE ${TABLE} ADD COLUMN entry_price_mode VARCHAR(8) NOT NULL DEFAULT 'auto'`);
      } catch (error: any) {
        if (!/Duplicate column/i.test(String(error?.message || ''))) throw error;
      }
      try {
        await connection.execute(`ALTER TABLE ${TABLE} ADD COLUMN manual_entry_json TEXT NULL`);
      } catch (error: any) {
        if (!/Duplicate column/i.test(String(error?.message || ''))) throw error;
      }
      // 客户前端是否显示推算的预估强平价：默认显示。
      try {
        await connection.execute(`ALTER TABLE ${TABLE} ADD COLUMN show_liquidation TINYINT(1) NOT NULL DEFAULT 1`);
      } catch (error: any) {
        if (!/Duplicate column/i.test(String(error?.message || ''))) throw error;
      }
      tableReady = true;
    })().catch((error) => { tablePromise = null; throw error; });
  }
  return tablePromise;
}

function rowsOf(result: any): any[] {
  return Array.isArray(result?.[0]) ? result[0] : Array.isArray(result) ? result : [];
}
function isSystemAdmin(user: { role?: string | null }) {
  return user.role === 'admin' || user.role === 'super_admin';
}
async function orderContext(ctx: any, input: { ledgerId: number; orderId?: number; segmentId?: unknown }) {
  if (input.ledgerId !== FUNDER_ONCHAIN_PROOF_LEDGER_ID) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: '仅支持 52 号账本' });
  }
  const segmentId = normalizeFunderOnchainProofSegmentId(input.segmentId);
  if (!segmentId) throw new TRPCError({ code: 'BAD_REQUEST', message: '联合分段标识无效' });
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '数据库暂不可用' });
  const memberRows = await conn.execute(
    'SELECT role FROM ledger_members WHERE ledgerId=? AND userId=? LIMIT 1', [input.ledgerId, ctx.user.id],
  );
  const memberRole = rowsOf(memberRows)[0]?.role;
  const manager = isSystemAdmin(ctx.user) || memberRole === 'owner' || memberRole === 'admin';
  const funder = memberRole === 'funder';
  if (!manager && !funder && !memberRole) {
    throw new TRPCError({ code: 'FORBIDDEN', message: '不是该账本成员' });
  }
  let order: any = null;
  if (input.orderId != null) {
    if (!Number.isInteger(input.orderId) || input.orderId < 1) throw new TRPCError({ code: 'BAD_REQUEST', message: '订单编号无效' });
    const result = await conn.execute(
      // 联合分段位于参与者快照，不在 ledger_orders 主表。
      'SELECT id, ledger_id, user_id, asset_type, coin, deleted_at FROM ledger_orders WHERE id=? AND ledger_id=? LIMIT 1',
      [input.orderId, input.ledgerId],
    );
    order = rowsOf(result)[0];
    if (!order || order.deleted_at) throw new TRPCError({ code: 'NOT_FOUND', message: '订单不存在' });
    let participant = false;
    if (!manager && !funder) {
      const parts = await conn.execute(
        'SELECT order_id FROM ledger_order_participants WHERE order_id=? AND ledger_id=? AND user_id=? AND role<>\'inactive\' LIMIT 1',
        [input.orderId, input.ledgerId, ctx.user.id],
      );
      participant = rowsOf(parts).length > 0;
    }
    if (!manager && !funder && !participant) throw new TRPCError({ code: 'FORBIDDEN', message: '无权查看此订单' });
  }
  return { conn, manager, order, segmentId };
}

function validOrderSegments(order: any, participantSnapshots: any[]) {
  const primaryType = ['crypto', 'stock', 'crypto_option'].includes(String(order.asset_type))
    ? String(order.asset_type)
    : CRYPTO_ASSET_CODES.includes(String(order.coin || '')) ? 'crypto' : '';
  const segments = new Map<string, string | null>();
  segments.set('__primary__', primaryType);
  for (const row of participantSnapshots) {
    let snapshot: any = row.order_snapshot;
    if (typeof snapshot === 'string') {
      try { snapshot = JSON.parse(snapshot); } catch { continue; }
    }
    if (!snapshot || typeof snapshot !== 'object') continue;
    const snapshotType = ['crypto', 'stock', 'crypto_option'].includes(String(snapshot.asset_type))
      ? String(snapshot.asset_type) : primaryType;
    if (snapshotType) segments.set('__primary__', snapshotType);
    for (const segment of Array.isArray(snapshot.joint_order_segments) ? snapshot.joint_order_segments : []) {
      if (!segment || typeof segment !== 'object' || typeof segment.id !== 'string') continue;
      const id = normalizeFunderOnchainProofSegmentId(segment.id);
      if (id) {
        const explicitType = String(segment.asset_type || segment.assetType || '');
        const inheritedType = ['crypto', 'stock', 'crypto_option'].includes(explicitType) ? explicitType : snapshotType;
        segments.set(id, inheritedType || null);
      }
    }
  }
  return segments;
}

async function validateCryptoSegment(context: Awaited<ReturnType<typeof orderContext>>) {
  const snapshots = await context.conn.execute(
    'SELECT order_snapshot FROM ledger_order_participants WHERE order_id=? AND ledger_id=? LIMIT 50', [context.order.id, context.order.ledger_id],
  );
  const segments = validOrderSegments(context.order, rowsOf(snapshots));
  if (!segments.has(context.segmentId)) throw new TRPCError({ code: 'BAD_REQUEST', message: '分段尚未保存，请先保存联合订单' });
  const assetType = segments.get(context.segmentId);
  if (assetType !== 'crypto') throw new TRPCError({ code: 'BAD_REQUEST', message: '仅数字币分段支持链上资产证明' });
}

function decimalBalance(hex: string, decimals: number): string {
  if (!/^0x[0-9a-f]{1,64}$/i.test(hex)) throw new Error('余额数据异常');
  const value = BigInt(hex);
  const base = 10n ** BigInt(decimals);
  const integer = value / base;
  const fraction = (value % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer.toString();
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

export async function readFunderOnchainProof(
  addressInput: unknown, symbolsInput: unknown, chainIdInput: unknown = FUNDER_ONCHAIN_PROOF_CHAIN_ID,
): Promise<FunderOnchainProofResult> {
  const address = normalizeFunderOnchainProofAddress(addressInput);
  if (!address) throw new TRPCError({ code: 'BAD_REQUEST', message: '请输入 0x 开头的 40 位以太坊地址' });
  const symbols = normalizeFunderOnchainProofTokens(symbolsInput);
  if (!symbols || symbols.length === 0) throw new TRPCError({ code: 'BAD_REQUEST', message: '请至少选择一个支持币种' });
  const network = FUNDER_ONCHAIN_PROOF_NETWORKS.find((item) => item.chainId === chainIdInput);
  if (!network) throw new TRPCError({ code: 'BAD_REQUEST', message: '仅支持以太坊主网和 BSC' });
  const chainId = network.chainId as FunderOnchainProofChainId;
  // BSC 固定读取全部 BEP-20 币种与 BNB，不提供网络或币种选择。
  const tokens = chainId === 56
    ? network.tokens
    : network.tokens.filter((token) => symbols.includes(token.symbol));
  if (tokens.length === 0) throw new TRPCError({ code: 'BAD_REQUEST', message: '请至少选择一个支持币种' });
  const key = `${chainId}:${address}:${tokens.map((token) => token.symbol).join(',')}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  let lastError: unknown = new Error('链上节点暂不可用');
  for (const url of network.rpcUrls) {
    try {
      const calls = [
        { jsonrpc: '2.0', id: 'chain', method: 'eth_chainId', params: [] },
        { jsonrpc: '2.0', id: 'block', method: 'eth_blockNumber', params: [] },
        ...tokens.map((token, id) => token.contract ? {
          jsonrpc: '2.0', id, method: 'eth_call', params: [{ to: token.contract, data: `0x70a08231${address.slice(2).padStart(64, '0')}` }, 'latest'],
        } : { jsonrpc: '2.0', id, method: 'eth_getBalance', params: [address, 'latest'] }),
      ];
      const response = await rpcBatch(url, calls);
      const chain = response.get('chain');
      if (chain?.error || chain?.result?.toLowerCase() !== `0x${chainId.toString(16)}` || response.get('block')?.error) {
        throw new Error(`${network.label}节点验证失败`);
      }
      const balances: FunderOnchainProofTokenBalance[] = tokens.map((token, id) => {
        const row = response.get(id);
        let balance: string | null = null;
        if (!row?.error && typeof row?.result === 'string') {
          try { balance = decimalBalance(row.result, token.decimals); } catch {}
        }
        return { symbol: token.symbol as FunderOnchainProofSymbol, decimals: token.decimals, balance };
      });
      const result: FunderOnchainProofResult = {
        chainId, address, tokens: balances, updatedAt: new Date().toISOString(), error: null,
      };
      cache.set(key, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
      return result;
    } catch (error) {
      lastError = error;
      console.warn('[funder-onchain-proof] RPC unavailable', url, error instanceof Error ? error.message : 'unknown');
    }
  }
  // 失败结果不缓存；不把失败或未查询返回为 0。
  const result: FunderOnchainProofResult = {
    chainId, address, updatedAt: null, error: `${network.label}节点暂不可用，请稍后刷新`,
    tokens: tokens.map((token) => ({
      symbol: token.symbol, decimals: token.decimals, balance: null,
    })),
  };
  return result;
}

async function readConfig(conn: any, ledgerId: number, orderId: number, segmentId: string): Promise<FunderOnchainProofConfig> {
  const rows = rowsOf(await conn.execute(
    `SELECT chain_id, address, addresses_json, tokens_json, query_perps, entry_price_mode, manual_entry_json, show_liquidation, updated_at FROM ${TABLE} WHERE ledger_id=? AND order_id=? AND joint_segment_id=? LIMIT 1`,
    [ledgerId, orderId, segmentId],
  ));
  const row = rows[0];
  const empty = { orderId, segmentId, chainId: 1 as const, addresses: [] as string[], address: null, tokens: [] as FunderOnchainProofSymbol[], queryPerps: false, entryPriceMode: 'auto' as const, manualEntryPrices: {}, showLiquidationPrice: true, updatedAt: null };
  if (!row || Number(row.chain_id) !== 1) return empty;
  let list: unknown = [];
  try { list = JSON.parse(String(row.addresses_json || '[]')); } catch {}
  let addresses = normalizeFunderOnchainProofAddresses(list) ?? [];
  if (addresses.length === 0) {
    const legacy = normalizeFunderOnchainProofAddress(row.address);
    if (legacy) addresses = [legacy];
  }
  if (addresses.length === 0) return empty;
  let symbols: unknown = [];
  try { symbols = JSON.parse(String(row.tokens_json || '[]')); } catch {}
  let manualEntry: unknown = null;
  try { manualEntry = row.manual_entry_json ? JSON.parse(String(row.manual_entry_json)) : null; } catch {}
  return {
    orderId, segmentId, chainId: 1, addresses, address: addresses[0],
    tokens: normalizeFunderOnchainProofTokens(symbols) || [], queryPerps: Number(row.query_perps) === 1, updatedAt: new Date(row.updated_at).toISOString(),
    entryPriceMode: String(row.entry_price_mode || 'auto') === 'manual' ? 'manual' : 'auto',
    manualEntryPrices: normalizeFunderAsterManualEntryPrices(manualEntry) ?? {},
    showLiquidationPrice: Number(row.show_liquidation ?? 1) !== 0,
  };
}

const addressInput = z.string().trim().min(42).max(42);
const chainIdInput = z.union([z.literal(1), z.literal(56)]).default(1);

const ASTER_PERP_CACHE_TTL_MS = 60_000;
const asterPerpCache = new Map<string, { value: FunderAsterPerpResult; expiresAt: number }>();

function asterText(value: unknown): string | null {
  if (typeof value === 'string') return value.trim() === '' ? null : value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}
function asterNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

type AsterEntryInfo = { entryPrice: string | null; leverage: number | null; marginType: 'ISOLATED' | 'CROSSED' | null };
/**
 * Aster 官方查询页（asterdex.com/explorer）所用的公开接口：额外返回每个持仓的开仓成本价、杠杆，
 * 并从 AdjustMarginType 记录取该合约最新的保证金模式（逐仓 / 全仓）。
 * 只做补充，失败时不影响主数据（getBalance）的显示。
 */
async function readAsterExplorerEntries(address: string): Promise<Map<string, AsterEntryInfo>> {
  const map = new Map<string, AsterEntryInfo>();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(ASTER_PERP_EXPLORER_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'userDetails', user: address }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text.length > 2_000_000) throw new Error('响应过大');
    const payload: any = JSON.parse(text);
    const latest = new Map<string, { block: number; marginType: 'ISOLATED' | 'CROSSED' }>();
    for (const row of Array.isArray(payload?.txs) ? payload.txs : []) {
      if (String(row?.action || '') !== 'AdjustMarginType' || row?.error) continue;
      const symbol = asterText(row?.data?.symbol);
      const marginType = String(row?.data?.marginType || '').toUpperCase();
      if (!symbol || (marginType !== 'ISOLATED' && marginType !== 'CROSSED')) continue;
      const block = asterNumber(row?.blockNumber) ?? 0;
      const hit = latest.get(symbol);
      if (!hit || block >= hit.block) latest.set(symbol, { block, marginType: marginType as 'ISOLATED' | 'CROSSED' });
    }
    for (const row of Array.isArray(payload?.positions) ? payload.positions : []) {
      const symbol = asterText(row?.symbol);
      if (!symbol) continue;
      map.set(`${symbol}|${String(row?.positionSide || '')}`, {
        entryPrice: asterText(row?.entryPrice),
        leverage: asterNumber(row?.leverage),
        marginType: latest.get(symbol)?.marginType ?? null,
      });
    }
  } catch (error) {
    console.warn('[funder-aster-explorer] entry price enrich failed', address, error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
  }
  return map;
}

/**
 * Aster（币安钱包永续的底层交易所）公开链上查询：只传地址，不需要密钥或签名。
 * 地址开启账户隐私时 Aster 只返回地址与 privacy 状态；任何失败都不显示为 0。
 */
async function readFunderAsterPerps(address: string): Promise<FunderAsterPerpResult> {
  const hit = asterPerpCache.get(address);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  let lastError = '未知错误';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(ASTER_PERP_PUBLIC_RPC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'aster_getBalance', params: [address, 'latest'] }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload: any = await response.json();
      if (payload?.error) throw new Error(String(payload.error.message || 'Aster 返回错误'));
      const result = payload?.result;
      if (!result || typeof result !== 'object') throw new Error('Aster 返回为空');
      const accountPrivacy = String(result.accountPrivacy || 'unknown');
      const perpAssets = (Array.isArray(result.perpAssets) ? result.perpAssets : [])
        .map((row: any) => ({ asset: asterText(row?.asset) ?? '', walletBalance: asterNumber(row?.walletBalance) ?? 0 }))
        .filter((row: any) => row.asset && row.walletBalance !== 0);
      const positions: FunderAsterPerpPosition[] = [];
      for (const group of Array.isArray(result.positions) ? result.positions : []) {
        const tradingProduct = String(group?.tradingProduct || 'perps');
        for (const row of Array.isArray(group?.positions) ? group.positions : []) {
          const symbol = asterText(row?.symbol);
          if (!symbol) continue;
          const side = row?.positionSide === 'LONG' || row?.positionSide === 'SHORT'
            ? row.positionSide
            : row?.isLong === true ? 'LONG' : row?.isLong === false ? 'SHORT' : 'BOTH';
          positions.push({
            tradingProduct, symbol, positionSide: String(side),
            positionAmount: asterText(row?.positionAmount ?? row?.qty),
            notionalValue: asterText(row?.notionalValue),
            unrealizedProfit: asterText(row?.unrealizedProfit ?? row?.pnl2usdt),
            cumRealized: asterText(row?.cumRealized),
            leverage: asterNumber(row?.leverage),
            margin: asterText(row?.margin),
            marginAsset: asterText(row?.marginAsset),
            entryPrice: asterText(row?.entryPrice),
            liqPrice: asterText(row?.liqPrice),
            marginType: null,
            cumFundingFee: asterText(row?.cumFundingFee),
            createTime: asterNumber(row?.createTime),
            openChainHash: asterText(row?.openChainHash),
          });
        }
      }
      // 开仓成本价：getBalance 不返回，用 Aster 官方查询页的公开接口补充。
      if (positions.length > 0 && positions.some((position) => !position.entryPrice)) {
        const entries = await readAsterExplorerEntries(address);
        for (const position of positions) {
          const info = entries.get(`${position.symbol}|${position.positionSide}`) ?? entries.get(`${position.symbol}|`);
          if (!info) continue;
          if (!position.entryPrice) position.entryPrice = info.entryPrice;
          if (position.leverage === null) position.leverage = info.leverage;
          position.marginType = info.marginType;
        }
      }
      const value: FunderAsterPerpResult = { address, accountPrivacy, perpAssets, positions, updatedAt: new Date().toISOString(), error: null };
      asterPerpCache.set(address, { value, expiresAt: Date.now() + ASTER_PERP_CACHE_TTL_MS });
      return value;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.warn('[funder-aster-perp] public RPC failed', address, lastError);
    } finally {
      clearTimeout(timer);
    }
  }
  // 失败结果不缓存，也不显示为 0。
  return { address, accountPrivacy: 'unknown', perpAssets: [], positions: [], updatedAt: null, error: 'Aster 公开接口暂不可用，请稍后刷新' };
}

const ASTER_MARK_CACHE_TTL_MS = 5_000;
const asterMarkCache = new Map<string, { price: number; expiresAt: number }>();
/** 实时标记价：Aster fapi premiumIndex，每个合约单独请求；失败的合约不返回，前端回退到持仓名义价值换算。 */
async function readAsterMarkPrices(symbols: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await Promise.all(symbols.map(async (symbol) => {
    const hit = asterMarkCache.get(symbol);
    if (hit && hit.expiresAt > Date.now()) { out[symbol] = hit.price; return; }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch(`${ASTER_PERP_FAPI_URL}/fapi/v1/premiumIndex?symbol=${encodeURIComponent(symbol)}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload: any = await response.json();
      const price = asterNumber(payload?.markPrice);
      if (price === null || price <= 0) throw new Error('标记价为空');
      out[symbol] = price;
      asterMarkCache.set(symbol, { price, expiresAt: Date.now() + ASTER_MARK_CACHE_TTL_MS });
    } catch (error) {
      console.warn('[funder-aster-mark] premiumIndex failed', symbol, error instanceof Error ? error.message : String(error));
    } finally {
      clearTimeout(timer);
    }
  }));
  return out;
}

export const funderOnchainProofProcedures = {
  funderReadOnchainBalances: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), address: addressInput, tokens: z.array(z.enum(FUNDER_ONCHAIN_PROOF_SYMBOLS)).min(1).max(23), chainId: chainIdInput }))
    .query(async ({ ctx, input }) => {
      await orderContext(ctx, input); // 不传订单，也可在新建订单编辑阶段查询。
      return readFunderOnchainProof(input.address, input.tokens, input.chainId);
    }),
  /** 只读：按公开地址查询 Aster 永续账户资产与持仓（无需密钥；任何人可自行核对）。 */
  funderReadAsterPerps: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), address: addressInput }))
    .query(async ({ ctx, input }) => {
      await orderContext(ctx, input); // 不传订单，只校验 52 号账本成员身份。
      const address = normalizeFunderOnchainProofAddress(input.address);
      if (!address) throw new TRPCError({ code: 'BAD_REQUEST', message: '地址格式不正确' });
      return readFunderAsterPerps(address);
    }),
  /** 只读：实时标记价，供持仓卡片显示当前价格与实时盈亏。 */
  funderGetAsterMarkPrices: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), symbols: z.array(z.string().trim().regex(/^[A-Z0-9]{2,40}$/)).min(1).max(20) }))
    .query(async ({ ctx, input }) => {
      await orderContext(ctx, input); // 不传订单，只校验账本成员身份。
      return readAsterMarkPrices(Array.from(new Set(input.symbols)));
    }),
  funderGetOnchainProof: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), orderId: z.number().int().positive(), segmentId: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      const context = await orderContext(ctx, input);
      await validateCryptoSegment(context);
      await ensureTable();
      return readConfig(context.conn, input.ledgerId, input.orderId, context.segmentId);
    }),
  funderSaveOnchainProof: protectedProcedure
    .input(z.object({
      ledgerId: z.number().int(), orderId: z.number().int().positive(), segmentId: z.string().optional(),
      addresses: z.array(addressInput).min(1).max(10).optional(),
      address: addressInput.optional(),
      tokens: z.array(z.enum(FUNDER_ONCHAIN_PROOF_SYMBOLS)).min(1).max(23),
      queryPerps: z.boolean().optional(),
      entryPriceMode: z.enum(FUNDER_ASTER_ENTRY_PRICE_MODES).optional(),
      manualEntryPrices: z.record(z.string(), z.string()).optional(),
      showLiquidationPrice: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.isViewingAs) throw new TRPCError({ code: 'FORBIDDEN', message: '身份代入模式不能保存证明' });
      const context = await orderContext(ctx, input);
      if (!context.manager) throw new TRPCError({ code: 'FORBIDDEN', message: '仅账本管理员可保存证明' });
      await validateCryptoSegment(context);
      const addresses = normalizeFunderOnchainProofAddresses(input.addresses ?? (input.address ? [input.address] : []));
      const tokens = normalizeFunderOnchainProofTokens(input.tokens);
      if (!addresses || !tokens?.length) throw new TRPCError({ code: 'BAD_REQUEST', message: '地址或币种格式不正确' });
      const manualEntryPrices = normalizeFunderAsterManualEntryPrices(input.manualEntryPrices ?? null);
      if (!manualEntryPrices) throw new TRPCError({ code: 'BAD_REQUEST', message: '约定开仓均价格式不正确' });
      await ensureTable();
      await context.conn.execute(
        `INSERT INTO ${TABLE} (ledger_id, order_id, joint_segment_id, chain_id, address, addresses_json, tokens_json, query_perps, entry_price_mode, manual_entry_json, show_liquidation, updated_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ledger_id=VALUES(ledger_id), chain_id=1,
           address=VALUES(address), addresses_json=VALUES(addresses_json), tokens_json=VALUES(tokens_json), query_perps=VALUES(query_perps),
           entry_price_mode=VALUES(entry_price_mode), manual_entry_json=VALUES(manual_entry_json), show_liquidation=VALUES(show_liquidation), updated_by=VALUES(updated_by), updated_at=CURRENT_TIMESTAMP`,
        [input.ledgerId, input.orderId, context.segmentId, FUNDER_ONCHAIN_PROOF_CHAIN_ID, addresses[0], JSON.stringify(addresses), JSON.stringify(tokens), input.queryPerps ? 1 : 0,
          input.entryPriceMode === 'manual' ? 'manual' : 'auto', Object.keys(manualEntryPrices).length ? JSON.stringify(manualEntryPrices) : null,
          input.showLiquidationPrice === false ? 0 : 1, ctx.user.id],
      );
      return readConfig(context.conn, input.ledgerId, input.orderId, context.segmentId);
    }),
};
