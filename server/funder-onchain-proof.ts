import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { protectedProcedure } from './_core/trpc';
import { getDbConnection } from './db';
import { CRYPTO_ASSET_CODES } from '../shared/crypto-asset-catalog';
import {
  FUNDER_ONCHAIN_PROOF_CHAIN_ID,
  FUNDER_ONCHAIN_PROOF_LEDGER_ID,
  FUNDER_ONCHAIN_PROOF_NETWORKS,
  FUNDER_ONCHAIN_PROOF_SYMBOLS,
  normalizeFunderOnchainProofAddress,
  normalizeFunderOnchainProofAddresses,
  normalizeFunderOnchainProofSegmentId,
  normalizeFunderOnchainProofTokens,
  type FunderOnchainProofConfig,
  type FunderOnchainProofChainId,
  type FunderOnchainProofResult,
  type FunderOnchainProofSymbol,
  type FunderOnchainProofTokenBalance,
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
    `SELECT chain_id, address, addresses_json, tokens_json, updated_at FROM ${TABLE} WHERE ledger_id=? AND order_id=? AND joint_segment_id=? LIMIT 1`,
    [ledgerId, orderId, segmentId],
  ));
  const row = rows[0];
  const empty = { orderId, segmentId, chainId: 1 as const, addresses: [] as string[], address: null, tokens: [] as FunderOnchainProofSymbol[], updatedAt: null };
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
  return {
    orderId, segmentId, chainId: 1, addresses, address: addresses[0],
    tokens: normalizeFunderOnchainProofTokens(symbols) || [], updatedAt: new Date(row.updated_at).toISOString(),
  };
}

const addressInput = z.string().trim().min(42).max(42);
const chainIdInput = z.union([z.literal(1), z.literal(56)]).default(1);
export const funderOnchainProofProcedures = {
  funderReadOnchainBalances: protectedProcedure
    .input(z.object({ ledgerId: z.number().int(), address: addressInput, tokens: z.array(z.enum(FUNDER_ONCHAIN_PROOF_SYMBOLS)).min(1).max(23), chainId: chainIdInput }))
    .query(async ({ ctx, input }) => {
      await orderContext(ctx, input); // 不传订单，也可在新建订单编辑阶段查询。
      return readFunderOnchainProof(input.address, input.tokens, input.chainId);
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
    }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.isViewingAs) throw new TRPCError({ code: 'FORBIDDEN', message: '身份代入模式不能保存证明' });
      const context = await orderContext(ctx, input);
      if (!context.manager) throw new TRPCError({ code: 'FORBIDDEN', message: '仅账本管理员可保存证明' });
      await validateCryptoSegment(context);
      const addresses = normalizeFunderOnchainProofAddresses(input.addresses ?? (input.address ? [input.address] : []));
      const tokens = normalizeFunderOnchainProofTokens(input.tokens);
      if (!addresses || !tokens?.length) throw new TRPCError({ code: 'BAD_REQUEST', message: '地址或币种格式不正确' });
      await ensureTable();
      await context.conn.execute(
        `INSERT INTO ${TABLE} (ledger_id, order_id, joint_segment_id, chain_id, address, addresses_json, tokens_json, updated_by)
         VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ledger_id=VALUES(ledger_id), chain_id=1,
           address=VALUES(address), addresses_json=VALUES(addresses_json), tokens_json=VALUES(tokens_json), updated_by=VALUES(updated_by), updated_at=CURRENT_TIMESTAMP`,
        [input.ledgerId, input.orderId, context.segmentId, FUNDER_ONCHAIN_PROOF_CHAIN_ID, addresses[0], JSON.stringify(addresses), JSON.stringify(tokens), ctx.user.id],
      );
      return readConfig(context.conn, input.ledgerId, input.orderId, context.segmentId);
    }),
};
